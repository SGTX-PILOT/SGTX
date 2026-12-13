// @ts-nocheck
// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — MODE-SPECIFIC LOGISTICS DISRUPTIONS (Digital Twin §3.19 extension)
// ═══════════════════════════════════════════════════════════════════════════════
// The original LOGISTICS scenario supported only sea-oriented disruptions
// (port_closure, carrier_strike, weather) with a flat $350/day rerouting cost.
// Real trade desks must stress-test disruptions for EVERY transport mode.
//
// This module extends the LOGISTICS scenario with mode-specific disruption
// types + per-type cost multipliers, keyed to the 5 canonical physical modes
// from src/lib/sgtx/taxonomy/index.ts (ROAD, SEA, AIR, RAIL, INLAND_WATERWAY)
// plus the MULTIMODAL movement pattern.
//
// Cost multipliers are calibrated to 2026 real-world trade-desk practice:
//   - air disruptions cost more than sea (higher-value, time-critical cargo)
//   - airspace bans / canal blockages are catastrophic (full reroute required)
//   - border queues are cheaper than closures (delay, not full reroute)
//   - low-water on inland waterways forces partial-load → more trips
//   - transshipment failure is the multimodal-specific failure mode
//
// Advisory only — never blocks or executes trades.
// ═══════════════════════════════════════════════════════════════════════════════

export type PhysicalModeKey =
  | "SEA"
  | "AIR"
  | "ROAD"
  | "RAIL"
  | "INLAND_WATERWAY"
  | "MULTIMODAL";

export type LogisticsDisruptionType =
  // SEA
  | "port_closure"
  | "carrier_strike"
  | "canal_blockage"
  // AIR
  | "airport_closure"
  | "airspace_ban"
  | "grounding"
  // ROAD
  | "border_queue"
  | "truck_strike"
  | "road_blockage"
  // RAIL
  | "border_blockage"
  | "rail_strike"
  | "track_closure"
  // INLAND_WATERWAY
  | "lock_closure"
  | "river_blockage"
  | "low_water"
  // MULTIMODAL
  | "transshipment_failure"
  | "hub_congestion"
  // cross-mode
  | "weather";

/**
 * Which disruption types apply to each transport mode.
 * Used by the frontend scenario picker to constrain the disruptionType
 * dropdown based on the selected transportMode.
 */
export const DISRUPTION_BY_MODE: Record<PhysicalModeKey, LogisticsDisruptionType[]> = {
  SEA: ["port_closure", "carrier_strike", "canal_blockage", "weather"],
  AIR: ["airport_closure", "airspace_ban", "grounding", "weather"],
  ROAD: ["border_queue", "truck_strike", "road_blockage", "weather"],
  RAIL: ["border_blockage", "rail_strike", "track_closure", "weather"],
  INLAND_WATERWAY: ["lock_closure", "river_blockage", "low_water", "weather"],
  MULTIMODAL: ["transshipment_failure", "hub_congestion", "weather"],
};

/**
 * Cost multiplier vs the base $350/day rerouting cost in the LOGISTICS forecast.
 * 1.0 = same as a sea port closure; 2.5 = 2.5× more expensive per day.
 *
 * Calibration rationale (2026):
 *   port_closure      1.0  (baseline — sea port shut)
 *   carrier_strike    1.1  (vessel sailing skipped, rebook needed)
 *   canal_blockage    2.5  (Suez 2021: $400M/day global, full reroute via Cape)
 *   airport_closure   1.8  (air cargo is high-value/time-critical, alt hub scarce)
 *   airspace_ban      2.5  (complete reroute required, often no alt corridor)
 *   grounding         1.5  (fleet-wide safety grounding, capacity crunch)
 *   border_queue      0.6  (delay at crossing but not full reroute)
 *   truck_strike      1.2  (capacity shortage, spot-rate spike)
 *   road_blockage     0.8  (incident/landslide, local detour)
 *   border_blockage   0.9  (rail border crossing shut, queue forms)
 *   rail_strike       1.2  (network-wide, modal shift to road at premium)
 *   track_closure     1.0  (section shut, reroute via alt rail or road)
 *   lock_closure      0.8  (river lock shut, barge queue, partial reroute)
 *   river_blockage    1.0  (incident on waterway, barge stuck)
 *   low_water         1.3  (Rhine/Danube low water → partial load → more trips)
 *   transshipment_failure 1.4 (container missed connection at hub, wait for next)
 *   hub_congestion    1.1  (terminal congestion, slow handling)
 *   weather           1.0  (generic — varies by mode but baseline)
 */
export const DISRUPTION_COST_MULTIPLIER: Record<LogisticsDisruptionType, number> = {
  // SEA
  port_closure: 1.0,
  carrier_strike: 1.1,
  canal_blockage: 2.5,
  // AIR
  airport_closure: 1.8,
  airspace_ban: 2.5,
  grounding: 1.5,
  // ROAD
  border_queue: 0.6,
  truck_strike: 1.2,
  road_blockage: 0.8,
  // RAIL
  border_blockage: 0.9,
  rail_strike: 1.2,
  track_closure: 1.0,
  // INLAND_WATERWAY
  lock_closure: 0.8,
  river_blockage: 1.0,
  low_water: 1.3,
  // MULTIMODAL
  transshipment_failure: 1.4,
  hub_congestion: 1.1,
  // cross-mode
  weather: 1.0,
};

