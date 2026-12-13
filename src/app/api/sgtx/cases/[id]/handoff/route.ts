// ═════════════════════════════════════════════════════════════════════════════
// Provider handoff opening (§15.1). The handoff is PAYER-CONTROLLED: SGTX
// creates no session, redirect or deep-link — it records the payer's
// acknowledgement that it will open the provider's channel itself.
// ═════════════════════════════════════════════════════════════════════════════

import { db } from '@/lib/db'
import { assertCaseAccess, fail, getTenant, ok } from '@/lib/sgtx/api'
import { openProviderHandoff } from '@/lib/sgtx/financial'
import { z } from 'zod'

export const dynamic = 'force-dynamic'

const handoffSchema = z.object({
  actorTenantId: z.string(),
  providerTenantId: z.string(),
  routeType: z.enum(['BANK_LED', 'LICENSED_PSP_LED']),
})

/** POST /api/sgtx/cases/[id]/handoff — the payer opens a provider handoff (§15.1). */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  const body = await req.json().catch(() => null)
  const parsed = handoffSchema.safeParse(body)
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? 'Invalid payload', 422)
  const input = parsed.data

  const { error } = await assertCaseAccess(id, input.actorTenantId)
  if (error) return error

  // Latest payable group on the case — must exist before any handoff.
  const group = await db.tradePayableGroup.findFirst({
    where: { caseId: id },
    orderBy: { createdAt: 'desc' },
    include: { items: true },
  })
  if (!group) return fail('No payable group on this case — assemble one first (§13)', 404)

  // §15.1 — payer-controlled: only the group's payer (or ADM) may open a handoff.
  const actor = await getTenant(input.actorTenantId)
  if (group.payerTenantId !== input.actorTenantId && actor?.portalType !== 'ADM') {
    return fail('Only the payer of the payable group may open a provider handoff (§15.1)', 403)
  }

  // The provider portal must actually serve the requested route type.
  const provider = await getTenant(input.providerTenantId)
  if (!provider) return fail('Unknown provider tenant', 404)
  const requiredPortal = input.routeType === 'BANK_LED' ? 'BANK' : 'PFI'
  if (provider.portalType !== requiredPortal) {
    return fail(
      `Provider portal ${provider.portalType} cannot serve ${input.routeType} — requires a ${requiredPortal} portal (§13.9)`,
      400,
    )
  }

  // At least one group item must be routed to this route type.
  if (!group.items.some((i) => i.routeType === input.routeType)) {
    return fail(`No obligations in the payable group are routed via ${input.routeType} (§13.9)`, 400)
  }

  let handoffId: string
  try {
    handoffId = await openProviderHandoff(group.id, input.providerTenantId, input.routeType, input.actorTenantId)
  } catch (e) {
    return fail(e instanceof Error ? e.message : 'Handoff failed', 409)
  }

  return ok({ handoffId })
}
