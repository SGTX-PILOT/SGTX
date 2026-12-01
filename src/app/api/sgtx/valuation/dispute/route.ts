// POST /api/sgtx/valuation/dispute
//
// Create a valuation dispute (status=PENDING) — used when an importer or
// broker contests a customs reassessment of declared value.
//
// Body:
//   {
//     ustn, declaredValue, customsReassessedValue?, disputeReason,
//     evidence?, governorDecisionId?
//   }
//
// Response:
//   { ok, disputeId }

import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { logger } from "@/lib/sgtx/logger";
import { createValuationDispute } from "@/lib/sgtx/valuation";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const { ustn, declaredValue, customsReassessedValue, disputeReason, evidence, governorDecisionId } = body || {};

    const missing: string[] = [];
    if (!ustn) missing.push("ustn");
    if (typeof declaredValue !== "number" || declaredValue <= 0) missing.push("declaredValue (must be positive number)");
    if (!disputeReason) missing.push("disputeReason");
    if (missing.length > 0) {
      return NextResponse.json(
        { error: `Missing or invalid fields: ${missing.join(", ")}` },
        { status: 400 },
      );
    }

    const result = await createValuationDispute({
      ustn,
      declaredValue,
      customsReassessedValue,
      disputeReason,
      evidence,
      governorDecisionId,
    });

    if (!result) {
      return NextResponse.json(
        { ok: false, error: "Persistence failed (see server logs)" },
        { status: 500 },
      );
    }

    return NextResponse.json({ ok: true, disputeId: result.id });
  } catch (e: any) {
    logger.error("[valuation/dispute] error", { error: e?.message || String(e) });
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
