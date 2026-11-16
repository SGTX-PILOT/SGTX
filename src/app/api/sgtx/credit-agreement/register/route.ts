// SGTX — Register a logistics credit agreement (Master Logistics Baseline §3).
// POST /api/sgtx/credit-agreement/register  body: {
//   debtorPartyGtid, beneficiaryPartyGtid, agreementType: DEFERRED|CREDIT_ACCOUNT|HYBRID,
//   coveredServices?: string[], paymentTerms?, invoiceTrigger?, billingCycle?,
//   creditLimit: number, currency?, effectiveAt?, expiresAt?, contractHash?
// }
// Covered services are §2-guarded: government/SGTX fee categories are refused.
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { registerCreditAgreement } from "@/lib/sgtx/credit-agreement";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { safeJsonBody } = await import("@/lib/sgtx/safe-json");
    const { data: body, error } = await safeJsonBody(req);
    if (error) return NextResponse.json({ error: `invalid body: ${error}` }, { status: 400 });
    const result = await registerCreditAgreement({
      debtorPartyGtid: String(body?.debtorPartyGtid || ""),
      beneficiaryPartyGtid: String(body?.beneficiaryPartyGtid || ""),
      agreementType: body?.agreementType,
      coveredServices: Array.isArray(body?.coveredServices) ? body.coveredServices.map(String) : undefined,
      paymentTerms: body?.paymentTerms ? String(body.paymentTerms) : undefined,
      invoiceTrigger: body?.invoiceTrigger ? String(body.invoiceTrigger) : undefined,
      billingCycle: body?.billingCycle ? String(body.billingCycle) : undefined,
      creditLimit: Number(body?.creditLimit ?? 0),
      currency: body?.currency ? String(body.currency) : undefined,
      effectiveAt: body?.effectiveAt ? new Date(String(body.effectiveAt)) : undefined,
      expiresAt: body?.expiresAt ? new Date(String(body.expiresAt)) : undefined,
      contractHash: body?.contractHash ? String(body.contractHash) : undefined,
    });
    if (!result.ok) {
      const status = result.code === "SPOT_PAYMENT_REQUIRED" ? 422 : 400;
      return NextResponse.json({ error: result.reason, code: result.code }, { status });
    }
    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[api/credit-agreement/register] POST failed", { error: e?.message });
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
