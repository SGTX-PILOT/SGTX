// SGTX — §7 Custody: record a custody handover (CARGO or EQUIPMENT — the two
// custodies transfer SEPARATELY). POST /api/sgtx/custody/transfer  body: {
//   ustn, custodyType, equipmentRef?, fromPartyGtid, toPartyGtid,
//   fromRole?, toRole?, transferPoint?, evidenceType, evidenceRef?,
//   transportOrderId?, tripId?, legId?, eirId?, gateEventId?,
//   actorGtid, confirm?
// }
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { recordCustodyTransfer } from "@/lib/sgtx/custody";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { data: body, error } = await safeJsonBody(req);
    if (error) return NextResponse.json({ ok: false, error: `invalid body: ${error}` }, { status: 400 });
    const result = await recordCustodyTransfer({
      ustn: String(body?.ustn || ""),
      custodyType: String(body?.custodyType || ""),
      equipmentRef: body?.equipmentRef ? String(body.equipmentRef) : undefined,
      fromPartyGtid: String(body?.fromPartyGtid || ""),
      toPartyGtid: String(body?.toPartyGtid || ""),
      fromRole: body?.fromRole ? String(body.fromRole) : undefined,
      toRole: body?.toRole ? String(body.toRole) : undefined,
      transferPoint: body?.transferPoint ? String(body.transferPoint) : undefined,
      evidenceType: String(body?.evidenceType || ""),
      evidenceRef: body?.evidenceRef ? String(body.evidenceRef) : undefined,
      transportOrderId: body?.transportOrderId ? String(body.transportOrderId) : undefined,
      tripId: body?.tripId ? String(body.tripId) : undefined,
      legId: body?.legId ? String(body.legId) : undefined,
      eirId: body?.eirId ? String(body.eirId) : undefined,
      gateEventId: body?.gateEventId ? String(body.gateEventId) : undefined,
      actorGtid: String(body?.actorGtid || ""),
      confirm: body?.confirm === true,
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
    logger.error("[api/custody/transfer] POST failed", { error: e?.message });
    return NextResponse.json({ ok: false, error: e?.message || "internal error" }, { status: 500 });
  }
}
