// SGTX — §14 EIR: issue an Equipment Interchange Receipt at one of the four
// custody handover points.
// POST /api/sgtx/eir/issue  body: {
//   handoverPoint, ustn, equipmentRef?, equipmentType?,
//   issuingPartyGtid, receivingPartyGtid, issuingRole?, receivingRole?,
//   condition?, damageNotes?, cleaningRequired?, photos?[], inspectorName?,
//   driverId?, vehicleRef?, sealNumber?, sealCondition?, gateEventId?,
//   transportOrderId?, custodyTransferId?, repairCostUsd?, cleaningCostUsd?, metadata?
// }
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { issueEir } from "@/lib/sgtx/eir";

export const dynamic = "force-dynamic";

// metadata is a free-form string | string-keyed object at the type boundary.
const isEirMetadata = (v: unknown): v is string | Record<string, unknown> =>
  typeof v === "string" || (typeof v === "object" && v !== null && !Array.isArray(v));

export async function POST(req: NextRequest) {
  try {
    const { data: body, error } = await safeJsonBody(req);
    if (error) return NextResponse.json({ ok: false, error: `invalid body: ${error}` }, { status: 400 });
    const metadata = body?.metadata;
    const result = await issueEir({
      handoverPoint: String(body?.handoverPoint || ""),
      ustn: String(body?.ustn || ""),
      equipmentRef: body?.equipmentRef ? String(body.equipmentRef) : undefined,
      equipmentType: body?.equipmentType ? String(body.equipmentType) : undefined,
      issuingPartyGtid: String(body?.issuingPartyGtid || ""),
      receivingPartyGtid: String(body?.receivingPartyGtid || ""),
      issuingRole: body?.issuingRole ? String(body.issuingRole) : undefined,
      receivingRole: body?.receivingRole ? String(body.receivingRole) : undefined,
      condition: body?.condition ? String(body.condition) : undefined,
      damageNotes: body?.damageNotes ? String(body.damageNotes) : undefined,
      cleaningRequired: body?.cleaningRequired != null ? Boolean(body.cleaningRequired) : undefined,
      photos: Array.isArray(body?.photos) ? body.photos : undefined,
      inspectorName: body?.inspectorName ? String(body.inspectorName) : undefined,
      driverId: body?.driverId ? String(body.driverId) : undefined,
      vehicleRef: body?.vehicleRef ? String(body.vehicleRef) : undefined,
      sealNumber: body?.sealNumber ? String(body.sealNumber) : undefined,
      sealCondition: body?.sealCondition ? String(body.sealCondition) : undefined,
      gateEventId: body?.gateEventId ? String(body.gateEventId) : undefined,
      transportOrderId: body?.transportOrderId ? String(body.transportOrderId) : undefined,
      custodyTransferId: body?.custodyTransferId ? String(body.custodyTransferId) : undefined,
      repairCostUsd: body?.repairCostUsd != null ? Number(body.repairCostUsd) : undefined,
      cleaningCostUsd: body?.cleaningCostUsd != null ? Number(body.cleaningCostUsd) : undefined,
      metadata: isEirMetadata(metadata) ? metadata : undefined,
    });
    if (!result.ok) return NextResponse.json({ ok: false, error: result.reason, code: result.code }, { status: 400 });
    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[api/eir/issue] POST failed", { error: e?.message });
    return NextResponse.json({ ok: false, error: e?.message || "internal error" }, { status: 500 });
  }
}
