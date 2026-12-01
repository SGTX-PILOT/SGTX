// POST /api/sgtx/payment-evidence/validate — Pure validation endpoint.
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// Runs `validatePaymentEvidence()` against the supplied evidence payload
// WITHOUT persisting anything. Useful for pre-flight checks before submit.
//
// Body: the PaymentEvidenceInput shape (same as /submit, without ustn /
// paymentEventId which are linkage-only fields).
//
// Response:
//   { ok, validation: { valid, confidenceLevel, matchResult, issues } }

import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { validatePaymentEvidence } from "@/lib/sgtx/payment-evidence";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.payment-evidence.validate", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const {
      evidenceType,
      evidenceHash,
      evidenceUrl,
      payer,
      beneficiary,
      bankName,
      amount,
      currency,
      executionDate,
      valueDate,
      paymentStatus,
      bankReference,
      source,
    } = body || {};

    if (!evidenceType) {
      return NextResponse.json({ error: "evidenceType is required" }, { status: 400 });
    }
    if (typeof amount !== "number" || amount <= 0) {
      return NextResponse.json({ error: "amount must be a positive number" }, { status: 400 });
    }
    if (!evidenceHash && !evidenceUrl) {
      return NextResponse.json(
        { error: "evidenceHash or evidenceUrl is required" },
        { status: 400 },
      );
    }

    const validation = validatePaymentEvidence({
      evidenceType,
      evidenceHash,
      evidenceUrl,
      payer,
      beneficiary,
      bankName,
      amount,
      currency,
      executionDate,
      valueDate,
      paymentStatus,
      bankReference,
      source,
    });

    return NextResponse.json({ ok: true, validation });
  } catch (e: any) {
    logger.error("[payment-evidence/validate] error", { error: e?.message || String(e) });
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
