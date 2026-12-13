// 3B.6.4.2 — Mark action plan complete (seller) + verify (inspector/buyer) → release hold
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { completeActionPlan } from "@/lib/sgtx/execution";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.execution.qc.action-complete", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const { actionPlanId, completedBy } = body;
    if (!actionPlanId || !completedBy) return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    const result = await completeActionPlan({ actionPlanId, completedBy });
    if (!result.ok) return NextResponse.json({ error: result.reason }, { status: 400 });
    return NextResponse.json({ ok: true, holdReleased: result.holdReleased });
  } catch (e: any) {
    logger.error("[execution/qc/action-complete]", e);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
