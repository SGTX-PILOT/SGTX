import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { incotermSummary } from "@/lib/sgtx/ai/orchestrator";

export async function POST(req: NextRequest) {
  const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const { incoterm, buyerCountry, sellerCountry } = _sjd1 as any;
  if (!incoterm) return NextResponse.json({ error: "incoterm required" }, { status: 400 });
  const result = await incotermSummary(incoterm, buyerCountry || "", sellerCountry || "");
  return NextResponse.json(result);
}
