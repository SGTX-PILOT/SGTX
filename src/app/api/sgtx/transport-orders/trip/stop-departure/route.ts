// SGTX — §7 TripStop: ARRIVED → DEPARTED (actualDeparture = now).
// POST /api/sgtx/transport-orders/trip/stop-departure
// body: { tripId, sequence }
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { recordStopDeparture } from "@/lib/sgtx/transport-orders";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { data: body, error } = await safeJsonBody(req);
    if (error) return NextResponse.json({ ok: false, error: `invalid body: ${error}` }, { status: 400 });
    const result = await recordStopDeparture({
      tripId: String(body?.tripId || ""),
      sequence: Number(body?.sequence),
    });
    if (!result.ok)
      return NextResponse.json(
        { ok: false, error: result.reason, code: result.code },
        { status: result.code === "INVALID_TRANSITION" || result.code === "STOPS_INCOMPLETE" ? 409 : 400 }
      );
    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[api/transport-orders/trip/stop-departure] POST failed", { error: e?.message });
    return NextResponse.json({ ok: false, error: e?.message || "internal error" }, { status: 500 });
  }
}
