// ═══════════════════════════════════════════════════════════════════════════
// SGTX — First-Mile Agri Traceability Engine (Innovation Cycle 2, backlog N8,
// roadmap score 7.5) — R1 research gap #3:
// "first-mile agri traceability as a service for MENA→EU corridors —
//  farm-plot → eBL → LC → settlement chain for Egypt→EU agri."
// ═══════════════════════════════════════════════════════════════════════════
//
// Corridor chain model (8 canonical stages, in first-mile→settlement order):
//
//   FARM_PLOT → HARVEST → COOLING → PACKING → TRANSPORT → PORT → EBL → CUSTOMS
//   └────────── first-mile (farm side) ──────────┘└── leg ──┘└─ docs/doors ─┘
//
// Evidence policy (honest by design):
//
//   * Every stage event MAY carry an evidenceRef, but a ref is only ever
//     AUTO-LINKED to a REAL platform artifact that exists as a row:
//       TRANSPORT / PORT  → Shipment.id                     (SHIP:{id})
//       EBL                → Certificate.id                 (CERT:{id})
//                             … falling back to the trade's real bill-of-
//                             lading Document row            (DOC-BL:{id})
//       CUSTOMS            → CustomsDeclaration.declarationNo (DECL:{no})
//                             … falling back to the row id    (DECL-ID:{id})
//       HARVEST / PACKING  → Lot.lotNumber when real lot rows exist (LOT:{no})
//       FARM_PLOT / COOLING→ no platform artifact exists yet → evidenceRef
//                             stays NULL and the event records honestly
//                             (payload.evidenceSource = "NONE").
//   * A caller-supplied evidenceRef is kept verbatim and tagged
//     evidenceSource = "CALLER" (provenance is visible, not laundered).
//   * When no real artifact exists, evidenceRef is null — NEVER fabricated.
//
// Demo seeding policy (honest provenance):
//
//   seedDemoChain() back-fills the four FIRST-MILE stages (FARM_PLOT →
//   HARVEST → COOLING → PACKING) for an agri trade that lacks them, with
//   payload.source = "DEMO_SEED" on every event. Fully deterministic:
//     * dates are derived from the trade's OWN timestamps (anchor = earliest
//       of trade.createdAt and every real artifact timestamp — shipment
//       etd/createdAt, customs/lab/QC/certificate/document createdAt — so
//       seeded first-mile events always PREDATE the trade's real artifacts);
//     * lot/plot ids are derived from an FNV-1a hash of the USTN;
//     * NO Math.random, NO invented evidence — real refs only (e.g. a real
//       Lot row for HARVEST/PACKING when the trade has Lot rows).
//   Stages that already have events are skipped, never duplicated.
// ═══════════════════════════════════════════════════════════════════════════

import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";
import {
  getPortByLocode,
  getPortsByCountry,
} from "@/lib/sgtx/reference-data/worldwide-ports";

// ─────────────────────────────────────────────────────────────────────────────
// Stage model
// ─────────────────────────────────────────────────────────────────────────────

/** The 8 canonical corridor stages, in first-mile → settlement order. */
export const AGRI_STAGES = [
  "FARM_PLOT",
  "HARVEST",
  "COOLING",
  "PACKING",
  "TRANSPORT",
  "PORT",
  "EBL",
  "CUSTOMS",
] as const;

export type AgriStage = (typeof AGRI_STAGES)[number];

/** First-mile (farm-side) stages — the gap this engine closes. */
export const FIRST_MILE_STAGES: readonly AgriStage[] = [
  "FARM_PLOT",
  "HARVEST",
  "COOLING",
  "PACKING",
];

/** Deterministic day-offsets (before the anchor) for seeded first-mile stages. */
const SEED_DAY_OFFSETS: Record<string, number> = {
  FARM_PLOT: 14,
  HARVEST: 11,
  COOLING: 8,
  PACKING: 5,
};

