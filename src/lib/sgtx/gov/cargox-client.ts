// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — CargoX Egypt ACI Envelope Provider Client (Corrective remediation C-02)
// ═══════════════════════════════════════════════════════════════════════════════
// Typed, fail-closed client for the documented Egypt ACI envelope-creation
// endpoint:
//
//   POST {origin}/api/v3/integrations/envelope-egypt-aci/
//   Authorization: Bearer <access_token>       (server-side secret only)
//   Content-Type: multipart/form-data
//   Fields: acid_number, documents, documents_metadata, company_id?, inbox_id?
//
// Non-negotiable behaviours:
//   - GATED: refuses to operate unless SGTX_CARGOX_ACI_MODE permits WRITE
//     (AUTHORIZED_SANDBOX). Default DISABLED → blocked, no network activity.
//   - NO SIMULATED SUCCESS: missing credentials block the call (C-02.8). This
//     client never fabricates envelope_id / document_token_id / relayed data.
//   - JOURNALED: the operation is recorded in GovOperationJournal before the
//     call; timeouts after the write mark UNKNOWN_RECONCILIATION_REQUIRED
//     (Amendment 1) — never auto-retried.
//   - SCHEMA-VALIDATED: responses are parsed by the strict contract parser;
//     malformed provider responses are rejected.
//   - BASE URL: read from SGTX_CARGOX_BASE_URL (sandbox base URL supplied by
//     the operator ONLY after documented provider sandbox authorization).
//     No hardcoded fake base URLs.
//
// The signing step (relayed_transaction.hash signed by the exporter-controlled
// CargoX blockchain key) and the final send operation are NOT implemented here:
// they remain BLOCKED pending written CargoX confirmation of the exact current
// ACI send endpoint/payload and the approved third-party signing mechanism.
// ═══════════════════════════════════════════════════════════════════════════════

import {
  CARGOX_EGYPT_ACI_ENDPOINT_DEFAULT_ORIGIN,
  CARGOX_EGYPT_ACI_ENDPOINT_PATH,
  EgyptAciEnvelopeRequest,
  EgyptAciEnvelopeResponse,
  parseEgyptAciEnvelopeResponse,
  validateEgyptAciEnvelopeRequest,
} from "./cargox-contract";
import {
  assertIntegrationAllowed,
  getIntegrationMode,
} from "./integration-mode";
import {
  beginGovOperation,
  completeGovOperation,
  markGovOperationUnknown,
} from "./operation-journal";
import { logger } from "@/lib/sgtx/logger";

export const CARGOX_ENV_ORIGIN_VAR = "SGTX_CARGOX_BASE_URL";
export const CARGOX_ACCESS_TOKEN_VAR = "SGTX_CARGOX_ACCESS_TOKEN";

export type CargoxClientOutcome =
  | {
      ok: true;
      /** Envelope CREATED at provider — NOT issued/sent to NAFEZA. */
      envelope: EgyptAciEnvelopeResponse;
      operationId: string;
      /** Next workflow state after a successful create (C-03 state machine). */
      nextWorkflowState: "AWAITING_AUTHORIZED_SIGNATURE";
      note: string;
    }
  | {
      ok: false;
      blocked: true;
      reason: string;
      mode: string;
      operationId?: string;
      /** Set when the outcome is uncertain (Amendment 1). */
      reconciliationRequired?: boolean;
    }
  | {
      ok: false;
      blocked: false;
      /** Provider responded with an error (non-timeout). */
      providerError: true;
      httpStatus?: number;
      reason: string;
      operationId: string;
    };

/** Injectable transport so automated tests can supply labelled test doubles. */
export type CargoxTransport = (url: string, init: RequestInit) => Promise<Response>;

function defaultTransport(url: string, init: RequestInit): Promise<Response> {
  return fetch(url, init);
}

function getCargoxOrigin(): string {
  return process.env[CARGOX_ENV_ORIGIN_VAR]?.replace(/\/+$/, "") ?? CARGOX_EGYPT_ACI_ENDPOINT_DEFAULT_ORIGIN;
}

/**
 * Create an Egypt ACI envelope at CargoX (documented multipart endpoint).
 *
 * This is envelope CREATION only — it is not issuance, not a NAFEZA submission,
 * and not proof of customs acceptance. After creation, the workflow MUST enter
 * AWAITING_AUTHORIZED_SIGNATURE and stop: the authorized exporter/representative
 * signs relayed_transaction.hash with the exporter-controlled CargoX blockchain
 * key via a provider-approved signing flow (SGTX never possesses that key).
 */
