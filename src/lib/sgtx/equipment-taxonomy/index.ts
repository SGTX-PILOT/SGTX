/**
 * SGTX — §13 EQUIPMENT_TAXONOMY
 * ===========================================================================
 * Master Logistics Architecture Corrective Baseline §13 (P0):
 *
 *   "Add container-chassis (20/40/45 ft), curtainsider, box-trailer types +
 *    a canonical equipment-taxonomy module."
 *
 * This module is the canonical, versioned equipment catalogue: ISO containers
 * (dry/reefer/open-top/flat-rack/tank/ventilated), container chassis
 * (20/40/45 ft), road trailers (curtainsider/tautliner, box, tilt, flatbed,
 * lowloader, tanker, refrigerated, poultry), rail wagons (UIC Gbs/Eaos/
 * Zacs/RilmS), air ULDs (LD3/AKE, LD6, LD11, PMC), ocean vessels (handysize,
 * supramax, panamax, feeder, ro-ro, inland barge) and gensets (reefer power
 * on road/rail legs).
 *
 * Mode compatibility uses the §8 canonical physical modes from
 * `@/lib/sgtx/taxonomy` (ROAD, SEA, AIR, RAIL, INLAND_WATERWAY) — no forked
 * spellings. `normalizeEquipmentCode` maps legacy free-text spellings
 * ("20ft", "40FT HC", "high-cube", "iso tank", "curtainside", "tautliner",
 * "Gbs", "Eaos" …) onto the canonical codes, tolerant to case/hyphen/
 * underscore/ft. `matchEquipmentForCargo` is the deterministic cargo→
 * equipment matcher (temperature → reefer; DG liquid → tank; overweight per
 * piece → flat rack/open top; volume > 67.7 m³ → 40HC; else DRY_20
 * utilization math). The cargo matcher accepts both `isLiquid` and the
 * legacy `liquid` spelling.
 *
 * Pure catalogue module — no DB, no clock, no I/O.
 * ===========================================================================
 */

import { normalizeMode, type PhysicalMode } from "@/lib/sgtx/taxonomy";

export const EQUIPMENT_TAXONOMY_VERSION = "1.0.0";

// ═══════════════════════════════════════════════════════════════════════════
// §13 Types
// ═══════════════════════════════════════════════════════════════════════════

export type EquipmentCategory =
  | "CONTAINER"
  | "CONTAINER_CHASSIS"
  | "ROAD_TRAILER"
  | "RAIL_WAGON"
  | "AIR_UDL"
  | "VESSEL"
  | "GENSET";

export interface EquipmentTypeEntry {
  code: string;
  category: EquipmentCategory;
  description: string;
  internalVolumeM3?: number;
  tareKg?: number;
  maxPayloadKg?: number;
  /** Canonical §8 physical modes this equipment can operate under. */
  compatibleModes: PhysicalMode[];
  notes?: string;
}

/** §13 canonical equipment categories. */
export const EQUIPMENT_CATEGORIES: EquipmentCategory[] = [
  "CONTAINER",
  "CONTAINER_CHASSIS",
  "ROAD_TRAILER",
  "RAIL_WAGON",
  "AIR_UDL",
  "VESSEL",
  "GENSET",
];

// ═══════════════════════════════════════════════════════════════════════════
// §13 The canonical catalogue
// ═══════════════════════════════════════════════════════════════════════════
// Mass/volume figures follow the ISO 668 / IATA ULD / UIC leaflet values used
// across the SGTX corpus (28,200 kg max gross 20ft; 30,480 kg 40ft; reefer
// insulation reduces internal volume; EU artic payload ≈ 24t @ 40t GCW).

