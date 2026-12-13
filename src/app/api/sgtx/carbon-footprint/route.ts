import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { calculateCarbonFootprint, generateCbamXml } from "@/lib/sgtx/documents/carbon-footprint";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const { ustn, transportMode, originCountry, destCountry, grossWeightKg, distanceKm, coldChain, hsCode, productionEmissionsKgCO2ePerTonne } = _sjd1 as any;
    if (!ustn || !transportMode || !grossWeightKg) return NextResponse.json({ error: "ustn, transportMode, grossWeightKg required" }, { status: 400 });
    const result = calculateCarbonFootprint({ ustn, transportMode, originCountry, destCountry, grossWeightKg, distanceKm, coldChain, hsCode, productionEmissionsKgCO2ePerTonne });
    return NextResponse.json({ ok: true, ...result, cbamXml: result.cbamApplicable ? generateCbamXml(result) : null });
  } catch (e: any) { return NextResponse.json({ error: e.message }, { status: 500 }); }
}
