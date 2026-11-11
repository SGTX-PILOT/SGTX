// 6.8 — Deferred Payment Guarantee Expiry Check + Convert to Immediate
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { checkDeferredGuaranteeExpiry, convertDeferredToImmediate } from "@/lib/sgtx/payment-orchestration";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.payment.deferred-expiry-check", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (body.action === "convert") {
      const result = await convertDeferredToImmediate({ feePaymentRequestId: body.feePaymentRequestId });
      if (!result.ok) return NextResponse.json({ error: result.reason }, { status: 400 });
      return NextResponse.json(result);
    }
    // Default: run expiry check
    const result = await checkDeferredGuaranteeExpiry();
    return NextResponse.json(result);
  } catch (e: any) { logger.error("[payment/deferred-expiry-check]", e); return NextResponse.json({ error: e.message }, { status: 500 }); }
}