export const EQUIPMENT_TYPES: EquipmentTypeEntry[] = [
  // ── ISO containers ────────────────────────────────────────────────────────
  { code: "DRY_20", category: "CONTAINER", description: "20ft dry general-purpose container (ISO 1C)", internalVolumeM3: 33.2, tareKg: 2300, maxPayloadKg: 28200, compatibleModes: ["SEA", "RAIL", "ROAD", "INLAND_WATERWAY"], notes: "1 TEU; max gross 30,480 kg" },
  { code: "DRY_40", category: "CONTAINER", description: "40ft dry general-purpose container (ISO 1A)", internalVolumeM3: 67.7, tareKg: 3750, maxPayloadKg: 26580, compatibleModes: ["SEA", "RAIL", "ROAD", "INLAND_WATERWAY"], notes: "2 TEU (FEU); max gross 30,480 kg" },
  { code: "DRY_40HC", category: "CONTAINER", description: "40ft high-cube dry container (9'6\")", internalVolumeM3: 76.4, tareKg: 3900, maxPayloadKg: 26460, compatibleModes: ["SEA", "RAIL", "ROAD", "INLAND_WATERWAY"], notes: "9'6\" high cube; max gross 32,500 kg" },
  { code: "REEFER_20", category: "CONTAINER", description: "20ft integral reefer container", internalVolumeM3: 28.3, tareKg: 2920, maxPayloadKg: 27480, compatibleModes: ["SEA", "RAIL", "ROAD", "INLAND_WATERWAY"], notes: "needs power at terminals — genset (GENSET_DIESEL) on road/rail legs" },
  { code: "REEFER_40", category: "CONTAINER", description: "40ft integral reefer container", internalVolumeM3: 59.1, tareKg: 4800, maxPayloadKg: 25980, compatibleModes: ["SEA", "RAIL", "ROAD", "INLAND_WATERWAY"], notes: "controlled atmosphere capable; power as REEFER_20" },
  { code: "OPEN_TOP_20", category: "CONTAINER", description: "20ft open-top container (removable tarpaulin roof)", internalVolumeM3: 32.0, tareKg: 2200, maxPayloadKg: 28000, compatibleModes: ["SEA", "RAIL", "ROAD", "INLAND_WATERWAY"], notes: "over-height cargo; crane loading from above" },
  { code: "OPEN_TOP_40", category: "CONTAINER", description: "40ft open-top container (removable tarpaulin roof)", internalVolumeM3: 66.4, tareKg: 3800, maxPayloadKg: 26600, compatibleModes: ["SEA", "RAIL", "ROAD", "INLAND_WATERWAY"], notes: "over-height cargo" },
  { code: "FLAT_RACK_20", category: "CONTAINER", description: "20ft flat rack (no walls; end walls foldable)", tareKg: 2500, maxPayloadKg: 30000, compatibleModes: ["SEA", "RAIL", "ROAD", "INLAND_WATERWAY"], notes: "over-gauge/out-of-gauge heavy cargo; lashing points" },
  { code: "FLAT_RACK_40", category: "CONTAINER", description: "40ft flat rack (no walls; collapsible ends)", tareKg: 5000, maxPayloadKg: 30000, compatibleModes: ["SEA", "RAIL", "ROAD", "INLAND_WATERWAY"], notes: "over-gauge project cargo; 40ft+ project loads" },
  { code: "TANK_20", category: "CONTAINER", description: "20ft ISO tank container (liquids/gases/powders)", internalVolumeM3: 25.0, tareKg: 3600, maxPayloadKg: 26000, compatibleModes: ["SEA", "RAIL", "ROAD", "INLAND_WATERWAY"], notes: "IMO/IMDG tank types; food-grade and ADR/UN variants" },
  { code: "VENTILATED_20", category: "CONTAINER", description: "20ft ventilated container (passive vents)", internalVolumeM3: 33.2, tareKg: 2300, maxPayloadKg: 28000, compatibleModes: ["SEA", "RAIL", "ROAD", "INLAND_WATERWAY"], notes: "coffee, cocoa and other moisture-sensitive hygroscopic cargo" },

  // ── Container chassis (§13 explicit addition) ─────────────────────────────
  { code: "CHASSIS_20", category: "CONTAINER_CHASSIS", description: "20ft skeletal container chassis (twist-locks)", tareKg: 3200, maxPayloadKg: 30480, compatibleModes: ["ROAD"], notes: "single 20ft box; combined gross governed by EU 40t GCW limit" },
  { code: "CHASSIS_40", category: "CONTAINER_CHASSIS", description: "40ft skeletal container chassis (twist-locks)", tareKg: 3800, maxPayloadKg: 30480, compatibleModes: ["ROAD"], notes: "40ft or 2×20ft; EU 40t GCW" },
  { code: "CHASSIS_45", category: "CONTAINER_CHASSIS", description: "45ft extendable container chassis for 45ft (2.43 TEU) boxes", tareKg: 4100, maxPayloadKg: 30480, compatibleModes: ["ROAD"], notes: "45ft = 13.72 m exceeds the EU 13.6 m semi-trailer length limit — requires cab-over tractor; NL/BE/FI/SE/DK generally permit 45ft, DE/AT/CH need special permits beyond combinable lengths" },

  // ── Road trailers (§13 explicit addition) ──────────────────────────────────
  { code: "CURTAINSIDER", category: "ROAD_TRAILER", description: "Curtainsider / tautliner trailer (sliding PVC sides)", internalVolumeM3: 82.0, tareKg: 6800, maxPayloadKg: 24000, compatibleModes: ["ROAD"], notes: "13.6m EU box; ~24t payload at 40t GCW (5-axle artic); weather-tight but side-loadable" },
  { code: "BOX_TRAILER", category: "ROAD_TRAILER", description: "Box (dry van) enclosed trailer — rigid walls, rear doors", internalVolumeM3: 90.0, tareKg: 7500, maxPayloadKg: 23500, compatibleModes: ["ROAD"], notes: "13.6m EU; high-value theft-sensitive cargo; forklift-loadable through rear/side doors" },
  { code: "TILT", category: "ROAD_TRAILER", description: "Tilt trailer (canvas tilt over flatbed stakes)", internalVolumeM3: 85.0, tareKg: 6500, maxPayloadKg: 24500, compatibleModes: ["ROAD"], notes: "classic tilt; quick side access; agricultural/military heritage" },
  { code: "FLATBED", category: "ROAD_TRAILER", description: "Flatbed trailer (open platform, no walls/roof)", tareKg: 6000, maxPayloadKg: 26000, compatibleModes: ["ROAD"], notes: "crane-loads from above/any side; straps/chains for steel, timber, machinery" },
  { code: "LOWLOADER", category: "ROAD_TRAILER", description: "Low-loader / low-bed trailer with gooseneck ramp", tareKg: 12000, maxPayloadKg: 40000, compatibleModes: ["ROAD"], notes: "tall/heavy machinery at reduced platform height; gross >44t requires heavy-haul special permits" },
  { code: "TANKER_TRUCK", category: "ROAD_TRAILER", description: "Road tanker trailer (ADR tank for liquids/gases)", internalVolumeM3: 30.0, tareKg: 9000, maxPayloadKg: 26000, compatibleModes: ["ROAD"], notes: "ADR tank code / UN certified compartments; food-grade variants for edible oils" },
  { code: "REFRIGERATED_TRUCK", category: "ROAD_TRAILER", description: "Refrigerated (insulated + compressor) semi-trailer", internalVolumeM3: 60.0, tareKg: 8500, maxPayloadKg: 22500, compatibleModes: ["ROAD"], notes: "thermo-king/carrier unit; ATP-certified for chilled/frozen distribution" },
  { code: "POULTRY_TRUCK", category: "ROAD_TRAILER", description: "Poultry (live-haul) ventilated trailer", internalVolumeM3: 70.0, tareKg: 8000, maxPayloadKg: 20000, compatibleModes: ["ROAD"], notes: "ventilated cages, drinking systems, hygiene washdown; animal-welfare regulated" },

  // ── Rail wagons (UIC classes in notes) ────────────────────────────────────
  { code: "COVERED_WAGON", category: "RAIL_WAGON", description: "Covered goods wagon (UIC Gbs class)", internalVolumeM3: 100.0, tareKg: 22000, maxPayloadKg: 58000, compatibleModes: ["RAIL"], notes: "UIC Gbs — weather-tight van, sliding side doors; palletized bagged cargo" },
  { code: "OPEN_WAGON", category: "RAIL_WAGON", description: "Open high-sided wagon (UIC Eaos; Fal flat with fold-down walls)", internalVolumeM3: 62.0, tareKg: 20000, maxPayloadKg: 62500, compatibleModes: ["RAIL"], notes: "Eaos — 4-axle open, tipper discharge; Fal for heavy flat loads" },
  { code: "TANK_WAGON", category: "RAIL_WAGON", description: "Rail tank wagon (UIC Zacs class)", internalVolumeM3: 70.0, tareKg: 24000, maxPayloadKg: 60000, compatibleModes: ["RAIL"], notes: "Zacs — 4-axle tank car; RID/ADR tank code, bottom or top discharge" },
  { code: "FLAT_WAGON", category: "RAIL_WAGON", description: "Flat wagon with removable stakes/end walls (UIC RlmS class)", tareKg: 21000, maxPayloadKg: 62000, compatibleModes: ["RAIL"], notes: "RilmS — timber, steel, project cargo; container pockets on some variants" },

  // ── Air ULDs ──────────────────────────────────────────────────────────────
  { code: "LD3", category: "AIR_UDL", description: "LD3 lower-deck container (IATA contour 8/159)", internalVolumeM3: 4.3, tareKg: 90, maxPayloadKg: 1588, compatibleModes: ["AIR"], notes: "wide-body lower hold (AKE shape; see AKE for the IATA code spelling)" },
  { code: "AKE", category: "AIR_UDL", description: "AKE container — the IATA code for the LD3 lower-deck container", internalVolumeM3: 4.3, tareKg: 90, maxPayloadKg: 1588, compatibleModes: ["AIR"], notes: "same physical unit as LD3; carried under the IATA ULD code AKE" },
  { code: "LD6", category: "AIR_UDL", description: "LD6 lower-deck container (half of full-width pair)", internalVolumeM3: 6.9, tareKg: 135, maxPayloadKg: 3175, compatibleModes: ["AIR"], notes: "wide-body lower hold; pairs to full cross-section" },
  { code: "LD11", category: "AIR_UDL", description: "LD11 lower-deck container (A300/A310 wide-body)", internalVolumeM3: 7.2, tareKg: 145, maxPayloadKg: 3175, compatibleModes: ["AIR"], notes: "A300/A310 family lower deck" },
  { code: "PMC_PALLET", category: "AIR_UDL", description: "PMC (P6P) main-deck pallet, 96×125 inch with net", internalVolumeM3: 17.6, tareKg: 350, maxPayloadKg: 6804, compatibleModes: ["AIR"], notes: "main deck freighter positions (747F/777F); net restraint" },

  // ── Vessels ───────────────────────────────────────────────────────────────
  { code: "HANDYSIZE", category: "VESSEL", description: "Handysize dry bulk carrier (~30-35,000 DWT)", maxPayloadKg: 33000000, compatibleModes: ["SEA"], notes: "geared; flexible ports; ~30-35k DWT" },
  { code: "SUPRAMAX", category: "VESSEL", description: "Supramax dry bulk carrier (~50-60,000 DWT)", maxPayloadKg: 56000000, compatibleModes: ["SEA"], notes: "geared; bigger holds/grabs; ~50-60k DWT" },
  { code: "PANAMAX", category: "VESSEL", description: "Panamax bulk/container vessel (beam-limited, ~65-80,000 DWT)", maxPayloadKg: 76000000, compatibleModes: ["SEA"], notes: "Panama Canal beam limit 32.3 m historically; Neopanamax 49 m locks" },
  { code: "FEEDER", category: "VESSEL", description: "Feeder container vessel (300-3,000 TEU)", maxPayloadKg: 30000000, compatibleModes: ["SEA"], notes: "short-sea relay to/from hub ports; transshipment legs" },
  { code: "RORO_VESSEL", category: "VESSEL", description: "Ro-Ro vessel (PCTC / con-ro)", maxPayloadKg: 25000000, compatibleModes: ["SEA"], notes: "self-propelled units + trailers/mafi; hoistable/fix ramps" },
  { code: "BARGE_INLAND", category: "VESSEL", description: "Inland waterway barge (Rhine/Danube push-tow unit)", maxPayloadKg: 2200000, compatibleModes: ["INLAND_WATERWAY"], notes: "~1,500-2,200t per unit; pushed in convoys of 2-6" },

  // ── Gensets (reefer power off-vessel) ─────────────────────────────────────
  { code: "GENSET_DIESEL", category: "GENSET", description: "Clip-on diesel genset for refrigerated containers", tareKg: 500, compatibleModes: ["ROAD", "RAIL"], notes: "powers reefers on road/rail legs; NOT for sea legs — the vessel supplies reefer power" },
];

