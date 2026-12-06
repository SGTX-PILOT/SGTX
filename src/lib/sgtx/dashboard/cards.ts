// SGTX v21.3 §31 — Dashboard Card Contract Registry (169 cards)
// ============================================================================
// Implements the §31.2 card contract for every portal dashboard (§31.4–31.15):
// "Every card declares: ID, title, definition (the exact formula or filter),
//  source of truth, scope, refresh rule, drill-down target, empty state,
//  error state and accessibility text. A card without a definition is not
//  accepted."
//
// DR-1 (One dashboard per portal): each portal has exactly one dashboard —
// its Command Center tab — with its OWN card set. A dashboard is never a
// shared template with relabelled titles. The per-portal counts are locked to
// the blueprint (§31.4–§31.15):
//
//   BUY 17 · SEL 22 · LSP 17 · SHIP 16 · LAB 11 · QC 10 · CBR 16
//   BANK 14 · PFI 9 · GOV 16 · ADM 14 · MP 7   (total 169)
//
// DR-3 (Non-marketplace): no card ranks, scores, recommends or discovers a
// counterparty. Cards that could tempt a composite carry `nonMarketplace`
// markers restating the neutral-sort rule.
//
// DR-8 (Refresh): every card updates on events with a 30-second polling
// fallback and shows an as-of timestamp.
//
// DR-10 (Accessibility): every card declares a text alternative; colour is
// never the sole carrier of meaning.
//
// Import-time invariants (AT-D-G1 / AT-D-G2 class):
//   1. Card IDs are globally unique across portals.
//   2. Per-portal card counts match the §31.4–31.15 tables exactly.
//   3. Card IDs are sequential per portal (BUY-01…BUY-17 etc.).
//   4. No card title contains a marketplace verb (rank/score/recommend/match)
//      for counterparties (DR-3 / AT-D-G4).
//   5. Every station reference (WS-x.y) resolves in the §32.3 registry
//      (assertCardStationLinks — called by consumers to avoid cycles).

import type { PortalCode } from "@/lib/sgtx/stations/registry";

export type DashboardPortalId =
  | "trader-buyer" | "trader-seller" | "lsp" | "ship" | "lab" | "qc" | "cbr"
  | "bank" | "pfi" | "gov" | "admin" | "marketplace-partner";

/** §32.8 data-object keys this card may read (visibility-matrix binding). */
export type VisibilityObjectKey =
  | "request_commercial_terms" | "seller_cost_margin"
  | "buyer_financing_declaration" | "seller_financing_declaration"
  | "financing_bids_credit_intelligence" | "logistics_quotes" | "packing_plan"
  | "laboratory_requests_results" | "qc_reports_verdicts"
  | "customs_declarations_correspondence" | "booking_bl_ebl_release"
  | "milestones" | "payment_legs_bank_evidence" | "fee_decision_feelock"
  | "disputes_evidence_packages" | "trust_reputation" | "audit_trail_loom"
  | "credit_exposure_cover" | "destination_survey_umpire"
  | "cancellation_termination_records" | "sgtx_fee_invoice_statement"
  | "partner_leads_keys_webhooks";

export interface DashboardCardDef {
  /** Blueprint card ID (BUY-01 … MP-07) — globally unique (AT-D-G1). */
  id: string;
  portal: DashboardPortalId;
  title: string;
  /** The exact formula or filter (§31.2 definition column). */
  definition: string;
  /** Source of truth (§31.2 source column). */
  source: string;
  /** Tenant data scope sentence (DR-2 server-side scope). */
  scope: string;
  /** DR-8: event-driven with 30-second polling fallback + as-of timestamp. */
  refresh: "event+30s";
  /** Drill-down target tab id (must exist in the portal tab registry). */
  drillDownTab: string;
  /** Empty state text (shown when the card has no applicable rows). */
  emptyState: string;
  /** DR-5 fail-closed error state. */
  errorState: string;
  /** DR-10 accessibility text alternative. */
  accessibility: string;
  /** §32.8 data objects the card reads (visibility-matrix binding). */
  visibilityObjects: VisibilityObjectKey[];
  /** §32.3 station references cited by the blueprint for this card. */
  stations?: string[];
  /** DR-3 marker: neutral sort keys, checklist instead of score. */
  nonMarketplace?: boolean;
  /** Card only renders when a condition holds (e.g. financing_required). */
  condition?: string;
}

/** DR-5 standard error text — never a cached value shown as current. */
const UNAVAILABLE = "Unavailable — showing last verified time; a stale value is never shown as current (DR-5).";

function card(def: Omit<DashboardCardDef, "refresh" | "errorState"> & { errorState?: string }): DashboardCardDef {
  return { refresh: "event+30s", errorState: UNAVAILABLE, ...def } as DashboardCardDef;
}

// ─────────────────────────────────────────────────────────────────────────────
// §31.4 BUY — Trader Portal, Buyer Mode (17 cards)
// ─────────────────────────────────────────────────────────────────────────────
const BUY_CARDS: DashboardCardDef[] = [
  card({
    id: "BUY-01", portal: "trader-buyer", title: "Trades by station",
    definition: "Count of the buyer's requests and trades grouped by Section 32 phase and station status (READY, ACTIVE, BLOCKED, DONE).",
    source: "Trade, station registry", scope: "The tenant's own requests and trades.",
    drillDownTab: "active-trades", emptyState: "No trades yet — start one from New Trade Request.",
    accessibility: "Counts of your trades grouped by workflow phase and station status.", visibilityObjects: ["request_commercial_terms"], nonMarketplace: true,
  }),
  card({
    id: "BUY-02", portal: "trader-buyer", title: "Awaiting my action",
    definition: "Items where the buyer owns a READY station: quote review, clarification replies, counter responses, mutual confirmation, signing, delivery acceptance. Sorted by deadline.",
    source: "Smart Inbox", scope: "The tenant's own Smart Inbox items.",
    drillDownTab: "quotes", emptyState: "Nothing is waiting on you.",
    accessibility: "List of items awaiting your action, sorted by deadline.", visibilityObjects: ["request_commercial_terms"], nonMarketplace: true,
  }),
  card({
    id: "BUY-03", portal: "trader-buyer", title: "Quotes nearing expiry",
    definition: "Submitted quotes whose server-authoritative expiry falls within 24 hours. The client countdown is advisory only.",
    source: "Quote service", scope: "Quotes on the tenant's own requests.",
    drillDownTab: "quotes", emptyState: "No quotes expire within 24 hours.",
    accessibility: "Quotes expiring within 24 hours by server time.", visibilityObjects: ["request_commercial_terms"], nonMarketplace: true,
  }),
  card({
    id: "BUY-04", portal: "trader-buyer", title: "Signature queue",
    definition: "Contracts and addenda awaiting the buyer's Class C signature, with signer-authority status (identity, role, delegation, QES where required).",
    source: "Contract service", scope: "Contracts addressed to the tenant.",
    drillDownTab: "contract", emptyState: "No signatures are waiting.",
    accessibility: "Contracts awaiting your signature with signer-authority status.", visibilityObjects: ["request_commercial_terms"],
  }),
  card({
    id: "BUY-05", portal: "trader-buyer", title: "Shipments in motion",
    definition: "Per shipment: verified milestones BOOKED, LOADED, DEPARTED, ARRIVED, CUSTOMS_IMPORT, DELIVERED with carrier ETA, system ETA and predicted ETA with confidence; each value labelled with its evidence class.",
    source: "Event spine, AIS", scope: "The tenant's own shipments.",
    drillDownTab: "shipments", emptyState: "No shipments in motion.",
    accessibility: "Per-shipment verified milestones with ETA by evidence class.", visibilityObjects: ["milestones", "booking_bl_ebl_release"],
  }),
  card({
    id: "BUY-06", portal: "trader-buyer", title: "Cold-chain alerts",
    definition: "Open reefer excursions against the contracted set-point. Alerts only; an AI prediction is never a declaration of damage.",
    source: "Reefer telemetry", scope: "The tenant's own reefer shipments.",
    drillDownTab: "reefer-telemetry", emptyState: "No open reefer excursions.",
    accessibility: "Open cold-chain excursion alerts against contracted set-points.", visibilityObjects: ["milestones"],
  }),
  card({
    id: "BUY-07", portal: "trader-buyer", title: "Payments due",
    definition: "Buyer-debtor legs by due trigger (for example seller balance at DELIVERED plus credit period), mandate validity and expiry, and bank status per leg.",
    source: "Settlement ledger", scope: "Payment legs where the tenant is the debtor.",
    drillDownTab: "invoices", emptyState: "No payments due.",
    accessibility: "Buyer-debtor payment legs by due trigger with mandate and bank status.", visibilityObjects: ["payment_legs_bank_evidence"],
  }),
  card({
    id: "BUY-08", portal: "trader-buyer", title: "Delivery acceptance pending",
    definition: "Shipments at WS-5.13 with POD received and the goods-received tolerance check result.",
    source: "POD record", scope: "The tenant's own shipments at delivery acceptance.",
    drillDownTab: "completion", emptyState: "No deliveries awaiting acceptance.",
    accessibility: "Shipments awaiting delivery acceptance with tolerance check result.", visibilityObjects: ["milestones"], stations: ["WS-5.13"],
  }),
  card({
    id: "BUY-09", portal: "trader-buyer", title: "Holds and disputes",
    definition: "Open QC holds affecting settlement, dispute cases with filing deadlines, frozen legs.",
    source: "Dispute service", scope: "Holds and disputes on the tenant's own trades.",
    drillDownTab: "disputes", emptyState: "No open holds or disputes.",
    accessibility: "Open QC holds, dispute cases with deadlines and frozen legs.", visibilityObjects: ["disputes_evidence_packages", "qc_reports_verdicts"],
  }),
  card({
    id: "BUY-10", portal: "trader-buyer", title: "Financing status (private)",
    definition: "Only when buyer financing_required is true: CFR and facility status. Never visible to counterparties.",
    source: "Financing service", scope: "The tenant's own financing declaration only.",
    drillDownTab: "financing", emptyState: "Financing not requested on any active trade.",
    accessibility: "Your own financing request and facility status.", visibilityObjects: ["buyer_financing_declaration"], condition: "financing_required = true",
  }),
  card({
    id: "BUY-11", portal: "trader-buyer", title: "Readiness and compliance",
    definition: "Trade Readiness (advisory, 70 percent expected at Phase 3 entry), KYB tier, mandate expiry, compliance calendar items.",
    source: "Readiness service", scope: "The tenant's own readiness record.",
    drillDownTab: "readiness", emptyState: "Readiness items will appear as your tenant activates.",
    accessibility: "Trade readiness advisory, KYB tier, mandate expiry and compliance calendar.", visibilityObjects: ["trust_reputation"], nonMarketplace: true,
  }),
  card({
    id: "BUY-12", portal: "trader-buyer", title: "Destination release and survey",
    definition: "Arrival notice, title-document status, delivery order and terminal release, storage and detention clock, and the contractual survey and claim window (WS-5.11A, WS-5.13B).",
    source: "Event spine", scope: "The tenant's own arriving shipments.",
    drillDownTab: "shipments", emptyState: "No shipments approaching destination release.",
    accessibility: "Destination release steps, storage clock and survey window per shipment.", visibilityObjects: ["booking_bl_ebl_release", "destination_survey_umpire"], stations: ["WS-5.11A", "WS-5.13B"],
  }),
  card({
    id: "BUY-13", portal: "trader-buyer", title: "Import clearance and declarant",
    definition: "Import declarant appointment, import declaration status, authority queries and examinations (WS-5.1A, WS-5.12, WS-5.8A). Hosted in the Customs Fees tab as the Import Clearance sub-view.",
    source: "Customs gateway", scope: "Import clearance on the tenant's own trades.",
    drillDownTab: "customs-fees", emptyState: "No import declarations in progress.",
    accessibility: "Import declarant, declaration status and authority queries.", visibilityObjects: ["customs_declarations_correspondence"], stations: ["WS-5.1A", "WS-5.12", "WS-5.8A"],
  }),
  card({
    id: "BUY-14", portal: "trader-buyer", title: "Shipping documents and title",
    definition: "Draft B/L visibility, documents presented through the banks, acceptance or payment status and eBL control (WS-5.9A, WS-5.9B).",
    source: "Document service", scope: "Documents addressed to the tenant.",
    drillDownTab: "documents", emptyState: "No transport documents in review.",
    accessibility: "Draft B/L, bank presentations and eBL control status.", visibilityObjects: ["booking_bl_ebl_release"], stations: ["WS-5.9A", "WS-5.9B"],
  }),
  card({
    id: "BUY-15", portal: "trader-buyer", title: "Cancellations, claims and re-orders",
    definition: "Cancellation requests and outcomes, cargo claims, and re-order shortcuts from completed trades (WS-3.5, WS-7.2, WS-1.2).",
    source: "Trade service", scope: "The tenant's own cancellations, claims and completed trades.",
    drillDownTab: "active-trades", emptyState: "No cancellations, claims or re-orderable trades.",
    accessibility: "Cancellation outcomes, cargo claims and re-order shortcuts.", visibilityObjects: ["cancellation_termination_records"], stations: ["WS-3.5", "WS-7.2", "WS-1.2"],
  }),
  card({
    id: "BUY-16", portal: "trader-buyer", title: "Permits and customs regimes",
    definition: "Import permits and customs regime changes such as bonded storage or re-export (WS-2.8, WS-5.12B).",
    source: "Customs gateway", scope: "Permits and regimes on the tenant's own trades.",
    drillDownTab: "customs-fees", emptyState: "No import permits or regime changes on record.",
    accessibility: "Import permits and customs regime changes.", visibilityObjects: ["customs_declarations_correspondence"], stations: ["WS-2.8", "WS-5.12B"],
  }),
  card({
    id: "BUY-17", portal: "trader-buyer", title: "Returns and re-export",
    definition: "Returned or refused cargo cases (WS-7.3).",
    source: "Trade service", scope: "The tenant's own return or re-export cases.",
    drillDownTab: "active-trades", emptyState: "No return or re-export cases.",
    accessibility: "Returned or refused cargo cases.", visibilityObjects: ["cancellation_termination_records"], stations: ["WS-7.3"],
  }),
];

