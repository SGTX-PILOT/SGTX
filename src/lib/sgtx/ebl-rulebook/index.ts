// ═══════════════════════════════════════════════════════════════════════════
// SGTX — eBL Rulebook Mapping + Custody Simulation (Innovation Cycle 2, N9)
// ═══════════════════════════════════════════════════════════════════════════
//
// HONESTY CONSTRAINT (mirrors the read-only TrustVC posture in
// src/lib/sgtx/tradetrust/ — see that package's README):
//
//   The authorized eBL issuance gate is BLOCKED. No signed test eBL fixture
//   ships with the @trustvc/trustvc SDK (the tradetrust package verifies
//   only caller-supplied authorized test documents; it mints, transfers,
//   surrenders, and burns nothing — see tradetrust/trustvc-adapter.ts
//   "READ-ONLY GUARANTEE"). Consequently THIS module is a RULEBOOK MAPPING
//   + CUSTODY SIMULATION surface, clearly labeled as such:
//
//     • Every response carries { simulation: true, eblGate: "BLOCKED", note }.
//     • EblCustodyRecord rows are SIMULATION ledger entries — they are NOT
//       electronic bills of lading, are NOT transferable records under any
//       statute, and carry no legal effect whatsoever.
//     • MLETR/DSUA citations are RESEARCH-SNAPSHOT artifacts: they point at
//       the article/section anchors used by the SGTX Innovation Cycle 2
//       backlog (N9) and public trackers; they are NOT counsel-verified
//       legal opinions. Legal verification requires qualified counsel in
//       each jurisdiction.
//
// WHAT THIS MODULE ACTUALLY DOES:
//   1. MLETR_JURISDICTIONS — static research snapshot of jurisdictions
//      with MLETR-aligned electronic transactions law (Singapore, UK,
//      Abkhazia, Bahrain, Belize, Benin, Kiribati, Oman, Paraguay, Saudi
//      Arabia, Solomon Islands, Tonga, Vanuatu, UAE + US states via
//      ESIGN/UETA), each with verifiedAt + honesty note.
//   2. RULEBOOK_MAP — static mapping: custody operation (ISSUE, TRANSFER,
//      SURRENDER, POSSESSION-ASSERT) × rulebook (MLETR, DSUA) → governing
//      provision, the SGTX custody-record operation it maps to, and the
//      preconditions/postconditions the simulation enforces.
//   3. A custody SIMULATION ledger over the existing EblCustodyRecord
//      Prisma model: openCustody / transfer / surrender / possession-assert
//      with an append-only eventsJson chain where every event carries the
//      rulebook provision applied for that step.
// ═══════════════════════════════════════════════════════════════════════════

import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";

// ─── Honesty constants ────────────────────────────────────────────────────

export const EBL_ISSUANCE_GATE = "BLOCKED" as const;

export const SIMULATION_NOTICE =
  "eBL issuance gate is BLOCKED — no authorized signed test eBL fixture ships with the TrustVC SDK (src/lib/sgtx/tradetrust is read-only verify). This surface is a RULEBOOK MAPPING + CUSTODY SIMULATION only: no electronic bill of lading is issued, transferred, surrendered, or verified; EblCustodyRecord rows are simulation ledger entries with no legal effect. Rulebook citations are research-snapshot artifacts and require counsel verification.";

/** Research snapshot date for all static legal data in this module. */
export const RESEARCH_SNAPSHOT_VERIFIED_AT = "2026-11-18";

const snapshotMeta = {
  verifiedAt: RESEARCH_SNAPSHOT_VERIFIED_AT,
  source: "SGTX Innovation Cycle 2 research snapshot (backlog N9)",
  legalCaveat:
    "NOT counsel-verified. Jurisdiction enactment status changes; instrument names, article numbering and effective dates MUST be confirmed by qualified counsel per jurisdiction before any production legal-layer claim.",
};

// ─── Rulebook / operation model ───────────────────────────────────────────

export type Rulebook = "MLETR" | "DSUA";
export const RULEBOOKS: Rulebook[] = ["MLETR", "DSUA"];

export type CustodyOperation =
  | "ISSUE"
  | "TRANSFER"
  | "SURRENDER"
  | "POSSESSION_ASSERT";

export const HOLDER_ROLES = [
  "SHIPPER",
  "CARRIER",
  "CONSIGNEE",
  "BANK",
  "CUSTOMS",
] as const;
export type HolderRole = (typeof HOLDER_ROLES)[number];

export interface SimulationFlag {
  simulation: true;
  eblGate: typeof EBL_ISSUANCE_GATE;
  note: string;
}

function simulationFlag(): SimulationFlag {
  return {
    simulation: true,
    eblGate: EBL_ISSUANCE_GATE,
    note: SIMULATION_NOTICE,
  };
}

// ─── MLETR jurisdictions (research snapshot) ─────────────────────────────

export interface MletrJurisdiction {
  /** ISO 3166-1 alpha-2 where assignable; Abkhazia uses its UN/ISO 3166-2 subdivision code. */
  code: string;
  name: string;
  instrument: string;
  effective: string;
  basis: "MLETR" | "ESIGN_UETA";
  note?: string;
  verifiedAt: string;
}

/**
 * Jurisdictions that have enacted MLETR-aligned electronic transactions
 * law, as of the research snapshot. Industry trackers widely cite 13
 * MLETR jurisdictions (pre-UAE list); this snapshot includes the UAE's
 * 2023 electronic trade documents law, making 14 sovereign enactments,
 * plus the US sub-national ESIGN/UETA functional-equivalence approach
 * (which is NOT an MLETR enactment and is labeled as such).
 */
