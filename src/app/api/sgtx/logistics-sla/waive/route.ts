// SGTX — §32 Logistics SLA: waive a breached clock (governor-approved exception).
// POST /api/sgtx/logistics-sla/waive  body: { clockId, waivedByGtid, reason }
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { waiveClock } from "@/lib/sgtx/logistics-sla";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { data: body, error } = await safeJsonBody(req);
    if (error) return NextResponse.json({ ok: false, error: `invalid body: ${error}` }, { status: 400 });
    const result = await waiveClock({
      clockId: String(body?.clockId || ""),
      waivedByGtid: String(body?.waivedByGtid || ""),
      reason: String(body?.reason || ""),
    });
    if (!result.ok) {
      return NextResponse.json({ ok: false, error: result.reason }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    logger.error("[api/logistics-sla/waive] POST failed", { error: e?.message });
    return NextResponse.json({ ok: false, error: e?.message || "internal error" }, { status: 500 });
  }
}
