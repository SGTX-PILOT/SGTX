// SGTX Logistics Intelligence Engine
// =========================================================================
// COO/CTO/Logistics-Expert canonical reference (2026-11-22).
// Single source of truth for:
//   1. MODE × INCOTERM compatibility — which logistics arrangements (A/B/C)
//      are allowed / recommended / discouraged under each Incoterm 2020.
//   2. Customs broker selection rules — who picks the broker, and when the
//      broker is SEPARATE from the logistics provider (mode-dependent).
//   3. Country jurisdiction requirements — the step-by-step logistics
//      sequence per country (export & import).
//   4. LSP booking data package — the exact information payload providers
//      receive so they can book and perform services correctly.
//   5. Quote gating — under which Incoterms the seller CANNOT submit a quote
//      until full quotes from logistics providers + customs clearance are
//      received (mode + incoterm + shipping-type dependent).
//
// All UI surfaces (buyer Step 5, seller QuoteBuilder, LSP RFQ screen,
// CBR portal) read from THIS module so the rules live in ONE place.

import { getIncotermResponsibility } from "./incoterms/responsibility-engine";

// ─── 1. MODE × INCOTERM COMPATIBILITY ────────────────────────────────────

export type ArrangementMode = "A" | "B" | "C";

export interface ModeCompatibility {
  mode: ArrangementMode;
  label: string;
  /** Allowed under this incoterm? */
  allowed: "YES" | "PREFERRED" | "LIMITED" | "NO";
  rationale: string;
}

export function modeCompatibilityForIncoterm(incoterm: string): {
  incoterm: string;
  modes: ModeCompatibility[];
  sellerMustProcure: string[];
} {
  const r = getIncotermResponsibility(incoterm);
  if (!r) return { incoterm, modes: [], sellerMustProcure: [] };

  // Seller-procured services = things the SELLER must buy under the incoterm.
  const sellerServices = r.mandatoryServices.filter(s => s.payer === "SELLER").map(s => s.service);
  const buyerServices = r.mandatoryServices.filter(s => s.payer === "BUYER").map(s => s.service);

  // MODE A (seller arranges) makes sense when the seller is the payer for most services.
  const modeAStatus: "YES" | "PREFERRED" | "LIMITED" | "NO" =
    sellerServices.length >= 2 && r.customsExportResponsible === "SELLER"
      ? (r.sellerFreight ? "PREFERRED" : "YES")   // CIF/CFR/CIP/CPT/DDP/DPU → A preferred
      : sellerServices.length > 0 ? "LIMITED"      // FCA/FOB/FAS → A limited (origin only)
      : "NO";                                       // EXW → A makes no sense

  // MODE B (LSP arranges) always allowed — the LSP can act for either party.
  const modeBStatus: "YES" | "PREFERRED" | "LIMITED" | "NO" =
    sellerServices.length === 0 ? "YES" : "YES"; // B is universally viable

  // MODE C (ship line arranges) strongest when the carrier runs door-to-door
  // (CIF/CFR/CIP/CPT/DAP/DDP seller-freight incoterms; or FOB with buyer freight
  // where the buyer books the line directly).
  const modeCStatus: "YES" | "PREFERRED" | "LIMITED" | "NO" =
    r.sellerFreight ? "PREFERRED" : (r.incoterm === "FOB" || r.incoterm === "FAS" ? "YES" : "LIMITED");

  return {
    incoterm: r.incoterm,
    modes: [
      {
        mode: "A",
        label: "Seller arranges",
        allowed: modeAStatus,
        rationale:
          modeAStatus === "PREFERRED"
            ? `Under ${incoterm} the seller pays ${sellerServices.length} services (freight=${r.sellerFreight}, export clearance=seller). Seller self-arranging (Mode A) is the natural fit — seller quotes origin+freight as one price.`
            : modeAStatus === "LIMITED"
              ? `Seller only pays origin services (${sellerServices.filter(s => s !== "CUSTOMS_BROKERAGE_IMPORT").join(", ")}). Mode A covers origin-side only — buyer still arranges freight.`
              : `Under ${incoterm} the seller arranges NOTHING (EXW). Mode A not applicable.`,
      },
      {
        mode: "B",
        label: "LSP arranges",
        allowed: modeBStatus,
        rationale:
          "A Logistics Service Provider can be assigned by either party under any Incoterm. The LSP quotes transport separately and its RFQ reaches the LSP portal with the full booking package.",
      },
      {
        mode: "C",
        label: "Ship line arranges",
        allowed: modeCStatus,
        rationale:
          modeCStatus === "PREFERRED"
            ? `Under ${incoterm} the seller pays main carriage — booking the shipping line directly (Mode C, door-to-door or port-to-port) is the natural fit.`
            : modeCStatus === "YES"
              ? `Under ${incoterm} the buyer books the main carriage — the buyer (or seller on buyer's behalf) can contract the ship line directly.`
              : `Carrier-direct booking is limited under ${incoterm} — an LSP (Mode B) is usually the better orchestrator.`,
      },
    ],
    sellerMustProcure: sellerServices,
  };
}