export const MLETR_JURISDICTIONS: MletrJurisdiction[] = [
  {
    code: "SG",
    name: "Singapore",
    instrument: "Electronic Transactions Act (ETA) — Part 3A, electronic transferable records",
    effective: "2021 amendments",
    basis: "MLETR",
    note: "First-mover eBL statutory recognition; the reference jurisdiction for MLETR-aligned eBL custody.",
    verifiedAt: RESEARCH_SNAPSHOT_VERIFIED_AT,
  },
  {
    code: "GB",
    name: "United Kingdom",
    instrument: "Electronic Trade Documents Act 2023",
    effective: "2023",
    basis: "MLETR",
    note: "Gives electronic trade documents (incl. bills of lading) the same legal effect as paper possessing-document status.",
    verifiedAt: RESEARCH_SNAPSHOT_VERIFIED_AT,
  },
  {
    code: "AB",
    name: "Abkhazia",
    instrument: "Law on Electronic Documents and Electronic Signature (MLETR-based transferable records provisions)",
    effective: "2019/2020",
    basis: "MLETR",
    note: "Listed by UNCITRAL status tables as an early MLETR-based enactment; territory without ISO 3166-1 recognition (subdivision GE-AB) — treat with extra counsel caution.",
    verifiedAt: RESEARCH_SNAPSHOT_VERIFIED_AT,
  },
  {
    code: "BH",
    name: "Bahrain",
    instrument: "Electronic Transactions Law (MLETR-aligned transferable records provisions)",
    effective: "2021–2022",
    basis: "MLETR",
    verifiedAt: RESEARCH_SNAPSHOT_VERIFIED_AT,
  },
  {
    code: "BZ",
    name: "Belize",
    instrument: "Electronic Transactions Act (MLETR-aligned provisions)",
    effective: "2020–2021",
    basis: "MLETR",
    verifiedAt: RESEARCH_SNAPSHOT_VERIFIED_AT,
  },
  {
    code: "BJ",
    name: "Benin",
    instrument: "Electronic transactions legislation (MLETR-aligned provisions)",
    effective: "2021",
    basis: "MLETR",
    verifiedAt: RESEARCH_SNAPSHOT_VERIFIED_AT,
  },
  {
    code: "KI",
    name: "Kiribati",
    instrument: "Electronic Transactions Act (MLETR-aligned provisions)",
    effective: "2021",
    basis: "MLETR",
    verifiedAt: RESEARCH_SNAPSHOT_VERIFIED_AT,
  },
  {
    code: "OM",
    name: "Oman",
    instrument: "Electronic Transactions Law (MLETR-aligned transferable records provisions)",
    effective: "2021–2022",
    basis: "MLETR",
    verifiedAt: RESEARCH_SNAPSHOT_VERIFIED_AT,
  },
  {
    code: "PY",
    name: "Paraguay",
    instrument: "Electronic transactions legislation (MLETR-aligned provisions)",
    effective: "2021",
    basis: "MLETR",
    verifiedAt: RESEARCH_SNAPSHOT_VERIFIED_AT,
  },
  {
    code: "SA",
    name: "Saudi Arabia",
    instrument: "Electronic Transactions Law (MLETR-aligned transferable records provisions)",
    effective: "2021",
    basis: "MLETR",
    verifiedAt: RESEARCH_SNAPSHOT_VERIFIED_AT,
  },
  {
    code: "SB",
    name: "Solomon Islands",
    instrument: "Electronic Transactions Act (MLETR-aligned provisions)",
    effective: "2021",
    basis: "MLETR",
    verifiedAt: RESEARCH_SNAPSHOT_VERIFIED_AT,
  },
  {
    code: "TO",
    name: "Tonga",
    instrument: "Electronic Transactions Act (MLETR-aligned provisions)",
    effective: "2021",
    basis: "MLETR",
    verifiedAt: RESEARCH_SNAPSHOT_VERIFIED_AT,
  },
  {
    code: "VU",
    name: "Vanuatu",
    instrument: "Electronic Transactions Act (MLETR-aligned provisions)",
    effective: "2021",
    basis: "MLETR",
    verifiedAt: RESEARCH_SNAPSHOT_VERIFIED_AT,
  },
  {
    code: "AE",
    name: "United Arab Emirates",
    instrument: "Federal electronic transactions / electronic trade documents law (MLETR-aligned)",
    effective: "2023–2024",
    basis: "MLETR",
    note: "Included in this snapshot although the widely-quoted '13 jurisdictions' figure predates the UAE enactment; counsel must confirm the exact decree-law number and scope.",
    verifiedAt: RESEARCH_SNAPSHOT_VERIFIED_AT,
  },
  {
    code: "US",
    name: "United States (state-level)",
    instrument: "ESIGN Act (2000) + UETA (uniform state law)",
    effective: "2000 onwards",
    basis: "ESIGN_UETA",
    note: "Sub-national functional-equivalence approach — NOT an MLETR enactment. eBL certainty for documents of title further depends on state UCC Article 7 / emerging Article 12 (controllable electronic records). Listed for completeness only.",
    verifiedAt: RESEARCH_SNAPSHOT_VERIFIED_AT,
  },
];

export const JURISDICTION_SNAPSHOT = {
  ...snapshotMeta,
  mletrEnactments: MLETR_JURISDICTIONS.filter((j) => j.basis === "MLETR").length,
  subNationalFunctionalEquivalence: MLETR_JURISDICTIONS.filter(
    (j) => j.basis === "ESIGN_UETA",
  ).length,
  adoptionNote:
    "Industry trackers cite ~51% eBL adoption and 13 MLETR jurisdictions; this snapshot includes the UAE enactment (14) plus the US ESIGN/UETA sub-national approach. Counts and statuses drift — verify with counsel and the UNCITRAL status tables before relying on any figure.",
};

function jurisdictionForCountry(code: string): MletrJurisdiction | undefined {
  const normalized = (code || "").trim().toUpperCase();
  return MLETR_JURISDICTIONS.find((j) => j.code === normalized);
}

// ─── Rulebook mapping table ───────────────────────────────────────────────