// ═══════════════════════════════════════════════════════════════════════════
// §13 Legacy spelling normalizer
// ═══════════════════════════════════════════════════════════════════════════

/** Legacy spellings → canonical codes (keys are case/punct-stripped upper-case). */
const EQUIPMENT_ALIASES: Record<string, string> = {
  // 20ft dry
  "20": "DRY_20", "20FT": "DRY_20", "20FTDC": "DRY_20", "DC20": "DRY_20", "TEU": "DRY_20", "STANDARD20": "DRY_20", "20FTDRY": "DRY_20", "20DRY": "DRY_20", "GP20": "DRY_20",
  // 40ft dry
  "40": "DRY_40", "40FT": "DRY_40", "40FTDC": "DRY_40", "DC40": "DRY_40", "FEU": "DRY_40", "STANDARD40": "DRY_40", "40FTDRY": "DRY_40", "40DRY": "DRY_40", "GP40": "DRY_40",
  // high cube
  "40HC": "DRY_40HC", "40HQ": "DRY_40HC", "40FTHC": "DRY_40HC", "40FTHIGHCUBE": "DRY_40HC", "40FTHCUBE": "DRY_40HC", "HC": "DRY_40HC", "HQ": "DRY_40HC", "HIGHCUBE": "DRY_40HC", "HIGHCUBE40": "DRY_40HC", "40HIGHCUBE": "DRY_40HC",
  // reefers
  "20RF": "REEFER_20", "RF20": "REEFER_20", "20FTREEFER": "REEFER_20", "20REEFER": "REEFER_20", "REEFER20": "REEFER_20", "20FTREEFERCONTAINER": "REEFER_20",
  "40RF": "REEFER_40", "RF40": "REEFER_40", "40FTREEFER": "REEFER_40", "40REEFER": "REEFER_40", "REEFER40": "REEFER_40", "RF": "REEFER_40", "REEFER": "REEFER_40", "40FTREEFERCONTAINER": "REEFER_40",
  // open top
  "20OT": "OPEN_TOP_20", "OT20": "OPEN_TOP_20", "20FTOPENTOP": "OPEN_TOP_20", "OPENTOP20": "OPEN_TOP_20", "20OPENTOP": "OPEN_TOP_20", "OT": "OPEN_TOP_20",
  "40OT": "OPEN_TOP_40", "OT40": "OPEN_TOP_40", "40FTOPENTOP": "OPEN_TOP_40", "OPENTOP40": "OPEN_TOP_40", "40OPENTOP": "OPEN_TOP_40",
  // flat racks (bare "flat rack" defaults to the 20ft variant)
  "FR": "FLAT_RACK_20", "FLATRACK": "FLAT_RACK_20", "20FR": "FLAT_RACK_20", "FR20": "FLAT_RACK_20", "20FTFLATRACK": "FLAT_RACK_20", "FLATRACK20": "FLAT_RACK_20", "20FLATRACK": "FLAT_RACK_20",
  "40FR": "FLAT_RACK_40", "FR40": "FLAT_RACK_40", "40FTFLATRACK": "FLAT_RACK_40", "FLATRACK40": "FLAT_RACK_40", "40FLATRACK": "FLAT_RACK_40",
  // tank
  "TANK": "TANK_20", "ISOTANK": "TANK_20", "TANK20": "TANK_20", "20TANK": "TANK_20", "20FTTANK": "TANK_20", "ISOTANKCONTAINER": "TANK_20", "TANKCONTAINER": "TANK_20",
  // ventilated
  "20VENT": "VENTILATED_20", "VENTILATED20": "VENTILATED_20", "20FTVENTILATED": "VENTILATED_20", "VENTILATED": "VENTILATED_20", "20VENTILATED": "VENTILATED_20",
  // chassis
  "CHASSIS": "CHASSIS_40", "CHASSIS20": "CHASSIS_20", "20CHASSIS": "CHASSIS_20", "20FTCHASSIS": "CHASSIS_20", "CHASSIS40": "CHASSIS_40", "40CHASSIS": "CHASSIS_40", "40FTCHASSIS": "CHASSIS_40", "CHASSIS45": "CHASSIS_45", "45CHASSIS": "CHASSIS_45", "45FTCHASSIS": "CHASSIS_45",
  // road trailers
  "CURTAINSIDER": "CURTAINSIDER", "CURTAINSIDE": "CURTAINSIDER", "TAUTLINER": "CURTAINSIDER", "TAUT": "CURTAINSIDER", "CURTAIN": "CURTAINSIDER",
  "BOXTRAILER": "BOX_TRAILER", "BOXVAN": "BOX_TRAILER", "DRYBOX": "BOX_TRAILER", "BOX": "BOX_TRAILER", "VANTRAILER": "BOX_TRAILER", "ENCLOSEDTRAILER": "BOX_TRAILER",
  "TILT": "TILT", "TILTTRAILER": "TILT", "CANVASTILT": "TILT",
  "FLATBED": "FLATBED", "FLATBEDTRAILER": "FLATBED", "PLATFORMTRAILER": "FLATBED",
  "LOWLOADER": "LOWLOADER", "LOWBED": "LOWLOADER", "LOWBOY": "LOWLOADER", "LOWLOADERTRAILER": "LOWLOADER",
  "TANKER": "TANKER_TRUCK", "TANKERTRUCK": "TANKER_TRUCK", "ROADTANKER": "TANKER_TRUCK", "TANKTRAILER": "TANKER_TRUCK",
  "REFRIGERATEDTRUCK": "REFRIGERATED_TRUCK", "REEFERTRUCK": "REFRIGERATED_TRUCK", "REFRIGERATEDTRAILER": "REFRIGERATED_TRUCK", "FRIGOTRUCK": "REFRIGERATED_TRUCK", "FRIGO": "REFRIGERATED_TRUCK",
  "POULTRYTRUCK": "POULTRY_TRUCK", "LIVEHAUL": "POULTRY_TRUCK", "POULTRYTRAILER": "POULTRY_TRUCK",
  // rail wagons (UIC classes)
  "GBS": "COVERED_WAGON", "COVEREDWAGON": "COVERED_WAGON", "BOXWAGON": "COVERED_WAGON", "VANWAGON": "COVERED_WAGON",
  "EAOS": "OPEN_WAGON", "OPENWAGON": "OPEN_WAGON", "FAL": "OPEN_WAGON", "GONDOLAWAGON": "OPEN_WAGON",
  "ZACS": "TANK_WAGON", "TANKWAGON": "TANK_WAGON", "RAILTANK": "TANK_WAGON", "TANKCAR": "TANK_WAGON",
  "RILMS": "FLAT_WAGON", "FLATWAGON": "FLAT_WAGON", "FLATCAR": "FLAT_WAGON", "RILM": "FLAT_WAGON",
  // air ULDs ("LD-3"-style spellings collapse to LD3 via punctuation stripping)
  "LD3": "LD3", "LD33": "LD3", "AKE": "AKE", "LD6": "LD6", "LD11": "LD11",
  "PMC": "PMC_PALLET", "PMCPALLET": "PMC_PALLET", "P6P": "PMC_PALLET", "MAINDECKPALLET": "PMC_PALLET", "AIRPALLET": "PMC_PALLET",
  // vessels
  "HANDYSIZE": "HANDYSIZE", "SUPRAMAX": "SUPRAMAX", "PANAMAX": "PANAMAX", "FEEDER": "FEEDER", "FEEDERVESSEL": "FEEDER",
  "ROROVESSEL": "RORO_VESSEL", "RORO": "RORO_VESSEL", "ROROSHIP": "RORO_VESSEL", "CONRO": "RORO_VESSEL", "PCTC": "RORO_VESSEL",
  "BARGE": "BARGE_INLAND", "BARGEINLAND": "BARGE_INLAND", "INLANDBARGE": "BARGE_INLAND", "RIVERBARGE": "BARGE_INLAND",
  // gensets
  "GENSET": "GENSET_DIESEL", "GENSETDIESEL": "GENSET_DIESEL", "CLIPONGENSET": "GENSET_DIESEL", "POWERPACK": "GENSET_DIESEL",

  // ── v21.4.4 FIX (acceptance screenshot 2026-12-02) — UI vocabularies ──────
  // Three UI vocabularies predate this canonical module and were never
  // registered as aliases, so legitimate selections were rejected by
  // server-side equipment/mode validation with INVALID_EQUIPMENT_FOR_MODE
  // (e.g. OCEAN + "REEFER" — a cold-chain reefer shipment!):
  //   1. buyer wizard (src/app/trades/new/page.tsx §3): 20DRY/40DRY/40HC/…
  //   2. buyer portal (src/components/portals/PortalContent.tsx Step 5):
  //      STANDARD/HC/REEFER/OPEN_TOP/FLAT_RACK/TANK/DRY_VAN/…
  //   3. legacy server map (validation/countries.ts MODE_EQUIPMENT_MAP):
  //      CONTAINER_20/CONTAINER_40REF/…
  // Keys are PUNCTUATION-FREE because normalizeEquipmentCode strips
  // [-_\s.]+ before the alias lookup ("CONTAINER_40REF" → "CONTAINER40REF").
  // reefer spellings (wizard "20REF/40REF", legacy "CONTAINER_*REF")
  "20REF": "REEFER_20", "40REF": "REEFER_40",
  "CONTAINER20REF": "REEFER_20", "CONTAINER40REF": "REEFER_40",
  // tank spellings (no 40ft ISO tank in the §13 catalogue — 20ft canonical)
  "20TK": "TANK_20", "40TK": "TANK_20",
  // dry container spellings (portal "STANDARD", legacy "CONTAINER_*")
  "STANDARD": "DRY_40", "CONTAINER": "DRY_40",
  "CONTAINER20": "DRY_20", "CONTAINER40": "DRY_40",
  "CONTAINER40HC": "DRY_40HC", "CONTAINER20HC": "DRY_40HC",
  // open top bare spelling (wizard 20OT/40OT already resolve)
  "OPENTOP": "OPEN_TOP_20",
  // air ULD spellings (wizard + portal) — "ULD_LD6" strips to "ULDLD6"
  "ULDAKE": "AKE", "ULDLD3": "LD3", "ULDLD6": "LD6", "ULDLD11": "LD11",
  "ULDPAG": "PMC_PALLET", "ULDPMC": "PMC_PALLET", "ULDPALLET": "PMC_PALLET",
  "ULDCONTAINER": "AKE", "LD7": "PMC_PALLET", "PAG": "PMC_PALLET",
  "BULKPALLET": "PMC_PALLET",
  // rail wagon spellings (wizard + portal; portal uses REEFER_WAGON order)
  "WAGONDRY": "COVERED_WAGON", "WAGONREEFER": "REEFER_40", "REEFERWAGON": "REEFER_40",
  "WAGONTANK": "TANK_WAGON", "BOXWAGON": "COVERED_WAGON",
  // road trailer spellings (wizard + portal)
  "TRAILERDRY": "BOX_TRAILER", "TRAILERREEFER": "REFRIGERATED_TRUCK",
  "TRAILERTANK": "TANKER_TRUCK", "TRAILERFLATBED": "FLATBED",
  "DRYVAN": "BOX_TRAILER",
};

