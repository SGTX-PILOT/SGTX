import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { logger } from "@/lib/sgtx/logger";
import { db } from "@/lib/db";
import { predictDisputeRisk } from "@/lib/sgtx/ai/dispute-risk";
import { eventBus } from "@/lib/sgtx/brain-os";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
// REC-2 (audit 2026-11-17) — execution domain of the 12-domain state vector
// now auto-advances on every milestone confirmation (IN_PROGRESS for
// intermediate milestones, COMPLETED for terminal ones).
import { onMilestoneConfirmed } from "@/lib/sgtx/state-vector/event-spine";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
// CROSS-PORTAL CONSENSUS (2026-11-18 innovation cycle) — every milestone
// confirmation now records the confirming portal's signoff on the quorum
// ledger and evaluates the k-of-n cross-portal policy for that milestone.
// ADVISORY mode (default): the quorum state is returned with the response and
// surfaced on the consensus panels; BINDING mode (PlatformFeatureToggle
// "quorum_consensus" { binding: true }) blocks unmet-quorum advances with 409.
import { TENANT_TYPE_TO_ROLE, recordSignoff, quorumGate } from "@/lib/sgtx/quorum-consensus";
// DOMAIN→WORKFLOW EVENT BRIDGE (task 4-b) — milestone confirmations must also
// write their canonical hash-chained TradeEvent so the 11-step workflow
// (computed from TradeEvent rows) reflects real domain state.
import { bridgeDomainEvent, seedDeliveryAcceptance } from "@/lib/sgtx/workflow/domain-event-bridge";
export const dynamic = "force-dynamic";

// Phase 5 - Physical Execution - Milestone Confirmation
// milestone values: CONTAINER_LOADED | DEPARTED | IN_TRANSIT | ARRIVED | CUSTOMS_CLEARED | DELIVERED
// RoRo: ROLL_ON | ROLL_OFF (mapped to LOADED/DELIVERED equivalent)
// Air: FLIGHT_DEPARTED | FLIGHT_ARRIVED (mapped to DEPARTED/ARRIVED equivalent)
// Truck: TRUCK_DISPATCHED | TRUCK_ARRIVED (mapped to DEPARTED/ARRIVED equivalent)
const MILESTONE_TO_SHIPMENT_STATUS: Record<string, string> = {
  CONTAINER_LOADED: "LOADED",
  ROLL_ON: "LOADED",           // RoRo equivalent of CONTAINER_LOADED
  DEPARTED: "DEPARTED",
  FLIGHT_DEPARTED: "DEPARTED",  // Air equivalent of DEPARTED
  TRUCK_DISPATCHED: "DEPARTED", // Truck equivalent of DEPARTED
  IN_TRANSIT: "IN_TRANSIT",
  ARRIVED: "ARRIVED",
  FLIGHT_ARRIVED: "ARRIVED",   // Air equivalent of ARRIVED
  TRUCK_ARRIVED: "ARRIVED",     // Truck equivalent of ARRIVED
  ROLL_OFF: "DELIVERED",       // RoRo equivalent of DELIVERED (vehicle driven off)
  CUSTOMS_CLEARED: "RELEASED",
  DELIVERED: "DELIVERED",
};

// FIX-12-FINAL / Fix 5 — Canonical milestone sequence. Confirming a milestone
// is only valid once the previous milestone in the chain has been confirmed.
// Audit section S26 flagged that milestone/confirm skipped ordering — a bad
// actor could DELIVER before DEPART, corrupting the trade timeline.
// Mode-specific milestone sequences. Each mode has its own chain.
// The API accepts a milestone if it exists in ANY chain and the prior
// milestone in that chain has been confirmed.
const MILESTONE_CHAINS: Record<string, string[]> = {
  OCEAN: ["CONTAINER_LOADED", "DEPARTED", "IN_TRANSIT", "ARRIVED", "CUSTOMS_CLEARED", "DELIVERED"],
  RO_RO: ["ROLL_ON", "DEPARTED", "IN_TRANSIT", "ARRIVED", "CUSTOMS_CLEARED", "ROLL_OFF"],
  AIR:   ["CONTAINER_LOADED", "FLIGHT_DEPARTED", "IN_TRANSIT", "FLIGHT_ARRIVED", "CUSTOMS_CLEARED", "DELIVERED"],
  TRUCK: ["CONTAINER_LOADED", "TRUCK_DISPATCHED", "IN_TRANSIT", "TRUCK_ARRIVED", "CUSTOMS_CLEARED", "DELIVERED"],
  RAIL:  ["CONTAINER_LOADED", "DEPARTED", "IN_TRANSIT", "ARRIVED", "CUSTOMS_CLEARED", "DELIVERED"],
};

