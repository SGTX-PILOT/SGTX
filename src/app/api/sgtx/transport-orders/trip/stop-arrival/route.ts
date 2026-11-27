// SGTX — §7 TripStop: PENDING → ARRIVED (actualArrival = now; trip →
// IN_PROGRESS). POST /api/sgtx/transport-orders/trip/stop-arrival
// body: { tripId, sequence, evidenceRef? }
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { recordStopArrival } from "@/lib/sgtx/transport-orders";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { data: body, error } = await safeJsonBody(req);
    if (error) return NextResponse.json({ ok: false, error: `invalid body: ${error}` }, { status: 400 });
    const result = await recordStopArrival({
      tripId: String(body?.tripId || ""),
      sequence: Number(body?.sequence),
      evidenceRef: body?.evidenceRef ? String(body.evidenceRef) : undefined,
    });
    if (!result.ok)
      return NextResponse.json(
        { ok: false, error: result.reason, code: result.code },
        { status: result.code === "INVALID_TRANSITION" || result.code === "STOPS_INCOMPLETE" ? 409 : 400 }
      );
    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[api/transport-orders/trip/stop-arrival] POST failed", { error: e?.message });
    return NextResponse.json({ ok: false, error: e?.message || "internal error" }, { status: 500 });
  }
}
