// POST /api/sgtx/valuation/calculate
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
//
// Calculate customs duty estimate + market price deviation analysis for a
// (hsCode, originCountry, destinationCountry, declaredValue) tuple.
//
// Body:
//   {
//     hsCode, originCountry, destinationCountry, declaredValue,
//     currency? = "USD", ustn?, quantity?, unit?,
//     persist? = false    // optional — save to CustomsValuation table
//   }
//
// Response:
//   { ok, valuation, valuationId? }

import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { calculateValuation, persistValuation } from "@/lib/sgtx/valuation";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.valuation.calculate", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const {
      hsCode,
      originCountry,
      destinationCountry,
      declaredValue,
      ustn,
      persist = false,
    } = body || {};

    const missing: string[] = [];
    if (!hsCode) missing.push("hsCode");
    if (!originCountry) missing.push("originCountry");
    if (!destinationCountry) missing.push("destinationCountry");
    if (typeof declaredValue !== "number" || declaredValue <= 0) missing.push("declaredValue (must be positive number)");
    if (missing.length > 0) {
      return NextResponse.json(
        { error: `Missing or invalid fields: ${missing.join(", ")}` },
        { status: 400 },
      );
    }

    const valuationInput = {
      hsCode,
      originCountry,
      destinationCountry,
      declaredValue,
      ustn,
    };

    const valuation = await calculateValuation(valuationInput);

    let valuationId: string | null = null;
    if (persist) {
      const persisted = await persistValuation(valuationInput, valuation);
      valuationId = persisted?.id ?? null;
    }

    return NextResponse.json({
      ok: true,
      valuation,
      valuationId,
    });
  } catch (e: any) {
    logger.error("[valuation/calculate] error", { error: e?.message || String(e) });
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