export interface RulebookMapEntry {
  operation: CustodyOperation;
  rulebook: Rulebook;
  /** Governing provision cited for the operation under this rulebook. */
  governingProvision: string;
  provisionTitle: string;
  /** What the provision is understood to require for this operation (research snapshot). */
  summary: string;
  /** The SGTX EblCustodyRecord operation the provision maps to (simulation). */
  sgtxCustodyOperation: string;
  /** Preconditions the simulation enforces before the operation. */
  preconditions: string[];
  /** Postconditions the operation applies to the custody record. */
  postconditions: string[];
  citationNote: string;
}

const CITATION_NOTE_MLETR =
  "MLETR citations are to the UNCITRAL Model Law on Electronic Transferable Records (2017) article anchors as used in the SGTX research snapshot; article scope/numbering must be confirmed against the official text by counsel.";
const CITATION_NOTE_DSUA =
  "DSUA citations follow the section anchors provided by the SGTX Innovation Cycle 2 backlog (N9) research snapshot (§2-03 transfer, §3-10 delivery obligations); they are NOT verified citations to an enacted instrument and require counsel verification.";

export const RULEBOOK_MAP: RulebookMapEntry[] = [
  // ISSUE ──────────────────────────────────────────────────────────────────
  {
    operation: "ISSUE",
    rulebook: "MLETR",
    governingProvision: "MLETR Arts. 10 & 12",
    provisionTitle:
      "Art. 10 functional equivalence of possession + Art. 12 transferable electronic record",
    summary:
      "A transferable electronic record may be put into circulation where a reliable method maintains a single authoritative record, distinguishes it from copies, and identifies the holder — possession of the authoritative record being the functional equivalent of possession of a paper transferable document or instrument.",
    sgtxCustodyOperation:
      "openCustody() → EblCustodyRecord create with eventsJson [{op:OPEN, provision}] — holder defaults to the trade's seller as SHIPPER (SIMULATION; the real issuance gate is BLOCKED)",
    preconditions: [
      "USTN resolves to a real SGTX Trade",
      "initial holder present (defaults to trade seller / SHIPPER)",
      "holderRole ∈ {SHIPPER, CARRIER, CONSIGNEE, BANK, CUSTOMS}",
      "SIMULATION ONLY — authorized eBL issuance gate is BLOCKED (no signed test eBL fixture ships with the TrustVC SDK)",
    ],
    postconditions: [
      "EblCustodyRecord row created with transferable=true, surrendered=false",
      "custodyId = EBL-CUSTODY-NNN (count+1)",
      "eventsJson chain seeded with the OPEN event carrying the rulebook provision",
    ],
    citationNote: CITATION_NOTE_MLETR,
  },
  {
    operation: "ISSUE",
    rulebook: "DSUA",
    governingProvision: "DSUA §2-03(1)",
    provisionTitle: "Creation/issuance of a transferable electronic shipping record",
    summary:
      "Issuance of a transferable electronic shipping record establishes the initial holder's rights in the record; the record becomes subject to the DSUA transfer regime from issuance.",
    sgtxCustodyOperation:
      "openCustody() → EblCustodyRecord create with eventsJson [{op:OPEN, provision}] — holder defaults to the trade's seller as SHIPPER (SIMULATION; the real issuance gate is BLOCKED)",
    preconditions: [
      "USTN resolves to a real SGTX Trade",
      "initial holder present (defaults to trade seller / SHIPPER)",
      "holderRole ∈ {SHIPPER, CARRIER, CONSIGNEE, BANK, CUSTOMS}",
      "SIMULATION ONLY — authorized eBL issuance gate is BLOCKED",
    ],
    postconditions: [
      "EblCustodyRecord row created with transferable=true, surrendered=false",
      "custodyId = EBL-CUSTODY-NNN (count+1)",
      "eventsJson chain seeded with the OPEN event carrying the rulebook provision",
    ],
    citationNote: CITATION_NOTE_DSUA,
  },

  // TRANSFER ───────────────────────────────────────────────────────────────
  {
    operation: "TRANSFER",
    rulebook: "MLETR",
    governingProvision: "MLETR Art. 12",
    provisionTitle: "Transfer of the transferable electronic record",
    summary:
      "The transfer of a transferable electronic record has the same legal effect as the transfer of the corresponding transferable document/instrument; a transfer changes the holder and, where the record so provides, extinguishes the transferor's rights.",
    sgtxCustodyOperation:
      "transfer(custodyId, toGtid, toRole) → validates transferable=true && !surrendered, appends {op:TRANSFER, from, to, provision} to eventsJson, updates holderGtid/holderRole",
    preconditions: [
      "custody record exists (custodyId)",
      "record.transferable === true",
      "record.surrendered === false",
      "current holder present (holderGtid)",
      "destination tenant exists (toGtid) and toRole ∈ allowed holder roles",
    ],
    postconditions: [
      "holderGtid ← toGtid, holderRole ← toRole",
      "TRANSFER event appended to the append-only eventsJson chain",
    ],
    citationNote: CITATION_NOTE_MLETR,
  },
  {
    operation: "TRANSFER",
    rulebook: "DSUA",
    governingProvision: "DSUA §2-03",
    provisionTitle: "Transfer of the electronic shipping record and the rights it embodies",
    summary:
      "Transfer of the record transfers the rights it embodies to the transferee, subject to the record being transferable and the delivery obligations regime of §3-10 remaining available for the ultimate holder.",
    sgtxCustodyOperation:
      "transfer(custodyId, toGtid, toRole) → validates transferable=true && !surrendered, appends {op:TRANSFER, from, to, provision} to eventsJson, updates holderGtid/holderRole",
    preconditions: [
      "custody record exists (custodyId)",
      "record.transferable === true",
      "record.surrendered === false",
      "current holder present (holderGtid)",
      "destination tenant exists (toGtid) and toRole ∈ allowed holder roles",
    ],
    postconditions: [
      "holderGtid ← toGtid, holderRole ← toRole",
      "TRANSFER event appended to the append-only eventsJson chain",
    ],
    citationNote: CITATION_NOTE_DSUA,
  },

  // SURRENDER ──────────────────────────────────────────────────────────────
  {
    operation: "SURRENDER",
    rulebook: "MLETR",
    governingProvision: "MLETR Arts. 10 & 12 (terminal transfer / loss of exclusive control)",
    provisionTitle:
      "Functional-equivalence of possession at extinguishment — the authoritative record ceases to be transferable",
    summary:
      "Surrender operates as the final transfer that consolidates the right of possession in the delivering holder: the record is taken out of circulation, the transferable character ends, and the holder may demand delivery of the goods (title consolidation).",
    sgtxCustodyOperation:
      "surrender(custodyId) → requires transferable=true, then sets surrendered=true and transferable=false, appends {op:SURRENDER, provision} (possession consolidation)",
    preconditions: [
      "custody record exists (custodyId)",
      "record.transferable === true (surrender is itself a transfer — it requires the record still be in circulation)",
      "record.surrendered === false (no double surrender)",
    ],
    postconditions: [
      "surrendered ← true (possession/title consolidated in the holder)",
      "transferable ← false (record extinguished as a transferable record)",
      "SURRENDER event appended to the eventsJson chain",
    ],
    citationNote: CITATION_NOTE_MLETR,
  },
  {
    operation: "SURRENDER",
    rulebook: "DSUA",
    governingProvision: "DSUA §3-10",
    provisionTitle: "Delivery obligations — surrender consolidates title in the delivering holder",
    summary:
      "On surrender the record's delivery obligations regime (§3-10) is invoked against the carrier: the holder that surrenders the record consolidates title and is entitled to demand delivery of the goods; the record stops being transferable.",
    sgtxCustodyOperation:
      "surrender(custodyId) → requires transferable=true, then sets surrendered=true and transferable=false, appends {op:SURRENDER, provision} (title consolidation per DSUA)",
    preconditions: [
      "custody record exists (custodyId)",
      "record.transferable === true (surrender requires the record still be in circulation)",
      "record.surrendered === false (no double surrender)",
    ],
    postconditions: [
      "surrendered ← true (title consolidation per DSUA)",
      "transferable ← false",
      "SURRENDER event appended to the eventsJson chain",
    ],
    citationNote: CITATION_NOTE_DSUA,
  },

  // POSSESSION-ASSERT ──────────────────────────────────────────────────────
  {
    operation: "POSSESSION_ASSERT",
    rulebook: "MLETR",
    governingProvision: "MLETR Art. 10",
    provisionTitle: "Functional equivalence of possession (holder assertion)",
    summary:
      "A party asserts it is the holder of the authoritative record — the functional equivalent of possessing the paper document — evidencing exclusive control without transferring or extinguishing the record.",
    sgtxCustodyOperation:
      "possessionAssert(custodyId) → appends {op:POSSESSION_ASSERT, provision} asserting the current holder; changes no holder state (evidentiary step only)",
    preconditions: [
      "custody record exists (custodyId)",
      "current holder present (holderGtid)",
    ],
    postconditions: [
      "no holder-state change (assertion is evidentiary only)",
      "POSSESSION_ASSERT event appended to the eventsJson chain",
    ],
    citationNote: CITATION_NOTE_MLETR,
  },
  {
    operation: "POSSESSION_ASSERT",
    rulebook: "DSUA",
    governingProvision: "DSUA §3-10",
    provisionTitle: "Holder standing under the delivery obligations regime",
    summary:
      "A party asserts holder standing in the record for the purposes of the §3-10 delivery obligations — the asserted holder may demand performance of delivery obligations without transferring the record.",
    sgtxCustodyOperation:
      "possessionAssert(custodyId) → appends {op:POSSESSION_ASSERT, provision} asserting the current holder; changes no holder state (evidentiary step only)",
    preconditions: [
      "custody record exists (custodyId)",
      "current holder present (holderGtid)",
    ],
    postconditions: [
      "no holder-state change (assertion is evidentiary only)",
      "POSSESSION_ASSERT event appended to the eventsJson chain",
    ],
    citationNote: CITATION_NOTE_DSUA,
  },
];

