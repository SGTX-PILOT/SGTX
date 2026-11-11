import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { alternativePortSuggester } from "@/lib/sgtx/ai/orchestrator";
export async function POST(req: NextRequest) {
  const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const { destCountry, commodity, currentPort } = _sjd1 as any;
  if (!destCountry) return NextResponse.json({ error: "destCountry required" }, { status: 400 });
  const result = await alternativePortSuggester(destCountry, commodity || "", currentPort || "");
  return NextResponse.json(result);
}
