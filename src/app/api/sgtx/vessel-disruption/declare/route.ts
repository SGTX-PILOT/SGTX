// SGTX — §17.2 Vessel Disruption: declare a vessel schedule disruption.
// POST /api/sgtx/vessel-disruption/declare  body: {
//   disruptionType, vesselImo?, vesselName?, voyage?, scheduleId?, portCode?,
//   affectedUstns? (array), affectedBookingCount?,
//   newVesselImo?, newVesselName?, newVoyage?, newDepartureAt? (ISO),
//   bookingCutoffAt?, siCutoffAt?, vgmCutoffAt?, cyCutoffAt? (ISO),
//   declaredByGtid, metadata?
// }
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { declareDisruption } from "@/lib/sgtx/vessel-disruption";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { data: body, error } = await safeJsonBody(req);
    if (error)
      return NextResponse.json({ ok: false, error: `invalid body: ${error}` }, { status: 400 });
    const result = await declareDisruption({
      disruptionType: String(body?.disruptionType || ""),
      vesselImo: body?.vesselImo ? String(body.vesselImo) : undefined,
      vesselName: body?.vesselName ? String(body.vesselName) : undefined,
      voyage: body?.voyage ? String(body.voyage) : undefined,
      scheduleId: body?.scheduleId ? String(body.scheduleId) : undefined,
      portCode: body?.portCode ? String(body.portCode) : undefined,
      affectedUstns: Array.isArray(body?.affectedUstns)
        ? body.affectedUstns.map((u: unknown) => String(u))
        : undefined,
      affectedBookingCount:
        body?.affectedBookingCount != null ? Number(body.affectedBookingCount) : undefined,
      newVesselImo: body?.newVesselImo ? String(body.newVesselImo) : undefined,
      newVesselName: body?.newVesselName ? String(body.newVesselName) : undefined,
      newVoyage: body?.newVoyage ? String(body.newVoyage) : undefined,
      newDepartureAt: body?.newDepartureAt ? String(body.newDepartureAt) : undefined,
      bookingCutoffAt: body?.bookingCutoffAt ? String(body.bookingCutoffAt) : undefined,
      siCutoffAt: body?.siCutoffAt ? String(body.siCutoffAt) : undefined,
      vgmCutoffAt: body?.vgmCutoffAt ? String(body.vgmCutoffAt) : undefined,
      cyCutoffAt: body?.cyCutoffAt ? String(body.cyCutoffAt) : undefined,
      declaredByGtid: String(body?.declaredByGtid || ""),
      metadata:
        body?.metadata && typeof body.metadata === "object"
          ? (body.metadata as Record<string, unknown>)
          : undefined,
    });
    if (!result.ok)
      return NextResponse.json(
        { ok: false, error: result.reason, code: result.code },
        { status: result.code === "INVALID_TRANSITION" ? 409 : 400 }
      );
    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[api/vessel-disruption/declare] POST failed", { error: e?.message });
    return NextResponse.json({ ok: false, error: e?.message || "internal error" }, { status: 500 });
  }
}
