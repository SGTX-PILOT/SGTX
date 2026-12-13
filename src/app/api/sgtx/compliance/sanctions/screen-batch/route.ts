// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// SGTX Phase 3 §7 — Sanctions Engine API
//   POST /api/sgtx/compliance/sanctions/screen-batch
//   Body: { inputs: SanctionsScreeningInput[] }
//   Returns: { results: SanctionsScreeningResult[], aggregate: {...} } —
//   batch-screened results + aggregate verdict.
import { NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { screenMultiple, aggregateScreeningResults } from "@/lib/sgtx/sanctions";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.compliance.sanctions.screen-batch", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "request body required" },
        { status: 400 },
      );
    }
    if (!Array.isArray(body.inputs)) {
      return NextResponse.json(
        { error: "body.inputs must be an array" },
        { status: 400 },
      );
    }
    const results = await screenMultiple(body.inputs);
    const aggregate = aggregateScreeningResults(results);
    return NextResponse.json({ results, aggregate });
  } catch (err: any) {
    logger.error("[api/sgtx/compliance/sanctions/screen-batch] POST failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
