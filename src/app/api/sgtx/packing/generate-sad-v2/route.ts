// 5.5 — Nafeza SAD V2 (full spec JSON + XML with ACID, certificates, transport, invoice ref)
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { generateNafezaSad } from "@/lib/sgtx/packing";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.packing.generate-sad-v2", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const { ustn, tradeId, sellerGtid, brokerGtid, regime, customsOffice, hsCode, originCountry, destCountry } = body;
    if (!ustn || !sellerGtid || !hsCode || !originCountry || !destCountry) return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    const result = await generateNafezaSad({ ustn, tradeId, sellerGtid, brokerGtid, regime: regime || "EXPORT", customsOffice, hsCode, originCountry, destCountry });
    if (!result.ok) return NextResponse.json({ error: result.reason }, { status: 400 });
    return NextResponse.json(result);
  } catch (e: any) { logger.error("[packing/generate-sad-v2]", e); return NextResponse.json({ error: e.message }, { status: 500 }); }
}
