// ═════════════════════════════════════════════════════════════════════════════
// Provider status emission (§14.5, §25.11 6.6–6.7). The PROVIDER emits a
// source-originated status for its OWN order; SGTX records it verbatim and
// maps it to the financial-obligation state — it never infers a stronger
// state than the source reported.
//   · FINALITY GUARD (MVP-06/07): once a final source status (settled /
//     rejected / returned / reversed) is recorded, no further status mutation
//     is possible on that order.
// ═════════════════════════════════════════════════════════════════════════════

import type { FinancialObligation } from '@prisma/client'
import { db } from '@/lib/db'
import { assertCaseAccess, audit, fail, getTenant, ok } from '@/lib/sgtx/api'
import { applySourceStatus } from '@/lib/sgtx/financial'
import { SOURCE_STATUS_MAP } from '@/lib/sgtx/states'
import { z } from 'zod'

export const dynamic = 'force-dynamic'

// §25.11 6.7 — statuses that close a provider order for good.
const FINAL_SOURCE_STATUSES = ['settled', 'rejected', 'returned', 'reversed']

const statusSchema = z.object({
  actorTenantId: z.string(),
  nativeStatus: z.string(),
})

/** POST /api/sgtx/cases/[id]/orders/[orderId]/status — provider emits its own order status (§14.5). */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string; orderId: string }> },
) {
  const { id, orderId } = await params
  const body = await req.json().catch(() => null)
  const parsed = statusSchema.safeParse(body)
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? 'Invalid payload', 422)
  const input = parsed.data

  const { error } = await assertCaseAccess(id, input.actorTenantId)
  if (error) return error

  const order = await db.externalPaymentOrderReference.findFirst({
    where: { id: orderId, caseId: id },
  })
  if (!order) return fail('Payment order not found on this trade case', 404)

  // Only the owning provider (or ADM) may emit statuses for its order.
  const actor = await getTenant(input.actorTenantId)
  if (order.providerTenantId !== input.actorTenantId && actor?.portalType !== 'ADM') {
    return fail('Only the owning provider may emit a status for its own order (§14.5)', 403)
  }

  // The native status must exist in the canonical §14.5 mapping.
  const mapping = SOURCE_STATUS_MAP[input.nativeStatus]
  if (!mapping) {
    return fail(
      `Unknown native status "${input.nativeStatus}" — valid keys: ${Object.keys(SOURCE_STATUS_MAP).join(', ')} (§14.5)`,
      422,
    )
  }

  // FINALITY GUARD (MVP-06/07, §25.11 6.7) — no mutation after a final status.
  const finalEvents = await db.externalPaymentStatusEvent.findMany({
    where: { orderRefId: order.id, nativeStatus: { in: FINAL_SOURCE_STATUSES } },
  })
  if (finalEvents.length > 0) {
    return fail('Final source status already recorded — no status mutation after finality (§25.11 6.7)', 409)
  }

  // Record the source event verbatim — SGTX records, it does not originate.
  const event = await db.externalPaymentStatusEvent.create({
    data: {
      orderRefId: order.id,
      sourceProviderTenantId: input.actorTenantId,
      nativeStatus: input.nativeStatus,
      sourceEventId: `EVT-${order.id.slice(0, 8)}-${Date.now().toString(36)}`,
      sourceEventTime: new Date(),
      evidenceDigest: `sha-synth-${order.id}-${input.nativeStatus}`,
      matchStatus: 'MATCHED',
      matchedObligationId: order.linkedObligationId,
      payload: JSON.stringify({ providerEmitted: true, status: input.nativeStatus }),
    },
  })

  const updatedOrder = await db.externalPaymentOrderReference.update({
    where: { id: order.id },
    data: {
      nativeStatus: input.nativeStatus,
      nativeStatusLabel: mapping.label,
    },
  })

  // order.linkedObligationId references the OBLIGATION id (not the financial
  // obligation id) on simulator-created orders — resolve the FinancialObligation
  // by obligationId. (Seeded fixture orders store the financial-obligation id,
  // so we accept either — both resolve to exactly one financial obligation.)
  let financialObligation: FinancialObligation | null = null
  if (order.linkedObligationId) {
    financialObligation = await db.financialObligation.findFirst({
      where: {
        OR: [{ obligationId: order.linkedObligationId }, { id: order.linkedObligationId }],
      },
    })
    if (financialObligation) {
      await applySourceStatus(financialObligation.id, input.nativeStatus, input.actorTenantId)
      financialObligation = await db.financialObligation.findUnique({
        where: { id: financialObligation.id },
      })
    }
  }

  await audit({
    caseId: id,
    actorTenantId: input.actorTenantId,
    action: 'PROVIDER_STATUS_EMITTED',
    targetType: 'ExternalPaymentOrderReference',
    targetId: order.id,
    detail: {
      orderId: order.id,
      nativeStatus: input.nativeStatus,
      mappedSgtxStatus: mapping.sgtx,
      final: mapping.final,
      obligationId: order.linkedObligationId ?? null,
      eventId: event.id,
    },
  })

  return ok({
    order: updatedOrder,
    event,
    financialObligation: financialObligation
      ? { id: financialObligation.id, obligationId: financialObligation.obligationId, status: financialObligation.status }
      : null,
  })
}
