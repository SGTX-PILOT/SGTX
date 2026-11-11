// POST /api/sgtx/payment/deferred/create — body: { ustn, payerGtid, amount, currency?, jurisdictionMaxDays?, autoChargeAuthorised?, tradeId?, shipmentId?, stage?, splits? }
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// Creates a deferred payment (guarantee held) per Part 6.8.1.
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { createDeferredPayment } from "@/lib/sgtx/payment/deferred";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.payment.deferred.create", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const { ustn, payerGtid, amount } = body;
    if (!ustn || !payerGtid || amount === undefined) {
      return NextResponse.json({ error: "ustn, payerGtid, amount required" }, { status: 400 });
    }

    const result = await createDeferredPayment({
      ustn,
      payerGtid,
      amount: Number(amount),
      currency: body.currency,
      jurisdictionMaxDays: body.jurisdictionMaxDays,
      autoChargeAuthorised: body.autoChargeAuthorised,
      tradeId: body.tradeId,
      shipmentId: body.shipmentId,
      stage: body.stage,
      splits: body.splits,
      feeType: body.feeType,
      exceptionAuthority: body.exceptionAuthority,
      exceptionReason: body.exceptionReason,
      exceptionRef: body.exceptionRef,
    });

    // LOG-BASELINE §2: SPOT_PAYMENT_REQUIRED is a policy rejection → 422.
    if (!result.ok) {
      const status = String(result.reason || "").startsWith("SPOT_PAYMENT_REQUIRED") ? 422 : 400;
      return NextResponse.json({ error: result.reason, code: status === 422 ? "SPOT_PAYMENT_REQUIRED" : undefined }, { status });
    }
    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[payment/deferred/create]", e);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
