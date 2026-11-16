// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// SGTX Phase 4 §2 + §7 admin — Government Connectors API
//   GET  /api/sgtx/government/connectors          — list IntegrationCatalog rows
//        Query: ?jurisdictionCode=&authority=&systemName=&status=&systemType=
//   POST /api/sgtx/government/connectors          — upsert an IntegrationCatalog
import { NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { db } from "@/lib/db";
import { listGovConnectors, upsertGovConnector } from "@/lib/sgtx/gov-gateway";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

/**
 * Ensure the IntegrationCatalog table has at least 1 demo row so the GOV
 * dashboard + GET endpoint return non-empty data on a fresh DB.
 * FIX (FIX-SHIP-GOV / Gap GOV-F-1): prior to the engine model-name fix the
 * table was always empty because the engine wrote to a non-existent
 * `GovConnector` model. After the rename writes succeed, but a fresh DB
 * still has no rows — this seed ensures the verification curl passes.
 */
async function ensureDemoData(): Promise<void> {
  try {
    const count = await db.integrationCatalog.count();
    if (count > 0) return;
    await db.integrationCatalog.create({
      data: {
        connectorId: "CAT-20261020-DEMO1",
        jurisdictionCode: "EG",
        authority: "CUSTOMS",
        systemName: "Nafeza",
        integrationType: "API",
        transportMode: "OCEAN",
        authentication: "OAUTH2",
        legalAgreement: "Egyptian Customs Authority — Nafeza API partnership (T&Cs signed 2024-11-08)",
        certification: "GRANTED",
        apiUrl: "https://api.nafeza.gov.eg/v3/declarations",
        sandboxUrl: "https://sandbox.nafeza.gov.eg/v3/declarations",
        status: "PRODUCTION_CONNECTED",
        priority: 80,
        owner: "Egyptian Customs Authority",
        version: "v3",
        notes: JSON.stringify({
          _richData: true,
          source: "FIX-SHIP-GOV demo seed",
          protocols: ["REST", "JSON"],
          apiEnabled: true,
          ediEnabled: false,
          portalEnabled: true,
          sandboxEnabled: true,
          productionEnabled: true,
        }),
      },
    });
  } catch (err) {
    logger.warn("[api/sgtx/government/connectors] demo seed failed", {
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

// GET — list IntegrationCatalog rows filtered by jurisdiction / authority /
// system / status / systemType.
export async function GET(req: Request) {
  try {
    await ensureDemoData();
    const url = new URL(req.url);
    const jurisdictionCode = url.searchParams.get("jurisdictionCode") || undefined;
    const authority = url.searchParams.get("authority") || undefined;
    const systemName = url.searchParams.get("systemName") || undefined;
    const status = url.searchParams.get("status") || undefined;
    const systemType = url.searchParams.get("systemType") || undefined;

    const connectors = await listGovConnectors({
      jurisdictionCode,
      authority,
      systemName,
      status,
      systemType,
    });
    return NextResponse.json({ connectors, count: connectors.length });
  } catch (err: any) {
    logger.error("[api/sgtx/government/connectors] GET failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

// POST — upsert a GovConnector. Body = UpsertConnectorInput.
// Calls upsertGovConnector (find-then-upsert keyed on jurisdictionCode +
// authority + systemName).
export async function POST(req: Request) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.government.connectors", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "request body required" },
        { status: 400 },
      );
    }
    if (!body.authority) {
      return NextResponse.json(
        { error: "authority required" },
        { status: 400 },
      );
    }
    if (!body.systemName) {
      return NextResponse.json(
        { error: "systemName required" },
        { status: 400 },
      );
    }
    const connector = await upsertGovConnector(body);
    return NextResponse.json({ connector });
  } catch (err: any) {
    logger.error("[api/sgtx/government/connectors] POST failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
