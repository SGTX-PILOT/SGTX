// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// §9 Reconciliation — run reconciliation. Body: RunReconInput
// POST /api/sgtx/finance/reconciliation/run
import { NextResponse } from "next/server";
import { runReconciliation } from "@/lib/sgtx/reconciliation";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.finance.reconciliation.run", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "invalid body" }, { status: 400 });
    }
    if (!body.reconciliationType) {
      return NextResponse.json(
        { error: "reconciliationType required" },
        { status: 400 },
      );
    }
    if (!body.ustn && !body.period) {
      return NextResponse.json(
        { error: "ustn or period required to scope the reconciliation" },
        { status: 400 },
      );
    }
    const result = await runReconciliation(body);
    return NextResponse.json({ result });
  } catch (err: any) {
    logger.error("[api/finance/reconciliation/run] POST failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
