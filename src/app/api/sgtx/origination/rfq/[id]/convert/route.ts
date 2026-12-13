import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { logger } from "@/lib/sgtx/logger";
import { convertToTradeRequest } from "@/lib/sgtx/origination";

// POST /api/sgtx/origination/rfq/[id]/convert — Convert a RESPONDED RFQ into a
// formal Trade Request (Phase 0 → Phase 1 handoff). Mints a USTN.
// Body: { seller_gtid }  (the chosen seller whose response to convert)
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { data, error } = await safeJsonBody(req);
    if (error) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const b = data as any;
    if (!b?.seller_gtid) {
      return NextResponse.json({ error: "seller_gtid is required (the chosen seller)" }, { status: 400 });
    }
    const { rfq, ustn } = await convertToTradeRequest(id, b.seller_gtid);
    return NextResponse.json({ ok: true, rfq, ustn, message: `RFQ converted to Trade Request ${ustn} — entered Phase 1 negotiation` });
  } catch (e: any) {
    logger.error("[origination/rfq/[id]/convert] error:", e);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
