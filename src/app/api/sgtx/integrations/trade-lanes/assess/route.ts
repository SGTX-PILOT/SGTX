// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// §9 Trade Lane Readiness — POST assess a lane (runs discovery + upserts TradeLaneReadiness)
// POST /api/sgtx/integrations/trade-lanes/assess  body: LaneInput
import { NextResponse } from "next/server";
import { assessTradeLaneReadiness } from "@/lib/sgtx/trade-lane-readiness";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.integrations.trade-lanes.assess", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "invalid body" }, { status: 400 });
    }
    if (!body.originCountry) {
      return NextResponse.json(
        { error: "originCountry required" },
        { status: 400 },
      );
    }
    if (!body.destinationCountry) {
      return NextResponse.json(
        { error: "destinationCountry required" },
        { status: 400 },
      );
    }
    if (!body.mode) {
      return NextResponse.json({ error: "mode required" }, { status: 400 });
    }
    const result = await assessTradeLaneReadiness(body);
    return NextResponse.json({ result });
  } catch (err: any) {
    logger.error("[api/sgtx/integrations/trade-lanes/assess] POST failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
