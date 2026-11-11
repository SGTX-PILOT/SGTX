// 3B.6.4.3 — Accept Reinspection Request
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { acceptReinspection } from "@/lib/sgtx/execution";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.execution.qc.reinspection-accept", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const { requestId, qcProviderGtid } = body;
    if (!requestId || !qcProviderGtid) return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    const result = await acceptReinspection({ requestId, qcProviderGtid });
    if (!result.ok) return NextResponse.json({ error: result.reason }, { status: 400 });
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    logger.error("[execution/qc/reinspection-accept]", e);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