// ─── 2. CUSTOMS BROKER SELECTION RULES ────────────────────────────────────

export interface BrokerSelectionRule {
  incoterm: string;
  /** Who selects the EXPORT customs broker. */
  exportBrokerChooser: "SELLER" | "BUYER";
  /** Who selects the IMPORT customs broker. */
  importBrokerChooser: "SELLER" | "BUYER";
  /** Who PAYS each broker. */
  exportBrokerPayer: "SELLER" | "BUYER";
  importBrokerPayer: "SELLER" | "BUYER";
  /** Can the customs broker be the SAME company as the logistics provider
   *  (e.g. freight forwarder offering clearance)? */
  brokerCanBeLsp: boolean;
  /** When must the broker be a SEPARATE licensed entity from the LSP? */
  separationRequired: string;
}

export function brokerSelectionRules(incoterm: string): BrokerSelectionRule | null {
  const r = getIncotermResponsibility(incoterm);
  if (!r) return null;
  const buyerPaysImport = r.customsImportResponsible === "BUYER";
  const sellerPaysImport = r.customsImportResponsible === "SELLER"; // DDP
  return {
    incoterm: r.incoterm,
    exportBrokerChooser: r.customsExportResponsible,
    importBrokerChooser: r.customsImportResponsible,
    exportBrokerPayer: r.customsExportResponsible,
    importBrokerPayer: r.customsImportResponsible,
    // In most jurisdictions a freight forwarder MAY act as customs broker
    // (EG: CargoX-licensed forwarders; EU: fiscal representative). Only when
    // the country mandates a licensed standalone broker (e.g. Egypt Nafeza ACID
    // registration, some GCC) is separation REQUIRED.
    brokerCanBeLsp: true,
    separationRequired:
      sellerPaysImport
        ? `DDP: the seller pays import duties — in jurisdictions requiring a local licensed broker (EG Nafeza ACID, SA, some GCC), the broker MUST be a separate locally-licensed entity from the LSP.`
        : buyerPaysImport
          ? "Default: the buyer's freight forwarder may act as import broker (common in EU/DE where the forwarder holds a customs licence). Separation is required only if the destination country mandates a licensed standalone broker (e.g. Egypt ACID, China CCC-specific agencies)."
          : "Broker selection follows the customs responsibility above.",
  };
}

// ─── 3. COUNTRY JURISDICTION STEPS ────────────────────────────────────────

export interface CountryJurisdiction {
  code: string;
  name: string;
  side: "EXPORT" | "IMPORT";
  steps: { order: number; title: string; detail: string; system?: string }[];
  /** Broker licensing note. */
  brokerNote: string;
}

