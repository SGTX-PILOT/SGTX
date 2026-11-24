// SGTX — §7 Trip: create a Trip (PLANNED) + ordered TripStops in one
// transaction. Requires the order to be ACCEPTED or IN_PROGRESS.
// POST /api/sgtx/transport-orders/trip/create  body: {
//   transportOrderId, vehicleRef?, driverGtid?, driverId?, carrierGtid?,
//   plannedStart?, plannedEnd?,
//   stops: [{ sequence, stopType, locationCode, locationName?,
//             plannedArrival?, plannedDeparture? }]
// }
import { NextRequest, NextResponse } from "next/server";
import { requireSameTenant } from "@/lib/sgtx/governor/assert-tenant-access";
import { logger } from "@/lib/sgtx/logger";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { createTrip } from "@/lib/sgtx/transport-orders";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { data: body, error } = await safeJsonBody(req);
    if (error) return NextResponse.json({ ok: false, error: `invalid body: ${error}` }, { status: 400 });
    const idor = requireSameTenant(req, body?.carrierGtid); if (idor) return idor;
    const rawStops = Array.isArray(body?.stops) ? body.stops : [];
    const stops = rawStops
      .filter((s: any) => s && typeof s === "object")
      .map((s: any) => ({
        sequence: Number(s.sequence),
        stopType: String(s.stopType || ""),
        locationCode: String(s.locationCode || ""),
        locationName: s.locationName ? String(s.locationName) : undefined,
        plannedArrival: s.plannedArrival ? String(s.plannedArrival) : undefined,
        plannedDeparture: s.plannedDeparture ? String(s.plannedDeparture) : undefined,
      }));
    const result = await createTrip({
      transportOrderId: String(body?.transportOrderId || ""),
      vehicleRef: body?.vehicleRef ? String(body.vehicleRef) : undefined,
      driverGtid: body?.driverGtid ? String(body.driverGtid) : undefined,
      driverId: body?.driverId ? String(body.driverId) : undefined,
      carrierGtid: body?.carrierGtid ? String(body.carrierGtid) : undefined,
      plannedStart: body?.plannedStart ? String(body.plannedStart) : undefined,
      plannedEnd: body?.plannedEnd ? String(body.plannedEnd) : undefined,
      stops,
    });
    if (!result.ok)
      return NextResponse.json(
        { ok: false, error: result.reason, code: result.code },
        { status: result.code === "INVALID_TRANSITION" || result.code === "STOPS_INCOMPLETE" ? 409 : 400 }
      );
    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[api/transport-orders/trip/create] POST failed", { error: e?.message });
    return NextResponse.json({ ok: false, error: e?.message || "internal error" }, { status: 500 });
  }
}
