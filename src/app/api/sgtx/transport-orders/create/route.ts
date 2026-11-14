// SGTX — §7 TransportOrder: create a draft transport order (advisory plan →
// executable instruction candidate). POST /api/sgtx/transport-orders/create
// body: { ustn, mode, originCode, destinationCode, issuedByGtid,
//         contractingCarrierGtid?, performingCarrierGtid?, providerType?,
//         providerGtid?, originName?, destinationName?,
//         requestedPickupFrom?, requestedPickupTo?, cutoffAt?,
//         quoteId?, bookingId?, legId?, terms?, instructions?, metadata? }
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { createTransportOrder } from "@/lib/sgtx/transport-orders";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { data: body, error } = await safeJsonBody(req);
    if (error) return NextResponse.json({ ok: false, error: `invalid body: ${error}` }, { status: 400 });
    const result = await createTransportOrder({
      ustn: String(body?.ustn || ""),
      mode: String(body?.mode || ""),
      originCode: String(body?.originCode || ""),
      destinationCode: String(body?.destinationCode || ""),
      issuedByGtid: String(body?.issuedByGtid || ""),
      contractingCarrierGtid: body?.contractingCarrierGtid ? String(body.contractingCarrierGtid) : undefined,
      performingCarrierGtid: body?.performingCarrierGtid ? String(body.performingCarrierGtid) : undefined,
      providerType: body?.providerType ? String(body.providerType) : undefined,
      providerGtid: body?.providerGtid ? String(body.providerGtid) : undefined,
      originName: body?.originName ? String(body.originName) : undefined,
      destinationName: body?.destinationName ? String(body.destinationName) : undefined,
      requestedPickupFrom: body?.requestedPickupFrom ? String(body.requestedPickupFrom) : undefined,
      requestedPickupTo: body?.requestedPickupTo ? String(body.requestedPickupTo) : undefined,
      cutoffAt: body?.cutoffAt ? String(body.cutoffAt) : undefined,
      quoteId: body?.quoteId ? String(body.quoteId) : undefined,
      bookingId: body?.bookingId ? String(body.bookingId) : undefined,
      legId: body?.legId ? String(body.legId) : undefined,
      terms:
        body?.terms && typeof body.terms === "object" && !Array.isArray(body.terms)
          ? (body.terms as Record<string, unknown>)
          : undefined,
      instructions: body?.instructions ? String(body.instructions) : undefined,
      metadata:
        body?.metadata && typeof body.metadata === "object" && !Array.isArray(body.metadata)
          ? (body.metadata as Record<string, unknown>)
          : undefined,
    });
    if (!result.ok)
      return NextResponse.json(
        { ok: false, error: result.reason, code: result.code },
        { status: result.code === "INVALID_TRANSITION" || result.code === "STOPS_INCOMPLETE" ? 409 : 400 }
      );
    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[api/transport-orders/create] POST failed", { error: e?.message });
    return NextResponse.json({ ok: false, error: e?.message || "internal error" }, { status: 500 });
  }
}