export function rulebookMapFor(
  operation: CustodyOperation,
  rulebook: Rulebook,
): RulebookMapEntry | undefined {
  return RULEBOOK_MAP.find(
    (e) => e.operation === operation && e.rulebook === rulebook,
  );
}

// ─── Custody event chain (eventsJson) ─────────────────────────────────────

export interface CustodyEvent {
  seq: number;
  op: "OPEN" | "TRANSFER" | "SURRENDER" | "POSSESSION_ASSERT";
  at: string;
  actor?: string | null;
  from?: { gtid: string; role: HolderRole | string };
  to?: { gtid: string; role: HolderRole | string };
  rulebook: Rulebook;
  provision: string;
  provisionTitle: string;
  note?: string;
}

function parseEvents(raw: string | null | undefined): CustodyEvent[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (e): e is CustodyEvent =>
        !!e && typeof e === "object" && typeof (e as CustodyEvent).op === "string",
    );
  } catch {
    logger.warn("[ebl-rulebook] eventsJson failed to parse — returning []");
    return [];
  }
}

function serializeEvents(events: CustodyEvent[]): string {
  return JSON.stringify(events);
}

/** Provision anchors per event op × rulebook (mirrors RULEBOOK_MAP). */
const EVENT_PROVISIONS: Record<
  CustodyEvent["op"],
  Record<Rulebook, { provision: string; title: string }>
