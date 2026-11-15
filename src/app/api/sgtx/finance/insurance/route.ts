// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// §6 Insurance — list (GET) + create (POST)
// GET  /api/sgtx/finance/insurance?ustn=X&insuranceType=Y&currentStep=Z&status=W
// POST /api/sgtx/finance/insurance  body: CreateInsuranceInput
import { NextResponse } from "next/server";
import {
  listInsuranceLifecycles,
  createInsuranceLifecycle,
} from "@/lib/sgtx/insurance-lifecycle";
import { logger } from "@/lib/sgtx/logger";
import { mapDomainError } from "@/lib/sgtx/http-error-map";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const filters: any = {};
    const ustn = url.searchParams.get("ustn") || undefined;
    const insuranceType = url.searchParams.get("insuranceType") || undefined;
    const currentStep = url.searchParams.get("currentStep") || undefined;
    const status = url.searchParams.get("status") || undefined;
    if (ustn) filters.ustn = ustn;
    if (insuranceType) filters.insuranceType = insuranceType;
    if (currentStep) filters.currentStep = currentStep;
    if (status) filters.status = status;
    const lifecycles = await listInsuranceLifecycles(filters);
    return NextResponse.json({ lifecycles });
  } catch (err: any) {
    logger.error("[api/finance/insurance] GET failed", {
      error: err?.message,
    });
    return NextResponse.json(
      { error: err?.message || "internal error" },
      { status: 500 },
    );
  }
}

export async function POST(req: Request) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.finance.insurance", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "invalid body" }, { status: 400 });
    }
    if (!body.insuranceType) {
      return NextResponse.json(
        { error: "insuranceType required" },
        { status: 400 },
      );
    }
    if (!body.insuredGtid) {
      return NextResponse.json(
        { error: "insuredGtid required" },
        { status: 400 },
      );
    }
    const lifecycle = await createInsuranceLifecycle(body);
    return NextResponse.json({ lifecycle });
  } catch (err: any) {
    logger.error("[api/finance/insurance] POST failed", {
      error: err?.message,
    });
    const { status, message } = mapDomainError(err);
    return NextResponse.json({ error: message }, { status });
  }
}
