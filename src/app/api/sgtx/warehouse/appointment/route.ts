// SGTX — §22 Warehouse: schedule a dock appointment (dock scheduling + ASN).
// POST /api/sgtx/warehouse/appointment  body: {
//   warehouseId, ustn, asnRef?, appointmentWindowStart, appointmentWindowEnd,
//   dockDoor?, carrierGtid?, driverId?, sku?, lotBatch?, quantity?, uom?
// }
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { scheduleAppointment } from "@/lib/sgtx/warehouse";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { data: body, error } = await safeJsonBody(req);
    if (error) return NextResponse.json({ ok: false, error: `invalid body: ${error}` }, { status: 400 });
    const result = await scheduleAppointment({
      warehouseId: String(body?.warehouseId || ""),
      ustn: String(body?.ustn || ""),
      asnRef: body?.asnRef ? String(body.asnRef) : undefined,
      appointmentWindowStart: String(body?.appointmentWindowStart || ""),
      appointmentWindowEnd: String(body?.appointmentWindowEnd || ""),
      dockDoor: body?.dockDoor ? String(body.dockDoor) : undefined,
      carrierGtid: body?.carrierGtid ? String(body.carrierGtid) : undefined,
      driverId: body?.driverId ? String(body.driverId) : undefined,
      sku: body?.sku ? String(body.sku) : undefined,
      lotBatch: body?.lotBatch ? String(body.lotBatch) : undefined,
      quantity: body?.quantity ? Number(body.quantity) : undefined,
      uom: body?.uom ? String(body.uom) : undefined,
    });
    if (!result.ok) {
      const status = result.code === "DOCK_CONFLICT" ? 409 : result.code === "NOT_FOUND" ? 404 : 400;
      return NextResponse.json({ ok: false, error: result.reason, code: result.code }, { status });
    }
    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[api/warehouse/appointment] POST failed", { error: e?.message });
    return NextResponse.json({ ok: false, error: e?.message || "internal error" }, { status: 500 });
  }
}