/**
 * The human-readable node label for each mode — what kind of infrastructure
 * node is disrupted (port / airport / border crossing / lock / terminal / hub).
 * Replaces the sea-only "port" parameter with a mode-aware "node" concept.
 */
export const NODE_LABEL_BY_MODE: Record<PhysicalModeKey, string> = {
  SEA: "Port",
  AIR: "Airport",
  ROAD: "Border Crossing",
  RAIL: "Rail Border Crossing",
  INLAND_WATERWAY: "Lock / River Port",
  MULTIMODAL: "Transshipment Hub",
};

/**
 * Base rerouting cost per day (USD). Multiplied by the disruption's cost
 * multiplier to get the mode + disruption-specific daily rerouting cost.
 */
export const BASE_REROUTING_COST_PER_DAY_USD = 350;

/**
 * Compute the mode + disruption-aware rerouting cost for a LOGISTICS scenario.
 * Falls back to the legacy flat $350/day if transportMode or disruptionType
 * is not recognized (backward compatibility with pre-existing simulations).
 */
export function computeLogisticsReroutingCost(
  transportMode: PhysicalModeKey | undefined,
  disruptionType: LogisticsDisruptionType | string | undefined,
  durationDays: number,
): { reroutingCostUsd: number; multiplier: number; recognized: boolean } {
  const duration = Math.max(durationDays, 0);
  if (
    transportMode &&
    disruptionType &&
    disruptionType in DISRUPTION_COST_MULTIPLIER
  ) {
    const multiplier = DISRUPTION_COST_MULTIPLIER[disruptionType as LogisticsDisruptionType];
    const cost = Math.round(duration * BASE_REROUTING_COST_PER_DAY_USD * multiplier);
    return { reroutingCostUsd: cost, multiplier, recognized: true };
  }
  // Legacy fallback — flat $350/day (the original LOGISTICS behaviour)
  return {
    reroutingCostUsd: duration * BASE_REROUTING_COST_PER_DAY_USD,
    multiplier: 1.0,
    recognized: false,
  };
}

/**
 * The full catalog of disruption types with labels + which mode they belong to.
 * Used by the frontend scenario picker to render the dropdown options grouped
 * by transport mode.
 */
export const DISRUPTION_CATALOG: Array<{
  type: LogisticsDisruptionType;
  label: string;
  mode: PhysicalModeKey;
  description: string;
}> = [
  // SEA
  { type: "port_closure", label: "Port Closure", mode: "SEA", description: "Sea port shut (labor dispute, strike, congestion)." },
  { type: "carrier_strike", label: "Carrier Strike", mode: "SEA", description: "Ocean carrier skips sailings / blank sailings." },
  { type: "canal_blockage", label: "Canal Blockage", mode: "SEA", description: "Suez / Panama Canal blocked (vessel grounding, attack)." },
  // AIR
  { type: "airport_closure", label: "Airport Closure", mode: "AIR", description: "Origin or destination airport shut." },
  { type: "airspace_ban", label: "Airspace Ban", mode: "AIR", description: "Airspace closed (conflict, NOTAM, sovereign ban)." },
  { type: "grounding", label: "Fleet Grounding", mode: "AIR", description: "Carrier fleet grounded (safety, regulator action)." },
  // ROAD
  { type: "border_queue", label: "Border Queue", mode: "ROAD", description: "Truck queue at border crossing (hours → days)." },
  { type: "truck_strike", label: "Truck Strike", mode: "ROAD", description: "Trucker strike / capacity shortage." },
  { type: "road_blockage", label: "Road Blockage", mode: "ROAD", description: "Road shut (landslide, accident, protest)." },
  // RAIL
  { type: "border_blockage", label: "Rail Border Blockage", mode: "RAIL", description: "Rail border crossing shut." },
  { type: "rail_strike", label: "Rail Strike", mode: "RAIL", description: "National rail network strike." },
  { type: "track_closure", label: "Track Closure", mode: "RAIL", description: "Rail section shut (maintenance, incident)." },
  // INLAND_WATERWAY
  { type: "lock_closure", label: "Lock Closure", mode: "INLAND_WATERWAY", description: "River lock shut (maintenance, incident)." },
  { type: "river_blockage", label: "River Blockage", mode: "INLAND_WATERWAY", description: "Waterway blocked (vessel grounding, debris)." },
  { type: "low_water", label: "Low Water", mode: "INLAND_WATERWAY", description: "Rhine/Danube low water → partial-load → more trips." },
  // MULTIMODAL
  { type: "transshipment_failure", label: "Transshipment Failure", mode: "MULTIMODAL", description: "Container missed connection at transshipment hub." },
  { type: "hub_congestion", label: "Hub Congestion", mode: "MULTIMODAL", description: "Terminal/hub congestion, slow handling." },
  // cross-mode
  { type: "weather", label: "Weather Event", mode: "SEA", description: "Severe weather (storm, fog, hurricane) — cross-mode." },
];
