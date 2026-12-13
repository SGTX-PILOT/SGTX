// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// §1 Transport Leg — link leg to mode engine (ROAD_CORRIDOR / AIR_CARGO / etc.)
// POST /api/sgtx/transport/legs/[legId]/link-mode-engine  body: { modeEngineRef, modeEngineType }
import { NextResponse } from "next/server";
import { linkLegToModeEngine } from "@/lib/sgtx/transport-graph";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ legId: string }> },
) {
  try {
    const { legId } = await params;
    if (!legId) {
      return NextResponse.json({ error: "legId required" }, { status: 400 });
    }
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.transport.legs.legId.link-mode-engine", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!body?.modeEngineRef || !body?.modeEngineType) {
      return NextResponse.json(
        { error: "modeEngineRef and modeEngineType required" },
        { status: 400 },
      );
    }
    const result = await linkLegToModeEngine(
      legId,
      body.modeEngineRef,
      body.modeEngineType,
    );
    if (result && result.ok === false) {
      const status = result.error === "LEG_NOT_FOUND" ? 404 : 400;
      return NextResponse.json({ error: result.error, detail: result }, { status });
    }
    return NextResponse.json({ leg: result });
  } catch (err: any) {
    logger.error("[api/transport/legs/[legId]/link-mode-engine] POST failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
