// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// §1 Payments — split payment (one logical payment → N parts)
// POST /api/sgtx/finance/payments/split  body: SplitPaymentInput
import { NextResponse } from "next/server";
import { splitPayment } from "@/lib/sgtx/payment-engine";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.finance.payments.split", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "invalid body" }, { status: 400 });
    }
    if (!body.payerGtid) {
      return NextResponse.json(
        { error: "payerGtid required" },
        { status: 400 },
      );
    }
    if (!Array.isArray(body.parts) || body.parts.length === 0) {
      return NextResponse.json(
        { error: "parts must be a non-empty array" },
        { status: 400 },
      );
    }
    const results = await splitPayment(body);
    return NextResponse.json({ results });
  } catch (err: any) {
    logger.error("[api/finance/payments/split] POST failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
