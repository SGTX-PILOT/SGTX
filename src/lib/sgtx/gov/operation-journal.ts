// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — Government Operation Journal (Corrective remediation H-03)
// ═══════════════════════════════════════════════════════════════════════════════
// Durable idempotency + uncertain-outcome journal for external provider calls.
//
// Rules (Prompt v1.1.1 H-03 + Amendment 1):
//   1. Keys are STABLE across retries — the fingerprint is derived from the
//      connector + canonical request body ONLY. A UTC-second timestamp is
//      deliberately NOT part of the key (retries >1s apart previously produced
//      new keys and defeated dedupe).
//   2. Every operation is journaled BEFORE the provider call (PENDING).
//   3. A timeout / lost response after a possibly-committed write transitions
//      the journal row to UNKNOWN_RECONCILIATION_REQUIRED — never auto-retry.
//   4. Duplicate submissions (same fingerprint, COMPLETED) short-circuit and
//      return the recorded outcome.
//   5. SGTX does NOT claim any internal key was transmitted to CargoX as an
//      X-Idempotency-Key — CargoX support for that header is unconfirmed
//      (BLOCKED question); the journal is SGTX-internal dedupe only.
// ═══════════════════════════════════════════════════════════════════════════════

import { createHash } from "crypto";
import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";
import { canonicalJson } from "./idempotency";

export { canonicalJson };

/**
 * Structured metadata for `logger.error` — the logger takes a Record, not a
 * raw thrown value (which is `unknown` in a catch clause).
 */
function errorMeta(e: unknown): { error: string } {
  return { error: e instanceof Error ? e.message : String(e) };
}

export type GovOperationState =
  | "PENDING"
  | "COMPLETED"
  | "FAILED"
  | "UNKNOWN_RECONCILIATION_REQUIRED";

export interface JournalBeginResult {
  operationId: string;
  /** True when a prior COMPLETED operation with the same fingerprint exists. */
  duplicate: boolean;
  prior?: {
    state: GovOperationState;
    responseSummary: string | null;
    providerRefs: string | null;
  };
}

/**
 * Stable request fingerprint: SHA-256 over connector + canonical JSON body.
 * No timestamps — retries of the SAME logical request share the fingerprint
 * regardless of delay, process restarts or concurrency (H-03.3).
 */
export function computeRequestFingerprint(connector: string, body: unknown): string {
  return createHash("sha256").update(`${connector}::${canonicalJson(body)}`).digest("hex");
}

/**
 * Begin an operation: journal it as PENDING (or detect a duplicate).
 *
 * Callers MUST call this BEFORE issuing a potentially state-changing provider
 * request, and MUST NOT issue the request if `duplicate` is true (return the
 * recorded outcome instead).
 */
export async function beginGovOperation(params: {
  surface: string; // CARGOX_ACI | CARGOX_EBL | NAFEZA
  connector: string;
  ustn?: string;
  tenantGtid?: string;
  actorGtid?: string;
  body: unknown;
  /** Explicit logical operation id (preferred). Derived from fingerprint when omitted. */
  operationId?: string;
}): Promise<JournalBeginResult> {
  const fingerprint = computeRequestFingerprint(params.connector, params.body);
  const operationId = params.operationId ?? `op-${params.surface}-${fingerprint.slice(0, 24)}`;

  try {
    const existing = await db.govOperationJournal.findUnique({ where: { operationId } });
    if (existing) {
      if (existing.state === "COMPLETED") {
        return {
          operationId,
          duplicate: true,
          prior: {
            state: existing.state as GovOperationState,
            responseSummary: existing.responseSummary,
            providerRefs: existing.providerRefs,
          },
        };
      }
      if (existing.state === "UNKNOWN_RECONCILIATION_REQUIRED") {
        // Amendment 1: never blindly repeat an operation that may have succeeded.
        return {
          operationId,
          duplicate: true,
          prior: {
            state: existing.state as GovOperationState,
            responseSummary: existing.responseSummary,
            providerRefs: existing.providerRefs,
          },
        };
      }
      // PENDING or FAILED — update context and let the caller retry deliberately.
      await db.govOperationJournal.update({
        where: { operationId },
        data: { ustn: params.ustn ?? null, tenantGtid: params.tenantGtid ?? null, actorGtid: params.actorGtid ?? null, state: "PENDING" },
      });
      return { operationId, duplicate: false };
    }

    await db.govOperationJournal.create({
      data: {
        operationId,
        surface: params.surface,
        connector: params.connector,
        ustn: params.ustn ?? null,
        tenantGtid: params.tenantGtid ?? null,
        actorGtid: params.actorGtid ?? null,
        requestFingerprint: fingerprint,
        requestBody: JSON.stringify({ body: params.body }).slice(0, 8000),
        state: "PENDING",
      },
    });
    return { operationId, duplicate: false };
  } catch (e) {
    // Journal failure must FAIL CLOSED for state-changing provider calls:
    // without a journal row we cannot dedupe or reconcile, so the caller must
    // treat this as blocked. Signal via a duplicate=unknown marker is unsafe —
    // we throw and let the caller block the provider call.
    logger.error("[operation-journal] beginGovOperation failed (fail-closed):", errorMeta(e));
    throw new Error(
      "Operation journal unavailable — blocking external provider call (fail-closed, H-03.1).",
    );
  }
}

/** Record a definitive (non-uncertain) outcome. */
export async function completeGovOperation(
  operationId: string,
  outcome: {
    state: "COMPLETED" | "FAILED";
    responseSummary?: string;
    providerRefs?: Record<string, string>;
  },
): Promise<void> {
  try {
    await db.govOperationJournal.update({
      where: { operationId },
      data: {
        state: outcome.state,
        responseSummary: outcome.responseSummary?.slice(0, 4000) ?? null,
        providerRefs: outcome.providerRefs ? JSON.stringify(outcome.providerRefs) : null,
      },
    });
  } catch (e) {
    logger.error("[operation-journal] completeGovOperation failed:", errorMeta(e));
  }
}

/**
 * Mark an operation UNCERTAIN — the request MAY have been accepted by the
 * provider but SGTX cannot establish the actual outcome (timeout, lost
 * response, connection loss after send). Per Amendment 1 the next step is
 * provider-state reconciliation, never a blind retry.
 */
export async function markGovOperationUnknown(
  operationId: string,
  note: string,
): Promise<void> {
  try {
    await db.govOperationJournal.update({
      where: { operationId },
      data: {
        state: "UNKNOWN_RECONCILIATION_REQUIRED",
        responseSummary: note.slice(0, 4000),
      },
    });
  } catch (e) {
    logger.error("[operation-journal] markGovOperationUnknown failed:", errorMeta(e));
  }
}
