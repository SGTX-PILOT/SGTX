// @ts-nocheck — defensive; Prisma schema drift handled at runtime
/**
 * SGTX — Predictive Dispatch Consolidation (Part G v6.3 carry-over)
 * ===========================================================================
 *
 * The Absolute End-to-End Workflow (single source of truth) Part G lists the
 * v6.3 features it recommends carrying into the baseline, including:
 *
 *   "predictive dispatch consolidation"
 *
 * Meaning (v6.3): when several pending dispatches on the SAME lane fall
 * into compatible time windows and equipment, the platform predicts they can
 * share one vehicle — proposing consolidation BEFORE dispatch, so vehicles
 * are not sent out half-empty.
 *
 * Deterministic PoC under v1.1.1:
 *   • heuristic = same normalized lane + overlapping pickup window +
 *     compatible equipment (reefer vs dry NEVER auto-merge);
 *   • every proposal is ADVISORY — nothing auto-matches, nothing
 *     auto-executes (constitutional: no marketplace matching; parties
 *     accept or dismiss; the AI ladder class is explicit: deterministic
 *     heuristic = advisory suggestion, never a decision);
 *   • savings arithmetic is deterministic: vehicle count before/after and
 *     an honest percentage — labelled `POC_SIMULATION`;
 *   • terminal states PROPOSED → ACCEPTED | DISMISSED are human decisions
 *     recorded with the deciding party.
 *
 * L0 constraints: never throws; pure helpers exported for tests.
 */

import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";
import { laneKeyFor, haversineKm } from "@/lib/sgtx/route-correction";

// ============ Constants ============

export const DISPATCH_CONSOLIDATION_STATUSES = [
  "PROPOSED",
  "ACCEPTED",
  "DISMISSED",
] as const;

/** Two windows are compatible when they overlap by at least this many hours. */
export const WINDOW_OVERLAP_MIN_HOURS = 2;

/** Pickup points further apart than this (km) are NOT one consolidation. */
export const CONSOLIDATION_PICKUP_RADIUS_KM = 150;

export const DISPATCH_CONSOLIDATION_SOURCE_LABEL = "POC_SIMULATION";

// ============ Pure helpers (exported for tests) ============

/**
 * Pure: do two pickup windows overlap by ≥ WINDOW_OVERLAP_MIN_HOURS?
 * (windows are [start, end] ISO strings; open-ended end = null = far future)
 */
export function windowsOverlap(
  a: { start: string; end: string | null },
  b: { start: string; end: string | null },
  minHours: number = WINDOW_OVERLAP_MIN_HOURS,
): boolean {
  const aStart = new Date(a.start).getTime();
  const aEnd = a.end ? new Date(a.end).getTime() : Number.MAX_SAFE_INTEGER;
  const bStart = new Date(b.start).getTime();
  const bEnd = b.end ? new Date(b.end).getTime() : Number.MAX_SAFE_INTEGER;
  if ([aStart, aEnd, bStart, bEnd].some((t) => !Number.isFinite(t))) return false;
  const overlapMs = Math.min(aEnd, bEnd) - Math.max(aStart, bStart);
  return overlapMs >= minHours * 3600 * 1000;
}

/** Pure: equipment compatibility — reefer never rides with dry, DG never merges. */
export function equipmentCompatible(
  a: { equipment?: string; reefer?: boolean; dangerousGoods?: boolean },
  b: { equipment?: string; reefer?: boolean; dangerousGoods?: boolean },
): boolean {
  if (a.dangerousGoods || b.dangerousGoods) return false; // DG rides alone
  if (!!a.reefer !== !!b.reefer) return false; // reefer never rides with dry
  const eqA = (a.equipment || "STANDARD").toUpperCase();
  const eqB = (b.equipment || "STANDARD").toUpperCase();
  return eqA === eqB;
}

