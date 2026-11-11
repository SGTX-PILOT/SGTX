// 3B.8.10 — Microcontract: accept offer + create + lock
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { acceptOfferAndCreateMicrocontract, lockMicrocontract } from "@/lib/sgtx/distressed";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "distressed.microcontract", actorGtid: body.actorGtid || body.declaredByGtid || body.acceptedByGtid || body.assessedByGtid, resourceUstn: body.ustn, payload: body }); if (govResult) return govResult;
    const { action, listingId, offerId, sellerGtid, microContractId } = body;
    if (action === "accept") {
      if (!listingId || !offerId || !sellerGtid) return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
      const result = await acceptOfferAndCreateMicrocontract({ listingId, offerId, sellerGtid });
      if (!result.ok) return NextResponse.json({ error: result.reason, code: result.code }, { status: 400 });
      return NextResponse.json(result);
    } else if (action === "lock") {
      if (!microContractId || !sellerGtid) return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
      const result = await lockMicrocontract({ microContractId, sellerGtid });
      if (!result.ok) return NextResponse.json({ error: result.reason, code: result.code }, { status: 400 });
      return NextResponse.json(result);
    }
    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (e: any) { logger.error("[distressed/microcontract]", e); return NextResponse.json({ error: e.message }, { status: 500 }); }
}
