// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// §1 E2E Trade Graph Validation — run the 23-step lifecycle validator.
// POST /api/sgtx/readiness/e2e/validate   body: { ustn }
//      → validateE2ETradeGraph(ustn) → persists + returns the E2ETradeGraphValidation row.
import { NextResponse } from "next/server";
import { validateE2ETradeGraph } from "@/lib/sgtx/production-readiness";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.readiness.e2e.validate", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "invalid body" }, { status: 400 });
    }
    const { ustn } = body;
    if (!ustn || typeof ustn !== "string") {
      return NextResponse.json(
        { error: "ustn required" },
        { status: 400 },
      );
    }
    const validation = await validateE2ETradeGraph(ustn);
    if (!validation) {
      return NextResponse.json(
        { error: "validation failed — trade not found or unable to compute" },
        { status: 404 },
      );
    }
    return NextResponse.json({ validation });
  } catch (err: any) {
    logger.error("[api/sgtx/readiness/e2e/validate] POST failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
