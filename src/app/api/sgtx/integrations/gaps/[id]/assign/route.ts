// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// §4 Gap Analysis — POST assign owner + next action + due date
// POST /api/sgtx/integrations/gaps/[id]/assign  body: { owner, nextAction, dueDate? }
import { NextResponse } from "next/server";
import { assignGapOwner } from "@/lib/sgtx/gap-analysis";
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
    const govResult = await requireGovernor(req, { action: "sgtx.integrations.gaps.id.assign", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "invalid body" }, { status: 400 });
    }
    if (!body.owner) {
      return NextResponse.json({ error: "owner required" }, { status: 400 });
    }
    if (!body.nextAction) {
      return NextResponse.json(
        { error: "nextAction required" },
        { status: 400 },
      );
    }
    const dueDate = body.dueDate ? new Date(body.dueDate) : undefined;
    const gap = await assignGapOwner(id, body.owner, body.nextAction, dueDate);
    return NextResponse.json({ gap });
  } catch (err: any) {
    logger.error("[api/sgtx/integrations/gaps/[id]/assign] POST failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
