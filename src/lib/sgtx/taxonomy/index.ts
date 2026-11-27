// @ts-nocheck
// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — CANONICAL TRANSPORT TAXONOMY (Master Logistics Baseline §8, P0)
// ═══════════════════════════════════════════════════════════════════════════════
// "The original audit found four inconsistent mode lists. Do not create a
//  fifth list. Separate four concepts:
//
//    Physical transport mode         ROAD, SEA, AIR, RAIL, INLAND_WATERWAY.
//    Transport service/handling type FCL, LCL, BULK, RORO, FERRY, PARCEL, COURIER…
//    Movement pattern                SINGLE_MODE, INTERMODAL, MULTIMODAL.
//    Provider capability             TRUCKING, OCEAN_FREIGHT, AIR_FREIGHT, RAIL_FREIGHT,
//                                    RORO_HANDLING, TERMINAL, DEPOT, WAREHOUSE, CUSTOMS, LAST_MILE…
//
//  All forms, APIs, database constraints, reporting … consume ONE versioned
//  catalogue." (baseline §8)
//
// The repo previously contained ~15 divergent hard-coded mode lists (audit
// LOG-B §8: OCEAN vs SEA, TRUCK vs ROAD vs TRUCKING, RO_RO vs RORO,
// INLAND_WATER vs INLAND_WATERWAY, MULTI_MODAL vs MULTIMODAL; MULTIMODAL used
// as a physical mode everywhere; FCL/LCL only as free text; SINGLE_MODE /
// INTERMODAL absent; 3 divergent capability catalogues). This module is the
// canonical versioned catalogue + the alias normalizer that existing lists
// migrate through. Consumers import from HERE; new lists must not be created.
// ═══════════════════════════════════════════════════════════════════════════════

export const TAXONOMY_VERSION = "1.0.0";

// ── Concept 1: physical transport mode (5 canonical values) ───────────────────
export const PHYSICAL_MODES = [
  "ROAD",
  "SEA",
  "AIR",
  "RAIL",
  "INLAND_WATERWAY",
] as const;
export type PhysicalMode = (typeof PHYSICAL_MODES)[number];

// ── Concept 2: transport service / handling type ──────────────────────────────
export const SERVICE_TYPES = [
  "FCL",
  "LCL",
  "BULK",
  "RORO",
  "FERRY",
  "BARGE",
  "PARCEL",
  "COURIER",
  "FLATBED",
  "REEFER_FCL",
  "TANKER",
  "BREAKBULK",
] as const;
export type ServiceType = (typeof SERVICE_TYPES)[number];

// ── Concept 3: movement pattern ────────────────────────────────────────────────
export const MOVEMENT_PATTERNS = [
  "SINGLE_MODE",
  "INTERMODAL", // one contract, multiple modes (through-transport)
  "MULTIMODAL", // multiple mode contracts, coordinated
] as const;
export type MovementPattern = (typeof MOVEMENT_PATTERNS)[number];

// ── Concept 4: provider capability ───────────────────────────────────────────
export const PROVIDER_CAPABILITIES = [
  "TRUCKING",
  "OCEAN_FREIGHT",
  "AIR_FREIGHT",
  "RAIL_FREIGHT",
  "RORO_HANDLING",
  "FERRY_OPERATIONS",
  "BARGE_OPERATIONS",
  "TERMINAL",
  "DEPOT",
  "WAREHOUSE",
  "CUSTOMS",
  "LAST_MILE",
  "FREIGHT_FORWARDING",
  "CFS",
  "LAB_TESTING",
  "QC",
] as const;
export type ProviderCapability = (typeof PROVIDER_CAPABILITIES)[number];

