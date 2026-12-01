// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// SGTX Phase 3 §8 — Compliance Connector Registry API
//   GET  /api/sgtx/compliance/connectors         — list all ComplianceConnector rows
//        Query: ?subsystem=&status=&jurisdictionCode=
//   POST /api/sgtx/compliance/connectors         — upsert a ComplianceConnector
import { NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import {
  listComplianceConnectors,
  upsertComplianceConnector,
} from "@/lib/sgtx/compliance-connector";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

// GET — list ComplianceConnector rows filtered by subsystem / status /
// jurisdictionCode.
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const subsystem = url.searchParams.get("subsystem") || undefined;
    const status = url.searchParams.get("status") || undefined;
    const jurisdictionCode =
      url.searchParams.get("jurisdictionCode") || undefined;

    const connectors = await listComplianceConnectors({
      subsystem,
      status,
      jurisdictionCode,
    });
    return NextResponse.json({
      connectors,
      count: connectors.length,
    });
  } catch (err: any) {
    logger.error("[api/sgtx/compliance/connectors] GET failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

// POST — upsert a ComplianceConnector row. Body = UpsertConnectorInput.
// Calls upsertComplianceConnector (find-then-upsert keyed on
// subsystem + jurisdictionCode).
export async function POST(req: Request) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.compliance.connectors", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "request body required" },
        { status: 400 },
      );
    }
    if (!body.subsystem || !body.connectorName || !body.connectorType) {
      return NextResponse.json(
        { error: "subsystem, connectorName and connectorType are required" },
        { status: 400 },
      );
    }
    const connector = await upsertComplianceConnector(body);
    return NextResponse.json({ connector });
  } catch (err: any) {
    logger.error("[api/sgtx/compliance/connectors] POST failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