> = {
  OPEN: {
    MLETR: {
      provision: "MLETR Arts. 10 & 12",
      title: "Functional equivalence of possession + transferable electronic record",
    },
    DSUA: {
      provision: "DSUA §2-03(1)",
      title: "Creation/issuance of a transferable electronic shipping record",
    },
  },
  TRANSFER: {
    MLETR: {
      provision: "MLETR Art. 12",
      title: "Transfer of the transferable electronic record",
    },
    DSUA: {
      provision: "DSUA §2-03",
      title: "Transfer of the electronic shipping record and the rights it embodies",
    },
  },
  SURRENDER: {
    MLETR: {
      provision: "MLETR Arts. 10 & 12 (terminal transfer / loss of exclusive control)",
      title: "Possession extinguishment — authoritative record ceases to be transferable",
    },
    DSUA: {
      provision: "DSUA §3-10",
      title: "Delivery obligations — title consolidation in the delivering holder",
    },
  },
  POSSESSION_ASSERT: {
    MLETR: {
      provision: "MLETR Art. 10",
      title: "Functional equivalence of possession (holder assertion)",
    },
    DSUA: {
      provision: "DSUA §3-10",
      title: "Holder standing under the delivery obligations regime",
    },
  },
};

// ─── View types ───────────────────────────────────────────────────────────

export interface CustodyRecordView {
  custodyId: string;
  ustn: string | null;
  rulebook: Rulebook | string;
  holderGtid: string | null;
  holderRole: string;
  transferable: boolean;
  surrendered: boolean;
  createdAt: string;
  updatedAt: string;
  events: CustodyEvent[];
}

interface CustodyRecordRow {
  custodyId: string;
  ustn: string | null;
  rulebook: string;
  holderGtid: string | null;
  holderRole: string;
  transferable: boolean;
  surrendered: boolean;
  eventsJson: string | null;
  createdAt: Date;
  updatedAt: Date;
}

function toView(record: CustodyRecordRow): CustodyRecordView {
  return {
    custodyId: record.custodyId,
    ustn: record.ustn,
    rulebook: record.rulebook,
    holderGtid: record.holderGtid,
    holderRole: record.holderRole,
    transferable: record.transferable,
    surrendered: record.surrendered,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
    events: parseEvents(record.eventsJson),
  };
}

// ─── Validation helpers ────────────────────────────────────────────────────

function validateRulebook(rulebook: unknown): Rulebook {
  const value = typeof rulebook === "string" ? rulebook.toUpperCase() : "";
  if (!RULEBOOKS.includes(value as Rulebook)) {
    throw new Error(
      `Invalid state: rulebook must be "MLETR" or "DSUA" (got ${JSON.stringify(rulebook)})`,
    );
  }
  return value as Rulebook;
}

function validateHolderRole(role: unknown): HolderRole {
  const value = typeof role === "string" ? role.toUpperCase() : "";
  if (!HOLDER_ROLES.includes(value as HolderRole)) {
    throw new Error(
      `Invalid state: holderRole must be one of ${HOLDER_ROLES.join("|")} (got ${JSON.stringify(role)})`,
    );
  }
  return value as HolderRole;
}

interface TradeRef {
  ustn: string;
  buyerGtid: string;
  sellerGtid: string;
  originCountry: string;
  destCountry: string;
  commodity?: string | null;
  status?: string;
}

async function requireTrade(ustn: string): Promise<TradeRef> {
  const trade = await db.trade.findUnique({
    where: { ustn },
    select: {
      ustn: true,
      buyerGtid: true,
      sellerGtid: true,
      originCountry: true,
      destCountry: true,
      commodity: true,
      status: true,
    },
  });
  if (!trade) {
    throw new Error(`Trade not found: ${ustn}`);
  }
  return trade;
}

async function requireTenant(gtid: string) {
  const tenant = await db.tenant.findUnique({
    where: { gtid },
    select: { gtid: true, legalName: true, type: true, country: true },
  });
  if (!tenant) {
    throw new Error(`Tenant not found: ${gtid}`);
  }
  return tenant;
}

async function requireCustodyRecord(custodyId: string) {
  const record = await db.eblCustodyRecord.findUnique({ where: { custodyId } });
  if (!record) {
    throw new Error(`EblCustodyRecord not found: ${custodyId}`);
  }
  return record;
}

function nextCustodyId(count: number): string {
  return `EBL-CUSTODY-${String(count + 1).padStart(3, "0")}`;
}

// ─── Country readiness ────────────────────────────────────────────────────

export interface CountryReadiness {
  country: string;
  mletrReady: boolean;
  basis: string;
  instrument: string | null;
  caveat: string;
}

function readinessForCountry(
  code: string | null | undefined,
): CountryReadiness | null {
  if (!code) return null;
  const jurisdiction = jurisdictionForCountry(code);
  return {
    country: code.toUpperCase(),
    mletrReady: !!jurisdiction && jurisdiction.basis === "MLETR",
    basis: jurisdiction?.basis ?? "NOT_ENACTED",
    instrument: jurisdiction?.instrument ?? null,
    caveat: snapshotMeta.legalCaveat,
  };
}

// ─── Operation result shape ───────────────────────────────────────────────

export interface CustodyOperationResult {
  ok: true;
  action: string;
  custody: CustodyRecordView;
  appliedProvision: {
    operation: CustodyOperation;
    rulebook: Rulebook | string;
    governingProvision: string;
    provisionTitle: string;
    summary: string;
    citationNote: string;
  };
  trade: {
    ustn: string;
    buyerGtid: string;
    sellerGtid: string;
    originCountry: string;
    destCountry: string;
  } | null;
  jurisdictionReadiness: {
    origin: CountryReadiness | null;
    dest: CountryReadiness | null;
  };
  simulation: SimulationFlag;
}

// ─── openCustody ──────────────────────────────────────────────────────────

export interface OpenCustodyInput {
  ustn: string;
  rulebook?: unknown;
  initialHolderGtid?: string | null;
  initialHolderRole?: unknown;
  /** Caller identity for event provenance (from verified session headers). */
  actorGtid?: string | null;
}

/**
 * openCustody — SIMULATION ledger open for a trade's eBL rulebook mapping.
 * The authorized eBL issuance gate is BLOCKED: no EblCustodyRecord is an
 * electronic bill of lading. Holder defaults to the trade's seller as
 * SHIPPER (the party that tenders cargo to the carrier).
 */
