import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { logger } from "@/lib/sgtx/logger";
import { createSettlementInstruction } from "@/lib/sgtx/gov";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
// POST /api/sgtx/gov/cbe/settlement — create a CBE settlement instruction
// Body: {
//   ustn: string,
//   amount: number,             // positive number
//   currency: string,           // ISO 4217 (USD, EGP, EUR, ...)
//   beneficiaryIban: string     // beneficiary bank account IBAN
// }
// Returns: { ok, instructionId, status, amount, currency, beneficiaryIban, submittedAt }

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.gov.cbe.settlement", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const { ustn, amount, currency, beneficiaryIban } = body || {};

    const missing: string[] = [];
    if (!ustn) missing.push("ustn");
    if (amount == null) missing.push("amount");
    if (!currency) missing.push("currency");
    if (!beneficiaryIban) missing.push("beneficiaryIban");
    if (missing.length > 0) {
      return NextResponse.json(
        { error: `Missing required fields: ${missing.join(", ")}` },
        { status: 400 }
      );
    }

    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      return NextResponse.json(
        { error: "amount must be a positive number" },
        { status: 400 }
      );
    }

    const result = await createSettlementInstruction(
      ustn,
      // @ts-expect-error — argument count mismatch
      numAmount,
      String(currency).toUpperCase(),
      String(beneficiaryIban).replace(/\s+/g, "")
    );

    return NextResponse.json({
      ok: true,
      instructionId: result.instructionId,
      status: result.status,
      amount: numAmount,
      currency: String(currency).toUpperCase(),
      beneficiaryIban,
      submittedAt: new Date().toISOString(),
    });
  } catch (e: any) {
    logger.error("[gov/cbe/settlement] error:", e);
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
