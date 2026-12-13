// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// POST /api/sgtx/road/vehicles/validate
// Body: { vehicleId, country?, dangerousGoods? }
// Delegates to the jurisdiction adapter for the requested country (default: EG).
import { NextRequest, NextResponse } from "next/server";
import { getJurisdictionAdapter } from "@/lib/sgtx/road-corridor/jurisdiction-adapter";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.road.vehicles.validate", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!body?.vehicleId) {
      return NextResponse.json({ error: "vehicleId required" }, { status: 400 });
    }
    const country = (body.country || "EG").toUpperCase();
    const adapter = getJurisdictionAdapter(country);
    const result = await adapter.validateVehicle(body);
    return NextResponse.json({
      country,
      adapter: adapter.countryCode,
      ...result,
    });
  } catch (err: any) {
    logger.error("[api/road/vehicles/validate] POST failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