export const COUNTRY_JURISDICTIONS: CountryJurisdiction[] = [
  {
    code: "EG", name: "Egypt", side: "EXPORT",
    brokerNote: "Customs broker MUST be ACID-registered (Nafeza/CargoX licensed). Forwarders with ACID licences may combine freight+clearance; without ACID a separate licensed broker is mandatory.",
    steps: [
      { order: 1, title: "ACID registration", detail: "The exporter (seller) must have an ACID number (Advanced Cargo Information Declaration) registered with Egyptian Customs via Nafeza.", system: "Nafeza / CargoX" },
      { order: 2, title: "Pre-shipment filing (ACID)", detail: "CargoX ACID pre-shipment data must be filed BEFORE loading: shipper ACID, consignee EORI/VAT, HS codes, values.", system: "CargoX" },
      { order: 3, title: "Export declaration (SAD/Export 13)", detail: "Customs broker files the export declaration through Nafeza after ACID validation.", system: "Nafeza" },
      { order: 4, title: "Inspection & release at origin port", detail: "Physical inspection may apply (risk-based). Release issued → container may be gated in at Alexandria/Damietta/Ain Sokhna.", system: "Nafeza" },
      { order: 5, title: "VGM + gate-in", detail: "Verified Gross Mass submitted; container gates in; shipping line confirms load list.", system: "Carrier" },
    ],
  },
  {
    code: "EG", name: "Egypt", side: "IMPORT",
    brokerNote: "Import clearance requires a locally ACID-licensed broker. Foreign LSPs cannot self-clear.",
    steps: [
      { order: 1, title: "Import manifest match", detail: "Carrier manifest must match ACID pre-shipment data on arrival; discrepancies trigger holds.", system: "Nafeza" },
      { order: 2, title: "Import declaration", detail: "Broker files import declaration; duties/taxes assessed (Egypt VAT 14% + applicable surcharges).", system: "Nafeza" },
      { order: 3, title: "Release + delivery order", detail: "Release issued after payment; delivery order from carrier enables terminal pickup.", system: "Nafeza / Terminal" },
    ],
  },
  {
    code: "DE", name: "Germany", side: "IMPORT",
    brokerNote: "Freight forwarders with a German customs licence commonly act as brokers (Art. 18 UStG fiscal rep where needed). No mandatory separation; standalone brokers optional.",
    steps: [
      { order: 1, title: "ENS (Entry Summary Declaration)", detail: "Carrier/filer submits ENS to German customs before arrival (ocean: 24h rule for EU-bound).", system: "AIS / EU Customs" },
      { order: 2, title: "MRN import declaration", detail: "Broker files import declaration → MRN issued. Tariff per EU TARIC; VAT (19%) + duty per HS.", system: "ATLAS / TARIC" },
      { order: 3, title: "Release + free circulation", detail: "Release into free circulation; duties via direct debit. Terminal THC then drayage to buyer.", system: "ATLAS" },
    ],
  },
  {
    code: "NL", name: "Netherlands", side: "IMPORT",
    brokerNote: "Rotterdam/Amsterdam: forwarder-licensed brokers common; separate broker optional.",
    steps: [
      { order: 1, title: "ENS + port arrival", detail: "ENS filed; arrival at Rotterdam/Amsterdam terminal.", system: "AIS" },
      { order: 2, title: "Import declaration (AGS)", detail: "Dutch import declaration via AGS; EU tariff + 21% VAT (Art. 23 deferment optional).", system: "AGS" },
      { order: 3, title: "Release + delivery", detail: "Release + terminal delivery; common NL/German hinterland drayage.", system: "Terminal" },
    ],
  },
  {
    code: "IT", name: "Italy", side: "IMPORT",
    brokerNote: "Licensed customs broker (spedizioniere doganale, D.Lgs. 174/2004) REQUIRED — LSPs/forwarders commonly hold the licence in-house; separation optional but the licence itself is mandatory. AIDA access requires eIDAS QSeal / SPID business identity.",
    steps: [
      { order: 1, title: "ENS (ICS2) + port arrival", detail: "ENS filed 24h before loading at origin (Egyptian port); arrival at Genoa/Livorno/Trieste terminal — Italian customs risk analysis before arrival.", system: "EU ICS2 / AIDA" },
      { order: 2, title: "Import declaration (AIDA/AES)", detail: "Spedizioniere doganale files the import declaration via AIDA/AES; MRN issued; TARIC duty + 22% Italian VAT.", system: "AIDA / AES" },
      { order: 3, title: "USMAF / SANESCO phyto check", detail: "Plant-origin cargo: phytosanitary border control at USMAF Genoa (SANESCO e-certification); inspection before release.", system: "SANESCO" },
      { order: 4, title: "EUR.1 preference + release", detail: "EUR.1 movement certificate under the EG-EU Association Agreement unlocks preferential duty; release + terminal delivery + hinterland drayage.", system: "AIDA" },
    ],
  },
  {
    code: "PL", name: "Poland", side: "IMPORT",
    brokerNote: "Customs agency (agencja celna) licence REQUIRED for declarations — freight forwarders with in-house agency common; separation optional but the licence itself is mandatory (KAS).",
    steps: [
      { order: 1, title: "ENS (ICS2) + port arrival", detail: "ENS filed 24h before loading at origin; arrival at Gdańsk/Gdynia terminal — KAS risk analysis before arrival.", system: "EU ICS2 / Celina" },
      { order: 2, title: "Import declaration (Celina/e-Cło)", detail: "Agencja celna files the import declaration via Celina; MRN issued; TARIC duty + 23% Polish VAT (deferred payment optional).", system: "Celina / e-Cło" },
      { order: 3, title: "PIORiN phyto check", detail: "Plant-origin cargo: phytosanitary border inspection at PIORiN Gdańsk before release.", system: "PIORiN" },
      { order: 4, title: "EUR.1 preference + release", detail: "EUR.1 movement certificate under the EG-EU Association Agreement unlocks preferential duty; release + Baltic rail/road hinterland to Warsaw/Central Europe.", system: "Celina" },
    ],
  },
  {
    code: "GR", name: "Greece", side: "IMPORT",
    brokerNote: "Licensed customs representative REQUIRED for declarations (PD 185/1988) — forwarder-representatives common; separation optional. ICIS access requires eIDAS QSeal / taxisnet business identity.",
    steps: [
      { order: 1, title: "ENS (ICS2) + port arrival", detail: "ENS filed 24h before loading at origin; arrival at Piraeus terminal — AADE risk analysis before arrival (short 3-day East Med transit leaves little slack).", system: "EU ICS2 / ICIS NET" },
      { order: 2, title: "Import declaration (ICIS NET)", detail: "Licensed representative files the import declaration via ICIS NET; MRN issued; TARIC duty + 24% Greek VAT.", system: "ICIS NET" },
      { order: 3, title: "Benaki phyto check", detail: "Plant-origin cargo: phytosanitary border inspection at Benaki Institute / Piraeus BIP before release.", system: "Benaki / RPA" },
      { order: 4, title: "EUR.1 preference + release", detail: "EUR.1 movement certificate under the EG-EU Association Agreement unlocks preferential duty; release + terminal delivery + Balkan/Central-Greece hinterland.", system: "ICIS NET" },
    ],
  },
  {
    code: "FR", name: "France", side: "IMPORT",
    brokerNote: "French customs representative (commissionnaire en douane) licence REQUIRED — freight forwarders with licence common; separation optional (DGDDI).",
    steps: [
      { order: 1, title: "ENS (ICS2) + port arrival", detail: "ENS filed 24h before loading at origin; arrival at Marseille Fos (Med direct) or Le Havre (North Europe loop) terminal — DGDDI risk analysis.", system: "EU ICS2 / DELTA" },
      { order: 2, title: "Import declaration (DELTA)", detail: "Commissionnaire en douane files the import declaration via DELTA; MRN issued; TARIC duty + 20% French VAT (ATVA deferred authorisation optional).", system: "DELTA" },
      { order: 3, title: "DGAL phyto check", detail: "Plant-origin cargo: phytosanitary border inspection at DGAL BIP (Marseille Fos / Le Havre) before release.", system: "DGAL / SICAP" },
      { order: 4, title: "EUR.1 preference + release", detail: "EUR.1 movement certificate under the EG-EU Association Agreement unlocks preferential duty; release + terminal delivery + French hinterland (rail/road/barge).", system: "DELTA" },
    ],
  },
  {
    code: "ES", name: "Spain", side: "IMPORT",
    brokerNote: "Customs representative (agente de aduanas / representante aduanero under UCC) licence REQUIRED — forwarder-agents common; separation optional (AEAT).",
    steps: [
      { order: 1, title: "ENS (ICS2) + port arrival", detail: "ENS filed 24h before loading at origin; arrival at Valencia / Algeciras / Barcelona terminal — AEAT risk analysis before arrival.", system: "EU ICS2 / SIA" },
      { order: 2, title: "Import declaration (SIA/AES)", detail: "Agente de aduanas files the import declaration via SIA/AES; MRN issued; TARIC duty + 21% Spanish VAT (deferred authorisation optional).", system: "SIA / AES" },
      { order: 3, title: "SGSAN phyto check", detail: "Plant-origin cargo: phytosanitary border inspection at SGSAN BIP (Valencia — major fruit discharge port) before release.", system: "SGSAN / RPA" },
      { order: 4, title: "EUR.1 preference + release", detail: "EUR.1 movement certificate under the EG-EU Association Agreement unlocks preferential duty; release + terminal delivery + Iberian hinterland (rail/road).", system: "SIA" },
    ],
  },
  {
    code: "SA", name: "Saudi Arabia", side: "IMPORT",
    brokerNote: "FASAH/SABER ecosystem: broker must be licensed on FASAH. Separate licensed broker effectively REQUIRED for clearance.",
    steps: [
      { order: 1, title: "SABER conformity certificate", detail: "SABER PCoC/SCoC certificates required per HS category before shipping (SASO).", system: "SABER" },
      { order: 2, title: "FASAH declaration", detail: "Broker files via FASAH; 15% VAT + customs duty + excise where applicable.", system: "FASAH" },
      { order: 3, title: "Release", detail: "Release at Jeddah/Islamic Port Dammam; delivery order then drayage.", system: "FASAH" },
    ],
  },
  {
    code: "AE", name: "UAE", side: "IMPORT",
    brokerNote: "Broker licensed with UAE Federal Customs/local emirate (Dubai Customs). Forwarder-with-licence common; separation optional.",
    steps: [
      { order: 1, title: "Manifest + declaration", detail: "Import declaration via Dubai Customs (or emirate); 5% duty + 5% VAT typical.", system: "Dubai Customs / MERSAE" },
      { order: 2, title: "Release + delivery", detail: "Release then terminal pickup at Jebel Ali.", system: "Jebel Ali" },
    ],
  },
  {
    code: "TR", name: "Turkey", side: "IMPORT",
    brokerNote: "Customs broker (gümrük müşaviri) MUST be licensed — separation from LSP effectively REQUIRED.",
    steps: [
      { order: 1, title: "Import declaration (ÇIF)", detail: "Licensed broker files; duty per TIR-forbidden TAREKS tariff; VAT 20%.", system: "BİLESİM / TAREKS" },
      { order: 2, title: "Release", detail: "Release at port (Mersin/Istanbul); then domestic transport.", system: "TAREKS" },
    ],
  },
  {
    code: "US", name: "United States", side: "IMPORT",
    brokerNote: "US Licensed Customs Broker (CBP license) REQUIRED for ISF/entry. Freight forwarder ≠ broker unless separately licensed; separation effectively standard.",
    steps: [
      { order: 1, title: "ISF 10+2 (24h before loading)", detail: "Importer/broker files ISF at origin lading; late filing = $5,000 penalty.", system: "ACE / CBP" },
      { order: 2, title: "Entry summary (7501)", detail: "Licensed broker files entry; HTS classification; MPF/HMF + duty + deposits.", system: "ACE" },
      { order: 3, title: "Release", detail: "Release at port; terminal then delivery to consignee.", system: "ACE" },
    ],
  },
  {
    code: "GB", name: "United Kingdom", side: "IMPORT",
    brokerNote: "Broker with HMRC CDS authorisation; forwarder-brokers common.",
    steps: [
      { order: 1, title: "GB ENS + GVMS", detail: "ENS filed; GVMS movement reference for GB ports.", system: "CDS / GVMS" },
      { order: 2, title: "Import declaration (CDS)", detail: "Broker files via CDS; UK Global Tariff + VAT 20%.", system: "CDS" },
      { order: 3, title: "Release", detail: "Release; domestic drayage.", system: "CDS" },
    ],
  },
  {
    code: "CN", name: "China", side: "IMPORT",
    brokerNote: "Licensed customs broker (with GACC registration) REQUIRED — separation from freight forwarder standard.",
    steps: [
      { order: 1, title: "Manifest + declaration", detail: "Broker files via Single Window; HS China tariff; VAT 13% + duty.", system: "Single Window" },
      { order: 2, title: "Release", detail: "Release at port; CIQ inspection where applicable.", system: "Single Window / GACC" },
    ],
  },
];

