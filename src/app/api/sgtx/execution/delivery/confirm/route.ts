// 3B.6.7 — Delivery Confirmation — FORMAL POD (Master Logistics Baseline §35).
// The legacy one-click buyer DELIVERED is REPLACED: callers must supply the
// formal POD record. See src/lib/sgtx/execution/index.ts::confirmDelivery.
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { confirmDelivery } from "@/lib/sgtx/execution";
import { onShipmentDelivered } from "@/lib/sgtx/state-vector/event-spine";

export async function POST(req: NextRequest) {
  try {
    const { safeJsonBody } = await import("@/lib/sgtx/safe-json");
    const { data: body, error } = await safeJsonBody(req);
    if (error) return NextResponse.json({ error: `invalid body: ${error}` }, { status: 400 });
    const govResult = await requireGovernor(req, { action: "sgtx.execution.delivery.confirm", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const { shipmentId, buyerGtid, voiceTranscript, biometricVerified, pod } = body || {};
    if (!shipmentId || !buyerGtid) return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    const result = await confirmDelivery({ shipmentId, buyerGtid, voiceTranscript, biometricVerified, pod });
    if (!result.ok) {
      // §35: POD_REQUIRED / POD_INVALID are policy rejections → 422.
      const status = result.code === "POD_REQUIRED" || result.code === "POD_INVALID" ? 422 : 400;
      return NextResponse.json({ error: result.reason, code: result.code }, { status });
    }
    // ── EVENT-SPINE WIRING (P0 harmony fix) ──
    // Shipment DELIVERED → advance the physicalOperational state-vector domain
    // from PENDING → COMPLETED. Non-fatal — never breaks delivery confirmation.
    // The ustn is threaded from the request body or the confirmDelivery result.
    const _deliveryUstn = body?.ustn || (result as any)?.ustn || (result as any)?.tradeUstn;
    if (_deliveryUstn) {
      await onShipmentDelivered(_deliveryUstn, `Delivery confirmed for shipment ${shipmentId}`);
    }
    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[execution/delivery/confirm]", e);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
