import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { priceDeviationCheck } from "@/lib/sgtx/ai/orchestrator";
export async function POST(req: NextRequest) {
  const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const { commodity, enteredPrice, aiBandLow, aiBandHigh } = _sjd1 as any;
  if (!commodity) return NextResponse.json({ error: "commodity required" }, { status: 400 });
  const result = await priceDeviationCheck(commodity, Number(enteredPrice), Number(aiBandLow), Number(aiBandHigh));
  return NextResponse.json(result);
}
