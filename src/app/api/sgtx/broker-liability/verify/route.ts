// POST /api/sgtx/broker-liability/verify
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
//
// Mark a broker liability insurance policy as verified (sets verified=true
// and verifiedAt=now).
//
// Body:
//   { policyId }
//
// Response:
//   { ok, policyId, verified }

import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { verifyPolicy } from "@/lib/sgtx/broker-liability";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.broker-liability.verify", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const { policyId } = body || {};
    if (!policyId) {
      return NextResponse.json({ error: "Missing required field: policyId" }, { status: 400 });
    }

    const result = await verifyPolicy(policyId);
    if (!result) {
      return NextResponse.json(
        { ok: false, error: "Policy not found or verification failed (see server logs)" },
        { status: 404 },
      );
    }

    return NextResponse.json({ ok: true, policyId: result.id, verified: result.verified });
  } catch (e: any) {
    logger.error("[broker-liability/verify] error", { error: e?.message || String(e) });
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
