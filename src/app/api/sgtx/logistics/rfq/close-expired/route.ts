import { NextRequest, NextResponse } from "next/server";
import { closeExpiredRfqs } from "@/lib/sgtx/logistics-rfq";

// POST /api/sgtx/logistics/rfq/close-expired — v6.3 auto-close: "the RFQ
// closes by itself." Idempotent; safe for scheduler or manual trigger.
export async function POST() {
  try {
    const result = await closeExpiredRfqs();
    return NextResponse.json(result);
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e.message }, { status: 500 });
  }
}
