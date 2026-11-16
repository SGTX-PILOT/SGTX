// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// §4 Change Approval Pipeline — POST reject (off-ramp to REJECTED)
// POST /api/sgtx/regulatory/pipeline/[changeId]/reject  body: { actor, reason }
import { NextResponse } from "next/server";
import { rejectChange } from "@/lib/sgtx/change-approval";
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
    const govResult = await requireGovernor(req, { action: "sgtx.regulatory.pipeline.changeId.reject", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "invalid body" }, { status: 400 });
    }
    if (!body.actor || typeof body.actor !== "string") {
      return NextResponse.json({ error: "actor required" }, { status: 400 });
    }
    if (!body.reason || typeof body.reason !== "string") {
      return NextResponse.json({ error: "reason required" }, { status: 400 });
    }
    const result = await rejectChange(changeId, body.actor, body.reason);
    return NextResponse.json({ result });
  } catch (err: any) {
    logger.error(
      "[api/sgtx/regulatory/pipeline/[changeId]/reject] POST failed",
      { error: err?.message },
    );
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