export async function createEgyptAciEnvelope(params: {
  request: EgyptAciEnvelopeRequest;
  ustn?: string;
  tenantGtid?: string;
  actorGtid?: string;
  /** Logical operation id — stable across retries (H-03). */
  operationId?: string;
  /** Test double injection point (clearly-labelled test doubles only). */
  transport?: CargoxTransport;
  /** Request timeout ms (default 30s). */
  timeoutMs?: number;
}): Promise<CargoxClientOutcome> {
  const { request } = params;

  // ── Gate 1: integration mode (fail-closed kill switch) ─────────────────────
  const gate = assertIntegrationAllowed("CARGOX_ACI", "WRITE", {
    actorGtid: params.actorGtid,
    tenantGtid: params.tenantGtid,
    ustn: params.ustn,
  });
  if (!gate.allowed) {
    return { ok: false, blocked: true, reason: gate.reason, mode: gate.mode };
  }

  // ── Gate 2: request contract validation ────────────────────────────────────
  const validation = validateEgyptAciEnvelopeRequest(request);
  if (!validation.ok) {
    return {
      ok: false,
      blocked: true,
      mode: getIntegrationMode("CARGOX_ACI"),
      reason: `Request failed contract validation: ${validation.errors.join(" ")}`,
    };
  }

  // ── Gate 3: credentials (server-side only; no simulated success) ───────────
  const accessToken = process.env[CARGOX_ACCESS_TOKEN_VAR];
  if (!accessToken) {
    return {
      ok: false,
      blocked: true,
      mode: gate.mode,
      reason:
        `${CARGOX_ACCESS_TOKEN_VAR} is not configured. Missing credentials block the call — ` +
        `SGTX does not simulate provider success (C-02.8).`,
    };
  }

  // ── Gate 4: operation journal (dedupe + uncertain-outcome tracking) ────────
  let operationId: string;
  try {
    const journal = await beginGovOperation({
      surface: "CARGOX_ACI",
      connector: "CARGOX_EGYPT_ACI_ENVELOPE",
      ustn: params.ustn,
      tenantGtid: params.tenantGtid,
      actorGtid: params.actorGtid,
      body: {
        acid_number: request.acidNumber,
        documents: request.documents.map((d) => ({ filename: d.filename, sha256: d.sha256 })),
        documents_metadata: request.documentsMetadata,
        company_id: request.companyId ?? null,
        inbox_id: request.inboxId ?? null,
      },
      operationId: params.operationId,
    });
    if (journal.duplicate) {
      const state = journal.prior?.state;
      return {
        ok: false,
        blocked: true,
        mode: gate.mode,
        operationId: journal.operationId,
        reason:
          state === "UNKNOWN_RECONCILIATION_REQUIRED"
            ? `Operation ${journal.operationId} is in UNKNOWN/RECONCILIATION_REQUIRED — the request may already have succeeded. ` +
              `Reconcile against authoritative CargoX transaction records before any retry (Amendment 1).`
            : `Duplicate operation suppressed (journal state ${state}); returning recorded outcome instead of a second provider call (H-03.3).`,
        reconciliationRequired: state === "UNKNOWN_RECONCILIATION_REQUIRED",
      };
    }
    operationId = journal.operationId;
  } catch (e) {
    return {
      ok: false,
      blocked: true,
      mode: gate.mode,
      reason: e instanceof Error ? e.message : String(e),
    };
  }

  // ── Build the documented multipart request ─────────────────────────────────
  const origin = getCargoxOrigin();
  const url = `${origin}${CARGOX_EGYPT_ACI_ENDPOINT_PATH}`;
  const form = new FormData();
  form.append("acid_number", request.acidNumber);
  for (const doc of request.documents) {
    form.append(
      "documents",
      new Blob([new Uint8Array(doc.content)], { type: doc.contentType }),
      doc.filename,
    );
  }
  form.append(
    "documents_metadata",
    JSON.stringify(
      request.documentsMetadata.map((m) => ({
        filename: m.filename,
        document_type: m.documentType,
        ...(m.metadata ?? {}),
      })),
    ),
  );
  if (request.companyId) form.append("company_id", request.companyId);
  if (request.inboxId) form.append("inbox_id", request.inboxId);

  const transport = params.transport ?? defaultTransport;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), params.timeoutMs ?? 30_000);

  try {
    const response = await transport(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}` },
      body: form,
      signal: controller.signal,
    });

    if (response.status >= 500 || response.status === 429) {
      // Definitive provider-side failure (safe to deliberate-retry via journal).
      await completeGovOperation(operationId, {
        state: "FAILED",
        responseSummary: `HTTP ${response.status} from ${CARGOX_EGYPT_ACI_ENDPOINT_PATH}`,
      });
      return {
        ok: false,
        blocked: false,
        providerError: true,
        httpStatus: response.status,
        operationId,
        reason: `CargoX returned HTTP ${response.status}.`,
      };
    }

    const raw = await response.json().catch(() => null);
    if (response.status >= 400) {
      await completeGovOperation(operationId, {
        state: "FAILED",
        responseSummary: `HTTP ${response.status}: ${JSON.stringify(raw)?.slice(0, 2000)}`,
      });
      return {
        ok: false,
        blocked: false,
        providerError: true,
        httpStatus: response.status,
        operationId,
        reason: `CargoX rejected the request (HTTP ${response.status}). NOTE: provider error-code semantics (including the reported HTTP 407 insufficient-credits case) are BLOCKED pending written CargoX confirmation — no interpretation is hardcoded.`,
      };
    }

    const parsed = parseEgyptAciEnvelopeResponse(raw);
    if (!parsed.ok) {
      await completeGovOperation(operationId, {
        state: "FAILED",
        responseSummary: `Malformed provider response: ${parsed.errors.join(" ")}`,
      });
      return {
        ok: false,
        blocked: false,
        providerError: true,
        httpStatus: response.status,
        operationId,
        reason: `Malformed provider response rejected: ${parsed.errors.join(" ")}`,
      };
    }

    await completeGovOperation(operationId, {
      state: "COMPLETED",
      responseSummary: `envelope_id=${parsed.value!.envelopeId} document_token_id=${parsed.value!.documentTokenId}`,
      providerRefs: {
        envelope_id: parsed.value!.envelopeId,
        document_token_id: parsed.value!.documentTokenId,
        relayed_transaction_hash: parsed.value!.relayedTransaction.hash,
        relay_nonce: parsed.value!.relayedTransaction.relayNonce,
      },
    });

    return {
      ok: true,
      envelope: parsed.value!,
      operationId,
      nextWorkflowState: "AWAITING_AUTHORIZED_SIGNATURE",
      note:
        "ACI envelope CREATED at CargoX. This is NOT issuance/transfer to NAFEZA. " +
        "Next: authorized exporter/representative must sign relayed_transaction.hash " +
        "with the exporter-controlled CargoX blockchain key (provider-approved flow).",
    };
  } catch (e) {
    const aborted = e instanceof Error && e.name === "AbortError";
    // Timeout / connection loss AFTER a possible provider-side write:
    // UNKNOWN/RECONCILIATION_REQUIRED — never blind retry (Amendment 1).
    await markGovOperationUnknown(
      operationId,
      aborted
        ? `Timeout after ${params.timeoutMs ?? 30_000}ms — the envelope-creation request may already have been accepted by CargoX.`
        : `Transport failure after dispatch — provider outcome could not be established: ${e instanceof Error ? e.message : String(e)}`,
    );
    return {
      ok: false,
      blocked: true,
      mode: gate.mode,
      operationId,
      reconciliationRequired: true,
      reason: aborted
        ? "Timeout after the envelope-creation request was dispatched. The request MAY have been accepted by CargoX. Operation marked UNKNOWN/RECONCILIATION_REQUIRED — reconcile against authoritative CargoX records before any retry (Amendment 1: never blindly repeat)."
        : "Connection failure after dispatch; provider outcome unknown. Operation marked UNKNOWN/RECONCILIATION_REQUIRED — reconcile before any retry (Amendment 1).",
    };
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * BLOCKED placeholder for the final ACI send operation.
 *
 * The exact current Egypt ACI send endpoint and payload have NOT been confirmed
 * in writing by CargoX for JOZOUR's app/company scopes. Per C-02: "Do not
 * invent the separate final send operation... Record it as BLOCKED."
 */
export function sendSignedAciTransaction(): { blocked: true; reason: string } {
  return {
    blocked: true,
    reason:
      "BLOCKED: the exact Egypt ACI send endpoint/payload and third-party signing mechanism are unconfirmed by CargoX. " +
      "No send operation is implemented or invented (see CARGOX_PROVIDER_BLOCKERS.md).",
  };
}

/** Truthful status for admin/status surfaces (§6.10, §11). */
export function getCargoxAciClientStatus(): {
  mode: string;
  baseUrlConfigured: boolean;
  accessTokenConfigured: boolean;
  endpoint: string;
  signingFlow: "BLOCKED_PENDING_PROVIDER_CONFIRMATION";
  sendOperation: "BLOCKED_PENDING_PROVIDER_CONFIRMATION";
} {
  return {
    mode: getIntegrationMode("CARGOX_ACI"),
    baseUrlConfigured: Boolean(process.env[CARGOX_ENV_ORIGIN_VAR]),
    accessTokenConfigured: Boolean(process.env[CARGOX_ACCESS_TOKEN_VAR]),
    endpoint: `${getCargoxOrigin()}${CARGOX_EGYPT_ACI_ENDPOINT_PATH}`,
    signingFlow: "BLOCKED_PENDING_PROVIDER_CONFIRMATION",
    sendOperation: "BLOCKED_PENDING_PROVIDER_CONFIRMATION",
  };
}
