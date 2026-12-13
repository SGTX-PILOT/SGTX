import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { logger } from "@/lib/sgtx/logger";
import { orchestrateStage1Payment, getOneClickTriggerStatus } from "@/lib/sgtx/gov";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { getCaller } from "@/lib/sgtx/auth/caller";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
// POST /api/sgtx/gov/oneclick-trigger — orchestrate all gov calls after Stage 1 payment (Part 7.1)
//
// Body:
//   ustn: string                  — required
//   tradeId?: string
//   feeLockId?: string            — FeeLock row id (set when PSP webhook confirmed Stage 1 split)
//   paymentAttemptId?: string     — PaymentAttempt row id (set when PSP webhook confirmed)
//   sellerGtid?: string           — for governor GGOV1 mTLS cert lookup
//   brokerGtid?: string           — for broker-certified Nafeza submission
//   tradeData?: object            — CargoX envelope + Nafeza SAD payload (see OrchestrateParams)
//   invoiceData?: object          — ETA invoice payload (only fired if fireEta: true)
//   fireEta?: boolean             — default false (ETA fires at contract lock, not Stage 1 payment)
//   beneficiaryIban?: string      — required if !skipCbeSettlement
//   settlementAmount?: number     — required if !skipCbeSettlement
//   settlementCurrency?: string   — default "USD"
//   skipCbeSettlement?: boolean   — default false
//
// Returns: { ok, ustn, orchestrationStatus, cargox?, nafeza?, eta?, cbe?, governorVerdict,
//            governorConditions, errors[] }
//
// GET /api/sgtx/gov/oneclick-trigger?ustn=... — return persisted orchestration state

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const { ustn } = body || {};
    if (!ustn || typeof ustn !== "string") {
      return NextResponse.json(
        { error: "Missing required field: ustn" },
        { status: 400 }
      );
    }

    // H-02.7 (corrective v1): this route previously had NO authentication and
    // NO Governor enforcement — any unauthenticated caller could trigger the
    // payment orchestration. Both are now enforced: 401 for unauthenticated
    // callers, Governor decision for the operation itself.
    const caller = getCaller(req);
    if (!caller.isAuthenticated) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
      );
    }
    const govResult = await requireGovernor(req, {
      action: "sgtx.gov.oneclick-trigger",
      actorGtid: body?.actorGtid || body?.signerGtid || caller.tenantGtid || undefined,
      resourceUstn: ustn,
      payload: body,
    });
    if (govResult) return govResult;

    const result = await orchestrateStage1Payment({
      ustn,
      tradeId: body.tradeId,
      feeLockId: body.feeLockId,
      paymentAttemptId: body.paymentAttemptId,
      sellerGtid: body.sellerGtid,
      brokerGtid: body.brokerGtid,
      tradeData: body.tradeData,
      invoiceData: body.invoiceData,
      fireEta: body.fireEta === true,
      beneficiaryIban: body.beneficiaryIban,
      settlementAmount: body.settlementAmount != null ? Number(body.settlementAmount) : undefined,
      settlementCurrency: body.settlementCurrency,
      skipCbeSettlement: body.skipCbeSettlement === true,
    });

    const httpStatus = result.orchestrationStatus === "FAILED" ? 500
      : result.orchestrationStatus === "PARTIAL" ? 207
      : 200;

    return NextResponse.json({
      ok: result.orchestrationStatus === "COMPLETED",
      ustn: result.ustn,
      orchestrationStatus: result.orchestrationStatus,
      customsDocumentNotice: result.customsDocumentNotice,
      aciWorkflowState: result.aciWorkflowState,
      cargox: result.cargox,
      nafeza: result.nafeza,
      eta: result.eta,
      cbe: result.cbe,
      governorVerdict: result.governorVerdict,
      governorConditions: result.governorConditions,
      errors: result.errors,
    }, { status: httpStatus });
  } catch (e: any) {
    logger.error("[gov/oneclick-trigger POST] error:", e);
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const ustn = searchParams.get("ustn");
    if (!ustn) {
      return NextResponse.json(
        { error: "Missing required query parameter: ustn" },
        { status: 400 }
      );
    }
    const status = await getOneClickTriggerStatus(ustn);
    if (!status) {
      return NextResponse.json(
        { error: `No OneClick trigger found for USTN ${ustn}` },
        { status: 404 }
      );
    }
    return NextResponse.json({ ok: true, ...status });
  } catch (e: any) {
    logger.error("[gov/oneclick-trigger GET] error:", e);
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