export async function openCustody(
  input: OpenCustodyInput,
): Promise<CustodyOperationResult> {
  const ustn = String(input?.ustn || "").trim();
  if (!ustn) {
    throw new Error("Invalid state: ustn is required");
  }
  const rulebook = validateRulebook(input.rulebook ?? "MLETR");
  const holderRole = validateHolderRole(input.initialHolderRole ?? "SHIPPER");

  const trade = await requireTrade(ustn);

  // Holder resolution: explicit tenant, else trade seller (SHIPPER default).
  let holderGtid = String(input?.initialHolderGtid || "").trim();
  if (holderGtid) {
    await requireTenant(holderGtid);
  } else {
    holderGtid = trade.sellerGtid;
  }

  // If an explicit role was NOT provided, derive it from the resolved holder:
  // trade seller → SHIPPER, trade buyer → CONSIGNEE, BANK-type tenant → BANK.
  let resolvedRole = holderRole;
  if (input.initialHolderRole === undefined || input.initialHolderRole === null) {
    resolvedRole = deriveHolderRole(holderGtid, trade);
  }

  const count = await db.eblCustodyRecord.count();
  const custodyId = nextCustodyId(count);

  const provision = EVENT_PROVISIONS.OPEN[rulebook];
  const event: CustodyEvent = {
    seq: 1,
    op: "OPEN",
    at: new Date().toISOString(),
    actor: input.actorGtid ?? null,
    to: { gtid: holderGtid, role: resolvedRole },
    rulebook,
    provision: provision.provision,
    provisionTitle: provision.title,
    note: "SIMULATION — eBL issuance gate is BLOCKED (no signed test eBL fixture ships with the TrustVC SDK); this OPEN maps rulebook issuance provisions onto a simulated custody ledger entry.",
  };

  const record = await db.eblCustodyRecord.create({
    data: {
      custodyId,
      ustn,
      rulebook,
      holderGtid,
      holderRole: resolvedRole,
      transferable: true,
      surrendered: false,
      eventsJson: serializeEvents([event]),
    },
  });

  const mapEntry = rulebookMapFor("ISSUE", rulebook);

  return {
    ok: true,
    action: "open",
    custody: toView(record),
    appliedProvision: {
      operation: "ISSUE",
      rulebook,
      governingProvision: provision.provision,
      provisionTitle: provision.title,
      summary: mapEntry?.summary ?? "",
      citationNote: mapEntry?.citationNote ?? CITATION_NOTE_MLETR,
    },
    trade: {
      ustn: trade.ustn,
      buyerGtid: trade.buyerGtid,
      sellerGtid: trade.sellerGtid,
      originCountry: trade.originCountry,
      destCountry: trade.destCountry,
    },
    jurisdictionReadiness: {
      origin: readinessForCountry(trade.originCountry),
      dest: readinessForCountry(trade.destCountry),
    },
    simulation: simulationFlag(),
  };
}

function deriveHolderRole(
  holderGtid: string,
  trade: { buyerGtid: string; sellerGtid: string },
): HolderRole {
  if (holderGtid === trade.sellerGtid) return "SHIPPER";
  if (holderGtid === trade.buyerGtid) return "CONSIGNEE";
  if (/-(BANK|BNK)-/i.test(holderGtid)) return "BANK";
  return "SHIPPER";
}

// ─── transfer ──────────────────────────────────────────────────────────────

export interface TransferInput {
  custodyId: string;
  toGtid: string;
  toRole?: unknown;
  actorGtid?: string | null;
}

export async function transfer(
  input: TransferInput,
): Promise<CustodyOperationResult> {
  const custodyId = String(input?.custodyId || "").trim();
  const toGtid = String(input?.toGtid || "").trim();
  if (!custodyId) {
    throw new Error("Invalid state: custodyId is required");
  }
  if (!toGtid) {
    throw new Error("Invalid state: toGtid is required");
  }

  const record = await requireCustodyRecord(custodyId);
  const toRole = validateHolderRole(input.toRole ?? "BANK");
  const toTenant = await requireTenant(toGtid);

  // Rulebook preconditions (MLETR Art. 12 / DSUA §2-03): the record must
  // still be a transferable record in circulation with a current holder.
  if (record.surrendered) {
    throw new Error(
      `Invalid state: custody ${custodyId} already surrendered — title is consolidated and the record is no longer transferable (MLETR Art. 12 / DSUA §3-10)`,
    );
  }
  if (!record.transferable) {
    throw new Error(
      `Invalid state: custody ${custodyId} is not transferable — MLETR Art. 12 / DSUA §2-03 transfer precondition unmet`,
    );
  }
  if (!record.holderGtid) {
    throw new Error(
      `Invalid state: custody ${custodyId} has no current holder to transfer from`,
    );
  }
  if (record.holderGtid === toGtid) {
    throw new Error(
      `Invalid state: custody ${custodyId} is already held by ${toGtid} — transfer to self is a no-op and is rejected`,
    );
  }

  const rulebook = validateRulebook(record.rulebook);
  const provision = EVENT_PROVISIONS.TRANSFER[rulebook];
  const events = parseEvents(record.eventsJson);
  const event: CustodyEvent = {
    seq: events.length + 1,
    op: "TRANSFER",
    at: new Date().toISOString(),
    actor: input.actorGtid ?? null,
    from: { gtid: record.holderGtid, role: record.holderRole },
    to: { gtid: toGtid, role: toRole },
    rulebook,
    provision: provision.provision,
    provisionTitle: provision.title,
    note: `SIMULATION — transfer under ${provision.provision}; transferee verified as real SGTX tenant (${toTenant.legalName}).`,
  };
  events.push(event);

  const updated = await db.eblCustodyRecord.update({
    where: { custodyId },
    data: {
      holderGtid: toGtid,
      holderRole: toRole,
      eventsJson: serializeEvents(events),
    },
  });

  const mapEntry = rulebookMapFor("TRANSFER", rulebook);
  const trade = record.ustn ? await requireTrade(record.ustn) : null;

  return {
    ok: true,
    action: "transfer",
    custody: toView(updated),
    appliedProvision: {
      operation: "TRANSFER",
      rulebook,
      governingProvision: provision.provision,
      provisionTitle: provision.title,
      summary: mapEntry?.summary ?? "",
      citationNote: mapEntry?.citationNote ?? CITATION_NOTE_MLETR,
    },
    trade: trade
      ? {
          ustn: trade.ustn,
          buyerGtid: trade.buyerGtid,
          sellerGtid: trade.sellerGtid,
          originCountry: trade.originCountry,
          destCountry: trade.destCountry,
        }
      : null,
    jurisdictionReadiness: {
      origin: trade ? readinessForCountry(trade.originCountry) : null,
      dest: trade ? readinessForCountry(trade.destCountry) : null,
    },
    simulation: simulationFlag(),
  };
}

