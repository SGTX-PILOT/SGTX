// SGTX Domain→Workflow Event Bridge — Task 4-B
// ============================================================================
// The canonical 11-step cross-portal workflow (G0→G7, see
// src/lib/sgtx/cross-portal-workflow.ts) is COMPUTED from TradeEvent rows.
// Before this bridge existed, those events were only written by the manual
// workflow-advance endpoint — the workflow was a disconnected button that
// did not reflect real domain state.
//
// This module is the shared, IDEMPOTENT glue between domain routes and the
// canonical workflow: when a domain route reaches a success state that
// corresponds to a workflow gate (lab results pass, QC passes, financing is
// disbursed, customs declarations are submitted/cleared, milestones are
// confirmed, contracts lock, deliveries are accepted), the route ALSO writes
// the canonical hash-chained TradeEvent via recordTradeEvent().
//
// Idempotency contract:
//   • bridgeDomainEvent writes an event ONLY if no event of that
//     (ustn, eventType) pair exists yet — domain routes are retried and
//     replays must never duplicate canonical events.
//   • seedDeliveryAcceptance creates a pending (DELIVERED-state)
//     DeliveryAcceptance row ONLY if none exists for the USTN.
//
// Failure contract (CRITICAL):
//   • Both functions try/catch EVERYTHING and NEVER throw. A bridge failure
//     logs a warning and returns a not-written result — it must NEVER fail
//     the primary domain response that already succeeded.

import { db } from "@/lib/db";
import { recordTradeEvent } from "@/lib/sgtx/trade-events";
import { logger } from "@/lib/sgtx/logger";

// ---------------------------------------------------------------------------
// bridgeDomainEvent — idempotent domain→canonical TradeEvent writer
// ---------------------------------------------------------------------------
export async function bridgeDomainEvent(params: {
  ustn: string;
  eventType: string;
  description: string;
  actorGtid?: string | null;
  source?: string;
  metadata?: Record<string, any>;
}): Promise<{ written: boolean; alreadyPresent: boolean; id?: string }> {
  const { ustn, eventType, description, actorGtid, source, metadata } = params ?? ({} as any);

  if (!ustn || !eventType) {
    // Malformed call (e.g. a domain row with no resolvable USTN) — nothing to
    // bridge. Log at warn level because silent no-ops hide wiring bugs.
    logger.warn("[domain-event-bridge] called without ustn/eventType (no-op)", {
      ustn: ustn || null,
      eventType: eventType || null,
    });
    return { written: false, alreadyPresent: false };
  }

  try {
    // 1. Idempotency check — domain routes are retried; never duplicate a
    //    canonical (ustn, eventType) event. First match wins.
    const existing = await db.tradeEvent.findFirst({
      where: { ustn, eventType },
      orderBy: { createdAt: "desc" },
      select: { id: true },
    });
    if (existing?.id) {
      return { written: false, alreadyPresent: true, id: existing.id };
    }

    // 2. Append to the hash-chained ledger. recordTradeEvent itself never
    //    throws (returns null on failure).
    const created = await recordTradeEvent({
      ustn,
      eventType,
      description,
      actorGtid: actorGtid ?? null,
      source: source ?? "SYSTEM",
      metadata,
    });

    if (!created) {
      logger.warn("[domain-event-bridge] recordTradeEvent returned null (non-blocking)", {
        ustn,
        eventType,
      });
      return { written: false, alreadyPresent: false };
    }

    return { written: true, alreadyPresent: false, id: created.id };
  } catch (e: any) {
    // Never throw — the primary domain response must not fail because of us.
    logger.warn("[domain-event-bridge] failed to bridge domain event (non-blocking)", {
      ustn,
      eventType,
      error: e?.message || String(e),
    });
    return { written: false, alreadyPresent: false };
  }
}

// ---------------------------------------------------------------------------
// seedDeliveryAcceptance — create the pending POD-acceptance row for the buyer
// ---------------------------------------------------------------------------
// When the DELIVERED milestone is confirmed, the goods physically arrived —
// but the trade is NOT completed until the BUYER signs the Proof of Delivery
// (acceptDelivery: DELIVERED → ACCEPTED, which bridges TRADE_COMPLETED).
//
// This seeds the DeliveryAcceptance row the buyer will act on, so the buyer
// portal's delivery-acceptance surface has something to accept.
//
// Model note (prisma/schema.prisma "model DeliveryAcceptance"): there is NO
// "PENDING" status in this model — the §1 state machine is
//   DELIVERED → ACCEPTED | REJECTED | PARTIAL_ACCEPTANCE
// so the "pending acceptance" state IS status="DELIVERED" (the model default).
// Fields used are only ones present in the schema: ustn, tradeId,
// receiverGtid, condition, quality, status, notes.
export async function seedDeliveryAcceptance(params: {
  ustn: string;
  actorGtid?: string | null;
}): Promise<{ seeded: boolean; id?: string }> {
  const ustn = params?.ustn;
  if (!ustn) {
    logger.warn("[domain-event-bridge] seedDeliveryAcceptance called without ustn (no-op)");
    return { seeded: false };
  }

  try {
    // Resolve the trade — the acceptance belongs to the trade's BUYER.
    const trade = await db.trade.findUnique({
      where: { ustn },
      select: { id: true, buyerGtid: true },
    });
    if (!trade) {
      logger.warn("[domain-event-bridge] seedDeliveryAcceptance: trade not found", { ustn });
      return { seeded: false };
    }

    // Idempotency: if ANY acceptance row already exists for this USTN
    // (pending OR already accepted/rejected), do not create another.
    const existing = await db.deliveryAcceptance.findFirst({
      where: { ustn },
      select: { id: true },
    });
    if (existing?.id) {
      return { seeded: false, id: existing.id };
    }

    const row = await db.deliveryAcceptance.create({
      data: {
        ustn,
        tradeId: trade.id,
        receiverGtid: trade.buyerGtid,
        condition: "GOOD",
        quality: "ACCEPTABLE",
        // §1 state machine: DELIVERED is the pre-acceptance ("pending") state.
        status: "DELIVERED",
        notes:
          `Auto-seeded when the DELIVERED milestone was confirmed` +
          (params?.actorGtid ? ` by ${params.actorGtid}` : "") +
          ` — awaiting buyer proof-of-delivery (POD) acceptance.`,
      },
      select: { id: true },
    });

    return { seeded: true, id: row.id };
  } catch (e: any) {
    logger.warn("[domain-event-bridge] seedDeliveryAcceptance failed (non-blocking)", {
      ustn,
      error: e?.message || String(e),
    });
    return { seeded: false };
  }
}
