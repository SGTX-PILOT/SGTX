// ═════════════════════════════════════════════════════════════════════════════
// Exception workflow transitions (§4.2 exception family).
//   · Forward-only state machine; skipping ahead is allowed, going back never.
//   · ACCEPTED_BY_AUTHORITY / CLOSED are authority transitions: only the
//     contracting parties (buyer/seller) or the platform authority (ADM) may
//     perform them. Owners and providers may drive the case up to
//     RESOLUTION_PROPOSED.
// ═════════════════════════════════════════════════════════════════════════════

import { db } from '@/lib/db'
import { assertCaseAccess, audit, fail, getTenant, ok, parseJsonSafe } from '@/lib/sgtx/api'
import { z } from 'zod'

export const dynamic = 'force-dynamic'

// §4.2 canonical exception order (index = progress; never move backwards).
const EXCEPTION_ORDER = [
  'OPEN', 'ACKNOWLEDGED', 'INVESTIGATING', 'RESPONSE_RECEIVED',
  'RESOLUTION_PROPOSED', 'ACCEPTED_BY_AUTHORITY', 'CLOSED',
] as const

type ExceptionAction = (typeof EXCEPTION_ORDER)[number]

const transitionSchema = z.object({
  actorTenantId: z.string(),
  exceptionId: z.string(),
  action: z.enum([
    'ACKNOWLEDGED', 'INVESTIGATING', 'RESPONSE_RECEIVED',
    'RESOLUTION_PROPOSED', 'ACCEPTED_BY_AUTHORITY', 'CLOSED',
  ]),
  note: z.string().optional(),
})

/** POST /api/sgtx/cases/[id]/exceptions — one forward transition on an exception. */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  const body = await req.json().catch(() => null)
  const parsed = transitionSchema.safeParse(body)
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? 'Invalid payload', 422)
  const input = parsed.data

  const { error, tradeCase } = await assertCaseAccess(id, input.actorTenantId)
  if (error) return error

  const exception = await db.exceptionCase.findFirst({
    where: { id: input.exceptionId, caseId: id },
  })
  if (!exception) return fail('Exception not found on this trade case', 404)

  // Forward-only guard (§4.2): skipping ahead is fine, backwards never.
  const fromIdx = EXCEPTION_ORDER.indexOf(exception.status as ExceptionAction)
  const toIdx = EXCEPTION_ORDER.indexOf(input.action)
  if (toIdx <= fromIdx) {
    return fail(
      `Backward or repeated exception transition not allowed: ${exception.status} → ${input.action} (§4.2 exception family)`,
      409,
    )
  }

  // Authority matrix (§4.2 'authorized parties'): buyer/seller/ADM only.
  if (input.action === 'ACCEPTED_BY_AUTHORITY' || input.action === 'CLOSED') {
    const actor = await getTenant(input.actorTenantId)
    const isContractingParty =
      tradeCase?.buyerTenantId === input.actorTenantId || tradeCase?.sellerTenantId === input.actorTenantId
    if (!isContractingParty && actor?.portalType !== 'ADM') {
      return fail(
        'Only the contracting parties (buyer/seller) or the platform authority may accept or close an exception (§4.2)',
        403,
      )
    }
  }

  // Merge the transition into the resolution trail — full decision history (MVP-11).
  const prev = parseJsonSafe<{ transitions?: unknown[] } & Record<string, unknown>>(exception.resolution, {})
  const resolution = {
    ...prev,
    transitions: [
      ...(prev.transitions ?? []),
      { action: input.action, note: input.note ?? null, by: input.actorTenantId, at: new Date().toISOString() },
    ],
  }

  const updated = await db.exceptionCase.update({
    where: { id: exception.id },
    data: { status: input.action, resolution: JSON.stringify(resolution) },
  })

  await audit({
    caseId: id,
    actorTenantId: input.actorTenantId,
    action: 'EXCEPTION_STATE_CHANGED',
    targetType: 'ExceptionCase',
    targetId: exception.id,
    detail: { exceptionId: exception.id, from: exception.status, to: input.action, note: input.note ?? null },
  })

  return ok({ ...updated, resolution })
}
