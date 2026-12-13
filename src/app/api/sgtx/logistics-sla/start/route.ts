// SGTX — §32 Logistics SLA: start a clock.
// POST /api/sgtx/logistics-sla/start  body: {
//   ustn, legId?, clockType, responsiblePartyGtid?, timezone?,
//   targetMsOverride?, escalationThresholdMins?, metadata?
// }
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { startClock, isValidLogisticsSlaType } from "@/lib/sgtx/logistics-sla";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { data: body, error } = await safeJsonBody(req);
    if (error) return NextResponse.json({ ok: false, error: `invalid body: ${error}` }, { status: 400 });
    const clockType = String(body?.clockType || "");
    if (!isValidLogisticsSlaType(clockType)) {
      return NextResponse.json(
        { ok: false, error: `unknown clockType: ${clockType}. Valid types: QUOTE_RESPONSE, BOOKING, EMPTY_PICKUP, LOADING, GATE_IN, DEPARTURE, BORDER, HANDOVER, ARRIVAL, CUSTOMS, DELIVERY, EMPTY_RETURN, PAYMENT` },
        { status: 400 },
      );
    }
    const result = await startClock({
      ustn: String(body?.ustn || ""),
      legId: body?.legId ? String(body.legId) : undefined,
      clockType,
      responsiblePartyGtid: body?.responsiblePartyGtid ? String(body.responsiblePartyGtid) : undefined,
      timezone: body?.timezone ? String(body.timezone) : undefined,
      targetMsOverride: body?.targetMsOverride ? Number(body.targetMsOverride) : undefined,
      escalationThresholdMins: body?.escalationThresholdMins ? Number(body.escalationThresholdMins) : undefined,
      metadata: body?.metadata && typeof body.metadata === "object" ? body.metadata as Record<string, unknown> : undefined,
    });
    if (!result.ok) {
      const status = result.code === "INVALID" ? 400 : 500;
      return NextResponse.json({ ok: false, error: result.reason, code: result.code }, { status });
    }
    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[api/logistics-sla/start] POST failed", { error: e?.message });
    return NextResponse.json({ ok: false, error: e?.message || "internal error" }, { status: 500 });
  }
}
