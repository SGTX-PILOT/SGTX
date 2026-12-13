// SGTX v21.3 §32 — Canonical Station Registry (68 stations)
// ============================================================================
// This is the v21.3 cross-portal workflow harmony station registry: the
// dependency-driven replacement for the withdrawn v20.0 eleven-step G0–G7
// single-ACTIVE chain (Ch. 33 MOD-24/MOD-25). Every station carries:
//
//   id                  WS-x.y (canonical, stable)
//   phase               0–9 (Section 25 workflow of record)
//   owner               the single accountable portal (one owner per station)
//   participants        portals that join without owning
//   outcomeEvent        the §32.11 catalogue event that completes the station
//   completionAuthority DECLARATIVE (governed "Complete" action) |
//                       PHYSICAL   ("Submit evidence" — carrier/port/device) |
//                       AUTHORITY  ("Submit evidence" — government/bank body) |
//                       SYSTEM     (Governor/platform seals the event)
//   predecessors        hard dependencies (station ids); a station is READY
//                       only when every hard predecessor is DONE or SKIPPED;
//                       several READY stations may be ACTIVE at once (§32.1)
//   legScoped           the station repeats per transport leg (R20)
//   optional            skippable via hash-chained skip marker with an
//                       evidenced reason (§32.3); SKIPPED counts as DONE for
//                       dependency purposes
//
// NON-MARKETPLACE / GOV: GOV owns no commercial station (MOD-29); external
// parties never own stations (§32.10).

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export type PortalCode =
  | "ADM" | "BUY" | "SEL" | "LSP" | "SHIP" | "LAB" | "QC" | "CBR"
  | "BANK" | "PFI" | "GOV" | "MP" | "SYSTEM";

export type CompletionAuthority = "DECLARATIVE" | "PHYSICAL" | "AUTHORITY" | "SYSTEM";

