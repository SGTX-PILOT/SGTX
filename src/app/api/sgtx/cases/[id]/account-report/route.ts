// ═════════════════════════════════════════════════════════════════════════════
// Bank account-report ingestion (§23.2 step 10). A fictional bank portal
// submits account-statement lines; SGTX matches them against provider
// instruction references by EXACT match only — unmatched lines become
// BANK_STATUS_UNMATCHED findings and are quarantined for review (never
// guessed, MVP-07).
// ═════════════════════════════════════════════════════════════════════════════

import { db } from '@/lib/db'
import { assertCaseAccess, fail, getTenant, ok } from '@/lib/sgtx/api'
import { ingestAccountReport } from '@/lib/sgtx/financial'
import { SOURCE_STATUS_MAP } from '@/lib/sgtx/states'
import { z } from 'zod'

export const dynamic = 'force-dynamic'

const NATIVE_STATUSES = Object.keys(SOURCE_STATUS_MAP) as [string, ...string[]]

const reportSchema = z.object({
  actorTenantId: z.string(),
  lines: z
    .array(
      z.object({
        instructionRef: z.string().min(1),
        amount: z.number(),
        currency: z.string().length(3),
        status: z.enum(NATIVE_STATUSES),
      }),
    )
    .min(1)
    .max(20),
})

/** POST /api/sgtx/cases/[id]/account-report — a BANK portal ingests a fictional account report (§23.2 step 10). */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  const body = await req.json().catch(() => null)
  const parsed = reportSchema.safeParse(body)
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? 'Invalid payload', 422)
  const input = parsed.data

  const { error } = await assertCaseAccess(id, input.actorTenantId)
  if (error) return error

  // Only a bank portal may submit an account report.
  const actor = await getTenant(input.actorTenantId)
  if (actor?.portalType !== 'BANK') {
    return fail('Only a BANK portal may ingest an account report (§23.2 step 10)', 403)
  }

  // Unmatched lines create findings attached to the latest reconciliation run —
  // guarantee a run exists first so the finding always has a valid parent.
  const latestRun = await db.reconciliationRun.findFirst({
    where: { caseId: id },
    orderBy: { startedAt: 'desc' },
  })
  if (!latestRun) {
    await db.reconciliationRun.create({
      data: {
        caseId: id,
        rulePack: 'sgtx-rules',
        ruleVersion: '1.0.0',
        findingsSummary: JSON.stringify({ total: 0 }),
      },
    })
  }

  let result: { matched: string[]; unmatched: string[] }
  try {
    result = await ingestAccountReport(id, input.actorTenantId, input.lines)
  } catch (e) {
    return fail(e instanceof Error ? e.message : 'Account report ingestion failed', 400)
  }

  // Evidence record — the report itself is evidence, not a status source of truth.
  const evidence = await db.evidenceRecord.create({
    data: {
      caseId: id,
      sourceTenantId: input.actorTenantId,
      evidenceType: 'ACCOUNT_REPORT',
      payload: JSON.stringify({ lines: input.lines, matched: result.matched, unmatched: result.unmatched }),
      provenanceClass: 'SYNTHETIC_SOURCE',
      eventTime: new Date(),
      digest: `sha-synth-report-${Date.now().toString(36)}`,
    },
  })

  const summary =
    `Account report ingested: ${result.matched.length} line(s) matched by exact provider instruction reference` +
    (result.unmatched.length
      ? `; ${result.unmatched.length} unmatched line(s) quarantined for review — REVIEW_REQUIRED, no fuzzy matching (MVP-07).`
      : '.')

  return ok({ ...result, evidenceId: evidence.id, summary })
}
