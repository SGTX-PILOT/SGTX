// ═══════════════════════════════════════════════════════════════════════════════
// SGTX Part 7.1 — OneClick Trigger Map orchestration (Corrective remediation C-03)
// ═══════════════════════════════════════════════════════════════════════════════
// CORRECTIVE REWRITE (7 Nov 2026, Prompt v1.1.1).
//
// The previous version of this orchestrator automatically fired the full
// government chain (CargoX `POST /v3/shipments` → NAFEZA `POST
// /api/v2/declaration` → CBE) as soon as a payment webhook confirmed Stage 1,
// with a fallback that FABRICATED an ACID (`ACID-${Date.now()}`) when the
// CargoX step had not run. That violated the corrected execution boundary:
//
//   1. Payment confirmation must NOT automatically authorize customs-document
//      submission (C-03.1/C-03.2).
//   2. Commercial payment state is now SEPARATED from customs-document state.
//      The trigger row records `aciWorkflowState: "ACID_PENDING"` — advancing
//      it requires NAFEZA-issued ACID intake from an authorized source, ACI
//      document validation, envelope creation (gated), and an AUTHORIZED
//      EXPORTER/REPRESENTATIVE SIGNATURE of the provider-generated
//      relayed_transaction.hash. None of these steps is driven by this
//      orchestrator or by payment events.
//   3. No automatic submission triggers remain in payment callbacks. The CBE
//      step (internal settlement instruction record) and optional ETA step are
//      retained; neither asserts any customs outcome.
//
// ACI workflow states are defined in ./aci-workflow (including
// UNKNOWN/RECONCILIATION_REQUIRED per Amendment 1).
// ═══════════════════════════════════════════════════════════════════════════════

