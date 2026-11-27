// ═══════════════════════════════════════════════════════════════════════════
// SGTX — Dynamic Discounting / Early-Pay Marketplace API (Innovation Cycle 2, N7)
// ═══════════════════════════════════════════════════════════════════════════
//
// GET  /api/sgtx/early-pay
//   → marketplace stats (offers by status, listed/settled volumes, avg APR
//     equivalent) + the pricing model constants + recent offers
//
// GET  /api/sgtx/early-pay?ustn=SGTX-…
//   → all early-pay offers for one trade + the sellable (unpaid PENDING/
//     APPROVED COMMERCIAL) receivables that can still be listed
//
// POST /api/sgtx/early-pay   body (action-dispatched):
//   { action: "offer",   ustn, invoiceId?, discountPct?, daysEarly? }
//       → builds a deterministic offer from the trade's unpaid COMMERCIAL
//         receivable (curve price unless discountPct is supplied; daysEarly
//         defaults to days until dueDate, clamped [5, 120])
//   { action: "accept",  offerId, funderGtid }
//       → a BANK/PFI tenant takes the receivable (OFFERED → ACCEPTED)
//   { action: "settle",  offerId }
//       → the funder's advance lands on the Invoice ledger (ACCEPTED →
//         SETTLED, Invoice.paidAmountUsd += advanceUsd, PAID when covered)
//   { action: "expire" }
//       → flips OFFERED offers whose early-pay window elapsed → EXPIRED
//
// ERROR CODES (machine-readable `code` field on every 4xx):
//   400 INVALID_INPUT      — malformed JSON / missing or out-of-range fields
//   403 INELIGIBLE_FUNDER  — acceptor is not a live sanctions-clear BANK/PFI
//                            tenant, or is the offer's own seller
//   404 NOT_FOUND          — trade / invoice / offer / tenant does not exist
//   409 OFFER_STATE_CONFLICT — wrong lifecycle status (accept a non-OFFERED
//                            offer, settle a non-ACCEPTED offer, duplicate
//                            open offer on one receivable, already-paid
//                            invoice)
//   500                    — unexpected errors (mapped via mapDomainError)
// ═══════════════════════════════════════════════════════════════════════════
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { mapDomainError } from "@/lib/sgtx/http-error-map";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import {
  EarlyPayError,
  APR_BASE_PCT,
  TRI_RISK_PREMIUM_LADDER,
  AGE_PREMIUM_LADDER,
  DISCOUNT_FLOOR_PCT,
  DISCOUNT_CAP_PCT,
  DAYS_EARLY_MIN,
  DAYS_EARLY_MAX,
  buildOffer,
  acceptOffer,
  settleOffer,
  expireStale,
  earlyPayStats,
  listOffers,
  offersForTrade,
} from "@/lib/sgtx/early-pay";

export const dynamic = "force-dynamic";

function earlyPayErrorResponse(e: unknown): NextResponse {
  if (e instanceof EarlyPayError) {
    return NextResponse.json({ ok: false, error: e.message, code: e.code }, { status: e.status });
  }
  const mapped = mapDomainError(e);
  return NextResponse.json({ ok: false, error: mapped.message }, { status: mapped.status });
}

export async function GET(req: NextRequest) {
  try {
    const ustn = req.nextUrl.searchParams.get("ustn");

    if (ustn) {
      const result = await offersForTrade(ustn);
      return NextResponse.json({ ok: true, ...result });
    }

    const limitParam = req.nextUrl.searchParams.get("limit");
    const limit = limitParam ? parseInt(limitParam, 10) : 20;

    const stats = await earlyPayStats();
    const offers = await listOffers(limit);
    return NextResponse.json({
      ok: true,
      marketplace: "DYNAMIC_DISCOUNTING",
      pricingModel: {
        aprBasePct: APR_BASE_PCT,
        // JSON cannot carry Infinity — the open-ended top bucket is emitted
        // as `below: null` (i.e. no upper bound).
        triRiskPremiumLadder: TRI_RISK_PREMIUM_LADDER.map((b) => ({
          below: Number.isFinite(b.below) ? b.below : null,
          premiumPct: b.premiumPct,
          label: b.label,
        })),
        agePremiumLadder: AGE_PREMIUM_LADDER,
        discountFloorPct: DISCOUNT_FLOOR_PCT,
        discountCapPct: DISCOUNT_CAP_PCT,
        daysEarly: { min: DAYS_EARLY_MIN, max: DAYS_EARLY_MAX },
      },
      stats,
      offers,
    });
  } catch (e: unknown) {
    logger.error("[api/early-pay] GET failed", { error: e instanceof Error ? e.message : String(e) });
    return earlyPayErrorResponse(e);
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

    const action = String(body?.action || "");
    if (!["offer", "accept", "settle", "expire"].includes(action)) {
      return NextResponse.json(
        {
          ok: false,
          error: 'action must be one of "offer" | "accept" | "settle" | "expire"',
          code: "INVALID_INPUT",
        },
        { status: 400 },
      );
    }

    if (action === "offer") {
      const ustn = String(body?.ustn || "").trim();
      if (!ustn) {
        return NextResponse.json(
          { ok: false, error: "ustn is required", code: "INVALID_INPUT" },
          { status: 400 },
        );
      }
      const invoiceId = body?.invoiceId ? String(body.invoiceId) : undefined;
      const discountPct = body?.discountPct !== undefined ? Number(body.discountPct) : undefined;
      const daysEarly = body?.daysEarly !== undefined ? Number(body.daysEarly) : undefined;
      if (discountPct !== undefined && (Number.isNaN(discountPct) || discountPct < 0)) {
        return NextResponse.json(
          { ok: false, error: "discountPct must be a number >= 0", code: "INVALID_INPUT" },
          { status: 400 },
        );
      }
      if (daysEarly !== undefined && (Number.isNaN(daysEarly) || daysEarly <= 0)) {
        return NextResponse.json(
          { ok: false, error: "daysEarly must be a number > 0", code: "INVALID_INPUT" },
          { status: 400 },
        );
      }

      const result = await buildOffer({ ustn, invoiceId, discountPct, daysEarly });
      return NextResponse.json({ ok: true, action: "offer", ...result }, { status: 201 });
    }

    if (action === "accept") {
      const offerId = String(body?.offerId || "").trim();
      const funderGtid = String(body?.funderGtid || "").trim();
      if (!offerId || !funderGtid) {
        return NextResponse.json(
          { ok: false, error: "offerId and funderGtid are required", code: "INVALID_INPUT" },
          { status: 400 },
        );
      }
      const offer = await acceptOffer(offerId, funderGtid);
      return NextResponse.json({ ok: true, action: "accept", offer });
    }

    if (action === "settle") {
      const offerId = String(body?.offerId || "").trim();
      if (!offerId) {
        return NextResponse.json(
          { ok: false, error: "offerId is required", code: "INVALID_INPUT" },
          { status: 400 },
        );
      }
      const result = await settleOffer(offerId);
      return NextResponse.json({ ok: true, action: "settle", ...result });
    }

    // action === "expire"
    const result = await expireStale();
    return NextResponse.json({ ok: true, action: "expire", expiredCount: result.expired.length, expired: result.expired });
  } catch (e: unknown) {
    logger.error("[api/early-pay] POST failed", { error: e instanceof Error ? e.message : String(e) });
    return earlyPayErrorResponse(e);
  }
}
