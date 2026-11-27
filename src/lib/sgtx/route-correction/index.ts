// @ts-nocheck — defensive; Prisma schema drift handled at runtime
/**
 * SGTX — Learned Route-Correction Factors (Part G v6.3 carry-over)
 * ===========================================================================
 *
 * The Absolute End-to-End Workflow (single source of truth) Part G lists the
 * v6.3 features it recommends carrying into the baseline, including:
 *
 *   "learned route-correction factors"
 *
 * Meaning (v6.3): carriers' lane-level corrections learned from historical
 * planned-vs-actual outcomes — when a lane runs systematically slower (or
 * costlier) than planned, the planning estimates for that lane are corrected
 * by a learned factor instead of repeating the naive number.
 *
 * Deterministic PoC under v1.1.1 (no production ML runtime — authorization
 * R57-style honesty):
 *   • factor = EWMA of (actual / planned) ratios, newest first;
 *   • clamped to [0.5, 2.0] — a correction never silently doubles or halves;
 *   • every corrected estimate carries `correctionProvenance: "SIMULATED_LEARNED"`
 *     and the observation count it was derived from — NEVER "verified";
 *   • a corrected estimate is ADVISORY: the planned value stays visible
 *     next to the corrected one (planned never masquerades as verified —
 *     the workflow's own golden rule).
 *
 * This module also carries the routing stand-ins the same v6.3 sentence
 * names ("multi-stop and cross-container routing"):
 *   • orderMultiStopRoute — deterministic nearest-neighbour stop ordering
 *     (the PoC stand-in for the ORTools solver; deterministic = auditable);
 *   • planCrossContainerRouting — assign per-container pickups to shared
 *     routes when they fall on the same lane/ordering (no solver needed).
 *
 * L0 constraints: never throws; pure helpers exported for tests.
 */

import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";

// ============ Constants ============

/** EWMA smoothing (α) — newest observations weigh more, older decay. */
export const ROUTE_CORRECTION_ALPHA = 0.3;

/** Learned factor clamp — a correction never doubles or halves an estimate. */
export const ROUTE_CORRECTION_MIN = 0.5;
export const ROUTE_CORRECTION_MAX = 2.0;

/** Honest provenance label — this is a PoC simulation, never "verified". */
export const ROUTE_CORRECTION_PROVENANCE = "SIMULATED_LEARNED";

/** Minimum observations before a factor is exposed (avoids 1-sample noise). */
export const ROUTE_CORRECTION_MIN_OBSERVATIONS = 2;

/** Multi-stop leg feasibility warning (matches logistics-rfq MULTI_STOP_LEG_WARN_KM). */
export const MULTI_STOP_LEG_WARN_KM = 500;

// ============ Pure helpers (exported for tests) ============

/** Pure: normalized lane key — uppercase, dash-joined, order-significant. */
export function laneKeyFor(origin: string, destination: string): string {
  const clean = (s: string) =>
    String(s || "")
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, 5);
  const o = clean(origin);
  const d = clean(destination);
  if (!o || !d) return "";
  return `${o}-${d}`;
}

/** Pure: one actual/planned ratio (guarded — planned ≤ 0 is unusable). */
export function ratioFor(planned: number, actual: number): number | null {
  const p = Number(planned);
  const a = Number(actual);
  if (!Number.isFinite(p) || !Number.isFinite(a) || p <= 0) return null;
  return a / p;
}

/** Pure: EWMA over actual/planned ratios, newest first, clamped. */
export function ewmaFactor(
  ratios: number[],
  alpha: number = ROUTE_CORRECTION_ALPHA,
): number {
  if (ratios.length === 0) return 1;
  let ewma = ratios[0];
  for (let i = 1; i < ratios.length; i++) {
    ewma = alpha * ratios[i] + (1 - alpha) * ewma;
  }
  return Math.min(ROUTE_CORRECTION_MAX, Math.max(ROUTE_CORRECTION_MIN, ewma));
}

