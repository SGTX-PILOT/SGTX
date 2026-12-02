// POST /api/sgtx/cold-chain/pti
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
//
// Create a Pre-Trip Inspection (PTI) certificate for a reefer container.
//
// Body:
//   {
//     containerNumber, carrierGtid?, inspectionDate (ISO), validUntil (ISO),
//     temperatureSetPoint, actualTemperature,
//     ptiResult ("PASS" | "FAIL" | "CONDITIONAL"),
//     ptiReference?, certificateUrl?, inspectorName?, verified? = false
//   }
//
// Response:
//   { ok, ptiId }

import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { createPtiCertificate, PTI_RESULT } from "@/lib/sgtx/cold-chain";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.cold-chain.pti", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const {
      containerNumber,
      carrierGtid,
      inspectionDate,
      validUntil,
      temperatureSetPoint,
      actualTemperature,
      ptiResult,
      ptiReference,
      certificateUrl,
      inspectorName,
      verified,
    } = body || {};

    const missing: string[] = [];
    if (!containerNumber) missing.push("containerNumber");
    if (!inspectionDate) missing.push("inspectionDate");
    if (!validUntil) missing.push("validUntil");
    if (typeof temperatureSetPoint !== "number") missing.push("temperatureSetPoint");
    if (typeof actualTemperature !== "number") missing.push("actualTemperature");
    if (!ptiResult) missing.push("ptiResult");
    if (missing.length > 0) {
      return NextResponse.json(
        { error: `Missing required fields: ${missing.join(", ")}` },
        { status: 400 },
      );
    }

    const validResults = Object.values(PTI_RESULT);
    if (!validResults.includes(ptiResult)) {
      return NextResponse.json(
        { error: `ptiResult must be one of: ${validResults.join(", ")}` },
        { status: 400 },
      );
    }

    const result = await createPtiCertificate({
      containerNumber,
      carrierGtid,
      inspectionDate,
      validUntil,
      temperatureSetPoint,
      actualTemperature,
      ptiResult,
      ptiReference,
      certificateUrl,
      inspectorName,
      verified,
    });

    if (!result) {
      return NextResponse.json(
        { ok: false, error: "Persistence failed (see server logs)" },
        { status: 500 },
      );
    }

    return NextResponse.json({ ok: true, ptiId: result.id });
  } catch (e: any) {
    logger.error("[cold-chain/pti] error", { error: e?.message || String(e) });
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
