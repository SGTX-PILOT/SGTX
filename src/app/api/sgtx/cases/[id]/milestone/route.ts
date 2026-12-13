// ═════════════════════════════════════════════════════════════════════════════
// Shipment milestone confirmation (§5.2.3 milestone machine + authority
// matrix). The carrier/portal that OWNS the milestone confirms it; SGTX
// records the event and never infers milestones from third-party data
// (AIS corroboration is provisional only, I-15).
// ═════════════════════════════════════════════════════════════════════════════

import { db } from '@/lib/db'
import { assertCaseAccess, audit, fail, getTenant, ok, parseJsonSafe } from '@/lib/sgtx/api'
import { canAdvanceMilestone } from '@/lib/sgtx/states'
import { z } from 'zod'

export const dynamic = 'force-dynamic'

const milestoneSchema = z.object({
  actorTenantId: z.string(),
  shipmentId: z.string(),
  milestone: z.string(),
  note: z.string().optional(),
})

// §5.2.3 authority matrix — which portal (or case party role) may confirm
// which milestone. Anything not listed defaults to the platform authority.
const MILESTONE_AUTHORITY: Record<string, { portals: string[]; roles: string[]; label: string }> = {
  LOADED: { portals: ['SHIP'], roles: ['CARRIER'], label: 'SHIP portal or CARRIER party' },
  DEPARTED: { portals: ['SHIP'], roles: ['CARRIER'], label: 'SHIP portal or CARRIER party' },
  ARRIVED: { portals: ['SHIP'], roles: ['CARRIER'], label: 'SHIP portal or CARRIER party' },
  BOOKED: { portals: ['LSP', 'SHIP'], roles: ['LSP', 'CARRIER'], label: 'LSP or SHIP portal' },
  CUSTOMS_SUBMITTED: { portals: ['CBR', 'ADM'], roles: ['BROKER'], label: 'CBR or ADM portal' },
  CUSTOMS_IMPORT: { portals: ['CBR', 'ADM'], roles: ['BROKER'], label: 'CBR or ADM portal' },
  DELIVERED: { portals: ['BUYER', 'LSP', 'ADM'], roles: ['BUYER', 'LSP'], label: 'BUYER, LSP or ADM portal' },
  // AIS corroboration is provisional (I-15) — carrier remains the authority.
  IN_TRANSIT: { portals: ['SHIP', 'LSP', 'ADM'], roles: ['CARRIER', 'LSP'], label: 'SHIP, LSP or ADM portal (AIS corroboration is provisional, I-15)' },
}
const DEFAULT_AUTHORITY = { portals: ['ADM'], roles: [], label: 'ADM portal' }

/** POST /api/sgtx/cases/[id]/milestone — confirm a shipment milestone (§5.2.3). */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  const body = await req.json().catch(() => null)
  const parsed = milestoneSchema.safeParse(body)
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? 'Invalid payload', 422)
  const input = parsed.data

  const { error, tradeCase } = await assertCaseAccess(id, input.actorTenantId)
  if (error) return error

  const shipment = await db.shipmentContext.findFirst({
    where: { id: input.shipmentId, caseId: id },
  })
  if (!shipment) return fail('Shipment not found on this trade case', 404)

  // §5.2.3 sequence — milestones advance one step at a time (or cancel).
  if (!canAdvanceMilestone(shipment.status, input.milestone)) {
    return fail(
      `Milestone transition not allowed: ${shipment.status} → ${input.milestone} (§5.2.3 sequence)`,
      409,
    )
  }

  // Authority matrix — actor portal type or case-party role must match.
  const actor = await getTenant(input.actorTenantId)
  const party = await db.tradeParty.findFirst({ where: { caseId: id, tenantId: input.actorTenantId } })
  const authority = MILESTONE_AUTHORITY[input.milestone] ?? DEFAULT_AUTHORITY
  const authorized =
    authority.portals.includes(actor?.portalType ?? '') || authority.roles.includes(party?.participantRole ?? '')
  if (!authorized) {
    return fail(`Milestone ${input.milestone} may only be confirmed by the ${authority.label} (§5.2.3)`, 403)
  }

  // Append the milestone event to the immutable event trail.
  const events = parseJsonSafe<Array<Record<string, unknown>>>(shipment.events, [])
  const note = input.note ?? `${input.milestone} confirmed via SGTX coordination portal`
  events.push({ status: input.milestone, at: new Date().toISOString(), by: input.actorTenantId, note })

  const updated = await db.shipmentContext.update({
    where: { id: shipment.id },
    data: {
      status: input.milestone,
      statusDetail: input.note ?? input.milestone,
      events: JSON.stringify(events),
    },
  })

  // DELIVERED side effects: case phase advances (≥6) and delivery-triggered
  // obligations fall due (milestone→release map §25.4).
  let obligationsReleased = 0
  if (input.milestone === 'DELIVERED') {
    if (tradeCase && tradeCase.phase < 6) {
      await db.tradeCase.update({ where: { id }, data: { phase: 6 } })
    }
    const released = await db.obligation.updateMany({
      where: { caseId: id, status: 'OPEN', triggerCondition: { contains: 'Delivery' } },
      data: { status: 'DUE' },
    })
    obligationsReleased = released.count
  }

  await audit({
    caseId: id,
    actorTenantId: input.actorTenantId,
    action: 'MILESTONE_CONFIRMED',
    targetType: 'ShipmentContext',
    targetId: shipment.id,
    detail: { shipmentId: shipment.id, milestone: input.milestone, note, obligationsReleased },
  })

  return ok({ ...updated, events, obligationsReleased })
}
