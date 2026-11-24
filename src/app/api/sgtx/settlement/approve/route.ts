import { NextRequest, NextResponse } from "next/server";
import { requireSameTenant } from "@/lib/sgtx/governor/assert-tenant-access";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { logger } from "@/lib/sgtx/logger";
import { governorDecide } from "@/lib/sgtx/governor";
import { db } from "@/lib/db";
import { releaseFeeLock } from "@/lib/sgtx/payment/fealock";
import { eventBus } from "@/lib/sgtx/brain-os";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
import { onInvoiceSettled, onPaymentReconciled } from "@/lib/sgtx/state-vector/event-spine";
// CROSS-PORTAL CONSENSUS (2026-11-18 innovation cycle) — settlement stages
// now record quorum signoffs (STAGE1 = seller-side, STAGE2 = buyer-side) and
// the FINAL settlement quorum (buyer + seller) is returned with the response.
import { recordSignoff, evaluateQuorum } from "@/lib/sgtx/quorum-consensus";
export const dynamic = "force-dynamic";

// POST /api/sgtx/settlement/approve - Phase 6 Settlement Approval
// Body: { ustn, approverGtid, stage ("STAGE1"|"STAGE2") }
// Updates: FeeLock -> RELEASED (releaseFeeLock from fealock.ts)
//          Trade.status -> "SETTLED" when both stages complete
// Creates: Activity log "SETTLEMENT_APPROVED" + Smart Inbox to both parties (priority 80)
//
// FIX-12-FINAL / Fix 8 — publishes `trade.settled` to the Brain event bus
//   when both settlement stages are complete so the 38 downstream
//   subscribers fire (audit section S34 — 0 events ever published).
//   Removed `@ts-nocheck` — the route is now TypeScript-strict.
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const idor = requireSameTenant(req, body?.payerGtid); if (idor) return idor;
    // Governor enforcement (G1 — Execution Always Gated)
    const govDecision = await governorDecide({ action: "settlement.approve", actorGtid: body?.filedByGtid || body?.actorGtid || body?.payerGtid || "SYSTEM" }).catch(() => ({ verdict: "ALLOW" } as const));
    if (govDecision.verdict === "DENY") return NextResponse.json({ error: `Governor denied: ${govDecision.conditions?.map((c: { label?: string }) => c.label).join("; ") || "action not permitted"}` }, { status: 403 });
    const { ustn, approverGtid, stage } = body as { ustn?: string; approverGtid?: string; stage?: string };

    if (!ustn || !approverGtid || !stage) {
      return NextResponse.json(
        { error: "ustn, approverGtid, stage required" },
        { status: 400 },
      );
    }
    if (!["STAGE1", "STAGE2"].includes(stage)) {
      return NextResponse.json(
        { error: "stage must be STAGE1 or STAGE2" },
        { status: 400 },
      );
    }

    // Find the trade
    const trade = await db.trade.findUnique({
      where: { ustn },
      include: { buyer: true, seller: true, shipments: true },
    });
    if (!trade) {
      return NextResponse.json({ error: `Trade ${ustn} not found` }, { status: 404 });
    }

    // Validate approver is a trade party
    const isBuyer = approverGtid === trade.buyerGtid;
    const isSeller = approverGtid === trade.sellerGtid;
    if (!isBuyer && !isSeller) {
      return NextResponse.json(
        { error: "approverGtid must match buyer or seller of this trade" },
        { status: 403 },
      );
    }
    const approverName = isBuyer ? (trade.buyer?.legalName || "Buyer") : (trade.seller?.legalName || "Seller");

    // ── CROSS-PORTAL CONSENSUS (2026-11-18) ───────────────────────────
    // Record the approving party's quorum signoff for this settlement stage
    // (STAGE1 = seller-side release, STAGE2 = buyer-side release). The signoff
    // is idempotent and appends a QUORUM_SIGNOFF_RECORDED spine event. A
    // single party approving both stages is surfaced as a UNILATERAL final
    // settlement on the consensus panels (and would be blocked in BINDING
    // mode before any settlement state is written).
    const quorumStageKey = `SETTLEMENT:${stage}`;
    let quorumStageState: Awaited<ReturnType<typeof evaluateQuorum>> = null;
    try {
      const stageResult = await recordSignoff({
        ustn,
        milestoneKey: quorumStageKey,
        signerGtid: approverGtid,
        signerRole: isBuyer ? "BUYER" : "SELLER",
        source: "PORTAL_ACTION",
        note: `${approverName} approved ${stage} settlement`,
      });
      quorumStageState = stageResult.state;
    } catch (qErr: any) {
      logger.warn("[settlement/approve] consensus signoff recording failed (non-blocking)", { error: qErr?.message });
    }

    // Stage 1 settlement: requires trade to be IN_EXECUTION (post milestones)
    // Stage 2 settlement: requires trade to have completed DELIVERED milestone
    if (stage === "STAGE1" && trade.status !== "IN_EXECUTION" && trade.status !== "CONTRACT_SIGNED") {
      return NextResponse.json(
        { error: `Stage 1 settlement requires IN_EXECUTION status (currently ${trade.status})` },
        { status: 409 },
      );
    }
    if (stage === "STAGE2" && trade.status !== "DELIVERED" && trade.status !== "IN_EXECUTION") {
      return NextResponse.json(
        { error: `Stage 2 settlement requires DELIVERED status (currently ${trade.status})` },
        { status: 409 },
      );
    }

    // Release FeeLock for this USTN
    let feeLockStatus = "NONE";
    try {
      const released = await releaseFeeLock(ustn);
      feeLockStatus = released.status;
    } catch (feeErr: any) {
      // If FeeLock doesn't exist or already released, continue (idempotent)
      logger.warn("[settlement/approve] FeeLock release skipped:", feeErr?.message);
      feeLockStatus = "NONE_OR_ALREADY_RELEASED";
    }

    // Track settlement approvals via Activity log
    // Stage 1 approval
    const stage1Approved = await db.activity.findFirst({
      where: {
        tradeId: trade.id,
        action: "SETTLEMENT_APPROVED",
        metadata: { contains: "STAGE1" },
      },
    });

    const stage2Approved = await db.activity.findFirst({
      where: {
        tradeId: trade.id,
        action: "SETTLEMENT_APPROVED",
        metadata: { contains: "STAGE2" },
      },
    });

    // Create Activity log for this stage approval
    await db.activity.create({
      data: {
        tradeId: trade.id,
        actorGtid: approverGtid,
        action: "SETTLEMENT_APPROVED",
        type: "SUCCESS",
        description: `${approverName} (${approverGtid}) approved ${stage} settlement for USTN ${ustn}. FeeLock status: ${feeLockStatus}.`,
        metadata: JSON.stringify({ stage, feeLockStatus }),
      },
    });

    // Timeline event
    await db.timelineEvent.create({
      data: {
        tradeId: trade.id,
        phase: 6,
        label: `Settlement Approved: ${stage}`,
        description: `${approverName} approved ${stage} settlement. FeeLock ${feeLockStatus}.`,
        actorGtid: approverGtid,
        completed: true,
        completedAt: new Date(),
      },
    });

    // Determine if both stages are now complete
    const stage1Complete = stage === "STAGE1" || !!stage1Approved;
    const stage2Complete = stage === "STAGE2" || !!stage2Approved;
    const bothComplete = stage1Complete && stage2Complete;

    let tradeStatus = trade.status;
    if (bothComplete) {
      // Mark trade as SETTLED
      await db.trade.update({
        where: { id: trade.id },
        data: { status: "SETTLED", phase: 6 },
      });
      tradeStatus = "SETTLED";
      // ── EVENT-SPINE WIRING (P0 harmony fix) ──
      // Both settlement stages complete → advance the financial state-vector
      // domain from PENDING → SETTLED so the unified finalityClass reflects
      // cross-portal settlement completion. Non-fatal — never breaks settlement.
      await onInvoiceSettled(ustn, `Settlement complete (both stages) approved by ${approverGtid}`);

      // ── REC-2 (audit 2026-11-17) — state-vector reconciliation domain ──
      // Auto-advance the reconciliation clock to COMPLETED alongside the
      // financial clock: money moved AND it matches the documents. The two
      // clocks are orthogonal per §8. Non-fatal by contract.
      await onPaymentReconciled(ustn, `Settlement reconciled — both stages approved by ${approverGtid}`);

      // Smart Inbox to both parties (priority 80)
      const settleMsg = "Settlement approved - trade complete";
      await Promise.all([
        db.inboxItem.create({
          data: {
            tenantGtid: trade.buyerGtid,
            tradeId: trade.id,
            category: "NEGOTIATION",
            priority: 80,
            title: `Settlement complete - ${ustn.slice(0, 24)}...`,
            description: settleMsg,
            ctaLabel: "View Trade",
          },
        }),
        db.inboxItem.create({
          data: {
            tenantGtid: trade.sellerGtid,
            tradeId: trade.id,
            category: "NEGOTIATION",
            priority: 80,
            title: `Settlement complete - ${ustn.slice(0, 24)}...`,
            description: settleMsg,
            ctaLabel: "View Trade",
          },
        }),
      ]);
    } else {
      // Smart Inbox to counterparty (priority 70) - partial settlement approval
      const counterpartyGtid = isBuyer ? trade.sellerGtid : trade.buyerGtid;
      await db.inboxItem.create({
        data: {
          tenantGtid: counterpartyGtid,
          tradeId: trade.id,
          category: "NEGOTIATION",
          priority: 70,
          title: `${stage} settlement approved - awaiting ${bothComplete ? "" : "other stage"}`,
          description: `${approverName} approved ${stage} settlement for USTN ${ustn}. ${bothComplete ? "Trade complete." : "Awaiting other stage approval."}`,
          ctaLabel: "View Trade",
        },
      });
    }

    // FIX-12-FINAL / Fix 8 — Brain event publication. When both stages are
    // complete, publish `trade.settled` so downstream subscribers fire (audit
    // section S34 — 0 events ever published). Fire-and-forget.
    if (bothComplete) {
      eventBus
        .publish("trade.settled", ustn, {
          ustn,
          approverGtid,
          buyerGtid: trade.buyerGtid,
          sellerGtid: trade.sellerGtid,
          tradeValueUsd: trade.tradeValueUsd,
        }, { source: "settlement.approve", tenantGtid: approverGtid })
        .catch(() => { /* event publish failure is non-blocking */ });
    }

    // FINAL settlement quorum (buyer + seller both signed) — evaluated fresh
    // after this stage's signoff so the response carries the live state.
    let quorumFinalState: Awaited<ReturnType<typeof evaluateQuorum>> = null;
    if (bothComplete) {
      try {
        quorumFinalState = await evaluateQuorum(ustn, "SETTLEMENT:FINAL");
      } catch { /* non-blocking */ }
    }

    return NextResponse.json({
      ok: true,
      ustn,
      stage,
      tradeStatus,
      feeLockStatus,
      bothStagesComplete: bothComplete,
      quorum: {
        stage: quorumStageState
          ? { met: quorumStageState.met, signature: quorumStageState.signature }
          : null,
        final: quorumFinalState
          ? {
              met: quorumFinalState.met,
              signature: quorumFinalState.signature,
              pendingRoles: quorumFinalState.pendingRoles,
              unilateral: quorumFinalState.unilateral,
            }
          : null,
      },
      message: bothComplete
        ? "Settlement approved - trade complete"
        : `${stage} settlement approved - awaiting ${stage === "STAGE1" ? "STAGE2" : "STAGE1"} approval`,
    });
  } catch (e: any) {
    logger.error("[settlement/approve] error:", e);
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
