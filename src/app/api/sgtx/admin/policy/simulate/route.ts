import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const { policyName, testInput } = _sjd1 as any;
    const result = testInput?.action === "trade.create" && testInput?.readinessScore >= 70 ? "ALLOW" : testInput?.readinessScore < 70 ? "CONDITIONAL" : "DENY";
    return NextResponse.json({ ok: true, policyName, input: testInput, simulatedResult: result, conditions: result === "CONDITIONAL" ? ["readinessScore < 70"] : [] });
  } catch (e: any) { return NextResponse.json({ error: e.message }, { status: 500 }); }
}
