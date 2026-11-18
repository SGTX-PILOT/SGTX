// ═══════════════════════════════════════════════════════════════════════════
// SGTX — Per-Shipment Trade Credit Insurance API (N5, innovation cycle 2)
// ═══════════════════════════════════════════════════════════════════════════
//
// GET  /api/sgtx/credit-insurance
//   → portfolio stats (quotes by band, bound count, total premium, avg rate)
//     + the 20 most recent quotes.
//
// GET  /api/sgtx/credit-insurance?ustn=SGTX-…
//   → every quote issued against one trade (404 when the USTN is unknown).
//
// POST /api/sgtx/credit-insurance  body:
//   { action: "quote", ustn: "SGTX-…", coveragePercent?: 1-100 }
//     → cargo-state-aware underwriting: QC/lab/customs/milestone verdicts from
//       the live trade record + buyer TRI passport + §4 party standing →
//       riskBand (LOW|MEDIUM|HIGH|UNINSURABLE) + deterministic premium curve.
//       Returns the persisted quote (TCI-YYYYMMDD-NNN, status QUOTED) plus
//       the full assessment breakdown.
//
//   { action: "bind", quoteId: "TCI-…" }
//     → bind a QUOTED policy (status BOUND + boundAt).
//       409 when the quote is not QUOTED (or UNINSURABLE).
// ═══════════════════════════════════════════════════════════════════════════
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { db } from "@/lib/db";
import { mapDomainError } from "@/lib/sgtx/http-error-map";
import {
  underwrite,
  bindPolicy,
  insuranceStats,
  quotesForTrade,
  listQuotes,
  toPublicQuote,
  InsuranceConflictError,
} from "@/lib/sgtx/credit-insurance";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const ustnParam = req.nextUrl.searchParams.get("ustn");

    if (ustnParam && ustnParam.trim() !== "") {
      const ustn = ustnParam.trim();
      const trade = await db.trade.findUnique({
        where: { ustn },
        select: { ustn: true },
      });
      if (!trade) {
        return NextResponse.json({ error: `Trade ${ustn} not found` }, { status: 404 });
      }
      const quotes = await quotesForTrade(ustn);
      return NextResponse.json({
        ok: true,
        ustn,
        count: quotes.length,
        quotes: quotes.map(toPublicQuote),
      });
    }

    const [stats, quotes] = await Promise.all([insuranceStats(), listQuotes(20)]);
    return NextResponse.json({
      ok: true,
      stats,
      quotes: quotes.map(toPublicQuote),
    });
  } catch (e: any) {
    logger.error("[api/credit-insurance] GET failed", { error: e?.message });
    const __mapped = mapDomainError(e);
    return NextResponse.json({ error: __mapped.message }, { status: __mapped.status });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { safeJsonBody } = await import("@/lib/sgtx/safe-json");
    const { data: body, error } = await safeJsonBody(req);
    if (error) {
      return NextResponse.json({ error: `invalid body: ${error}` }, { status: 400 });
    }

    const action = body?.action;

    // ── Quote: cargo-state-aware per-shipment underwriting ─────────────────
    if (action === "quote") {
      const ustn = typeof body?.ustn === "string" ? body.ustn.trim() : "";
      if (!ustn) {
        return NextResponse.json(
          { error: "ustn is required for action \"quote\"" },
          { status: 400 },
        );
      }
      let coveragePercent: number | undefined;
      if (
        body?.coveragePercent !== undefined &&
        body?.coveragePercent !== null &&
        body?.coveragePercent !== ""
      ) {
        const v = Number(body.coveragePercent);
        if (!Number.isFinite(v) || v < 1 || v > 100) {
          return NextResponse.json(
            { error: "coveragePercent must be a number between 1 and 100" },
            { status: 400 },
          );
        }
        coveragePercent = v;
      }

      const result = await underwrite({ ustn, coveragePercent });
      return NextResponse.json({
        ok: true,
        quote: toPublicQuote(result.quote),
        assessment: result.assessment,
      });
    }

    // ── Bind: QUOTED → BOUND (+boundAt) ───────────────────────────────────
    if (action === "bind") {
      const quoteId = typeof body?.quoteId === "string" ? body.quoteId.trim() : "";
      if (!quoteId) {
        return NextResponse.json(
          { error: "quoteId is required for action \"bind\"" },
          { status: 400 },
        );
      }
      const quote = await bindPolicy(quoteId);
      return NextResponse.json({
        ok: true,
        quote: toPublicQuote(quote),
      });
    }

    return NextResponse.json(
      { error: 'action must be "quote" or "bind"' },
      { status: 400 },
    );
  } catch (e: any) {
    if (e instanceof InsuranceConflictError) {
      logger.warn("[api/credit-insurance] bind conflict", { error: e.message });
      return NextResponse.json({ error: e.message }, { status: 409 });
    }
    logger.error("[api/credit-insurance] POST failed", { error: e?.message });
    const __mapped = mapDomainError(e);
    return NextResponse.json({ error: __mapped.message }, { status: __mapped.status });
  }
}
