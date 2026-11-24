/**
 * SGTX — §9 MODE_FEASIBILITY_ENGINE
 * ===========================================================================
 * Master Logistics Architecture Corrective Baseline §9 (P0):
 *
 *   "No code evaluates geography/corridors/border availability/cargo/weight/
 *    DG/temperature/time/capability/cost/customs/permits/Incoterm to produce
 *    per-mode feasibility. There is no explicit NO_FEASIBLE_MODE verdict."
 *
 * This module is the deterministic per-mode feasibility engine. It evaluates
 * nine always-assessed transport options (ROAD, OCEAN FCL, OCEAN LCL, AIR,
 * RAIL, RORO, FERRY, BARGE, MULTIMODAL_COMBINATION) plus an additive
 * PARCEL/COURIER service option for light high-value consignments (§9 rule 6)
 * against the nine baseline rule families:
 *
 *   §9 R1 GEOGRAPHY      landlocked origin/destination blocks ocean-only
 *                        routes; islands without bridge/ferry link block ROAD.
 *   §9 R2 WEIGHT/DENSITY single road trailer: piece > 26,000 kg or
 *                        consignment > 45,000 kg → WEIGHT_LIMIT; heaviest
 *                        piece > 26,000 kg for AIR → WEIGHT_AIR_LIMIT;
 *                        rail/road within legal payload are feasible
 *                        (heavy-haul permits degrade to conditions).
 *   §9 R3 DG             Class 1 explosives / Class 7 radioactive forbid AIR;
 *                        other DG = declaration conditions; DG never blocks
 *                        road/ocean/rail.
 *   §9 R4 TEMPERATURE    reefer equipment conditions on every mode; active
 *                        cool box/ULD required additionally for AIR.
 *   §9 R5 TIME           deterministic transit estimate vs
 *                        (latestDeliveryDate − readyDate); > deadline →
 *                        TIME_BUDGET_EXCEEDED; ≥90% of the window consumed →
 *                        TIME_TIGHT.
 *   §9 R6 CAPABILITY     required capabilities not native to a mode produce
 *                        SERVICE_ALTERNATIVE / CAPABILITY_VIA_PARTNER
 *                        conditions; LCL vs FCL and PARCEL/COURIER selection.
 *   §9 R7 COST           advisory only — distance × deterministic tariff;
 *                        COST_OVER_BUDGET is a condition, NEVER a blocker.
 *   §9 R8 CUSTOMS/PERMITS permit mentioning a mode → PERMIT_PENDING; permit
 *                        forbidding a mode → PERMIT_FORBIDS_MODE.
 *   §9 R9 INCOTERM       EXW/FOB/CFR/CIF etc. never change physical
 *                        feasibility but attach conditions documenting which
 *                        party owes which leg (light table — see
 *                        incoterm-engine for the full responsibility matrix;
 *                        not imported here to keep this module
 *                        dependency-light and cycle-free).
 *
 * Modes and their decomposition reuse the §8 canonical taxonomy
 * (`@/lib/sgtx/taxonomy`) — no forked spellings: physical mode, service type
 * and movement pattern are kept as the separate concepts the baseline
 * mandates.
 *
 * The evaluation core (assessModeFeasibility) is PURE and deterministic —
 * no clock, no randomness, no I/O; runModeFeasibility is the assess+persist
 * entry point (assess → ModeFeasibilityAssessment row), and
 * persistModeFeasibility / getLatestAssessment are the thin async wrappers
 * over the Prisma ModeFeasibilityAssessment model.
 * ===========================================================================
 */

import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";
import { createClient as createLibsqlClient, type Client as LibsqlClient } from "@libsql/client";
import {
  PHYSICAL_MODES,
  MOVEMENT_PATTERNS,
  normalizeCapability,
  type PhysicalMode,
  type ServiceType,
  type MovementPattern,
} from "@/lib/sgtx/taxonomy";

export const MODE_FEASIBILITY_ENGINE_VERSION = "1.0.0";

// ═══════════════════════════════════════════════════════════════════════════
// §9 Mode catalogue — the evaluated options and their taxonomy decomposition
// ═══════════════════════════════════════════════════════════════════════════

/** Mode option codes this engine assesses (§9). PARCEL_COURIER is additive. */
export type FeasibilityModeCode =
  | "ROAD"
  | "OCEAN_FCL"
  | "OCEAN_LCL"
  | "AIR"
  | "RAIL"
  | "RORO"
  | "FERRY"
  | "BARGE"
  | "MULTIMODAL_COMBINATION"
  | "PARCEL_COURIER";

export type ModeVerdict = "FEASIBLE" | "CONDITIONAL" | "NOT_FEASIBLE";
export type OverallVerdict = "FEASIBLE" | "CONDITIONAL" | "NO_FEASIBLE_MODE";

export interface ModeCatalogueEntry {
  code: FeasibilityModeCode;
  label: string;
  /** Canonical physical mode from §8 PHYSICAL_MODES (null for the pure movement-pattern option). */
  physicalMode: PhysicalMode | null;
  /** Canonical service type from §8 SERVICE_TYPES (null when not a service-type distinction). */
  serviceType: ServiceType | null;
  /** Canonical movement pattern from §8 MOVEMENT_PATTERNS. */
  movementPattern: MovementPattern;
  /** One of the nine §9 base options (PARCEL_COURIER is an additive service option). */
  isBaseOption: boolean;
}

/** The nine always-evaluated §9 options plus the additive parcel option. */
export const FEASIBILITY_MODE_CATALOGUE: ModeCatalogueEntry[] = [
  { code: "ROAD", label: "Road (truck, door-to-door)", physicalMode: PHYSICAL_MODES[0], serviceType: null, movementPattern: MOVEMENT_PATTERNS[0], isBaseOption: true },
  { code: "OCEAN_FCL", label: "Ocean FCL (full container load)", physicalMode: "SEA", serviceType: "FCL", movementPattern: "SINGLE_MODE", isBaseOption: true },
  { code: "OCEAN_LCL", label: "Ocean LCL (consolidated)", physicalMode: "SEA", serviceType: "LCL", movementPattern: "SINGLE_MODE", isBaseOption: true },
  { code: "AIR", label: "Air freight", physicalMode: PHYSICAL_MODES[2], serviceType: null, movementPattern: "SINGLE_MODE", isBaseOption: true },
  { code: "RAIL", label: "Rail freight", physicalMode: PHYSICAL_MODES[3], serviceType: null, movementPattern: "SINGLE_MODE", isBaseOption: true },
  { code: "RORO", label: "RoRo (roll-on/roll-off sea)", physicalMode: "SEA", serviceType: "RORO", movementPattern: "SINGLE_MODE", isBaseOption: true },
  { code: "FERRY", label: "Ferry (fixed short-sea leg)", physicalMode: "SEA", serviceType: "FERRY", movementPattern: "SINGLE_MODE", isBaseOption: true },
  { code: "BARGE", label: "Barge (inland waterway)", physicalMode: "INLAND_WATERWAY", serviceType: "BARGE", movementPattern: "SINGLE_MODE", isBaseOption: true },
  { code: "MULTIMODAL_COMBINATION", label: "Multimodal combination (road + rail/ocean + road)", physicalMode: null, serviceType: null, movementPattern: "MULTIMODAL", isBaseOption: true },
  { code: "PARCEL_COURIER", label: "Parcel / courier network (service class)", physicalMode: "ROAD", serviceType: "PARCEL", movementPattern: "SINGLE_MODE", isBaseOption: false },
];

// ═══════════════════════════════════════════════════════════════════════════
// §9 Input / result types
// ═══════════════════════════════════════════════════════════════════════════

export interface ModeFeasibilityInput {
  /** Origin as UN/LOCODE (e.g. EGALY) or ISO-2 country (e.g. CH) or country name. */
  origin: string;
  destination: string;
  cargoDescription?: string;
  hsCode?: string;
  weightKg: number;
  volumeM3?: number;
  /** Heaviest indivisible piece (kg) — §9 R2 piece-limit band. Defaults to weightKg (single-piece assumption) when omitted. */
  pieceMaxKg?: number;
  /** Free-form piece/dimension notes, e.g. "2 crates 120x100x150 cm each". */
  dimensions?: string;
  isDangerousGoods?: boolean;
  /** DG UN number (e.g. "UN0006"); legacy alias of dgUnNumber — either is accepted. */
  unNumber?: string;
  /** DG UN number, canonical §9 field name (dgUnNumber ?? unNumber is used). */
  dgUnNumber?: string;
  /** Explicit hazard class override ("1"…"9", "2.3"…) — beats UN-table resolution when supplied. */
  dgClass?: string;
  temperatureControlled?: boolean;
  /** Reefer set point (°C) when temperatureControlled. */
  setPointC?: number;
  readyDate: string | Date;
  latestDeliveryDate?: string | Date;
  declaredValueUsd?: number;
  /** Incoterm 2020 (EXW/FCA/FAS/FOB/CFR/CIF/CPT/CIP/DAP/DPU/DDP). */
  incoterm?: string;
  /** Required provider capability codes (§8 PROVIDER_CAPABILITIES). */
  requiredCapabilities?: string[];
  /** Permit / approval descriptors, e.g. "RAIL transit security". */
  permits?: string[];
  budgetUsd?: number;
}

export interface ModeVerdictEntry {
  mode: FeasibilityModeCode;
  label: string;
  physicalMode: PhysicalMode | null;
  serviceType: ServiceType | null;
  movementPattern: MovementPattern;
  verdict: ModeVerdict;
  /** Blocker codes — presence of any ⇒ NOT_FEASIBLE. */
  blockers: string[];
  /** Condition codes — presence ⇒ CONDITIONAL (once blockers are clear). */
  conditions: string[];
  rationale: string;
  estimatedTransitDays: number | null;
  estimatedCostUsd: number | null;
}

export interface RecommendedModeEntry {
  mode: FeasibilityModeCode;
  label: string;
  verdict: ModeVerdict;
  estimatedTransitDays: number | null;
  estimatedCostUsd: number | null;
}

export interface ModeFeasibilityResult {
  engineVersion: string;
  origin: string;
  destination: string;
  /** Geography resolution snapshot used by the deterministic rules. */
  geo: {
    originCountry: string | null;
    destinationCountry: string | null;
    originLandlocked: boolean;
    destinationLandlocked: boolean;
    distanceKm: number | null;
    resolution: "BOTH_RESOLVED" | "ORIGIN_UNRESOLVED" | "DESTINATION_UNRESOLVED" | "BOTH_UNRESOLVED";
  };
  modeVerdicts: ModeVerdictEntry[];
  overallVerdict: OverallVerdict;
  recommendedModes: RecommendedModeEntry[];
  rationale: string;
}