export function jurisdictionFor(countryCode: string, side: "EXPORT" | "IMPORT"): CountryJurisdiction | null {
  return COUNTRY_JURISDICTIONS.find(j => j.code === countryCode && j.side === side) || null;
}

// ─── 4. LSP BOOKING DATA PACKAGE ─────────────────────────────────────────

export interface BookingPackageField {
  field: string;
  description: string;
  required: boolean;
}

export const LSP_BOOKING_PACKAGE_FIELDS: BookingPackageField[] = [
  { field: "ustn", description: "SGTX Universal Trade Number — threads the booking to the trade", required: true },
  { field: "mode", description: "Transport mode (OCEAN/AIR/RAIL/TRUCK/MULTIMODAL/RORO) + arrangement mode A/B/C", required: true },
  { field: "incoterm", description: "Incoterms 2020 rule (allocates who pays which leg)", required: true },
  { field: "origin", description: "Origin country + pickup address / port (UN/LOCODE)", required: true },
  { field: "destination", description: "Destination country + delivery address / port (UN/LOCODE)", required: true },
  { field: "commodity", description: "Commodity name + HS code (6-digit) + dangerous-goods flag", required: true },
  { field: "weights", description: "Net weight, gross weight, tare (kg) — from the Multi-Pack Calculator", required: true },
  { field: "packaging", description: "Packaging type + packs per box + per-pack weights + total box weight", required: true },
  { field: "volume", description: "Package dimensions (L×W×H cm) + total volume (m³) + chargeable weight for air", required: true },
  { field: "equipment", description: "Equipment type (20ft/40ft/40HC dry, reefer -18°C, flat-rack, open-top) + count", required: true },
  { field: "reefer", description: "Cold-chain: required temperature °C, ventilation, humidity if reefer", required: false },
  { field: "readyDate", description: "Cargo ready date + delivery window (earliest/preferred/latest)", required: true },
  { field: "vesselCutoff", description: "Shipping line booking cutoff / VGM deadline (auto from booking)", required: false },
  { field: "hsCertificates", description: "Per-HS required certificates (phyto/health/COO) the LSP must collect", required: false },
  { field: "brokerAssignment", description: "Whether LSP also performs export clearance (brokerCanBeLsp) or separate broker", required: false },
  { field: "paymentTerms", description: "Who pays the freight per incoterm (payer party for the booking)", required: true },
];

