// 5.2.5 — Lock Packing Plan + Generate SSCCs
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { lockPackingPlan } from "@/lib/sgtx/packing";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.packing.lock", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const { ustn, tradeId, sellerGtid, planData, palletTareKg } = body;
    if (!ustn || !sellerGtid || !planData || !palletTareKg) return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    const result = await lockPackingPlan({ ustn, tradeId, sellerGtid, planData, palletTareKg: +palletTareKg });
    if (!result.ok) return NextResponse.json({ error: result.reason }, { status: 400 });
    return NextResponse.json(result);
  } catch (e: any) { logger.error("[packing/lock]", e); return NextResponse.json({ error: e.message }, { status: 500 }); }
}
