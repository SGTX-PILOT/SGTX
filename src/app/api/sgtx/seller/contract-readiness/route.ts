// GET  /api/sgtx/seller/contract-readiness?ustn=X — calculate Contract Readiness
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// POST /api/sgtx/seller/contract-readiness — calculate with explicit input
import { NextRequest, NextResponse } from "next/server";
import { calculateContractReadiness } from "@/lib/sgtx/seller/contract-readiness";
import { logger } from "@/lib/sgtx/logger";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.seller.contract-readiness", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const result = calculateContractReadiness(body);
    return NextResponse.json({ ok: true, ...result });
  } catch (e: any) {
    logger.error("contract-readiness POST failed", { error: e?.message });
    return NextResponse.json({ ok: false, error: e?.message || "calculation failed" }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({
    ok: true,
    route: "/api/sgtx/seller/contract-readiness",
    description: "Calculate Contract Readiness (READY / ACTION_REQUIRED / BLOCKED)",
    items: ["Commercial Terms", "EXW Price", "Packing", "Logistics", "Capacity", "Required Addenda", "Documents", "QC", "LAB", "Customs", "Insurance", "Settlement"],
    states: ["READY", "ACTION_REQUIRED", "BLOCKED"],
  });
}
