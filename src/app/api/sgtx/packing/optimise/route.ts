// 5.1.3 — Palletisation Optimiser (ORTools CP-SAT simulated)
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { optimisePalletisation } from "@/lib/sgtx/packing";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.packing.optimise", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const { cartonDimensionsMm, palletDimensionsMm, maxStackingHeightMm, maxPayloadKg, netPerCartonKg, totalKg } = body;
    if (!cartonDimensionsMm || !palletDimensionsMm || !maxStackingHeightMm || !maxPayloadKg || !netPerCartonKg || !totalKg) return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    const result = optimisePalletisation({ cartonDimensionsMm, palletDimensionsMm, maxStackingHeightMm: +maxStackingHeightMm, maxPayloadKg: +maxPayloadKg, netPerCartonKg: +netPerCartonKg, totalKg: +totalKg });
    return NextResponse.json(result);
  } catch (e: any) { logger.error("[packing/optimise]", e); return NextResponse.json({ error: e.message }, { status: 500 }); }
}
