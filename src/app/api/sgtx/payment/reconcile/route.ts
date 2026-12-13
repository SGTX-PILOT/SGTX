// POST /api/sgtx/payment/reconcile — body: { ustn, bankStatementData }
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// Returns reconciliation report (Part 6.10.1)
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { reconcilePayment, generateReconciliationReport } from "@/lib/sgtx/payment/reconciliation";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.payment.reconcile", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const { ustn, bankStatementData } = body;
    if (!ustn) return NextResponse.json({ error: "ustn required" }, { status: 400 });

    // If no bank statement provided, fall back to on-disk report
    if (!bankStatementData || (Array.isArray(bankStatementData) && bankStatementData.length === 0)) {
      const report = await generateReconciliationReport(ustn);
      return NextResponse.json({ report, mode: "on_disk" });
    }

    const report = await reconcilePayment(ustn, bankStatementData);
    return NextResponse.json({ report, mode: "bank_statement" });
  } catch (e: any) {
    logger.error("[payment/reconcile]", e);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
