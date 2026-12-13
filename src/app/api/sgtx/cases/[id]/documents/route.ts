// ═════════════════════════════════════════════════════════════════════════════
// Case documents — versioned issuance (§9.1 source ownership, §9.2 versions
// never overwrite). Corrections arrive as NEW linked versions; SGTX never
// edits an issuer's document.
//
// Golden-path correction payloads (must MATCH the seeded prisma/seed.ts shapes
// so the deterministic rule pack re-runs clean after correction):
//   · PACKING_LIST v2 (seller, supersedes v1 — fixes 798→800 cartons, 19,950→20,000 kg):
//       { seller, buyer, plNo: 'PL-2026-00388', cartons: 800, netKg: 20000,
//         grossKg: 21450, pallets: 44, containerNo: 'MSCU-471128-0 / MSCU-471129-0',
//         note: 'v2 corrected packing list — reconciles with invoice INV-2026-00417' }
//   · LAB_REPORT v2 (lab, supersedes v1 — retest panel all-pass, verdict PASS):
//       { lab, sampleRef: 'SMP-2026-1187-R1', sampledAt: ISO, verdict: 'PASS',
//         panel: [
//           { analyte: 'Cypermethrin',    result: 0.018, unit: 'mg/kg', limit: 0.05, pass: true },
//           { analyte: 'Chlorpyrifos',    result: 0.006, unit: 'mg/kg', limit: 0.01, pass: true },
//           { analyte: 'Thiabendazole',   result: 0.008, unit: 'mg/kg', limit: 0.01, pass: true },
//         ] }
//   · QC_REPORT v2 (qc, supersedes v1 — result PASS with correctiveAction COMPLETED):
//       { qcProvider, scope: 'AQL General Level II, 5 random pallets', result: 'PASS',
//         defects: [],
//         correctiveAction: { plan: 'Re-ice and re-pack 3 affected cartons …', owner,
//           dueDate: '2026-06-19T21:00:00.000Z', status: 'COMPLETED' } }
// ═════════════════════════════════════════════════════════════════════════════

import type { DocumentRecord } from '@prisma/client'
import { db } from '@/lib/db'
import { assertCaseAccess, audit, fail, getTenant, ok, parseJsonSafe } from '@/lib/sgtx/api'
import { z } from 'zod'

export const dynamic = 'force-dynamic'

const DOC_TYPES = [
  'CONTRACT', 'PO', 'INVOICE', 'PACKING_LIST', 'LAB_REPORT', 'QC_REPORT',
  'SERVICE_INVOICE', 'PHYTO', 'COO', 'EBL', 'EXPORT_DECL', 'CUSTOMS_REF', 'BANK_REPORT',
] as const

// §9.1 issuer-authority matrix: which portal may issue which document type.
const ISSUE_AUTHORITY: Record<string, string[]> = {
  INVOICE: ['SELLER'],
  PACKING_LIST: ['SELLER'],
  CONTRACT: ['SELLER'],
  PO: ['BUYER'],
  LAB_REPORT: ['LAB'],
  QC_REPORT: ['QC'],
  SERVICE_INVOICE: ['LAB', 'QC', 'LSP', 'SHIP', 'CBR'], // any provider portal
  PHYTO: ['GOV'],
  COO: ['GOV'],
  EBL: ['SHIP'],
  EXPORT_DECL: ['CBR'],
  CUSTOMS_REF: ['CBR'],
  BANK_REPORT: ['BANK'],
}

/** GET /api/sgtx/cases/[id]/documents?tenantId=… — full version history, type/version asc. */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  const { searchParams } = new URL(req.url)
  const tenantId = searchParams.get('tenantId')
  const { error } = await assertCaseAccess(id, tenantId)
  if (error) return error

  const docs = await db.documentRecord.findMany({
    where: { caseId: id },
    orderBy: [{ type: 'asc' }, { version: 'asc' }],
  })
  return ok(docs.map((d) => ({ ...d, payload: parseJsonSafe(d.payload, {}) })))
}

const issueSchema = z.object({
  actorTenantId: z.string(),
  type: z.enum(DOC_TYPES),
  title: z.string().optional(),
  nativeRef: z.string().optional(),
  payload: z.record(z.string(), z.unknown()),
  supersedesId: z.string().optional(),
})

/** Simple deterministic-ish integrity digest for a synthetic document payload. */
function payloadDigest(payload: unknown): string {
  const input = JSON.stringify(payload)
  let h1 = 0x811c9dc5
  let h2 = 0x01000193
  for (let i = 0; i < input.length; i++) {
    h1 = (h1 ^ input.charCodeAt(i)) * 16777619 >>> 0
    h2 = (h2 + input.charCodeAt(i) * (i + 7)) >>> 0
  }
  return `sha-synth-${h1.toString(16)}${h2.toString(16)}`
}

/**
 * POST /api/sgtx/cases/[id]/documents — the source owner issues a NEW document
 * version (§9.2). Issued documents are immutable; a correction is always a new
 * linked version that supersedes its predecessor.
 */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  const body = await req.json().catch(() => null)
  const parsed = issueSchema.safeParse(body)
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? 'Invalid payload', 422)
  const input = parsed.data

  const { error } = await assertCaseAccess(id, input.actorTenantId)
  if (error) return error

  // §9.1 — only the source owner (by portal type) may issue this document type.
  const actor = await getTenant(input.actorTenantId)
  const allowedPortals = ISSUE_AUTHORITY[input.type] ?? []
  if (!actor || !allowedPortals.includes(actor.portalType)) {
    return fail('Only the source owner may issue this document type (§9.1)', 403)
  }

  // Optional supersession link — must point at a same-type document on this case.
  let supersedes: DocumentRecord | null = null
  if (input.supersedesId) {
    supersedes = await db.documentRecord.findFirst({
      where: { id: input.supersedesId, caseId: id, type: input.type },
    })
    if (!supersedes) {
      return fail('supersedesId must reference an existing document of the same type on this case (§9.2)', 400)
    }
  }

  // §9.2 — version = max existing version for caseId+type, plus one. Never overwrite.
  const latest = await db.documentRecord.findFirst({
    where: { caseId: id, type: input.type },
    orderBy: { version: 'desc' },
    select: { version: true },
  })
  const version = (latest?.version ?? 0) + 1

  const doc = await db.documentRecord.create({
    data: {
      caseId: id,
      type: input.type,
      issuerTenantId: input.actorTenantId,
      version,
      parentDocumentId: supersedes?.id ?? null,
      status: 'ISSUED',
      nativeRef: input.nativeRef ?? null,
      issueDate: new Date(),
      title: input.title ?? `${input.type} v${version} (synthetic)`,
      digest: payloadDigest(input.payload),
      payload: JSON.stringify(input.payload),
      isSynthetic: true,
    },
  })

  // The predecessor is retired — its content survives in history, untouched.
  if (supersedes) {
    await db.documentRecord.update({
      where: { id: supersedes.id },
      data: { status: 'SUPERSEDED' },
    })
  }

  await audit({
    caseId: id,
    actorTenantId: input.actorTenantId,
    action: 'DOC_VERSION_ISSUED',
    targetType: 'DocumentRecord',
    targetId: doc.id,
    detail: { type: input.type, version, supersedesId: input.supersedesId ?? null },
  })

  return ok({ ...doc, payload: input.payload }, { status: 201 })
}