// ─────────────────────────────────────────────────────────────────────────────
// §31.5 SEL — Trader Portal, Seller Mode (22 cards)
// ─────────────────────────────────────────────────────────────────────────────
const SEL_CARDS: DashboardCardDef[] = [
  card({
    id: "SEL-01", portal: "trader-seller", title: "Pending requests",
    definition: "Requests at WS-2.1 READY with essentials, clarification state and age; priority 75.",
    source: "Smart Inbox", scope: "Trade requests addressed to the tenant.",
    drillDownTab: "requests", emptyState: "No pending trade requests.",
    accessibility: "Incoming trade requests with age and clarification state.", visibilityObjects: ["request_commercial_terms"], stations: ["WS-2.1"], nonMarketplace: true,
  }),
  card({
    id: "SEL-02", portal: "trader-seller", title: "Quote pipeline",
    definition: "Quotes by status (DRAFT, READY FOR INTERNAL REVIEW, SUBMITTED, VIEWED, NEGOTIATION, COUNTERED, ACCEPTED, PARTIALLY ACCEPTED, EXPIRED, REJECTED, WITHDRAWN, SUPERSEDED, CONVERTED TO AGREEMENT), version number, server expiry.",
    source: "Quote service", scope: "The tenant's own quotes.",
    drillDownTab: "quote-builder", emptyState: "No quotes in the pipeline.",
    accessibility: "Your quotes by status with version and server expiry.", visibilityObjects: ["request_commercial_terms"],
  }),
  card({
    id: "SEL-03", portal: "trader-seller", title: "Feasibility, viability and readiness",
    definition: "Twelve feasibility dimensions result; quote viability (VIABLE, CONDITIONAL, BLOCKED across seven categories); contract readiness checklist of twelve items with deep links.",
    source: "Seller engines", scope: "The tenant's own feasibility and readiness results.",
    drillDownTab: "quote-builder", emptyState: "Run feasibility on a request to see results.",
    accessibility: "Feasibility dimensions, quote viability and contract readiness checklist.", visibilityObjects: ["request_commercial_terms"],
  }),
  card({
    id: "SEL-04", portal: "trader-seller", title: "Logistics quote coverage",
    definition: "Each Incoterm-mandatory service with its selected capability-valid quote, mode (A, B or C), RFQ deadline and missing items. Drift events and fallback plan status.",
    source: "Logistics service", scope: "Quotes on the tenant's own trades.",
    drillDownTab: "quote-builder", emptyState: "All Incoterm-mandatory services are covered.",
    accessibility: "Coverage of mandatory logistics services with missing items.", visibilityObjects: ["logistics_quotes"], nonMarketplace: true,
  }),
  card({
    id: "SEL-05", portal: "trader-seller", title: "Cost, margin and scenarios (seller only)",
    definition: "Cost waterfall, margin and sensitivities, internal scenarios. Advisory. Hidden from every other portal at the API layer (G2U21).",
    source: "Pricing engine", scope: "The tenant's own cost and margin data only.",
    drillDownTab: "quote-builder", emptyState: "Cost model appears once a quote is drafted.",
    accessibility: "Your cost waterfall, margin and internal scenarios (advisory).", visibilityObjects: ["seller_cost_margin"],
  }),
  card({
    id: "SEL-06", portal: "trader-seller", title: "Negotiation and change impact",
    definition: "Counters pending, buyer-change impact (RECALCULATED, INVALIDATED, REQUOTE_REQUIRED), clarification threads.",
    source: "Negotiation service", scope: "Negotiations on the tenant's own quotes.",
    drillDownTab: "negotiations", emptyState: "No counters or open clarifications.",
    accessibility: "Pending counters, buyer-change impact and clarification threads.", visibilityObjects: ["request_commercial_terms"],
  }),
  card({
    id: "SEL-07", portal: "trader-seller", title: "Addenda and signatures",
    definition: "Provider addenda signed or pending, seller Class C signature status, contradiction-check result.",
    source: "Contract service", scope: "Contracts and addenda addressed to the tenant.",
    drillDownTab: "contract", emptyState: "No addenda or signatures pending.",
    accessibility: "Provider addenda and signature status with contradiction check.", visibilityObjects: ["request_commercial_terms"],
  }),
  card({
    id: "SEL-08", portal: "trader-seller", title: "Fee decision and FeeLock",
    definition: "Binding Fee Decision (policy version, payer, timing) and FeeLock state FEE_PENDING, PAYMENT_INITIATED, PAYMENT_CONFIRMED, FEELOCK_ACTIVE.",
    source: "Fee engine", scope: "Fee decisions on the tenant's own trades.",
    drillDownTab: "invoices", emptyState: "No fee decisions recorded yet.",
    accessibility: "Fee decision and FeeLock state per trade.", visibilityObjects: ["fee_decision_feelock"],
  }),
  card({
    id: "SEL-09", portal: "trader-seller", title: "Outbound execution",
    definition: "Per shipment WS-5.1 to WS-5.9: loading window, booking, documents, lab, release, loading, QC verdict, gate-in, export customs submission and release, departure.",
    source: "Event spine", scope: "The tenant's own outbound shipments.",
    drillDownTab: "shipments", emptyState: "No outbound shipments in execution.",
    accessibility: "Outbound execution status from booking to departure.", visibilityObjects: ["milestones"], stations: ["WS-5.1", "WS-5.9"],
  }),
  card({
    id: "SEL-10", portal: "trader-seller", title: "Receivables and seller legs",
    definition: "Seller-debtor legs (seller-responsible logistics, government, fee per Fee Decision) and the seller balance expected with due date and credit terms.",
    source: "Settlement ledger", scope: "Payment legs where the tenant is the debtor.",
    drillDownTab: "invoices", emptyState: "No receivables pending.",
    accessibility: "Seller-debtor legs and expected balance with due dates.", visibilityObjects: ["payment_legs_bank_evidence"],
  }),
  card({
    id: "SEL-11", portal: "trader-seller", title: "Seller financing (private)",
    definition: "Own CFR and financing facilities; never visible to the buyer.",
    source: "Financing service", scope: "The tenant's own financing declaration only.",
    drillDownTab: "financing", emptyState: "No seller financing facilities.",
    accessibility: "Your own financing requests and facilities.", visibilityObjects: ["seller_financing_declaration"], condition: "financing_required = true",
  }),
  card({
    id: "SEL-12", portal: "trader-seller", title: "Exceptions",
    definition: "Open QC action plans, price watch alerts (market move above 10 percent), demurrage pre-alerts, distress candidates, stuck-trade ladder position.",
    source: "Monitoring", scope: "Exceptions on the tenant's own trades.",
    drillDownTab: "distressed", emptyState: "No open exceptions.",
    accessibility: "Open exceptions: QC action plans, price watch, demurrage, distress, stuck-trade ladder.", visibilityObjects: ["qc_reports_verdicts", "disputes_evidence_packages"],
  }),
  card({
    id: "SEL-13", portal: "trader-seller", title: "Buyer credit exposure",
    definition: "Seller's own credit limit, current exposure, cover or bank-confirmed terms and the result of the check (WS-2.6). Advisory; SGTX makes no credit decision.",
    source: "Credit service", scope: "The tenant's own credit exposure record.",
    drillDownTab: "quote-builder", emptyState: "No credit exposure checks yet.",
    accessibility: "Your credit limit, exposure and check results (advisory).", visibilityObjects: ["credit_exposure_cover"], stations: ["WS-2.6"],
  }),
  card({
    id: "SEL-14", portal: "trader-seller", title: "Shipping documents, VGM and cut-offs",
    definition: "Shipping instructions, VGM, SI and VGM cut-off countdown from server time, draft B/L approvals, document presentation status (WS-5.5A, WS-5.9A, WS-5.9B).",
    source: "Document service", scope: "Documents on the tenant's own shipments.",
    drillDownTab: "documents", emptyState: "No shipping instructions or VGM actions due.",
    accessibility: "SI, VGM, cut-off countdowns and draft B/L approvals.", visibilityObjects: ["booking_bl_ebl_release"], stations: ["WS-5.5A", "WS-5.9A", "WS-5.9B"],
  }),
  card({
    id: "SEL-15", portal: "trader-seller", title: "Certificates, declarant and customs exceptions",
    definition: "Certificates requested and issued, declarant appointment, authority queries and examinations (WS-5.1A, WS-5.2A, WS-5.8A).",
    source: "Customs and certificate services", scope: "Certificates and customs events on the tenant's own trades.",
    drillDownTab: "shipments", emptyState: "No certificate or customs exceptions.",
    accessibility: "Certificates, declarant appointment and authority queries.", visibilityObjects: ["customs_declarations_correspondence"], stations: ["WS-5.1A", "WS-5.2A", "WS-5.8A"],
  }),
  card({
    id: "SEL-16", portal: "trader-seller", title: "Final invoice, tax and proceeds",
    definition: "Post-delivery adjustment, final invoice, tax invoice status and proceeds evidence required by the Jurisdiction Pack (WS-6.2, WS-6.3).",
    source: "Settlement ledger", scope: "Settlement records on the tenant's own trades.",
    drillDownTab: "invoices", emptyState: "No final invoices due.",
    accessibility: "Final invoice, tax status and proceeds evidence.", visibilityObjects: ["payment_legs_bank_evidence"], stations: ["WS-6.2", "WS-6.3"],
  }),
  card({
    id: "SEL-17", portal: "trader-seller", title: "Cancellation and claims",
    definition: "Cancellation requests and outcomes, cargo claims and insurer status through the seller portal (WS-3.5, WS-7.2).",
    source: "Trade service", scope: "The tenant's own cancellations and claims.",
    drillDownTab: "distressed", emptyState: "No cancellations or claims.",
    accessibility: "Cancellation outcomes and cargo claims with insurer status.", visibilityObjects: ["cancellation_termination_records"], stations: ["WS-3.5", "WS-7.2"],
  }),
  card({
    id: "SEL-18", portal: "trader-seller", title: "Cargo readiness and sample approval",
    definition: "Ready date, sample or specification approval state, buyer decision (WS-5.0).",
    source: "Trade service", scope: "The tenant's own cargo readiness records.",
    drillDownTab: "shipments", emptyState: "No cargo readiness events yet.",
    accessibility: "Cargo ready date and sample approval state.", visibilityObjects: ["milestones"], stations: ["WS-5.0"],
  }),
  card({
    id: "SEL-19", portal: "trader-seller", title: "Route and multimodal plan",
    definition: "Leg list with mode, custodian, handover points, transport document, liability regime and feasibility verdict per leg (WS-2.7).",
    source: "Logistics service", scope: "Route plans on the tenant's own trades.",
    drillDownTab: "quote-builder", emptyState: "No route plans locked yet.",
    accessibility: "Route legs with mode, custodian and feasibility verdict.", visibilityObjects: ["logistics_quotes"], stations: ["WS-2.7"],
  }),
  card({
    id: "SEL-20", portal: "trader-seller", title: "Dangerous goods",
    definition: "Classification, declaration and carrier acceptance per leg regime (WS-5.2B).",
    source: "Document service", scope: "DG records on the tenant's own shipments.",
    drillDownTab: "documents", emptyState: "No dangerous-goods consignments.",
    accessibility: "Dangerous-goods classification and carrier acceptance per leg.", visibilityObjects: ["booking_bl_ebl_release"], stations: ["WS-5.2B"],
  }),
  card({
    id: "SEL-21", portal: "trader-seller", title: "Registrations, permits and lots",
    definition: "Product, establishment and exporter registrations, export and import permits, lot traceability (WS-0.9, WS-2.8, WS-2.9).",
    source: "Registry", scope: "The tenant's own registrations, permits and lots.",
    drillDownTab: "lot-management", emptyState: "No registrations, permits or lots on record.",
    accessibility: "Registrations, permits and lot traceability.", visibilityObjects: ["customs_declarations_correspondence"], stations: ["WS-0.9", "WS-2.8", "WS-2.9"],
  }),
  card({
    id: "SEL-22", portal: "trader-seller", title: "Cargo insurance",
    definition: "Policy or certificate status, cover against the contract, claims (WS-3.7, WS-7.2).",
    source: "Insurance evidence", scope: "Insurance on the tenant's own trades.",
    drillDownTab: "invoices", emptyState: "No insurance policies or claims.",
    accessibility: "Insurance certificate status, cover and claims.", visibilityObjects: ["cancellation_termination_records"], stations: ["WS-3.7", "WS-7.2"],
  }),
];