const CANONICAL_CODES = new Set(EQUIPMENT_TYPES.map((t) => t.code));

/**
 * §13 — normalize a legacy equipment spelling to its canonical code.
 * Tolerant to case, hyphens, underscores, spaces, "ft"/"foot" tokens and
 * "UN"/"ISO" prefixes: "40FT HC", "high-cube", "iso_tank", "curtainside",
 * "tautliner", "Gbs", "Eaos" all resolve. Returns null when nothing matches.
 */
export function normalizeEquipmentCode(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  let t = String(raw).trim().toUpperCase();
  if (!t) return null;

  // 1) exact canonical code (case-insensitive)
  if (CANONICAL_CODES.has(t)) return t;

  // 2) strip "UN"/"ISO" prefixes and normalize punctuation
  t = t.replace(/^(UN|ISO)[- _]?/, "");
  const key = t.replace(/[-_\s.]+/g, "").replace(/(FOOT)/g, "FT");
  if (!key) return null;
  if (CANONICAL_CODES.has(key)) return key;

  // 3) alias table
  const aliased = EQUIPMENT_ALIASES[key];
  if (aliased && CANONICAL_CODES.has(aliased)) return aliased;

  // 4) retry alias lookup with trailing/leading "FT" removed ("40FTBOX" case family)
  const keyNoFt = key.replace(/(^FT|FT$)/g, "");
  if (keyNoFt && keyNoFt !== key) {
    if (CANONICAL_CODES.has(keyNoFt)) return keyNoFt;
    const aliasedNoFt = EQUIPMENT_ALIASES[keyNoFt];
    if (aliasedNoFt && CANONICAL_CODES.has(aliasedNoFt)) return aliasedNoFt;
  }
  return null;
}

