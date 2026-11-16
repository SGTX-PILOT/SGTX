// @ts-nocheck
// §2 Regulatory Changes — POST assign Governor decision (constitutional gate)
// POST /api/sgtx/regulatory/changes/[id]/assign-governor  body: { governorDecisionId }
import { NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import {
  assignGovernorDecision,
  getRegulatoryChange,
  getChangeByChangeId,
} from "@/lib/sgtx/regulatory-change";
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
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "invalid body" }, { status: 400 });
    }
    if (!body.governorDecisionId || typeof body.governorDecisionId !== "string") {
      return NextResponse.json(
        { error: "governorDecisionId required" },
        { status: 400 },
      );
    }
    let changeId = id;
    const byCuid = await getRegulatoryChange(id);
    if (byCuid?.changeId) {
      changeId = byCuid.changeId;
    } else {
      const byBusinessId = await getChangeByChangeId(id);
      if (byBusinessId?.changeId) changeId = byBusinessId.changeId;
    }
    const change = await assignGovernorDecision(changeId, body.governorDecisionId);
    return NextResponse.json({ change });
  } catch (err: any) {
    logger.error(
      "[api/sgtx/regulatory/changes/[id]/assign-governor] POST failed",
      { error: err?.message },
    );
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
