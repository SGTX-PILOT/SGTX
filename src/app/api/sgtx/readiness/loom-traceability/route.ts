// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// §10 Loom Traceability — verify the 9-step traceability chain (Trade → USTN_CLOSED).
// POST /api/sgtx/readiness/loom-traceability   body: { ustn? }
//      → verifyLoomTraceability(ustn) → returns LoomVerificationResult.
import { NextResponse } from "next/server";
import { verifyLoomTraceability } from "@/lib/sgtx/production-readiness";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    let ustn: string | undefined;
    try {
      const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.readiness.loom-traceability", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
      if (body && typeof body === "object" && typeof body.ustn === "string") {
        ustn = body.ustn;
      }
    } catch {
      ustn = undefined;
    }
    const result = await verifyLoomTraceability(ustn);
    return NextResponse.json({ result });
  } catch (err: any) {
    logger.error("[api/sgtx/readiness/loom-traceability] POST failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
