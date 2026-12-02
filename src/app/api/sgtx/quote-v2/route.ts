// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { NextRequest, NextResponse } from "next/server";
import { createQuote, listQuotes } from "@/lib/sgtx/quote";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const ustn = req.nextUrl.searchParams.get("ustn");
  const sellerGtid = req.nextUrl.searchParams.get("sellerGtid");
  const buyerGtid = req.nextUrl.searchParams.get("buyerGtid");
  const status = req.nextUrl.searchParams.get("status");
  const quotes = await listQuotes({ ustn: ustn || undefined, sellerGtid: sellerGtid || undefined, buyerGtid: buyerGtid || undefined, status: status || undefined });
  return NextResponse.json({ ok: true, quotes, count: quotes.length, filter: { ustn, sellerGtid, buyerGtid, status } });
}

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.quote-v2", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    // API-AUDIT FIX 2026-11-11: createQuote returns null on bad input (silent),
    // which this route turned into an opaque 500. Validate honestly → 422 with
    // the exact missing fields.
    const required = ["ustn", "tradeId", "sellerGtid", "buyerGtid", "totalQuote", "exwPrice", "sgtxFee", "exwTotal", "incoterm"];
    const missing = required.filter((k) => body?.[k] === undefined || body?.[k] === null || body?.[k] === "");
    if (missing.length) {
      return NextResponse.json({ ok: false, error: "MISSING_FIELDS", missing }, { status: 422 });
    }
    const q = await createQuote(body);
    if (!q) return NextResponse.json({ ok: false, error: "Failed to create quote" }, { status: 500 });
    return NextResponse.json({ ok: true, quote: q });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e.message }, { status: 500 });
  }
}
