import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { optOutAnonymousRfq } from "@/lib/sgtx/logistics-rfq";

// POST /api/sgtx/logistics/rfq/opt-out — the unsubscribe link on every
// anonymous RFQ email. Sets anonymous_rfq_opt_out; DIRECTED requests to the
// same provider still arrive (anonymous-only gate per the E2E Workflow).
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const { providerGtid } = _sjd1 as any;
    if (!providerGtid) {
      return NextResponse.json({ ok: false, error: "PROVIDER_GTID_REQUIRED" }, { status: 400 });
    }
    const result = await optOutAnonymousRfq(providerGtid);
    if (result && result.ok === false) {
      return NextResponse.json(result, { status: 422 });
    }
    return NextResponse.json(result);
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e.message }, { status: 500 });
  }
}