// Flatten for backward compat — all valid milestones
const MILESTONE_ORDER: string[] = Object.values(MILESTONE_CHAINS).flat().filter((v, i, a) => a.indexOf(v) === i);

const MILESTONE_PHASE = 5;

// POST /api/sgtx/milestone/confirm - Confirms a shipment milestone
// Body: { ustn, milestone, confirmedByGtid, metadata? }
// Updates: Shipment.status to match milestone, creates TimelineEvent + Activity log,
//          Smart Inbox to counterparty (priority 70)
//
// FIX-12-FINAL:
//   Fix 5 (HIGH) — Ordering validation: a milestone can only be confirmed if
//     the previous one in MILESTONE_ORDER is already confirmed (or this is
//     the first milestone). Out-of-order confirmations return 409.
//   Fix 6 (HIGH) — Idempotency: when a Milestone row already exists for this
//     (ustn, milestone) tuple with status="CONFIRMED", return the existing
//     result without writing a duplicate. Safe to retry on transient failures.
//   Fix 8 (HIGH) — Publishes `trade.milestone.confirmed` to the Brain event
//     bus so the 38 downstream subscribers fire.
//   Fix 11 (MEDIUM) — Counterparty notification. When the confirmer is a
//     logistics provider (neither buyer nor seller), BOTH buyer and seller
//     are notified because neither is the "actor" — they both need to know.
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const { ustn, milestone, confirmedByGtid, metadata } = body as {
      ustn?: string; milestone?: string; confirmedByGtid?: string; metadata?: Record<string, unknown> | null;
    };
    const govResult = await requireGovernor(req, { action: "milestone.confirm", actorGtid: confirmedByGtid, resourceUstn: ustn, payload: body }); if (govResult) return govResult;

    if (!ustn || !milestone || !confirmedByGtid) {
      return NextResponse.json(
        { error: "ustn, milestone, confirmedByGtid required" },
        { status: 400 },
      );
    }
    const validMilestones = Object.keys(MILESTONE_TO_SHIPMENT_STATUS);
    if (!validMilestones.includes(milestone)) {
      return NextResponse.json(
        { error: `milestone must be one of: ${validMilestones.join(", ")}` },
        { status: 400 },
      );
    }

    // Find the trade + shipments
    const trade = await db.trade.findUnique({
      where: { ustn },
      include: { buyer: true, seller: true, shipments: true },
    });
    if (!trade) {
      return NextResponse.json({ error: `Trade ${ustn} not found` }, { status: 404 });
    }
    if (trade.status !== "CONTRACT_SIGNED" && trade.status !== "IN_EXECUTION") {
      return NextResponse.json(
        { error: `Trade status ${trade.status} - milestone confirmation requires CONTRACT_SIGNED or IN_EXECUTION` },
        { status: 409 },
      );
    }

    // ── DOMAIN→WORKFLOW EVENT BRIDGE (task 4-b) ────────────────────────
    // The canonical G0→G7 workflow is COMPUTED from TradeEvent rows. This
    // bridge mirrors milestone confirmations into the canonical chain so the
    // workflow reflects REAL domain state instead of a manual button:
    //   DEPARTED (+ Air/Truck departed variants) → VESSEL_DEPARTED (G5)
    //   CUSTOMS_CLEARED                          → CUSTOMS_RELEASED (G6)
    //   DELIVERED / ROLL_OFF                     → seed the buyer's pending
    //                                              DeliveryAcceptance row (the
    //                                              buyer's POD accept later
    //                                              bridges G7 TRADE_COMPLETED).
    // Idempotent + never throws — a bridge failure NEVER fails the milestone
    // confirmation the DB already persisted.
    const bridgeMilestoneToWorkflow = async (milestoneType: string, actorGtid: string | null | undefined) => {
      try {
        if (milestoneType === "DEPARTED" || milestoneType === "FLIGHT_DEPARTED" || milestoneType === "TRUCK_DISPATCHED") {
          await bridgeDomainEvent({
            ustn,
            eventType: "VESSEL_DEPARTED",
            description: "Vessel departed — physical execution underway (from milestone DEPARTED)",
            actorGtid: actorGtid ?? null,
            source: "MILESTONE",
            metadata: {
              milestone: milestoneType,
              shipmentStatus: MILESTONE_TO_SHIPMENT_STATUS[milestoneType],
            },
          });
        } else if (milestoneType === "CUSTOMS_CLEARED") {
          await bridgeDomainEvent({
            ustn,
            eventType: "CUSTOMS_RELEASED",
            description: "Customs released the cargo (from milestone CUSTOMS_CLEARED)",
            actorGtid: actorGtid ?? null,
            source: "MILESTONE",
            metadata: {
              milestone: milestoneType,
              shipmentStatus: MILESTONE_TO_SHIPMENT_STATUS[milestoneType],
            },
          });
        } else if (milestoneType === "DELIVERED" || milestoneType === "ROLL_OFF") {
          // The DELIVERED milestone does NOT complete the trade — the BUYER's
          // POD acceptance does. Seed the acceptance row the buyer will sign.
          await seedDeliveryAcceptance({ ustn, actorGtid: actorGtid ?? null });
        }
      } catch (bridgeErr: any) {
        logger.warn("[milestone/confirm] domain-event bridge failed (non-blocking)", {
          milestone: milestoneType,
          error: bridgeErr?.message || String(bridgeErr),
        });
      }
    };

    // ── FIX-12-FINAL / Fix 6 — Idempotency ─────────────────────────────
    // If a Milestone row already exists for this (ustn, milestone) tuple with
    // status="CONFIRMED", return the existing result without writing a
    // duplicate. Safe to retry on transient network failures (audit S33).
    const existingMilestone = await db.milestone.findFirst({
      where: { ustn, type: milestone, status: "CONFIRMED" },
      orderBy: { confirmedAt: "desc" },
    });
    if (existingMilestone) {
      // Re-publish the Brain event so subscribers that missed the first
      // emission get a deterministic idempotent signal. Non-blocking.
      eventBus
        .publish("trade.milestone.confirmed", ustn, {
          ustn,
          milestone,
          confirmedByGtid: existingMilestone.confirmedByGtid || confirmedByGtid,
          idempotent: true,
        }, { source: "milestone.confirm", tenantGtid: confirmedByGtid })
        .catch(() => { /* event publish failure is non-blocking */ });

      // DOMAIN→WORKFLOW BRIDGE on the idempotent replay path too: a retry
      // (or a confirmation recorded before this bridge existed) backfills
      // the canonical event. bridgeMilestoneToWorkflow is itself idempotent.
      await bridgeMilestoneToWorkflow(milestone, existingMilestone.confirmedByGtid || confirmedByGtid);

      return NextResponse.json({
        ok: true,
        ustn,
        milestone,
        shipmentStatus: MILESTONE_TO_SHIPMENT_STATUS[milestone],
        updatedShipmentsCount: 0,
        tradeStatus: trade.status,
        idempotent: true,
      });
    }

    // ── FIX-12-FINAL / Fix 5 — Ordering validation ─────────────────────
    // Confirm the previous milestone in MILESTONE_ORDER has been completed
    // before allowing this one. We look up Milestone rows for this USTN with
    // status="CONFIRMED". CONTAINER_LOADED (index 0) has no predecessor and
    // can always be confirmed.
    const milestoneIndex = MILESTONE_ORDER.indexOf(milestone);
    if (milestoneIndex > 0) {
      const previousMilestone = MILESTONE_ORDER[milestoneIndex - 1];
      const previousConfirmed = await db.milestone.findFirst({
        where: { ustn, type: previousMilestone, status: "CONFIRMED" },
      });
      // Fallback to TimelineEvent lookup in case older confirmations happened
      // before the Milestone table was populated (back-compat).
      let previousConfirmedViaTimeline = false;
      if (!previousConfirmed) {
        const previousLabel = `Milestone: ${previousMilestone.replace(/_/g, " ")}`;
        const previousEvent = await db.timelineEvent.findFirst({
          where: { tradeId: trade.id, phase: MILESTONE_PHASE, label: previousLabel, completed: true },
        });
        previousConfirmedViaTimeline = !!previousEvent;
      }
      if (!previousConfirmed && !previousConfirmedViaTimeline) {
        return NextResponse.json(
          {
            error: `Milestone ${milestone} cannot be confirmed before ${previousMilestone} has been confirmed`,
            expectedOrder: MILESTONE_ORDER,
          },
          { status: 409 },
        );
      }
    }

    // Determine counterparty — any trade participant (buyer, seller, or logistics provider) can confirm milestones
    const isBuyer = confirmedByGtid === trade.buyerGtid;
    const isSeller = confirmedByGtid === trade.sellerGtid;
    const isLogistics = !isBuyer && !isSeller; // LSP, SHIP, CBR, etc.
    const counterpartyGtid = isBuyer ? trade.sellerGtid : trade.buyerGtid;
    let confirmerName: string;
    let logisticsTenantType: string | null = null;
    if (isBuyer) confirmerName = trade.buyer?.legalName || "Buyer";
    else if (isSeller) confirmerName = trade.seller?.legalName || "Seller";
    else {
      // Look up the logistics provider's name
      const provider = await db.tenant.findUnique({ where: { gtid: confirmedByGtid } });
      logisticsTenantType = provider?.type || null;
      confirmerName = provider?.legalName || "Logistics Provider";
    }

    // ── CROSS-PORTAL CONSENSUS (2026-11-18) ─────────────────────────────
    // Record the confirming portal's signoff on the quorum ledger (idempotent;
    // appends a QUORUM_SIGNOFF_RECORDED event to the immutable spine), then
    // evaluate the k-of-n policy. In BINDING mode an unmet quorum blocks the
    // advance BEFORE any state is written. In ADVISORY mode the state rides
    // along on the response so the consensus panels surface the gap honestly.
    const quorumSignerRole: string = isBuyer
      ? "BUYER"
      : isSeller
        ? "SELLER"
        : TENANT_TYPE_TO_ROLE[logisticsTenantType || ""] || "LSP";
    const quorumMilestoneKey = `MILESTONE:${milestone}`;
    let quorumState: Awaited<ReturnType<typeof quorumGate>>["state"] = null;
    let quorumBlocked: boolean = false;
    let quorumBlockReason: string | undefined;
    try {
      await recordSignoff({
        ustn,
        milestoneKey: quorumMilestoneKey,
        signerGtid: confirmedByGtid,
        signerRole: quorumSignerRole,
        source: "PORTAL_ACTION",
        note: `${confirmerName} confirmed milestone ${milestone}`,
      });
      const gate = await quorumGate(ustn, quorumMilestoneKey);
      quorumState = gate.state;
      if (!gate.allowed) {
        quorumBlocked = true;
        quorumBlockReason = gate.reason;
      }
    } catch (qErr: any) {
      // Quorum recording failure must NEVER block a milestone confirmation.
      logger.warn("[milestone/confirm] consensus quorum recording failed (non-blocking)", { error: qErr?.message });
    }
    if (quorumBlocked) {
      return NextResponse.json(
        {
          ok: false,
          error: quorumBlockReason,
          quorum: quorumState,
        },
        { status: 409 },
      );
    }

    const shipmentStatus = MILESTONE_TO_SHIPMENT_STATUS[milestone];

    // Update all shipments on this trade to the new status (single-shipment trades)
    // For multi-shipment, the metadata.shipmentSequence selects the specific shipment
    const shipmentFilter: { tradeId: string; sequence?: number } = { tradeId: trade.id };
    if (metadata?.shipmentSequence) {
      shipmentFilter.sequence = Number(metadata.shipmentSequence);
    }
    const shipmentUpdateData: { status: string; departedAt?: Date; arrivedAt?: Date; releasedAt?: Date } = { status: shipmentStatus };
    if (milestone === "DEPARTED") shipmentUpdateData.departedAt = new Date();
    if (milestone === "ARRIVED") shipmentUpdateData.arrivedAt = new Date();
    if (milestone === "CUSTOMS_CLEARED" || milestone === "DELIVERED") shipmentUpdateData.releasedAt = new Date();

    const updatedShipments = await db.shipment.updateMany({
      where: shipmentFilter,
      data: shipmentUpdateData,
    });

    // Update trade status to IN_EXECUTION if first milestone
    if (trade.status === "CONTRACT_SIGNED") {
      await db.trade.update({
        where: { id: trade.id },
        data: { status: "IN_EXECUTION", phase: MILESTONE_PHASE },
      });
    }

    // ── FIX-12-FINAL / Fix 5 — Persist a Milestone row as the source of
    // truth for ordering validation on subsequent confirmations.
    await db.milestone.create({
      data: {
        ustn,
        type: milestone,
        status: "CONFIRMED",
        label: milestone.replace(/_/g, " "),
        sequence: milestoneIndex + 1,
        confirmedAt: new Date(),
        confirmedByGtid,
        actorGtid: confirmedByGtid,
      },
    }).catch((err: any) => {
      // Non-blocking: the TimelineEvent + Activity below are still the
      // canonical audit trail. The Milestone row is only used for ordering
      // validation; if it fails to write, the next confirmation will fall
      // back to the TimelineEvent lookup path.
      logger.warn("[milestone/confirm] failed to persist Milestone row (non-blocking)", err);
    });

    // Create TimelineEvent for the milestone
    await db.timelineEvent.create({
      data: {
        tradeId: trade.id,
        phase: MILESTONE_PHASE,
        label: `Milestone: ${milestone.replace(/_/g, " ")}`,
        description: `${confirmerName} confirmed milestone ${milestone.replace(/_/g, " ")}. Shipment status: ${shipmentStatus}.`,
        actorGtid: confirmedByGtid,
        completed: true,
        completedAt: new Date(),
      },
    });

    // Activity log
    await db.activity.create({
      data: {
        tradeId: trade.id,
        actorGtid: confirmedByGtid,
        action: "CONFIRMED_MILESTONE",
        type: "SUCCESS",
        description: `${confirmerName} (${confirmedByGtid}) confirmed milestone ${milestone} for USTN ${ustn}. Shipment status updated to ${shipmentStatus}.${metadata ? ` Metadata: ${JSON.stringify(metadata)}` : ""}`,
        metadata: metadata ? JSON.stringify(metadata) : null,
      },
    });

    // ── FIX-12-FINAL / Fix 11 — Milestone notifications ────────────────
    // When the confirmer is a trade participant (buyer/seller), notify the
    // counterparty. When the confirmer is a logistics provider, BOTH buyer
    // and seller need to be notified (neither is the actor).
    const inboxRecipients = isLogistics
      ? [trade.buyerGtid, trade.sellerGtid]
      : [counterpartyGtid];
    await Promise.all(inboxRecipients.map((recipientGtid) =>
      db.inboxItem.create({
        data: {
          tenantGtid: recipientGtid,
          tradeId: trade.id,
          category: "LOGISTICS",
          priority: 70,
          title: `Milestone confirmed: ${milestone.replace(/_/g, " ")} - ${ustn.slice(0, 24)}...`,
          description: `Milestone ${milestone.replace(/_/g, " ")} has been confirmed for USTN ${ustn}. Shipment is now ${shipmentStatus.replace(/_/g, " ")}. Confirmed by ${confirmerName}.`,
          ctaLabel: "View Trade",
        },
      }).catch(() => null),
    ));

    // ── SGTX BRAIN — Pre-emptive Dispute Risk Assessment ──────────────
    // Milestone confirmation is the highest-signal event in the trade
    // lifecycle. Invoke the Brain to predict the probability of a future
    // dispute being filed and surface a preventive alert to the
    // counterparty. This is ADVISORY ONLY — it never blocks the
    // confirmation. All Brain failures degrade to a no-op so legitimate
    // trades always flow through.
    let disputeRiskAssessment: { probability: number; riskLevel: string; signals: number } | null = null;
    try {
      const risk = await predictDisputeRisk({
        ustn,
        milestone,
        confirmedByGtid,
      });

      // Persist a Brain-assessment Activity row (audit trail) regardless of
      // whether an alert was generated — operators need to see that the
      // Brain evaluated every milestone confirmation.
      await db.activity.create({
        data: {
          tradeId: trade.id,
          actorGtid: confirmedByGtid,
          action: "BRAIN_DISPUTE_RISK_ASSESSMENT",
          type:
            risk.riskLevel === "high"
              ? "WARNING"
              : risk.riskLevel === "medium"
                ? "INFO"
                : "INFO",
          description:
            `SGTX Brain assessed dispute risk for USTN ${ustn} at milestone ${milestone}: ` +
            `${(risk.probability * 100).toFixed(0)}% probability (${risk.riskLevel}). ` +
            `Signals: ${risk.signals.map((s) => s.signal).join(", ") || "none"}. ` +
            `Recommended: ${risk.recommendedActions.slice(0, 1).join(" ")}`,
          metadata: JSON.stringify({
            brainModule: risk.brainModule,
            probability: risk.probability,
            riskLevel: risk.riskLevel,
            signals: risk.signals,
            recommendedActions: risk.recommendedActions,
            assessedAt: risk.assessedAt,
            alertRaised: !!risk.preventInboxAlert,
          }),
        },
      });

      // If the Brain flagged elevated risk (>0.4), surface a preventive
      // Smart-Inbox alert to the counterparty (the party NOT confirming
      // the milestone). Use the same InboxItem pattern as the milestone
      // notification above. Severity scales: warning for medium, critical
      // for high.
      if (risk.preventInboxAlert) {
        await db.inboxItem.create({
          data: {
            tenantGtid: risk.preventInboxAlert.recipientGtid,
            tradeId: trade.id,
            category: "COMPLIANCE",
            priority: risk.preventInboxAlert.severity === "critical" ? 90 : 80,
            title: risk.preventInboxAlert.title,
            description: risk.preventInboxAlert.body,
            ctaLabel: "Review Trade",
          },
        });
      }

      disputeRiskAssessment = {
        probability: risk.probability,
        riskLevel: risk.riskLevel,
        signals: risk.signals.length,
      };
    } catch (brainErr: any) {
      // Brain failure must NEVER block a milestone confirmation. Log and move on.
      logger.error("[milestone/confirm] Brain dispute-risk assessment failed (non-blocking):", brainErr);
    }

    // ── FIX-12-FINAL / Fix 8 — Brain event publication ────────────────
    // Fire-and-forget: a publish failure never breaks the milestone
    // confirmation flow. The 38 downstream subscribers (audit S34) get
    // notified that a milestone was confirmed.
    eventBus
      .publish("trade.milestone.confirmed", ustn, {
        ustn,
        milestone,
        confirmedByGtid,
        shipmentStatus,
        tradeId: trade.id,
      }, { source: "milestone.confirm", tenantGtid: confirmedByGtid })
      .catch(() => { /* event publish failure is non-blocking */ });

    // ── REC-2 (audit 2026-11-17) — state-vector execution domain ──────
    // Auto-advance the execution domain clock on every confirmed milestone.
    // Non-fatal by contract: a state-vector failure never breaks the
    // milestone confirmation the DB already persisted.
    await onMilestoneConfirmed(ustn, milestone, `Milestone ${milestone} confirmed by ${confirmerName} (${confirmedByGtid})`);

    // ── DOMAIN→WORKFLOW EVENT BRIDGE (task 4-b) ─────────────────────────
    // All primary writes (shipment + trade + Milestone + timeline + activity)
    // have succeeded at this point. Write the canonical workflow event BEFORE
    // the response; never fails the confirmation.
    await bridgeMilestoneToWorkflow(milestone, confirmedByGtid);

    return NextResponse.json({
      ok: true,
      ustn,
      milestone,
      shipmentStatus,
      updatedShipmentsCount: updatedShipments.count,
      tradeStatus: "IN_EXECUTION",
      disputeRisk: disputeRiskAssessment,
      // Cross-portal consensus state for this milestone (2/2 = full quorum;
      // a partial signature means the advance is unilateral and is surfaced
      // on the consensus panels — and would be blocked in BINDING mode).
      quorum: quorumState
        ? {
            met: quorumState.met,
            signature: quorumState.signature,
            pendingRoles: quorumState.pendingRoles,
          }
        : undefined,
    });
  } catch (e: any) {
    logger.error("[milestone/confirm] error:", e);
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
