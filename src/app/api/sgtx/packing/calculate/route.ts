// 5.1.2 — Weight Calculation Engine
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { calculateWeights } from "@/lib/sgtx/packing";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const govResult = await requireGovernor(req, { action: "sgtx.packing.calculate", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const { commodities, palletTareKg } = body;
    if (!Array.isArray(commodities) || !palletTareKg) return NextResponse.json({ error: "commodities array and palletTareKg required" }, { status: 400 });
    const result = calculateWeights({ commodities, palletTareKg: +palletTareKg });
    return NextResponse.json(result);
  } catch (e: any) { logger.error("[packing/calculate]", e); return NextResponse.json({ error: e.message }, { status: 500 }); }
}
