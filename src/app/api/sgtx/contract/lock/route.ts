import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { logger } from "@/lib/sgtx/logger";
import { db } from "@/lib/db";
import { generateUSTN } from "@/lib/sgtx/ustn";
import { generateUstnV18 } from "@/lib/sgtx/ustn/ustn-v18";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
// REC-2 (audit 2026-11-17) — legal domain of the 12-domain state vector
// now auto-advances to LOCKED when the contract lock (all 4 conditions +
// USTN mint) persists.
import { onContractLocked } from "@/lib/sgtx/state-vector/event-spine";

// v18 §5.1: USTN = SGTX-{COUNTRY}-{YEAR}-{TRADER}-{SEQ}, generated once,
// never recycled. COUNTRY and TRADER derive from the seller's GTID (the
// seller owns the shipment; REC-P2 example: seller SGTX-EG-TRD-002139-7F3A
// → USTN SGTX-EG-26-F3A-1). Falls back to the legacy v17 format only when
// the GTID cannot be parsed — history is never rewritten either way.
async function mintUstnAtLock(trade: { sellerGtid: string | null; buyerGtid: string | null }): Promise<string> {
  const gtid = trade.sellerGtid || trade.buyerGtid || "";
  const country = gtid.split("-")[1] || "";
  if (/^[A-Z]{2}$/i.test(country)) {
    try {
      const v18 = await generateUstnV18(country.toUpperCase(), gtid);
      if (v18?.ustn) return v18.ustn;
    } catch (err: any) {
      logger.error("[contract/lock] v18 USTN generation failed, falling back to v17:", err?.message);
    }
  }
  return generateUSTN(trade.buyerGtid || "", trade.sellerGtid || "");
}

