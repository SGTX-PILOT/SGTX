// SGTX — §32 Logistics SLA: get clocks + summary for a USTN.
// GET /api/sgtx/logistics-sla/status?ustn=X&status=BREACHED&clockType=DELIVERY
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { getClocksForUstn, getClockSummary, isValidLogisticsSlaType } from "@/lib/sgtx/logistics-sla";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const ustn = url.searchParams.get("ustn") || "";
    if (!ustn) {
      return NextResponse.json({ ok: false, error: "ustn query param required" }, { status: 400 });
    }
    const statusFilter = url.searchParams.get("status") as "RUNNING" | "STOPPED" | "BREACHED" | "WAIVED" | null;
    const typeFilter = url.searchParams.get("clockType");
    const filter: { status?: "RUNNING" | "STOPPED" | "BREACHED" | "WAIVED"; clockType?: never } = {};
    if (statusFilter && ["RUNNING", "STOPPED", "BREACHED", "WAIVED"].includes(statusFilter)) {
      filter.status = statusFilter;
    }
    if (typeFilter && isValidLogisticsSlaType(typeFilter)) {
      (filter as { clockType?: string }).clockType = typeFilter;
    }
    const [clocksRes, summaryRes] = await Promise.all([
      getClocksForUstn(ustn, filter),
      getClockSummary(ustn),
    ]);
    return NextResponse.json({
      ok: true,
      ustn,
      clocks: clocksRes.clocks ?? [],
      summary: summaryRes.byStatus ?? {},
      byType: summaryRes.byType ?? {},
    });
  } catch (e: any) {
    logger.error("[api/logistics-sla/status] GET failed", { error: e?.message });
    return NextResponse.json({ ok: false, error: e?.message || "internal error" }, { status: 500 });
  }
}
