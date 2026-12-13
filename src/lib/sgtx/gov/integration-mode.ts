// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — External Integration Mode Gate (CargoX ACI / CargoX eBL / NAFEZA)
// ═══════════════════════════════════════════════════════════════════════════════
// Corrective remediation v1 (Prompt v1.1.1 §6 — "CargoX FEATURE GATING AND KILL
// SWITCH").
//
// Fail-closed integration modes:
//   DISABLED           — DEFAULT. No provider requests or state-changing
//                        operations. Missing/invalid env value also resolves to
//                        DISABLED (fail closed).
//   READ_ONLY_POC      — Only explicitly verified read-only provider capabilities.
//   AUTHORIZED_SANDBOX — Only after documented provider sandbox authorization and
//                        configuration validation (operator-set; NOT enabled by
//                        mere presence of credentials).
//   PRODUCTION         — Unavailable until separate formal production
//                        authorization. Setting this value fails closed in the
//                        current status ("PREPARATION AND CONTROLLED PROOF OF
//                        CONCEPT — NOT PRODUCTION-AUTHORIZED").
//
// The mode is read from the environment on EVERY call, so switching a variable
// to DISABLED acts as an immediate kill switch, including for queued jobs that
// re-check before executing a provider call.
//
// Every blocked attempt is logged with actor, tenant, operation, reason and
// timestamp (requirement §6.9).
// ═══════════════════════════════════════════════════════════════════════════════

import { logger } from "@/lib/sgtx/logger";

export type IntegrationMode =
  | "DISABLED"
  | "READ_ONLY_POC"
  | "AUTHORIZED_SANDBOX"
  | "PRODUCTION";

export type IntegrationSurface = "CARGOX_ACI" | "CARGOX_EBL" | "NAFEZA";

export type IntegrationOperationKind = "READ" | "WRITE";

/** Environment variable names (suggested configuration from Prompt v1.1.1 §6). */
const SURFACE_ENV_VARS: Record<IntegrationSurface, string> = {
  CARGOX_ACI: "SGTX_CARGOX_ACI_MODE",
  CARGOX_EBL: "SGTX_CARGOX_EBL_MODE",
  NAFEZA: "SGTX_NAFEZA_MODE",
};

const VALID_MODES: readonly IntegrationMode[] = [
  "DISABLED",
  "READ_ONLY_POC",
  "AUTHORIZED_SANDBOX",
  "PRODUCTION",
];

/** Production authorization is NOT granted for this platform status. */
export const PRODUCTION_AUTHORIZED = false;

/**
 * Read the configured mode for a surface. Fail closed:
 * missing, invalid or inconsistent values resolve to DISABLED with a warning.
 */
export function getIntegrationMode(surface: IntegrationSurface): IntegrationMode {
  const raw = process.env[SURFACE_ENV_VARS[surface]];
  if (!raw) return "DISABLED";
  const normalized = raw.trim().toUpperCase();
  if (!VALID_MODES.includes(normalized as IntegrationMode)) {
    logger.warn(
      `[integration-mode] Invalid ${SURFACE_ENV_VARS[surface]}="${raw}" — failing closed to DISABLED`,
    );
    return "DISABLED";
  }
  return normalized as IntegrationMode;
}

export interface IntegrationGateResult {
  allowed: boolean;
  surface: IntegrationSurface;
  operation: IntegrationOperationKind;
  mode: IntegrationMode;
  /** Human-readable reason for the decision (also used in structured 501/403 bodies). */
  reason: string;
}

/**
 * Decide whether an operation is permitted for a surface (requirement §6.1–6.7).
 *
 * WRITE covers any provider-visible state-changing request (envelope creation,
 * declaration submission, eBL issue/transfer/surrender, signing submission).
 * READ covers verified retrieval-only operations.
 *
 * PRODUCTION always fails closed until SGTX production authorization exists
 * (requirement §6 + §15 authorization limits).
 */
export function assertIntegrationAllowed(
  surface: IntegrationSurface,
  operation: IntegrationOperationKind,
  context?: { actorGtid?: string; tenantGtid?: string; ustn?: string },
): IntegrationGateResult {
  const mode = getIntegrationMode(surface);
  const base = { surface, operation, mode };

  if (mode === "DISABLED") {
    const reason =
      `${surface} integration is DISABLED (fail-closed default). ` +
      `No provider requests or state-changing operations are permitted.`;
    logBlocked(reason, context);
    return { allowed: false, ...base, reason };
  }

  if (mode === "READ_ONLY_POC" && operation === "WRITE") {
    const reason =
      `${surface} integration is READ_ONLY_POC; WRITE operations are not permitted in this mode.`;
    logBlocked(reason, context);
    return { allowed: false, ...base, reason };
  }

  if (mode === "PRODUCTION" && !PRODUCTION_AUTHORIZED) {
    const reason =
      `${surface} integration mode is set to PRODUCTION but SGTX production authorization has NOT been granted. ` +
      `Failing closed. Platform status: PREPARATION AND CONTROLLED PROOF OF CONCEPT — NOT PRODUCTION-AUTHORIZED.`;
    logBlocked(reason, context);
    return { allowed: false, ...base, reason };
  }

  return {
    allowed: true,
    ...base,
    reason: `${surface} ${operation} permitted in ${mode} mode.`,
  };
}

/** Log a blocked attempt with actor/tenant/operation/reason/timestamp (§6.9). */
function logBlocked(reason: string, context?: { actorGtid?: string; tenantGtid?: string; ustn?: string }): void {
  try {
    logger.warn("[integration-mode] BLOCKED", {
      reason,
      actorGtid: context?.actorGtid ?? null,
      tenantGtid: context?.tenantGtid ?? null,
      ustn: context?.ustn ?? null,
      at: new Date().toISOString(),
    });
  } catch {
    // Logging must never break the gate — fail closed silently on logger failure.
  }
}

/** Truthful administrative status (§6.10) for admin surfaces. */
export function getIntegrationStatusReport(): Array<{
  surface: IntegrationSurface;
  envVar: string;
  mode: IntegrationMode;
  productionAuthorized: boolean;
  note: string;
}> {
  return (Object.keys(SURFACE_ENV_VARS) as IntegrationSurface[]).map((surface) => {
    const mode = getIntegrationMode(surface);
    return {
      surface,
      envVar: SURFACE_ENV_VARS[surface],
      mode,
      productionAuthorized: PRODUCTION_AUTHORIZED,
      note:
        mode === "DISABLED"
          ? "Fail-closed default. No provider calls."
          : mode === "READ_ONLY_POC"
            ? "Read-only verified capabilities only."
            : mode === "AUTHORIZED_SANDBOX"
              ? "Sandbox operations only. Requires documented provider sandbox authorization."
              : "PRODUCTION value set without production authorization — failing closed.",
    };
  });
}

/**
 * Kill-switch helper: immediately blocks new provider calls for a surface.
 * Because the gate reads the live environment on each call, setting the env
 * value to DISABLED enforces this instantly; this helper exists for explicit
 * programmatic checks in job/queue executors before dequeuing work.
 */
export function isKillSwitchEngaged(surface: IntegrationSurface): boolean {
  return getIntegrationMode(surface) === "DISABLED";
}
