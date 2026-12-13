// ═════════════════════════════════════════════════════════════════════════════
// Provider handoff processing — PROVIDER SIMULATOR (§13, §23.2 step 8).
// The mock external institution (bank / licensed PSP) acts for itself: it
// creates its OWN batch references, instruction refs, EndToEndIds/UETRs and
// initial status events. SGTX core never constructs order references
// (Part 34.5, MVP-05).
//
// NOTE: idempotent replay returns the previously created orders (MVP-08) —
// calling this endpoint twice never duplicates a batch or instruction.
// ═════════════════════════════════════════════════════════════════════════════

import { db } from '@/lib/db'
import { assertCaseAccess, fail, getTenant, ok } from '@/lib/sgtx/api'
import { simulatorProcessHandoff } from '@/lib/sgtx/financial'
import { z } from 'zod'

export const dynamic = 'force-dynamic'

const simulateSchema = z.object({
  actorTenantId: z.string(),
  handoffId: z.string(),
})

/** POST /api/sgtx/cases/[id]/handoff/simulate — the provider processes its handoff (§23.2 step 8). */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  const body = await req.json().catch(() => null)
  const parsed = simulateSchema.safeParse(body)
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? 'Invalid payload', 422)
  const input = parsed.data

  const { error } = await assertCaseAccess(id, input.actorTenantId)
  if (error) return error

  const handoff = await db.providerHandoffReference.findUnique({
    where: { id: input.handoffId },
    include: { group: true },
  })
  if (!handoff || handoff.group.caseId !== id) {
    return fail('Handoff not found on this trade case', 404)
  }

  // MVP-05 — the provider simulator owns order creation and acts only for itself.
  const actor = await getTenant(input.actorTenantId)
  if (input.actorTenantId !== handoff.providerTenantId && actor?.portalType !== 'ADM') {
    return fail('Only the provider simulator may create its own orders (MVP-05)', 403)
  }

  try {
    // Idempotent (MVP-08): replay returns the previously created orders.
    const result = await simulatorProcessHandoff(input.handoffId)
    return ok(result)
  } catch (e) {
    return fail(e instanceof Error ? e.message : 'Simulator failed', 400)
  }
}
