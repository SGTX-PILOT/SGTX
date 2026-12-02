// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// DCSA eBL API — create, submit SI, issue TD, surrender
import { NextRequest, NextResponse } from "next/server";
import { createDcsaEBL, submitSI, issueTD, surrenderEBL, getEBLsByUSTN } from "@/lib/sgtx/dcsa";
import { assertIntegrationAllowed, getIntegrationMode } from "@/lib/sgtx/gov/integration-mode";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const ustn = req.nextUrl.searchParams.get("ustn");
    if (!ustn) return NextResponse.json({ error: "ustn required" }, { status: 400 });
    const ebls = await getEBLsByUSTN(ustn);
    return NextResponse.json({ ok: true, ebls });
  } catch (err: any) {
    logger.error("[api/dcsa/eBL] GET failed", { error: err?.message });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.dcsa.ebl", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const { action } = body;

    // ── H-01 (corrective v1, 7 Nov 2026): eBL lifecycle mutations are DISABLED
    // by default. issue_td and surrender are legally significant provider
    // lifecycle operations; a caller-supplied signature string is NOT proof of
    // authorized provider signing (CargoX eBL transfers/surrenders require
    // role-appropriate authorization and a signature by the relevant user's
    // blockchain key — disabled in this POC per Addendum v1.0 §6).
    // SGTX_CARGOX_EBL_MODE gates both the route and the service layer.
    if (action === "issue_td" || action === "surrender") {
      const gate = assertIntegrationAllowed("CARGOX_EBL", "WRITE", {
        actorGtid: body?.actorGtid || body?.signerGtid,
        ustn: body?.ustn,
      });
      if (!gate.allowed) {
        return NextResponse.json(
          {
            error: "eBL issue/transfer/surrender is disabled (fail-closed default)",
            reason: gate.reason,
            mode: gate.mode,
            contained: true,
            note:
              "A caller-supplied signature string is never accepted as proof of authorized provider signing. " +
              "eBL lifecycle operations require provider-verified identities, permissions, signatures and lifecycle evidence.",
          },
          { status: 501 }
        );
      }
      // Even in an enabled mode, no provider-verified eBL lifecycle contract is
      // implemented — fail closed truthfully (CONTAINED, not IMPLEMENTED).
      return NextResponse.json(
        {
          error: "eBL issue/transfer/surrender is not implemented",
          reason:
            "No provider-verified eBL lifecycle contract is implemented. CargoX eBL transfers/surrenders " +
            "require role-appropriate authorization and a signature by the relevant user's blockchain key; " +
            "these actions are disabled in this proof of concept (Addendum v1.0 §6, Prompt v1.1.1 H-01).",
          mode: getIntegrationMode("CARGOX_EBL"),
          contained: true,
        },
        { status: 501 }
      );
    }

    if (action === "create") {
      const ebl = await createDcsaEBL(body);
      return NextResponse.json({ ok: true, ebl });
    }
    if (action === "submit_si") {
      const ebl = await submitSI(body.eblId);
      return NextResponse.json({ ok: true, ebl });
    }

    return NextResponse.json({ error: `Unknown action: ${action}` }, { status: 400 });
  } catch (err: any) {
    logger.error("[api/dcsa/eBL] POST failed", { error: err?.message });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