// ── Alias normalization table ────────────────────────────────────────────────
// Maps every legacy spelling found in the ~15 divergent lists to the canonical
// value. This is the migration path: legacy data passes through normalize*,
// new code uses the canonical constants only.
const MODE_ALIASES: Record<string, PhysicalMode | "MULTIMODAL_LEGACY"> = {
  ROAD: "ROAD",
  TRUCK: "ROAD",
  TRUCKING: "ROAD",
  ROAD_FREIGHT: "ROAD",
  SURFACE: "ROAD",
  SEA: "SEA",
  OCEAN: "SEA",
  OCEAN_FREIGHT: "SEA",
  MARITIME: "SEA",
  SEA_FREIGHT: "SEA",
  AIR: "AIR",
  AIR_FREIGHT: "AIR",
  AIR_CARGO: "AIR",
  RAIL: "RAIL",
  RAIL_FREIGHT: "RAIL",
  TRAIN: "RAIL",
  INLAND_WATERWAY: "INLAND_WATERWAY",
  INLAND_WATER: "INLAND_WATERWAY",
  INLAND_WATERWAYS: "INLAND_WATERWAY",
  BARGE: "INLAND_WATERWAY",
  RIVER: "INLAND_WATERWAY",
  // Deprecated conflations — the movement-pattern concept carries these;
  // decomposeLegacyMode() handles them, normalizeMode returns null.
  MULTIMODAL: "MULTIMODAL_LEGACY",
  MULTI_MODAL: "MULTIMODAL_LEGACY",
  INTERMODAL: "MULTIMODAL_LEGACY",
  RO_RO: "SEA",
  RORO: "SEA",
  FERRY: "SEA",
  PARCEL: "ROAD",
  COURIER: "ROAD",
};

const SERVICE_ALIASES: Record<string, ServiceType> = {
  FCL: "FCL",
  FULL_CONTAINER_LOAD: "FCL",
  LCL: "LCL",
  LESS_CONTAINER_LOAD: "LCL",
  BULK: "BULK",
  DRY_BULK: "BULK",
  RORO: "RORO",
  RO_RO: "RORO",
  ROLL_ON_ROLL_OFF: "RORO",
  FERRY: "FERRY",
  BARGE: "BARGE",
  PARCEL: "PARCEL",
  COURIER: "COURIER",
  FLATBED: "FLATBED",
  REEFER: "REEFER_FCL",
  TANKER: "TANKER",
  BREAKBULK: "BREAKBULK",
};

const CAPABILITY_ALIASES: Record<string, ProviderCapability> = {
  TRUCKING: "TRUCKING",
  ROAD_FREIGHT: "TRUCKING",
  OCEAN_FREIGHT: "OCEAN_FREIGHT",
  SHIPPING_LINE: "OCEAN_FREIGHT",
  AIR_FREIGHT: "AIR_FREIGHT",
  AIRLINE: "AIR_FREIGHT",
  RAIL_FREIGHT: "RAIL_FREIGHT",
  RAILWAY: "RAIL_FREIGHT",
  RORO_HANDLING: "RORO_HANDLING",
  FERRY_OPERATIONS: "FERRY_OPERATIONS",
  BARGE_OPERATIONS: "BARGE_OPERATIONS",
  TERMINAL: "TERMINAL",
  PORT_TERMINAL: "TERMINAL",
  DEPOT: "DEPOT",
  WAREHOUSE: "WAREHOUSE",
  CUSTOMS: "CUSTOMS",
  CUSTOMS_CLEARANCE: "CUSTOMS",
  CUSTOMS_BROKERAGE: "CUSTOMS",
  LAST_MILE: "LAST_MILE",
  FREIGHT_FORWARDING: "FREIGHT_FORWARDING",
  FORWARDER: "FREIGHT_FORWARDING",
  FORWARDING: "FREIGHT_FORWARDING",
  CFS: "CFS",
  LAB_TESTING: "LAB_TESTING",
  QC: "QC",
};

// ── Normalizers ───────────────────────────────────────────────────────────────

export function normalizeMode(raw?: string | null): PhysicalMode | null {
  if (!raw) return null;
  const t = String(raw).toUpperCase().trim();
  if ((PHYSICAL_MODES as readonly string[]).includes(t)) return t as PhysicalMode;
  const alias = MODE_ALIASES[t];
  if (alias === "MULTIMODAL_LEGACY") return null; // conflated value — see decomposeLegacyMode
  return (alias as PhysicalMode) ?? null;
}

export function normalizeServiceType(raw?: string | null): ServiceType | null {
  if (!raw) return null;
  const t = String(raw).toUpperCase().trim();
  if ((SERVICE_TYPES as readonly string[]).includes(t)) return t as ServiceType;
  return SERVICE_ALIASES[t] ?? null;
}

