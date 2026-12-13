import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { prepareArbitrationCase } from "@/lib/sgtx/dispute";
import { missingRequiredField } from "@/lib/sgtx/http-error-map";
import { logger } from "@/lib/sgtx/logger";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    // prepareArbitrationCase expects { disputeId, arbitrationBody, claimLanguage }.
    const missing = missingRequiredField(body, ["disputeId", "arbitrationBody", "claimLanguage"]);
    if (missing) {
      return NextResponse.json({ ok: false, error: `${missing} required` }, { status: 400 });
    }
    const result = await prepareArbitrationCase(body);
    if (!result.ok) return NextResponse.json({ error: result.reason }, { status: 400 });
    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[api/disputes/arbitration] POST failed", { error: e?.message });
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