// ═══════════════════════════════════════════════════════════════════════════
// §9 R5/R7 deterministic transit + cost constants
// ═══════════════════════════════════════════════════════════════════════════

/** Deterministic daily progress and fixed dwell per mode (§9 R5). */
export const TRANSIT_MODEL = {
  ROAD_KM_PER_DAY: 650,
  RAIL_KM_PER_DAY: 500,
  OCEAN_KM_PER_DAY: 700,
  RORO_KM_PER_DAY: 550,
  BARGE_KM_PER_DAY: 150,
  AIR_KM_PER_HOUR: 750,
  ROAD_FIXED_DAYS: 0.5, // pickup / handling
  RAIL_FIXED_DAYS: 2, // terminal dwell
  RAIL_BORDER_DAYS: 1, // border crossing dwell per international border
  OCEAN_FCL_FIXED_DAYS: 4, // 2d origin port + 2d destination port incl. basic customs
  OCEAN_LCL_EXTRA_DAYS: 2, // CFS consolidation at origin + deconsolidation at destination
  RORO_FIXED_DAYS: 2,
  BARGE_FIXED_DAYS: 2,
  AIR_FIXED_DAYS: 2, // 1d origin handling + 1d destination handling (door-to-door 1-3 days)
  FERRY_FIXED_DAYS: 1,
  MULTIMODAL_TRANSSHIP_DAYS: 1,
  MULTIMODAL_DRAYAGE_DAYS: 0.5, // ~100 km road drayage each side
  PARCEL_DOMESTIC_DAYS: 3,
  PARCEL_INTERNATIONAL_DAYS: 5,
} as const;

/** Deterministic mode tariffs (§9 R7 — advisory cost model, USD per route-km). */
export const MODE_TARIFF_USD_PER_KM = {
  ROAD: 1.8,
  RAIL: 0.8,
  OCEAN: 0.15,
  AIR: 8.0,
  RORO: 1.0,
  FERRY: 0.6,
  BARGE: 0.1,
  PARCEL: 0.12, // extension: parcel networks are near-flat; per-km share is nominal
} as const;

/** Fixed setup/terminal cost per mode (USD) added to distance × tariff. */
export const MODE_FIXED_COST_USD: Record<FeasibilityModeCode, number> = {
  ROAD: 150,
  OCEAN_FCL: 450,
  OCEAN_LCL: 120,
  AIR: 180,
  RAIL: 260,
  RORO: 300,
  FERRY: 90,
  BARGE: 200,
  MULTIMODAL_COMBINATION: 400,
  PARCEL_COURIER: 35,
};

