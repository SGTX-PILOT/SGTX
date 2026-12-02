import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { containerAdvisor } from "@/lib/sgtx/ai/orchestrator";

export async function POST(req: NextRequest) {
  const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const { palletCount, palletType } = _sjd1 as any;
  if (!palletCount) return NextResponse.json({ error: "palletCount required" }, { status: 400 });
  const result = await containerAdvisor(Number(palletCount), palletType || "EUR");
  return NextResponse.json(result);
}
