// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
/**
 * POST /api/sgtx/settlement/swift-gpi
 *
 * Body: { uetr, status }
 *
 * Ingests a SWIFT gpi UETR status update for USD legs (§13.4.6). Matches the
 * leg by externalPaymentRef=UETR. On SETTLED: marks the leg SETTLED, creates
 * a SettlementConfirmation.
 *
 * status: "ACK" | "IN_PROGRESS" | "SETTLED" | "REJECTED"
 *
 * GET /api/sgtx/settlement/swift-gpi?uetr=<UETR>
 *   → Returns the current tracking state for a single SWIFT gpi UETR
 *     (leg state, settlement status, amounts, currency, timestamps).
 *     Returns 404 if the UETR is not attached to any leg.
 *
 * GET /api/sgtx/settlement/swift-gpi?ustn=<USTN>
 *   → Returns all USD SWIFT gpi legs for a USTN with their current tracking
 *     states. Empty list if the USTN has no USD legs.
 *
 * GET /api/sgtx/settlement/swift-gpi (no params)
 *   → Returns the 20 most recent SWIFT gpi legs across the platform
 *     (useful for the FIN portal's "SWIFT gpi tracking" dashboard view).
 */
import { NextRequest, NextResponse } from "next/server";
import { ingestSwiftGpiUetr } from "@/lib/sgtx/direct-bank-settlement";
import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export async function GET(req: NextRequest) {
  try {
    const uetr = req.nextUrl.searchParams.get("uetr");
    const ustn = req.nextUrl.searchParams.get("ustn");

    // Single-UETR tracking query — the FIN portal's primary SWIFT gpi lookup.
    if (uetr) {
      const leg = await (db as any).paymentLeg.findFirst({
        where: { externalPaymentRef: uetr },
      });
      if (!leg) {
        return NextResponse.json(
          { error: "UETR_NOT_FOUND", uetr, status: "UNKNOWN" },
          { status: 404 },
        );
      }
      return NextResponse.json({
        ok: true,
        uetr,
        legId: leg.legId,
        ustn: leg.ustn,
        amount: leg.amount,
        currency: leg.currency,
        legState: leg.legState,
        reconciliationStatus: leg.reconciliationStatus,
        bankTransactionRef: leg.bankTransactionRef || null,
        bankEvidenceRef: leg.bankEvidenceRef || null,
        executionTimestamp: leg.executionTimestamp || null,
        valueDate: leg.valueDate || null,
        settledAt: leg.legState === "SETTLED" ? (leg.executionTimestamp || null) : null,
      });
    }

    // Per-USTN leg list — used by the FIN portal's SWIFT gpi tracking grid.
    if (ustn) {
      const legs = await (db as any).paymentLeg.findMany({
        where: { ustn, currency: "USD" },
        orderBy: { createdAt: "desc" },
        take: 100,
      });
      const tracked = legs
        .filter((l: any) => !!l.externalPaymentRef)
        .map((l: any) => ({
          uetr: l.externalPaymentRef,
          legId: l.legId,
          amount: l.amount,
          currency: l.currency,
          legState: l.legState,
          reconciliationStatus: l.reconciliationStatus,
          executionTimestamp: l.executionTimestamp || null,
          valueDate: l.valueDate || null,
        }));
      return NextResponse.json({
        ok: true,
        ustn,
        totalLegs: legs.length,
        trackedLegs: tracked.length,
        legs: tracked,
        allSettled: tracked.length > 0 && tracked.every((l: any) => l.legState === "SETTLED"),
      });
    }

    // No-params — recent SWIFT gpi activity across the platform.
    const recent = await (db as any).paymentLeg.findMany({
      where: { currency: "USD", NOT: { externalPaymentRef: null } },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: {
        legId: true,
        ustn: true,
        externalPaymentRef: true,
        amount: true,
        currency: true,
        legState: true,
        reconciliationStatus: true,
        executionTimestamp: true,
        valueDate: true,
        createdAt: true,
      },
    });
    return NextResponse.json({
      ok: true,
      total: recent.length,
      legs: recent.map((l: any) => ({
        uetr: l.externalPaymentRef,
        ...l,
      })),
    });
  } catch (e: any) {
    logger.error("[api/sgtx/settlement/swift-gpi] GET failed", { error: e?.message });
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.settlement.swift-gpi", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const { uetr, status } = body;
    if (!uetr || !status) {
      return NextResponse.json(
        { error: "uetr and status required" },
        { status: 400 },
      );
    }
    const validStatuses = ["ACK", "IN_PROGRESS", "SETTLED", "REJECTED"];
    if (!validStatuses.includes(status)) {
      return NextResponse.json(
        { error: `status must be one of: ${validStatuses.join(", ")}` },
        { status: 400 },
      );
    }
    const result = await ingestSwiftGpiUetr(uetr, status);
    return NextResponse.json(result);
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