// ─────────────────────────────────────────────────────────────────────────────
// §31.6 LSP — Logistics Service Provider (17 cards)
// ─────────────────────────────────────────────────────────────────────────────
const LSP_CARDS: DashboardCardDef[] = [
  card({
    id: "LSP-01", portal: "lsp", title: "RFQs and quotes",
    definition: "Open RFQs addressed to this LSP (directed or anonymous broadcast, opt-out honoured), clarification questions, validity countdown (server authority), quotes submitted and status.",
    source: "Logistics service", scope: "RFQs addressed to the tenant.",
    drillDownTab: "assignments", emptyState: "No open RFQs addressed to you.",
    accessibility: "Open RFQs with validity countdown and your quote status.", visibilityObjects: ["logistics_quotes"], nonMarketplace: true,
  }),
  card({
    id: "LSP-02", portal: "lsp", title: "Assigned jobs by station",
    definition: "Jobs at WS-5.1, WS-5.4, WS-5.5 and WS-5.13 with the next action and deadline.",
    source: "Station registry", scope: "Jobs assigned to the tenant.",
    drillDownTab: "assignments", emptyState: "No assigned jobs.",
    accessibility: "Assigned jobs by station with next action and deadline.", visibilityObjects: ["milestones"], stations: ["WS-5.1", "WS-5.4", "WS-5.5", "WS-5.13"],
  }),
  card({
    id: "LSP-03", portal: "lsp", title: "Dispatch today",
    definition: "Pickups, trucks, drivers, loading windows, geofence state and route feasibility.",
    source: "Dispatch service", scope: "The tenant's dispatch operations today.",
    drillDownTab: "dispatch-planner", emptyState: "Nothing to dispatch today.",
    accessibility: "Today's pickups, drivers and loading windows.", visibilityObjects: ["milestones"],
  }),
  card({
    id: "LSP-04", portal: "lsp", title: "Driver and vehicle eligibility",
    definition: "Licence expiry, visa, DG certificate, medical, rest-hours, reefer pre-trip inspection; items expiring within the configured horizon.",
    source: "Qualification engine", scope: "The tenant's own drivers and vehicles.",
    drillDownTab: "fleet", emptyState: "All driver and vehicle credentials are valid.",
    accessibility: "Driver and vehicle credential expiries within the horizon.", visibilityObjects: ["milestones"],
  }),
  card({
    id: "LSP-05", portal: "lsp", title: "Release tokens to acknowledge",
    definition: "Container release confirmations awaiting one-click acknowledgement; token validity (72 hours); revoked or expired tokens.",
    source: "Release service", scope: "Release tokens addressed to the tenant.",
    drillDownTab: "milestones", emptyState: "No release tokens awaiting acknowledgement.",
    accessibility: "Release tokens awaiting acknowledgement with validity.", visibilityObjects: ["booking_bl_ebl_release"],
  }),
  card({
    id: "LSP-06", portal: "lsp", title: "Loading and pallet scans",
    definition: "Scan coverage against 95 percent threshold, weight against expectation within 5 percent, geofence status, offline queue count.",
    source: "Mobile sync", scope: "The tenant's own loading operations.",
    drillDownTab: "warehouse", emptyState: "No loading operations in progress.",
    accessibility: "Scan coverage, weight variance and offline queue.", visibilityObjects: ["packing_plan"],
  }),
  card({
    id: "LSP-07", portal: "lsp", title: "Milestones to confirm",
    definition: "Milestones requiring shipment.milestone.confirm with evidence; overdue position on the 12, 24 and 48 hour ladder.",
    source: "Event spine", scope: "Milestones the tenant must confirm.",
    drillDownTab: "milestones", emptyState: "No milestones awaiting your confirmation.",
    accessibility: "Milestones awaiting confirmation with overdue ladder position.", visibilityObjects: ["milestones"],
  }),
  card({
    id: "LSP-08", portal: "lsp", title: "Road exceptions",
    definition: "Open road playbook cases (17 scenarios) with owner, authority, ETA guidance and the driver welfare ladder (30 minutes, 2 hours, 6 hours).",
    source: "Exception service", scope: "Road exceptions on the tenant's own jobs.",
    drillDownTab: "road-corridor", emptyState: "No open road exceptions.",
    accessibility: "Open road playbook cases with welfare ladder.", visibilityObjects: ["milestones"],
  }),
  card({
    id: "LSP-09", portal: "lsp", title: "Warehouse and stuffing",
    definition: "Stuffing operations by location type (factory, warehouse, CFS, CY, direct, destination terminal), seal enforcement, empty-pickup depot workflow.",
    source: "Warehouse service", scope: "The tenant's own warehouse operations.",
    drillDownTab: "warehouse", emptyState: "No stuffing operations in progress.",
    accessibility: "Stuffing operations by location type with seal enforcement.", visibilityObjects: ["packing_plan"],
  }),
  card({
    id: "LSP-10", portal: "lsp", title: "Invoices and payment legs",
    definition: "Receivable legs with release conditions (for example trucking at CUSTOMS_SUBMITTED in the worked example), held or frozen legs, bank status.",
    source: "Settlement ledger", scope: "Payment legs where the tenant is the payee.",
    drillDownTab: "invoices", emptyState: "No receivable legs.",
    accessibility: "Receivable legs with release conditions and bank status.", visibilityObjects: ["payment_legs_bank_evidence"],
  }),
  card({
    id: "LSP-11", portal: "lsp", title: "Logistics addenda",
    definition: "Addenda signed or pending; reminder of the obligation not to release a container without SGTX confirmation.",
    source: "Contract service", scope: "Addenda addressed to the tenant.",
    drillDownTab: "addenda", emptyState: "No logistics addenda pending.",
    accessibility: "Logistics addenda signature status.", visibilityObjects: ["logistics_quotes"],
  }),
  card({
    id: "LSP-12", portal: "lsp", title: "Own service performance",
    definition: "Self-view SLA indicators. Never shown comparatively to other tenants.",
    source: "Analytics", scope: "The tenant's own performance only.",
    drillDownTab: "performance", emptyState: "Performance indicators appear after your first completed jobs.",
    accessibility: "Your own SLA indicators (self-view only).", visibilityObjects: ["trust_reputation"], nonMarketplace: true,
  }),
  card({
    id: "LSP-13", portal: "lsp", title: "Destination logistics and empty return",
    definition: "Destination trucking jobs, release readiness, empty-return gate events, EIR and detention clock (WS-5.11A, WS-5.13A).",
    source: "Dispatch service", scope: "The tenant's destination jobs.",
    drillDownTab: "assignments", emptyState: "No destination logistics jobs.",
    accessibility: "Destination jobs, empty returns and detention clock.", visibilityObjects: ["milestones"], stations: ["WS-5.11A", "WS-5.13A"],
  }),
  card({
    id: "LSP-14", portal: "lsp", title: "Loaded quantity reconciliation",
    definition: "Loaded quantity against contract and tolerance, variance status (WS-5.5B).",
    source: "Warehouse service", scope: "The tenant's own loading records.",
    drillDownTab: "warehouse", emptyState: "No quantity reconciliations open.",
    accessibility: "Loaded quantity vs contract with variance status.", visibilityObjects: ["packing_plan"], stations: ["WS-5.5B"],
  }),
  card({
    id: "LSP-15", portal: "lsp", title: "Border crossing and transit",
    definition: "Border and transit events, guarantee validity and holds for road, rail and RoRo legs (WS-5.7A).",
    source: "Road service", scope: "Border events on the tenant's own legs.",
    drillDownTab: "road-corridor", emptyState: "No border crossings in scope.",
    accessibility: "Border and transit events with guarantee validity.", visibilityObjects: ["milestones"], stations: ["WS-5.7A"],
  }),
  card({
    id: "LSP-16", portal: "lsp", title: "Leg handovers",
    definition: "Handover evidence due and received for multi-leg journeys (WS-5.10A).",
    source: "Event spine", scope: "Handovers on the tenant's own legs.",
    drillDownTab: "milestones", emptyState: "No handover evidence due.",
    accessibility: "Leg handover evidence due and received.", visibilityObjects: ["milestones"], stations: ["WS-5.10A"],
  }),
  card({
    id: "LSP-17", portal: "lsp", title: "Air cargo acceptance",
    definition: "Security status and airline acceptance for air consignments handled by the LSP (WS-5.5C).",
    source: "Handling service", scope: "Air consignments handled by the tenant.",
    drillDownTab: "warehouse", emptyState: "No air consignments in handling.",
    accessibility: "Air cargo security status and airline acceptance.", visibilityObjects: ["milestones"], stations: ["WS-5.5C"],
  }),
];

