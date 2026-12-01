// POST /api/sgtx/broker-liability/create
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
//
// Create a new broker liability insurance policy record.
//
// Body:
//   {
//     brokerGtid, insurer, policyNumber, coverageAmount,
//     currency? = "EGP",
//     validFrom? (ISO), validTo? (ISO),
//     certificateUrl?, verified? = false, status? = "ACTIVE"
//   }
//
// Response:
//   { ok, policyId }

import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { createPolicy } from "@/lib/sgtx/broker-liability";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.broker-liability.create", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const { brokerGtid, insurer, policyNumber, coverageAmount } = body || {};

    const missing: string[] = [];
    if (!brokerGtid) missing.push("brokerGtid");
    if (!insurer) missing.push("insurer");
    if (!policyNumber) missing.push("policyNumber");
    if (typeof coverageAmount !== "number" || coverageAmount <= 0) missing.push("coverageAmount (must be positive number)");
    if (missing.length > 0) {
      return NextResponse.json(
        { error: `Missing or invalid fields: ${missing.join(", ")}` },
        { status: 400 },
      );
    }

    const result = await createPolicy({
      brokerGtid,
      insurer,
      policyNumber,
      coverageAmount,
      currency: body.currency,
      validFrom: body.validFrom,
      validTo: body.validTo,
      certificateUrl: body.certificateUrl,
      verified: body.verified,
      status: body.status,
    });

    if (!result) {
      return NextResponse.json(
        { ok: false, error: "Persistence failed (see server logs)" },
        { status: 500 },
      );
    }

    return NextResponse.json({ ok: true, policyId: result.id });
  } catch (e: any) {
    logger.error("[broker-liability/create] error", { error: e?.message || String(e) });
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
