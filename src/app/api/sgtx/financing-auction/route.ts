// ═══════════════════════════════════════════════════════════════════════════
// SGTX — Cargo-State-Aware Financing Auction API (Innovation Cycle 2, N2)
// ═══════════════════════════════════════════════════════════════════════════
//
// GET  /api/sgtx/financing-auction
//   → network stats (open/awarded counts, avg winning APR, volumes) + recent
//     auctions with bid counts and state-adjust basis points
//
// GET  /api/sgtx/financing-auction?ustn=SGTX-…
//   → latest auction detail for that trade: bids (with matchScores), the frozen
//     cargo-state snapshot (QC verdicts, lab certs, customs, TRI, invoice
//     health) and the derived state-adjust bps
//
// POST /api/sgtx/financing-auction   body (action-dispatched):
//   { action: "open",   ustn, amountUsd?, tenorDays?, closesInHours? }
//       → snapshots the trade's live cargo state, derives stateAdjustBps and
//         opens a FQA-YYYYMMDD-NNN auction (default amount = trade value,
//         default tenor 90d, default close 48h)
//   { action: "bid",     auctionId, financierGtid, apr, amountUsd, conditions? }
//       → financier bid with deterministic matchScore breakdown
//   { action: "award",   auctionId }
//       → awards to the highest composite (matchScore*0.6 + (10−apr)*4)
//   { action: "cancel",  auctionId }
//       → cancel an OPEN auction (bids voided without award)
//
// ERROR CODES (machine-readable `code` field on every 4xx):
//   400 INVALID_INPUT        — malformed JSON, missing/invalid fields
//   403 INELIGIBLE_FINANCIER — bidder is not a BANK/PFI tenant, is
//                              sanctions-flagged, or carries an open CRITICAL
//                              fraud-radar finding
//   404 NOT_FOUND            — trade / auction / tenant does not exist
//   409 AUCTION_CLOSED       — auction not OPEN, bidding window elapsed, or
//                              award with zero bids
//   500                      — unexpected errors (mapped via mapDomainError)
// ═══════════════════════════════════════════════════════════════════════════
import { NextRequest, NextResponse } from "next/server";
import { requireSameTenant } from "@/lib/sgtx/governor/assert-tenant-access";
import { logger } from "@/lib/sgtx/logger";
import { mapDomainError } from "@/lib/sgtx/http-error-map";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import {
  FinancingAuctionError,
  STATE_ADJUST_LADDER,
  FRAUD_SEVERITY_PENALTY,
  auctionStats,
  getAuctionDetail,
  listAuctions,
  openAuction,
  placeBid,
  awardAuction,
  cancelAuction,
} from "@/lib/sgtx/financing-auction";

export const dynamic = "force-dynamic";

function auctionErrorResponse(e: unknown): NextResponse {
  if (e instanceof FinancingAuctionError) {
    return NextResponse.json({ ok: false, error: e.message, code: e.code }, { status: e.status });
  }
  const mapped = mapDomainError(e);
  return NextResponse.json({ ok: false, error: mapped.message }, { status: mapped.status });
}

export async function GET(req: NextRequest) {
  try {
    const ustn = req.nextUrl.searchParams.get("ustn");

    if (ustn) {
      const detail = await getAuctionDetail(ustn);
      if (!detail) {
        return NextResponse.json(
          { ok: false, error: `No financing auction found for trade ${ustn}`, code: "NOT_FOUND" },
          { status: 404 },
        );
      }
      return NextResponse.json({ ok: true, ...detail });
    }

    const stats = await auctionStats();
    const auctions = await listAuctions(20);
    return NextResponse.json({
      ok: true,
      pricingModel: "CARGO_STATE_AWARE",
      stateAdjustLadder: STATE_ADJUST_LADDER,
      fraudPenaltyPerFinding: FRAUD_SEVERITY_PENALTY,
      stats,
      auctions,
    });
  } catch (e: any) {
    logger.error("[api/financing-auction] GET failed", { error: e?.message });
    return auctionErrorResponse(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const { data: body, error } = await safeJsonBody(req);
    if (error) {
      return NextResponse.json(
        { ok: false, error: `invalid body: ${error}`, code: "INVALID_INPUT" },
        { status: 400 },
      );
    }
    const idor = requireSameTenant(req, body?.financierGtid); if (idor) return idor;

    const action = String(body?.action || "");
    if (!["open", "bid", "award", "cancel"].includes(action)) {
      return NextResponse.json(
        {
          ok: false,
          error: 'action must be one of "open" | "bid" | "award" | "cancel"',
          code: "INVALID_INPUT",
        },
        { status: 400 },
      );
    }

    if (action === "open") {
      const ustn = String(body?.ustn || "").trim();
      if (!ustn) {
        return NextResponse.json(
          { ok: false, error: "ustn is required", code: "INVALID_INPUT" },
          { status: 400 },
        );
      }
      const auction = await openAuction({
        ustn,
        amountUsd: body?.amountUsd === undefined ? undefined : Number(body.amountUsd),
        tenorDays: body?.tenorDays === undefined ? undefined : Number(body.tenorDays),
        closesInHours:
          body?.closesInHours === undefined ? undefined : Number(body.closesInHours),
        requestId: body?.requestId === undefined ? undefined : String(body.requestId),
      });
      return NextResponse.json({ ok: true, action, auction });
    }

    if (action === "bid") {
      const auctionId = String(body?.auctionId || "").trim();
      const financierGtid = String(body?.financierGtid || "").trim();
      if (!auctionId || !financierGtid) {
        return NextResponse.json(
          {
            ok: false,
            error: "auctionId and financierGtid are required",
            code: "INVALID_INPUT",
          },
          { status: 400 },
        );
      }
      const apr = Number(body?.apr);
      const amountUsd = Number(body?.amountUsd);
      if (!Number.isFinite(apr) || !Number.isFinite(amountUsd)) {
        return NextResponse.json(
          { ok: false, error: "apr and amountUsd must be numbers", code: "INVALID_INPUT" },
          { status: 400 },
        );
      }
      const result = await placeBid({
        auctionId,
        financierGtid,
        apr,
        amountUsd,
        conditions:
          body?.conditions === undefined ? undefined : String(body.conditions),
      });
      return NextResponse.json({ ok: true, action, ...result });
    }

    if (action === "award") {
      const auctionId = String(body?.auctionId || "").trim();
      if (!auctionId) {
        return NextResponse.json(
          { ok: false, error: "auctionId is required", code: "INVALID_INPUT" },
          { status: 400 },
        );
      }
      const result = await awardAuction(auctionId);
      return NextResponse.json({ ok: true, action, ...result });
    }

    // action === "cancel"
    const auctionId = String(body?.auctionId || "").trim();
    if (!auctionId) {
      return NextResponse.json(
        { ok: false, error: "auctionId is required", code: "INVALID_INPUT" },
        { status: 400 },
      );
    }
    const auction = await cancelAuction(auctionId);
    return NextResponse.json({ ok: true, action, auction });
  } catch (e: any) {
    logger.error("[api/financing-auction] POST failed", { error: e?.message });
    return auctionErrorResponse(e);
  }
}
