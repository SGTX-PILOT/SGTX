import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { logger } from "@/lib/sgtx/logger";
import { respondToRfq } from "@/lib/sgtx/origination";

// POST /api/sgtx/origination/rfq/[id]/respond — Seller submits an indicative
// response to a BROADCAST RFQ.
// Body: { seller_gtid, indicative_price_usd?, indicative_lead_time_days?, notes? }
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { data, error } = await safeJsonBody(req);
    if (error) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const b = data as any;
    if (!b?.seller_gtid) {
      return NextResponse.json({ error: "seller_gtid is required" }, { status: 400 });
    }
    const rfq = await respondToRfq({
      rfqId: id,
      sellerGtid: b.seller_gtid,
      indicativePriceUsd: b.indicative_price_usd != null ? Number(b.indicative_price_usd) : undefined,
      indicativeLeadTimeDays: b.indicative_lead_time_days != null ? Number(b.indicative_lead_time_days) : undefined,
      notes: b.notes,
    });
    return NextResponse.json({ ok: true, rfq });
  } catch (e: any) {
    logger.error("[origination/rfq/[id]/respond] error:", e);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
