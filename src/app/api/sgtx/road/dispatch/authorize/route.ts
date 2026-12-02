// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// POST /api/sgtx/road/dispatch/authorize
// Body: { corridorId, driver?, paymentAssurance? }
// Runs the 12-gate dispatch authorization check (§14). When the §12 driver
// qualification input (driver) and/or paymentAssurance is supplied, the
// additive pre-gates run first (§12 hardening — see
// src/lib/sgtx/driver-qualification/index.ts); both fields are optional and
// omitted by existing callers unchanged.
import { NextRequest, NextResponse } from "next/server";
import { checkDispatchAuthorization } from "@/lib/sgtx/road-corridor";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.road.dispatch.authorize", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!body?.corridorId) {
      return NextResponse.json({ error: "corridorId required" }, { status: 400 });
    }
    const result = await checkDispatchAuthorization(
      body.corridorId,
      body.driver,
      body.paymentAssurance,
    );
    return NextResponse.json(result);
  } catch (err: any) {
    logger.error("[api/road/dispatch/authorize] POST failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
