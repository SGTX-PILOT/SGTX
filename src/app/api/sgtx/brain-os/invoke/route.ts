import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { brainOrchestrator } from "@/lib/sgtx/brain-os/core/orchestrator";
export const dynamic = "force-dynamic";
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const { capability, input } = _sjd1 as any;
    if (!capability) return NextResponse.json({ error: "Required: { capability: string, input?: any }" }, { status: 400 });
    const result = await brainOrchestrator.invoke(capability, input || {});
    return NextResponse.json({ ok: true, capability, result });
  } catch (e: any) { return NextResponse.json({ ok: false, error: e.message }, { status: 500 }); }
}
