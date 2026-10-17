// 3B.6.7 — Delivery Confirmation (one-click or voice)
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { confirmDelivery } from "@/lib/sgtx/execution";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const govResult = await requireGovernor(req, { action: "sgtx.execution.delivery.confirm", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const { shipmentId, buyerGtid, voiceTranscript, biometricVerified } = body;
    if (!shipmentId || !buyerGtid) return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    const result = await confirmDelivery({ shipmentId, buyerGtid, voiceTranscript, biometricVerified });
    if (!result.ok) {
      return NextResponse.json({ error: result.reason, code: result.code }, { status: 400 });
    }
    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[execution/delivery/confirm]", e);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
