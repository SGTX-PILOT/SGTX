// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// POST /api/sgtx/roro/unit/[id]/inspection — record a pre-load / post-discharge / claim inspection.
//
// Body (any subset):
//   { inspectionType: "PRE_LOAD"|"POST_DISCHARGE"|"CLAIM",
//     inspectorName?, inspectionTime?, mileage?, fuelLevel?, batteryLevel?,
//     keysPresent?, tireCondition?, glassCondition?, mirrorCondition?,
//     exteriorCondition?, interiorCondition?,
//     preExistingDamage?: [{location, description, severity}],
//     newDamage?: [{location, description, severity}],
//     photos?: [url], videos?: [url],
//     aiDamageAssessment?: {...} }
//
// Per Art 67: the `aiDamageAssessment` field stores A2 POSSIBLE_DAMAGE outputs
// separately from the human-confirmed `newDamage` array. The AI never determines
// liability; only an authorized inspector's `newDamage` entries are authoritative.
//
// Returns:
//   { inspection: {...} } | { error: string }

import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { recordInspection } from "@/lib/sgtx/roro";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    if (!id) {
      return NextResponse.json({ error: "Missing unit id" }, { status: 400 });
    }
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "roro.unit.id.inspection", actorGtid: body.actorGtid, resourceUstn: body.ustn, payload: body }); if (govResult) return govResult;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid body" }, { status: 400 });
    }
    const inspection = await recordInspection(id, body);
    if (!inspection) {
      return NextResponse.json(
        { error: "RoRo unit not found — no inspection recorded" },
        { status: 404 },
      );
    }
    return NextResponse.json({ inspection }, { status: 201 });
  } catch (e: any) {
    logger.error("[api/sgtx/roro/unit/[id]/inspection POST] error", {
      error: e?.message || String(e),
    });
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
