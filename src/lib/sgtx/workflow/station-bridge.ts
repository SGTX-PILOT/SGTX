// SGTX v21.3 §32.2 — Station ↔ legacy-chain bridge
// ============================================================================
// The v20.0 eleven-step chain is RETAINED AS A PRESENTATION INDEX mapped
// onto stations (§32.2: "the bar is retained as a presentation and is
// rebuilt on stations"). This bridge lets the governed advance endpoint
// accept station ids (WS-x.y) alongside legacy chain step ids (G0_REQUEST…),
// reusing the existing authorization matrix, idempotency and notification
// plumbing while emitting the station's §32.11 catalogue outcome event.

import { getStation, type StationDef, type PortalCode } from "@/lib/sgtx/stations/registry";
import { eventCompletesStation } from "@/lib/sgtx/stations/events";
import type { WorkflowStep, WorkflowPortalId } from "@/lib/sgtx/cross-portal-workflow";
import { WORKFLOW_CHAIN, getStepById } from "@/lib/sgtx/cross-portal-workflow";

/** Station owner code → workflow portal id. */
export const STATION_OWNER_TO_PORTAL: Record<PortalCode, WorkflowPortalId | null> = {
  ADM: "admin",
  BUY: "trader-buyer",
  SEL: "trader-seller",
  LSP: "lsp",
  SHIP: "ship",
  LAB: "lab",
  QC: "qc",
  CBR: "cbr",
  BANK: "bank",
  PFI: "bank", // PFI participants route through the bank portal family
  GOV: "gov",
  MP: "marketplace-partner",
  SYSTEM: null, // sealed by the Governor — never advanced by a portal call
};

/** §32.2 conversion table: station → legacy chain step for authorization. */
const STATION_TO_CHAIN_STEP: Record<string, string> = {
  "WS-1.1": "G0_REQUEST",      // TRADE_REQUESTED
  "WS-3.1": "G1_RESPONSE",     // TRADE_AGREED (mutual confirmation)
  "WS-3.4": "G2_CONTRACT",     // CONTRACT_LOCKED (atomic lock + USTN)
  "WS-4.2": "G2B_FINANCING",   // FINANCING_DISBURSED (financing family)
  "WS-5.1": "G3_LOGISTICS",    // BOOKING_CONFIRMED
  "WS-5.3": "G4_LAB",          // COMPLIANCE_APPROVED
  "WS-5.6": "G4B_QC",          // QC_INSPECTION_PASSED
  "WS-5.8": "G4_CUSTOMS",      // CUSTOMS_FILED
  "WS-5.9": "G5_EXECUTION",    // VESSEL_DEPARTED
  "WS-5.12": "G6_CLEARANCE",   // CUSTOMS_RELEASED
  "WS-5.13": "G7_DELIVERY",    // DELIVERY_ACCEPTED
};

/**
 * Reverse map (legacy chain step → station) for §32.5 hand-off emission:
 * a legacy-chain advance still completes a §32.3 station, so successors are
 * derived from the station registry either way.
 */
export const CHAIN_STEP_TO_STATION: Record<string, string> = Object.fromEntries(
  Object.entries(STATION_TO_CHAIN_STEP).map(([station, chain]) => [chain, station]),
);

export interface StationAdvanceResolution {
  station: StationDef;
  /** Legacy chain step whose authorization matrix applies (§32.2 mapping). */
  chainStep: WorkflowStep | null;
  /** The workflow portal id that owns the station. */
  ownerPortalId: WorkflowPortalId | null;
  /** The §32.11 catalogue event that completes the station. */
  outcomeEvent: string;
}

/**
 * Resolve a station id (WS-x.y) for the advance endpoint. Returns null when
 * the id is not a station. SYSTEM stations can never be advanced by a portal
 * call (the Governor seals them); the caller receives an explicit error.
 */
export function resolveStationForAdvance(stepId: string): StationAdvanceResolution | { error: string } | null {
  if (!stepId.startsWith("WS-")) return null; // legacy chain step — not a station
  const station = getStation(stepId);
  if (!station) return { error: `Unknown station: ${stepId}` };
  if (station.completionAuthority === "SYSTEM") {
    return { error: `Station ${stepId} is sealed by the Governor/platform (SYSTEM) — it cannot be advanced by a portal call.` };
  }
  const chainStepId = STATION_TO_CHAIN_STEP[station.id];
  const chainStep = chainStepId ? getStepById(chainStepId) ?? null : null;
  const ownerPortalId = STATION_OWNER_TO_PORTAL[station.owner];
  if (!ownerPortalId) {
    return { error: `Station ${stepId} has no portal owner mapping.` };
  }
  return {
    station,
    chainStep,
    ownerPortalId,
    outcomeEvent: station.outcomeEvent,
  };
}

/** §32.11: verify an event is the registered outcome of the station. */
export function stationAcceptsEvent(stationId: string, eventName: string): boolean {
  return eventCompletesStation(eventName, stationId);
}

/** The full legacy chain (presentation index). */
export function legacyChain(): WorkflowStep[] {
  return WORKFLOW_CHAIN;
}
