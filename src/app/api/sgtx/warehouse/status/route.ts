// SGTX — §22 Warehouse: dashboard (receipts + inventory + movements + summary).
// GET /api/sgtx/warehouse/status?warehouseId=X&ustn=Y
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { getWarehouseDashboard } from "@/lib/sgtx/warehouse";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const warehouseId = url.searchParams.get("warehouseId") || "";
    const ustn = url.searchParams.get("ustn") || undefined;
    if (!warehouseId) {
      return NextResponse.json({ ok: false, error: "warehouseId query param required" }, { status: 400 });
    }
    const result = await getWarehouseDashboard(warehouseId, ustn);
    if (!result.ok) return NextResponse.json({ ok: false, error: result.reason }, { status: 400 });
    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[api/warehouse/status] GET failed", { error: e?.message });
    return NextResponse.json({ ok: false, error: e?.message || "internal error" }, { status: 500 });
  }
}
