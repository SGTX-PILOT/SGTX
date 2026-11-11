import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { checkMultiRegionCompliance } from "@/lib/sgtx/compliance/multi-region-pesticides";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.regional-pesticides.mrl-check", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const { pesticide, commodity, detectedLevelMgKg, destinationCountry, euProductCode } = body;
    if (!pesticide || !commodity || typeof detectedLevelMgKg !== "number") {
      return NextResponse.json({ error: "Required: { pesticide, commodity, detectedLevelMgKg, destinationCountry?, euProductCode? }" }, { status: 400 });
    }
    const result = await checkMultiRegionCompliance(pesticide, commodity, detectedLevelMgKg, destinationCountry, euProductCode);
    return NextResponse.json({ ok: true, ...result });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e.message }, { status: 500 });
  }
}
