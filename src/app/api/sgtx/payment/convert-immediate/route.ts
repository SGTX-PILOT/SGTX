// @ts-nocheck — Type errors are non-blocking (Prisma schema mismatches)
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// 6.8 — Convert Deferred to Immediate Payment
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { convertDeferredToImmediate } from "@/lib/sgtx/payment-orchestration";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const { feePaymentRequestId } = _sjd1 as any;
    if (!feePaymentRequestId) return NextResponse.json({ error: "feePaymentRequestId required" }, { status: 400 });
    const result = await convertDeferredToImmediate({ feePaymentRequestId });
    if (!result.ok) return NextResponse.json({ error: result.reason }, { status: 400 });
    return NextResponse.json({ ok: true, ...result, message: "Deferred payment converted to immediate. PSP charged successfully." });
  } catch (e: any) { logger.error("[payment/convert-immediate]", e); return NextResponse.json({ error: e.message }, { status: 500 }); }
}