// ─────────────────────────────────────────────────────────────────────────────
// §31.7 SHIP — Shipping Line (16 cards)
// ─────────────────────────────────────────────────────────────────────────────
const SHIP_CARDS: DashboardCardDef[] = [
  card({
    id: "SHIP-01", portal: "ship", title: "Booking requests and quotes",
    definition: "Mode C requests, add-on requests, quote validity (default 48 hours), status.",
    source: "Booking service", scope: "Booking requests addressed to the tenant.",
    drillDownTab: "booking-requests", emptyState: "No open booking requests.",
    accessibility: "Booking requests with quote validity and status.", visibilityObjects: ["logistics_quotes"], nonMarketplace: true,
  }),
  card({
    id: "SHIP-02", portal: "ship", title: "Bookings and reconciliation",
    definition: "Confirmed bookings and mismatches against the agreed shipment (carrier, port, sailing, equipment, quantity).",
    source: "Reconciliation engine", scope: "The tenant's own bookings.",
    drillDownTab: "booking-requests", emptyState: "No booking mismatches.",
    accessibility: "Confirmed bookings with reconciliation mismatches.", visibilityObjects: ["booking_bl_ebl_release"],
  }),
  card({
    id: "SHIP-03", portal: "ship", title: "Vessels and schedules",
    definition: "Vessel, IMO, voyage, ETD, ETA; AIS position and corridor radar for vessels in scope.",
    source: "Schedules, AIS", scope: "The tenant's own vessels and chartered sailings.",
    drillDownTab: "schedules", emptyState: "No vessels in scope.",
    accessibility: "Vessels with voyage, ETD, ETA and AIS position.", visibilityObjects: ["milestones"],
  }),
  card({
    id: "SHIP-04", portal: "ship", title: "Container release authorisations",
    definition: "CRA issued, pending, revoked; custodian-only physical release.",
    source: "Release service", scope: "Release authorisations issued by the tenant.",
    drillDownTab: "containers", emptyState: "No release authorisations open.",
    accessibility: "Container release authorisations issued, pending, revoked.", visibilityObjects: ["booking_bl_ebl_release"],
  }),
  card({
    id: "SHIP-05", portal: "ship", title: "Bills of lading and eBL",
    definition: "Draft, issued, amended, surrendered; eBL control state; DCSA compliance result.",
    source: "Document service", scope: "Bills of lading issued by the tenant.",
    drillDownTab: "bl", emptyState: "No bills of lading in process.",
    accessibility: "B/L lifecycle states and eBL control.", visibilityObjects: ["booking_bl_ebl_release"],
  }),
  card({
    id: "SHIP-06", portal: "ship", title: "Gate-in and loading",
    definition: "Gate events from terminals cross-checked with bookings.",
    source: "Terminal events", scope: "Gate events for the tenant's bookings.",
    drillDownTab: "vessels", emptyState: "No gate events pending.",
    accessibility: "Gate-in and loading events cross-checked with bookings.", visibilityObjects: ["milestones"],
  }),
  card({
    id: "SHIP-07", portal: "ship", title: "Departure and arrival evidence",
    definition: "Events awaiting carrier confirmation: DEPARTED and ARRIVED, never inferred from ETA.",
    source: "Event spine", scope: "The tenant's own vessels and voyages.",
    drillDownTab: "schedules", emptyState: "No departure or arrival evidence due.",
    accessibility: "Departure and arrival events awaiting carrier confirmation.", visibilityObjects: ["milestones"],
  }),
  card({
    id: "SHIP-08", portal: "ship", title: "Reefer and cold chain",
    definition: "Set-point, power, temperature excursions for carrier-held equipment.",
    source: "Reefer telemetry", scope: "Carrier-held reefer equipment.",
    drillDownTab: "reefer-telemetry", emptyState: "No reefer equipment under your control.",
    accessibility: "Reefer set-point, power and excursion alerts.", visibilityObjects: ["milestones"],
  }),
  card({
    id: "SHIP-09", portal: "ship", title: "Demurrage and detention exposure",
    definition: "Free time expiry, estimated charges, responsible party, 48-hour pre-alert.",
    source: "Demurrage engine", scope: "The tenant's own equipment and terminals.",
    drillDownTab: "contract-rates", emptyState: "No demurrage or detention exposure.",
    accessibility: "Free-time expiry with estimated charges and pre-alerts.", visibilityObjects: ["payment_legs_bank_evidence"],
  }),
  card({
    id: "SHIP-10", portal: "ship", title: "Invoices and freight legs",
    definition: "Freight receivable legs and release condition (for example DEPARTED), frozen legs.",
    source: "Settlement ledger", scope: "Freight legs where the tenant is the payee.",
    drillDownTab: "invoices", emptyState: "No freight receivable legs.",
    accessibility: "Freight receivable legs with release conditions.", visibilityObjects: ["payment_legs_bank_evidence"],
  }),
  card({
    id: "SHIP-11", portal: "ship", title: "Carbon and ESG",
    definition: "Per-shipment footprint (ISO 14067 method) for carrier legs.",
    source: "Carbon engine", scope: "The tenant's own carrier legs.",
    drillDownTab: "esg", emptyState: "No footprint data yet.",
    accessibility: "Per-shipment carbon footprint by ISO 14067 method.", visibilityObjects: ["milestones"],
  }),
  card({
    id: "SHIP-12", portal: "ship", title: "Air and RoRo queues",
    definition: "Air cargo and RoRo bookings, capacity checks, schedules where those capabilities are declared.",
    source: "Mode engines", scope: "Air and RoRo capabilities declared by the tenant.",
    drillDownTab: "air-cargo", emptyState: "No air or RoRo queues.",
    accessibility: "Air and RoRo booking queues with capacity checks.", visibilityObjects: ["booking_bl_ebl_release"], condition: "air or roro capability declared",
  }),
  card({
    id: "SHIP-13", portal: "ship", title: "Shipping instructions, VGM and draft B/L",
    definition: "SI and VGM received and accepted, cut-offs, draft B/L review and corrections (WS-5.5A, WS-5.9A).",
    source: "Document service", scope: "SI and VGM addressed to the tenant.",
    drillDownTab: "bl", emptyState: "No SI or VGM actions due.",
    accessibility: "SI, VGM acceptance and draft B/L reviews.", visibilityObjects: ["booking_bl_ebl_release"], stations: ["WS-5.5A", "WS-5.9A"],
  }),
  card({
    id: "SHIP-14", portal: "ship", title: "Destination release and delivery orders",
    definition: "Surrender or telex release requests, delivery orders, release holds (WS-5.11A).",
    source: "Release service", scope: "Release requests on the tenant's documents.",
    drillDownTab: "bl", emptyState: "No destination release requests.",
    accessibility: "Surrender, telex release and delivery order requests.", visibilityObjects: ["booking_bl_ebl_release"], stations: ["WS-5.11A"],
  }),
  card({
    id: "SHIP-15", portal: "ship", title: "Terminal gate feed",
    definition: "Gate-in and gate-out events from the terminal adapter and their reconciliation with bookings (WS-5.7).",
    source: "Terminal adapter", scope: "Terminal events for the tenant's bookings.",
    drillDownTab: "vessels", emptyState: "No terminal gate events pending reconciliation.",
    accessibility: "Terminal gate events reconciled with bookings.", visibilityObjects: ["milestones"], stations: ["WS-5.7"],
  }),
  card({
    id: "SHIP-16", portal: "ship", title: "Air and RoRo acceptance and handovers",
    definition: "Airline acceptance, RoRo check-in, ramp and deck limits, leg handovers (WS-5.5C, WS-5.7A, WS-5.10A).",
    source: "Mode engines", scope: "Air and RoRo capabilities declared by the tenant.",
    drillDownTab: "air-cargo", emptyState: "No air or RoRo acceptance actions.",
    accessibility: "Air/RoRo acceptance and leg handover evidence.", visibilityObjects: ["milestones"], stations: ["WS-5.5C", "WS-5.7A", "WS-5.10A"], condition: "air or roro capability declared",
  }),
];

// ─────────────────────────────────────────────────────────────────────────────
// §31.8 LAB — Laboratory (11 cards)
// ─────────────────────────────────────────────────────────────────────────────
const LAB_CARDS: DashboardCardDef[] = [
  card({
    id: "LAB-01", portal: "lab", title: "Test requests and quotes",
    definition: "Requests from sellers or buyers by commodity, HS code, destination, mandatory or recommended tests; quote status.",
    source: "Lab service", scope: "Test requests addressed to the tenant.",
    drillDownTab: "requests", emptyState: "No test requests.",
    accessibility: "Test requests by commodity, HS code and destination.", visibilityObjects: ["laboratory_requests_results"], nonMarketplace: true,
  }),
  card({
    id: "LAB-02", portal: "lab", title: "Sampling queue",
    definition: "Samples due, location, access window, chain-of-custody state.",
    source: "Sampling service", scope: "The tenant's own sampling jobs.",
    drillDownTab: "queue", emptyState: "No samples due.",
    accessibility: "Samples due with location and chain-of-custody state.", visibilityObjects: ["laboratory_requests_results"],
  }),
  card({
    id: "LAB-03", portal: "lab", title: "Analysis in progress",
    definition: "Samples under analysis against requested turnaround.",
    source: "LIMS adapter", scope: "The tenant's own analyses.",
    drillDownTab: "queue", emptyState: "No analyses in progress.",
    accessibility: "Analyses in progress against requested turnaround.", visibilityObjects: ["laboratory_requests_results"],
  }),
  card({
    id: "LAB-04", portal: "lab", title: "Reports awaiting release",
    definition: "Results ready for authorised signature; out-of-specification flags.",
    source: "Lab service", scope: "The tenant's own results.",
    drillDownTab: "reports", emptyState: "No reports awaiting release.",
    accessibility: "Results awaiting authorised signature with OOS flags.", visibilityObjects: ["laboratory_requests_results"],
  }),
  card({
    id: "LAB-05", portal: "lab", title: "Mandatory-test status per trade",
    definition: "Locked mandatory tests (gate G1U4) resolved or outstanding, with the customs-submission date at risk.",
    source: "Trade requirements", scope: "Mandatory tests on trades the tenant serves.",
    drillDownTab: "requests", emptyState: "No locked mandatory tests outstanding.",
    accessibility: "Mandatory tests resolved or outstanding per trade.", visibilityObjects: ["laboratory_requests_results"],
  }),
  card({
    id: "LAB-06", portal: "lab", title: "Accreditation and calibration validity",
    definition: "Accreditation scope and expiry; items needing renewal.",
    source: "Provider registry", scope: "The tenant's own accreditation.",
    drillDownTab: "certificates", emptyState: "No accreditation records.",
    accessibility: "Accreditation scope and expiry with renewal needs.", visibilityObjects: ["trust_reputation"],
  }),
  card({
    id: "LAB-07", portal: "lab", title: "Certificates issued or expiring",
    definition: "Certificates and report validity.",
    source: "Certificate engine", scope: "Certificates issued by the tenant.",
    drillDownTab: "certificates", emptyState: "No certificates issued or expiring.",
    accessibility: "Certificates issued with validity.", visibilityObjects: ["laboratory_requests_results"],
  }),
  card({
    id: "LAB-08", portal: "lab", title: "Invoices",
    definition: "Receivable leg and release condition (for example CUSTOMS_SUBMITTED), bank status.",
    source: "Settlement ledger", scope: "Payment legs where the tenant is the payee.",
    drillDownTab: "invoices", emptyState: "No receivable legs.",
    accessibility: "Receivable legs with release conditions and bank status.", visibilityObjects: ["payment_legs_bank_evidence"],
  }),
  card({
    id: "LAB-09", portal: "lab", title: "Retests and failures",
    definition: "Failed or disputed results, retest requests, authority queries.",
    source: "Lab service", scope: "The tenant's own results.",
    drillDownTab: "reports", emptyState: "No retests or failures.",
    accessibility: "Failed or disputed results and retest requests.", visibilityObjects: ["laboratory_requests_results"],
  }),
  card({
    id: "LAB-10", portal: "lab", title: "Own performance",
    definition: "Self-view turnaround and accuracy indicators; not comparative.",
    source: "Analytics", scope: "The tenant's own performance only.",
    drillDownTab: "performance", emptyState: "Performance indicators appear after your first released reports.",
    accessibility: "Your own turnaround and accuracy indicators (self-view).", visibilityObjects: ["trust_reputation"], nonMarketplace: true,
  }),
  card({
    id: "LAB-11", portal: "lab", title: "Umpire and retained-sample requests",
    definition: "Retained samples, umpire analysis requests and results for destination claims (WS-5.13B).",
    source: "Lab service", scope: "Umpire requests addressed to the tenant.",
    drillDownTab: "requests", emptyState: "No umpire or retained-sample requests.",
    accessibility: "Umpire and retained-sample requests and results.", visibilityObjects: ["destination_survey_umpire"], stations: ["WS-5.13B"],
  }),
];

