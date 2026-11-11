// 3B.8.4 — Dynamic AI Pricing
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { computeDynamicPricing } from "@/lib/sgtx/distressed";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const { listingId } = _sjd1 as any;
    if (!listingId) return NextResponse.json({ error: "listingId required" }, { status: 400 });
    const result = await computeDynamicPricing(listingId);
    if (!result.ok) return NextResponse.json({ error: result.reason }, { status: 400 });
    return NextResponse.json(result);
  } catch (e: any) { logger.error("[distressed/price]", e); return NextResponse.json({ error: e.message }, { status: 500 }); }
}
