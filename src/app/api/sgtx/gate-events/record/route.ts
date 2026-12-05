// SGTX — §15 Gate Events: record a single gate event (idempotent, §27 dedup).
// POST /api/sgtx/gate-events/record  body: {
//   ustn, gateLocation?, eventType, evidenceSource, sourceSystem?, messageRef?,
//   operatorGtid?, limitations?, equipmentRef?, driverId?, vehicleRef?,
//   appointmentRef?, eirId?, custodyTransferId?, eventTime?, idempotencyKey?, metadata?
// }
// A repeated terminal message (same idempotencyKey) returns HTTP 200 with
// {ok:true, status:"DUPLICATE", duplicateOfId} — dedup is a SUCCESS path (§27).
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { recordGateEvent } from "@/lib/sgtx/gate-events";

export const dynamic = "force-dynamic";

// limitations / metadata are a string | string-keyed object at the type boundary.
const isStringOrRecord = (v: unknown): v is string | Record<string, unknown> =>
  typeof v === "string" || (typeof v === "object" && v !== null && !Array.isArray(v));

export async function POST(req: NextRequest) {
  try {
    const { data: body, error } = await safeJsonBody(req);
    if (error) return NextResponse.json({ ok: false, error: `invalid body: ${error}` }, { status: 400 });
    const limitations = body?.limitations;
    const metadata = body?.metadata;
    const result = await recordGateEvent({
      ustn: String(body?.ustn || ""),
      gateLocation: body?.gateLocation ? String(body.gateLocation) : undefined,
      eventType: String(body?.eventType || ""),
      evidenceSource: String(body?.evidenceSource || ""),
      sourceSystem: body?.sourceSystem ? String(body.sourceSystem) : undefined,
      messageRef: body?.messageRef ? String(body.messageRef) : undefined,
      operatorGtid: body?.operatorGtid ? String(body.operatorGtid) : undefined,
      limitations: isStringOrRecord(limitations) ? limitations : undefined,
      equipmentRef: body?.equipmentRef ? String(body.equipmentRef) : undefined,
      driverId: body?.driverId ? String(body.driverId) : undefined,
      vehicleRef: body?.vehicleRef ? String(body.vehicleRef) : undefined,
      appointmentRef: body?.appointmentRef ? String(body.appointmentRef) : undefined,
      eirId: body?.eirId ? String(body.eirId) : undefined,
      custodyTransferId: body?.custodyTransferId ? String(body.custodyTransferId) : undefined,
      eventTime: body?.eventTime ? String(body.eventTime) : undefined,
      idempotencyKey: body?.idempotencyKey ? String(body.idempotencyKey) : undefined,
      metadata: isStringOrRecord(metadata) ? metadata : undefined,
    });
    if (!result.ok) {
      return NextResponse.json({ ok: false, error: result.reason, code: result.code }, { status: 400 });
    }
    // ok:true covers both ACCEPTED and DUPLICATE — §27: dedup is a success path.
    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[api/gate-events/record] POST failed", { error: e?.message });
    return NextResponse.json({ ok: false, error: e?.message || "internal error" }, { status: 500 });
  }
}
