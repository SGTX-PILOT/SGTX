import { NextRequest, NextResponse } from "next/server";
import { revealSellerIdentity } from "@/lib/sgtx/logistics-rfq";

// POST /api/sgtx/logistics/rfq/reveal-seller — anonymous-broadcast privacy
// rule: the seller's identity is revealed to a provider ONLY when its quote
// is accepted (SELECTED). Earlier reveals are impossible by construction.
export async function POST(req: NextRequest) {
  try {
    const { rfqId, providerGtid, acceptedQuoteId } = await req.json();
    if (!rfqId || !providerGtid || !acceptedQuoteId) {
      return NextResponse.json(
        { ok: false, error: "rfqId, providerGtid and acceptedQuoteId are required" },
        { status: 400 },
      );
    }
    const result = await revealSellerIdentity(rfqId, providerGtid, acceptedQuoteId);
    if (result && result.ok === false) {
      return NextResponse.json(result, { status: 422 });
    }
    return NextResponse.json(result);
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e.message }, { status: 500 });
  }
}
