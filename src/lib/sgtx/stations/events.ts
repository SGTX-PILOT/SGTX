// SGTX v21.3 §32.11 — Station Outcome Event Catalogue
// ============================================================================
// "A dashboard may show an event only if it appears here; a station may not
// be completed by any event not listed here for it. Events marked System are
// produced by the Governor or the platform, never by a user."
//
// This catalogue registers the ~52 station outcome events that were absent
// from the v20.0 event spine (§32.11 / DEF-019: "20 station outcome events
// were produced by no dashboard and 27 consumed by none"). Producers and
// receivers use portal codes; ALL means every portal; ALL_READ means every
// portal may read the event on the trade timeline.

import { STATION_REGISTRY, type PortalCode } from "./registry";

export interface StationEventDef {
  /** Canonical event name (upper snake case). */
  event: string;
  /** Producing station (WS id). */
  station: string;
  /** Who produces the event (System = Governor/platform, never a user). */
  producedBy: PortalCode | "SYSTEM";
  /** Which portals receive the hand-off / may consume the event. */
  receivedBy: PortalCode[] | "ALL";
  /** Secondary release event for the same station, if any. */
  secondaryEvent?: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Producer/receiver routing per §32.11 (derived from the station registry
// owner + participants, with the catalogue's explicit overrides).
// ─────────────────────────────────────────────────────────────────────────────

const RECEIVER_OVERRIDES: Record<string, PortalCode[] | "ALL"> = {
  "TENANT_TRADE_READY": "ALL",     // incl. MP
  "CONTRACT_LOCKED": "ALL",        // System → all portals
  "USTN_CLOSED": "ALL",            // System → all portals
  "LEG_SETTLED": "ALL",            // incl. ADM
  "SETTLEMENT_COMPLETE": "ALL",
  "FEE_INVOICE_ISSUED": ["BUY", "SEL", "ADM"],
  "CFR_ISSUED_SELLER": ["SEL"],    // data sovereignty — buyer never sees it
  "CREDIT_EXPOSURE_CLEARED": ["SEL", "BUY"],
  "SAMPLE_APPROVED": ["SEL", "BUY"],
  "DG_ACCEPTED": ["SEL", "LSP", "SHIP"],
  "AIR_CARGO_ACCEPTED": ["LSP", "SHIP", "SEL"],
  "BORDER_CLEARED": ["LSP", "CBR", "SEL", "BUY"],
  "CUSTOMS_QUERY_RESOLVED": ["CBR", "BUY", "SEL"],
  "DRAFT_BL_APPROVED": ["SHIP", "SEL", "BUY"],
  "DOCUMENTS_PRESENTED_AND_TITLE_TRANSFERRED": ["SEL", "BANK", "BUY"],
  "LEG_HANDOVER_CONFIRMED": ["LSP", "SHIP", "BUY", "SEL"],
  "DESTINATION_RELEASED": ["BUY", "SHIP", "LSP", "SEL"],
  "CUSTOMS_REGIME_CHANGED": ["BUY", "CBR", "GOV"],
  "EMPTY_RETURNED": ["LSP", "SHIP"],
  "SURVEY_REPORTED": ["BUY", "LAB", "QC", "SEL"],
  "TAX_AND_PROCEEDS_CLOSED": ["SEL", "GOV"],
  "ACCOUNTING_EXPORTED": ["BUY", "SEL"],
  "CARGO_CLAIM_FILED": ["SEL", "BUY", "ADM"],
  "CARGO_RETURNED": ["BUY", "LSP", "CBR", "SEL"],
  "SUPPORT_CASE_OPENED": ["BUY", "ADM"],
  "TENANT_OFFBOARDED": ["ADM"],
  "REORDER_DRAFT_CREATED": ["BUY"],
};

export const STATION_EVENT_CATALOGUE: StationEventDef[] = STATION_REGISTRY.map((s) => {
  const producedBy: PortalCode | "SYSTEM" = s.owner === "SYSTEM" ? "SYSTEM" : s.owner;
  const receivedBy = RECEIVER_OVERRIDES[s.outcomeEvent]
    ?? (s.participants && s.participants.length > 0 ? Array.from(new Set([s.owner, ...s.participants])) : [s.owner]);
  return {
    event: s.outcomeEvent,
    station: s.id,
    producedBy,
    receivedBy,
    secondaryEvent: s.secondaryOutcomeEvent,
  };
});

export const STATION_EVENTS_BY_NAME: ReadonlyMap<string, StationEventDef> = new Map(
  STATION_EVENT_CATALOGUE.map((e) => [e.event, e]),
);

/** The complete set of canonical station outcome event names. */
export const STATION_OUTCOME_EVENTS: string[] = STATION_EVENT_CATALOGUE.flatMap((e) =>
  e.secondaryEvent ? [e.event, e.secondaryEvent] : [e.event],
);

/**
 * §32.11 rule: "a station may not be completed by any event not listed here
 * for it." Returns true when `eventName` is the registered outcome (or
 * secondary outcome) of `stationId`.
 */
export function eventCompletesStation(eventName: string, stationId: string): boolean {
  const def = STATION_EVENTS_BY_NAME.get(eventName);
  return !!def && def.station === stationId;
}

/**
 * §32.11 rule: "A dashboard may show an event only if it appears here."
 * Returns the routing record when the event is catalogue-registered.
 */
export function resolveEventRouting(eventName: string): StationEventDef | undefined {
  return STATION_EVENTS_BY_NAME.get(eventName) ??
    STATION_EVENT_CATALOGUE.find((e) => e.secondaryEvent === eventName);
}