// ─────────────────────────────────────────────────────────────────────────────
// §31.9 QC — QC Inspection (10 cards)
// ─────────────────────────────────────────────────────────────────────────────
const QC_CARDS: DashboardCardDef[] = [
  card({
    id: "QC-01", portal: "qc", title: "Inspection schedule",
    definition: "Inspections for the next 72 hours by port and location, with AQL plan and scope.",
    source: "QC service", scope: "Inspections assigned to the tenant.",
    drillDownTab: "schedule", emptyState: "No inspections scheduled.",
    accessibility: "Inspections for the next 72 hours by port and location.", visibilityObjects: ["qc_reports_verdicts"],
  }),
  card({
    id: "QC-02", portal: "qc", title: "Field inspections in progress",
    definition: "Active inspections, offline sync state and queued items.",
    source: "Mobile sync", scope: "The tenant's own field work.",
    drillDownTab: "field", emptyState: "No field inspections in progress.",
    accessibility: "Active inspections with offline sync state.", visibilityObjects: ["qc_reports_verdicts"],
  }),
  card({
    id: "QC-03", portal: "qc", title: "Verdict queue",
    definition: "Verdicts awaiting submission: PASS, FAIL, CONDITIONAL PASS, REINSPECTION, DISPUTED, HOLD.",
    source: "QC service", scope: "The tenant's own verdicts.",
    drillDownTab: "reports", emptyState: "No verdicts awaiting submission.",
    accessibility: "Verdicts awaiting submission by verdict type.", visibilityObjects: ["qc_reports_verdicts"],
  }),
  card({
    id: "QC-04", portal: "qc", title: "Open action plans",
    definition: "Conditional pass plans with deadlines and verification status.",
    source: "QC service", scope: "Action plans on the tenant's own verdicts.",
    drillDownTab: "reports", emptyState: "No open action plans.",
    accessibility: "Conditional-pass action plans with deadlines.", visibilityObjects: ["qc_reports_verdicts"],
  }),
  card({
    id: "QC-05", portal: "qc", title: "AI-finding overrides",
    definition: "Overrides of AI defect findings with reasons of 10 characters or more (G5UA7); count and recent reasons for audit.",
    source: "Governor log", scope: "Overrides on the tenant's own findings.",
    drillDownTab: "reports", emptyState: "No AI-finding overrides recorded.",
    accessibility: "AI-finding override count with recent reasons.", visibilityObjects: ["audit_trail_loom"],
  }),
  card({
    id: "QC-06", portal: "qc", title: "Re-inspection requests",
    definition: "Requests from either party, same or different provider; the second report supersedes the first.",
    source: "QC service", scope: "Re-inspections addressed to the tenant.",
    drillDownTab: "re-inspections", emptyState: "No re-inspection requests.",
    accessibility: "Re-inspection requests and provider changes.", visibilityObjects: ["qc_reports_verdicts"],
  }),
  card({
    id: "QC-07", portal: "qc", title: "Accreditation validity",
    definition: "Accreditation scope and expiry.",
    source: "Provider registry", scope: "The tenant's own accreditation.",
    drillDownTab: "performance", emptyState: "No accreditation records.",
    accessibility: "Accreditation scope and expiry.", visibilityObjects: ["trust_reputation"],
  }),
  card({
    id: "QC-08", portal: "qc", title: "Invoices",
    definition: "Receivable leg and release condition, bank status.",
    source: "Settlement ledger", scope: "Payment legs where the tenant is the payee.",
    drillDownTab: "invoices", emptyState: "No receivable legs.",
    accessibility: "Receivable legs with release conditions and bank status.", visibilityObjects: ["payment_legs_bank_evidence"],
  }),
  card({
    id: "QC-09", portal: "qc", title: "Device and sync health",
    definition: "Registered devices, certificate validity, offline queue.",
    source: "Device registry", scope: "The tenant's own devices.",
    drillDownTab: "field", emptyState: "No registered devices.",
    accessibility: "Registered devices with certificate validity and offline queue.", visibilityObjects: ["audit_trail_loom"],
  }),
  card({
    id: "QC-10", portal: "qc", title: "Destination surveys",
    definition: "Joint or independent destination surveys requested, scheduled and reported (WS-5.13B).",
    source: "QC service", scope: "Destination surveys assigned to the tenant.",
    drillDownTab: "schedule", emptyState: "No destination surveys requested.",
    accessibility: "Destination surveys requested, scheduled and reported.", visibilityObjects: ["destination_survey_umpire"], stations: ["WS-5.13B"],
  }),
];

// ─────────────────────────────────────────────────────────────────────────────
// §31.10 CBR — Customs Broker (16 cards)
// ─────────────────────────────────────────────────────────────────────────────
const CBR_CARDS: DashboardCardDef[] = [
  card({
    id: "CBR-01", portal: "cbr", title: "Declarations by status",
    definition: "Declarations in draft, submitted, acknowledged, queried, held, released, rejected, by direction (export, import, transit) and corridor.",
    source: "Customs gateway", scope: "Declarations filed by the tenant.",
    drillDownTab: "declarations", emptyState: "No declarations in progress.",
    accessibility: "Declarations by status, direction and corridor.", visibilityObjects: ["customs_declarations_correspondence"],
  }),
  card({
    id: "CBR-02", portal: "cbr", title: "Authority queries and holds",
    definition: "Open queries, holds and rejections with deadlines and required responses.",
    source: "Customs gateway", scope: "Authority correspondence handled by the tenant.",
    drillDownTab: "clearance", emptyState: "No open queries or holds.",
    accessibility: "Authority queries, holds and rejections with deadlines.", visibilityObjects: ["customs_declarations_correspondence"],
  }),
  card({
    id: "CBR-03", portal: "cbr", title: "Documents and results awaiting",
    definition: "Missing documents, mandatory lab results and certificates that block submission (R5, R7).",
    source: "Document service", scope: "Documents on declarations handled by the tenant.",
    drillDownTab: "declarations", emptyState: "Nothing blocks submission.",
    accessibility: "Missing documents and results blocking submission.", visibilityObjects: ["customs_declarations_correspondence", "laboratory_requests_results"],
  }),
  card({
    id: "CBR-04", portal: "cbr", title: "Certificates",
    definition: "Certificates of origin, EUR.1, phytosanitary, health and other certificates: requested, issued, expiring.",
    source: "Certificate engine", scope: "Certificates requested through the tenant.",
    drillDownTab: "certificates", emptyState: "No certificates requested or issued.",
    accessibility: "Certificates requested, issued and expiring.", visibilityObjects: ["customs_declarations_correspondence"],
  }),
  card({
    id: "CBR-05", portal: "cbr", title: "Gateway and credential health",
    definition: "Adapter class (A, B or C) and readiness label per jurisdiction, Bring-Your-Own-Credential validity and expiry, submission monitor. An unavailable adapter shows plain-language fail-closed state.",
    source: "Gateway registry", scope: "Gateway credentials of the tenant.",
    drillDownTab: "customs-gateway", emptyState: "No gateway credentials registered.",
    accessibility: "Gateway adapter class, readiness label and credential validity.", visibilityObjects: ["customs_declarations_correspondence"],
  }),
  card({
    id: "CBR-06", portal: "cbr", title: "Physical document jobs",
    definition: "Pickups and deliveries with QR scan and GPS stamp; receipts.",
    source: "Mobile sync", scope: "Physical jobs assigned to the tenant.",
    drillDownTab: "physical-jobs", emptyState: "No physical document jobs.",
    accessibility: "Physical document pickups and deliveries with receipts.", visibilityObjects: ["customs_declarations_correspondence"],
  }),
  card({
    id: "CBR-07", portal: "cbr", title: "Fee schedule, commitments and additional charges",
    definition: "Committed broker fees, additional charges proposed with evidence, and their approval state.",
    source: "Fee service", scope: "Fees committed by the tenant.",
    // Broker fee commitments become the broker's own receivable legs; the
    // §32.8 FeeLock object (SGTX fee decision) is NONE for CBR by design.
    drillDownTab: "fee-commitments", emptyState: "No fee commitments or proposed charges.",
    accessibility: "Broker fee commitments and additional charges with approval state.", visibilityObjects: ["payment_legs_bank_evidence"],
  }),
  card({
    id: "CBR-08", portal: "cbr", title: "Duties and taxes due",
    definition: "Authority assessments and due dates; payments are made by the payer through the official route; SGTX holds nothing.",
    source: "Government gateway", scope: "Assessments on declarations handled by the tenant.",
    drillDownTab: "clearance", emptyState: "No duties or taxes due.",
    accessibility: "Authority assessments with due dates.", visibilityObjects: ["customs_declarations_correspondence"],
  }),
  card({
    id: "CBR-09", portal: "cbr", title: "Fee disputes",
    definition: "Open disputes about broker fees with evidence.",
    source: "Dispute service", scope: "Fee disputes involving the tenant.",
    drillDownTab: "fee-disputes", emptyState: "No fee disputes.",
    accessibility: "Open broker-fee disputes with evidence.", visibilityObjects: ["disputes_evidence_packages"],
  }),
  card({
    id: "CBR-10", portal: "cbr", title: "Licence, bond and liability cover",
    definition: "Licence validity, customs bond or guarantee, broker liability insurance.",
    source: "Provider registry", scope: "The tenant's own licences and cover.",
    drillDownTab: "broker-onboarding", emptyState: "No licence, bond or cover recorded.",
    accessibility: "Licence, customs bond and liability insurance validity.", visibilityObjects: ["trust_reputation"],
  }),
  card({
    id: "CBR-11", portal: "cbr", title: "Invoices",
    definition: "Broker legs and release conditions (for example CUSTOMS_SUBMITTED), bank status.",
    source: "Settlement ledger", scope: "Payment legs where the tenant is the payee.",
    drillDownTab: "invoices", emptyState: "No receivable legs.",
    accessibility: "Broker receivable legs with release conditions.", visibilityObjects: ["payment_legs_bank_evidence"],
  }),
  card({
    id: "CBR-12", portal: "cbr", title: "Own performance",
    definition: "Self-view clearance indicators; not comparative.",
    source: "Analytics", scope: "The tenant's own performance only.",
    drillDownTab: "performance", emptyState: "Performance indicators appear after your first released declarations.",
    accessibility: "Your own clearance indicators (self-view).", visibilityObjects: ["trust_reputation"], nonMarketplace: true,
  }),
  card({
    id: "CBR-13", portal: "cbr", title: "Appointments and powers of attorney",
    definition: "Declarant appointments for export and import, scope, jurisdiction, expiry (WS-5.1A).",
    source: "Registry", scope: "Appointments held by the tenant.",
    drillDownTab: "broker-onboarding", emptyState: "No declarant appointments.",
    accessibility: "Declarant appointments with scope, jurisdiction and expiry.", visibilityObjects: ["customs_declarations_correspondence"], stations: ["WS-5.1A"],
  }),
  card({
    id: "CBR-14", portal: "cbr", title: "Examinations and authority queries",
    definition: "Examinations scheduled, queries and valuation or classification disputes (WS-5.8A).",
    source: "Customs gateway", scope: "Examinations on declarations handled by the tenant.",
    drillDownTab: "clearance", emptyState: "No examinations scheduled.",
    accessibility: "Customs examinations and valuation or classification disputes.", visibilityObjects: ["customs_declarations_correspondence"], stations: ["WS-5.8A"],
  }),
  card({
    id: "CBR-15", portal: "cbr", title: "Transit declarations and guarantees",
    definition: "Transit declarations opened and discharged, guarantees and bonds (WS-5.7A).",
    source: "Customs gateway", scope: "Transit declarations handled by the tenant.",
    drillDownTab: "declarations", emptyState: "No transit declarations open.",
    accessibility: "Transit declarations with guarantees and bonds.", visibilityObjects: ["customs_declarations_correspondence"], stations: ["WS-5.7A"],
  }),
  card({
    id: "CBR-16", portal: "cbr", title: "Customs regimes and bonded storage",
    definition: "Regime changes and security under the destination pack (WS-5.12B).",
    source: "Customs gateway", scope: "Regime changes on declarations handled by the tenant.",
    drillDownTab: "declarations", emptyState: "No regime changes in progress.",
    accessibility: "Customs regime changes and bonded storage security.", visibilityObjects: ["customs_declarations_correspondence"], stations: ["WS-5.12B"],
  }),
];