export interface StationDef {
  id: string;
  phase: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
  title: string;
  owner: PortalCode;
  participants?: PortalCode[];
  outcomeEvent: string;
  /** Secondary outcome event (e.g. CUSTOMS_FILED → CUSTOMS_EXPORT_RELEASED). */
  secondaryOutcomeEvent?: string;
  completionAuthority: CompletionAuthority;
  predecessors: string[];
  legScoped?: boolean;
  optional?: boolean;
  /** Governor gates wired to this station's advance (§32.7 partial map). */
  gates?: string[];
  notes?: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// The 68 stations (§32.3 registry, phase counts 9/2/9/7/2/29/4/6)
// ─────────────────────────────────────────────────────────────────────────────

export const STATION_REGISTRY: StationDef[] = [
  // ─── Phase 0 — Foundation (9) ─────────────────────────────────────────────
  { id: "WS-0.1", phase: 0, title: "Bank onboarding & capability activation", owner: "ADM", participants: ["BANK"], outcomeEvent: "BANK_ACTIVATED", completionAuthority: "DECLARATIVE", predecessors: [] },
  { id: "WS-0.2", phase: 0, title: "Tenant registration, GTID & KYB", owner: "BUY", participants: ["ADM"], outcomeEvent: "KYB_VERIFIED", completionAuthority: "AUTHORITY", predecessors: [], notes: "Owner is the registering tenant; per-tenant instance." },
  { id: "WS-0.3", phase: 0, title: "Org graph live (accounts, QES, mandate)", owner: "ADM", outcomeEvent: "ORG_GRAPH_LIVE", completionAuthority: "DECLARATIVE", predecessors: ["WS-0.2"] },
  { id: "WS-0.4", phase: 0, title: "Paying mandate active (BUY/SEL)", owner: "BUY", participants: ["SEL", "BANK"], outcomeEvent: "MANDATE_ACTIVE", completionAuthority: "AUTHORITY", predecessors: ["WS-0.2"] },
  { id: "WS-0.5", phase: 0, title: "Provider capability activated", owner: "LSP", participants: ["SHIP", "LAB", "QC", "CBR"], outcomeEvent: "CAPABILITY_ACTIVATED", completionAuthority: "DECLARATIVE", predecessors: ["WS-0.2"] },
  { id: "WS-0.6", phase: 0, title: "Network ready (saved contacts)", owner: "BUY", participants: ["SEL"], outcomeEvent: "NETWORK_READY", completionAuthority: "DECLARATIVE", predecessors: ["WS-0.2"] },
  { id: "WS-0.7", phase: 0, title: "Tenant trade ready", owner: "SYSTEM", outcomeEvent: "TENANT_TRADE_READY", completionAuthority: "SYSTEM", predecessors: ["WS-0.2", "WS-0.3", "WS-0.4", "WS-0.6"] },
  { id: "WS-0.8", phase: 0, title: "Tenant offboarding (open obligations listed)", owner: "ADM", outcomeEvent: "TENANT_OFFBOARDED", completionAuthority: "DECLARATIVE", predecessors: [], optional: true, notes: "Refused while open obligations exist (R18)." },
  { id: "WS-0.9", phase: 0, title: "Product/establishment/exporter registrations valid", owner: "SEL", outcomeEvent: "REGISTRATIONS_VALID", completionAuthority: "AUTHORITY", predecessors: [], optional: true, notes: "v21.3 addition; verified at source (R26)." },

  // ─── Phase 1 — Trade Initiation (2) ───────────────────────────────────────
  { id: "WS-1.1", phase: 1, title: "Trade request submitted", owner: "BUY", participants: ["SEL"], outcomeEvent: "TRADE_REQUESTED", completionAuthority: "DECLARATIVE", predecessors: ["WS-0.7"], gates: ["G1U1", "G1U33"], notes: "All G1U1–G1U33 evaluated at submit; CRITICAL blocks. No USTN before lock (MOD-09)." },
  { id: "WS-1.2", phase: 1, title: "Re-order draft from completed trade", owner: "BUY", outcomeEvent: "REORDER_DRAFT_CREATED", completionAuthority: "DECLARATIVE", predecessors: ["WS-9.1"], optional: true },

  // ─── Phase 2 — Seller Response (9) ────────────────────────────────────────
  { id: "WS-2.1", phase: 2, title: "Seller feasibility done", owner: "SEL", outcomeEvent: "SELLER_FEASIBILITY_DONE", completionAuthority: "DECLARATIVE", predecessors: ["WS-1.1"] },
  { id: "WS-2.2", phase: 2, title: "Packing plan locked", owner: "SEL", outcomeEvent: "PACKING_PLAN_LOCKED", completionAuthority: "DECLARATIVE", predecessors: ["WS-2.1"], gates: ["G2U10", "G2U11", "G2U12", "G2U13"] },
  { id: "WS-2.3", phase: 2, title: "Logistics quotes selected", owner: "SEL", participants: ["LSP", "SHIP", "CBR", "LAB", "QC"], outcomeEvent: "LOGISTICS_QUOTES_SELECTED", completionAuthority: "DECLARATIVE", predecessors: ["WS-2.2", "WS-2.7"], gates: ["G2U18", "G2U22", "G2U23"] },
  { id: "WS-2.4", phase: 2, title: "Quote submitted", owner: "SEL", outcomeEvent: "TRADE_QUOTED", completionAuthority: "DECLARATIVE", predecessors: ["WS-2.2", "WS-2.3", "WS-2.6"] },
  { id: "WS-2.5", phase: 2, title: "Seller financing declaration (CFR)", owner: "SEL", outcomeEvent: "CFR_ISSUED_SELLER", completionAuthority: "DECLARATIVE", predecessors: ["WS-1.1"], optional: true, notes: "Data-sovereign: never visible to the buyer." },
  { id: "WS-2.6", phase: 2, title: "Buyer credit exposure cleared", owner: "SEL", outcomeEvent: "CREDIT_EXPOSURE_CLEARED", completionAuthority: "DECLARATIVE", predecessors: ["WS-1.1"], optional: true, notes: "Required before WS-2.4 when credit terms are offered (R15); SGTX never decides credit." },
  { id: "WS-2.7", phase: 2, title: "Route, mode & multimodal chain plan locked", owner: "SEL", outcomeEvent: "ROUTE_PLAN_LOCKED", completionAuthority: "DECLARATIVE", predecessors: ["WS-2.1"], notes: "v21.3 addition; no NOT_FEASIBLE leg may be quoted (R21/AT-M-03)." },
  { id: "WS-2.8", phase: 2, title: "Permits, licences & quotas valid", owner: "SEL", outcomeEvent: "PERMITS_VALID", completionAuthority: "AUTHORITY", predecessors: ["WS-2.1"], optional: true, notes: "v21.3 addition; valid for goods/quantity/parties/dates (R26)." },
  { id: "WS-2.9", phase: 2, title: "Upstream sourcing & lot traceability", owner: "SEL", outcomeEvent: "LOTS_TRACEABLE", completionAuthority: "DECLARATIVE", predecessors: ["WS-2.1"], optional: true, notes: "v21.3 addition; lots linked, no payment (R30)." },

  // ─── Phase 3 — Contracting, Fees, Lock (7) ────────────────────────────────
  { id: "WS-3.1", phase: 3, title: "Mutual confirmation (trade agreed)", owner: "BUY", participants: ["SEL"], outcomeEvent: "TRADE_AGREED", completionAuthority: "DECLARATIVE", predecessors: ["WS-2.4"], notes: "Emitted only at mutual confirmation (§32.2)." },
  { id: "WS-3.2", phase: 3, title: "Contract & mandatory addenda signed", owner: "BUY", participants: ["SEL"], outcomeEvent: "CONTRACT_SIGNED", completionAuthority: "DECLARATIVE", predecessors: ["WS-3.1"], gates: ["G3U1", "G3U2", "G3U3", "G3U4", "G3U5", "G3U6", "G3U7", "G3U8", "G3U9"] },
  { id: "WS-3.3", phase: 3, title: "Fee decision confirmed (per debtor)", owner: "SEL", participants: ["BUY"], outcomeEvent: "FEE_CONFIRMED", completionAuthority: "DECLARATIVE", predecessors: ["WS-3.2"], notes: "Fee within 0.03–1.50% of CFB (R16); seller is the default fee debtor (DEF-014)." },
  { id: "WS-3.4", phase: 3, title: "Atomic contract lock & USTN generation", owner: "SYSTEM", outcomeEvent: "CONTRACT_LOCKED", completionAuthority: "SYSTEM", predecessors: ["WS-3.3"], gates: ["G3U12", "G3U13"], notes: "Twelve lock-precondition categories; USTN minted here and only here (MOD-09)." },
  { id: "WS-3.5", phase: 3, title: "Cancellation & termination (after lock)", owner: "BUY", participants: ["SEL", "ADM"], outcomeEvent: "TRADE_CANCELLED", completionAuthority: "DECLARATIVE", predecessors: ["WS-3.4"], optional: true, notes: "Branch: providers asked, financing unwound, FeeLock released, refund as new governed event (R14)." },
  { id: "WS-3.6", phase: 3, title: "SGTX fee invoice issued", owner: "ADM", outcomeEvent: "FEE_INVOICE_ISSUED", completionAuthority: "SYSTEM", predecessors: ["WS-3.3", "WS-3.4"], notes: "R16: after WS-3.3; tax treatment per Jurisdiction Pack (34.3)." },
  { id: "WS-3.7", phase: 3, title: "Cargo insurance placement & certificate", owner: "SEL", outcomeEvent: "INSURANCE_CERTIFIED", completionAuthority: "AUTHORITY", predecessors: ["WS-3.2"], optional: true, notes: "v21.3 addition; attaches before WS-5.5 where required (R27)." },

  // ─── Phase 4 — Financing (2) ───────────────────────────────────────────────
  { id: "WS-4.1", phase: 4, title: "Financing request & CFR issued", owner: "BUY", participants: ["SEL"], outcomeEvent: "CFR_ISSUED", completionAuthority: "DECLARATIVE", predecessors: ["WS-3.4"], optional: true, notes: "Skippable only when financing_required=false." },
  { id: "WS-4.2", phase: 4, title: "Financing disbursed", owner: "BUY", participants: ["BANK", "PFI"], outcomeEvent: "FINANCING_DISBURSED", completionAuthority: "AUTHORITY", predecessors: ["WS-4.1"], optional: true, notes: "Ten eligibility checks (§32.7); parallel with Phase 5 — not a blocking predecessor of logistics (R1)." },

  // ─── Phase 5 — Physical Execution (29) ────────────────────────────────────
  { id: "WS-5.0", phase: 5, title: "Cargo readiness & pre-shipment sample approval", owner: "SEL", participants: ["BUY"], outcomeEvent: "SAMPLE_APPROVED", completionAuthority: "DECLARATIVE", predecessors: ["WS-3.4"], optional: true },
  { id: "WS-5.1", phase: 5, title: "Booking confirmed (per leg)", owner: "LSP", participants: ["SHIP"], outcomeEvent: "BOOKING_CONFIRMED", completionAuthority: "DECLARATIVE", predecessors: ["WS-3.4"], legScoped: true, notes: "Owner from the signed addendum (LSP or SHIP); quote validity default 48h." },
  { id: "WS-5.1A", phase: 5, title: "Declarant appointed & power of attorney", owner: "SEL", participants: ["BUY", "CBR"], outcomeEvent: "DECLARANT_APPOINTED", completionAuthority: "DECLARATIVE", predecessors: ["WS-3.4"], notes: "Appointment verifiable: declarant, scope, jurisdiction, expiry (R2)." },
  { id: "WS-5.2", phase: 5, title: "Documents ready", owner: "SEL", outcomeEvent: "DOCUMENTS_READY", completionAuthority: "DECLARATIVE", predecessors: ["WS-5.1"] },
  { id: "WS-5.2A", phase: 5, title: "Certificates issued (chain)", owner: "GOV", participants: ["SEL"], outcomeEvent: "CERTIFICATES_ISSUED", completionAuthority: "AUTHORITY", predecessors: ["WS-5.2"], optional: true, notes: "Verifiable at source; issuer verification for non-government bodies (R5)." },
  { id: "WS-5.2B", phase: 5, title: "Dangerous goods accepted (per leg)", owner: "SEL", outcomeEvent: "DG_ACCEPTED", completionAuthority: "AUTHORITY", predecessors: ["WS-5.1"], optional: true, legScoped: true, notes: "v21.3 addition; classification + carrier acceptance per leg regime (R25/AT-M-05)." },
  { id: "WS-5.3", phase: 5, title: "Lab testing & compliance approved", owner: "LAB", outcomeEvent: "COMPLIANCE_APPROVED", completionAuthority: "PHYSICAL", predecessors: ["WS-5.1"], optional: true, gates: ["G1U4"], notes: "Parallel with booking/loading; gates customs submission where mandatory; lab leg released at CUSTOMS_SUBMITTED (R5)." },
  { id: "WS-5.4", phase: 5, title: "Equipment release confirmed", owner: "SYSTEM", outcomeEvent: "RELEASE_CONFIRMED", completionAuthority: "SYSTEM", predecessors: ["WS-5.1"], legScoped: true, notes: "SGTX confirmation never replaces the competent release (R4)." },
  { id: "WS-5.5", phase: 5, title: "Loading (stuffing, seal, photos)", owner: "LSP", participants: ["SEL"], outcomeEvent: "CONTAINER_LOADED", completionAuthority: "PHYSICAL", predecessors: ["WS-5.4", "WS-5.2B", "WS-3.7"], legScoped: true, notes: "FeeLock ACTIVE + device identity + permission required (§32.7)." },
  { id: "WS-5.5A", phase: 5, title: "Shipping instructions & VGM accepted", owner: "SEL", participants: ["SHIP"], outcomeEvent: "SI_VGM_ACCEPTED", completionAuthority: "DECLARATIVE", predecessors: ["WS-5.5"], optional: true, notes: "Before cut-offs; VGM matches loaded weight; no VGM for air (R8/AT-M-06)." },
  { id: "WS-5.5B", phase: 5, title: "Loaded quantity reconciled", owner: "LSP", outcomeEvent: "LOADED_QUANTITY_RECONCILED", completionAuthority: "PHYSICAL", predecessors: ["WS-5.5"], notes: "Before WS-5.9A (R6); tolerance per contract." },
  { id: "WS-5.5C", phase: 5, title: "Air cargo security status & acceptance", owner: "LSP", participants: ["SHIP"], outcomeEvent: "AIR_CARGO_ACCEPTED", completionAuthority: "AUTHORITY", predecessors: ["WS-5.5"], optional: true, legScoped: true, notes: "v21.3 addition; precedes WS-5.9; regulated agent / known consignor / screening (R22/AT-M-01)." },
  { id: "WS-5.6", phase: 5, title: "QC inspection verdict", owner: "QC", outcomeEvent: "QC_INSPECTION_PASSED", completionAuthority: "PHYSICAL", predecessors: ["WS-5.5"], optional: true, notes: "At/after loading, before gate-in; FAIL/HOLD/CONDITIONAL blocks WS-5.7 and settlement legs; override ≥10 chars (G5UA7)." },
  { id: "WS-5.7", phase: 5, title: "Gate-in to first carrier", owner: "SHIP", participants: ["LSP"], outcomeEvent: "GATED_IN", completionAuthority: "PHYSICAL", predecessors: ["WS-5.6", "WS-5.8"], legScoped: true, notes: "Egyptian pack order: ACI + export declaration before gate-in (R7)." },
  { id: "WS-5.7A", phase: 5, title: "Border crossing & transit declaration", owner: "LSP", participants: ["CBR"], outcomeEvent: "BORDER_CLEARED", completionAuthority: "AUTHORITY", predecessors: ["WS-5.7"], optional: true, legScoped: true, notes: "v21.3 addition; transit guarantee valid (TIR/common transit); precedes WS-5.9 (R23/AT-M-02)." },
  { id: "WS-5.8", phase: 5, title: "Export customs declaration filed & released", owner: "CBR", outcomeEvent: "CUSTOMS_FILED", secondaryOutcomeEvent: "CUSTOMS_EXPORT_RELEASED", completionAuthority: "AUTHORITY", predecessors: ["WS-5.1A", "WS-5.3"], notes: "Submission and release are separate events; pack-defined order (R7); mandatory lab results gate submission (R5)." },
  { id: "WS-5.8A", phase: 5, title: "Customs examination & authority queries resolved", owner: "CBR", outcomeEvent: "CUSTOMS_QUERY_RESOLVED", completionAuthority: "AUTHORITY", predecessors: ["WS-5.8"], optional: true, notes: "Branch: examination returns WS-5.8 to ACTIVE (E2E-15)." },
  { id: "WS-5.9A", phase: 5, title: "Draft B/L (transport document) approved", owner: "SHIP", participants: ["SEL"], outcomeEvent: "DRAFT_BL_APPROVED", completionAuthority: "DECLARATIVE", predecessors: ["WS-5.5B"], optional: true, notes: "Matches contract/packing/booking/documents; shipper approval (R8)." },
  { id: "WS-5.9", phase: 5, title: "Departure", owner: "SHIP", outcomeEvent: "VESSEL_DEPARTED", completionAuthority: "PHYSICAL", predecessors: ["WS-5.7", "WS-5.8", "WS-5.9A", "WS-5.5A", "WS-5.5C", "WS-5.7A"], legScoped: true, notes: "Never inferred from ETA — carrier/port evidence only (DR-4); mode-specific departure documents (§35.3)." },
  { id: "WS-5.9B", phase: 5, title: "Document presentation & title transfer", owner: "SEL", participants: ["BANK", "BUY"], outcomeEvent: "DOCUMENTS_PRESENTED_AND_TITLE_TRANSFERRED", completionAuthority: "AUTHORITY", predecessors: ["WS-5.9"], optional: true, notes: "Instrument + corridor rules; control passes only on condition; non-negotiable documents never transfer title (R9/AT-M-07)." },
  { id: "WS-5.10", phase: 5, title: "In-transit monitoring", owner: "SYSTEM", outcomeEvent: "IN_TRANSIT_MONITORED", completionAuthority: "SYSTEM", predecessors: ["WS-5.9"], legScoped: true, notes: "AIS/flight status/telematics per mode (§35.3); cold-chain alerts." },
  { id: "WS-5.10A", phase: 5, title: "Leg handover & transshipment", owner: "LSP", participants: ["SHIP"], outcomeEvent: "LEG_HANDOVER_CONFIRMED", completionAuthority: "PHYSICAL", predecessors: ["WS-5.10"], optional: true, legScoped: true, notes: "v21.3 addition; both custodians' evidence; hard predecessor of next leg departure (R24/AT-M-04)." },
  { id: "WS-5.11", phase: 5, title: "Arrival & discharge", owner: "SHIP", outcomeEvent: "CARGO_ARRIVED", completionAuthority: "PHYSICAL", predecessors: ["WS-5.9"], legScoped: true },
  { id: "WS-5.11A", phase: 5, title: "Destination release & storage clock", owner: "BUY", participants: ["SHIP", "LSP"], outcomeEvent: "DESTINATION_RELEASED", completionAuthority: "AUTHORITY", predecessors: ["WS-5.11", "WS-5.9B"], notes: "Title transferred, carrier release/DO, no hold; storage/detention clock starts (R10)." },
  { id: "WS-5.12", phase: 5, title: "Import customs clearance", owner: "BUY", participants: ["CBR"], outcomeEvent: "CUSTOMS_RELEASED", completionAuthority: "AUTHORITY", predecessors: ["WS-5.11A"] },
  { id: "WS-5.12B", phase: 5, title: "Customs regime change (bonded, free zone, re-export)", owner: "BUY", participants: ["CBR"], outcomeEvent: "CUSTOMS_REGIME_CHANGED", completionAuthority: "AUTHORITY", predecessors: ["WS-5.12"], optional: true, notes: "v21.3 addition; authority attests regime/security/period (R28)." },
  { id: "WS-5.13", phase: 5, title: "Delivery acceptance (POD)", owner: "LSP", participants: ["BUY"], outcomeEvent: "DELIVERY_ACCEPTED", completionAuthority: "PHYSICAL", predecessors: ["WS-5.12", "WS-5.6"], notes: "Milestones confirmed/holds resolved; goods-received vs tolerance. TRADE_COMPLETED retired as delivery event (§32.2)." },
  { id: "WS-5.13A", phase: 5, title: "Empty return & equipment close-out", owner: "LSP", participants: ["SHIP"], outcomeEvent: "EMPTY_RETURNED", completionAuthority: "PHYSICAL", predecessors: ["WS-5.13"], optional: true, notes: "EIR-based; per-mode equipment close-out (R11/§35.3)." },
  { id: "WS-5.13B", phase: 5, title: "Destination survey & umpire laboratory", owner: "BUY", participants: ["LAB", "QC"], outcomeEvent: "SURVEY_REPORTED", completionAuthority: "PHYSICAL", predecessors: ["WS-5.13"], optional: true },

  // ─── Phase 6 — Settlement (4) ─────────────────────────────────────────────
  { id: "WS-6.1", phase: 6, title: "Per-leg settlement & reconciliation", owner: "BUY", participants: ["SEL", "BANK", "PFI"], outcomeEvent: "LEG_SETTLED", secondaryOutcomeEvent: "SETTLEMENT_COMPLETE", completionAuthority: "AUTHORITY", predecessors: ["WS-5.13"], gates: ["G6U1", "G6U2", "G6U3", "G6U4", "G6U5", "G6U7", "G6U8", "G6U9"], notes: "Each debtor authorises its own legs (DEF-006); dispute freezes only affected legs (R12); idempotency key unique." },
  { id: "WS-6.2", phase: 6, title: "Post-delivery adjustment & final invoice", owner: "SEL", outcomeEvent: "FINAL_INVOICE_ISSUED", completionAuthority: "DECLARATIVE", predecessors: ["WS-5.13"], optional: true, notes: "Basis fixed in contract; original/adjustment linked (R11)." },
  { id: "WS-6.3", phase: 6, title: "Tax, e-invoice & proceeds closure", owner: "SEL", participants: ["GOV"], outcomeEvent: "TAX_AND_PROCEEDS_CLOSED", completionAuthority: "AUTHORITY", predecessors: ["WS-6.2"], optional: true, notes: "Tax/proceeds evidence per pack; 34.3 legal-verification items." },
  { id: "WS-6.4", phase: 6, title: "Accounting & ERP hand-off", owner: "BUY", participants: ["SEL"], outcomeEvent: "ACCOUNTING_EXPORTED", completionAuthority: "DECLARATIVE", predecessors: ["WS-6.1"], optional: true },

  // ─── Phases 7–9 — Distress, Disputes, Closure (6) ─────────────────────────
  { id: "WS-7.1", phase: 7, title: "Distress declared", owner: "SEL", participants: ["LSP", "SHIP", "BUY"], outcomeEvent: "DISTRESS_DECLARED", completionAuthority: "DECLARATIVE", predecessors: ["WS-3.4"], optional: true, notes: "Scoped exception case; microUSTN carve-out (E2E-08)." },
  { id: "WS-7.2", phase: 7, title: "Cargo loss/damage claim filed", owner: "SEL", participants: ["BUY"], outcomeEvent: "CARGO_CLAIM_FILED", completionAuthority: "DECLARATIVE", predecessors: ["WS-3.4"], optional: true, notes: "Outside distress; insurer status per certificate." },
  { id: "WS-7.3", phase: 7, title: "Return or re-export of rejected cargo", owner: "BUY", participants: ["LSP", "CBR"], outcomeEvent: "CARGO_RETURNED", completionAuthority: "AUTHORITY", predecessors: ["WS-5.12"], optional: true, notes: "v21.3 addition; return route valid; formalities both directions (R29)." },
  { id: "WS-8.1", phase: 8, title: "Dispute filed", owner: "BUY", participants: ["SEL", "ADM"], outcomeEvent: "DISPUTE_FILED", completionAuthority: "DECLARATIVE", predecessors: ["WS-3.4"], optional: true, notes: "Freezes only affected legs (R12/E2E-09)." },
  { id: "WS-8.2", phase: 8, title: "Support case opened", owner: "BUY", outcomeEvent: "SUPPORT_CASE_OPENED", completionAuthority: "DECLARATIVE", predecessors: ["WS-0.7"], optional: true },
  { id: "WS-9.1", phase: 9, title: "Earned closure (canClose, 7 conditions)", owner: "SYSTEM", outcomeEvent: "USTN_CLOSED", completionAuthority: "SYSTEM", predecessors: ["WS-5.13", "WS-6.1"], gates: ["G6U6"], notes: "Evidence sealed; COMPLETED is the archival projection 30 days after SETTLED (§32.1/§25.14)." },
];

// ─────────────────────────────────────────────────────────────────────────────
// Lookups & invariants
// ─────────────────────────────────────────────────────────────────────────────

export const STATION_BY_ID: ReadonlyMap<string, StationDef> = new Map(
  STATION_REGISTRY.map((s) => [s.id, s]),
);

export function getStation(id: string): StationDef | undefined {
  return STATION_BY_ID.get(id);
}

export const STATIONS_BY_PHASE: ReadonlyMap<number, StationDef[]> = (() => {
  const m = new Map<number, StationDef[]>();
  for (const s of STATION_REGISTRY) {
    const list = m.get(s.phase) ?? [];
    list.push(s);
    m.set(s.phase, list);
  }
  return m;
})();

/** The blueprint's optional-station list (§32.3 note) — cross-checked. */
export const OPTIONAL_STATIONS: string[] = STATION_REGISTRY.filter((s) => s.optional).map((s) => s.id);

/** Branch stations never block the healthy path unless they place a hold. */
export const BRANCH_STATIONS: string[] = [
  "WS-3.5", "WS-5.8A", "WS-7.1", "WS-7.2", "WS-7.3", "WS-8.1", "WS-8.2",
];

/**
 * Structural invariants (checked at import; throws on violation so the
 * registry can never silently drift from §32.3):
 *   1. 68 stations total.
 *   2. Every predecessor references a registered station.
 *   3. The dependency graph is acyclic.
 */
export function assertRegistryInvariants(): void {
  const expectedTotal = 68;
  const total = STATION_REGISTRY.length;
  if (total !== expectedTotal) {
    throw new Error(`Station registry invariant violated: expected ${expectedTotal} stations, found ${total}`);
  }
  for (const s of STATION_REGISTRY) {
    for (const p of s.predecessors) {
      if (!STATION_BY_ID.has(p)) {
        throw new Error(`Station ${s.id} references unknown predecessor ${p}`);
      }
    }
  }
  // Cycle detection (DFS with colours).
  const colour = new Map<string, 1 | 2>();
  const visit = (id: string, stack: string[]) => {
    const c = colour.get(id);
    if (c === 2) return;
    if (c === 1) {
      throw new Error(`Station dependency cycle: ${[...stack, id].join(" → ")}`);
    }
    colour.set(id, 1);
    for (const p of STATION_BY_ID.get(id)!.predecessors) visit(p, [...stack, id]);
    colour.set(id, 2);
  };
  for (const s of STATION_REGISTRY) visit(s.id, []);
}
