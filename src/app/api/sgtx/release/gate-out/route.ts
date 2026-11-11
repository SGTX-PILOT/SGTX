// 8.7 Step 6 — Gate-Out Event (terminal confirms container exited)
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// Transitions the authorisation from AUTHORISED → USED (Part 8.7).
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { recordGateOut } from "@/lib/sgtx/release";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const { ustn, containerNo, authorisationId, gateOperatorId } = _sjd1 as any;
    if (!ustn || !containerNo || !authorisationId || !gateOperatorId) return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    const result = await recordGateOut({ ustn, containerNo, authorisationId, gateOperatorId });
    if (!result.ok) return NextResponse.json({ error: result.reason }, { status: 400 });
    return NextResponse.json({
      ok: true,
      releaseStatus: result.releaseStatus,
      message: `Gate-out recorded. Authorisation transitioned to ${result.releaseStatus}. Shipment milestone updated to GATED_OUT.`,
    });
  } catch (e: any) { logger.error("[release/gate-out]", e); return NextResponse.json({ error: e.message }, { status: 500 }); }
}