// ─────────────────────────────────────────────────────────────────────────────
// §31.11 BANK — Financier Portal, Bank (14 cards)
// ─────────────────────────────────────────────────────────────────────────────
const BANK_CARDS: DashboardCardDef[] = [
  card({
    id: "BANK-01", portal: "bank", title: "Financing opportunities",
    definition: "RFQs that satisfy the bank's registered preference filters, each with the list of criteria satisfied or not. No composite score, no ordering by fit; default sort is closing time.",
    source: "Financing service", scope: "RFQs matching the tenant's registered preferences.",
    drillDownTab: "opportunities", emptyState: "No financing RFQs match your preferences.",
    accessibility: "Financing RFQs with satisfied/unsatisfied criteria checklist, sorted by closing time.", visibilityObjects: ["financing_bids_credit_intelligence"], nonMarketplace: true,
  }),
  card({
    id: "BANK-02", portal: "bank", title: "My bids and loans",
    definition: "Bids (active, outbid, expired) and active loans with repayment schedule.",
    source: "Financing service", scope: "The tenant's own bids and loans.",
    drillDownTab: "portfolio", emptyState: "No bids or active loans.",
    accessibility: "Your bids by status and active loans with repayment schedule.", visibilityObjects: ["financing_bids_credit_intelligence"],
  }),
  card({
    id: "BANK-03", portal: "bank", title: "Instruments",
    definition: "Letters of credit, back-to-back LC, bank payment obligation and documentary-matching status.",
    source: "LC engine", scope: "Instruments issued or confirmed by the tenant.",
    drillDownTab: "lc-management", emptyState: "No instruments in process.",
    accessibility: "LC, back-to-back LC and BPO with matching status.", visibilityObjects: ["booking_bl_ebl_release"],
  }),
  card({
    id: "BANK-04", portal: "bank", title: "Settlement instructions",
    definition: "pain.001 dispatched, pain.002 accepted, executed, camt.054 or gpi confirmed, UNKNOWN legs, returns and recalls.",
    source: "Bank Settlement Gateway", scope: "Instructions the bank executes.",
    drillDownTab: "settlement", emptyState: "No settlement instructions in flight.",
    accessibility: "Settlement instructions by ISO 20022 status.", visibilityObjects: ["payment_legs_bank_evidence"],
  }),
  card({
    id: "BANK-05", portal: "bank", title: "Mandates",
    definition: "Payer mandates active, expiring, revoked, with capability tier (Section 27.5).",
    source: "Mandate registry", scope: "Mandates naming the tenant.",
    drillDownTab: "compliance", emptyState: "No payer mandates.",
    accessibility: "Payer mandates by state with capability tier.", visibilityObjects: ["payment_legs_bank_evidence"],
  }),
  card({
    id: "BANK-06", portal: "bank", title: "Reconciliation queue",
    definition: "Items below the 95 percent auto-reconcile confidence, awaiting review.",
    source: "Reconciliation engine", scope: "The tenant's own reconciliation items.",
    drillDownTab: "settlement", emptyState: "No items awaiting reconciliation review.",
    accessibility: "Reconciliation items below auto-reconcile confidence.", visibilityObjects: ["payment_legs_bank_evidence"],
  }),
  card({
    id: "BANK-07", portal: "bank", title: "Collateral and margin",
    definition: "Collateral value, LTV, margin calls issued and responses.",
    source: "Collateral service", scope: "Collateral held by the tenant.",
    drillDownTab: "collateral", emptyState: "No collateral or margin calls.",
    accessibility: "Collateral value, LTV and margin call status.", visibilityObjects: ["financing_bids_credit_intelligence"],
  }),
  card({
    id: "BANK-08", portal: "bank", title: "Financed trades monitor",
    definition: "Milestones of financed trades; material amendments flagged; holds.",
    source: "Event spine", scope: "Trades financed by the tenant.",
    drillDownTab: "milestones", emptyState: "No financed trades to monitor.",
    accessibility: "Financed-trade milestones with amendments and holds.", visibilityObjects: ["milestones"],
  }),
  card({
    id: "BANK-09", portal: "bank", title: "Fraud and compliance holds",
    definition: "Fraud radar alerts, sanctions and compliance holds on instructions.",
    source: "Compliance service", scope: "Alerts on the tenant's instructions.",
    drillDownTab: "fraud-radar", emptyState: "No fraud or compliance holds.",
    accessibility: "Fraud radar alerts and compliance holds.", visibilityObjects: ["disputes_evidence_packages"],
  }),
  card({
    id: "BANK-10", portal: "bank", title: "Connectivity and capability",
    definition: "Message endpoint health, key validity, bank capability tier, last test.",
    source: "Bank registry", scope: "The tenant's own connectivity.",
    drillDownTab: "command", emptyState: "No connectivity registered.",
    accessibility: "Message endpoint health and capability tier.", visibilityObjects: ["audit_trail_loom"],
  }),
  card({
    id: "BANK-11", portal: "bank", title: "FX availability and cover",
    definition: "Bank-executed FX quotes and cover only; SGTX never represents balances or rates as authoritative.",
    source: "FX adapter", scope: "FX executed by the tenant.",
    drillDownTab: "settlement", emptyState: "No FX quotes or cover.",
    accessibility: "Bank-executed FX quotes and cover status.", visibilityObjects: ["payment_legs_bank_evidence"],
  }),
  card({
    id: "BANK-12", portal: "bank", title: "Documentary presentations",
    definition: "Documents presented, accepted or discrepant under LC, collection or acceptance instruments (WS-5.9B).",
    source: "LC engine", scope: "Presentations under the tenant's instruments.",
    drillDownTab: "lc-management", emptyState: "No documentary presentations.",
    accessibility: "Documentary presentations with acceptance status.", visibilityObjects: ["booking_bl_ebl_release"], stations: ["WS-5.9B"],
  }),
  card({
    id: "BANK-13", portal: "bank", title: "Credit information requests",
    definition: "Requests for credit information from sellers, answered within the bank's own rules (WS-2.6).",
    source: "Credit service", scope: "Credit information requests addressed to the tenant.",
    drillDownTab: "compliance", emptyState: "No credit information requests.",
    accessibility: "Seller credit information requests with response state.", visibilityObjects: ["credit_exposure_cover"], stations: ["WS-2.6"],
  }),
  card({
    id: "BANK-14", portal: "bank", title: "Financing unwind",
    definition: "Unwind steps after cancellation of a financed trade (WS-3.5).",
    source: "Financing service", scope: "Financing held by the tenant on cancelled trades.",
    drillDownTab: "portfolio", emptyState: "No financing unwind in progress.",
    accessibility: "Unwind steps after cancellation of financed trades.", visibilityObjects: ["financing_bids_credit_intelligence"], stations: ["WS-3.5"],
  }),
];

// ─────────────────────────────────────────────────────────────────────────────
// §31.12 PFI — Financier Portal, Private (9 cards)
// ─────────────────────────────────────────────────────────────────────────────
const PFI_CARDS: DashboardCardDef[] = [
  card({
    id: "PFI-01", portal: "pfi", title: "Financing opportunities",
    definition: "RFQs satisfying registered preference filters, with satisfied criteria listed. No score, no fit ordering.",
    source: "Financing service", scope: "RFQs matching the tenant's registered preferences.",
    drillDownTab: "opportunities", emptyState: "No financing RFQs match your preferences.",
    accessibility: "Financing RFQs with satisfied criteria, no score.", visibilityObjects: ["financing_bids_credit_intelligence"], nonMarketplace: true,
  }),
  card({
    id: "PFI-02", portal: "pfi", title: "My bids and loans",
    definition: "Bid status and active loans, co-financing allocation.",
    source: "Financing service", scope: "The tenant's own bids and loans.",
    drillDownTab: "portfolio", emptyState: "No bids or active loans.",
    accessibility: "Your bids and loans with co-financing allocation.", visibilityObjects: ["financing_bids_credit_intelligence"],
  }),
  card({
    id: "PFI-03", portal: "pfi", title: "Portfolio exposure",
    definition: "Exposure by borrower, commodity, corridor and tenor; concentration limits set by the financier.",
    source: "Portfolio service", scope: "The tenant's own portfolio.",
    drillDownTab: "compliance", emptyState: "No exposure recorded.",
    accessibility: "Portfolio exposure by borrower, commodity, corridor and tenor.", visibilityObjects: ["financing_bids_credit_intelligence"],
  }),
  card({
    id: "PFI-04", portal: "pfi", title: "Collateral tracking",
    definition: "Collateral value, LTV and release evidence.",
    source: "Collateral service", scope: "Collateral held by the tenant.",
    // §31.12 PFI Operations workspace maps "Collateral Tracking" to the
    // portal's shipments tab (goods in transit are the collateral); the tab
    // count stays 13 per the §31.3 matrix.
    drillDownTab: "shipments", emptyState: "No collateral tracked.",
    accessibility: "Collateral value, LTV and release evidence.", visibilityObjects: ["financing_bids_credit_intelligence"],
  }),
  card({
    id: "PFI-05", portal: "pfi", title: "Repayments due and received",
    definition: "Repayment triggers, allocation per financier, camt.054 evidence.",
    source: "Settlement ledger", scope: "The tenant's own repayments.",
    drillDownTab: "financed-trades", emptyState: "No repayments due.",
    accessibility: "Repayment triggers and received amounts with evidence.", visibilityObjects: ["payment_legs_bank_evidence"],
  }),
  card({
    id: "PFI-06", portal: "pfi", title: "Financed companies",
    definition: "Directory of borrowers the financier has financed (not a discovery list).",
    source: "Financing service", scope: "Borrowers with an existing financing relationship.",
    drillDownTab: "borrowers", emptyState: "No financed companies yet.",
    accessibility: "Borrowers you have financed (relationship directory, not discovery).", visibilityObjects: ["financing_bids_credit_intelligence"], nonMarketplace: true,
  }),
  card({
    id: "PFI-07", portal: "pfi", title: "Milestones of financed trades",
    definition: "Verified milestones and holds relevant to collateral.",
    source: "Event spine", scope: "Trades financed by the tenant.",
    drillDownTab: "milestones", emptyState: "No financed trades to monitor.",
    accessibility: "Verified milestones and holds on financed trades.", visibilityObjects: ["milestones"],
  }),
  card({
    id: "PFI-08", portal: "pfi", title: "Licence and perimeter",
    definition: "Licence or exemption status and jurisdictions in scope.",
    source: "Provider registry", scope: "The tenant's own licence perimeter.",
    drillDownTab: "compliance", emptyState: "No licence or perimeter recorded.",
    accessibility: "Licence or exemption status and jurisdictions in scope.", visibilityObjects: ["trust_reputation"],
  }),
  card({
    id: "PFI-09", portal: "pfi", title: "Financing unwind",
    definition: "Unwind steps after cancellation or assignment of a financed trade (WS-3.5, WS-5.9B).",
    source: "Financing service", scope: "Financing held by the tenant on cancelled or assigned trades.",
    drillDownTab: "portfolio", emptyState: "No financing unwind in progress.",
    accessibility: "Unwind steps after cancellation or assignment.", visibilityObjects: ["financing_bids_credit_intelligence"], stations: ["WS-3.5", "WS-5.9B"],
  }),
];

