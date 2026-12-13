// SGTX — §32 Logistics SLA: stop (complete) a clock.
// POST /api/sgtx/logistics-sla/stop  body: { clockId, actorGtid? }
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { stopClock } from "@/lib/sgtx/logistics-sla";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { data: body, error } = await safeJsonBody(req);
    if (error) return NextResponse.json({ ok: false, error: `invalid body: ${error}` }, { status: 400 });
    const result = await stopClock({
      clockId: String(body?.clockId || ""),
      actorGtid: body?.actorGtid ? String(body.actorGtid) : undefined,
    });
    if (!result.ok) {
      return NextResponse.json({ ok: false, error: result.reason }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    logger.error("[api/logistics-sla/stop] POST failed", { error: e?.message });
    return NextResponse.json({ ok: false, error: e?.message || "internal error" }, { status: 500 });
  }
}