// ─── 5. QUOTE GATING RULES (when the seller CANNOT proceed) ───────────────

export interface QuoteGatingRule {
  incoterm: string;
  /** Services whose quotes are MANDATORY before the seller can submit. */
  mandatoryQuoteServices: string[];
  /** True when origin-side Mode A costs alone are enough. */
  originOnlyAcceptable: boolean;
  /** Human explanation of the gate. */
  explanation: string;
  /** Shipping-mode nuances. */
  shippingTypeNotes: string;
}

export function quoteGatingFor(incoterm: string): QuoteGatingRule | null {
  const r = getIncotermResponsibility(incoterm);
  if (!r) return null;
  const sellerMandatory = r.mandatoryServices.filter(s => s.payer === "SELLER").map(s => s.service);
  const originOnly = !r.sellerFreight && r.customsImportResponsible === "BUYER";
  return {
    incoterm: r.incoterm,
    mandatoryQuoteServices: sellerMandatory,
    originOnlyAcceptable: originOnly,
    explanation: originOnly
      ? `Under ${incoterm} the seller only pays origin services. The seller CAN submit the quote with origin-side costs only (Mode A self-priced, or B/C provider quotes) — freight + import clearance are the BUYER's responsibility and quoted on the buyer's side.`
      : r.sellerFreight && r.customsImportResponsible === "BUYER"
        ? `Under ${incoterm} the seller pays main carriage. The seller CANNOT submit until they hold a full freight quote (Mode A self-price, Mode C carrier booking, or Mode B LSP quote) + origin clearance + origin THC${r.insuranceRequired ? " + insurance (CIF/CIP minimum cover)" : ""}. Import clearance is the buyer's.`
        : `Under ${incoterm} (max seller obligation) the seller CANNOT submit until they hold quotes for ALL services: origin + freight + destination charges + import clearance + duties${r.insuranceRequired ? " + insurance" : ""}.`,
    shippingTypeNotes:
      "OCEAN/RoRo: freight quote must include THC both ends where the incoterm allocates it. AIR: chargeable weight drives the quote (volumetric). RAIL: CIM/SMGS consignment note + wagon availability. TRUCK: CMR + ADR if DG. MULTIMODAL: single through-quote or per-leg chain.",
  };
}

