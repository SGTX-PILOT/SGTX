// 3B.7.3 — Cancel auto-payment (within cancel window)
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { cancelSettlement } from "@/lib/sgtx/settlement";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.settlement.cancel", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const { instructionId, buyerGtid } = body;
    if (!instructionId || !buyerGtid) return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    const result = await cancelSettlement({ instructionId, buyerGtid });
    if (!result.ok) return NextResponse.json({ error: result.reason, code: result.code }, { status: 400 });
    return NextResponse.json({ ok: true, message: "Payment cancelled successfully." });
  } catch (e: any) {
    logger.error("[settlement/cancel]", e);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
