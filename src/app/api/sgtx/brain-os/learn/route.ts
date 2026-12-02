import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { learningLoop } from "@/lib/sgtx/brain-os/learning/learning-loop";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.brain-os.learn", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const feedback = await learningLoop.recordFeedback(body);
    return NextResponse.json({ ok: true, feedback });
  } catch (e: any) { return NextResponse.json({ ok: false, error: e.message }, { status: 500 }); }
}

export async function GET() {
  return NextResponse.json({
    ok: true,
    accuracy: learningLoop.getAccuracyMetrics(),
    knowledgeBase: learningLoop.getKnowledgeBase(),
    recentFeedback: learningLoop.getFeedback().slice(-10),
  });
}