/** Look up a canonical entry (by canonical or legacy spelling). */
export function getEquipmentByCode(raw: string | null | undefined): EquipmentTypeEntry | null {
  const code = normalizeEquipmentCode(raw);
  if (!code) return null;
  return EQUIPMENT_TYPES.find((t) => t.code === code) ?? null;
}

// ═══════════════════════════════════════════════════════════════════════════
// §13 Cargo → equipment matcher (deterministic)
// ═══════════════════════════════════════════════════════════════════════════

export interface CargoMatchInput {
  weightKg: number;
  volumeM3?: number;
  temperatureControlled?: boolean;
  isDangerousGoods?: boolean;
  /**
   * Liquid cargo flag (e.g. flammable liquid DG class 3) — drives the §13
   * "DG liquid → tank" rule. Canonical §13 field name; the legacy `liquid`
   * alias below is tolerated for older callers.
   */
  isLiquid?: boolean;
  /** Legacy alias of isLiquid (either spelling fires the tank rule). */
  liquid?: boolean;
}

export interface CargoMatchResult {
  recommendations: string[];
  rationale: string;
}

/**
 * §13 — deterministic cargo → equipment matcher. Rule order (each rule cites
 * the §13 line it implements):
 *   1. temperatureControlled → reefer container (20/40 by volume);
 *   2. dangerous goods + liquid → ISO tank (TANK_20);
 *   3. overweight per piece (> 26,580 kg — the heaviest box payload) →
 *      flat rack (+ open-top for tall pieces; lowloader for the road leg);
 *   4. volume > 67.7 m³ (a 40ft dry box) → DRY_40HC;
 *   5. otherwise DRY_20 with utilization = max(weight/payload,
 *      volume/volume) — scaled to multiple units / 40ft boxes when > 100%.
 */
