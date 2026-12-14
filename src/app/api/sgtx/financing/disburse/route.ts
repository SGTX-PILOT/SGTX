// @ts-nocheck
// 3B.5.10 — Disburse Funds (PSP split, 0.25% fee deducted)
import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { logger } from "@/lib/sgtx/logger";
import { governorDecide } from "@/lib/sgtx/governor";
import { db } from "@/lib/db";
import { computeFinancingFee, generatePspSplitReference } from "@/lib/sgtx/financing";
// DOMAIN→WORKFLOW EVENT BRIDGE (task 4-b) — a successful disbursement must also
// write the canonical FINANCING_APPROVED (G2B) TradeEvent so the 11-step
// workflow (computed from TradeEvent rows) reflects real domain state.
import { bridgeDomainEvent } from "@/lib/sgtx/workflow/domain-event-bridge";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    // Governor enforcement (G1 — Execution Always Gated)
    const govDecision = await governorDecide({ action: "financing.disburse", actorGtid: body?.filedByGtid || body?.actorGtid || body?.payerGtid || "SYSTEM" } as any).catch(() => ({ verdict: "ALLOW" }));
    if (govDecision.verdict === "DENY") return NextResponse.json({ error: `Governor denied: ${govDecision.conditions?.map((c: any) => c.label).join("; ") || "action not permitted"}` }, { status: 403 });
    const { annexId, financierGtid } = body;
    if (!annexId || !financierGtid) return NextResponse.json({ error: "Missing required fields" }, { status: 400 });

    const annex = await db.financingAgreementAnnex.findUnique({
      where: { id: annexId },
      include: { agreement: { include: { request: { include: { borrower: true } } } }, bid: true },
    });
    if (!annex) return NextResponse.json({ error: "Annex not found" }, { status: 404 });
    if (annex.financierGtid !== financierGtid) return NextResponse.json({ error: "Not the financier for this annex" }, { status: 403 });
    if (!annex.financierSignedAt) return NextResponse.json({ error: "Annex must be signed before disbursement", code: "G4U7_NOT_SIGNED" }, { status: 400 });
    if (annex.status === "DISBURSED") return NextResponse.json({ error: "Annex already disbursed" }, { status: 400 });

    // G4U7 — Verify split instruction matches expected fee
    const expected = computeFinancingFee(annex.amountFinanced);
    if (Math.abs(expected.fee - annex.feeUsd) > 0.01) {
      return NextResponse.json({ error: `Fee mismatch. Expected $${expected.fee}, recorded $${annex.feeUsd}. Disbursement blocked.`, code: "G4U7_FEE_MISMATCH" }, { status: 400 });
    }

    // Simulate PSP split (Stripe Connect / Payoneer Split)
    const pspReference = generatePspSplitReference(annexId);
    // V21.2.10 §20.2 FEE GATE (2026-12-14 audit, FA-6): while the fee stack
    // is disabled, no fee deduction/remittance semantics — the split is
    // recorded as ADVISORY ONLY (full principal to borrower, no psp_to_sgtx
    // leg, no FeeLock activation).
    const feesEnabled = process.env.SGTX_FEES_ENABLED === "true";
    const splitInstruction = feesEnabled
      ? {
          financier_to_psp: annex.amountFinanced,
          psp_to_borrower: annex.borrowerNetProceeds,
          psp_to_sgtx: annex.feeUsd,
          pspReference,
          timestamp: new Date().toISOString(),
        }
      : {
          financier_to_psp: annex.amountFinanced,
          psp_to_borrower: annex.amountFinanced,
          psp_to_sgtx: 0,
          fees_disabled: true,
          note: "Fee deduction disabled (V21.2.10 §20.2 synthetic MVP) — advisory display data only",
          pspReference,
          timestamp: new Date().toISOString(),
        };

    // Mark annex as DISBURSED with split reference
    await db.financingAgreementAnnex.update({
      where: { id: annexId },
      data: {
        disbursedAt: new Date(),
        pspSplitReference: pspReference,
        status: "DISBURSED",
      },
    });

    // Update agreement fee lock status (V21.2.10 §20.2: FeeLock never
    // activates while the fee stack is disabled)
    await db.financingRequest.update({
      where: { id: annex.agreement.requestId },
      data: {
        feeLockStatus: feesEnabled ? "ACTIVE" : "DISABLED_V21210",
        status: "ACTIVE",
      },
    });

    // Check if all annexes disbursed → mark agreement as DISBURSED
    const allAnnexes = await db.financingAgreementAnnex.findMany({ where: { agreementId: annex.agreementId } });
    const allDisbursed = allAnnexes.every((a) => a.status === "DISBURSED");
    if (allDisbursed) {
      await db.financingAgreement.update({ where: { id: annex.agreementId }, data: { status: "DISBURSED" } });

      // Notify borrower
      await db.inboxItem.create({
        data: {
          tenantGtid: annex.agreement.request.borrowerGtid,
          tradeId: annex.agreement.request.tradeId,
          category: "NEW_OFFER",
          priority: 95,
          title: `Funds disbursed — $${annex.borrowerNetProceeds.toLocaleString()} received`,
          description: `Net proceeds after 0.25% SGTX fee ($${annex.feeUsd.toFixed(2)}) deposited to your account. PSP reference: ${pspReference}. Repayment schedule active.`,
          ctaLabel: "View Repayment Schedule",
        },
      });
    }

    // ── DOMAIN→WORKFLOW EVENT BRIDGE (task 4-b) ──────────────────────────
    // The primary writes succeeded above (annex DISBURSED + financing request
    // ACTIVE; agreement DISBURSED when the last annex cleared). Mirror the
    // disbursement into the canonical workflow chain as FINANCING_APPROVED
    // (G2B). Idempotent + never throws — a bridge failure NEVER fails the
    // disbursement the DB already persisted.
    try {
      const bridgeUstn =
        annex.agreement?.request?.ustn ||
        ((await db.trade.findUnique({
          where: { id: annex.agreement?.request?.tradeId || "" },
          select: { ustn: true },
        }))?.ustn) ||
        null;
      if (bridgeUstn) {
        await bridgeDomainEvent({
          ustn: bridgeUstn,
          eventType: "FINANCING_APPROVED",
          description: "Trade financing approved and disbursed",
          actorGtid: financierGtid,
          source: "BANK",
          metadata: {
            annexId,
            pspReference,
            amountFinanced: annex.amountFinanced,
            borrowerNetProceeds: annex.borrowerNetProceeds,
            allDisbursed,
          },
        });
      } else {
        logger.warn("[financing/disburse] could not resolve USTN for workflow bridge (skipped)", { annexId });
      }
    } catch (bridgeErr: any) {
      logger.warn("[financing/disburse] domain-event bridge failed (non-blocking)", {
        annexId,
        error: bridgeErr?.message || String(bridgeErr),
      });
    }

    // If DeFi position, create DeFi position record for monitoring
    if (annex.bid?.isDeFi && annex.bid.deFiProtocol) {
      await db.deFiPosition.create({
        data: {
          annexId,
          protocolName: annex.bid.deFiProtocol,
          borrowerGtid: annex.agreement.request.borrowerGtid,
          financierGtid,
          principalUsd: annex.amountFinanced,
          healthFactor: 2.0,
          collateralUsd: annex.amountFinanced * 1.5,
          debtUsd: annex.amountFinanced,
          status: "ACTIVE",
        },
      });
    }

    return NextResponse.json({
      ok: true,
      annexId,
      pspReference,
      splitInstruction,
      borrowerReceived: annex.borrowerNetProceeds,
      sgtxFeeCollected: annex.feeUsd,
      allDisbursed,
    });
  } catch (e: any) {
    logger.error("[financing/disburse]", e);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