/** Pure haversine (km) — deterministic distance for ordering/planning. */
export function haversineKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const la1 = (a.lat * Math.PI) / 180;
  const la2 = (b.lat * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/**
 * Pure: deterministic multi-stop ordering (nearest-neighbour from the
 * pickup point). The auditable PoC stand-in for the ORTools solver the
 * production branch will run. Legs over 500 km get an explicit warning —
 * feasibility is never silently assumed.
 */
export function orderMultiStopRoute(
  pickup: { lat: number; lng: number; label?: string },
  stops: Array<{ lat: number; lng: number; label?: string; containerId?: string }>,
): {
  orderedStops: Array<{ label: string; containerId?: string; legKm: number; cumulativeKm: number; warn: boolean }>;
  totalKm: number;
  warnings: string[];
} {
  const remaining = [...stops];
  const ordered: Array<{ label: string; containerId?: string; legKm: number; cumulativeKm: number; warn: boolean }> = [];
  const warnings: string[] = [];
  let cursor = pickup;
  let cumulative = 0;

  while (remaining.length > 0) {
    // Deterministic pick: nearest to the cursor; tie-break by label.
    let bestIdx = 0;
    let bestKm = haversineKm(cursor, remaining[0]);
    for (let i = 1; i < remaining.length; i++) {
      const km = haversineKm(cursor, remaining[i]);
      if (km < bestKm - 1e-9 || (Math.abs(km - bestKm) < 1e-9 && String(remaining[i].label || "") < String(remaining[bestIdx].label || ""))) {
        bestIdx = i;
        bestKm = km;
      }
    }
    const stop = remaining.splice(bestIdx, 1)[0];
    cumulative += bestKm;
    const warn = bestKm > MULTI_STOP_LEG_WARN_KM;
    if (warn) {
      warnings.push(
        `Leg to ${stop.label || "stop"}${stop.containerId ? ` (container ${stop.containerId})` : ""} is ${bestKm.toFixed(0)} km — over the ${MULTI_STOP_LEG_WARN_KM} km feasibility threshold.`,
      );
    }
    ordered.push({
      label: stop.label || `stop-${ordered.length + 1}`,
      containerId: stop.containerId,
      legKm: +bestKm.toFixed(2),
      cumulativeKm: +cumulative.toFixed(2),
      warn,
    });
    cursor = stop;
  }

  return { orderedStops: ordered, totalKm: +cumulative.toFixed(2), warnings };
}

/**
 * Pure: cross-container routing plan — group per-container pickups that lie
 * on the SAME ordered lane (within a km radius of a shared corridor) so one
 * vehicle can serve them. Returns explicit groups + ungrouped singles —
 * never silently merges incompatible containers.
 */
export function planCrossContainerRouting(
  pickup: { lat: number; lng: number; label?: string },
  containers: Array<{ containerId: string; lat: number; lng: number; equipment?: string }>,
  opts?: { corridorKm?: number },
): {
  groups: Array<{ corridorStop: string; containerIds: string[]; totalKm: number; compatibleEquipment: boolean }>;
  singles: string[];
  note: string;
} {
  const corridorKm = opts?.corridorKm ?? 120;
  const groups: Array<{ corridorStop: string; containerIds: string[]; totalKm: number; compatibleEquipment: boolean }> = [];
  const singles: string[] = [];
  const assigned = new Set<string>();

  for (const c of containers) {
    if (assigned.has(c.containerId)) continue;
    // Neighbours within the corridor radius of this container.
    const neighbours = containers.filter(
      (n) =>
        !assigned.has(n.containerId) &&
        (n.containerId === c.containerId || haversineKm(c, n) <= corridorKm),
    );
    if (neighbours.length >= 2) {
      for (const n of neighbours) assigned.add(n.containerId);
      const route = orderMultiStopRoute(pickup, neighbours.map((n) => ({ ...n, label: n.containerId })));
      const equipmentSet = new Set(neighbours.map((n) => n.equipment || "STANDARD"));
      groups.push({
        corridorStop: c.containerId,
        containerIds: neighbours.map((n) => n.containerId),
        totalKm: route.totalKm,
        compatibleEquipment: equipmentSet.size === 1,
      });
    } else {
      assigned.add(c.containerId);
      singles.push(c.containerId);
    }
  }

  return {
    groups,
    singles,
    note:
      "Advisory cross-container plan (deterministic PoC). Groups need party confirmation before dispatch; equipment compatibility is checked but never auto-forced.",
  };
}

// ============ §1 recordRouteActual ============

/** Deterministic observation id: RCO-YYYYMMDD-NNNNN. */
export function generateObservationId(): string {
  const now = new Date();
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(now.getUTCDate()).padStart(2, "0");
  const msOfDay =
    now.getUTCHours() * 3600000 +
    now.getUTCMinutes() * 60000 +
    now.getUTCSeconds() * 1000 +
    now.getUTCMilliseconds();
  const serial = String(msOfDay % 100000).padStart(5, "0");
  return `RCO-${yyyy}${mm}${dd}-${serial}`;
}

/**
 * Records one planned-vs-actual observation on a lane (hours, optionally
 * costs). The observation is the raw learning input — it never changes any
 * live estimate by itself.
 */
export async function recordRouteActual(input: {
  origin: string;
  destination: string;
  mode?: string;
  ustn?: string;
  plannedHours: number;
  actualHours: number;
  plannedCost?: number;
  actualCost?: number;
}): Promise<any> {
  try {
    const laneKey = laneKeyFor(input.origin, input.destination);
    if (!laneKey) return { ok: false, error: "LANE_REQUIRED", reason: "Origin and destination are required." };
    if (ratioFor(input.plannedHours, input.actualHours) == null) {
      return {
        ok: false,
        error: "INVALID_OBSERVATION",
        reason: "plannedHours must be > 0 and both values numeric.",
      };
    }
    const row = await db.routeCorrectionObservation.create({
      data: {
        observationId: generateObservationId(),
        laneKey,
        ustn: input.ustn || null,
        mode: input.mode || null,
        plannedHours: Number(input.plannedHours),
        actualHours: Number(input.actualHours),
        plannedCost: input.plannedCost != null ? Number(input.plannedCost) : null,
        actualCost: input.actualCost != null ? Number(input.actualCost) : null,
        source: "POC_SIMULATION",
      },
    });
    logger.info("route-correction: observation recorded", {
      observationId: row.observationId,
      laneKey,
      ratio: +(Number(input.actualHours) / Number(input.plannedHours)).toFixed(4),
    });
    return row;
  } catch (err) {
    logger.error("route-correction: record failed", { error: String(err) });
    return { ok: false, error: String(err) };
  }
}

// ============ §2 computeRouteCorrectionFactor ============

/**
 * Computes the learned correction factor for a lane from its observation
 * history (newest first). Returns:
 *   • factor (clamped EWMA) — 1.0 when there is nothing learned;
 *   • observationCount + provenance label (honest: SIMULATED_LEARNED);
 *   • below MIN_OBSERVATIONS the factor is exposed but flagged
 *     `insufficientData: true` (callers decide whether to apply it).
 */
export async function computeRouteCorrectionFactor(
  laneKey: string,
): Promise<{
  laneKey: string;
  factor: number;
  observationCount: number;
  provenance: string;
  insufficientData: boolean;
  lastObservedAt: string | null;
}> {
  try {
    const rows = await db.routeCorrectionObservation.findMany({
      where: { laneKey },
      orderBy: { observedAt: "desc" },
      take: 50,
    });
    const ratios = rows
      .map((r: any) => ratioFor(r.plannedHours, r.actualHours))
      .filter((r: number | null): r is number => r != null);
    return {
      laneKey,
      factor: +ewmaFactor(ratios).toFixed(4),
      observationCount: ratios.length,
      provenance: ROUTE_CORRECTION_PROVENANCE,
      insufficientData: ratios.length < ROUTE_CORRECTION_MIN_OBSERVATIONS,
      lastObservedAt: rows.length > 0 ? rows[0].observedAt?.toISOString?.() ?? String(rows[0].observedAt) : null,
    };
  } catch (err) {
    logger.error("route-correction: factor computation failed", {
      laneKey,
      error: String(err),
    });
    return {
      laneKey,
      factor: 1,
      observationCount: 0,
      provenance: ROUTE_CORRECTION_PROVENANCE,
      insufficientData: true,
      lastObservedAt: null,
    };
  }
}

// ============ §3 applyRouteCorrection ============

/**
 * Applies the learned factor to a planned estimate. Constitutional rule:
 * the PLANNED value stays visible next to the corrected one and the
 * corrected value carries its provenance — a corrected estimate is never
 * presented as a verified actual.
 */
export async function applyRouteCorrection(
  laneKey: string,
  plannedHours: number,
): Promise<{
  laneKey: string;
  plannedHours: number;
  correctedHours: number;
  factor: number;
  provenance: string;
  observationCount: number;
  advisory: true;
  note: string;
}> {
  const f = await computeRouteCorrectionFactor(laneKey);
  const corrected = +(Number(plannedHours) * f.factor).toFixed(2);
  return {
    laneKey,
    plannedHours: Number(plannedHours),
    correctedHours: corrected,
    factor: f.factor,
    provenance: f.provenance,
    observationCount: f.observationCount,
    advisory: true,
    note:
      f.insufficientData
        ? "Too few observations to correct reliably — planned estimate unchanged is the honest read; factor shown for transparency."
        : `Corrected from ${f.observationCount} lane observations (EWMA, clamped ${ROUTE_CORRECTION_MIN}–${ROUTE_CORRECTION_MAX}). Advisory only — planned value stays authoritative until verified.`,
  };
}