export function isAgriStage(stage: unknown): stage is AgriStage {
  return (
    typeof stage === "string" &&
    (AGRI_STAGES as readonly string[]).includes(stage)
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// HS classification — WCO chapters 01–24 = live animals, meat, fish, dairy,
// produce, cereals, oil seeds, sugars, cocoa, flours, tobacco, residues → agri.
// ─────────────────────────────────────────────────────────────────────────────

export const AGRI_HS_CHAPTERS = [
  "01", "02", "03", "04", "05", "06", "07", "08",
  "09", "10", "11", "12", "13", "14", "15", "16",
  "17", "18", "19", "20", "21", "22", "23", "24",
] as const;

/** Minimal trade shape needed for the agri HS prefix check. */
export interface AgriHsLike {
  commodityHs?: string | null;
}

/** True when the trade's HS code (commodityHs) falls in WCO chapters 01–24. */
export function isAgriTrade(trade: AgriHsLike): boolean {
  const hs = (trade?.commodityHs ?? "").toString().trim();
  if (!hs) return false;
  const digits = hs.replace(/[^0-9]/g, "");
  if (digits.length < 2) return false;
  return (AGRI_HS_CHAPTERS as readonly string[]).includes(digits.slice(0, 2));
}

/** Prisma where-clause for the agri HS prefix check. */
function agriTradeWhere() {
  return {
    OR: (AGRI_HS_CHAPTERS as readonly string[]).map((ch) => ({
      commodityHs: { startsWith: ch },
    })),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Corridor geography (deterministic, reference-data based)
// ─────────────────────────────────────────────────────────────────────────────

/** MENA origin countries (R1 gap focus: MENA→EU agri corridors). */
export const MENA_COUNTRIES = [
  "EG", "MA", "TN", "DZ", "LY", "SD", "DJ", "SO", "MR",
  "JO", "LB", "PS", "IL", "SY", "IQ", "YE", "KW", "SA",
  "AE", "QA", "BH", "OM", "TR",
] as const;

/** EU member destinations. */
export const EU_COUNTRIES = [
  "DE", "IT", "NL", "FR", "ES", "PT", "BE", "LU", "AT", "IE", "GR",
  "PL", "CZ", "SK", "HU", "SI", "RO", "BG", "HR", "SE", "DK", "FI",
  "EE", "LV", "LT", "MT", "CY",
] as const;

export function isMenaToEuCorridor(
  origin?: string | null,
  dest?: string | null,
): boolean {
  const o = (origin ?? "").toUpperCase();
  const d = (dest ?? "").toUpperCase();
  return (
    (MENA_COUNTRIES as readonly string[]).includes(o) &&
    (EU_COUNTRIES as readonly string[]).includes(d)
  );
}

export interface PortGeo {
  name: string;
  country: string;
  lat?: number;
  lng?: number;
  locode?: string;
  resolved: "EXACT" | "FUZZY" | "UNRESOLVED";
}

/**
 * Resolve a port string ("EGALX", "Alexandria (EGALX)", "Unknown") against the
 * platform's real UN/LOCODE reference table. Deterministic; never fabricates
 * coordinates — unmatched ports return resolved:"UNRESOLVED" with no lat/lng.
 */
function geocodePort(
  portStr: string | null | undefined,
  fallbackCountry?: string | null,
): PortGeo | null {
  const raw = (portStr ?? "").trim();
  if (!raw || /^unknown$/i.test(raw)) return null;
  const m = /\b([A-Z]{2}[A-Z0-9]{3})\b/.exec(raw);
  const country = (
    m ? m[1].slice(0, 2) : (fallbackCountry ?? "").slice(0, 2)
  ).toUpperCase();
  if (m) {
    const exact = getPortByLocode(m[1]);
    if (exact) {
      return {
        name: exact.name,
        country: exact.country,
        lat: exact.lat,
        lng: exact.lon,
        locode: exact.locode,
        resolved: "EXACT",
      };
    }
  }
  if (country) {
    const candidates = getPortsByCountry(country);
    const fuzzy = candidates.find((p) =>
      raw.toLowerCase().includes(p.name.toLowerCase()),
    );
    if (fuzzy) {
      return {
        name: fuzzy.name,
        country: fuzzy.country,
        lat: fuzzy.lat,
        lng: fuzzy.lon,
        locode: fuzzy.locode,
        resolved: "FUZZY",
      };
    }
  }
  return { name: raw, country, resolved: "UNRESOLVED" };
}

// ─────────────────────────────────────────────────────────────────────────────
// Deterministic helpers (no Math.random anywhere in this engine)
// ─────────────────────────────────────────────────────────────────────────────

/** FNV-1a 32-bit hash → 8 lowercase hex chars. Deterministic per input. */
function fnv1a32(input: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

/**
 * Next trace id: AGR-TRACE-YYYYMMDD-NNN. Sequence derives from the count of
 * same-day trace ids in the DB (plus collision walk) — deterministic given DB
 * state, never random.
 */
async function nextTraceId(): Promise<string> {
  const day = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const prefix = `AGR-TRACE-${day}`;
  const existing = await db.traceabilityEvent.findMany({
    where: { traceId: { startsWith: prefix } },
    select: { traceId: true },
  });
  const used = new Set(existing.map((e) => e.traceId));
  let seq = used.size + 1;
  while (used.has(`${prefix}-${String(seq).padStart(3, "0")}`)) seq++;
  return `${prefix}-${String(seq).padStart(3, "0")}`;
}

function safeJsonParse(
  raw: string | null | undefined,
): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Trade row access
// ─────────────────────────────────────────────────────────────────────────────

const TRADE_SELECT = {
  id: true,
  ustn: true,
  commodity: true,
  commodityHs: true,
  originCountry: true,
  destCountry: true,
  originPort: true,
  destPort: true,
  buyerGtid: true,
  sellerGtid: true,
  coldChain: true,
  netWeightKg: true,
  grossWeightKg: true,
  packaging: true,
  tradeValueUsd: true,
  createdAt: true,
};

interface TradeRow {
  id: string;
  ustn: string;
  commodity: string;
  commodityHs: string | null;
  originCountry: string;
  destCountry: string;
  originPort: string;
  destPort: string;
  buyerGtid: string;
  sellerGtid: string;
  coldChain: boolean;
  netWeightKg: number;
  grossWeightKg: number;
  packaging: string | null;
  tradeValueUsd: number;
  createdAt: Date;
}

async function lookupTrade(ustn: string): Promise<TradeRow | null> {
  const trade = await db.trade.findUnique({
    where: { ustn },
    select: TRADE_SELECT,
  });
  return (trade as TradeRow | null) ?? null;
}

function tradeContext(trade: TradeRow) {
  return {
    commodity: trade.commodity,
    hs: trade.commodityHs,
    corridor: `${trade.originCountry}->${trade.destCountry}`,
    originCountry: trade.originCountry,
    destCountry: trade.destCountry,
    coldChain: trade.coldChain,
    netWeightKg: trade.netWeightKg,
    menaToEu: isMenaToEuCorridor(trade.originCountry, trade.destCountry),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Evidence resolution — REAL platform artifacts only
// ─────────────────────────────────────────────────────────────────────────────

export type EvidenceKind =
  | "SHIPMENT"
  | "CERTIFICATE"
  | "BL_DOCUMENT"
  | "CUSTOMS_DECLARATION"
  | "LOT";

export interface EvidenceArtifact {
  kind: EvidenceKind;
  id: string;
  label: string;
}

interface ResolvedEvidence {
  ref: string;
  artifact: EvidenceArtifact;
}

/** Document.type values that represent a real bill of lading / eBL artifact. */
const BL_DOC_TYPES = [
  "BILL_LADING",
  "BILL_OF_LADING",
  "EBL",
  "BL",
  "SEA_WAYBILL",
  "SWB",
];

async function resolveShipmentEvidence(
  tradeId: string,
  stage: "TRANSPORT" | "PORT",
): Promise<ResolvedEvidence | null> {
  const ships = await db.shipment.findMany({
    where: { tradeId },
    orderBy: [{ sequence: "asc" }],
    select: {
      id: true,
      sequence: true,
      status: true,
      vesselName: true,
      containerNo: true,
      departedAt: true,
      portCheckInTime: true,
    },
  });
  if (ships.length === 0) return null;
  const pick =
    ships.find((s) =>
      stage === "PORT" ? s.portCheckInTime != null : s.departedAt != null,
    ) ??
    ships.find((s) =>
      [
        "LOADED",
        "DEPARTED",
        "IN_TRANSIT",
        "ARRIVED",
        "RELEASED",
        "DELIVERED",
      ].includes(s.status),
    ) ??
    ships[0];
  const label = `${pick.vesselName ?? pick.containerNo ?? "shipment"} (seq ${pick.sequence}, ${pick.status})`;
  return {
    ref: `SHIP:${pick.id}`,
    artifact: { kind: "SHIPMENT", id: pick.id, label },
  };
}

async function resolveEblEvidence(
  tradeId: string,
): Promise<ResolvedEvidence | null> {
  // Priority 1: a real Certificate row linked to the trade (certificate id).
  const cert = await db.certificate.findFirst({
    where: { tradeId },
    orderBy: { uploadedAt: "asc" },
    select: { id: true, certificateType: true, issuer: true },
  });
  if (cert) {
    return {
      ref: `CERT:${cert.id}`,
      artifact: {
        kind: "CERTIFICATE",
        id: cert.id,
        label: `${cert.certificateType}${cert.issuer ? ` — ${cert.issuer}` : ""}`,
      },
    };
  }
  // Priority 2: the trade's real bill-of-lading Document row.
  const doc = await db.document.findFirst({
    where: { tradeId, type: { in: BL_DOC_TYPES } },
    orderBy: { createdAt: "asc" },
    select: { id: true, type: true, title: true },
  });
  if (doc) {
    return {
      ref: `DOC-BL:${doc.id}`,
      artifact: { kind: "BL_DOCUMENT", id: doc.id, label: doc.title ?? doc.type },
    };
  }
  return null;
}

async function resolveCustomsEvidence(
  tradeId: string,
): Promise<ResolvedEvidence | null> {
  // Prefer the strongest REAL declaration: numbered + already beyond DRAFT
  // (SIGNED/ASSESSED/CLEARED/…), earliest EXPORT side first (EXPORT sorts
  // before IMPORT — origin side of the corridor first).
  const strong = await db.customsDeclaration.findFirst({
    where: {
      tradeId,
      declarationNo: { not: null },
      status: { notIn: ["DRAFT"] },
    },
    orderBy: [{ regime: "asc" }, { createdAt: "asc" }],
    select: { id: true, declarationNo: true, regime: true, status: true },
  });
  if (strong?.declarationNo) {
    return {
      ref: `DECL:${strong.declarationNo}`,
      artifact: {
        kind: "CUSTOMS_DECLARATION",
        id: strong.id,
        label: `${strong.declarationNo} (${strong.regime}, ${strong.status})`,
      },
    };
  }
  const numbered = await db.customsDeclaration.findFirst({
    where: { tradeId, declarationNo: { not: null } },
    orderBy: [{ regime: "asc" }, { createdAt: "asc" }],
    select: { id: true, declarationNo: true, regime: true, status: true },
  });
  if (numbered?.declarationNo) {
    return {
      ref: `DECL:${numbered.declarationNo}`,
      artifact: {
        kind: "CUSTOMS_DECLARATION",
        id: numbered.id,
        label: `${numbered.declarationNo} (${numbered.regime}, ${numbered.status})`,
      },
    };
  }
  const anyDecl = await db.customsDeclaration.findFirst({
    where: { tradeId },
    orderBy: { createdAt: "asc" },
    select: { id: true, regime: true, status: true },
  });
  if (anyDecl) {
    return {
      ref: `DECL-ID:${anyDecl.id}`,
      artifact: {
        kind: "CUSTOMS_DECLARATION",
        id: anyDecl.id,
        label: `declaration ${anyDecl.id.slice(-8)} (${anyDecl.regime}, ${anyDecl.status})`,
      },
    };
  }
  return null;
}

/**
 * Auto-link a stage to a REAL platform artifact row. Returns null when the
 * trade has no real artifact for that stage — the caller then records the
 * event honestly with evidenceRef = null.
 */
async function resolveStageEvidence(
  stage: AgriStage,
  tradeId: string,
): Promise<ResolvedEvidence | null> {
  switch (stage) {
    case "TRANSPORT":
    case "PORT":
      return resolveShipmentEvidence(tradeId, stage);
    case "EBL":
      return resolveEblEvidence(tradeId);
    case "CUSTOMS":
      return resolveCustomsEvidence(tradeId);
    default:
      // FARM_PLOT / HARVEST / COOLING / PACKING — no platform artifact
      // for these stages in the row stores this engine knows (Lot rows are
      // the exception, handled by the seeder).
      return null;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Event serialization
// ─────────────────────────────────────────────────────────────────────────────

export interface SerializedEvent {
  id: string;
  traceId: string;
  ustn: string | null;
  stage: string;
  actorGtid: string | null;
  location: Record<string, unknown> | null;
  evidenceRef: string | null;
  payload: Record<string, unknown> | null;
  recordedAt: string;
}

interface EventRow {
  id: string;
  traceId: string;
  ustn: string | null;
  stage: string;
  actorGtid: string | null;
  locationJson: string | null;
  evidenceRef: string | null;
  payloadJson: string | null;
  recordedAt: Date;
}

function serializeEvent(ev: EventRow): SerializedEvent {
  return {
    id: ev.id,
    traceId: ev.traceId,
    ustn: ev.ustn,
    stage: ev.stage,
    actorGtid: ev.actorGtid,
    location: safeJsonParse(ev.locationJson),
    evidenceRef: ev.evidenceRef,
    payload: safeJsonParse(ev.payloadJson),
    recordedAt: ev.recordedAt.toISOString(),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// recordEvent — append one stage event with honest evidence linking
// ─────────────────────────────────────────────────────────────────────────────

export interface AgriLocationInput {
  name?: string;
  country?: string;
  lat?: number;
  lng?: number;
}

export interface AgriRecordInput {
  ustn: string;
  stage: AgriStage;
  actorGtid?: string;
  location?: AgriLocationInput;
  evidenceRef?: string;
  payload?: Record<string, unknown>;
}

export interface AgriRecordResult {
  event: SerializedEvent;
  evidenceSource: "CALLER" | "PLATFORM" | "NONE";
  evidenceArtifact: EvidenceArtifact | null;
  resolvedEvidenceRef: string | null;
  isAgriTrade: boolean;
  coveredStages: string[];
  missingStages: string[];
}

export async function recordEvent(
  input: AgriRecordInput,
): Promise<AgriRecordResult> {
  const ustn = String(input?.ustn ?? "").trim();
  if (!ustn) throw new Error("ustn is required");
  const stage = input?.stage;
  if (!isAgriStage(stage)) {
    throw new Error(
      `invalid stage "${String(stage)}" — must be one of: ${AGRI_STAGES.join(" | ")}`,
    );
  }

  const trade = await lookupTrade(ustn);
  if (!trade) throw new Error(`Trade ${ustn} not found`);

  // Evidence: caller-provided ref wins (tagged CALLER); otherwise auto-link
  // to a real platform artifact (tagged PLATFORM); otherwise honest null.
  let evidenceSource: "CALLER" | "PLATFORM" | "NONE" = "NONE";
  let resolvedRef: string | null = null;
  let artifact: EvidenceArtifact | null = null;
  const callerRef =
    typeof input.evidenceRef === "string" ? input.evidenceRef.trim() : "";
  if (callerRef) {
    evidenceSource = "CALLER";
    resolvedRef = callerRef;
  } else {
    const auto = await resolveStageEvidence(stage, trade.id);
    if (auto) {
      evidenceSource = "PLATFORM";
      resolvedRef = auto.ref;
      artifact = auto.artifact;
    }
  }

  // Location: caller-provided, else derived from the trade's origin port
  // against the real UN/LOCODE reference table.
  let location: Record<string, unknown> | null = null;
  if (
    input.location &&
    typeof input.location === "object" &&
    !Array.isArray(input.location)
  ) {
    location = {
      ...(input.location as Record<string, unknown>),
      providedBy: "CALLER",
    };
  } else if (stage === "TRANSPORT" || stage === "PORT") {
    const geo = geocodePort(trade.originPort, trade.originCountry);
    if (geo) {
      location = {
        name: geo.name,
        country: geo.country,
        ...(geo.lat != null ? { lat: geo.lat, lng: geo.lng } : {}),
        ...(geo.locode ? { locode: geo.locode } : {}),
        geocode: geo.resolved,
        providedBy: "PORT_REFERENCE",
        resolvedFrom: "trade.originPort",
      };
    }
  }

  // Payload: caller fields merged under reserved provenance keys.
  const callerPayload =
    input.payload &&
    typeof input.payload === "object" &&
    !Array.isArray(input.payload)
      ? (input.payload as Record<string, unknown>)
      : {};
  const payload: Record<string, unknown> = {
    ...callerPayload,
    source: "MANUAL_RECORD",
    recordedVia: "api:sgtx/agri-trace",
    stage,
    ustn,
    tradeContext: tradeContext(trade),
    evidenceSource,
    ...(artifact ? { evidenceArtifact: artifact } : {}),
  };

  const traceId = await nextTraceId();
  const created = await db.traceabilityEvent.create({
    data: {
      traceId,
      ustn,
      stage,
      actorGtid:
        typeof input.actorGtid === "string" && input.actorGtid.trim()
          ? input.actorGtid.trim()
          : null,
      locationJson: location ? JSON.stringify(location) : null,
      evidenceRef: resolvedRef,
      payloadJson: JSON.stringify(payload),
    },
  });

  const stageEvents = await db.traceabilityEvent.findMany({
    where: { ustn },
    select: { stage: true },
  });
  const covered = new Set(stageEvents.map((e) => e.stage));
  const coveredStages = (AGRI_STAGES as readonly string[]).filter((s) =>
    covered.has(s),
  );
  const missingStages = (AGRI_STAGES as readonly string[]).filter(
    (s) => !covered.has(s),
  );

  logger.info("[agri-trace] recorded", {
    traceId,
    ustn,
    stage,
    evidenceSource,
  });

  return {
    event: serializeEvent(created as EventRow),
    evidenceSource,
    evidenceArtifact: artifact,
    resolvedEvidenceRef: resolvedRef,
    isAgriTrade: isAgriTrade(trade),
    coveredStages,
    missingStages,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// chainForTrade — the full stage view for one trade's corridor chain
// ─────────────────────────────────────────────────────────────────────────────

export interface StageEvidenceSummary {
  eventCount: number;
  evidenceLinked: number;
  evidenceRefs: string[];
  sources: string[];
}

export interface StageView {
  stage: AgriStage;
  events: SerializedEvent[];
  evidenceSummary: StageEvidenceSummary;
}

export interface ChainDetail {
  ustn: string;
  isAgriTrade: boolean;
  hasChain: boolean;
  eventCount: number;
  trade: ReturnType<typeof tradeContext> & {
    originPort: string;
    destPort: string;
    portCorridor: string;
    tradeValueUsd: number;
    createdAt: string;
  };
  stages: StageView[];
  coveredStages: string[];
  missingStages: string[];
  firstMileCoverage: {
    covered: string[];
    missing: string[];
    complete: boolean;
  };
  evidenceLinked: number;
  firstEventAt: string | null;
  lastEventAt: string | null;
}

export async function chainForTrade(ustn: string): Promise<ChainDetail> {
  const trade = await lookupTrade(ustn);
  if (!trade) throw new Error(`Trade ${ustn} not found`);

  const events = await db.traceabilityEvent.findMany({
    where: { ustn },
    orderBy: [{ recordedAt: "asc" }, { id: "asc" }],
  });
  const serialized = (events as unknown as EventRow[]).map(serializeEvent);

  const stages: StageView[] = AGRI_STAGES.map((stage) => {
    const stageEvents = serialized.filter((e) => e.stage === stage);
    const refs = stageEvents
      .map((e) => e.evidenceRef)
      .filter((r): r is string => typeof r === "string" && r.length > 0);
    const sources = stageEvents.map(
      (e) =>
        (e.payload?.evidenceSource as string) ??
        (e.payload?.source as string) ??
        "UNKNOWN",
    );
    return {
      stage,
      events: stageEvents,
      evidenceSummary: {
        eventCount: stageEvents.length,
        evidenceLinked: refs.length,
        evidenceRefs: refs,
        sources,
      },
    };
  });

  const coveredStages = stages
    .filter((s) => s.events.length > 0)
    .map((s) => s.stage);
  const missingStages = stages
    .filter((s) => s.events.length === 0)
    .map((s) => s.stage);
  const firstMileCovered = FIRST_MILE_STAGES.filter((s) =>
    coveredStages.includes(s),
  );
  const firstMileMissing = FIRST_MILE_STAGES.filter(
    (s) => !coveredStages.includes(s),
  );

  return {
    ustn,
    isAgriTrade: isAgriTrade(trade),
    hasChain: serialized.length > 0,
    eventCount: serialized.length,
    trade: {
      ...tradeContext(trade),
      originPort: trade.originPort,
      destPort: trade.destPort,
      portCorridor: `${trade.originPort}->${trade.destPort}`,
      tradeValueUsd: trade.tradeValueUsd,
      createdAt: trade.createdAt.toISOString(),
    },
    stages,
    coveredStages,
    missingStages,
    firstMileCoverage: {
      covered: firstMileCovered,
      missing: firstMileMissing,
      complete: firstMileMissing.length === 0,
    },
    evidenceLinked: serialized.filter((e) => e.evidenceRef).length,
    firstEventAt: serialized.length ? serialized[0].recordedAt : null,
    lastEventAt: serialized.length
      ? serialized[serialized.length - 1].recordedAt
      : null,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// seedDemoChain — deterministic first-mile back-fill for agri trades
// ─────────────────────────────────────────────────────────────────────────────

export interface SeededStageResult {
  stage: AgriStage;
  traceId: string;
  recordedAt: string;
  evidenceRef: string | null;
  evidenceSource: "PLATFORM" | "NONE";
}

export interface AgriSeedResult {
  ustn: string;
  isAgriTrade: boolean;
  anchor: string;
  anchorBasis: string;
  demoLotId: string;
  demoPlotRef: string;
  created: SeededStageResult[];
  skipped: Array<{ stage: AgriStage; reason: "STAGE_ALREADY_RECORDED" }>;
  realEvidenceLinked: number;
  note: string;
}

export async function seedDemoChain(ustn: string): Promise<AgriSeedResult> {
  const trade = await lookupTrade(ustn);
  if (!trade) throw new Error(`Trade ${ustn} not found`);
  if (!isAgriTrade(trade)) {
    throw new Error(
      `trade ${ustn} is not agri (commodityHs="${trade.commodityHs ?? "null"}") — demo seed only covers HS chapters 01-24`,
    );
  }

  const existing = await db.traceabilityEvent.findMany({
    where: { ustn },
    select: { stage: true },
  });
  const existingStages = new Set(existing.map((e) => e.stage));
  const skipped: Array<{
    stage: AgriStage;
    reason: "STAGE_ALREADY_RECORDED";
  }> = [];
  for (const stage of FIRST_MILE_STAGES) {
    if (existingStages.has(stage)) {
      skipped.push({ stage, reason: "STAGE_ALREADY_RECORDED" });
    }
  }
  if (skipped.length === FIRST_MILE_STAGES.length) {
    return {
      ustn,
      isAgriTrade: true,
      anchor: "",
      anchorBasis: "N/A (nothing to seed)",
      demoLotId: "",
      demoPlotRef: "",
      created: [],
      skipped,
      realEvidenceLinked: 0,
      note: "first-mile chain already fully recorded — nothing seeded",
    };
  }

  // Real Lot rows are the only real first-mile evidence the platform can hold
  // (harvest/pack dates, lot numbers). Linked ONLY when they exist.
  const lots = await db.lot.findMany({
    where: { OR: [{ tradeId: trade.id }, { ustn }] },
    orderBy: [{ lotNumber: "asc" }],
    select: { id: true, lotNumber: true, harvestDate: true, packDate: true },
  });

  // Anchor = earliest of the trade's own timestamps and every real artifact
  // timestamp, so every seeded first-mile event strictly PREDATES the trade's
  // real artifacts ("only stages before the trade's existing real artifacts").
  const anchorCandidates: Array<{ label: string; at: Date | null }> = [
    { label: "trade.createdAt", at: trade.createdAt },
  ];
  const shipAgg = await db.shipment.aggregate({
    where: { tradeId: trade.id },
    _min: { createdAt: true, etd: true, departedAt: true },
  });
  anchorCandidates.push(
    { label: "Shipment.createdAt", at: shipAgg._min.createdAt ?? null },
    { label: "Shipment.etd", at: shipAgg._min.etd ?? null },
    { label: "Shipment.departedAt", at: shipAgg._min.departedAt ?? null },
  );
  const customsAgg = await db.customsDeclaration.aggregate({
    where: { tradeId: trade.id },
    _min: { createdAt: true },
  });
  anchorCandidates.push({
    label: "CustomsDeclaration.createdAt",
    at: customsAgg._min.createdAt ?? null,
  });
  const labAgg = await db.labTest.aggregate({
    where: { tradeId: trade.id },
    _min: { createdAt: true },
  });
  anchorCandidates.push({
    label: "LabTest.createdAt",
    at: labAgg._min.createdAt ?? null,
  });
  const qcAgg = await db.qcInspection.aggregate({
    where: { tradeId: trade.id },
    _min: { createdAt: true },
  });
  anchorCandidates.push({
    label: "QcInspection.createdAt",
    at: qcAgg._min.createdAt ?? null,
  });
  const certAgg = await db.certificate.aggregate({
    where: { tradeId: trade.id },
    _min: { uploadedAt: true },
  });
  anchorCandidates.push({
    label: "Certificate.uploadedAt",
    at: certAgg._min.uploadedAt ?? null,
  });
  const docAgg = await db.document.aggregate({
    where: { tradeId: trade.id },
    _min: { createdAt: true },
  });
  anchorCandidates.push({
    label: "Document.createdAt",
    at: docAgg._min.createdAt ?? null,
  });

  let anchor = trade.createdAt;
  let anchorBasis = "trade.createdAt";
  for (const cand of anchorCandidates) {
    if (cand.at && cand.at.getTime() < anchor.getTime()) {
      anchor = cand.at;
      anchorBasis = cand.label;
    }
  }

  // Deterministic demo lot/plot ids from the USTN hash.
  const hash = fnv1a32(ustn);
  const lotId = `LOT-${hash.slice(0, 6).toUpperCase()}`;
  const plotRef = `PLOT-${hash.slice(2, 8).toUpperCase()}`;

  // Region geography from the real port reference table (honest when resolved,
  // flagged UNRESOLVED when the port string isn't in the table).
  const geo = geocodePort(trade.originPort, trade.originCountry);
  const regionName = geo?.name ?? trade.originPort ?? trade.originCountry;
  const baseLocation: Record<string, unknown> = {
    name: `${regionName} production region`,
    country: trade.originCountry,
    ...(geo?.lat != null && geo?.lng != null
      ? { lat: geo.lat, lng: geo.lng }
      : {}),
    ...(geo?.locode ? { locode: geo.locode } : {}),
    geocode: geo?.resolved ?? "NONE",
    resolvedFrom: "trade.originPort",
  };

  const created: SeededStageResult[] = [];
  for (const stage of FIRST_MILE_STAGES) {
    if (existingStages.has(stage)) continue;

    const dayOffset = SEED_DAY_OFFSETS[stage] ?? 0;
    const recordedAt = new Date(anchor.getTime() - dayOffset * 86_400_000);

    // Real evidence refs only: Lot rows for HARVEST/PACKING when they exist.
    let evidenceRef: string | null = null;
    if ((stage === "HARVEST" || stage === "PACKING") && lots.length > 0) {
      evidenceRef = `LOT:${lots[0].lotNumber}`;
    }
    const evidenceSource: "PLATFORM" | "NONE" = evidenceRef
      ? "PLATFORM"
      : "NONE";

    const stagePayload: Record<string, unknown> = (() => {
      switch (stage) {
        case "FARM_PLOT":
          return {
            plotRef,
            region: regionName,
            country: trade.originCountry,
            commodity: trade.commodity,
            hs: trade.commodityHs,
          };
        case "HARVEST":
          return {
            lotId,
            harvestedKg: trade.netWeightKg,
            commodity: trade.commodity,
            ...(lots[0]?.harvestDate
              ? { realHarvestDate: lots[0].harvestDate.toISOString() }
              : {}),
          };
        case "COOLING":
          return {
            lotId,
            coldChainRequired: trade.coldChain,
            setpointC: null,
            setpointNote:
              "no platform reefer setpoint recorded for the first mile — honest null (ReeferTelemetry rows are transport-stage)",
          };
        case "PACKING":
          return {
            lotId,
            netWeightKg: trade.netWeightKg,
            packaging: trade.packaging,
            hs: trade.commodityHs,
            ...(lots[0]?.packDate
              ? { realPackDate: lots[0].packDate.toISOString() }
              : {}),
          };
        default:
          return {};
      }
    })();

    const payload: Record<string, unknown> = {
      ...stagePayload,
      source: "DEMO_SEED",
      recordedVia: "api:sgtx/agri-trace (seed)",
      stage,
      ustn,
      tradeContext: tradeContext(trade),
      evidenceSource,
      deterministic: `fnv1a32("${ustn}")=${hash}`,
      anchorBasis,
    };

    const traceId = await nextTraceId();
    const ev = await db.traceabilityEvent.create({
      data: {
        traceId,
        ustn,
        stage,
        actorGtid: trade.sellerGtid, // exporter-of-record = first-mile actor
        locationJson: JSON.stringify(baseLocation),
        evidenceRef,
        payloadJson: JSON.stringify(payload),
        recordedAt,
      },
    });

    created.push({
      stage,
      traceId,
      recordedAt: ev.recordedAt.toISOString(),
      evidenceRef,
      evidenceSource,
    });
  }

  logger.info("[agri-trace] seeded demo first-mile chain", {
    ustn,
    created: created.length,
    skipped: skipped.length,
    anchorBasis,
  });

  return {
    ustn,
    isAgriTrade: true,
    anchor: anchor.toISOString(),
    anchorBasis,
    demoLotId: lotId,
    demoPlotRef: plotRef,
    created,
    skipped,
    realEvidenceLinked: created.filter((c) => c.evidenceRef).length,
    note:
      "DEMO_SEED provenance on every created event — dates derived from the trade's own timestamps, lot/plot ids from the USTN hash; evidence refs linked only to real platform rows.",
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// agriStats + listChains — network view
// ─────────────────────────────────────────────────────────────────────────────

export interface CorridorStat {
  corridor: string;
  origin: string;
  dest: string;
  trades: number;
  withChain: number;
  isMenaToEu: boolean;
}

export interface AgriStats {
  agriTradeCount: number;
  totalTrades: number;
  agriChapters: readonly string[];
  chainsCount: number;
  chainsOnAgriTrades: number;
  chainsOnNonAgriTrades: number;
  eventsTotal: number;
  evidenceLinkedEvents: number;
  evidenceLinkedPct: number;
  fullFirstMileChains: number;
  stageCoverage: Record<string, { chains: number; pct: number }>;
  corridors: CorridorStat[];
  menaToEu: {
    trades: number;
    chains: number;
    corridors: number;
  };
}

export async function agriStats(): Promise<AgriStats> {
  const agriTrades = await db.trade.findMany({
    where: agriTradeWhere(),
    select: TRADE_SELECT,
  });
  const totalTrades = await db.trade.count();
  const events = await db.traceabilityEvent.findMany({
    select: { ustn: true, stage: true, evidenceRef: true },
  });

  const agriUstns = new Set(agriTrades.map((t) => t.ustn));
  const eventsByUstn = new Map<
    string,
    { stages: Set<string>; evidence: number }
  >();
  for (const ev of events) {
    const key = ev.ustn ?? "";
    if (!key) continue;
    let bucket = eventsByUstn.get(key);
    if (!bucket) {
      bucket = { stages: new Set(), evidence: 0 };
      eventsByUstn.set(key, bucket);
    }
    bucket.stages.add(ev.stage);
    if (ev.evidenceRef) bucket.evidence++;
  }
  const chainUstns = [...eventsByUstn.keys()];
  const agriChainUstns = chainUstns.filter((u) => agriUstns.has(u));
  const nonAgriChainUstns = chainUstns.filter((u) => !agriUstns.has(u));
  const chainsOnAgri = agriChainUstns.length;

  const stageCoverage: Record<string, { chains: number; pct: number }> = {};
  for (const stage of AGRI_STAGES) {
    const chains = agriChainUstns.filter((u) =>
      eventsByUstn.get(u)!.stages.has(stage),
    ).length;
    stageCoverage[stage] = {
      chains,
      pct:
        chainsOnAgri === 0
          ? 0
          : Math.round((chains / chainsOnAgri) * 1000) / 10,
    };
  }

  const corridorMap = new Map<string, CorridorStat>();
  for (const t of agriTrades as TradeRow[]) {
    const key = `${t.originCountry}->${t.destCountry}`;
    let stat = corridorMap.get(key);
    if (!stat) {
      stat = {
        corridor: key,
        origin: t.originCountry,
        dest: t.destCountry,
        trades: 0,
        withChain: 0,
        isMenaToEu: isMenaToEuCorridor(t.originCountry, t.destCountry),
      };
      corridorMap.set(key, stat);
    }
    stat.trades++;
    if (eventsByUstn.has(t.ustn)) stat.withChain++;
  }
  const corridors = [...corridorMap.values()].sort(
    (a, b) => b.trades - a.trades || a.corridor.localeCompare(b.corridor),
  );

  const fullFirstMileChains = agriChainUstns.filter((u) =>
    FIRST_MILE_STAGES.every((s) => eventsByUstn.get(u)!.stages.has(s)),
  ).length;
  const evidenceLinkedEvents = events.filter((e) => e.evidenceRef).length;
  const menaToEuTrades = (agriTrades as TradeRow[]).filter((t) =>
    isMenaToEuCorridor(t.originCountry, t.destCountry),
  );
  const menaToEuChains = menaToEuTrades.filter((t) =>
    eventsByUstn.has(t.ustn),
  );

  return {
    agriTradeCount: agriTrades.length,
    totalTrades,
    agriChapters: AGRI_HS_CHAPTERS,
    chainsCount: chainUstns.length,
    chainsOnAgriTrades: chainsOnAgri,
    chainsOnNonAgriTrades: nonAgriChainUstns.length,
    eventsTotal: events.length,
    evidenceLinkedEvents,
    evidenceLinkedPct:
      events.length === 0
        ? 0
        : Math.round((evidenceLinkedEvents / events.length) * 1000) / 10,
    fullFirstMileChains,
    stageCoverage,
    corridors,
    menaToEu: {
      trades: menaToEuTrades.length,
      chains: menaToEuChains.length,
      corridors: corridors.filter((c) => c.isMenaToEu).length,
    },
  };
}

export interface ChainListItem {
  ustn: string;
  isAgriTrade: boolean;
  commodity: string | null;
  hs: string | null;
  corridor: string;
  isMenaToEu: boolean;
  eventCount: number;
  evidenceLinked: number;
  coveredStages: string[];
  missingStages: string[];
  firstMileComplete: boolean;
  firstEventAt: string;
  lastEventAt: string;
}

export async function listChains(limit = 10): Promise<ChainListItem[]> {
  const safeLimit = Math.max(1, Math.min(50, Math.floor(limit) || 10));
  const grouped = await db.traceabilityEvent.groupBy({
    by: ["ustn"],
    _count: { _all: true },
    _min: { recordedAt: true },
    _max: { recordedAt: true },
    orderBy: { _max: { recordedAt: "desc" } },
    take: safeLimit,
  });
  const ustns = grouped
    .map((g) => g.ustn)
    .filter((u): u is string => typeof u === "string" && u.length > 0);
  if (ustns.length === 0) return [];

  const trades = await db.trade.findMany({
    where: { ustn: { in: ustns } },
    select: TRADE_SELECT,
  });
  const tradeByUstn = new Map<string, TradeRow>(
    (trades as TradeRow[]).map((t) => [t.ustn, t]),
  );
  const events = await db.traceabilityEvent.findMany({
    where: { ustn: { in: ustns } },
    select: { ustn: true, stage: true, evidenceRef: true },
  });
  const stageByUstn = new Map<
    string,
    { stages: Set<string>; evidence: number }
  >();
  for (const ev of events) {
    if (!ev.ustn) continue;
    let bucket = stageByUstn.get(ev.ustn);
    if (!bucket) {
      bucket = { stages: new Set(), evidence: 0 };
      stageByUstn.set(ev.ustn, bucket);
    }
    bucket.stages.add(ev.stage);
    if (ev.evidenceRef) bucket.evidence++;
  }
  const countByUstn = new Map<string, number>();
  for (const g of grouped) {
    if (g.ustn) countByUstn.set(g.ustn, g._count._all);
  }

  const items: ChainListItem[] = [];
  for (const ustn of ustns) {
    const trade = tradeByUstn.get(ustn);
    const bucket = stageByUstn.get(ustn) ?? { stages: new Set(), evidence: 0 };
    const covered = (AGRI_STAGES as readonly string[]).filter((s) =>
      bucket.stages.has(s),
    );
    const missing = (AGRI_STAGES as readonly string[]).filter(
      (s) => !bucket.stages.has(s),
    );
    const g = grouped.find((x) => x.ustn === ustn);
    items.push({
      ustn,
      isAgriTrade: trade ? isAgriTrade(trade) : false,
      commodity: trade?.commodity ?? null,
      hs: trade?.commodityHs ?? null,
      corridor: trade
        ? `${trade.originCountry}->${trade.destCountry}`
        : "unknown",
      isMenaToEu: trade
        ? isMenaToEuCorridor(trade.originCountry, trade.destCountry)
        : false,
      eventCount: countByUstn.get(ustn) ?? 0,
      evidenceLinked: bucket.evidence,
      coveredStages: covered,
      missingStages: missing,
      firstMileComplete: FIRST_MILE_STAGES.every((s) => bucket.stages.has(s)),
      firstEventAt: g?._min.recordedAt
        ? (g._min.recordedAt as Date).toISOString()
        : "",
      lastEventAt: g?._max.recordedAt
        ? (g._max.recordedAt as Date).toISOString()
        : "",
    });
  }
  return items;
}
