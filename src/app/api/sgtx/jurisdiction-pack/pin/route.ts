import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { pinTradeToPacks, resolvePinnedPack } from "@/lib/sgtx/jurisdiction-pack";

export const dynamic = "force-dynamic";

// POST /api/sgtx/jurisdiction-pack/pin — AS-21: pin a trade to the pack versions
// effective at its creation. Pins are immutable for the life of the trade; a
// later pack activation NEVER re-pins an in-flight trade.
// Body: { ustn, originCountry, destinationCountry, note? }
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const result = await pinTradeToPacks({
      ustn: body.ustn,
      originCountry: body.originCountry,
      destinationCountry: body.destinationCountry,
      note: body.note,
    });
    if (result && result.ok === false) return NextResponse.json(result, { status: 422 });
    return NextResponse.json(result, { status: 201 });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

// GET /api/sgtx/jurisdiction-pack/pin?ustn=... — resolve a trade's pinned packs
export async function GET(req: NextRequest) {
  try {
    const ustn = req.nextUrl.searchParams.get("ustn");
    if (!ustn) {
      return NextResponse.json({ error: "ustn query param is required" }, { status: 400 });
    }
    const pinned = await resolvePinnedPack(ustn);
    if (!pinned) {
      return NextResponse.json({ ok: false, error: "NOT_PINNED", reason: "This trade is not pinned to jurisdiction packs." }, { status: 404 });
    }
    return NextResponse.json({ ok: true, ...pinned });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
