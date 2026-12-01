import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { logger } from "@/lib/sgtx/logger";
import { getRfq, broadcastRfq, withdrawRfq } from "@/lib/sgtx/origination";

// GET /api/sgtx/origination/rfq/[id] — Get a single CommercialRFQ by rfqId or pk.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const rfq = await getRfq(id);
    if (!rfq) return NextResponse.json({ error: "RFQ not found" }, { status: 404 });
    return NextResponse.json({ rfq });
  } catch (e: any) {
    logger.error("[origination/rfq/[id]] get error:", e);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

// PATCH /api/sgtx/origination/rfq/[id] — Transition RFQ status.
// Body: { action: "broadcast" | "withdraw" }
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { data, error } = await safeJsonBody(req);
    if (error) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const action = (data as any)?.action;
    if (action !== "broadcast" && action !== "withdraw") {
      return NextResponse.json({ error: "action must be 'broadcast' or 'withdraw'" }, { status: 400 });
    }
    const rfq = action === "broadcast" ? await broadcastRfq(id) : await withdrawRfq(id);
    return NextResponse.json({ ok: true, rfq });
  } catch (e: any) {
    logger.error("[origination/rfq/[id]] patch error:", e);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