// ─── surrender ────────────────────────────────────────────────────────────

export interface SurrenderInput {
  custodyId: string;
  actorGtid?: string | null;
}

export async function surrender(
  input: SurrenderInput,
): Promise<CustodyOperationResult> {
  const custodyId = String(input?.custodyId || "").trim();
  if (!custodyId) {
    throw new Error("Invalid state: custodyId is required");
  }

  const record = await requireCustodyRecord(custodyId);

  // DSUA §3-10 / MLETR Arts. 10 & 12: surrender is itself the terminal
  // transfer, so it requires the record still be transferable, then flips
  // transferable=false + surrendered=true (title consolidation).
  if (record.surrendered) {
    throw new Error(
      `Invalid state: custody ${custodyId} already surrendered — duplicate surrender rejected (title already consolidated per DSUA §3-10)`,
    );
  }
  if (!record.transferable) {
    throw new Error(
      `Invalid state: custody ${custodyId} is not transferable — surrender requires the record still be in circulation (MLETR Art. 12 / DSUA §3-10 precondition)`,
    );
  }
  if (!record.holderGtid) {
    throw new Error(
      `Invalid state: custody ${custodyId} has no current holder to consolidate title in`,
    );
  }

  const rulebook = validateRulebook(record.rulebook);
  const provision = EVENT_PROVISIONS.SURRENDER[rulebook];
  const events = parseEvents(record.eventsJson);
  const event: CustodyEvent = {
    seq: events.length + 1,
    op: "SURRENDER",
    at: new Date().toISOString(),
    actor: input.actorGtid ?? null,
    from: { gtid: record.holderGtid, role: record.holderRole },
    rulebook,
    provision: provision.provision,
    provisionTitle: provision.title,
    note: "SIMULATION — possession/title consolidation: transferable=false, surrendered=true. No goods are released and no legal effect arises; the real eBL surrender gate is BLOCKED.",
  };
  events.push(event);

  const updated = await db.eblCustodyRecord.update({
    where: { custodyId },
    data: {
      surrendered: true,
      transferable: false,
      eventsJson: serializeEvents(events),
    },
  });

  const mapEntry = rulebookMapFor("SURRENDER", rulebook);
  const trade = record.ustn ? await requireTrade(record.ustn) : null;

  return {
    ok: true,
    action: "surrender",
    custody: toView(updated),
    appliedProvision: {
      operation: "SURRENDER",
      rulebook,
      governingProvision: provision.provision,
      provisionTitle: provision.title,
      summary: mapEntry?.summary ?? "",
      citationNote: mapEntry?.citationNote ?? CITATION_NOTE_DSUA,
    },
    trade: trade
      ? {
          ustn: trade.ustn,
          buyerGtid: trade.buyerGtid,
          sellerGtid: trade.sellerGtid,
          originCountry: trade.originCountry,
          destCountry: trade.destCountry,
        }
      : null,
    jurisdictionReadiness: {
      origin: trade ? readinessForCountry(trade.originCountry) : null,
      dest: trade ? readinessForCountry(trade.destCountry) : null,
    },
    simulation: simulationFlag(),
  };
}

// ─── possessionAssert ─────────────────────────────────────────────────────

export interface PossessionAssertInput {
  custodyId: string;
  actorGtid?: string | null;
}

/**
 * POSSESSION_ASSERT — evidentiary event only (MLETR Art. 10 functional
 * equivalence of possession / DSUA §3-10 holder standing). Appends an
 * assertion of the current holder to the chain without changing holder
 * state. Not one of the three backlog-specified POST actions, but it
 * exercises the fourth RULEBOOK_MAP row live; the chain stays append-only.
 */
export async function possessionAssert(
  input: PossessionAssertInput,
): Promise<CustodyOperationResult> {
  const custodyId = String(input?.custodyId || "").trim();
  if (!custodyId) {
    throw new Error("Invalid state: custodyId is required");
  }

  const record = await requireCustodyRecord(custodyId);
  if (!record.holderGtid) {
    throw new Error(
      `Invalid state: custody ${custodyId} has no current holder to assert possession`,
    );
  }

  const rulebook = validateRulebook(record.rulebook);
  const provision = EVENT_PROVISIONS.POSSESSION_ASSERT[rulebook];
  const events = parseEvents(record.eventsJson);
  const event: CustodyEvent = {
    seq: events.length + 1,
    op: "POSSESSION_ASSERT",
    at: new Date().toISOString(),
    actor: input.actorGtid ?? null,
    from: { gtid: record.holderGtid, role: record.holderRole },
    rulebook,
    provision: provision.provision,
    provisionTitle: provision.title,
    note: "SIMULATION — evidentiary assertion of the current holder under the possession provision; no holder state change.",
  };
  events.push(event);

  const updated = await db.eblCustodyRecord.update({
    where: { custodyId },
    data: { eventsJson: serializeEvents(events) },
  });

  const mapEntry = rulebookMapFor("POSSESSION_ASSERT", rulebook);
  const trade = record.ustn ? await requireTrade(record.ustn) : null;

  return {
    ok: true,
    action: "possession-assert",
    custody: toView(updated),
    appliedProvision: {
      operation: "POSSESSION_ASSERT",
      rulebook,
      governingProvision: provision.provision,
      provisionTitle: provision.title,
      summary: mapEntry?.summary ?? "",
      citationNote: mapEntry?.citationNote ?? CITATION_NOTE_MLETR,
    },
    trade: trade
      ? {
          ustn: trade.ustn,
          buyerGtid: trade.buyerGtid,
          sellerGtid: trade.sellerGtid,
          originCountry: trade.originCountry,
          destCountry: trade.destCountry,
        }
      : null,
    jurisdictionReadiness: {
      origin: trade ? readinessForCountry(trade.originCountry) : null,
      dest: trade ? readinessForCountry(trade.destCountry) : null,
    },
    simulation: simulationFlag(),
  };
}