// POST /api/sgtx/contract/lock — Phase 3 Contract Lock (Part 3.10-3.13)
// §III: USTN is generated HERE (at contract lock), NOT at trade creation.
// Validates: buyerSigned + sellerSigned + feePaid + releaseAcknowledged
// On success: Trade.status -> "CONTRACT_SIGNED", phase -> 3, USTN minted,
//             Activity "CONTRACT_LOCKED", Smart Inbox to both parties (priority 75)
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "contract.lock", actorGtid: body.signerGtid || body.buyerGtid, resourceUstn: body.ustn, payload: body }); if (govResult) return govResult;
    const {
      tradeId,
      ustn: existingUstn, // optional — may be null if trade was created after §III fix
      buyerSigned,
      sellerSigned,
      feePaid,
      releaseAcknowledged,
    } = body;

    if (!tradeId && !existingUstn) {
      return NextResponse.json({ error: "tradeId or ustn required" }, { status: 400 });
    }

    // Validate all 4 lock conditions
    const conditions = { buyerSigned, sellerSigned, feePaid, releaseAcknowledged };
    const failed: string[] = [];
    if (!buyerSigned) failed.push("buyerSigned");
    if (!sellerSigned) failed.push("sellerSigned");
    if (!feePaid) failed.push("feePaid");
    if (!releaseAcknowledged) failed.push("releaseAcknowledged");
    if (failed.length > 0) {
      return NextResponse.json(
        { error: `Cannot lock contract - missing conditions: ${failed.join(", ")}` },
        { status: 409 },
      );
    }

    // Find the trade — by USTN if provided, otherwise by tradeId (§III: new trades have no USTN yet)
    const trade = existingUstn
      ? await db.trade.findUnique({ where: { ustn: existingUstn }, include: { buyer: true, seller: true, shipments: true } })
      : await db.trade.findUnique({ where: { id: tradeId }, include: { buyer: true, seller: true, shipments: true } });
    if (!trade) {
      return NextResponse.json({ error: `Trade not found` }, { status: 404 });
    }

    // Idempotency: already locked
    if (trade.status === "CONTRACT_SIGNED" || trade.status === "IN_EXECUTION" || trade.status === "SETTLED") {
      return NextResponse.json({
        ok: true,
        ustn: trade.ustn,
        tradeStatus: trade.status,
        message: "Contract already locked - USTN active.",
      });
    }

    // §III: Generate USTN HERE (at contract lock, not at trade creation)
    // v18 §5.1 format SGTX-{COUNTRY}-{YEAR}-{TRADER}-{SEQ} (atomic counter,
    // never recycled); v17 fallback only for unparseable GTIDs.
    const mintedUstn = trade.ustn || (await mintUstnAtLock({ sellerGtid: trade.sellerGtid, buyerGtid: trade.buyerGtid }));

    // Lock the contract: update status + phase + mint USTN
    await db.trade.update({
      where: { id: trade.id },
      data: { status: "CONTRACT_SIGNED", phase: 3, ustn: mintedUstn },
    });

    // §III: Update all shipments with the minted USTN
    if (trade.shipments && trade.shipments.length > 0) {
      await db.shipment.updateMany({
        where: { tradeId: trade.id },
        data: { ustn: mintedUstn },
      });
    }

    // Activity log - CONTRACT_LOCKED
    await db.activity.create({
      data: {
        tradeId: trade.id,
        action: "CONTRACT_LOCKED",
        type: "SUCCESS",
        description: `Contract locked for USTN ${mintedUstn}. All 4 conditions met (buyer signed, seller signed, fee paid, release acknowledged). Phase 3 complete. Shipment tracking active.`,
      },
    });

    // Timeline event - phase 3 complete
    await db.timelineEvent.create({
      data: {
        tradeId: trade.id,
        phase: 3,
        label: "Contract Locked",
        description: `All 4 lock conditions satisfied. USTN ${mintedUstn} is now immutable.`,
        completed: true,
        completedAt: new Date(),
      },
    });

    // Smart Inbox to both parties (priority 75)
    const inboxMessage = "Contract locked - USTN generated. Shipment tracking active.";
    await Promise.all([
      db.inboxItem.create({
        data: {
          tenantGtid: trade.buyerGtid,
          tradeId: trade.id,
          category: "NEGOTIATION",
          priority: 75,
          title: `Contract locked - ${mintedUstn.slice(0, 24)}...`,
          description: inboxMessage,
          ctaLabel: "View Trade",
        },
      }),
      db.inboxItem.create({
        data: {
          tenantGtid: trade.sellerGtid,
          tradeId: trade.id,
          category: "NEGOTIATION",
          priority: 75,
          title: `Contract locked - ${mintedUstn.slice(0, 24)}...`,
          description: inboxMessage,
          ctaLabel: "View Trade",
        },
      }),
    ]);

    // ── Cross-portal connection: notify Government (GOV) that a USTN was
    // generated. Blueprint §3.2: "every party — buyer, seller, logistics
    // providers, financiers, customs, and government — knows exactly where
    // the shipment stands." Government needs real-time trade visibility for
    // regulatory oversight. Non-blocking — a notification failure never
    // breaks the contract lock.
    try {
      const govTenant = await db.tenant.findFirst({ where: { type: "GOV", lifecycleState: "VERIFIED" } });
      if (govTenant) {
        await db.inboxItem.create({
          data: {
            tenantGtid: govTenant.gtid,
            tradeId: trade.id,
            category: "REGULATORY_OVERSIGHT",
            priority: 80,
            title: `USTN generated — ${trade.commodity || "trade"} (${mintedUstn.slice(0, 24)}…)`,
            description: `Contract locked. USTN: ${mintedUstn}. Commodity: ${trade.commodity || "—"}. Value: $${trade.tradeValueUsd?.toLocaleString() || "—"} ${trade.currency || "USD"}. Route: ${trade.originPort || "—"} → ${trade.destPort || "—"}. Regulatory oversight active — monitor shipment milestones and customs clearance.`,
            ctaLabel: "Monitor Trade",
          },
        });
      }
    } catch (govErr: any) {
      logger.error("[contract/lock] gov notification failed (non-blocking):", govErr);
    }

    // ── REC-P1 #5 — Automated stage trigger: capture Regulatory Snapshot on
    // contract lock (Art 129 stage REG_SNAPSHOT). Non-blocking — a snapshot
    // capture failure never breaks the contract lock. The snapshot is
    // immutable (SHA-256 hashed) and used for after-the-fact audits.
    try {
      const { captureSnapshot } = await import("@/lib/sgtx/regulatory-snapshot");
      await captureSnapshot(mintedUstn);
    } catch (snapErr: any) {
      logger.error("[contract/lock] regulatory snapshot capture failed (non-blocking):", snapErr);
    }

    // ── REC-P1 #5 — Automated stage trigger: log the CONTRACT stage to
    // TradeStageLog (Art 129). This records that the trade has reached the
    // CONTRACT stage with a timestamp for audit.
    try {
      await (db as any).tradeStageLog.create({
        data: {
          ustn: mintedUstn,
          stageCode: "CONTRACT",
          stageName: "Contract Locked",
          completedBy: "SYSTEM",
          notes: `Contract locked at ${new Date().toISOString()}`,
        },
      });
    } catch (logErr: any) {
      logger.error("[contract/lock] stage log failed (non-blocking):", logErr);
    }

    // ── REC-2 (audit 2026-11-17) — state-vector legal domain ──────────
    // Auto-advance the legal clock to LOCKED (strongest pre-closure
    // legal state) now that all 4 lock conditions + USTN mint persist.
    // Non-fatal by contract: a state-vector failure never breaks the lock.
    await onContractLocked(mintedUstn, `Contract locked for USTN ${mintedUstn} — all 4 conditions met, phase 3 complete`);

    return NextResponse.json({
      ok: true,
      ustn: mintedUstn,
      tradeStatus: "CONTRACT_SIGNED",
      message: "Contract locked - USTN generated. Shipment tracking active. Regulatory snapshot captured.",
      conditions,
    });
  } catch (e: any) {
    logger.error("[contract/lock] error:", e);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