// ─── 6. BOOKING PACKAGE BUILDER (Task 4-d) ─────────────────────────────────
// Constructs the concrete data package LSPs / shipping lines need to BOOK the
// shipment (the "booking" tab of LSP_BOOKING_PACKAGE_FIELDS made real from the
// persisted Trade row). Used by the quote/submit route at RFQ creation so each
// fanned-out ServiceQuotation carries the full booking package as JSON.
//
// NOTE ON THE db CLIENT (IMPORTANT deviation from the task spec): this module
// is ALSO statically imported by the client-side LogisticsIntelligencePanel
// ("use client"), rendered inside the buyer wizard. ANY bundler-resolvable
// reference to "@/lib/db" from here — static OR dynamic `await import()` —
// makes Turbopack resolve Prisma + node built-ins (fs/path) into the CLIENT
// bundle and hard-breaks /portal with "Module not found: fs" (verified).
// The db client is therefore INJECTED: server callers pass their Prisma client
// explicitly (buildBookingPackage(ustn, db)); when omitted the dev-mode global
// singleton (globalThis.prisma, set by src/lib/db.ts in non-production) is
// used. This keeps the module pure from the bundler's perspective.

/** Fields that must be present for a booking package to be actionable.
 *  The required subset of LSP_BOOKING_PACKAGE_FIELDS: ustn, incoterm, origin,
 *  destination, commodity/HS, weights, equipment. */