// ─── Queries ──────────────────────────────────────────────────────────────

export interface CustodyForTradeResult {
  ok: true;
  ustn: string;
  trade: {
    ustn: string;
    buyerGtid: string;
    sellerGtid: string;
    originCountry: string;
    destCountry: string;
    commodity: string | null;
    status: string;
  };
  jurisdictionReadiness: {
    origin: CountryReadiness | null;
    dest: CountryReadiness | null;
  };
  custodies: Array<CustodyRecordView & { openEventProvision: string }>;
  simulation: SimulationFlag;
}

export async function custodyForTrade(
  ustn: string,
): Promise<CustodyForTradeResult> {
  const trade = await requireTrade(ustn);
  const records = await db.eblCustodyRecord.findMany({
    where: { ustn },
    orderBy: { createdAt: "asc" },
  });

  return {
    ok: true,
    ustn,
    trade: {
      ustn: trade.ustn,
      buyerGtid: trade.buyerGtid,
      sellerGtid: trade.sellerGtid,
      originCountry: trade.originCountry,
      destCountry: trade.destCountry,
      commodity: trade.commodity ?? null,
      status: trade.status ?? "",
    },
    jurisdictionReadiness: {
      origin: readinessForCountry(trade.originCountry),
      dest: readinessForCountry(trade.destCountry),
    },
    custodies: records.map((r) => {
      const view = toView(r);
      return {
        ...view,
        openEventProvision:
          view.events.find((e) => e.op === "OPEN")?.provision ?? "n/a",
      };
    }),
    simulation: simulationFlag(),
  };
}

export interface ListCustodiesResult {
  ok: true;
  count: number;
  custodies: CustodyRecordView[];
  simulation: SimulationFlag;
}

export async function listCustodies(
  limit: number = 20,
): Promise<ListCustodiesResult> {
  const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 100);
  const records = await db.eblCustodyRecord.findMany({
    orderBy: { createdAt: "desc" },
    take: safeLimit,
  });
  return {
    ok: true,
    count: records.length,
    custodies: records.map(toView),
    simulation: simulationFlag(),
  };
}

export interface RulebookStatsResult {
  ok: true;
  snapshot: typeof JURISDICTION_SNAPSHOT;
  records: {
    total: number;
    byRulebook: Record<string, number>;
    activeTransfers: number; // still circulating: transferable && !surrendered
    surrenders: number;
  };
  jurisdictionReadiness: {
    countriesTouched: string[];
    readiness: CountryReadiness[];
  };
  simulation: SimulationFlag;
}

export async function rulebookStats(): Promise<RulebookStatsResult> {
  const total = await db.eblCustodyRecord.count();
  const byRulebookRows = await db.eblCustodyRecord.groupBy({
    by: ["rulebook"],
    _count: { _all: true },
  });
  const byRulebook: Record<string, number> = {};
  for (const row of byRulebookRows) {
    byRulebook[row.rulebook] = row._count._all;
  }
  const activeTransfers = await db.eblCustodyRecord.count({
    where: { transferable: true, surrendered: false },
  });
  const surrenders = await db.eblCustodyRecord.count({
    where: { surrendered: true },
  });

  // Jurisdiction readiness across the origin/dest countries of the trades
  // that actually have custody records (real data, not fabricated).
  const custodyTradeUstns = await db.eblCustodyRecord.findMany({
    where: { ustn: { not: null } },
    select: { ustn: true },
    distinct: ["ustn"],
  });
  const ustns = custodyTradeUstns
    .map((r) => r.ustn)
    .filter((u): u is string => !!u);
  const trades = ustns.length
    ? await db.trade.findMany({
        where: { ustn: { in: ustns } },
        select: { originCountry: true, destCountry: true },
      })
    : [];
  const countriesTouched = [
    ...new Set(
      trades
        .flatMap((t) => [t.originCountry, t.destCountry])
        .map((c) => (c || "").trim().toUpperCase())
        .filter(Boolean),
    ),
  ].sort();
  const readiness = countriesTouched.map((c) => {
    const jurisdiction = jurisdictionForCountry(c);
    return {
      country: c,
      mletrReady: !!jurisdiction && jurisdiction.basis === "MLETR",
      basis: jurisdiction?.basis ?? "NOT_ENACTED",
      instrument: jurisdiction?.instrument ?? null,
      caveat: snapshotMeta.legalCaveat,
    };
  });

  return {
    ok: true,
    snapshot: JURISDICTION_SNAPSHOT,
    records: { total, byRulebook, activeTransfers, surrenders },
    jurisdictionReadiness: { countriesTouched, readiness },
    simulation: simulationFlag(),
  };
}

// ─── Full summary (GET default) ────────────────────────────────────────────

export async function rulebookSummary() {
  const [stats, records] = await Promise.all([
    rulebookStats(),
    listCustodies(20),
  ]);
  return {
    ok: true,
    snapshot: JURISDICTION_SNAPSHOT,
    jurisdictions: MLETR_JURISDICTIONS,
    rulebookMap: RULEBOOK_MAP,
    stats: {
      records: stats.records,
      jurisdictionReadiness: stats.jurisdictionReadiness,
    },
    records: records.custodies,
    simulation: simulationFlag(),
  };
}
