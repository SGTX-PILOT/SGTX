import { db } from '@/lib/db'
import { audit, fail, ok } from '@/lib/sgtx/api'
import { z } from 'zod'

/** GET /api/sgtx/cases?tenantId=… — cases where the tenant participates. */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const tenantId = searchParams.get('tenantId')
  if (!tenantId) return fail('tenantId is required', 400)

  const parties = await db.tradeParty.findMany({ where: { tenantId }, select: { caseId: true } })
  const caseIds = new Set(parties.map((p) => p.caseId))
  const asPrincipal = await db.tradeCase.findMany({
    where: { OR: [{ buyerTenantId: tenantId }, { sellerTenantId: tenantId }] },
    select: { id: true },
  })
  asPrincipal.forEach((c) => caseIds.add(c.id))

  const cases = await db.tradeCase.findMany({
    where: { id: { in: [...caseIds] } },
    include: {
      exceptions: true,
      shipments: true,
      obligations: { include: { financial: true } },
    },
    orderBy: { updatedAt: 'desc' },
  })
  // TradeCase has no buyer/seller relation — resolve both principals in JS
  // so the response keeps the same { …case, buyer, seller } shape.
  const tenantIds = [...new Set(cases.flatMap((c) => [c.buyerTenantId, c.sellerTenantId]))]
  const tenants = await db.tenant.findMany({ where: { id: { in: tenantIds } } })
  const tenantById = new Map(tenants.map((t) => [t.id, t]))
  return ok(cases.map((c) => ({
    ...c,
    buyer: tenantById.get(c.buyerTenantId) ?? null,
    seller: tenantById.get(c.sellerTenantId) ?? null,
  })))
}

const createSchema = z.object({
  actorTenantId: z.string(),
  sellerTenantId: z.string(),
  commodity: z.string().min(2),
  hsCode: z.string().min(3),
  incoterm: z.string(),
  originCountry: z.string().length(2),
  destinationCountry: z.string().length(2),
  portLoad: z.string().optional(),
  portDischarge: z.string().optional(),
  quantityValue: z.number().positive(),
  tolerancePct: z.number().min(0).max(100).default(0),
  unitPrice: z.number().positive(),
  currency: z.string().length(3).default('USD'),
  paymentTerms: z.string().default('Documents against payment'),
  deliveryWindow: z.string().optional(),
  criticality: z.enum(['NORMAL', 'PRIORITY', 'CRITICAL']).default('NORMAL'),
  temperatureC: z.number().optional(),
  labPanel: z.array(z.string()).default([]),
  qcScope: z.string().optional(),
})

/** POST /api/sgtx/cases — buyer creates a purchase requirement (§23.2 step 1). */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null)
  const parsed = createSchema.safeParse(body)
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? 'Invalid payload', 422)
  const input = parsed.data

  const buyer = await db.tenant.findUnique({ where: { id: input.actorTenantId } })
  const seller = await db.tenant.findUnique({ where: { id: input.sellerTenantId } })
  if (!buyer || buyer.portalType !== 'BUYER') return fail('Only a BUYER portal may create a purchase requirement', 403)
  if (!seller) return fail('Unknown seller', 404)

  const seq = (await db.tradeCase.count()) + 1
  const caseRef = `TRD-2026-${String(seq).padStart(4, '0')}`

  const tradeCase = await db.tradeCase.create({
    data: {
      caseRef,
      buyerTenantId: buyer.id,
      sellerTenantId: seller.id,
      status: 'PROPOSED',
      phase: 1,
      commodity: input.commodity,
      hsCode: input.hsCode,
      incoterm: input.incoterm,
      originCountry: input.originCountry,
      destinationCountry: input.destinationCountry,
      portLoad: input.portLoad,
      portDischarge: input.portDischarge,
      quantityValue: input.quantityValue,
      tolerancePct: input.tolerancePct,
      unitPrice: input.unitPrice,
      currency: input.currency,
      totalValue: input.quantityValue * input.unitPrice,
      paymentTerms: input.paymentTerms,
      deliveryWindow: input.deliveryWindow,
      criticality: input.criticality,
      temperatureC: input.temperatureC,
    },
  })

  await db.tradeParty.createMany({
    data: [
      { caseId: tradeCase.id, tenantId: buyer.id, participantRole: 'BUYER', status: 'ACCEPTED', acceptedAt: new Date() },
      { caseId: tradeCase.id, tenantId: seller.id, participantRole: 'SELLER', status: 'INVITED' },
    ],
  })

  if (input.labPanel.length) {
    await db.requirement.createMany({
      data: input.labPanel.map((analyte) => ({
        caseId: tradeCase.id, type: 'LAB_PANEL', parameter: analyte,
        sourceClause: 'Buyer request — G1U4 lab panel gate', ownerTenantId: buyer.id,
      })),
    })
  }
  if (input.qcScope) {
    await db.requirement.create({
      data: {
        caseId: tradeCase.id, type: 'QC_SCOPE', parameter: input.qcScope,
        sourceClause: 'Buyer request — G1U5 QC scope gate', ownerTenantId: buyer.id,
      },
    })
  }
  await db.caseGovernorDecision.create({
    data: {
      caseId: tradeCase.id, gateId: 'G1U4', decision: input.labPanel.length ? 'ALLOW' : 'CONDITIONAL',
      reason: input.labPanel.length
        ? `Lab panel locked at request: ${input.labPanel.join(', ')}.`
        : 'No lab panel defined — quality gates will be conditional.',
      actorTenantId: buyer.id,
    },
  })

  await audit({
    caseId: tradeCase.id, actorTenantId: buyer.id, action: 'CASE_CREATED', targetType: 'TradeCase',
    targetId: tradeCase.id,
    detail: { caseRef, requestUuid: tradeCase.requestUuid, note: 'Phase 0/1 — no USTN before lock' },
  })

  return ok(tradeCase, { status: 201 })
}
