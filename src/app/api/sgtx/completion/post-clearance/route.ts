// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// §4 Post-Clearance Actions — list (GET) + create (POST)
// GET  /api/sgtx/completion/post-clearance?ustn=X&actionType=Y&status=Z
// POST /api/sgtx/completion/post-clearance  body: CreateActionInput
import { NextResponse } from "next/server";
import {
  listActions,
  createPostClearanceAction,
} from "@/lib/sgtx/post-clearance";
import { logger } from "@/lib/sgtx/logger";
import { mapDomainError } from "@/lib/sgtx/http-error-map";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const filters: any = {};
    const ustn = url.searchParams.get("ustn") || undefined;
    const actionType = url.searchParams.get("actionType") || undefined;
    const status = url.searchParams.get("status") || undefined;
    if (ustn) filters.ustn = ustn;
    if (actionType) filters.actionType = actionType;
    if (status) filters.status = status;
    const actions = await listActions(filters);
    return NextResponse.json({ actions });
  } catch (err: any) {
    logger.error("[api/completion/post-clearance] GET failed", {
      error: err?.message,
    });
    return NextResponse.json(
      { error: err?.message || "internal error" },
      { status: 500 },
    );
  }
}

export async function POST(req: Request) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.completion.post-clearance", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "invalid body" }, { status: 400 });
    }
    if (!body.actionType) {
      return NextResponse.json(
        { error: "actionType required" },
        { status: 400 },
      );
    }
    if (!body.ustn && !body.tradeId) {
      return NextResponse.json(
        { error: "ustn or tradeId required" },
        { status: 400 },
      );
    }
    const action = await createPostClearanceAction(body);
    return NextResponse.json({ action });
  } catch (err: any) {
    logger.error("[api/completion/post-clearance] POST failed", {
      error: err?.message,
    });
    const { status, message } = mapDomainError(err);
    return NextResponse.json({ error: message }, { status });
  }
}
