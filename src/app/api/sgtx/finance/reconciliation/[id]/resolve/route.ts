// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// §9 Reconciliation — resolve discrepancy. Body: { resolvedBy, notes }
// POST /api/sgtx/finance/reconciliation/[id]/resolve
import { NextResponse } from "next/server";
import { resolveDiscrepancy } from "@/lib/sgtx/reconciliation";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    if (!id) {
      return NextResponse.json({ error: "id required" }, { status: 400 });
    }
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.finance.reconciliation.id.resolve", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!body?.resolvedBy) {
      return NextResponse.json(
        { error: "resolvedBy required" },
        { status: 400 },
      );
    }
    if (!body?.notes) {
      return NextResponse.json({ error: "notes required" }, { status: 400 });
    }
    const reconciliation = await resolveDiscrepancy(
      id,
      body.resolvedBy,
      body.notes,
    );
    return NextResponse.json({ reconciliation });
  } catch (err: any) {
    logger.error("[api/finance/reconciliation/[id]/resolve] POST failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
