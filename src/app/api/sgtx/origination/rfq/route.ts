import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { logger } from "@/lib/sgtx/logger";
import { createRfq, listRfqs, type RfqStatus } from "@/lib/sgtx/origination";

// POST /api/sgtx/origination/rfq — Create a new CommercialRFQ (Phase 0 LOI/RFQ).
// Body: { buyer_gtid, commodity, commodity_hs?, quantity_min, quantity_max,
//         quantity_unit?, origin_hint?, destination_hint?, incoterm_hint?,
//         transport_mode_hint?, delivery_window_start?, delivery_window_end?,
//         valid_until?, notes? }
// Returns the created RFQ record (status=DRAFT).
export async function POST(req: NextRequest) {
  try {
    const { data, error } = await safeJsonBody(req);
    if (error) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const b = data as any;
    if (!b?.buyer_gtid || !b?.commodity || b?.quantity_min == null) {
      return NextResponse.json(
        { error: "buyer_gtid, commodity, and quantity_min are required" },
        { status: 400 },
      );
    }
    const rfq = await createRfq({
      buyerGtid: b.buyer_gtid,
      commodity: b.commodity,
      commodityHs: b.commodity_hs,
      quantityMin: Number(b.quantity_min),
      quantityMax: Number(b.quantity_max ?? b.quantity_min),
      quantityUnit: b.quantity_unit,
      originHint: b.origin_hint,
      destinationHint: b.destination_hint,
      incotermHint: b.incoterm_hint,
      transportModeHint: b.transport_mode_hint,
      deliveryWindowStart: b.delivery_window_start,
      deliveryWindowEnd: b.delivery_window_end,
      validUntil: b.valid_until,
      notes: b.notes,
    });
    return NextResponse.json({ ok: true, rfq }, { status: 201 });
  } catch (e: any) {
    logger.error("[origination/rfq] create error:", e);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

// GET /api/sgtx/origination/rfq?buyer=<gtid>&status=<status>&limit=20
// Lists CommercialRFQs filtered by buyer and/or status.
export async function GET(req: NextRequest) {
  try {
    const buyerGtid = req.nextUrl.searchParams.get("buyer") || undefined;
    const status = (req.nextUrl.searchParams.get("status") as RfqStatus) || undefined;
    const limitRaw = req.nextUrl.searchParams.get("limit");
    const limit = Math.min(Math.max(parseInt(limitRaw || "20", 10) || 20, 1), 100);
    const rfqs = await listRfqs({ buyerGtid, status, limit });
    return NextResponse.json({ rfqs, count: rfqs.length });
  } catch (e: any) {
    logger.error("[origination/rfq] list error:", e);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
