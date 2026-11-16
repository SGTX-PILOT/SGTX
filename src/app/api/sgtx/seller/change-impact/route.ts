// POST /api/sgtx/seller/change-impact — calculate Buyer-Change Impact
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// GET  /api/sgtx/seller/change-impact — route info
import { NextRequest, NextResponse } from "next/server";
import { calculateBuyerChangeImpact } from "@/lib/sgtx/seller/change-impact";
import { logger } from "@/lib/sgtx/logger";
import { mapDomainError } from "@/lib/sgtx/http-error-map";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    // SESSION-12 FIX: calculateBuyerChangeImpact dereferences input.original /
    // input.proposed — an empty body crashed on o.quantity → 500. Honest 400.
    if (!body || typeof body !== "object" || !body.original || typeof body.original !== "object" || !body.proposed || typeof body.proposed !== "object") {
      return NextResponse.json({ ok: false, error: "original and proposed objects are required" }, { status: 400 });
    }
    const govResult = await requireGovernor(req, { action: "sgtx.seller.change-impact", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const result = calculateBuyerChangeImpact(body);
    return NextResponse.json({ ok: true, ...result });
  } catch (e: any) {
    logger.error("change-impact POST failed", { error: e?.message });
    const __mapped = mapDomainError(e);
    return NextResponse.json({ ok: false, error: __mapped.message }, { status: __mapped.status });
  }
}

export async function GET() {
  return NextResponse.json({
    ok: true,
    route: "/api/sgtx/seller/change-impact",
    description: "Calculate Buyer-Change Impact (amendment downstream effects)",
    states: ["UNCHANGED", "RECALCULATED", "INVALIDATED", "RECONFIRM_REQUIRED", "REQUOTE_REQUIRED", "REGENERATE_REQUIRED"],
  });
}