// ─────────────────────────────────────────────────────────────────────────────
// §31.13 GOV — Government (16 cards)
// ─────────────────────────────────────────────────────────────────────────────
const GOV_CARDS: DashboardCardDef[] = [
  card({
    id: "GOV-01", portal: "gov", title: "National trade flow",
    definition: "Aggregated flows by corridor, commodity and status within the authority's jurisdiction; aggregate only.",
    source: "Analytics", scope: "Aggregates within the authority's jurisdiction.",
    drillDownTab: "trade-flow", emptyState: "No flows within your jurisdiction yet.",
    accessibility: "Aggregated trade flows by corridor, commodity and status.", visibilityObjects: ["milestones"], nonMarketplace: true,
  }),
  card({
    id: "GOV-02", portal: "gov", title: "Live trade monitor",
    definition: "Trades in scope with station status, holds and exceptions, role-redacted.",
    source: "Event spine", scope: "Trades within the authority's legal scope.",
    // AUDIT FIX (duplication): drills into "trade-flow" (National Trade Flow —
    // the superset screen) now that the duplicate bare "shipments" tab was
    // removed from the gov portal.
    drillDownTab: "trade-flow", emptyState: "No trades in scope.",
    accessibility: "In-scope trades with station status and holds (role-redacted).", visibilityObjects: ["milestones"],
  }),
  card({
    id: "GOV-03", portal: "gov", title: "Shipment milestones",
    definition: "Verified milestones with evidence class and source authority.",
    source: "Event spine", scope: "Milestones within the authority's legal scope.",
    drillDownTab: "milestones", emptyState: "No milestones in scope.",
    accessibility: "Verified milestones with evidence class and source authority.", visibilityObjects: ["milestones"],
  }),
  card({
    id: "GOV-04", portal: "gov", title: "Document verification queue",
    definition: "Certificates and documents awaiting verification or revocation check.",
    source: "Document service", scope: "Verifications within the authority's scope.",
    drillDownTab: "documents", emptyState: "No documents awaiting verification.",
    accessibility: "Certificates and documents awaiting verification.", visibilityObjects: ["customs_declarations_correspondence"],
  }),
  card({
    id: "GOV-05", portal: "gov", title: "Customs assessment",
    definition: "Assessments issued, due, acknowledged; acknowledgements are authority evidence consumed by WS-5.8 and WS-5.12.",
    source: "Government gateway", scope: "Assessments within the authority's scope.",
    drillDownTab: "customs", emptyState: "No assessments due.",
    accessibility: "Customs assessments issued, due and acknowledged.", visibilityObjects: ["customs_declarations_correspondence"], stations: ["WS-5.8", "WS-5.12"],
  }),
  card({
    id: "GOV-06", portal: "gov", title: "Food safety",
    definition: "Consignments needing sampling, inspection or clearance by the food-safety authority.",
    source: "Government gateway", scope: "Consignments within the food-safety authority's scope.",
    drillDownTab: "food-safety", emptyState: "No consignments needing food-safety action.",
    accessibility: "Consignments needing sampling, inspection or clearance.", visibilityObjects: ["laboratory_requests_results"],
  }),
  card({
    id: "GOV-07", portal: "gov", title: "FX and settlement oversight",
    definition: "Foreign-exchange related reporting and repatriation items as defined by the Jurisdiction Pack.",
    source: "Compliance service", scope: "FX reporting within the authority's scope.",
    drillDownTab: "fx", emptyState: "No FX or repatriation items in scope.",
    accessibility: "FX-related reporting and repatriation items.", visibilityObjects: ["payment_legs_bank_evidence"],
  }),
  card({
    id: "GOV-08", portal: "gov", title: "Integration health",
    definition: "Adapter class, readiness label and last successful exchange per authority interface.",
    source: "Gateway registry", scope: "Authority interfaces of the tenant.",
    drillDownTab: "integrations", emptyState: "No authority interfaces registered.",
    accessibility: "Adapter class, readiness label and last exchange per interface.", visibilityObjects: ["audit_trail_loom"],
  }),
  card({
    id: "GOV-09", portal: "gov", title: "Governance evidence",
    definition: "Governor decisions, OPA policies and Loom verification status (read-only).",
    source: "Governor, Loom", scope: "Governance evidence (read-only).",
    drillDownTab: "loom", emptyState: "No governance evidence recorded.",
    accessibility: "Governor decisions, OPA policies and Loom status (read-only).", visibilityObjects: ["audit_trail_loom"],
  }),
  card({
    id: "GOV-10", portal: "gov", title: "Suspicious activity",
    definition: "Reports and FIU filings queue within the authority's role.",
    source: "Compliance service", scope: "SAR/FIU queue within the authority's role.",
    drillDownTab: "sar", emptyState: "No suspicious activity reports.",
    accessibility: "Suspicious activity reports and FIU filings queue.", visibilityObjects: ["disputes_evidence_packages"],
  }),
  card({
    id: "GOV-11", portal: "gov", title: "Regulatory change",
    definition: "Pending and effective regulatory changes with snapshots.",
    source: "Regulatory service", scope: "Regulatory changes within the authority's jurisdiction.",
    drillDownTab: "regulatory-change", emptyState: "No pending regulatory changes.",
    accessibility: "Pending and effective regulatory changes.", visibilityObjects: ["customs_declarations_correspondence"],
  }),
  card({
    id: "GOV-12", portal: "gov", title: "Disputes oversight",
    definition: "Dispute cases within scope, evidence packages, court evidence requests.",
    source: "Dispute service", scope: "Disputes within the authority's scope.",
    drillDownTab: "disputes", emptyState: "No disputes in scope.",
    accessibility: "Dispute cases, evidence packages and court requests.", visibilityObjects: ["disputes_evidence_packages"],
  }),
  card({
    id: "GOV-13", portal: "gov", title: "Certificate issuance queue",
    definition: "Certificate requests, inputs received, issued and verified at source (WS-5.2A).",
    source: "Document service", scope: "Certificate requests within the authority's scope.",
    drillDownTab: "documents", emptyState: "No certificate requests.",
    accessibility: "Certificate requests, inputs and issuance state.", visibilityObjects: ["customs_declarations_correspondence"], stations: ["WS-5.2A"],
  }),
  card({
    id: "GOV-14", portal: "gov", title: "Tax and proceeds oversight",
    definition: "Tax invoice and proceeds evidence required by the pack, within the authority's scope (WS-6.3).",
    source: "Compliance service", scope: "Tax and proceeds evidence within the authority's scope.",
    drillDownTab: "fx", emptyState: "No tax or proceeds items in scope.",
    accessibility: "Tax invoice and proceeds evidence oversight.", visibilityObjects: ["payment_legs_bank_evidence"], stations: ["WS-6.3"],
  }),
  card({
    id: "GOV-15", portal: "gov", title: "Border and transit oversight",
    definition: "Border and transit events and holds within the authority's scope (WS-5.7A).",
    source: "Government gateway", scope: "Border events within the authority's scope.",
    drillDownTab: "transport", emptyState: "No border events in scope.",
    accessibility: "Border and transit events and holds.", visibilityObjects: ["milestones"], stations: ["WS-5.7A"],
  }),
  card({
    id: "GOV-16", portal: "gov", title: "Registrations and permits oversight",
    definition: "Registrations and permits within the authority's scope (WS-0.9, WS-2.8).",
    source: "Registry", scope: "Registrations within the authority's scope.",
    drillDownTab: "documents", emptyState: "No registrations or permits in scope.",
    accessibility: "Registrations and permits oversight.", visibilityObjects: ["customs_declarations_correspondence"], stations: ["WS-0.9", "WS-2.8"],
  }),
];

// ─────────────────────────────────────────────────────────────────────────────
// §31.14 ADM — Platform Admin (14 cards)
// ─────────────────────────────────────────────────────────────────────────────
const ADM_CARDS: DashboardCardDef[] = [
  card({
    id: "ADM-01", portal: "admin", title: "Platform health and SLA",
    definition: "Service health, error budgets, SLA status, per-trade service credits (Section 21.11).",
    source: "Observability", scope: "Platform-wide health (admin only).",
    drillDownTab: "metrics", emptyState: "No health data yet.",
    accessibility: "Service health, error budgets and SLA status.", visibilityObjects: ["audit_trail_loom"],
  }),
  card({
    id: "ADM-02", portal: "admin", title: "Registration queue",
    definition: "Tenant, bank and provider onboarding awaiting review (KYB tiers, capability evidence).",
    source: "Onboarding service", scope: "Platform onboarding queue (admin only).",
    drillDownTab: "registration-queue", emptyState: "No registrations awaiting review.",
    accessibility: "Onboarding registrations awaiting review.", visibilityObjects: ["trust_reputation"],
  }),
  card({
    id: "ADM-03", portal: "admin", title: "Multisig approvals",
    definition: "Class A approvals pending (2-of-3; constitutional 3-of-5) with proposal hash and expiry.",
    source: "Governance service", scope: "Platform governance (admin only).",
    drillDownTab: "multisig", emptyState: "No multisig approvals pending.",
    accessibility: "Class A multisig approvals pending with hash and expiry.", visibilityObjects: ["audit_trail_loom"],
  }),
  card({
    id: "ADM-04", portal: "admin", title: "Incidents and threat findings",
    definition: "Open incidents, severity, owner, and automated penetration-test findings.",
    source: "Security service", scope: "Platform incidents (admin only).",
    drillDownTab: "incidents", emptyState: "No open incidents.",
    accessibility: "Open incidents with severity and owner; threat findings.", visibilityObjects: ["audit_trail_loom"],
  }),
  card({
    id: "ADM-05", portal: "admin", title: "Governor audit",
    definition: "Decision volumes, DENY and CONDITIONAL rates, anomalies, Loom chain verification.",
    source: "Governor, Loom", scope: "Governor decision analytics (admin only).",
    drillDownTab: "audit", emptyState: "No Governor decisions recorded.",
    accessibility: "Governor decision volumes, DENY/CONDITIONAL rates, Loom verification.", visibilityObjects: ["audit_trail_loom"],
  }),
  card({
    id: "ADM-06", portal: "admin", title: "Fee policy and fee disputes",
    definition: "Active fee policy version, floor 0.03 and ceiling 1.50 percent of CFB check, open fee disputes.",
    source: "Fee engine", scope: "Platform fee policy (admin only).",
    drillDownTab: "fee-dispute-admin", emptyState: "No fee policy issues or disputes.",
    accessibility: "Fee policy version with bounds check and open disputes.", visibilityObjects: ["fee_decision_feelock"],
  }),
  card({
    id: "ADM-07", portal: "admin", title: "Integrations and adapters",
    definition: "Adapter classes A, B and C with readiness labels, credential models, last exchange.",
    source: "Gateway registry", scope: "Platform integrations (admin only).",
    drillDownTab: "integrations", emptyState: "No adapters registered.",
    accessibility: "Adapters by class with readiness labels and last exchange.", visibilityObjects: ["audit_trail_loom"],
  }),
  card({
    id: "ADM-08", portal: "admin", title: "Add-On library",
    definition: "Add-ons 1 to 28 with activation state, authority class and evidence status.",
    source: "Add-on registry", scope: "Platform add-ons (admin only).",
    drillDownTab: "addons-hub", emptyState: "No add-ons registered.",
    accessibility: "Add-ons 1–28 with activation state and evidence status.", visibilityObjects: ["audit_trail_loom"],
  }),
  card({
    id: "ADM-09", portal: "admin", title: "Jurisdiction packs and corridors",
    definition: "Pack lifecycle JP-0 to JP-5, effective dates, corridor readiness evidence count against 14, activation requests.",
    source: "Pack registry", scope: "Platform packs and corridors (admin only).",
    // Pack/corridor lifecycle is governance registry data (Loom-recorded);
    // the §32.8 customs-declarations object is NONE for ADM by design.
    drillDownTab: "customs-gateway-admin", emptyState: "No packs or corridors registered.",
    accessibility: "Pack lifecycle and corridor readiness evidence counts.", visibilityObjects: ["audit_trail_loom"],
  }),
  card({
    id: "ADM-10", portal: "admin", title: "Stuck trades and sagas",
    definition: "Stuck-trade ladder, human mediator queue, saga compensations in progress.",
    source: "Monitoring", scope: "Platform-wide stuck trades (admin only).",
    drillDownTab: "saga", emptyState: "No stuck trades or sagas in progress.",
    accessibility: "Stuck-trade ladder, mediator queue and saga compensations.", visibilityObjects: ["milestones"],
  }),
  card({
    id: "ADM-11", portal: "admin", title: "Fraud and trust governance",
    definition: "Fraud radar, reputation challenges, TRI disputes.",
    source: "Risk service", scope: "Platform risk governance (admin only).",
    drillDownTab: "fraud-radar", emptyState: "No fraud or trust governance items.",
    accessibility: "Fraud radar, reputation challenges and TRI disputes.", visibilityObjects: ["disputes_evidence_packages"],
  }),
  card({
    id: "ADM-12", portal: "admin", title: "Readiness register",
    definition: "Section 30 production-authorisation gates and open evidence items.",
    source: "Governance service", scope: "Platform readiness (admin only).",
    drillDownTab: "metrics", emptyState: "No readiness gates recorded.",
    accessibility: "Section 30 production-authorisation gates and open evidence.", visibilityObjects: ["audit_trail_loom"],
  }),
  card({
    id: "ADM-13", portal: "admin", title: "SGTX fee invoicing and statements",
    definition: "Fee invoices issued, statements, tax treatment per pack, disputes (WS-3.6). No funds are handled.",
    source: "Fee engine", scope: "Platform fee invoicing (admin only).",
    drillDownTab: "fee-dispute-admin", emptyState: "No fee invoices issued.",
    accessibility: "Fee invoices, statements and tax treatment per pack.", visibilityObjects: ["sgtx_fee_invoice_statement"], stations: ["WS-3.6"],
  }),
  card({
    id: "ADM-14", portal: "admin", title: "Offboarding and support cases",
    definition: "Tenant offboarding requests with open obligations, support cases with SLA clocks (WS-0.8, WS-8.2).",
    source: "Support service", scope: "Platform support and offboarding (admin only).",
    drillDownTab: "registration-queue", emptyState: "No offboarding requests or support cases.",
    accessibility: "Offboarding requests with open obligations and support cases.", visibilityObjects: ["cancellation_termination_records"], stations: ["WS-0.8", "WS-8.2"],
  }),
];

