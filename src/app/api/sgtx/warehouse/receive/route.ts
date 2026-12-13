// SGTX — §22 Warehouse: record arrival + receiving (gate-in, ASN match).
// POST /api/sgtx/warehouse/receive  body: {
//   receiptId, asnRef?, actorGtid, condition?, sku?, lotBatch?, quantity?, uom?
// }
// Transitions SCHEDULED → ARRIVED → RECEIVED. Flags ASN mismatch in metadata.
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { recordArrivalAndReceiving } from "@/lib/sgtx/warehouse";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { data: body, error } = await safeJsonBody(req);
    if (error) return NextResponse.json({ ok: false, error: `invalid body: ${error}` }, { status: 400 });
    const result = await recordArrivalAndReceiving({
      receiptId: String(body?.receiptId || ""),
      asnRef: body?.asnRef ? String(body.asnRef) : undefined,
      actorGtid: String(body?.actorGtid || ""),
      condition: body?.condition ? String(body.condition) : undefined,
      sku: body?.sku ? String(body.sku) : undefined,
      lotBatch: body?.lotBatch ? String(body.lotBatch) : undefined,
      quantity: body?.quantity != null ? Number(body.quantity) : undefined,
      uom: body?.uom ? String(body.uom) : undefined,
    });
    if (!result.ok) {
      const status = result.code === "NOT_FOUND" ? 404 : result.code === "INVALID_STATE" ? 409 : 400;
      return NextResponse.json({ ok: false, error: result.reason, code: result.code }, { status });
    }
    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[api/warehouse/receive] POST failed", { error: e?.message });
    return NextResponse.json({ ok: false, error: e?.message || "internal error" }, { status: 500 });
  }
}