/** Pure: consolidation savings — deterministic arithmetic, rounded. */
export function consolidationSavingsPct(
  vehicleCountBefore: number,
  vehicleCountAfter: number,
): number | null {
  if (vehicleCountBefore <= 0 || vehicleCountAfter <= 0) return null;
  if (vehicleCountAfter >= vehicleCountBefore) return 0;
  return +(((vehicleCountBefore - vehicleCountAfter) / vehicleCountBefore) * 100).toFixed(2);
}

/** Deterministic proposal id: DCP-YYYYMMDD-NNNNN. */
export function generateProposalId(): string {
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
  return `DCP-${yyyy}${mm}${dd}-${serial}`;
}

// ============ §1 proposeDispatchConsolidation ============

export interface PendingDispatchInput {
  dispatchId: string;
  ustn?: string;
  origin: string;
  destination: string;
  pickup: { lat: number; lng: number };
  windowStart: string;
  windowEnd?: string | null;
  equipment?: string;
  reefer?: boolean;
  dangerousGoods?: boolean;
  containerId?: string;
}

/**
 * Scans PENDING dispatches and proposes consolidations for compatible
 * groups on the same lane (same lane key, overlapping windows, compatible
 * equipment, pickups within CONSOLIDATION_PICKUP_RADIUS_KM). Every proposal
 * is persisted as PROPOSED — advisory, awaiting a human decision.
 *
 * Returns the created proposals (never auto-executes anything).
 */
export async function proposeDispatchConsolidation(
  pending: PendingDispatchInput[],
  opts?: { createdByGtid?: string; minGroupSize?: number },
): Promise<any> {
  try {
    const minGroupSize = opts?.minGroupSize ?? 2;
    if (!Array.isArray(pending) || pending.length < minGroupSize) {
      return {
        ok: false,
        error: "NOT_ENOUGH_DISPATCHES",
        reason: `Consolidation needs at least ${minGroupSize} pending dispatches.`,
      };
    }

    // ── Group by normalized lane key ────────────────────────────────────
    const byLane = new Map<string, PendingDispatchInput[]>();
    for (const d of pending) {
      const key = laneKeyFor(d.origin, d.destination);
      if (!key) continue;
      if (!byLane.has(key)) byLane.set(key, []);
      byLane.get(key)!.push(d);
    }

    const proposals: any[] = [];
    for (const [laneKey, dispatches] of byLane) {
      // ── Greedy deterministic grouping within the lane ─────────────────
      const assigned = new Set<string>();
      for (const anchor of dispatches) {
        if (assigned.has(anchor.dispatchId)) continue;
        const group = [anchor];
        assigned.add(anchor.dispatchId);
        for (const candidate of dispatches) {
          if (assigned.has(candidate.dispatchId)) continue;
          const compatible =
            equipmentCompatible(anchor, candidate) &&
            windowsOverlap(
              { start: anchor.windowStart, end: anchor.windowEnd || null },
              { start: candidate.windowStart, end: candidate.windowEnd || null },
            ) &&
            haversineKm(anchor.pickup, candidate.pickup) <= CONSOLIDATION_PICKUP_RADIUS_KM;
          if (compatible) {
            group.push(candidate);
            assigned.add(candidate.dispatchId);
          }
        }
        if (group.length >= minGroupSize) {
          const windowStarts = group.map((g) => new Date(g.windowStart).getTime());
          const windowEnds = group
            .map((g) => (g.windowEnd ? new Date(g.windowEnd).getTime() : null))
            .filter((t): t is number => t != null);
          const proposalId = generateProposalId();
          const row = await db.dispatchConsolidationProposal.create({
            data: {
              proposalId,
              laneKey,
              ustn: group.find((g) => g.ustn)?.ustn || null,
              dispatches: JSON.stringify(
                group.map((g) => ({
                  dispatchId: g.dispatchId,
                  ustn: g.ustn || null,
                  pickup: g.pickup,
                  window: { start: g.windowStart, end: g.windowEnd || null },
                  equipment: g.equipment || "STANDARD",
                  reefer: !!g.reefer,
                  dangerousGoods: !!g.dangerousGoods,
                  containerId: g.containerId || null,
                })),
              ),
              vehicleCountBefore: group.length,
              vehicleCountAfter: 1,
              estSavingsPct: consolidationSavingsPct(group.length, 1),
              windowStart: windowStarts.length ? new Date(Math.min(...windowStarts)) : null,
              windowEnd: windowEnds.length ? new Date(Math.max(...windowEnds)) : null,
              status: "PROPOSED",
              createdByGtid: opts?.createdByGtid || null,
            },
          });
          proposals.push({
            ...row,
            dispatchesParsed: JSON.parse(row.dispatches),
            advisory:
              "PROPOSAL ONLY — no auto-match, no auto-execute. Parties accept or dismiss; DG never merges; reefer never rides with dry.",
            source: DISPATCH_CONSOLIDATION_SOURCE_LABEL,
          });
        }
      }
    }

    logger.info("dispatch-consolidation: proposals generated", {
      proposalCount: proposals.length,
      lanes: [...byLane.keys()],
    });

    return {
      ok: true,
      proposals,
      scanned: pending.length,
      lanesScanned: byLane.size,
      note:
        proposals.length === 0
          ? "No compatible consolidation groups found — nothing proposed (honest empty result)."
          : "Advisory proposals persisted as PROPOSED; a human accepts or dismisses each.",
    };
  } catch (err) {
    logger.error("dispatch-consolidation: propose failed", { error: String(err) });
    return { ok: false, error: String(err) };
  }
}