// ─────────────────────────────────────────────────────────────────────────────
// §31.15 MP — External Integration Platform (7 cards)
// ─────────────────────────────────────────────────────────────────────────────
const MP_CARDS: DashboardCardDef[] = [
  card({
    id: "MP-01", portal: "marketplace-partner", title: "Leads and attribution",
    definition: "Referrals submitted by the partner's users, status, attribution and the 72-hour acknowledgement window.",
    source: "Partner service", scope: "The partner's own leads.",
    drillDownTab: "leads", emptyState: "No referrals submitted yet.",
    accessibility: "Referrals with status, attribution and acknowledgement window.", visibilityObjects: ["partner_leads_keys_webhooks"], nonMarketplace: true,
  }),
  card({
    id: "MP-02", portal: "marketplace-partner", title: "Webhook delivery health",
    definition: "Delivery success, retries, signature failures, last event.",
    source: "Webhook service", scope: "The partner's own webhook endpoints.",
    drillDownTab: "webhooks", emptyState: "No webhook deliveries recorded.",
    accessibility: "Webhook delivery success, retries and signature failures.", visibilityObjects: ["partner_leads_keys_webhooks"],
  }),
  card({
    id: "MP-03", portal: "marketplace-partner", title: "API key usage",
    definition: "Key status, rate usage, errors by key.",
    source: "API gateway", scope: "The partner's own API keys.",
    drillDownTab: "api-keys", emptyState: "No API keys registered.",
    accessibility: "API key status, rate usage and errors.", visibilityObjects: ["partner_leads_keys_webhooks"],
  }),
  card({
    id: "MP-04", portal: "marketplace-partner", title: "Revenue attribution",
    definition: "Revenue-share statement for attributed trades, open attribution disputes.",
    source: "Partner ledger", scope: "The partner's own attributed trades.",
    drillDownTab: "revenue", emptyState: "No attributed revenue yet.",
    accessibility: "Revenue-share statements and attribution disputes.", visibilityObjects: ["partner_leads_keys_webhooks"],
  }),
  card({
    id: "MP-05", portal: "marketplace-partner", title: "Sandbox",
    definition: "Sandbox status and test results.",
    source: "Sandbox", scope: "The partner's own sandbox.",
    drillDownTab: "sandbox", emptyState: "Sandbox not configured.",
    accessibility: "Sandbox status and test results.", visibilityObjects: ["partner_leads_keys_webhooks"],
  }),
  card({
    id: "MP-06", portal: "marketplace-partner", title: "Agreement",
    definition: "Revenue-share agreement status, version and renewal.",
    source: "Contract service", scope: "The partner's own agreement.",
    drillDownTab: "agreement", emptyState: "No revenue-share agreement on file.",
    accessibility: "Revenue-share agreement status, version and renewal.", visibilityObjects: ["partner_leads_keys_webhooks"],
  }),
  card({
    id: "MP-07", portal: "marketplace-partner", title: "Support and offboarding",
    definition: "Partner support cases and offboarding status (WS-0.8, WS-8.2).",
    source: "Support service", scope: "The partner's own cases.",
    drillDownTab: "company-admin", emptyState: "No support cases or offboarding in progress.",
    accessibility: "Support cases and offboarding status.", visibilityObjects: ["partner_leads_keys_webhooks"], stations: ["WS-0.8", "WS-8.2"],
  }),
];

// ─────────────────────────────────────────────────────────────────────────────
// Registry assembly & lookups
// ─────────────────────────────────────────────────────────────────────────────

export const DASHBOARD_CARDS: readonly DashboardCardDef[] = [
  ...BUY_CARDS, ...SEL_CARDS, ...LSP_CARDS, ...SHIP_CARDS, ...LAB_CARDS,
  ...QC_CARDS, ...CBR_CARDS, ...BANK_CARDS, ...PFI_CARDS, ...GOV_CARDS,
  ...ADM_CARDS, ...MP_CARDS,
];

/** §31.4–31.15 expected per-portal card counts (AT-D-G1). */
export const CARD_COUNTS_BY_PORTAL: Record<DashboardPortalId, number> = {
  "trader-buyer": 17, "trader-seller": 22, lsp: 17, ship: 16, lab: 11, qc: 10,
  cbr: 16, bank: 14, pfi: 9, gov: 16, admin: 14, "marketplace-partner": 7,
};

export const CARDS_BY_PORTAL: ReadonlyMap<DashboardPortalId, DashboardCardDef[]> = (() => {
  const m = new Map<DashboardPortalId, DashboardCardDef[]>();
  for (const c of DASHBOARD_CARDS) {
    const list = m.get(c.portal) ?? [];
    list.push(c);
    m.set(c.portal, list);
  }
  return m;
})();

export const CARD_BY_ID: ReadonlyMap<string, DashboardCardDef> = new Map(
  DASHBOARD_CARDS.map((c) => [c.id, c]),
);

export function getCard(id: string): DashboardCardDef | undefined {
  return CARD_BY_ID.get(id);
}

export function cardsForPortal(portal: DashboardPortalId): DashboardCardDef[] {
  return CARDS_BY_PORTAL.get(portal) ?? [];
}

/** Portal registry codes ↔ dashboard portal ids (12 portals). */
export const PORTAL_CODE_TO_DASHBOARD_ID: Record<PortalCode, DashboardPortalId | null> = {
  BUY: "trader-buyer", SEL: "trader-seller", LSP: "lsp", SHIP: "ship", LAB: "lab",
  QC: "qc", CBR: "cbr", BANK: "bank", PFI: "pfi", GOV: "gov", ADM: "admin",
  MP: "marketplace-partner", SYSTEM: null,
};

export const DASHBOARD_ID_TO_PORTAL_CODE: Record<DashboardPortalId, Exclude<PortalCode, "SYSTEM">> = {
  "trader-buyer": "BUY", "trader-seller": "SEL", lsp: "LSP", ship: "SHIP", lab: "LAB",
  qc: "QC", cbr: "CBR", bank: "BANK", pfi: "PFI", gov: "GOV", admin: "ADM",
  "marketplace-partner": "MP",
};

// ─────────────────────────────────────────────────────────────────────────────
// Import-time invariants (AT-D-G1 class — the registry can never silently drift)
// ─────────────────────────────────────────────────────────────────────────────

const MARKETPLACE_VERBS = /\b(rank|ranking|score|scoring|recommend|recommendation|match|matching)\b/i;

export function assertCardRegistryInvariants(tabRegistry?: Record<string, string[]>): void {
  // 1. Global ID uniqueness (AT-D-G1: no two portals share a card ID).
  const seen = new Set<string>();
  for (const c of DASHBOARD_CARDS) {
    if (seen.has(c.id)) throw new Error(`Dashboard card registry: duplicate card ID ${c.id}`);
    seen.add(c.id);
  }
  // 2. Per-portal counts match §31.4–31.15 exactly.
  for (const [portal, expected] of Object.entries(CARD_COUNTS_BY_PORTAL) as Array<[DashboardPortalId, number]>) {
    const actual = cardsForPortal(portal).length;
    if (actual !== expected) {
      throw new Error(`Dashboard card registry: portal ${portal} must have ${expected} cards, found ${actual}`);
    }
  }
  // 3. Sequential IDs per portal (BUY-01…BUY-17 etc.).
  for (const [portal, count] of Object.entries(CARD_COUNTS_BY_PORTAL) as Array<[DashboardPortalId, number]>) {
    const prefix = portal === "marketplace-partner" ? "MP" : DASHBOARD_ID_TO_PORTAL_CODE[portal];
    for (let i = 1; i <= count; i++) {
      const id = `${prefix}-${String(i).padStart(2, "0")}`;
      if (!CARD_BY_ID.has(id)) throw new Error(`Dashboard card registry: missing card ${id}`);
    }
  }
  // 4. Every drill-down tab exists in the portal tab registry (when provided).
  if (tabRegistry) {
    for (const c of DASHBOARD_CARDS) {
      const tabs = tabRegistry[c.portal];
      if (!tabs) throw new Error(`Dashboard card registry: no tab registry for portal ${c.portal}`);
      if (!tabs.includes(c.drillDownTab)) {
        throw new Error(`Dashboard card ${c.id} drills down to unknown tab "${c.drillDownTab}" on ${c.portal}`);
      }
    }
  }
  // 5. DR-3/AT-D-G4: no marketplace verb in card titles.
  for (const c of DASHBOARD_CARDS) {
    if (MARKETPLACE_VERBS.test(c.title)) {
      throw new Error(`Dashboard card ${c.id} title violates DR-3 (non-marketplace): "${c.title}"`);
    }
  }
}

/** Cross-check station references against the §32.3 registry (AT-D-G11 aid). */
export function assertCardStationLinks(hasStation: (id: string) => boolean): void {
  for (const c of DASHBOARD_CARDS) {
    for (const st of c.stations ?? []) {
      if (!hasStation(st)) {
        throw new Error(`Dashboard card ${c.id} references unknown station ${st}`);
      }
    }
  }
}

// Run the registry-level invariants at import time. Tab-registry and station
// cross-checks run in the API route / compute layer where those modules exist.
assertCardRegistryInvariants();