export const BOOKING_PACKAGE_REQUIRED_FIELDS = [
  "ustn", "incoterm", "origin", "destination", "commodity", "weights", "equipment",
] as const;

export interface BookingPackageCompleteness {
  complete: boolean;
  missingFields: string[];
}

/** Completeness check against the required subset above. Pure + synchronous —
 *  mirrors the client-side check in PortalContent's LspRfqRow (kept inline
 *  there so the client component carries no server-adjacent imports). */
export function bookingPackageCompleteness(pkg: Record<string, any> | null | undefined): BookingPackageCompleteness {
  const all = [...BOOKING_PACKAGE_REQUIRED_FIELDS];
  if (!pkg || typeof pkg !== "object") return { complete: false, missingFields: [...all] };
  const missing: string[] = [];
  if (!pkg.ustn) missing.push("ustn");
  if (!pkg.incoterm) missing.push("incoterm");
  const origin = pkg.origin;
  if (!origin || !(origin.country || origin.port || origin.namedPlace)) missing.push("origin");
  const destination = pkg.destination;
  if (!destination || !(destination.country || destination.port || destination.namedPlace)) missing.push("destination");
  const commodity = pkg.commodity;
  if (!commodity || (!(commodity.hsCode ?? commodity.hs) && !commodity.name)) missing.push("commodity");
  const weights = pkg.weights;
  if (!weights || (weights.grossWeightKg == null && weights.netWeightKg == null)) missing.push("weights");
  const equipment = pkg.equipment;
  if (!equipment || (equipment.type == null && equipment.count == null)) missing.push("equipment");
  return { complete: missing.length === 0, missingFields: missing };
}

function uniqCompact(values: (string | null | undefined)[]): string[] {
  return Array.from(new Set(values.filter((v): v is string => typeof v === "string" && v.length > 0)));
}

/**
 * Build the LSP booking data package for a trade, keyed by USTN.
 *
 * Maps every LSP_BOOKING_PACKAGE_FIELDS entry to the data actually available
 * on the Trade (+ TradeContainer / DocumentRequirement / Shipment rows);
 * unavailable fields are null so providers can see what is missing.
 * Returns null when the trade cannot be read (missing ustn / db failure) —
 * callers must treat null as "no package available" and never hard-block.
 *
 * @param ustn      trade USTN
 * @param dbClient  OPTIONAL injected Prisma client — pass it from server
 *                  callers (the quote/submit route passes its own `db`).
 *                  Omitted → falls back to the dev-mode global singleton
 *                  (globalThis.prisma). See the module note above for why the
 *                  db client is never imported here directly.
 */