export function matchEquipmentForCargo(cargo: CargoMatchInput): CargoMatchResult {
  const weightKg = Number(cargo.weightKg) || 0;
  const volumeM3 = cargo.volumeM3 != null ? Math.max(0, Number(cargo.volumeM3)) : null;

  // §13 rule 1 — temperature control → reefer equipment.
  if (cargo.temperatureControlled === true) {
    const use40 = volumeM3 != null && volumeM3 > 28.3;
    const code = use40 ? "REEFER_40" : "REEFER_20";
    const box = getEquipmentByCode(code);
    return {
      recommendations: [code, "GENSET_DIESEL"],
      rationale: `§13 temperature rule: temperature-controlled cargo → reefer container ${code} (internal volume ${box?.internalVolumeM3 ?? "?"} m³, payload up to ${box?.maxPayloadKg ?? "?"} kg)${use40 ? " chosen because cargo exceeds the 20ft reefer's 28.3 m³" : ""}; genset required for road/rail legs.`,
    };
  }

  // §13 rule 2 — DG liquid → ISO tank (isLiquid canonical, liquid alias).
  const liquidCargo = cargo.isLiquid === true || cargo.liquid === true;
  if (cargo.isDangerousGoods === true && liquidCargo) {
    return {
      recommendations: ["TANK_20"],
      rationale: "§13 dangerous-liquid rule: DG liquid cargo → 20ft ISO tank container (TANK_20, ~25 m³ working volume, 26,000 kg payload) with the applicable IMDG/ADR tank code.",
    };
  }

  // §13 rule 3 — overweight per piece → flat rack / open top.
  if (weightKg > 26_580) {
    return {
      recommendations: ["FLAT_RACK_20", "FLAT_RACK_40", "OPEN_TOP_40", "LOWLOADER"],
      rationale: `§13 overweight rule: ${weightKg} kg exceeds the heaviest container payload (26,580 kg) → flat racks (open-top for over-height pieces; road leg needs a LOWLOADER, and >44t gross requires heavy-haul permits).`,
    };
  }

  // §13 rule 4 — volume beyond a 40ft dry box → 40ft high cube.
  if (volumeM3 != null && volumeM3 > 67.7) {
    return {
      recommendations: ["DRY_40HC"],
      rationale: `§13 volume rule: ${volumeM3} m³ exceeds the 67.7 m³ of a 40ft dry box → 40ft high cube (DRY_40HC, 76.4 m³, ${weightKg} kg payload check: ≤ 26,460 kg).`,
    };
  }

  // §13 rule 5 — DRY_20 utilization calculation (util = max(weight/payload,
  // volume/volume)), scaled to the minimal unit count across 20/40/40HC.
  const dry20 = getEquipmentByCode("DRY_20");
  const dry40 = getEquipmentByCode("DRY_40");
  const dry40hc = getEquipmentByCode("DRY_40HC");
  const util20 = Math.max(weightKg / (dry20?.maxPayloadKg ?? 28_200), volumeM3 != null ? volumeM3 / (dry20?.internalVolumeM3 ?? 33.2) : 0);

  if (util20 <= 1) {
    return {
      recommendations: ["DRY_20"],
      rationale: `§13 utilization rule: DRY_20 utilization ${(Math.round(util20 * 1000) / 10).toFixed(1)}% = max(weight ${(Math.round((weightKg / (dry20?.maxPayloadKg ?? 28_200)) * 1000) / 10).toFixed(1)}%, volume ${(volumeM3 != null ? (Math.round((volumeM3 / (dry20?.internalVolumeM3 ?? 33.2)) * 1000) / 10).toFixed(1) : "0.0")}%) — a single 20ft dry box carries the consignment.`,
    };
  }

  // Multi-unit planning: pick the minimal-count configuration across the dry
  // box family, tie-broken by best fill (utilization) then larger box.
  const candidates = [dry20, dry40, dry40hc].filter((t): t is EquipmentTypeEntry => t != null).map((t) => {
    const units = Math.max(1, Math.ceil(Math.max(weightKg / (t.maxPayloadKg ?? 1), volumeM3 != null ? volumeM3 / (t.internalVolumeM3 ?? 1) : 0)));
    const fill = Math.max(weightKg / (units * (t.maxPayloadKg ?? 1)), volumeM3 != null ? volumeM3 / (units * (t.internalVolumeM3 ?? 1)) : 0);
    return { entry: t, units, fill: Math.min(1, fill) };
  });
  candidates.sort((a, b) => {
    if (a.units !== b.units) return a.units - b.units;
    if (Math.abs(b.fill - a.fill) > 0.001) return b.fill - a.fill;
    return (b.entry.internalVolumeM3 ?? 0) - (a.entry.internalVolumeM3 ?? 0);
  });
  const best = candidates[0];
  return {
    recommendations: [best.entry.code],
    rationale: `§13 utilization rule: DRY_20 utilization ${(Math.round(util20 * 1000) / 10).toFixed(1)}% > 100% — the consignment needs ${best.units} × ${best.entry.code} (fill ${(Math.round(best.fill * 1000) / 10).toFixed(1)}%) as the minimal-unit configuration across the dry-box family.`,
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// §13 Equipment × mode validation
// ═══════════════════════════════════════════════════════════════════════════

export interface EquipmentModeValidation {
  ok: boolean;
  reason?: string;
}

/**
 * §13 — Ro-Ro rolling cargo units (wizard + portal vocabularies). These are
 * not carrier equipment in the catalogue sense — they are the cargo itself
 * (or a terminal roll-trailer) driven/towed aboard a RoRo vessel, whose §8
 * physical mode is SEA. Keys are punctuation-free (see normalizeEquipmentCode).
 */
export const RORO_CARGO_UNITS: ReadonlySet<string> = new Set([
  "VEHICLE", "HEAVYMACHINERY", "TRAILER", "ROLLINGSTOCK",
  "BREAKBULKROLLABLE", "MAFITRAILER", "ROLLTRAILER", "MAFI", "VEHICLEDECK",
]);

/**
 * §13 — mode-agnostic cargo descriptors. "BULK"/"BREAKBULK" describe a
 * loading method, not a piece of equipment; the actual carrier (bulk vessel,
 * tipper truck, hopper wagon, aircraft hold) is mode-specific and selected
 * at booking. Valid under every physical mode.
 */
export const MODE_AGNOSTIC_CARGO: ReadonlySet<string> = new Set([
  "BULK", "BREAKBULK", "LOOSECARGO",
]);

/** Punctuation-stripped upper-case key — the alias-table lookup form. */
function equipmentKey(raw: string): string {
  return String(raw).trim().toUpperCase().replace(/^(UN|ISO)[- _]?/, "").replace(/[-_\s.]+/g, "");
}

/** §8 legacy movement-pattern spellings that conflate physical modes. */
function isMultimodalSpelling(modeUpper: string): boolean {
  return modeUpper === "MULTIMODAL" || modeUpper === "MULTI_MODAL" || modeUpper === "INTERMODAL";
}

/**
 * §13 — validate that an equipment code can operate under a transport mode.
 * Mode accepts the §8 spellings and their aliases via normalizeMode
 * (OCEAN→SEA, TRUCK→ROAD, BARGE→INLAND_WATERWAY …).
 *
 * v21.4.4 additions (acceptance fix 2026-12-02):
 *   • MULTIMODAL/INTERMODAL are movement patterns, not physical modes — a
 *     catalogue entry is accepted when it can operate under ANY leg of the
 *     chain (the wizard's multimodal list is container family, which is
 *     SEA/RAIL/ROAD/IW compatible).
 *   • RoRo rolling units (vehicle, machinery, roll-trailer…) are accepted
 *     under SEA — they are the cargo towed aboard a RoRo vessel.
 *   • BULK/BREAKBULK descriptors are accepted under every mode (loading
 *     method, not equipment).
 * Unknown equipment codes are still REJECTED — this fix adds legitimate
 * spellings, it does not weaken the gate.
 */
export function validateEquipmentForMode(code: string, mode: string): EquipmentModeValidation {
  const entry = getEquipmentByCode(code);
  const modeUpper = String(mode ?? "").trim().toUpperCase();

  // §8 conflated movement-pattern values — decompose to any constituent leg.
  if (isMultimodalSpelling(modeUpper)) {
    if (entry) return { ok: true };
    const key = equipmentKey(code);
    if (RORO_CARGO_UNITS.has(key) || MODE_AGNOSTIC_CARGO.has(key)) return { ok: true };
    return { ok: false, reason: `unknown equipment code: "${code}"` };
  }

  const physicalMode = normalizeMode(mode);
  if (!physicalMode) {
    return { ok: false, reason: `unknown or conflated transport mode: "${mode}" (use ROAD | SEA | AIR | RAIL | INLAND_WATERWAY)` };
  }

  if (entry) {
    if (entry.compatibleModes.includes(physicalMode)) {
      return { ok: true };
    }
    return {
      ok: false,
      reason: `${entry.code} (${entry.category}) operates under ${entry.compatibleModes.join(" + ")} — not ${physicalMode}`,
    };
  }

  // Not a catalogue entry — resolve the rolling-unit / bulk overlays.
  const key = equipmentKey(code);
  if (RORO_CARGO_UNITS.has(key)) {
    if (physicalMode === "SEA") return { ok: true };
    return {
      ok: false,
      reason: `RoRo rolling unit "${code}" moves under SEA (roll-on/roll-off) — not ${physicalMode}`,
    };
  }
  if (MODE_AGNOSTIC_CARGO.has(key)) {
    return { ok: true };
  }
  return { ok: false, reason: `unknown equipment code: "${code}"` };
}
