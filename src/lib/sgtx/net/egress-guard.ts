// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — EGRESS POLICY & AUDIT (V21.2.10 §2.4 / §17.1 / MVP-10)
// ═════════════════════════════════════════════════════════════════════════════
// Blueprint (sole source of truth): audit/blueprint_full.txt — v21.2.10:
//   §2.4  "Live external network calls or real-data processing during L1
//          synthetic MVP. Disabled technically, not merely hidden in UI."
//   §17.1 "No outbound network access in synthetic MVP; enforce at
//          network/runtime level and test egress denial."
//   §2.2  L3 (read-only provider exchange) requires a separate source
//          agreement + technical authorization per source.
//
// POSTURE (2026-12-14, operator-documented):
//   • L1-strict egress denial is the blueprint default. The platform carries
//     a set of live integrations elected by explicit operator directive
//     (live AIS vessel tracking, AI inference providers, public reference
//     data). These are L3-class read-only sources operating under operator
//     authorization and are recorded in the egress ledger.
//   • Government / identity-verification registries (KYB, ePhyto, eCO,
//     GLEIF/VIES) are DEFAULT-DISABLED behind SGTX_ENABLE_LIVE_REGISTRIES
//     until the §2.2 L3 gate evidence exists per source (FC-9).
//   • Every outbound attempt should flow through guardedFetch() so the
//     EGRESS_AUDIT ledger can record host, purpose, class and outcome —
//     the MVP-10 audit requirement. Adoption is incremental; the ledger
//     records what flows through the wrapper today.
// ═════════════════════════════════════════════════════════════════════════════

export type EgressClass =
  | "L1_INTERNAL" // simulated / in-repo — no external network
  | "LIVE_PUBLIC_REFERENCE" // operator-authorized read-only public data
  | "LIVE_AI_INFERENCE" // operator-authorized AI providers
  | "LIVE_OFFICIAL_REGISTRY" // government/identity registries — L3-gated
  | "OPS_INFRA"; // database / auth / deploy infrastructure

export interface EgressAttempt {
  at: string;
  host: string;
  purpose: string;
  egressClass: EgressClass;
  outcome: "allowed" | "blocked" | "disabled-by-gate";
  detail?: string;
}

// In-memory egress ledger (MVP-10 audit surface). A background flush to the
// audit pipeline can be added later; the ledger is intentionally append-only.
const globalForEgress = globalThis as unknown as { __sgtxEgressLedger?: EgressAttempt[] };
if (!globalForEgress.__sgtxEgressLedger) globalForEgress.__sgtxEgressLedger = [];
const LEDGER = globalForEgress.__sgtxEgressLedger;
const LEDGER_MAX = 500;

function record(entry: EgressAttempt): void {
  LEDGER.push(entry);
  if (LEDGER.length > LEDGER_MAX) LEDGER.splice(0, LEDGER.length - LEDGER_MAX);
}

export function readEgressLedger(): readonly EgressAttempt[] {
  return LEDGER;
}

// ── L3 gate: live government/identity registries (default DISABLED) ─────────
export function liveRegistriesEnabled(): boolean {
  return process.env.SGTX_ENABLE_LIVE_REGISTRIES === "true";
}

export const LIVE_REGISTRIES_DISABLED_REASON =
  "Live government/identity registry integrations are disabled by default (V21.2.10 §2.2 L3 gate: read-only provider exchange requires a separate source agreement + technical authorization per source; §2.4: live external calls disabled technically, not merely hidden). Set SGTX_ENABLE_LIVE_REGISTRIES=true only with per-source L3 gate evidence.";

/**
 * Guarded outbound fetch — the MVP-10 enforcement + audit point.
 * Every external call wrapped here is classified, policy-checked and
 * recorded in the egress ledger.
 */
export async function guardedFetch(
  url: string,
  init: RequestInit | undefined,
  opts: { purpose: string; egressClass: EgressClass },
): Promise<Response> {
  let host = "unknown";
  try {
    host = new URL(url).host;
  } catch {
    /* keep unknown */
  }

  // L3 gate: official registries are disabled unless the operator set the
  // gate with per-source evidence.
  if (opts.egressClass === "LIVE_OFFICIAL_REGISTRY" && !liveRegistriesEnabled()) {
    record({ at: new Date().toISOString(), host, purpose: opts.purpose, egressClass: opts.egressClass, outcome: "disabled-by-gate" });
    throw new Error(LIVE_REGISTRIES_DISABLED_REASON);
  }

  record({ at: new Date().toISOString(), host, purpose: opts.purpose, egressClass: opts.egressClass, outcome: "allowed" });
  return fetch(url, init);
}
