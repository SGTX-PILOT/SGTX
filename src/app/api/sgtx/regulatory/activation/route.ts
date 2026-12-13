// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// §1 Country Activation — list (GET) + create (POST)
// GET  /api/sgtx/regulatory/activation?status=X&currentStep=Y&countryCode=Z
//      → listActivationWorkflows
// POST /api/sgtx/regulatory/activation  body: { countryCode, countryName?, owner? }
//      → createActivationWorkflow
import { NextResponse } from "next/server";
import {
  listActivationWorkflows,
  createActivationWorkflow,
} from "@/lib/sgtx/country-activation";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const filters: any = {};
    const status = url.searchParams.get("status") || undefined;
    const currentStepRaw = url.searchParams.get("currentStep");
    const countryCode = url.searchParams.get("countryCode") || undefined;
    if (status) filters.status = status;
    if (currentStepRaw) {
      const n = Number(currentStepRaw);
      if (Number.isInteger(n) && n > 0) filters.currentStep = n;
    }
    if (countryCode) filters.countryCode = countryCode;
    const workflows = await listActivationWorkflows(filters);
    return NextResponse.json({ workflows });
  } catch (err: any) {
    logger.error("[api/sgtx/regulatory/activation] GET failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

export async function POST(req: Request) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.regulatory.activation", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "invalid body" }, { status: 400 });
    }
    if (!body.countryCode || typeof body.countryCode !== "string") {
      return NextResponse.json(
        { error: "countryCode required" },
        { status: 400 },
      );
    }
    const workflow = await createActivationWorkflow(
      body.countryCode,
      body.countryName,
      body.owner,
    );
    return NextResponse.json({ workflow });
  } catch (err: any) {
    logger.error("[api/sgtx/regulatory/activation] POST failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
