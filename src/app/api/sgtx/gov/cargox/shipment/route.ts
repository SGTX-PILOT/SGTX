// @ts-nocheck — Type errors are non-blocking (Prisma schema mismatches)
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { getIntegrationMode } from "@/lib/sgtx/gov/integration-mode";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
// POST /api/sgtx/gov/cargox/shipment — RETIRED endpoint model (corrective v1).
//
// The previous handler implemented the Blueprint 7.3.3 `POST /v3/shipments`
// model with an HMAC-simulated CargoX client that FABRICATED an ACID
// (`ACIYYYYMMDD-NNNN` — ACIDs are issued by NAFEZA, never SGTX) and a
// blockchain seal. Per the controlled Addendum v1.0 (§3 correction of §13.5.3):
//
//   - The documented Egypt ACI envelope endpoint is
//     POST /api/v3/integrations/envelope-egypt-aci/ with OAuth Bearer
//     authentication and multipart form fields (acid_number, documents,
//     documents_metadata, optional company_id/inbox_id).
//   - The ACID originates at NAFEZA; creating an envelope is not issuance.
//   - The create → sign → send sequence requires an authorized exporter /
//     representative signature of relayed_transaction.hash (exporter-controlled
//     CargoX blockchain key — SGTX never holds it).
//
// This route is therefore RETIRED: it returns a structured 501 with the
// truthful reason (containment, not implementation — Amendment 2). The gated
// envelope-creation path lives in src/lib/sgtx/gov/cargox-client.ts and is
// exercised through the ACI workflow (mode-gated, default DISABLED).

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.gov.cargox.shipment", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const { ustn } = body || {};

    if (!ustn || typeof ustn !== "string") {
      return NextResponse.json(
        { error: "Missing required field: ustn" },
        { status: 400 }
      );
    }

    return NextResponse.json({
      ok: false,
      blocked: true,
      contained: true,
      mode: getIntegrationMode("CARGOX_ACI"),
      error: "CargoX shipment endpoint model retired",
      reason:
        "The POST /v3/shipments HMAC model is retired per the controlled Addendum v1.0. " +
        "The documented Egypt ACI envelope-creation endpoint is POST /api/v3/integrations/envelope-egypt-aci/ " +
        "(OAuth Bearer + multipart). NAFEZA issues the ACID (19 digits) — SGTX never generates one. " +
        "Envelope creation is followed by an authorized exporter/representative signature of " +
        "relayed_transaction.hash; the signing flow and send operation remain BLOCKED pending written " +
        "CargoX confirmation. Use the gated ACI envelope workflow (src/lib/sgtx/gov/cargox-client.ts).",
    }, { status: 501 });
  } catch (e: any) {
    logger.error("[gov/cargox/shipment POST] error:", e);
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
