// 9.6 — Accept Quote
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { acceptQuote } from "@/lib/sgtx/providers";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const { quoteId, acceptedByGtid, notes } = _sjd1 as any;
    if (!quoteId || !acceptedByGtid) return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    const result = await acceptQuote({ quoteId, acceptedByGtid, notes });
    if (!result.ok) return NextResponse.json({ error: result.reason }, { status: 400 });
    return NextResponse.json({ ...result, message: `Quote accepted. Invoice will be generated and added to ${result.paymentStage} payment plan.` });
  } catch (e: any) { logger.error("[providers/accept]", e); return NextResponse.json({ error: e.message }, { status: 500 }); }
}