import { createHash } from "crypto";
import { db } from "@/lib/db";
import { submitInvoice, createSettlementInstruction } from "./index";
import { governorPrescreenGov } from "./governor";
import { logger } from "@/lib/sgtx/logger";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function sha256Hex(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

function canonical(obj: unknown): string {
  return JSON.stringify(obj, Object.keys(obj ?? {}).sort());
}

async function logOutbound(params: {
  connectorName: string;
  endpoint: string;
  ustn?: string;
  payload: unknown;
  response?: unknown;
  statusCode?: number;
  status?: string;
  errorMessage?: string;
}): Promise<void> {
  const bodyStr = typeof params.payload === "string"
    ? params.payload
    : canonical(params.payload);
  const respStr = params.response === undefined
    ? null
    : (typeof params.response === "string" ? params.response : canonical(params.response));
  // Stable fingerprint (body only — no timestamp component; H-03.6).
  const idempotencyKey = sha256Hex(bodyStr).slice(0, 32);
  const logId = `LOG-${params.connectorName}-${Date.now()}-${idempotencyKey.slice(0, 6)}`;
  try {
    // Part 7.7.4 — idempotent logging (upsert with no-op update on duplicate keys).
    await db.integrationConnectorLog.upsert({
      where: { idempotencyKey },
      create: {
        logId,
        apiName: params.connectorName,
        endpoint: `OUTBOUND ${params.endpoint}`,
        ustn: params.ustn ?? null,
        idempotencyKey,
        requestBody: bodyStr,
        responseBody: respStr,
        statusCode: params.statusCode ?? 200,
        status: params.status ?? "SUCCESS",
        errorMessage: params.errorMessage ?? null,
      },
      update: {},
    }) as any;
  } catch (e) {
    logger.error(`[oneclick/logOutbound] failed for ${params.connectorName}:`, e as Record<string, any>);
  }
}

// ---------------------------------------------------------------------------
// 1. ensureOneClickTrigger — get-or-create the orchestration state row
// ---------------------------------------------------------------------------

async function ensureOneClickTrigger(params: {
  ustn: string;
  tradeId?: string;
  triggerType: string;
  feeLockId?: string;
  paymentAttemptId?: string;
}): Promise<{ id: string; ustn: string; orchestrationStatus: string }> {
  const existing = await db.oneClickTrigger.findUnique({ where: { ustn: params.ustn } }) as any;
  if (existing) return { id: existing.id, ustn: existing.ustn, orchestrationStatus: existing.orchestrationStatus };

  const created = await db.oneClickTrigger.create({
    data: {
      ustn: params.ustn,
      tradeId: params.tradeId ?? null,
      triggerType: params.triggerType,
      feeLockId: params.feeLockId ?? null,
      paymentAttemptId: params.paymentAttemptId ?? null,
      orchestrationStatus: "PENDING",
      // C-03.3: customs-document state starts pending ACID issuance — payment
      // does NOT advance this state.
      aciWorkflowState: "ACID_PENDING",
      cargoxStatus: "NOT_TRIGGERED",
    },
  }) as any;
  return { id: created.id, ustn: created.ustn, orchestrationStatus: created.orchestrationStatus };
}

// ---------------------------------------------------------------------------
// 2. orchestrateStage1Payment — records payment/settlement state ONLY.
//    No CargoX submission. No NAFEZA declaration. No customs outcome.
// ---------------------------------------------------------------------------

export interface OrchestrateParams {
  ustn: string;
  tradeId?: string;
  feeLockId?: string;
  paymentAttemptId?: string;
  /** Seller / exporter GTID — used to look up mTLS cert for governor GGOV1. */
  sellerGtid?: string;
  /** Broker GTID — reserved for future broker-certified workflows (not used for auto-submission). */
  brokerGtid?: string;
  /** Stage 1 trade data — retained for context ONLY; it no longer triggers any CargoX call. */
  tradeData?: {
    containers?: string[];
    goodsValue?: number;
    currency?: string;
    shipper?: { taxId: string; name: string; country: string };
    consignee?: { taxId: string; name: string; country: string };
    invoice?: { number: string; value: number; currency: string };
    goods?: Array<{ hsCode: string; description: string; netWeightKg: number; grossWeightKg: number; packages: number; packageType: string }>;
    transport?: { incoterm: string; portOfLoading: string; portOfDischarge: string; vesselName: string };
  };
  /** Invoice data for ETA submission (internal simulated surface — no customs claim). */
  invoiceData?: any;
  /** Whether to fire ETA in this orchestration run (default: false). */
  fireEta?: boolean;
  /** CBE settlement beneficiary IBAN — required for the CBE settlement step. */
  beneficiaryIban?: string;
  /** CBE settlement amount + currency — required for the CBE settlement step. */
  settlementAmount?: number;
  settlementCurrency?: string;
  /** Skip CBE settlement step (e.g. for STAGE1_PAID where PSP handled the split). */
  skipCbeSettlement?: boolean;
}

export interface OrchestrationResult {
  ustn: string;
  orchestrationStatus: string;
  /** Truthful payment-vs-customs separation notice (C-03.3). */
  customsDocumentNotice: string;
  /** ACI workflow state — payment events never advance this (C-03). */
  aciWorkflowState: string;
  cargox?: { status: string; note: string };
  nafeza?: { status: string; note: string };
  eta?: { uuid: string; qrCode: string };
  cbe?: { instructionId: string; status: string };
  governorVerdict: string;
  governorConditions: string[];
  errors: Array<{ step: string; message: string }>;
}

const CUSTOMS_DOCUMENT_NOTICE =
  "Payment confirmed; customs-document submission is not yet confirmed. " +
  "ACI envelope preparation requires: (1) a NAFEZA-issued ACID received from an authorized source, " +
  "(2) validated ACI documents, and (3) an authorized exporter/representative signature of the " +
  "provider-generated relayed_transaction.hash (exporter-controlled CargoX blockchain key — SGTX never holds it).";

/**
 * Execute the OneClick payment/settlement orchestration (Part 7.1, corrected).
 *
 * What this orchestrator does after a verified PSP webhook:
 *   1. Governor prescreen (GGOV1-GGOV9) — DENY aborts.
 *   2. Records payment/settlement state (CBE settlement instruction — internal
 *      record; optional ETA e-invoice step — internal simulated surface).
 *
 * What it deliberately does NOT do (corrected boundary):
 *   - No CargoX ACI envelope submission (was: fabricated `POST /v3/shipments`).
 *   - No NAFEZA declaration submission (was: fabricated `/api/v2/declaration`).
 *   - No ACID generation or fallback of any kind.
 *   - No customs outcome assertion.
 */
export async function orchestrateStage1Payment(params: OrchestrateParams): Promise<OrchestrationResult> {
  const { ustn } = params;
  if (!ustn) throw new Error("ustn is required");

  // Get-or-create the orchestration state row
  const trigger = await ensureOneClickTrigger({
    ustn,
    tradeId: params.tradeId,
    triggerType: "STAGE1_PAID",
    feeLockId: params.feeLockId,
    paymentAttemptId: params.paymentAttemptId,
  });

  await db.oneClickTrigger.update({
    where: { id: trigger.id },
    data: { orchestrationStatus: "IN_PROGRESS" },
  }) as any;

  const errors: Array<{ step: string; message: string }> = [];
  let governorVerdict = "ALLOW";
  let governorConditions: string[] = [];

  // ── Step 0: Governor prescreen (GGOV1-GGOV9) ─────────────────────────────
  try {
    const gov = await governorPrescreenGov({
      ustn,
      sellerGtid: params.sellerGtid,
      brokerGtid: params.brokerGtid,
      tradeData: params.tradeData,
      invoiceData: params.invoiceData,
      webhookSignatureVerified: true, // OneClick always follows a verified PSP webhook
      retryCount: 0,
      connectorCallLogged: true, // we log every step below
    }) as any;
    governorVerdict = gov.verdict;
    governorConditions = gov.conditions;
    if (gov.verdict === "DENY") {
      await db.oneClickTrigger.update({
        where: { id: trigger.id },
        data: {
          orchestrationStatus: "FAILED",
          governorDecisionId: gov.decisionId ?? null,
          errorMessage: `Governor DENY: ${gov.conditions.join("; ")}`,
        },
      }) as any;
      await logOutbound({
        connectorName: "ONECLICK_TRIGGER",
        endpoint: "POST /v1/gov/oneclick-trigger",
        ustn,
        payload: params,
        response: { status: "DENIED", conditions: gov.conditions },
        statusCode: 403,
        status: "FAILED",
        errorMessage: `Governor DENY: ${gov.conditions.join("; ")}`,
      }) as any;
      return {
        ustn,
        orchestrationStatus: "FAILED",
        customsDocumentNotice: CUSTOMS_DOCUMENT_NOTICE,
        aciWorkflowState: "ACID_PENDING",
        governorVerdict,
        governorConditions,
        errors: [{ step: "governor", message: `DENY: ${gov.conditions.join("; ")}` }],
      };
    }
  } catch (e: any) {
    errors.push({ step: "governor", message: e?.message ?? String(e) }) as any;
    governorVerdict = "CONDITIONAL";
  }

  const result: OrchestrationResult = {
    ustn,
    orchestrationStatus: "IN_PROGRESS",
    customsDocumentNotice: CUSTOMS_DOCUMENT_NOTICE,
    aciWorkflowState: "ACID_PENDING",
    governorVerdict,
    governorConditions,
    errors,
  };

  // ── Step 1 (CORRECTED): CargoX ACI submission — REMOVED ───────────────────
  // The previous auto-submission (`POST /v3/shipments` after the PSP webhook,
  // with a fabricated-ACID fallback) violated C-03. Payment does not authorize
  // customs-document submission. The workflow now records ACID_PENDING and
  // requires the explicit ACI workflow (ACID intake → documents → envelope →
  // AUTHORIZED SIGNATURE) driven by humans and verified provider contracts.
  await db.oneClickTrigger.update({
    where: { id: trigger.id },
    data: {
      cargoxStatus: "NOT_TRIGGERED",
      // cargoxAcid intentionally left null — SGTX never generates an ACID (C-01).
      aciWorkflowState: "ACID_PENDING",
    },
  }) as any;
  result.cargox = {
    status: "NOT_TRIGGERED",
    note: "No CargoX operation was triggered by payment. ACI envelope preparation is a separate, human-authorized workflow (C-03).",
  };

  // ── Step 2 (CORRECTED): NAFEZA declaration — REMOVED ──────────────────────
  // The previous auto-declaration (with `acid: result.cargox?.acid ??
  // ACID-${Date.now()}` fallback) violated C-01 and C-04. The Egyptian importer
  // reviews/co-signs documents and submits the import declaration in NAFEZA —
  // an external process SGTX surfaces as a task, never fabricates.
  await db.oneClickTrigger.update({
    where: { id: trigger.id },
    data: { nafezaStatus: "EXTERNAL_IMPORTER_PROCESS" },
  }) as any;
  result.nafeza = {
    status: "EXTERNAL_IMPORTER_PROCESS",
    note: "The Egyptian importer reviews/co-signs ACI documents and submits the import declaration in NAFEZA. SGTX does not file declarations and reports no customs outcome (C-04).",
  };

  // ── Step 3: ETA submitInvoice (optional, fires at contract lock normally) ─
  if (params.fireEta && params.invoiceData) {
    try {
      await db.oneClickTrigger.update({
        where: { id: trigger.id },
        data: { etaStatus: "IN_PROGRESS" },
      }) as any;
      const etaResult = await submitInvoice(ustn, params.invoiceData);
      await db.oneClickTrigger.update({
        where: { id: trigger.id },
        data: {
          etaStatus: "COMPLETED",
          etaUuid: etaResult.uuid,
          etaQr: etaResult.qrCode,
          etaCompletedAt: new Date(),
        },
      }) as any;
      result.eta = { uuid: etaResult.uuid, qrCode: etaResult.qrCode };
    } catch (e: any) {
      errors.push({ step: "eta", message: e?.message ?? String(e) }) as any;
      await db.oneClickTrigger.update({
        where: { id: trigger.id },
        data: { etaStatus: "FAILED", errorMessage: `ETA: ${e?.message ?? e}` },
      }) as any;
    }
  }

  // ── Step 4: CBE settlement (optional — internal settlement record) ───────
  if (!params.skipCbeSettlement && params.beneficiaryIban && params.settlementAmount) {
    try {
      await db.oneClickTrigger.update({
        where: { id: trigger.id },
        data: { cbeStatus: "IN_PROGRESS" },
      }) as any;
      const cbeResult = await createSettlementInstruction(
        ustn,
        params.settlementAmount,
        params.settlementCurrency ?? "USD",
        params.beneficiaryIban
      );
      await db.oneClickTrigger.update({
        where: { id: trigger.id },
        data: {
          cbeStatus: "COMPLETED",
          cbeInstructionId: cbeResult.instructionId,
          cbeCompletedAt: new Date(),
        },
      }) as any;
      result.cbe = { instructionId: cbeResult.instructionId, status: cbeResult.status };
    } catch (e: any) {
      errors.push({ step: "cbe", message: e?.message ?? String(e) }) as any;
      await db.oneClickTrigger.update({
        where: { id: trigger.id },
        data: { cbeStatus: "FAILED", errorMessage: `CBE: ${e?.message ?? e}` },
      }) as any;
    }
  }

  // ── Aggregate orchestration status (payment/settlement steps only) ───────
  const steps = [
    { name: "eta", ran: !!params.fireEta && !!params.invoiceData, result: result.eta },
    { name: "cbe", ran: !params.skipCbeSettlement && !!params.beneficiaryIban, result: result.cbe },
  ];
  const completedSteps = steps.filter((s) => s.ran && s.result).length;
  const failedSteps = errors.length;

  let finalStatus: string;
  if (failedSteps === 0) {
    finalStatus = "COMPLETED";
  } else if (completedSteps > 0) {
    finalStatus = "PARTIAL";
  } else {
    finalStatus = "FAILED";
  }

  await db.oneClickTrigger.update({
    where: { id: trigger.id },
    data: { orchestrationStatus: finalStatus },
  }) as any;

  result.orchestrationStatus = finalStatus;

  await logOutbound({
    connectorName: "ONECLICK_TRIGGER",
    endpoint: "POST /v1/gov/oneclick-trigger",
    ustn,
    payload: { ustn, triggerType: "STAGE1_PAID" },
    response: {
      status: finalStatus,
      completedSteps,
      failedSteps,
      aciWorkflowState: "ACID_PENDING",
      cargoxStatus: "NOT_TRIGGERED",
      nafezaStatus: "EXTERNAL_IMPORTER_PROCESS",
    },
    statusCode: finalStatus === "FAILED" ? 500 : 200,
    status: finalStatus === "COMPLETED" ? "SUCCESS" : finalStatus === "PARTIAL" ? "PARTIAL" : "FAILED",
    errorMessage: errors.length > 0 ? errors.map((e) => `${e.step}: ${e.message}`).join("; ") : undefined,
  }) as any;

  return result;
}

// ---------------------------------------------------------------------------
// 3. getOneClickTriggerStatus — return the persisted orchestration state
// ---------------------------------------------------------------------------

export async function getOneClickTriggerStatus(ustn: string): Promise<{
  ustn: string;
  orchestrationStatus: string;
  aciWorkflowState: string | null;
  customsDocumentNotice: string;
  cargox: { status: string; acid: string | null; completedAt: string | null };
  nafeza: { status: string; declarationId: string | null; completedAt: string | null };
  eta: { status: string; uuid: string | null; completedAt: string | null };
  cbe: { status: string; instructionId: string | null; completedAt: string | null };
} | null> {
  const row = await db.oneClickTrigger.findUnique({ where: { ustn } }) as any;
  if (!row) return null;
  return {
    ustn: row.ustn,
    orchestrationStatus: row.orchestrationStatus,
    aciWorkflowState: row.aciWorkflowState ?? "ACID_PENDING",
    customsDocumentNotice: CUSTOMS_DOCUMENT_NOTICE,
    cargox: {
      status: row.cargoxStatus ?? "NOT_TRIGGERED",
      acid: row.cargoxAcid, // NAFEZA-issued ACID only; null until received (C-01)
      completedAt: row.cargoxCompletedAt ? row.cargoxCompletedAt.toISOString() : null,
    },
    nafeza: {
      status: row.nafezaStatus ?? "EXTERNAL_IMPORTER_PROCESS",
      declarationId: row.nafezaDeclarationId,
      completedAt: row.nafezaCompletedAt ? row.nafezaCompletedAt.toISOString() : null,
    },
    eta: {
      status: row.etaStatus,
      uuid: row.etaUuid,
      completedAt: row.etaCompletedAt ? row.etaCompletedAt.toISOString() : null,
    },
    cbe: {
      status: row.cbeStatus,
      instructionId: row.cbeInstructionId,
      completedAt: row.cbeCompletedAt ? row.cbeCompletedAt.toISOString() : null,
    },
  };
}
