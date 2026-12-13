// ═════════════════════════════════════════════════════════════════════════════
// TradePayableGroup assembly (§13). The group is a NON-SUBMITTABLE bundle of
// business payable data + evidence references — never a payment batch.
//   · Only the PAYER assembles (§13.2); payer-consistency enforced inside
//     assemblePayableGroup (§13.3).
//   · Route eligibility is fail-closed (§13.9, MVP-15): an ineligible route is
//     rejected with a precise reason — never silently switched.
//   · Idempotent by unique key (MVP-08) — replay never duplicates.
// ═════════════════════════════════════════════════════════════════════════════

import { db } from '@/lib/db'
import { assertCaseAccess, fail, getTenant, ok, parseJsonSafe } from '@/lib/sgtx/api'
import { assemblePayableGroup } from '@/lib/sgtx/financial'
import { z } from 'zod'

export const dynamic = 'force-dynamic'

/** GET /api/sgtx/cases/[id]/payable-group?tenantId=… — latest group with items, handoffs, orders. */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  const { searchParams } = new URL(req.url)
  const tenantId = searchParams.get('tenantId')
  const { error } = await assertCaseAccess(id, tenantId)
  if (error) return error

  const group = await db.tradePayableGroup.findFirst({
    where: { caseId: id },
    orderBy: { createdAt: 'desc' },
    include: {
      items: { include: { financialObligation: { include: { obligation: true } } } },
      handoffRefs: {
        include: { externalOrders: { include: { statusEvents: { orderBy: { sourceEventTime: 'asc' } } } } },
      },
    },
  })
  if (!group) return ok(null)

  return ok({
    ...group,
    totalsByCurrency: parseJsonSafe(group.totalsByCurrency, {}),
    routeSnapshot: parseJsonSafe(group.routeSnapshot, []),
  })
}

const assembleSchema = z.object({
  actorTenantId: z.string(),
  routes: z
    .array(
      z.object({
        financialObligationId: z.string(),
        routeType: z.enum(['BANK_LED', 'LICENSED_PSP_LED', 'MANUAL_EXTERNAL']),
      }),
    )
    .min(1),
})

/** POST /api/sgtx/cases/[id]/payable-group — the payer assembles its payable group (§13). */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  const body = await req.json().catch(() => null)
  const parsed = assembleSchema.safeParse(body)
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? 'Invalid payload', 422)
  const input = parsed.data

  const { error } = await assertCaseAccess(id, input.actorTenantId)
  if (error) return error

  // Every financial obligation must exist and belong to this case.
  const obligations = await db.financialObligation.findMany({
    where: { id: { in: input.routes.map((r) => r.financialObligationId) } },
    include: { obligation: true },
  })
  const foundIds = new Set(obligations.map((o) => o.id))
  const onCase = obligations.filter((o) => o.caseId === id)
  const missing = input.routes
    .map((r) => r.financialObligationId)
    .filter((fid) => !foundIds.has(fid) || !onCase.some((o) => o.id === fid))
  if (missing.length || foundIds.size !== onCase.length) {
    return fail(`Financial obligation(s) not found on this case: ${missing.join(', ')}`, 400)
  }

  // §13.2 — only the payer (or the platform authority) may assemble.
  const actor = await getTenant(input.actorTenantId)
  const isPayer = onCase.every((o) => o.payerTenantId === input.actorTenantId)
  if (!isPayer && actor?.portalType !== 'ADM') {
    return fail('Only the payer may assemble a payable group (§13.2)', 403)
  }

  // §13.9 route eligibility — fail closed, never auto-switch (MVP-15).
  const hasBankLed = input.routes.some((r) => r.routeType === 'BANK_LED')
  const hasPspLed = input.routes.some((r) => r.routeType === 'LICENSED_PSP_LED')
  const [transferCapability, pisCapability] = await Promise.all([
    hasBankLed
      ? db.paymentProviderCapability.findFirst({ where: { serviceScope: 'TRANSFER', status: 'ACTIVE' } })
      : Promise.resolve(null),
    hasPspLed
      ? db.paymentProviderCapability.findFirst({ where: { serviceScope: 'PIS', status: 'ACTIVE' } })
      : Promise.resolve(null),
  ])
  for (const r of input.routes) {
    const fo = onCase.find((o) => o.id === r.financialObligationId)!
    const permitted = fo.permittedRoutes.split('|')
    if (!permitted.includes(r.routeType)) {
      return fail(
        `Route ${r.routeType} is not permitted for the ${fo.obligation.type} obligation (permitted: ${fo.permittedRoutes}) — fail closed, no auto-switch (§13.9, MVP-15)`,
        400,
      )
    }
    if (r.routeType === 'BANK_LED' && !transferCapability) {
      return fail('No ACTIVE TRANSFER capability registered — BANK_LED routing unavailable (fail closed, §13.9)', 400)
    }
    if (r.routeType === 'LICENSED_PSP_LED' && !pisCapability) {
      return fail('No ACTIVE PIS capability registered — LICENSED_PSP_LED routing unavailable (fail closed, §13.9)', 400)
    }
  }

  // assemblePayableGroup enforces payer consistency + idempotency and writes
  // its own PAYABLE_GROUP_ASSEMBLED audit event.
  let result
  try {
    result = await assemblePayableGroup(id, input.routes, input.actorTenantId)
  } catch (e) {
    return fail(e instanceof Error ? e.message : 'Assembly failed', 400)
  }

  // Advance the assembled group to the handoff-ready state (§4.2 payable-group family).
  await db.tradePayableGroup.update({
    where: { id: result.groupId },
    data: { status: 'READY_FOR_PROVIDER_HANDOFF' },
  })

  return ok({ groupId: result.groupId, created: result.created, status: 'READY_FOR_PROVIDER_HANDOFF' })
}