export function normalizeMovement(raw?: string | null): MovementPattern | null {
  if (!raw) return null;
  const t = String(raw).toUpperCase().trim();
  if ((MOVEMENT_PATTERNS as readonly string[]).includes(t)) return t as MovementPattern;
  if (t === "MULTI_MODAL" || t === "MULTIMODAL") return "MULTIMODAL";
  if (t === "INTERMODAL") return "INTERMODAL";
  if (t === "SINGLE" || t === "DIRECT") return "SINGLE_MODE";
  return null;
}

export function normalizeCapability(raw?: string | null): ProviderCapability | null {
  if (!raw) return null;
  const t = String(raw).toUpperCase().trim();
  if ((PROVIDER_CAPABILITIES as readonly string[]).includes(t)) return t as ProviderCapability;
  return CAPABILITY_ALIASES[t] ?? null;
}

// ── Legacy-mode decomposer ───────────────────────────────────────────────────
// A legacy "MULTIMODAL" mode value carries no physical-mode information —
// callers must decompose to (mode: per-leg, movementPattern: MULTIMODAL).
export function decomposeLegacyMode(raw?: string | null): {
  mode: PhysicalMode | null;
  movementPattern: MovementPattern | null;
} {
  if (!raw) return { mode: null, movementPattern: null };
  const t = String(raw).toUpperCase().trim();
  if (t === "MULTIMODAL" || t === "MULTI_MODAL" || t === "INTERMODAL") {
    return { mode: null, movementPattern: t === "INTERMODAL" ? "INTERMODAL" : "MULTIMODAL" };
  }
  return { mode: normalizeMode(t), movementPattern: normalizeMovement(t) ?? "SINGLE_MODE" };
}

// ── The catalogue (single source of truth) ────────────────────────────────────
export const TRANSPORT_TAXONOMY = {
  version: TAXONOMY_VERSION,
  physicalModes: PHYSICAL_MODES,
  serviceTypes: SERVICE_TYPES,
  movementPatterns: MOVEMENT_PATTERNS,
  providerCapabilities: PROVIDER_CAPABILITIES,
  // Semantic notes the baseline mandates (§8):
  //   "FCL/LCL are ocean service types; RoRo is specialized sea
  //    transport/handling; multimodal is a movement pattern; parcel is a
  //    delivery service class."
  notes: {
    FCL_LCL: "ocean service types, not physical modes",
    RORO: "specialized sea transport/handling, not a physical mode",
    MULTIMODAL: "a movement pattern, never a physical mode",
    PARCEL: "a delivery service class, not a physical mode",
  },
} as const;

/**
 * Compatibility map for UIs/forms that previously offered legacy mode lists:
 * each legacy label is presented with its canonical decomposition. This is
 * the ONLY sanctioned way to render a mode picker — all pickers consume the
 * canonical constants above through this map.
 */
export const MODE_PICKER_CATALOGUE = [
  ...PHYSICAL_MODES.map((m) => ({ value: m, label: m, movementPattern: "SINGLE_MODE" as MovementPattern })),
  { value: "MULTIMODAL", label: "Multimodal (multi-contract)", movementPattern: "MULTIMODAL" as MovementPattern },
  { value: "INTERMODAL", label: "Intermodal (through-transport)", movementPattern: "INTERMODAL" as MovementPattern },
];

export function isPhysicalMode(v?: string | null): boolean {
  return !!v && (PHYSICAL_MODES as readonly string[]).includes(String(v).toUpperCase().trim());
}
export function isServiceType(v?: string | null): boolean {
  return !!v && (SERVICE_TYPES as readonly string[]).includes(String(v).toUpperCase().trim());
}
export function isMovementPattern(v?: string | null): boolean {
  return !!v && (MOVEMENT_PATTERNS as readonly string[]).includes(String(v).toUpperCase().trim());
}
export function isProviderCapability(v?: string | null): boolean {
  return !!v && (PROVIDER_CAPABILITIES as readonly string[]).includes(String(v).toUpperCase().trim());
}