/** Route circuity factor applied to great-circle distance per mode family. FERRY rides on road legs (see §9 R5). */
export const ROUTE_CIRCUITY = {
  ROAD: 1.25,
  RAIL: 1.3,
  OCEAN: 1.4,
  RORO: 1.4,
  FERRY: 1.2,
  AIR: 1.15,
  BARGE: 1.35,
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// §9 R1 Geography — deterministic static tables
// ═══════════════════════════════════════════════════════════════════════════

interface GeoPoint {
  lat: number;
  lng: number;
  country: string; // ISO-2
}

/** Common UN/LOCODEs with coordinates (deterministic snapshot). */
const UN_LOCODES: Record<string, GeoPoint> = {
  EGALY: { lat: 31.2, lng: 29.92, country: "EG" }, EGPSD: { lat: 31.25, lng: 32.31, country: "EG" }, EGCAI: { lat: 30.05, lng: 31.25, country: "EG" },
  DEHAM: { lat: 53.54, lng: 9.98, country: "DE" }, DEBRV: { lat: 53.53, lng: 8.57, country: "DE" },
  NLRTM: { lat: 51.95, lng: 4.14, country: "NL" }, BEANR: { lat: 51.26, lng: 4.4, country: "BE" },
  FRMRS: { lat: 43.3, lng: 5.37, country: "FR" }, FRPAR: { lat: 48.86, lng: 2.35, country: "FR" },
  GBFXT: { lat: 51.96, lng: 1.31, country: "GB" }, GBLON: { lat: 51.5, lng: -0.12, country: "GB" },
  ESBCN: { lat: 41.35, lng: 2.16, country: "ES" }, ESALG: { lat: 36.83, lng: -2.46, country: "ES" },
  ITGOA: { lat: 44.41, lng: 8.93, country: "IT" }, GRPIR: { lat: 37.94, lng: 23.63, country: "GR" },
  TRMER: { lat: 36.8, lng: 34.63, country: "TR" }, SAJED: { lat: 21.5, lng: 39.17, country: "SA" },
  // Egypt corridor counterpart ports (exact port-level coordinates — avoids
  // country-centroid fallback for PL/FR/ES/IT port queries)
  PLGDY: { lat: 54.4, lng: 18.66, country: "PL" },
  FRLEH: { lat: 49.49, lng: 0.11, country: "FR" },
  ESVLC: { lat: 39.46, lng: -0.33, country: "ES" },
  ITLIV: { lat: 43.55, lng: 10.31, country: "IT" },
  ITTRS: { lat: 45.65, lng: 13.76, country: "IT" },
  ITNAP: { lat: 40.85, lng: 14.28, country: "IT" },
  AEDXB: { lat: 25.27, lng: 55.3, country: "AE" }, OMSOH: { lat: 24.37, lng: 56.7, country: "OM" },
  INNSA: { lat: 18.95, lng: 72.95, country: "IN" }, INDEL: { lat: 28.6, lng: 77.2, country: "IN" },
  CNSHA: { lat: 31.22, lng: 121.48, country: "CN" }, CNNGB: { lat: 29.87, lng: 121.55, country: "CN" }, CNSZX: { lat: 22.55, lng: 114.06, country: "CN" },
  HKHKG: { lat: 22.3, lng: 114.17, country: "HK" }, TWKHH: { lat: 22.6, lng: 120.3, country: "TW" },
  JPTYO: { lat: 35.68, lng: 139.76, country: "JP" }, KRPUS: { lat: 35.1, lng: 129.04, country: "KR" },
  MYPKG: { lat: 3.0, lng: 101.4, country: "MY" }, SGSIN: { lat: 1.29, lng: 103.85, country: "SG" },
  THLCH: { lat: 13.07, lng: 100.88, country: "TH" }, VNSGN: { lat: 10.78, lng: 106.7, country: "VN" },
  IDJKT: { lat: -6.1, lng: 106.83, country: "ID" }, AUSYD: { lat: -33.86, lng: 151.2, country: "AU" },
  USNYC: { lat: 40.68, lng: -74.02, country: "US" }, USLAX: { lat: 33.74, lng: -118.26, country: "US" }, USHOU: { lat: 29.73, lng: -95.3, country: "US" },
  CAVAN: { lat: 49.29, lng: -123.1, country: "CA" }, MXZLO: { lat: 19.05, lng: -104.31, country: "MX" },
  BRSSZ: { lat: -23.96, lng: -46.33, country: "BR" }, ARBUE: { lat: -34.6, lng: -58.37, country: "AR" },
  CLSAI: { lat: -33.6, lng: -71.63, country: "CL" }, ZADUR: { lat: -29.87, lng: 31.02, country: "ZA" },
  KEMBA: { lat: -4.04, lng: 39.67, country: "KE" }, NGLOS: { lat: 6.42, lng: 3.4, country: "NG" },
  MACAS: { lat: 33.6, lng: -7.62, country: "MA" }, UAODS: { lat: 46.48, lng: 30.73, country: "UA" },
  CHBSL: { lat: 47.56, lng: 7.59, country: "CH" }, ATVIE: { lat: 48.22, lng: 16.37, country: "AT" },
  CZPRG: { lat: 50.08, lng: 14.44, country: "CZ" }, HUBUD: { lat: 47.5, lng: 19.04, country: "HU" },
  MTVLA: { lat: 35.89, lng: 14.5, country: "MT" },
};

/** Country centroids — fallback for country codes and unknown locodes. */
const COUNTRY_CENTROIDS: Record<string, GeoPoint> = {
  EG: { lat: 30.05, lng: 31.25, country: "EG" }, MA: { lat: 31.85, lng: -7.0, country: "MA" }, DZ: { lat: 28.0, lng: 1.65, country: "DZ" }, TN: { lat: 34.0, lng: 9.0, country: "TN" },
  LY: { lat: 27.0, lng: 17.0, country: "LY" }, SD: { lat: 15.5, lng: 30.0, country: "SD" }, SA: { lat: 24.0, lng: 45.0, country: "SA" }, AE: { lat: 24.0, lng: 54.0, country: "AE" },
  QA: { lat: 25.35, lng: 51.2, country: "QA" }, KW: { lat: 29.3, lng: 47.6, country: "KW" }, BH: { lat: 26.02, lng: 50.55, country: "BH" }, OM: { lat: 21.0, lng: 57.0, country: "OM" },
  JO: { lat: 31.9, lng: 36.0, country: "JO" }, IL: { lat: 31.4, lng: 34.9, country: "IL" }, LB: { lat: 33.9, lng: 35.5, country: "LB" }, SY: { lat: 35.0, lng: 38.5, country: "SY" },
  IQ: { lat: 33.2, lng: 43.7, country: "IQ" }, IR: { lat: 32.4, lng: 53.7, country: "IR" }, TR: { lat: 39.0, lng: 35.0, country: "TR" }, YE: { lat: 15.5, lng: 48.2, country: "YE" },
  DE: { lat: 51.2, lng: 10.4, country: "DE" }, NL: { lat: 52.2, lng: 5.5, country: "NL" }, BE: { lat: 50.6, lng: 4.6, country: "BE" }, FR: { lat: 46.6, lng: 2.4, country: "FR" },
  GB: { lat: 54.0, lng: -2.5, country: "GB" }, IE: { lat: 53.4, lng: -8.0, country: "IE" }, ES: { lat: 40.2, lng: -3.7, country: "ES" }, PT: { lat: 39.6, lng: -8.0, country: "PT" },
  IT: { lat: 42.8, lng: 12.5, country: "IT" }, GR: { lat: 39.0, lng: 22.0, country: "GR" }, MT: { lat: 35.9, lng: 14.5, country: "MT" }, CY: { lat: 35.0, lng: 33.0, country: "CY" },
  CH: { lat: 46.8, lng: 8.2, country: "CH" }, AT: { lat: 47.6, lng: 14.1, country: "AT" }, HU: { lat: 47.2, lng: 19.4, country: "HU" }, SK: { lat: 48.7, lng: 19.7, country: "SK" },
  CZ: { lat: 49.8, lng: 15.5, country: "CZ" }, PL: { lat: 52.2, lng: 19.1, country: "PL" }, UA: { lat: 49.0, lng: 32.0, country: "UA" }, BY: { lat: 53.7, lng: 27.95, country: "BY" },
  RO: { lat: 45.9, lng: 25.0, country: "RO" }, BG: { lat: 42.7, lng: 25.2, country: "BG" }, RS: { lat: 44.0, lng: 21.0, country: "RS" }, HR: { lat: 45.5, lng: 15.5, country: "HR" },
  SI: { lat: 46.15, lng: 14.99, country: "SI" }, BA: { lat: 43.9, lng: 17.7, country: "BA" }, MD: { lat: 47.2, lng: 28.5, country: "MD" }, LT: { lat: 55.3, lng: 23.9, country: "LT" },
  LV: { lat: 56.9, lng: 24.6, country: "LV" }, EE: { lat: 58.7, lng: 25.5, country: "EE" }, FI: { lat: 64.0, lng: 26.0, country: "FI" }, SE: { lat: 62.0, lng: 15.0, country: "SE" },
  NO: { lat: 61.0, lng: 9.0, country: "NO" }, DK: { lat: 56.0, lng: 10.0, country: "DK" }, LU: { lat: 49.8, lng: 6.1, country: "LU" }, IS: { lat: 65.0, lng: -18.6, country: "IS" },
  RU: { lat: 55.75, lng: 37.6, country: "RU" }, KZ: { lat: 48.0, lng: 68.0, country: "KZ" }, UZ: { lat: 41.3, lng: 64.6, country: "UZ" }, TM: { lat: 38.9, lng: 59.6, country: "TM" },
  KG: { lat: 41.2, lng: 74.6, country: "KG" }, TJ: { lat: 38.9, lng: 71.3, country: "TJ" }, AM: { lat: 40.3, lng: 45.0, country: "AM" }, AZ: { lat: 40.4, lng: 47.8, country: "AZ" },
  GE: { lat: 42.0, lng: 43.9, country: "GE" }, CN: { lat: 35.9, lng: 104.2, country: "CN" }, HK: { lat: 22.3, lng: 114.17, country: "HK" }, TW: { lat: 23.7, lng: 121.0, country: "TW" },
  JP: { lat: 36.5, lng: 138.5, country: "JP" }, KR: { lat: 36.4, lng: 127.9, country: "KR" }, MN: { lat: 46.9, lng: 103.8, country: "MN" }, IN: { lat: 22.9, lng: 79.6, country: "IN" },
  PK: { lat: 30.4, lng: 69.3, country: "PK" }, BD: { lat: 23.9, lng: 90.2, country: "BD" }, LK: { lat: 7.6, lng: 80.7, country: "LK" }, NP: { lat: 28.4, lng: 84.1, country: "NP" },
  BT: { lat: 27.5, lng: 90.4, country: "BT" }, MM: { lat: 21.0, lng: 96.5, country: "MM" }, TH: { lat: 15.0, lng: 101.0, country: "TH" }, VN: { lat: 14.1, lng: 108.3, country: "VN" },
  KH: { lat: 12.6, lng: 104.9, country: "KH" }, LA: { lat: 18.5, lng: 103.9, country: "LA" }, MY: { lat: 4.2, lng: 102.0, country: "MY" }, SG: { lat: 1.35, lng: 103.82, country: "SG" },
  ID: { lat: -2.5, lng: 118.0, country: "ID" }, PH: { lat: 12.9, lng: 121.8, country: "PH" }, AU: { lat: -25.3, lng: 133.8, country: "AU" }, NZ: { lat: -41.0, lng: 174.0, country: "NZ" },
  US: { lat: 39.8, lng: -98.6, country: "US" }, CA: { lat: 56.1, lng: -106.3, country: "CA" }, MX: { lat: 23.6, lng: -102.5, country: "MX" }, BR: { lat: -14.2, lng: -51.9, country: "BR" },
  AR: { lat: -38.4, lng: -63.6, country: "AR" }, CL: { lat: -35.7, lng: -71.5, country: "CL" }, CO: { lat: 4.6, lng: -74.3, country: "CO" }, PE: { lat: -9.2, lng: -75.0, country: "PE" },
  ZA: { lat: -30.6, lng: 22.9, country: "ZA" }, NG: { lat: 9.1, lng: 8.7, country: "NG" }, GH: { lat: 7.9, lng: -1.0, country: "GH" }, KE: { lat: 0.2, lng: 37.9, country: "KE" },
  TZ: { lat: -6.4, lng: 34.9, country: "TZ" }, UG: { lat: 1.4, lng: 32.3, country: "UG" }, ET: { lat: 9.1, lng: 40.5, country: "ET" }, MU: { lat: -20.3, lng: 57.6, country: "MU" },
  MV: { lat: 3.2, lng: 73.2, country: "MV" }, SC: { lat: -4.7, lng: 55.5, country: "SC" }, FJ: { lat: -17.8, lng: 178.0, country: "FJ" },
};

/** Country names → ISO-2 (accepts "Egypt", "Germany", ...). */
const COUNTRY_NAMES: Record<string, string> = {
  EGYPT: "EG", GERMANY: "DE", NETHERLANDS: "NL", BELGIUM: "BE", FRANCE: "FR", "UNITED KINGDOM": "GB", UK: "GB", IRELAND: "IE", SPAIN: "ES", PORTUGAL: "PT",
  ITALY: "IT", GREECE: "GR", MALTA: "MT", CYPRUS: "CY", SWITZERLAND: "CH", AUSTRIA: "AT", HUNGARY: "HU", SLOVAKIA: "SK", "CZECHIA": "CZ", "CZECH REPUBLIC": "CZ", POLAND: "PL",
  UKRAINE: "UA", BELARUS: "BY", ROMANIA: "RO", BULGARIA: "BG", SERBIA: "RS", CROATIA: "HR", SLOVENIA: "SI", MOLDOVA: "MD", LITHUANIA: "LT", LATVIA: "LV", ESTONIA: "EE", FINLAND: "FI",
  SWEDEN: "SE", NORWAY: "NO", DENMARK: "DK", LUXEMBOURG: "LU", ICELAND: "IS", TURKEY: "TR", "SAUDI ARABIA": "SA", UAE: "AE", "UNITED ARAB EMIRATES": "AE", QATAR: "QA",
  KUWAIT: "KW", BAHRAIN: "BH", OMAN: "OM", JORDAN: "JO", ISRAEL: "IL", LEBANON: "LB", SYRIA: "SY", IRAQ: "IQ", IRAN: "IR", YEMEN: "YE", MOROCCO: "MA", ALGERIA: "DZ", TUNISIA: "TN",
  LIBYA: "LY", SUDAN: "SD", CHINA: "CN", "HONG KONG": "HK", TAIWAN: "TW", JAPAN: "JP", "SOUTH KOREA": "KR", KOREA: "KR", MONGOLIA: "MN", INDIA: "IN", PAKISTAN: "PK", BANGLADESH: "BD",
  "SRI LANKA": "LK", NEPAL: "NP", BHUTAN: "BT", MYANMAR: "MM", THAILAND: "TH", VIETNAM: "VN", CAMBODIA: "KH", LAOS: "LA", MALAYSIA: "MY", SINGAPORE: "SG", INDONESIA: "ID",
  PHILIPPINES: "PH", AUSTRALIA: "AU", "NEW ZEALAND": "NZ", "UNITED STATES": "US", USA: "US", CANADA: "CA", MEXICO: "MX", BRAZIL: "BR", ARGENTINA: "AR", CHILE: "CL", COLOMBIA: "CO", PERU: "PE",
  "SOUTH AFRICA": "ZA", NIGERIA: "NG", GHANA: "GH", KENYA: "KE", TANZANIA: "TZ", UGANDA: "UG", ETHIOPIA: "ET", MAURITIUS: "MU", MALDIVES: "MV", SEYCHELLES: "SC", FIJI: "FJ",
  KAZAKHSTAN: "KZ", UZBEKISTAN: "UZ", TURKMENISTAN: "TM", KYRGYZSTAN: "KG", TAJIKISTAN: "TJ", ARMENIA: "AM", AZERBAIJAN: "AZ", GEORGIA: "GE", RUSSIA: "RU",
};

/** §9 R1 — the 44 landlocked countries (no coastline). */
const LANDLOCKED_COUNTRIES = new Set([
  "AF", "AD", "AM", "AT", "AZ", "BY", "BT", "BO", "BW", "BF", "BI", "CF", "TD", "CZ", "SZ", "ET",
  "HU", "KZ", "KG", "LA", "LS", "LT", "LI", "LU", "ML", "MD", "MN", "NP", "MK", "PY", "RW", "SM",
  "RS", "SK", "SS", "CH", "TJ", "TM", "UG", "UZ", "VA", "ZM", "ZW",
]);

/** Landlocked countries WITH a seaport river connection (Rhine/Danube/Elbe/Moselle). */
const RIVERINE_LANDLOCKED = new Set(["CH", "AT", "HU", "SK", "CZ", "MD", "RS", "LU"]);

/** Landlocked countries with NO operating railway — rail leg impossible. */
const LANDLOCKED_NO_RAIL = new Set(["CF", "SS", "RW"]);

/** §9 R1 — islands with no road bridge/tunnel AND no scheduled vehicle ferry: pure ROAD impossible. */
const ISLAND_NO_ROAD = new Set([
  "CY", "MV", "CV", "SC", "LK", "JM", "TT", "BS", "FJ", "VU", "WS", "SB", "TO", "AG", "DM", "KN", "VC", "BB", "GD", "MH", "PW", "NR", "FM", "KM", "MU",
]);

/** Islands without a fixed road link but WITH scheduled vehicle ferry: ROAD survives via ferry crossing (conditional). */
const ISLAND_FERRY_LINKED = new Set(["MT", "IS", "IE", "JP", "PH", "ID"]);

/** Islands reachable by fixed rail link (Channel Tunnel) — rail leg survives. */
const FIXED_RAIL_LINK_ISLANDS = new Set(["GB"]);

// ═══════════════════════════════════════════════════════════════════════════
// §9 R3 Dangerous goods — deterministic class resolution
// ═══════════════════════════════════════════════════════════════════════════

/** Common UN numbers → hazard class (deterministic snapshot). */
const DG_CLASS_BY_UN: Record<string, string> = {
  "1203": "3", "1202": "3", "1223": "3", "1170": "3", "1090": "3", "1263": "3", "1219": "3", "1866": "3", "1300": "3", "1268": "3",
  "1950": "2", "1057": "2", "1066": "2", "1072": "2", "1017": "2.3", "1005": "2.3", "1978": "2.3",
  "1942": "5.1", "1479": "5.1", "1402": "4.3", "1414": "4.3",
  "1680": "6.1", "1687": "6.1", "2078": "6.1", "2811": "6.1",
  "1830": "8", "1789": "8", "1791": "8", "2796": "8", "2214": "8", "1760": "8", "3264": "8",
  "0006": "1", "0009": "1", "0072": "1", "0181": "1", "0186": "1", "0241": "1", "0271": "1", "0288": "1", "0337": "1", "0388": "1",
  "2908": "7", "2910": "7", "2912": "7", "2915": "7", "2917": "7", "2919": "7", "2977": "7", "2978": "7", "2982": "7",
};

/**
 * Resolve the hazard class for a UN number. Deterministic precedence:
 * explicit table → Class 1 range (UN 0001–0388 explosives) → Class 7 range
 * (UN 2908–2930 radioactive) → UNKNOWN (drives DG_CLASSIFICATION_REQUIRED).
 */
export function resolveDgClass(unNumber?: string | null): string | null {
  if (!unNumber) return null;
  const t = String(unNumber).trim().toUpperCase().replace(/^UN[- ]?/, "");
  if (DG_CLASS_BY_UN[t]) return DG_CLASS_BY_UN[t];
  const n = Number(t);
  if (Number.isFinite(n) && /^\d{1,4}$/.test(t)) {
    if (n >= 1 && n <= 388) return "1"; // explosives range
    if (n >= 2908 && n <= 2930) return "7"; // radioactive range
  }
  return "UNKNOWN";
}

// ═══════════════════════════════════════════════════════════════════════════
// §9 R9 Incoterm light table (leg ownership — advisory conditions only)
// ═══════════════════════════════════════════════════════════════════════════
// NOTE: deliberately NOT importing the full incoterm-engine responsibility
// matrix (src/lib/sgtx/incoterm-engine) — §9 only asks this engine to
// DOCUMENT which party owes which leg as conditions. The light table below
// mirrors the same 11 Incoterms 2020 the engine covers; the heavy engine
// stays un-imported to keep this module dependency-light and cycle-free.

export interface IncotermLegTable {
  incoterm: string;
  seaOrInlandWaterwayOnly: boolean;
  originLegBy: "BUYER" | "SELLER";
  mainCarriageBy: "BUYER" | "SELLER";
  destinationLegBy: "BUYER" | "SELLER";
  insuranceRequired: boolean;
}

export const INCOTERM_LEG_TABLE: Record<string, IncotermLegTable> = {
  EXW: { incoterm: "EXW", seaOrInlandWaterwayOnly: false, originLegBy: "BUYER", mainCarriageBy: "BUYER", destinationLegBy: "BUYER", insuranceRequired: false },
  FCA: { incoterm: "FCA", seaOrInlandWaterwayOnly: false, originLegBy: "SELLER", mainCarriageBy: "BUYER", destinationLegBy: "BUYER", insuranceRequired: false },
  FAS: { incoterm: "FAS", seaOrInlandWaterwayOnly: true, originLegBy: "SELLER", mainCarriageBy: "BUYER", destinationLegBy: "BUYER", insuranceRequired: false },
  FOB: { incoterm: "FOB", seaOrInlandWaterwayOnly: true, originLegBy: "SELLER", mainCarriageBy: "BUYER", destinationLegBy: "BUYER", insuranceRequired: false },
  CFR: { incoterm: "CFR", seaOrInlandWaterwayOnly: true, originLegBy: "SELLER", mainCarriageBy: "SELLER", destinationLegBy: "BUYER", insuranceRequired: false },
  CIF: { incoterm: "CIF", seaOrInlandWaterwayOnly: true, originLegBy: "SELLER", mainCarriageBy: "SELLER", destinationLegBy: "BUYER", insuranceRequired: true },
  CPT: { incoterm: "CPT", seaOrInlandWaterwayOnly: false, originLegBy: "SELLER", mainCarriageBy: "SELLER", destinationLegBy: "BUYER", insuranceRequired: false },
  CIP: { incoterm: "CIP", seaOrInlandWaterwayOnly: false, originLegBy: "SELLER", mainCarriageBy: "SELLER", destinationLegBy: "BUYER", insuranceRequired: true },
  DAP: { incoterm: "DAP", seaOrInlandWaterwayOnly: false, originLegBy: "SELLER", mainCarriageBy: "SELLER", destinationLegBy: "SELLER", insuranceRequired: false },
  DPU: { incoterm: "DPU", seaOrInlandWaterwayOnly: false, originLegBy: "SELLER", mainCarriageBy: "SELLER", destinationLegBy: "SELLER", insuranceRequired: false },
  DDP: { incoterm: "DDP", seaOrInlandWaterwayOnly: false, originLegBy: "SELLER", mainCarriageBy: "SELLER", destinationLegBy: "SELLER", insuranceRequired: false },
};

// ═══════════════════════════════════════════════════════════════════════════
// §9 R6 Native capability matrix (§8 PROVIDER_CAPABILITIES spellings)
// ═══════════════════════════════════════════════════════════════════════════

const NATIVE_CAPABILITIES: Record<FeasibilityModeCode, string[]> = {
  ROAD: ["TRUCKING", "LAST_MILE"],
  OCEAN_FCL: ["OCEAN_FREIGHT", "TERMINAL"],
  OCEAN_LCL: ["OCEAN_FREIGHT", "CFS", "TERMINAL"],
  AIR: ["AIR_FREIGHT"],
  RAIL: ["RAIL_FREIGHT", "TERMINAL"],
  RORO: ["OCEAN_FREIGHT", "RORO_HANDLING", "TERMINAL"],
  FERRY: ["FERRY_OPERATIONS", "RORO_HANDLING"],
  BARGE: ["BARGE_OPERATIONS", "TERMINAL"],
  MULTIMODAL_COMBINATION: ["TRUCKING", "RAIL_FREIGHT", "OCEAN_FREIGHT", "TERMINAL", "LAST_MILE"],
  PARCEL_COURIER: ["LAST_MILE", "WAREHOUSE"],
};

// ═══════════════════════════════════════════════════════════════════════════
// Helpers — geo resolution, distance, dates
// ═══════════════════════════════════════════════════════════════════════════

interface GeoResolution {
  normalized: string;
  kind: "LOCODE" | "COUNTRY" | "UNRESOLVED";
  resolvedVia: "LOCODE_TABLE" | "LOCODE_COUNTRY_FALLBACK" | "COUNTRY_CODE" | "COUNTRY_NAME" | "UNRESOLVED";
  countryIso2: string | null;
  lat: number | null;
  lng: number | null;
}

function resolveGeo(raw: string | undefined | null): GeoResolution {
  const normalized = String(raw ?? "").toUpperCase().trim();
  const unresolved: GeoResolution = { normalized, kind: "UNRESOLVED", resolvedVia: "UNRESOLVED", countryIso2: null, lat: null, lng: null };
  if (!normalized) return unresolved;

  // UN/LOCODE form: 2-letter country + 3 alphanumeric (e.g. EGALY, DEHAM).
  if (/^[A-Z]{2}[A-Z0-9]{3}$/.test(normalized)) {
    const loc = UN_LOCODES[normalized];
    if (loc) {
      return { normalized, kind: "LOCODE", resolvedVia: "LOCODE_TABLE", countryIso2: loc.country, lat: loc.lat, lng: loc.lng };
    }
    const fallback = COUNTRY_CENTROIDS[normalized.slice(0, 2)];
    if (fallback) {
      return { normalized, kind: "LOCODE", resolvedVia: "LOCODE_COUNTRY_FALLBACK", countryIso2: fallback.country, lat: fallback.lat, lng: fallback.lng };
    }
    return unresolved;
  }

  if (COUNTRY_CENTROIDS[normalized]) {
    const c = COUNTRY_CENTROIDS[normalized];
    return { normalized, kind: "COUNTRY", resolvedVia: "COUNTRY_CODE", countryIso2: c.country, lat: c.lat, lng: c.lng };
  }

  const nameIso2 = COUNTRY_NAMES[normalized];
  if (nameIso2 && COUNTRY_CENTROIDS[nameIso2]) {
    const c = COUNTRY_CENTROIDS[nameIso2];
    return { normalized, kind: "COUNTRY", resolvedVia: "COUNTRY_NAME", countryIso2: nameIso2, lat: c.lat, lng: c.lng };
  }

  return unresolved;
}

/** Haversine distance in km (deterministic). */
function haversineKm(a: GeoResolution, b: GeoResolution): number | null {
  if (a.lat == null || a.lng == null || b.lat == null || b.lng == null) return null;
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
}

function toDate(v: string | Date | undefined | null): Date | null {
  if (v == null) return null;
  const d = v instanceof Date ? v : new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

// ═══════════════════════════════════════════════════════════════════════════
// §9 R5/R7 — deterministic per-mode transit + cost estimation
// ═══════════════════════════════════════════════════════════════════════════

interface EstimateContext {
  distanceKm: number | null;
  crossBorder: boolean;
  railLegOk: boolean;
  oceanLegOk: boolean;
}

function estimateRail(ctx: EstimateContext): { days: number; routeKm: number } {
  const routeKm = (ctx.distanceKm ?? 0) * ROUTE_CIRCUITY.RAIL;
  const days = routeKm / TRANSIT_MODEL.RAIL_KM_PER_DAY + TRANSIT_MODEL.RAIL_FIXED_DAYS + (ctx.crossBorder ? TRANSIT_MODEL.RAIL_BORDER_DAYS : 0);
  return { days, routeKm };
}

function estimateOceanFcl(ctx: EstimateContext): { days: number; routeKm: number } {
  const routeKm = (ctx.distanceKm ?? 0) * ROUTE_CIRCUITY.OCEAN;
  const days = routeKm / TRANSIT_MODEL.OCEAN_KM_PER_DAY + TRANSIT_MODEL.OCEAN_FCL_FIXED_DAYS;
  return { days, routeKm };
}

/**
 * §9 R5 — deterministic transit estimate per mode. AIR is door-to-door 1-3
 * days (flight time + 2 fixed handling days); RAIL includes border dwell;
 * FERRY is a fixed short-sea leg.
 */
function estimateTransit(mode: FeasibilityModeCode, ctx: EstimateContext): number | null {
  const d = ctx.distanceKm;
  if (d == null) return null;
  switch (mode) {
    case "ROAD":
      return (d * ROUTE_CIRCUITY.ROAD) / TRANSIT_MODEL.ROAD_KM_PER_DAY + TRANSIT_MODEL.ROAD_FIXED_DAYS;
    case "OCEAN_FCL":
      return estimateOceanFcl(ctx).days;
    case "OCEAN_LCL":
      return estimateOceanFcl(ctx).days + TRANSIT_MODEL.OCEAN_LCL_EXTRA_DAYS;
    case "AIR": {
      const flightDays = (d * ROUTE_CIRCUITY.AIR) / (TRANSIT_MODEL.AIR_KM_PER_HOUR * 24);
      return Math.max(1, round2(flightDays + TRANSIT_MODEL.AIR_FIXED_DAYS));
    }
    case "RAIL":
      return estimateRail(ctx).days;
    case "RORO":
      return (d * ROUTE_CIRCUITY.RORO) / TRANSIT_MODEL.RORO_KM_PER_DAY + TRANSIT_MODEL.RORO_FIXED_DAYS;
    case "FERRY":
      // Ferry models a road move interrupted by a fixed scheduled crossing:
      // the ferry's own leg contributes a FIXED day (§9 R5 "FERRY fixed leg");
      // the road legs around it progress at road speed.
      return (d * ROUTE_CIRCUITY.ROAD) / TRANSIT_MODEL.ROAD_KM_PER_DAY + TRANSIT_MODEL.FERRY_FIXED_DAYS;
    case "BARGE":
      return (d * ROUTE_CIRCUITY.BARGE) / TRANSIT_MODEL.BARGE_KM_PER_DAY + TRANSIT_MODEL.BARGE_FIXED_DAYS;
    case "MULTIMODAL_COMBINATION": {
      // road drayage + (rail or ocean) main haul + transshipment, best available.
      const candidates: number[] = [];
      if (ctx.railLegOk) candidates.push(estimateRail(ctx).days);
      if (ctx.oceanLegOk) candidates.push(estimateOceanFcl(ctx).days);
      if (candidates.length === 0) return null;
      return Math.min(...candidates) + TRANSIT_MODEL.MULTIMODAL_TRANSSHIP_DAYS + TRANSIT_MODEL.MULTIMODAL_DRAYAGE_DAYS;
    }
    case "PARCEL_COURIER":
      return d <= 2000 ? TRANSIT_MODEL.PARCEL_DOMESTIC_DAYS : TRANSIT_MODEL.PARCEL_INTERNATIONAL_DAYS;
    default:
      return null;
  }
}

/**
 * §9 R7 — deterministic advisory cost estimate (never a feasibility blocker).
 * cost = tariff × route-km + fixed setup; LCL scales the ocean tariff by the
 * occupied container-equivalent fraction (min chargeable floor).
 */
function estimateCost(mode: FeasibilityModeCode, ctx: EstimateContext, input: ModeFeasibilityInput): number | null {
  const d = ctx.distanceKm;
  if (d == null) return null;
  switch (mode) {
    case "ROAD":
      return round2(d * ROUTE_CIRCUITY.ROAD * MODE_TARIFF_USD_PER_KM.ROAD + MODE_FIXED_COST_USD.ROAD);
    case "OCEAN_FCL":
      return round2(d * ROUTE_CIRCUITY.OCEAN * MODE_TARIFF_USD_PER_KM.OCEAN + MODE_FIXED_COST_USD.OCEAN_FCL);
    case "OCEAN_LCL": {
      const chargeableUnits = Math.max(input.volumeM3 ?? 0, input.weightKg / 1000, 1);
      const fraction = Math.min(1, chargeableUnits / 33.2); // share of a 20ft CE (33.2 m³)
      return round2(Math.max(150, d * ROUTE_CIRCUITY.OCEAN * MODE_TARIFF_USD_PER_KM.OCEAN * fraction + MODE_FIXED_COST_USD.OCEAN_LCL));
    }
    case "AIR":
      return round2(d * ROUTE_CIRCUITY.AIR * MODE_TARIFF_USD_PER_KM.AIR + MODE_FIXED_COST_USD.AIR);
    case "RAIL":
      return round2(d * ROUTE_CIRCUITY.RAIL * MODE_TARIFF_USD_PER_KM.RAIL + MODE_FIXED_COST_USD.RAIL);
    case "RORO":
      return round2(d * ROUTE_CIRCUITY.RORO * MODE_TARIFF_USD_PER_KM.RORO + MODE_FIXED_COST_USD.RORO);
    case "FERRY":
      return round2(d * ROUTE_CIRCUITY.ROAD * MODE_TARIFF_USD_PER_KM.FERRY + MODE_FIXED_COST_USD.FERRY);
    case "BARGE":
      return round2(d * ROUTE_CIRCUITY.BARGE * MODE_TARIFF_USD_PER_KM.BARGE + MODE_FIXED_COST_USD.BARGE);
    case "MULTIMODAL_COMBINATION": {
      const candidates: number[] = [];
      if (ctx.railLegOk) candidates.push(d * ROUTE_CIRCUITY.RAIL * MODE_TARIFF_USD_PER_KM.RAIL + MODE_FIXED_COST_USD.RAIL);
      if (ctx.oceanLegOk) candidates.push(d * ROUTE_CIRCUITY.OCEAN * MODE_TARIFF_USD_PER_KM.OCEAN + MODE_FIXED_COST_USD.OCEAN_FCL);
      if (candidates.length === 0) return null;
      // main haul + road drayage both sides (2 × 100 km × road tariff) + setup.
      return round2(Math.min(...candidates) + 2 * 100 * MODE_TARIFF_USD_PER_KM.ROAD + MODE_FIXED_COST_USD.MULTIMODAL_COMBINATION);
    }
    case "PARCEL_COURIER":
      return round2(d * MODE_TARIFF_USD_PER_KM.PARCEL + MODE_FIXED_COST_USD.PARCEL_COURIER);
    default:
      return null;
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// THE PURE ENGINE — assessModeFeasibility
// ═══════════════════════════════════════════════════════════════════════════

/**
 * §9 MODE_FEASIBILITY_ENGINE — evaluate all nine base transport options (plus
 * the additive PARCEL/COURIER service option when the §9 R6 light-parcel rule
 * fires) against geography, weight, DG, temperature, time, capability, cost,
 * permits and Incoterm. PURE and deterministic: same input ⇒ same output.
 */
export function assessModeFeasibility(input: ModeFeasibilityInput): ModeFeasibilityResult {
  // ── Geo resolution (§9 R1) ──────────────────────────────────────────────
  const originGeo = resolveGeo(input.origin);
  const destGeo = resolveGeo(input.destination);
  const distanceKm = haversineKm(originGeo, destGeo);
  const originCountry = originGeo.countryIso2;
  const destCountry = destGeo.countryIso2;
  const originLandlocked = originCountry != null && LANDLOCKED_COUNTRIES.has(originCountry);
  const destLandlocked = destCountry != null && LANDLOCKED_COUNTRIES.has(destCountry);
  const islandNoRoadAt = (c: string | null): boolean => c != null && ISLAND_NO_ROAD.has(c);
  const islandFerryAt = (c: string | null): boolean => c != null && ISLAND_FERRY_LINKED.has(c) && !FIXED_RAIL_LINK_ISLANDS.has(c);
  const railOkAt = (c: string | null): boolean => !(c != null && LANDLOCKED_NO_RAIL.has(c)) && !islandNoRoadAt(c) && !islandFerryAt(c);
  const originRiverine = originCountry != null && RIVERINE_LANDLOCKED.has(originCountry);
  const destRiverine = destCountry != null && RIVERINE_LANDLOCKED.has(destCountry);
  const geoUnresolved = originGeo.kind === "UNRESOLVED" || destGeo.kind === "UNRESOLVED";

  // Multimodal main-haul availability: ocean leg needs ports at both ends;
  // rail leg needs working rail at both ends (islands without fixed rail
  // link excluded — GB's Channel Tunnel is the fixed-link exception).
  const railLegOk = railOkAt(originCountry) && railOkAt(destCountry);
  const oceanLegOk = !originLandlocked && !destLandlocked;

  // ── Time window (§9 R5) ─────────────────────────────────────────────────
  const ready = toDate(input.readyDate);
  const latest = toDate(input.latestDeliveryDate);
  const availableDays = ready && latest ? (latest.getTime() - ready.getTime()) / 86_400_000 : null;

  // ── Cargo facts ─────────────────────────────────────────────────────────
  const weightKg = Number(input.weightKg) || 0;
  const volumeM3 = input.volumeM3 != null ? Number(input.volumeM3) : null;
  const dgActive = input.isDangerousGoods === true;
  // §9 R3 — hazard class precedence: explicit dgClass input → UN-table
  // resolution over (dgUnNumber ?? unNumber).
  const dgUn = input.dgUnNumber ?? input.unNumber;
  const explicitDgClass = input.dgClass != null && String(input.dgClass).trim() !== "" ? String(input.dgClass).trim() : null;
  const dgClass = dgActive ? (explicitDgClass ?? resolveDgClass(dgUn)) : null;
  // §9 R2 — heaviest piece; the shipment is one piece unless the caller
  // splits it (pieceMaxKg) — documented conservative default for the
  // piece-limit bands.
  const pieceMaxKg = input.pieceMaxKg != null && Number.isFinite(Number(input.pieceMaxKg)) ? Number(input.pieceMaxKg) : weightKg;
  const reeferActive = input.temperatureControlled === true;
  const incotermKey = input.incoterm ? String(input.incoterm).toUpperCase().trim() : null;
  const incotermInfo = incotermKey ? INCOTERM_LEG_TABLE[incotermKey] ?? null : null;

  // Container-equivalents (40HC volumetric basis) for the §9 R2/R6 rules.
  const ceByVolume = volumeM3 != null ? Math.ceil(volumeM3 / 67.7) : null;
  const ceByWeight = Math.ceil(weightKg / 26_580);
  const containerEquivalents = Math.max(1, ceByVolume ?? 0, ceByWeight);
  const perCeWeightKg = weightKg / containerEquivalents;
  const singlePieceKg = pieceMaxKg;

  const crossBorder = originCountry != null && destCountry != null && originCountry !== destCountry;
  const ctx: EstimateContext = { distanceKm, crossBorder, railLegOk, oceanLegOk };

  // §9 R6 — light-parcel rule: declared value < 5,000 USD and weight < 70 kg
  // adds PARCEL/COURIER as a feasible service option (SERVICE_ALTERNATIVE).
  const declaredValueUsd = input.declaredValueUsd != null ? Number(input.declaredValueUsd) : null;
  const parcelEligible = declaredValueUsd != null && declaredValueUsd > 0 && declaredValueUsd < 5000 && weightKg > 0 && weightKg < 70;

  const evaluated = FEASIBILITY_MODE_CATALOGUE.filter((m) => m.isBaseOption || (m.code === "PARCEL_COURIER" && parcelEligible));

  const entries: ModeVerdictEntry[] = evaluated.map((catalogue) => {
    const blockers: string[] = [];
    const conditions: string[] = [];
    const rationaleParts: string[] = [];
    const mode = catalogue.code;

    // ── §9 R1 GEOGRAPHY ──────────────────────────────────────────────────
    if (geoUnresolved) {
      conditions.push("GEO_UNRESOLVED");
      rationaleParts.push("origin/destination not in the static geography table — geographic blockers, time and cost estimates are skipped");
    } else {
      const oceanFamily = mode === "OCEAN_FCL" || mode === "OCEAN_LCL" || mode === "RORO" || mode === "FERRY";
      if (oceanFamily) {
        // Landlocked origin/destination without its own ocean port ⇒ ocean-only routes NOT_FEASIBLE.
        if (originLandlocked) {
          blockers.push("LANDLOCKED_ORIGIN");
          rationaleParts.push(`origin ${originCountry} is landlocked — an ocean-only service cannot start there (use a multimodal road/rail + ocean combination)`);
        }
        if (destLandlocked) {
          blockers.push("LANDLOCKED_DESTINATION");
          rationaleParts.push(`destination ${destCountry} is landlocked — an ocean-only service cannot terminate there`);
        }
      }
      if (mode === "BARGE") {
        if ((originLandlocked && !originRiverine) || (destLandlocked && !destRiverine)) {
          blockers.push(originLandlocked && !originRiverine ? "LANDLOCKED_ORIGIN" : "LANDLOCKED_DESTINATION");
          rationaleParts.push("landlocked endpoint without a seaport river connection (Rhine/Danube/Elbe/Moselle) has no barge access");
        } else if (originLandlocked || destLandlocked) {
          conditions.push("RIVERINE_BARGE_ACCESS");
          rationaleParts.push("barge leg runs via a river seaport (Basel/Vienna/Budapest/Bratislava/Děčín/Giurgiulești/Belgrade/Mertert)");
        }
        if (islandNoRoadAt(originCountry) || islandNoRoadAt(destCountry)) {
          blockers.push("ISLAND_NO_INLAND_WATERWAY");
          rationaleParts.push("island endpoint has no inland waterway network");
        }
      }
      if (mode === "ROAD") {
        if (islandNoRoadAt(originCountry) || islandNoRoadAt(destCountry)) {
          blockers.push("ISLAND_NO_ROAD");
          rationaleParts.push(`island endpoint (${islandNoRoadAt(originCountry) ? originCountry : destCountry}) has no road bridge/tunnel and no scheduled vehicle ferry — pure road is impossible`);
        } else if (islandFerryAt(originCountry) || islandFerryAt(destCountry)) {
          conditions.push("ROAD_ISLAND_FERRY_CROSSING");
          rationaleParts.push("island endpoint requires a scheduled vehicle-ferry crossing (no fixed road link)");
        }
      }
      if (mode === "RAIL") {
        if ((originCountry != null && LANDLOCKED_NO_RAIL.has(originCountry)) || (destCountry != null && LANDLOCKED_NO_RAIL.has(destCountry))) {
          blockers.push("RAIL_NO_INFRASTRUCTURE");
          rationaleParts.push("endpoint has no operating railway");
        } else if (!railLegOk) {
          blockers.push("ISLAND_NO_RAIL_LINK");
          rationaleParts.push("island endpoint without a fixed rail link (e.g. Channel Tunnel) cannot be reached by rail alone");
        }
      }
      if (mode === "MULTIMODAL_COMBINATION" && !railLegOk && !oceanLegOk) {
        blockers.push("MULTIMODAL_NO_MAIN_HAUL");
        rationaleParts.push("no rail main haul (island/no-rail endpoint) and no ocean main haul (landlocked endpoint) — no combination available");
      }
    }

    // ── §9 R2 WEIGHT/DENSITY ─────────────────────────────────────────────
    // §9 rule 2 (deterministic bands): single road trailer — pieceMaxKg >
    // 26,000 kg OR weightKg > 45,000 kg → ROAD NOT_FEASIBLE WEIGHT_LIMIT;
    // piece > 26,000 kg for AIR → NOT_FEASIBLE WEIGHT_AIR_LIMIT. Bands are
    // evaluated piece-then-consignment so a split consignment (>45,000 kg
    // total in ≤26,000 kg pieces) still trips the trailer ceiling, while a
    // single ≤45,000 kg piece above 26,000 kg trips the piece band. Within
    // the bands everything degrades to documented conditions (heavy-haul
    // permit / charter) rather than blockers.
    if (mode === "AIR") {
      if (singlePieceKg > 26_000) {
        blockers.push("WEIGHT_AIR_LIMIT");
        rationaleParts.push(`heaviest piece ${Math.round(singlePieceKg).toLocaleString("en-US")} kg exceeds the 26,000 kg air piece limit (§9 rule 2) — air carriage impossible without splitting the piece`);
      } else if (ceByVolume != null && ceByVolume >= 1 && perCeWeightKg > 24_000) {
        conditions.push("AIR_CHARTER_REQUIRED");
        rationaleParts.push("containerized load exceeds 24,000 kg per container-equivalent — full air charter / special loading approval required");
      }
    }
    if (mode === "ROAD") {
      if (singlePieceKg > 26_000) {
        blockers.push("WEIGHT_LIMIT");
        rationaleParts.push(`heaviest piece ${Math.round(singlePieceKg).toLocaleString("en-US")} kg exceeds the 26,000 kg single road trailer piece limit (§9 rule 2) — split the piece or use out-of-gauge road hire`);
      } else if (weightKg > 45_000) {
        blockers.push("WEIGHT_LIMIT");
        rationaleParts.push(`consignment ${Math.round(weightKg).toLocaleString("en-US")} kg exceeds the 45,000 kg single road trailer ceiling (§9 rule 2) — split across trailers or use rail/short-sea`);
      } else if (weightKg > 24_000) {
        conditions.push("WEIGHT_ROAD_SPECIAL");
        rationaleParts.push("payload above the ~24t standard artic payload — heavy-haul permit / 44t intermodal journey routing needed");
      }
    }
    if (mode === "RAIL" && perCeWeightKg > 60_000) {
      conditions.push("RAIL_SPECIAL_WAGON");
      rationaleParts.push("per-wagon payload above ~60t standard gauge wagons — special wagons/routing required");
    }
    // OCEAN/RORO/FERRY/BARGE/MULTIMODAL: vessel deadweight capacity is ample
    // for any cargo this engine sees — no weight blocker (§9 R2 note).

    // ── §9 R3 DANGEROUS GOODS ─────────────────────────────────────────────
    if (dgActive) {
      if (mode === "AIR") {
        if (dgClass === "1" || dgClass === "7") {
          blockers.push("DG_AIR_FORBIDDEN");
          rationaleParts.push(`UN ${input.unNumber ?? "?"} resolves to hazard class ${dgClass} — forbidden for air carriage (IATA DGR; class 7 forbidden unless excepted, which the input does not declare)`);
        } else {
          conditions.push("DG_AIR_DECLARATION");
          rationaleParts.push("Shipper's Declaration for Dangerous Goods + IATA DGR packing required for the air leg");
        }
      } else if (mode === "ROAD" || mode === "PARCEL_COURIER") {
        conditions.push("DG_ROAD_ADR");
        if (mode === "PARCEL_COURIER") conditions.push("PARCEL_DG_QUANTITY_LIMIT");
        rationaleParts.push("ADR road carriage declaration + dangerous goods safety adviser rules required");
      } else if (mode === "RAIL") {
        conditions.push("DG_RID");
        rationaleParts.push("RID rail dangerous goods declaration required");
      } else if (mode === "BARGE") {
        conditions.push("DG_ADN");
        rationaleParts.push("ADN inland-waterway dangerous goods declaration required");
      } else {
        // OCEAN_FCL / OCEAN_LCL / RORO / FERRY / MULTIMODAL
        conditions.push("DG_IMDG");
        rationaleParts.push("IMDG declaration + DGD required for the sea leg");
      }
      if (dgClass === "UNKNOWN" || dgClass == null) {
        conditions.push("DG_CLASSIFICATION_REQUIRED");
        rationaleParts.push("UN number could not be resolved to a hazard class in the static table — classification required before booking");
      }
    }

    // ── §9 R4 TEMPERATURE ─────────────────────────────────────────────────
    if (reeferActive) {
      conditions.push("REEFER_EQUIPMENT_REQUIRED");
      rationaleParts.push(input.setPointC != null ? `temperature-controlled cargo (set point ${input.setPointC}°C) — reefer equipment required` : "temperature-controlled cargo — reefer equipment required");
      if (mode === "AIR") {
        conditions.push("AIR_ACTIVE_COLD_CHAIN");
        rationaleParts.push("air leg requires an active cool box / temperature-controlled ULD (Envirotainer-style solution)");
      }
    }

    // ── §9 R5 TIME ────────────────────────────────────────────────────────
    const transitDays = estimateTransit(mode, ctx);
    const costUsd = estimateCost(mode, ctx, input);
    if (availableDays != null && transitDays != null) {
      const ratio = transitDays / availableDays;
      if (ratio > 1) {
        blockers.push("TIME_BUDGET_EXCEEDED");
        rationaleParts.push(`estimated arrival ${round2(transitDays)}d exceeds the ${round2(availableDays)}d delivery window`);
      } else if (ratio > 0.9) {
        conditions.push("TIME_TIGHT");
        rationaleParts.push(`estimated arrival ${round2(transitDays)}d consumes >90% of the ${round2(availableDays)}d window — buffer <10%`);
      }
    }

    // ── §9 R6 CAPABILITY ──────────────────────────────────────────────────
    for (const rawCap of input.requiredCapabilities ?? []) {
      const cap = normalizeCapability(rawCap);
      if (!cap) {
        conditions.push(`CAPABILITY_UNKNOWN:${String(rawCap).toUpperCase()}`);
        continue;
      }
      if (!(NATIVE_CAPABILITIES[mode] as string[]).includes(cap)) {
        conditions.push(`CAPABILITY_VIA_PARTNER:${cap}`);
      }
    }
    if (mode === "OCEAN_LCL" && (volumeM3 != null ? volumeM3 >= 15 : weightKg >= 5000)) {
      conditions.push("SERVICE_ALTERNATIVE_FCL");
      rationaleParts.push("cargo ≥15 m³ (or ≥5t) — FCL is typically the more economical ocean service");
    }
    if (mode === "OCEAN_FCL" && volumeM3 != null && volumeM3 < 15 && weightKg < 5000) {
      conditions.push("SERVICE_ALTERNATIVE_LCL");
      rationaleParts.push("cargo <15 m³ and <5t — LCL is the natural ocean service");
    }
    if (mode === "PARCEL_COURIER") {
      conditions.push("SERVICE_ALTERNATIVE_PARCEL_NETWORK");
      rationaleParts.push("declared value <5,000 USD and weight <70 kg — parcel/courier network is a viable service class");
    }

    // ── §9 R7 COST (advisory only — never a blocker) ───────────────────────
    if (input.budgetUsd != null && Number(input.budgetUsd) > 0 && costUsd != null && costUsd > Number(input.budgetUsd)) {
      conditions.push("COST_OVER_BUDGET");
      rationaleParts.push(`advisory cost estimate ~$${costUsd} exceeds the $${input.budgetUsd} budget — flagged only, never blocks a mode (cost is advisory per §9)`);
    }

    // ── §9 R8 CUSTOMS/PERMITS ─────────────────────────────────────────────
    const modeRegexes: Record<FeasibilityModeCode, RegExp> = {
      ROAD: /\b(road|truck|trucking|adr)\b/,
      OCEAN_FCL: /\b(ocean|sea|vessel|maritime|imdg)\b/,
      OCEAN_LCL: /\b(ocean|sea|vessel|maritime|imdg|lcl)\b/,
      AIR: /\b(air|aircraft|airline|iata|aviation)\b/,
      RAIL: /\b(rail|railway|train|rid)\b/,
      RORO: /\b(roro|ro-ro|roll[- ]?on|roll[- ]?off)\b/,
      FERRY: /\bferry\b/,
      BARGE: /\b(barge|river|inland waterway|adn)\b/,
      MULTIMODAL_COMBINATION: /\b(multimodal|intermodal|combined transport)\b/,
      PARCEL_COURIER: /\b(parcel|courier|express|postal)\b/,
    };
    for (const permit of input.permits ?? []) {
      const p = String(permit).toLowerCase();
      const forbids = /\b(forbid|forbidden|prohibit|prohibited|banned|barred)\b|not[- ]allowed|no[- ]/.test(p);
      if (modeRegexes[mode].test(p)) {
        if (forbids) {
          blockers.push("PERMIT_FORBIDS_MODE");
          rationaleParts.push(`permit "${String(permit)}" explicitly forbids this mode`);
        } else {
          conditions.push(`PERMIT_PENDING:${String(permit).toUpperCase().slice(0, 60)}`);
          rationaleParts.push(`permit "${String(permit)}" required — mode conditional until obtained`);
        }
      }
    }

    // ── §9 R9 INCOTERM (documentation-only conditions) ────────────────────
    if (incotermKey) {
      if (!incotermInfo) {
        conditions.push("INCOTERM_UNKNOWN");
        rationaleParts.push(`unrecognized incoterm "${input.incoterm}" — no leg-ownership documentation attached`);
      } else {
        conditions.push(`INCOTERM_LEG_ORIGIN_BY_${incotermInfo.originLegBy}`);
        conditions.push(`INCOTERM_MAIN_CARRIAGE_BY_${incotermInfo.mainCarriageBy}`);
        conditions.push(`INCOTERM_DESTINATION_LEG_BY_${incotermInfo.destinationLegBy}`);
        if (incotermInfo.insuranceRequired) conditions.push("INCOTERM_INSURANCE_REQUIRED");
        const isSeaMode = catalogue.physicalMode === "SEA";
        if (incotermInfo.seaOrInlandWaterwayOnly && !isSeaMode && mode !== "MULTIMODAL_COMBINATION" && mode !== "PARCEL_COURIER") {
          conditions.push("INCOTERM_SEA_ONLY_ADVISORY");
          rationaleParts.push(`${incotermKey} is a sea-only incoterm used with a non-sea mode — Incoterms 2020 advisory note (physical feasibility unchanged per §9)`);
        }
        rationaleParts.push(`${incotermKey}: origin leg by ${incotermInfo.originLegBy}, main carriage by ${incotermInfo.mainCarriageBy}, destination leg by ${incotermInfo.destinationLegBy}${incotermInfo.insuranceRequired ? ", insurance mandatory" : ""}`);
      }
    }

    const verdict: ModeVerdict = blockers.length > 0 ? "NOT_FEASIBLE" : conditions.length > 0 ? "CONDITIONAL" : "FEASIBLE";
    const summary =
      verdict === "NOT_FEASIBLE"
        ? `NOT FEASIBLE: ${blockers.join(", ")}.`
        : verdict === "CONDITIONAL"
          ? `CONDITIONAL (${conditions.length} condition${conditions.length === 1 ? "" : "s"}): ${conditions.slice(0, 6).join(", ")}${conditions.length > 6 ? ", …" : ""}.`
          : "FEASIBLE: no blockers, no outstanding conditions.";
    const estimatePart = transitDays != null ? ` Transit ≈ ${round2(transitDays)} d; advisory cost ≈ $${costUsd ?? "?"}.` : "";

    return {
      mode,
      label: catalogue.label,
      physicalMode: catalogue.physicalMode,
      serviceType: catalogue.serviceType,
      movementPattern: catalogue.movementPattern,
      verdict,
      blockers,
      conditions,
      rationale: `${summary}${rationaleParts.length > 0 ? " " + rationaleParts.join("; ") + "." : ""}${estimatePart}`,
      estimatedTransitDays: transitDays != null ? round2(transitDays) : null,
      estimatedCostUsd: costUsd,
    };
  });

  // ── Aggregate (§9 verdict rules) ─────────────────────────────────────────
  const baseEntries = entries.filter((e) => FEASIBILITY_MODE_CATALOGUE.find((m) => m.code === e.mode)?.isBaseOption === true);
  const everyBaseNotFeasible = baseEntries.length > 0 && baseEntries.every((e) => e.verdict === "NOT_FEASIBLE");
  const recommended = entries
    .filter((e) => e.verdict !== "NOT_FEASIBLE")
    .map((e) => ({ mode: e.mode, label: e.label, verdict: e.verdict, estimatedTransitDays: e.estimatedTransitDays, estimatedCostUsd: e.estimatedCostUsd }))
    .sort((a, b) => {
      const at = a.estimatedTransitDays ?? Number.POSITIVE_INFINITY;
      const bt = b.estimatedTransitDays ?? Number.POSITIVE_INFINITY;
      if (at !== bt) return at - bt;
      return (a.estimatedCostUsd ?? Number.POSITIVE_INFINITY) - (b.estimatedCostUsd ?? Number.POSITIVE_INFINITY);
    });

  const overallVerdict: OverallVerdict = everyBaseNotFeasible
    ? "NO_FEASIBLE_MODE"
    : recommended.some((r) => r.verdict === "CONDITIONAL")
      ? "CONDITIONAL"
      : "FEASIBLE";

  const geoResolution: ModeFeasibilityResult["geo"]["resolution"] =
    originGeo.kind === "UNRESOLVED" && destGeo.kind === "UNRESOLVED"
      ? "BOTH_UNRESOLVED"
      : originGeo.kind === "UNRESOLVED"
        ? "ORIGIN_UNRESOLVED"
        : destGeo.kind === "UNRESOLVED"
          ? "DESTINATION_UNRESOLVED"
          : "BOTH_RESOLVED";

  const feasibleCount = baseEntries.filter((e) => e.verdict !== "NOT_FEASIBLE").length;
  const firstRecommended = recommended[0];
  const firstEntry = entries.find((e) => e.mode === firstRecommended?.mode);
  const rationale =
    overallVerdict === "NO_FEASIBLE_MODE"
      ? `NO_FEASIBLE_MODE: all ${baseEntries.length} physical modes are blocked (${baseEntries.map((e) => `${e.mode}→${e.blockers[0] ?? "?"}`).join("; ")}). Rework the request: split the piece, relax the deadline, or re-route via a permitted combination.`
      : overallVerdict === "CONDITIONAL"
        ? `CONDITIONAL: ${feasibleCount} of ${baseEntries.length} physical modes are workable but every recommendation carries outstanding conditions (e.g. ${firstRecommended?.mode ?? "n/a"} → ${(firstEntry?.conditions ?? []).slice(0, 3).join(", ")}).`
        : `FEASIBLE: ${feasibleCount} of ${baseEntries.length} physical modes are workable with no outstanding conditions; fastest/cost-ranked recommendation: ${firstRecommended?.mode ?? "n/a"}.`;

  return {
    engineVersion: MODE_FEASIBILITY_ENGINE_VERSION,
    origin: String(input.origin),
    destination: String(input.destination),
    geo: {
      originCountry,
      destinationCountry: destCountry,
      originLandlocked,
      destinationLandlocked: destLandlocked,
      distanceKm,
      resolution: geoResolution,
    },
    modeVerdicts: entries,
    overallVerdict,
    recommendedModes: recommended,
    rationale,
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// Persistence — async wrappers over the ModeFeasibilityAssessment model
// ═══════════════════════════════════════════════════════════════════════════
// Primary path: the generated Prisma delegate (`db.modeFeasibilityAssessment`).
// Documented dev-runtime condition (see src/lib/db.ts "DEV HMR GUARD" note):
// after `prisma generate` adds new models while a dev server keeps running,
// the cached runtime client serves the OLD model set — "new models appear as
// `undefined` on `db`" — until the dev server fully restarts (the staleness
// guard rebuilds the instance, but Node's require cache can still hold the
// pre-generate @prisma/client module). When (and only when) the delegate is
// missing at runtime, persistence falls back to the SAME local SQLite file
// via @libsql/client raw SQL, so §9 assessments stay durable in every
// environment. In any fresh process (and in production) the Prisma delegate
// path is used exclusively.

export interface PersistModeFeasibilityContext {
  ustn?: string;
  tradeRequestKey?: string;
}

export interface PersistModeFeasibilityOutcome {
  ok: boolean;
  assessmentRef?: string;
  createdAt?: string;
  error?: string;
}

interface MfaInsertData {
  assessmentRef: string;
  ustn: string | null;
  tradeRequestKey: string | null;
  inputProfile: string;
  modeVerdicts: string;
  overallVerdict: string;
  recommendedModes: string;
  rationale: string;
  engineVersion: string;
}

interface MfaRow {
  assessmentRef: string;
  ustn: string | null;
  tradeRequestKey: string | null;
  inputProfile: string | null;
  modeVerdicts: string | null;
  overallVerdict: string;
  recommendedModes: string | null;
  rationale: string | null;
  engineVersion: string;
  createdAt: string;
}

/** Minimal structural interface for the generated Prisma delegate (see note above). */
interface MfaDelegate {
  count(args: { where: { assessmentRef: { startsWith: string } } }): Promise<number>;
  create(args: { data: MfaInsertData; select: { assessmentRef: true; createdAt: true } }): Promise<{ assessmentRef: string; createdAt: Date }>;
  findFirst(args: { where: { OR: Array<{ ustn: string } | { tradeRequestKey: string } | { assessmentRef: string }> }; orderBy: { createdAt: "desc" } }): Promise<{ assessmentRef: string; ustn: string | null; tradeRequestKey: string | null; inputProfile: string; modeVerdicts: string; overallVerdict: string; recommendedModes: string | null; rationale: string | null; engineVersion: string; createdAt: Date } | null>;
}

function prismaDelegate(): MfaDelegate | null {
  const d = (db as unknown as { modeFeasibilityAssessment?: unknown }).modeFeasibilityAssessment;
  return d != null && typeof d === "object" ? (d as MfaDelegate) : null;
}

/** Dev-only raw-SQL fallback client bound to the same local DATABASE_URL file. */
let fallbackSqlClient: LibsqlClient | null | undefined;
function getFallbackSqlClient(): LibsqlClient | null {
  if (fallbackSqlClient !== undefined) return fallbackSqlClient;
  fallbackSqlClient = null;
  const url = process.env.DATABASE_URL || "";
  if (!url.startsWith("file:")) return fallbackSqlClient; // fallback only for local SQLite dev
  try {
    fallbackSqlClient = createLibsqlClient({ url });
  } catch {
    fallbackSqlClient = null;
  }
  return fallbackSqlClient;
}

/** Deterministic daily-serial reference: MFA-YYYYMMDD-NNNNN. */
function generateAssessmentRef(dailyCount: number): string {
  const now = new Date();
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(now.getUTCDate()).padStart(2, "0");
  return `MFA-${yyyy}${mm}${dd}-${String(dailyCount % 100_000).padStart(5, "0")}`;
}

async function countTodayAssessments(prefix: string): Promise<number> {
  const delegate = prismaDelegate();
  if (delegate) {
    try {
      return await delegate.count({ where: { assessmentRef: { startsWith: prefix } } });
    } catch {
      return 0;
    }
  }
  const sql = getFallbackSqlClient();
  if (!sql) return 0;
  try {
    const rs = await sql.execute({ sql: "SELECT COUNT(*) AS n FROM ModeFeasibilityAssessment WHERE assessmentRef LIKE ?", args: [`${prefix}%`] });
    return Number(rs.rows[0]?.n ?? 0);
  } catch {
    return 0;
  }
}

function cuidLikeId(): string {
  return `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
}

async function insertAssessmentRow(data: MfaInsertData): Promise<{ assessmentRef: string; createdAt: string }> {
  const delegate = prismaDelegate();
  if (delegate) {
    const created = await delegate.create({ data, select: { assessmentRef: true, createdAt: true } });
    return { assessmentRef: created.assessmentRef, createdAt: created.createdAt.toISOString() };
  }
  const sql = getFallbackSqlClient();
  if (!sql) {
    throw new Error("no persistence path available (Prisma delegate missing at runtime and DATABASE_URL is not a local SQLite file)");
  }
  const createdAtIso = new Date().toISOString();
  await sql.execute({
    sql: "INSERT INTO ModeFeasibilityAssessment (id, assessmentRef, ustn, tradeRequestKey, inputProfile, modeVerdicts, overallVerdict, recommendedModes, rationale, engineVersion, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    args: [
      cuidLikeId(),
      data.assessmentRef,
      data.ustn,
      data.tradeRequestKey,
      data.inputProfile,
      data.modeVerdicts,
      data.overallVerdict,
      data.recommendedModes,
      data.rationale,
      data.engineVersion,
      createdAtIso,
      createdAtIso,
    ],
  });
  return { assessmentRef: data.assessmentRef, createdAt: createdAtIso };
}

/**
 * Persist a §9 assessment to the ModeFeasibilityAssessment table (JSON fields
 * stored as JSON strings per the schema convention). Defensive: never throws
 * to the caller — failures are logged and returned as { ok:false }.
 */
export async function persistModeFeasibility(
  input: ModeFeasibilityInput,
  result: ModeFeasibilityResult,
  ctx?: PersistModeFeasibilityContext,
): Promise<PersistModeFeasibilityOutcome> {
  try {
    const today = new Date();
    const prefix = `MFA-${today.getUTCFullYear()}${String(today.getUTCMonth() + 1).padStart(2, "0")}${String(today.getUTCDate()).padStart(2, "0")}-`;
    const dailyCount = await countTodayAssessments(prefix);

    let created: { assessmentRef: string; createdAt: string } | null = null;
    for (let attempt = 0; attempt < 5 && !created; attempt++) {
      const ref = generateAssessmentRef(dailyCount + 1 + attempt);
      try {
        created = await insertAssessmentRow({
          assessmentRef: ref,
          ustn: ctx?.ustn ?? null,
          tradeRequestKey: ctx?.tradeRequestKey ?? null,
          inputProfile: JSON.stringify(input),
          modeVerdicts: JSON.stringify(result.modeVerdicts),
          overallVerdict: result.overallVerdict,
          recommendedModes: JSON.stringify(result.recommendedModes),
          rationale: result.rationale,
          engineVersion: result.engineVersion,
        });
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (attempt === 4) {
          logger.error("[mode-feasibility] persist failed", { error: msg, ref });
          return { ok: false, error: msg };
        }
        // unique-collision or transient error — next attempt bumps the serial.
        logger.warn("[mode-feasibility] persist retry", { error: msg, ref, attempt });
      }
    }
    if (!created) return { ok: false, error: "unpersisted after retries" };

    logger.info("[mode-feasibility] assessment persisted", {
      assessmentRef: created.assessmentRef,
      ustn: ctx?.ustn ?? null,
      overallVerdict: result.overallVerdict,
      recommended: result.recommendedModes[0]?.mode ?? null,
    });
    return { ok: true, assessmentRef: created.assessmentRef, createdAt: created.createdAt };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    logger.error("[mode-feasibility] persistModeFeasibility failed", { error: msg });
    return { ok: false, error: msg };
  }
}

/**
 * §9 convenience entry point (mission §9 persistence contract): assess the
 * input deterministically AND persist the ModeFeasibilityAssessment row in
 * one call. Returns the pure-engine result plus the persistence outcome —
 * persistence failures never fail the run (the assessment itself is still
 * returned, with persisted=false + persistenceError).
 */
export interface ModeFeasibilityRunResult {
  ok: boolean;
  result?: ModeFeasibilityResult;
  assessmentRef?: string | null;
  persisted?: boolean;
  persistenceError?: string;
  reason?: string;
}

export async function runModeFeasibility(
  input: ModeFeasibilityInput,
  ctx?: PersistModeFeasibilityContext,
): Promise<ModeFeasibilityRunResult> {
  try {
    const result = assessModeFeasibility(input);
    const persist = await persistModeFeasibility(input, result, ctx);
    return {
      ok: true,
      result,
      assessmentRef: persist.assessmentRef ?? null,
      persisted: persist.ok,
      persistenceError: persist.ok ? undefined : persist.error,
    };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    logger.error("[mode-feasibility] runModeFeasibility failed", { error: msg });
    return { ok: false, reason: msg };
  }
}

export interface StoredModeFeasibilityAssessment {
  assessmentRef: string;
  ustn: string | null;
  tradeRequestKey: string | null;
  inputProfile: ModeFeasibilityInput | null;
  modeVerdicts: ModeVerdictEntry[] | null;
  overallVerdict: string;
  recommendedModes: RecommendedModeEntry[] | null;
  rationale: string | null;
  engineVersion: string;
  createdAt: string;
}

async function findLatestAssessmentRow(ref: string): Promise<MfaRow | null> {
  // §9 lookup accepts (in priority of caller intent, all via one OR):
  //   ustn                — latest assessment for a live trade
  //   tradeRequestKey     — latest for a pre-USTN trade request
  //   assessmentRef       — the unique MFA-YYYYMMDD-NNNNN reference itself
  const delegate = prismaDelegate();
  if (delegate) {
    const row = await delegate.findFirst({
      where: { OR: [{ ustn: ref }, { tradeRequestKey: ref }, { assessmentRef: ref }] },
      orderBy: { createdAt: "desc" },
    });
    if (!row) return null;
    return {
      assessmentRef: row.assessmentRef,
      ustn: row.ustn,
      tradeRequestKey: row.tradeRequestKey,
      inputProfile: row.inputProfile,
      modeVerdicts: row.modeVerdicts,
      overallVerdict: row.overallVerdict,
      recommendedModes: row.recommendedModes,
      rationale: row.rationale,
      engineVersion: row.engineVersion,
      createdAt: row.createdAt.toISOString(),
    };
  }
  const sql = getFallbackSqlClient();
  if (!sql) return null;
  const rs = await sql.execute({
    sql: "SELECT assessmentRef, ustn, tradeRequestKey, inputProfile, modeVerdicts, overallVerdict, recommendedModes, rationale, engineVersion, createdAt FROM ModeFeasibilityAssessment WHERE ustn = ? OR tradeRequestKey = ? OR assessmentRef = ? ORDER BY createdAt DESC LIMIT 1",
    args: [ref, ref, ref],
  });
  const r = rs.rows[0];
  if (!r) return null;
  return {
    assessmentRef: String(r.assessmentRef ?? ""),
    ustn: r.ustn == null ? null : String(r.ustn),
    tradeRequestKey: r.tradeRequestKey == null ? null : String(r.tradeRequestKey),
    inputProfile: r.inputProfile == null ? null : String(r.inputProfile),
    modeVerdicts: r.modeVerdicts == null ? null : String(r.modeVerdicts),
    overallVerdict: String(r.overallVerdict ?? ""),
    recommendedModes: r.recommendedModes == null ? null : String(r.recommendedModes),
    rationale: r.rationale == null ? null : String(r.rationale),
    engineVersion: String(r.engineVersion ?? ""),
    createdAt: r.createdAt == null ? new Date().toISOString() : String(r.createdAt),
  };
}

/**
 * Latest persisted assessment for a USTN, a pre-USTN trade-request key, or a
 * unique assessmentRef (MFA-YYYYMMDD-NNNNN). JSON columns are re-parsed
 * defensively (null on malformed payloads).
 */
export async function getLatestAssessment(ref: string): Promise<{
  ok: boolean;
  assessment?: StoredModeFeasibilityAssessment;
  reason?: string;
}> {
  try {
    if (!ref || !String(ref).trim()) {
      return { ok: false, reason: "ustn, tradeRequestKey or assessmentRef required" };
    }
    const row = await findLatestAssessmentRow(String(ref).trim());
    if (!row) return { ok: false, reason: "no assessment found for the given ustn/tradeRequestKey/assessmentRef" };

    const parseJson = <T>(raw: string | null): T | null => {
      if (!raw) return null;
      try {
        return JSON.parse(raw) as T;
      } catch {
        return null;
      }
    };

    return {
      ok: true,
      assessment: {
        assessmentRef: row.assessmentRef,
        ustn: row.ustn,
        tradeRequestKey: row.tradeRequestKey,
        inputProfile: parseJson<ModeFeasibilityInput>(row.inputProfile),
        modeVerdicts: parseJson<ModeVerdictEntry[]>(row.modeVerdicts),
        overallVerdict: row.overallVerdict,
        recommendedModes: parseJson<RecommendedModeEntry[]>(row.recommendedModes),
        rationale: row.rationale,
        engineVersion: row.engineVersion,
        createdAt: row.createdAt,
      },
    };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    logger.error("[mode-feasibility] getLatestAssessment failed", { error: msg });
    return { ok: false, reason: msg };
  }
}