export async function buildBookingPackage(
  ustn: string,
  dbClient?: any,
): Promise<Record<string, any> | null> {
  try {
    if (!ustn || typeof ustn !== "string") return null;
    const db = dbClient ?? (globalThis as any).prisma;
    if (!db || typeof db?.trade?.findUnique !== "function") {
      // No injected client and no global singleton (e.g. production without
      // an explicit pass) — treat as "package unavailable", never throw.
      return null;
    }
    const trade = await db.trade.findUnique({
      where: { ustn },
      include: { containers: true, documentRequirements: true, shipments: true },
    });
    if (!trade) return null;

    const containers: any[] = Array.isArray(trade.containers) ? trade.containers : [];
    const docReqs: any[] = Array.isArray(trade.documentRequirements) ? trade.documentRequirements : [];
    const shipments: any[] = Array.isArray(trade.shipments) ? trade.shipments : [];

    // Dangerous goods — aggregated from the per-container DG flags.
    const dgContainers = containers.filter(c => c?.isDangerous === true);
    const dangerousGoods = dgContainers.length > 0
      ? {
          present: true,
          imdgClasses: uniqCompact(dgContainers.map(c => c.imdgClass)),
          unNumbers: uniqCompact(dgContainers.map(c => c.unNumber)),
          packingGroups: uniqCompact(dgContainers.map(c => c.packingGroup)),
        }
      : { present: false, imdgClasses: [], unNumbers: [], packingGroups: [] };

    // Per-container packaging detail (commodities is a JSON string per row).
    const packagingContainers = containers.map(c => {
      let commodityLines: any[] = [];
      try {
        const parsed = typeof c.commodities === "string" ? JSON.parse(c.commodities) : (c.commodities || []);
        commodityLines = Array.isArray(parsed) ? parsed : [];
      } catch { commodityLines = []; }
      return {
        sequence: c.sequence ?? null,
        containerSize: c.containerSize ?? null,
        portOfDischarge: c.port ?? null,
        palletized: c.palletized ?? null,
        palletSize: c.palletSize ?? null,
        vgmKg: c.vgmKg ?? null,
        commodities: commodityLines.map(com => ({
          product: com?.product ?? null,
          hs: com?.hs ?? null,
          packaging: com?.packaging ?? null,
          pallets: com?.pallets ?? null,
          netWeight: com?.netWeight ?? null,
          grossWeight: com?.grossWeight ?? null,
        })),
      };
    });

    // Cold chain — set point lives on the Shipment schedule (−18 default at
    // creation); surfaced here when configured.
    const reeferTemp = shipments.map(s => s?.coldChainTemp).find(t => typeof t === "number") ?? null;

    const r = getIncotermResponsibility(trade.incoterm);
    const brokerRules = brokerSelectionRules(trade.incoterm);

    const pkg: Record<string, any> = {
      ustn: trade.ustn ?? ustn,
      mode: {
        transportMode: trade.transportMode ?? null,
        arrangementMode: trade.logisticsArrangement ?? null, // buyer's A/B/C choice (Task 4-d)
        sellerAssignedProviders: trade.logisticsModeGtids ?? null,
      },
      incoterm: trade.incoterm ?? null,
      origin: {
        country: trade.originCountry ?? null,
        port: trade.originPort ?? null, // named place at origin
      },
      destination: {
        country: trade.destCountry ?? null,
        port: trade.destPort ?? null, // named place of destination (DAP/DPU/DDP)
        namedPlace: trade.destPort ?? null,
      },
      commodity: {
        name: trade.commodity ?? null,
        hsCode: trade.commodityHs ?? null,
        dangerousGoods,
      },
      weights: {
        grossWeightKg: trade.grossWeightKg ?? null,
        netWeightKg: trade.netWeightKg ?? null,
        perContainerVgmKg: containers.map(c => (typeof c?.vgmKg === "number" ? c.vgmKg : null)),
      },
      packaging: {
        packaging: trade.packaging ?? null,
        containers: packagingContainers,
      },
      volume: null, // package dimensions are not captured on Trade/TradeContainer yet
      equipment: {
        type: trade.equipmentType ?? null, // STANDARD | REEFER | HC | OPEN_TOP | FLAT_RACK | TANK | …
        count: trade.equipmentCount ?? trade.containerCount ?? null,
        containerCount: trade.containerCount ?? containers.length ?? null,
        containerSizes: packagingContainers.map(c => c.containerSize).filter(Boolean),
      },
      reefer: trade.coldChain
        ? { required: true, temperatureC: reeferTemp, note: reeferTemp == null ? "Set point not yet configured — confirm with the booking party" : null }
        : null,
      readyDate: {
        earliest: trade.earliestDeliveryDate ?? null,
        preferred: trade.preferredDeliveryDate ?? null,
        latest: trade.latestDeliveryDate ?? null,
        transitTimeDays: trade.transitTimeDays ?? null,
      },
      vesselCutoff: null, // auto-populated at booking confirmation by the carrier/line
      hsCertificates: docReqs.length > 0
        ? docReqs.map(d => ({ docType: d.docType ?? null, docName: d.docName ?? null, mandatory: d.mandatory === true }))
        : null,
      brokerAssignment: {
        export: trade.sellerCustomsBrokerGtid ?? null,
        import: trade.buyerCustomsBrokerGtid ?? null,
        brokerCanBeLsp: brokerRules?.brokerCanBeLsp ?? null,
        separationRule: brokerRules?.separationRequired ?? null,
      },
      paymentTerms: {
        freightPayer: r ? (r.sellerFreight ? "SELLER" : "BUYER") : null, // who pays main carriage per incoterm
        insuranceRequired: r ? r.insuranceRequired : null,
        commercialTerms: trade.paymentTerms ?? null, // TT | CAD | LC
        currency: trade.currency ?? "USD",
      },
      builtAt: new Date().toISOString(),
    };
    return pkg;
  } catch (err: any) {
    // Never throw to callers — a booking-package build failure must not break
    // quote submission (the RFQ is still created without the package).
    // console.error (not the logger import) keeps this module free of ANY
    // bundler-resolvable server-only imports (see the module note above).
    console.error(
      "[logistics-intelligence] buildBookingPackage failed:",
      err?.message || err,
    );
    return null;
  }
}
