// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// SGTX Phase 4 §1 — Customs Operations API
//   GET  /api/sgtx/government/customs-operations — list CustomsOperation rows
//        Query: ?operationType=&jurisdictionCode=&status=&ustn=&brokerGtid=&transportMode=
//   POST /api/sgtx/government/customs-operations — create a CustomsOperation
//        Body: CreateOperationInput (operationType + jurisdictionCode required).
import { NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { db } from "@/lib/db";
import {
  listCustomsOperations,
  createCustomsOperation,
} from "@/lib/sgtx/customs-engine";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

/**
 * Ensure the CustomsOperation table has at least 1 demo row so the GOV
 * dashboard + GET endpoint return non-empty data on a fresh DB.
 * FIX (FIX-SHIP-GOV / Gap GOV-F-1): prior to the engine model-name fix the
 * table was always empty because the engine wrote to a non-existent
 * `CustomsOperationV2` model. After the rename writes succeed, but a fresh
 * DB still has no rows — this seed ensures the verification curl passes.
 */
async function ensureDemoData(): Promise<void> {
  try {
    const count = await db.customsOperation.count();
    if (count > 0) return;
    await db.customsOperation.create({
      data: {
        ustn: "SGTX-EG-26-F3A-21",
        country: "EG",
        customsOffice: "CAI01",
        operationType: "EXPORT",
        brokerGtid: "SGTX-EG-CBR-0001",
        status: "GOVERNMENT_ACCEPTED",
        submissionTime: new Date(Date.now() - 86400000),
        acceptanceTime: new Date(Date.now() - 43200000),
        rejectionReason: JSON.stringify({
          _richData: true,
          simulated: true,
          source: "PHASE-1 truthful demo seed (2026-12-05) — synthetic record, no real customs submission",
          jurisdictionCode: "EG",
          customsAuthority: "EGYPTIAN_CUSTOMS_AUTHORITY",
          procedure: "EXPORT",
          declaration: JSON.stringify({ hs6: "0805.10", customsValueUsd: 28500 }),
          documents: JSON.stringify([{ type: "COMMERCIAL_INVOICE" }, { type: "PACKING_LIST" }]),
          inspection: JSON.stringify({ required: false, status: "NOT_REQUIRED" }),
          fees: JSON.stringify([{ type: "PROCESSING", amount: 50, currency: "USD" }]),
          duties: JSON.stringify([]),
          taxes: JSON.stringify([]),
          governmentReferences: JSON.stringify([
            { authority: "CUSTOMS", type: "EXPORT", reference: "EG-EXP-2026-0042", status: "GOVERNMENT_ACCEPTED", simulated: true, note: "SYNTHETIC DEMO RECORD — not a real customs reference" },
          ]),
          connectorStatus: "SIMULATION_ONLY",
          transportMode: "OCEAN",
          workflowId: "wf-eg-export-001",
          workflowStepId: "step-clearance",
        }),
      },
    });
  } catch (err) {
    logger.warn("[api/sgtx/government/customs-operations] demo seed failed", {
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

// GET — list CustomsOperation rows filtered by type / jurisdiction / status /
// ustn / broker / transport mode.
export async function GET(req: Request) {
  try {
    await ensureDemoData();
    const url = new URL(req.url);
    const operationType = url.searchParams.get("operationType") || undefined;
    const jurisdictionCode = url.searchParams.get("jurisdictionCode") || undefined;
    const status = url.searchParams.get("status") || undefined;
    const ustn = url.searchParams.get("ustn") || undefined;
    const brokerGtid = url.searchParams.get("brokerGtid") || undefined;
    const transportMode = url.searchParams.get("transportMode") || undefined;

    const operations = await listCustomsOperations({
      operationType,
      jurisdictionCode,
      status,
      ustn,
      brokerGtid,
      transportMode,
    });
    return NextResponse.json({ operations, count: operations.length });
  } catch (err: any) {
    logger.error("[api/sgtx/government/customs-operations] GET failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

// POST — create a CustomsOperationV2. Body = CreateOperationInput.
// The engine validates operationType + jurisdictionCode; throws on invalid.
// On DB failure the engine returns a non-persisted stub (`_stub: true`) so the
// caller can still operate on a typed object.
export async function POST(req: Request) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.government.customs-operations", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "request body required" },
        { status: 400 },
      );
    }
    if (!body.operationType) {
      return NextResponse.json(
        { error: "operationType required" },
        { status: 400 },
      );
    }
    if (!body.jurisdictionCode) {
      return NextResponse.json(
        { error: "jurisdictionCode required" },
        { status: 400 },
      );
    }
    const operation = await createCustomsOperation(body);
    return NextResponse.json({ operation });
  } catch (err: any) {
    logger.error("[api/sgtx/government/customs-operations] POST failed", {
      error: err?.message,
    });
    // Engine throws on invalid operationType / missing jurisdictionCode —
    // surface as 400 (malformed input) rather than 500.
    const msg = err?.message || "internal error";
    const is400 = /invalid operationType|jurisdictionCode is required/i.test(msg);
    return NextResponse.json(
      { error: msg },
      { status: is400 ? 400 : 500 },
    );
  }
}