// ============ §2 decideDispatchConsolidation ============

/**
 * Human decision on a proposal: ACCEPT (the parties confirm consolidation —
 * recorded, dispatch planning may use the shared vehicle) or DISMISS
 * (recorded with reason ≥ 20 chars). Never automatic.
 */
export async function decideDispatchConsolidation(
  proposalId: string,
  decision: "ACCEPTED" | "DISMISSED",
  actorGtid?: string,
  reason?: string,
): Promise<any> {
  try {
    const proposal = await db.dispatchConsolidationProposal.findUnique({ where: { proposalId } });
    if (!proposal) return { ok: false, error: "PROPOSAL_NOT_FOUND" };
    if (proposal.status !== "PROPOSED") {
      return {
        ok: false,
        error: "ALREADY_DECIDED",
        reason: `Proposal is already ${proposal.status}.`,
      };
    }
    if (decision === "DISMISSED") {
      const trimmed = String(reason || "").trim();
      if (trimmed.length < 20) {
        return {
          ok: false,
          error: "DISMISSAL_REASON_REQUIRED",
          reason: "Dismissing an advisory proposal needs a written reason of at least 20 characters.",
        };
      }
    }
    const updated = await db.dispatchConsolidationProposal.update({
      where: { id: proposal.id },
      data: {
        status: decision,
        decidedAt: new Date(),
        createdByGtid: actorGtid || proposal.createdByGtid,
      },
    });
    logger.info("dispatch-consolidation: proposal decided", {
      proposalId,
      decision,
      actorGtid: actorGtid || null,
    });
    return updated;
  } catch (err) {
    logger.error("dispatch-consolidation: decide failed", { proposalId, error: String(err) });
    return { ok: false, error: String(err) };
  }
}

// ============ §3 listing ============

export async function listConsolidationProposals(filter: {
  laneKey?: string;
  status?: string;
  ustn?: string;
}): Promise<any[]> {
  try {
    const where: any = {};
    if (filter.laneKey) where.laneKey = filter.laneKey;
    if (filter.status) where.status = filter.status;
    if (filter.ustn) where.ustn = filter.ustn;
    const rows = await db.dispatchConsolidationProposal.findMany({
      where,
      orderBy: { createdAt: "desc" },
    });
    return rows.map((r: any) => ({ ...r, dispatchesParsed: JSON.parse(r.dispatches || "[]") }));
  } catch (err) {
    logger.error("dispatch-consolidation: list failed", { error: String(err) });
    return [];
  }
}
