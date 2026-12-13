// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// SGTX Phase 4 §3 — Single Window API
//   POST /api/sgtx/government/mappings/validate-wco — validate against WCO Data Model
//   Body: { payload }
//   Calls validateAgainstWcoDataModel(payload) — sanity-checks the payload
//   against the WCO Data Model 3.0+ top-level required fields. This is NOT a
//   full WCO schema validator; it checks the universally-required fields.
//   Returns { valid, errors, warnings }.
import { NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { validateAgainstWcoDataModel } from "@/lib/sgtx/single-window";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.government.mappings.validate-wco", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "request body required" },
        { status: 400 },
      );
    }
    if (body.payload === undefined || body.payload === null) {
      return NextResponse.json(
        { error: "payload required" },
        { status: 400 },
      );
    }
    const result = await validateAgainstWcoDataModel(body.payload);
    return NextResponse.json({ result });
  } catch (err: any) {
    logger.error(
      "[api/sgtx/government/mappings/validate-wco] POST failed",
      { error: err?.message },
    );
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
