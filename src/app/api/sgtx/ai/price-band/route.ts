import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { generatePriceBand } from "@/lib/sgtx/ai/orchestrator";

// POST /api/sgtx/ai/price-band  { commodity, hsCode, originCountry, destCountry }
export async function POST(req: NextRequest) {
  const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const { commodity, hsCode, originCountry, destCountry } = _sjd1 as any;
  if (!commodity) return NextResponse.json({ error: "commodity required" }, { status: 400 });
  const result = await generatePriceBand(commodity, hsCode || "", originCountry || "", destCountry || "");
  return NextResponse.json(result);
}
