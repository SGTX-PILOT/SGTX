// 5.6 — Collaborative Packing Plan Editing
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { joinPackingPlanSession, leavePackingPlanSession, getActiveEditors } from "@/lib/sgtx/packing";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.packing.collaborative", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const { action, planId, editor } = body;
    if (action === "leave") { leavePackingPlanSession(planId, body.employeeGtid); return NextResponse.json({ ok: true }); }
    if (!planId || !editor) return NextResponse.json({ error: "planId and editor required" }, { status: 400 });
    const result = joinPackingPlanSession(planId, editor);
    return NextResponse.json(result);
  } catch (e: any) { logger.error("[packing/collaborative]", e); return NextResponse.json({ error: e.message }, { status: 500 }); }
}

export async function GET(req: NextRequest) {
  const planId = req.nextUrl.searchParams.get("planId");
  if (!planId) return NextResponse.json({ error: "planId required" }, { status: 400 });
  return NextResponse.json({ editors: getActiveEditors(planId) });
}
