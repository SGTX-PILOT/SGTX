// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// §4 Landed Cost — compute landed cost from all available sources.
// POST /api/sgtx/transport/landed-cost/compute  body: LandedCostInput
import { NextResponse } from "next/server";
import { computeLandedCost } from "@/lib/sgtx/landed-cost";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.transport.landed-cost.compute", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "invalid body" }, { status: 400 });
    }
    // At least one source identifier should be provided.
    if (
      !body.ustn &&
      !body.tradeId &&
      !body.graphId &&
      !body.legId &&
      !body.quoteId
    ) {
      return NextResponse.json(
        {
          error:
            "at least one of ustn, tradeId, graphId, legId, or quoteId is required",
        },
        { status: 400 },
      );
    }
    const result = await computeLandedCost(body);
    if (!result || !result.breakdown) {
      return NextResponse.json(
        { error: "computeLandedCost returned no breakdown", result },
        { status: 500 },
      );
    }
    return NextResponse.json({ result });
  } catch (err: any) {
    logger.error("[api/transport/landed-cost/compute] POST failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
