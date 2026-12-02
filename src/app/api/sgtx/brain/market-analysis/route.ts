// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { NextRequest, NextResponse } from "next/server";
import { analyzeMarket, validateQuotePrice } from "@/lib/sgtx/ai/brain";

// POST /api/sgtx/brain/market-analysis
// Body: { commodity, hsCode?, quotedPriceUsd?, port?, unit? }
// If quotedPriceUsd is provided, also validates the quote against market data.
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.brain.market-analysis", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const { commodity, hsCode, quotedPriceUsd, port, unit } = body;

    if (!commodity) {
      return NextResponse.json({ error: "commodity required" }, { status: 400 });
    }

    const analysis = await analyzeMarket(commodity, hsCode);

    let quoteValidation = null;
    if (quotedPriceUsd && port && unit) {
      quoteValidation = await validateQuotePrice({ commodity, hsCode, quotedPriceUsd, port, unit });
    }

    return NextResponse.json({
      ok: true,
      commodity,
      analysis,
      quoteValidation,
    });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
