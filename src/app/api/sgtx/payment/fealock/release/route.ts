// POST /api/sgtx/payment/fealock/release — body: { ustn }
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// Releases FeeLock after settlement / dispute resolution (Part 6.6)
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { releaseFeeLock } from "@/lib/sgtx/payment/fealock";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.payment.fealock.release", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const { ustn } = body;
    if (!ustn) return NextResponse.json({ error: "ustn required" }, { status: 400 });

    const result = await releaseFeeLock(ustn);
    return NextResponse.json({
      ok: true,
      feeLock: result,
      message: "FeeLock released. Settlement complete.",
    });
  } catch (e: any) {
    logger.error("[payment/fealock/release]", e);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
