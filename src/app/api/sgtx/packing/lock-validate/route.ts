// 5.10 — Packing Plan Lock Validation (Governor A4)
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { validatePackingPlanLock } from "@/lib/sgtx/packing";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.packing.lock-validate", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const { totalGrossKg, maxPayloadKg, palletHeights, maxStackingHeightMm, coldTreatmentRequired, coldTreatmentCertUploaded, incompatibleCommodities } = body;
    if (totalGrossKg === undefined || !maxPayloadKg || !palletHeights) return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    const result = validatePackingPlanLock({ totalGrossKg: +totalGrossKg, maxPayloadKg: +maxPayloadKg, palletHeights, maxStackingHeightMm: +maxStackingHeightMm || 1600, coldTreatmentRequired: !!coldTreatmentRequired, coldTreatmentCertUploaded: !!coldTreatmentCertUploaded, incompatibleCommodities });
    return NextResponse.json(result);
  } catch (e: any) { logger.error("[packing/lock-validate]", e); return NextResponse.json({ error: e.message }, { status: 500 }); }
}
