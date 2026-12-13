import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { fileSgtxFeeDispute } from "@/lib/sgtx/dispute";
import { missingRequiredField } from "@/lib/sgtx/http-error-map";
import { logger } from "@/lib/sgtx/logger";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    // fileSgtxFeeDispute expects at minimum { ustn, actorGtid } (used for Governor context).
    const missing = missingRequiredField(body, ["ustn"]);
    if (missing) {
      return NextResponse.json({ ok: false, error: `${missing} required` }, { status: 400 });
    }
    const govResult = await requireGovernor(req, {
      action: "sgtx.disputes.fee-dispute",
      actorGtid: body?.actorGtid || body?.signerGtid,
      resourceUstn: body?.ustn,
      payload: body,
    });
    if (govResult) return govResult;
    const result = await fileSgtxFeeDispute(body);
    if (!result.ok) return NextResponse.json({ error: result.reason, code: result.code }, { status: 400 });
    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[api/disputes/fee-dispute] POST failed", { error: e?.message });
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
