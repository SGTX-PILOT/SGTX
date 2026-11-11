// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { NextRequest, NextResponse } from "next/server";
export const dynamic = "force-dynamic";
export async function GET() {
  const { getMockScenarioList } = await import("@/lib/sgtx/customs-gateway/mock-government");
  return NextResponse.json({ ok: true, scenarios: getMockScenarioList() });
}
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.customs-gateway.mock", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const { mockSubmit, runMockScenario } = await import("@/lib/sgtx/customs-gateway/mock-government");
    if (body.scenarioId) {
      const result = await runMockScenario(body.scenarioId);
      return NextResponse.json({ ok: true, ...result });
    }
    const result = await mockSubmit(body.system || "MOCK-ACE", body.declaration || {}, body.scenario);
    return NextResponse.json({ ok: true, result });
  } catch (e: any) { return NextResponse.json({ ok: false, error: e.message }, { status: 500 }); }
}
