// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// §4 Change Approval Pipeline — POST rollback (DEPLOYED → ROLLED_BACK, reactivates previous snapshot)
// POST /api/sgtx/regulatory/pipeline/[changeId]/rollback  body: { actor, reason }
import { NextResponse } from "next/server";
import { rollbackChange } from "@/lib/sgtx/change-approval";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ changeId: string }> },
) {
  try {
    const { changeId } = await params;
    if (!changeId) {
      return NextResponse.json(
        { error: "changeId required" },
        { status: 400 },
      );
    }
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.regulatory.pipeline.changeId.rollback", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "invalid body" }, { status: 400 });
    }
    if (!body.actor || typeof body.actor !== "string") {
      return NextResponse.json({ error: "actor required" }, { status: 400 });
    }
    if (!body.reason || typeof body.reason !== "string") {
      return NextResponse.json({ error: "reason required" }, { status: 400 });
    }
    const result = await rollbackChange(changeId, body.actor, body.reason);
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error || "cannot rollback", result },
        { status: 400 },
      );
    }
    return NextResponse.json({ result });
  } catch (err: any) {
    logger.error(
      "[api/sgtx/regulatory/pipeline/[changeId]/rollback] POST failed",
      { error: err?.message },
    );
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
