// ═══════════════════════════════════════════════════════════════════════════
// SGTX — N10 EigenTrust-Lite Reputation Engine (Innovation Cycle 2, score 7.2)
// ═══════════════════════════════════════════════════════════════════════════
//
// R2 mechanism: post-trade portal ratings → trust vector that parameterizes
// quorum thresholds, credit limits and auction eligibility.
//
// Pipeline:
//   1. Portals cast `ReputationVote` rows after a trade reaches a
//      COMPLETE-eligible status (SETTLED | COMPLETED | DELIVERED).
//      One vote per (ustn, rater, ratee) — upsert on @@unique.
//   2. `computeEigenTrust` propagates the votes into a global trust vector
//      with the classic EigenTrust-lite iteration (deterministic, no
//      randomness anywhere):
//
//        c[j][i] = (rating − 3) / 2  ∈ [−1, 1]   (5→+1, 4→+0.5, 3→0,
//                                                  2→−0.5, 1→−1)
//        out[j]  = Σ_m |c[j][m]|      (rater j's out-volume; the L1 row
//                                      volume is used because signed row-sums
//                                      can cancel to ~0 and blow up the
//                                      division — documented choice)
//        t_{n+1}[i] = (1−α)·Σ_j (c[j][i] / out[j])·t_n[j] + α·p[i]
//        α = 0.15, L2-normalized every step, default 10 iterations
//
//      p is the pre-trust vector: uniform over tenants that CAST ≥ 3 votes
//      (participation-earned pre-trust — no pre-trust rows without voting
//      history). If no voter reaches the threshold, p is the zero vector and
//      t₀ is the uniform vector over all graph nodes (deterministic
//      cold-start; documented).
//
//   3. Final scores are rescaled to 0-100 via a deterministic affine map
//      anchored on the vector's min/max (min→0, max→100; constant vector →
//      all 50).
//
// PERSISTENCE NOTE (honest limitation): no new table was allowed for this
// feature, so the computed trust vector is NOT persisted in the database.
// It is recomputed on demand and cached in-process (module-level `CACHE`
// below with `computedAt` + `votesCount` staleness check). A cache entry is
// invalidated whenever a new vote lands; the next read/recompute rebuilds it.
// A dev-server restart simply clears the cache — scores are rebuilt from the
// vote table, which is the durable source of truth.
// ═══════════════════════════════════════════════════════════════════════════
import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";

// ─── Constants ─────────────────────────────────────────────────────────────

/** Roles under which a rating can be cast (per ReputationVote.role). */
export const REPUTATION_ROLES = [
  "COUNTERPARTY",
  "LOGISTICS",
  "FINANCIER",
  "LAB_QC",
  "CUSTOMS",
] as const;
export type ReputationRole = (typeof REPUTATION_ROLES)[number];

/**
 * Trade statuses eligible for post-trade rating. The Trade model's status
 * vocabulary documents INITIATED | QUOTED | NEGOTIATING | CONTRACT_SIGNED |
 * IN_EXECUTION | DELIVERED | SETTLED | DISPUTED | DISTRESSED (+ operational
 * variants in live data). A vote is only allowed once the trade has reached a
 * completion state; any status CONTAINING "SETTLED" (e.g. a future
 * "PARTIALLY_SETTLED" variant) is tolerated fail-soft.
 */
const ELIGIBLE_STATUSES = ["SETTLED", "COMPLETED", "DELIVERED"];

/** Damping/teleport factor α for the EigenTrust-lite iteration. */
const ALPHA = 0.15;

/** Minimum votes cast for a tenant to earn pre-trust mass. */
const PRETRUST_MIN_VOTES = 3;

/** Default + hard-bounded iteration count. */
const DEFAULT_ITERATIONS = 10;
const MAX_ITERATIONS = 100;

/** Leaderboard default size. */
const DEFAULT_LEADERBOARD_LIMIT = 20;

// ─── Types ─────────────────────────────────────────────────────────────────

export interface CastVoteInput {
  ustn: string;
  raterGtid: string;
  rateeGtid: string;
  role: string;
  rating: number;
  comment?: string | null;
}

export interface CastVoteResult {
  id: string;
  ustn: string;
  raterGtid: string;
  rateeGtid: string;
  role: string;
  rating: number;
  comment: string | null;
  createdAt: string;
  /** True when the (ustn, rater, ratee) triple already existed and was updated. */
  updatedExisting: boolean;
  /** Fail-soft advisory: true when the ratee is not a participant of the trade. */
  rateeNotParticipant: boolean;
  /** Association sources that linked the rater to the trade. */
  raterMatchedVia: string[];
}

export interface EigenTrustDiagnostics {
  iterations: number;
  votesCount: number;
  voters: number;
  convergence: number;
}

export interface EigenTrustResult {
  computedAt: string;
  iterations: number;
  votesCount: number;
  voters: number;
  convergence: number;
  /** Raw L2-normalized trust vector per tenant GTID (pre-rescale). */
  raw: Record<string, number>;
  /** Final global reputation scores rescaled to 0-100. */
  scores: Record<string, number>;
  diagnostics: EigenTrustDiagnostics;
}

export interface LeaderboardRow {
  rank: number;
  tenantGtid: string;
  tenantName: string;
  tenantType: string | null;
  score: number;
  votesReceived: number;
  avgRating: number | null;
  roleMix: Record<string, number>;
}

export interface ReputationVector {
  tenantGtid: string;
  tenantName: string;
  tenantType: string | null;
  globalScore: number | null;
  inTrustVector: boolean;
  asRater: {
    votesCast: number;
    avgRatingGiven: number | null;
    perRole: Record<string, { votes: number; avgRating: number | null }>;
  };
  asRatee: {
    votesReceived: number;
    avgRatingReceived: number | null;
    perRole: Record<string, { votes: number; avgRating: number | null }>;
  };
  recentVotes: Array<{
    direction: "GIVEN" | "RECEIVED";
    ustn: string;
    role: string;
    rating: number;
    comment: string | null;
    counterpartyGtid: string;
    counterpartyName: string | null;
    createdAt: string;
  }>;
}

export interface ReputationStats {
  votesCount: number;
  votingTenants: number;
  tenantsWithEligibleTrades: number;
  participationRate: number;
  avgRating: number | null;
  ratedTenants: number;
  roleMix: Record<string, number>;
  recomputeTimestamp: string | null;
  cacheFresh: boolean;
}

interface CachedVector {
  computedAt: string;
  votesCount: number;
  iterations: number;
  raw: Record<string, number>;
  scores: Record<string, number>;
  diagnostics: EigenTrustDiagnostics;
}

// ─── In-process cache (documented above — no DB persistence allowed) ────────

const CACHE: { vector: CachedVector | null } = { vector: null };

// ─── Helpers ───────────────────────────────────────────────────────────────

function isEligibleStatus(status: string): boolean {
  const s = (status || "").toUpperCase();
  if (ELIGIBLE_STATUSES.includes(s)) return true;
  return s.includes("SETTLED"); // fail-soft tolerance for operational variants
}

function clampIterations(iterations: number | undefined | null): number {
  const n = Number(iterations);
  if (!Number.isFinite(n) || Number.isNaN(n) || n <= 0) return DEFAULT_ITERATIONS;
  return Math.min(MAX_ITERATIONS, Math.max(1, Math.floor(n)));
}

function round2(x: number): number {
  return Math.round(x * 100) / 100;
}

function round4(x: number): number {
  return Math.round(x * 10000) / 10000;
}

// ─── Trade participant linkage (fail-soft) ──────────────────────────────────
//
// A rater must be a participant of the trade they are voting on. Direct
// participants are the buyer/seller tenants; the trade ecosystem links
// additional service parties through their own tables (customs brokers on
// the trade row, carriers via shipments, labs via lab tests, QC via
// inspections, financiers via financing bids, brokers via customs
// declarations, service providers via quotations, LSPs via the
// logisticsModeGtids JSON). Every association source below is fail-soft: a
// failing lookup logs a warning and contributes nothing, so buyer/seller
// voting still works if a sibling model evolves.

async function collectTradeParticipants(trade: {
  id: string;
  ustn: string;
  buyerGtid: string;
  sellerGtid: string;
  buyerCustomsBrokerGtid?: string | null;
  sellerCustomsBrokerGtid?: string | null;
  logisticsModeGtids?: string | null;
}): Promise<{ gtids: Set<string>; matchedVia: (g: string) => string[] }> {
  const sources = new Map<string, string[]>(); // gtid → matched via labels
  const add = (gtid: string | null | undefined, via: string) => {
    if (!gtid || typeof gtid !== "string") return;
    const list = sources.get(gtid) ?? [];
    if (!list.includes(via)) list.push(via);
    sources.set(gtid, list);
  };

  add(trade.buyerGtid, "buyer");
  add(trade.sellerGtid, "seller");
  add(trade.buyerCustomsBrokerGtid, "buyerCustomsBroker");
  add(trade.sellerCustomsBrokerGtid, "sellerCustomsBroker");

  // Mode B/C logistics provider assignment — JSON of
  // { serviceName: { gtids: [...], mode, status } }
  if (trade.logisticsModeGtids) {
    try {
      const parsed = JSON.parse(trade.logisticsModeGtids) as Record<
        string,
        { gtids?: string[] }
      >;
      for (const svc of Object.values(parsed)) {
        if (svc && Array.isArray(svc.gtids)) {
          for (const g of svc.gtids) add(g, "logisticsModeGtids");
        }
      }
    } catch {
      logger.warn("[reputation] logisticsModeGtids JSON unreadable — skipping", {
        ustn: trade.ustn,
      });
    }
  }

  // Associated tables (each guarded individually).
  try {
    const shipments = await db.shipment.findMany({
      where: { ustn: trade.ustn },
      select: { carrierGtid: true },
    });
    for (const s of shipments) add(s.carrierGtid, "shipmentCarriers");
  } catch (e: unknown) {
    logger.warn("[reputation] shipment lookup failed (fail-soft)", {
      ustn: trade.ustn,
      error: (e as Error)?.message,
    });
  }

  try {
    const labs = await db.labTest.findMany({
      where: { tradeId: trade.id },
      select: { labGtid: true },
    });
    for (const l of labs) add(l.labGtid, "labTests");
  } catch (e: unknown) {
    logger.warn("[reputation] labTest lookup failed (fail-soft)", {
      ustn: trade.ustn,
      error: (e as Error)?.message,
    });
  }

  try {
    const qcs = await db.qcInspection.findMany({
      where: { tradeId: trade.id },
      select: { qcGtid: true },
    });
    for (const q of qcs) add(q.qcGtid, "qcInspections");
  } catch (e: unknown) {
    logger.warn("[reputation] qcInspection lookup failed (fail-soft)", {
      ustn: trade.ustn,
      error: (e as Error)?.message,
    });
  }

  try {
    const bids = await db.financingBid.findMany({
      where: { request: { tradeId: trade.id } },
      select: { financierGtid: true },
    });
    for (const b of bids) add(b.financierGtid, "financingFinanciers");
  } catch (e: unknown) {
    logger.warn("[reputation] financingBid lookup failed (fail-soft)", {
      ustn: trade.ustn,
      error: (e as Error)?.message,
    });
  }

  try {
    const decls = await db.customsDeclaration.findMany({
      where: { tradeId: trade.id },
      select: { brokerGtid: true },
    });
    for (const d of decls) add(d.brokerGtid, "customsBrokers");
  } catch (e: unknown) {
    logger.warn("[reputation] customsDeclaration lookup failed (fail-soft)", {
      ustn: trade.ustn,
      error: (e as Error)?.message,
    });
  }

  try {
    const quotes = await db.serviceQuotation.findMany({
      where: { tradeId: trade.id },
      select: { providerGtid: true },
    });
    for (const q of quotes) add(q.providerGtid, "serviceProviders");
  } catch (e: unknown) {
    logger.warn("[reputation] serviceQuotation lookup failed (fail-soft)", {
      ustn: trade.ustn,
      error: (e as Error)?.message,
    });
  }

  return {
    gtids: new Set<string>(sources.keys()),
    matchedVia: (g: string) => sources.get(g) ?? [],
  };
}

// ─── castVote ───────────────────────────────────────────────────────────────

/**
 * Validate + persist a post-trade reputation vote (upsert on
 * @@unique([ustn, raterGtid, rateeGtid])).
 *
 * Validation: rating ∈ 1..5, ratee ≠ rater, rater is a PARTICIPANT of the
 * trade (buyer/seller/associated GTID — fail-soft linkage), trade is
 * COMPLETE-eligible (SETTLED | COMPLETED | DELIVERED | *SETTLED*).
 *
 * Throws Error with messages that `mapDomainError` maps to:
 *   404 — trade/tenant not found
 *   403 — rater is not a participant of the trade
 *   400 — trade not COMPLETE-eligible, self-rating, role/rating invalid
 */
export async function castVote(input: CastVoteInput): Promise<CastVoteResult> {
  const ustn = String(input.ustn || "").trim();
  const raterGtid = String(input.raterGtid || "").trim();
  const rateeGtid = String(input.rateeGtid || "").trim();
  const role = String(input.role || "").trim().toUpperCase();
  const rating = Number(input.rating);
  const comment = input.comment ? String(input.comment).slice(0, 500) : null;

  if (!ustn || !raterGtid || !rateeGtid || !role) {
    throw new Error("invalid state: ustn, raterGtid, rateeGtid and role are required");
  }
  if (!REPUTATION_ROLES.includes(role as ReputationRole)) {
    throw new Error(
      `invalid state: role must be one of ${REPUTATION_ROLES.join(" | ")} (got "${role}")`,
    );
  }
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new Error("invalid state: rating must be an integer between 1 and 5");
  }
  if (raterGtid === rateeGtid) {
    throw new Error(
      "invalid state: rater and ratee must be different tenants (self-rating rejected)",
    );
  }

  const trade = await db.trade.findUnique({
    where: { ustn },
    select: {
      id: true,
      ustn: true,
      buyerGtid: true,
      sellerGtid: true,
      status: true,
      buyerCustomsBrokerGtid: true,
      sellerCustomsBrokerGtid: true,
      logisticsModeGtids: true,
    },
  });
  if (!trade) {
    throw new Error(`Trade ${ustn} not found`);
  }

  // Complete-eligible gate — post-trade ratings only.
  if (!isEligibleStatus(trade.status)) {
    throw new Error(
      `invalid state: trade ${ustn} has status ${trade.status} — post-trade votes require a completed trade (SETTLED | COMPLETED | DELIVERED)`,
    );
  }

  // Rater must be a participant (buyer/seller/associated GTID — fail-soft).
  const participants = await collectTradeParticipants(trade);
  if (!participants.gtids.has(raterGtid)) {
    throw new Error(
      `not authorized: rater ${raterGtid} is not a participant of trade ${ustn} (buyer/seller or associated service party)`,
    );
  }
  const raterMatchedVia = participants.matchedVia(raterGtid);

  // Ratee must exist as a tenant; participation is fail-soft (advisory only).
  const rateeTenant = await db.tenant.findFirst({
    where: { gtid: rateeGtid },
    select: { gtid: true },
  });
  if (!rateeTenant) {
    throw new Error(`Tenant (ratee) ${rateeGtid} not found`);
  }
  const rateeNotParticipant = !participants.gtids.has(rateeGtid);

  const existing = await db.reputationVote.findUnique({
    where: { ustn_raterGtid_rateeGtid: { ustn, raterGtid, rateeGtid } },
    select: { id: true },
  });

  const vote = await db.reputationVote.upsert({
    where: { ustn_raterGtid_rateeGtid: { ustn, raterGtid, rateeGtid } },
    update: { role, rating, comment },
    create: { ustn, raterGtid, rateeGtid, role, rating, comment },
  });

  // New/changed votes invalidate the cached trust vector (recompute on demand).
  CACHE.vector = null;

  logger.info("[reputation] vote cast", {
    ustn,
    raterGtid,
    rateeGtid,
    role,
    rating,
    upsert: existing ? "UPDATE" : "CREATE",
  });

  return {
    id: vote.id,
    ustn: vote.ustn,
    raterGtid: vote.raterGtid,
    rateeGtid: vote.rateeGtid,
    role: vote.role,
    rating: vote.rating,
    comment: vote.comment,
    createdAt: new Date(vote.createdAt).toISOString(),
    updatedExisting: Boolean(existing),
    rateeNotParticipant,
    raterMatchedVia,
  };
}

// ─── computeEigenTrust ──────────────────────────────────────────────────────

/**
 * Classic EigenTrust-lite propagation over the ReputationVote graph.
 * Fully deterministic: node order = sorted GTIDs, vote order =
 * (createdAt asc, id asc), no randomness, no time-dependent terms in the
 * iteration itself.
 *
 * Normalized rating c[j][i] = (rating_j→i − 3)/2 ∈ [−1,1]; rater out-volume
 * out[j] = Σ_m |c[j][m]|; pre-trust p = uniform over voters casting ≥3 votes
 * (zero vector if none qualifies — t₀ then starts uniform over all nodes);
 * iteration t_{n+1}[i] = (1−α)·Σ_j (c[j][i]/out[j])·t_n[j] + α·p[i],
 * L2-normalized each step; final scores affinely rescaled to 0-100 from the
 * vector's min/max.
 */
export async function computeEigenTrust(
  iterations: number = DEFAULT_ITERATIONS,
): Promise<EigenTrustResult> {
  const iters = clampIterations(iterations);

  const votes = await db.reputationVote.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { raterGtid: true, rateeGtid: true, rating: true },
  });

  // Deterministic node universe: every rater + ratee, sorted by GTID.
  const nodeSet = new Set<string>();
  for (const v of votes) {
    nodeSet.add(v.raterGtid);
    nodeSet.add(v.rateeGtid);
  }
  const nodes = Array.from(nodeSet).sort();
  const n = nodes.length;
  const idx = new Map(nodes.map((g, i) => [g, i]));

  // Signed local trust matrix c[j][i] = normalized rating j gave i.
  const c: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  for (const v of votes) {
    const j = idx.get(v.raterGtid);
    const i = idx.get(v.rateeGtid);
    if (j === undefined || i === undefined) continue;
    c[j][i] = (v.rating - 3) / 2; // 5→+1, 4→+0.5, 3→0, 2→−0.5, 1→−1
  }

  // Out-volume per rater j (L1 row volume — signed row-sums can cancel).
  const out: number[] = new Array<number>(n).fill(0);
  for (let j = 0; j < n; j++) {
    let acc = 0;
    for (let m = 0; m < n; m++) acc += Math.abs(c[j][m]);
    out[j] = acc;
  }

  // Pre-trust: uniform over voters casting ≥ PRETRUST_MIN_VOTES votes.
  const votesCast: Record<string, number> = {};
  for (const v of votes) {
    votesCast[v.raterGtid] = (votesCast[v.raterGtid] ?? 0) + 1;
  }
  const pretrustNodes = Object.keys(votesCast)
    .filter((g) => votesCast[g] >= PRETRUST_MIN_VOTES)
    .sort();
  const p = new Array<number>(n).fill(0);
  if (pretrustNodes.length > 0) {
    for (const g of pretrustNodes) p[idx.get(g) as number] = 1 / pretrustNodes.length;
  }

  // Cold start: t₀ = pre-trust when present, else uniform over all nodes.
  let t = new Array<number>(n).fill(0);
  if (pretrustNodes.length > 0) {
    t = [...p];
  } else if (n > 0) {
    t = t.map(() => 1 / n);
  }

  let lastDelta = 0;
  for (let step = 0; step < iters; step++) {
    const next = new Array<number>(n).fill(0);
    for (let i = 0; i < n; i++) {
      let acc = 0;
      for (let j = 0; j < n; j++) {
        if (out[j] <= 0) continue; // rater j cast no votes — no influence
        acc += (c[j][i] / out[j]) * t[j];
      }
      next[i] = (1 - ALPHA) * acc + ALPHA * p[i];
    }
    // L2 normalization (deterministic); degenerate zero vector → keep prior t.
    let norm = 0;
    for (let i = 0; i < n; i++) norm += next[i] * next[i];
    norm = Math.sqrt(norm);
    if (norm > 1e-12) {
      for (let i = 0; i < n; i++) next[i] = next[i] / norm;
    } else {
      logger.warn("[reputation] zero norm at iteration — keeping previous vector", { step });
      break;
    }
    let delta = 0;
    for (let i = 0; i < n; i++) delta += (next[i] - t[i]) * (next[i] - t[i]);
    lastDelta = round4(Math.sqrt(delta));
    t = next;
  }

  // Deterministic affine rescale min/max → 0/100 (constant vector → all 50).
  let min = t.length > 0 ? t[0] : 0;
  let max = min;
  for (const x of t) {
    if (x < min) min = x;
    if (x > max) max = x;
  }
  const span = max - min;
  const scores: Record<string, number> = {};
  const raw: Record<string, number> = {};
  nodes.forEach((g, i) => {
    raw[g] = round4(t[i]);
    scores[g] = span > 0 ? round2(((t[i] - min) / span) * 100) : 50;
  });

  const voters = new Set(votes.map((v) => v.raterGtid)).size;
  const diagnostics: EigenTrustDiagnostics = {
    iterations: iters,
    votesCount: votes.length,
    voters,
    convergence: lastDelta,
  };

  const result: EigenTrustResult = {
    computedAt: new Date().toISOString(),
    iterations: iters,
    votesCount: votes.length,
    voters,
    convergence: lastDelta,
    raw,
    scores,
    diagnostics,
  };

  CACHE.vector = {
    computedAt: result.computedAt,
    votesCount: votes.length,
    iterations: iters,
    raw,
    scores,
    diagnostics,
  };

  logger.info("[reputation] eigen-trust recomputed", {
    iterations: iters,
    votes: votes.length,
    voters,
    convergence: lastDelta,
    pretrustNodes: pretrustNodes.length,
  });

  return result;
}

/** Return the cached vector, recomputing when absent or stale. */
async function ensureVector(): Promise<CachedVector> {
  const votesCount = await db.reputationVote.count();
  if (CACHE.vector && CACHE.vector.votesCount === votesCount) {
    return CACHE.vector;
  }
  const result = await computeEigenTrust(DEFAULT_ITERATIONS);
  return {
    computedAt: result.computedAt,
    votesCount: result.votesCount,
    iterations: result.iterations,
    raw: result.raw,
    scores: result.scores,
    diagnostics: result.diagnostics,
  };
}

// ─── reputationLeaderboard ──────────────────────────────────────────────────

/**
 * Ranked reputation leaderboard: {tenantGtid, tenantName, score0to100,
 * votesReceived, avgRating, role mix}. Sorted score desc, then gtid asc
 * (deterministic tie-break).
 */
export async function reputationLeaderboard(
  limit: number = DEFAULT_LEADERBOARD_LIMIT,
): Promise<LeaderboardRow[]> {
  const vec = await ensureVector();
  const max = Math.max(1, Math.min(200, Math.floor(Number(limit) || DEFAULT_LEADERBOARD_LIMIT)));

  const votes = await db.reputationVote.findMany({
    select: { rateeGtid: true, role: true, rating: true },
  });

  // Aggregate received-vote stats per ratee.
  const statsByRatee = new Map<
    string,
    { count: number; ratingSum: number; roleMix: Record<string, number> }
  >();
  for (const v of votes) {
    const s = statsByRatee.get(v.rateeGtid) ?? { count: 0, ratingSum: 0, roleMix: {} };
    s.count += 1;
    s.ratingSum += v.rating;
    s.roleMix[v.role] = (s.roleMix[v.role] ?? 0) + 1;
    statsByRatee.set(v.rateeGtid, s);
  }

  // Tenants rated (for names/types) — fall back to GTID when tenant missing.
  const ratedGtids = Array.from(statsByRatee.keys()).sort();
  const tenants = ratedGtids.length
    ? await db.tenant.findMany({
        where: { gtid: { in: ratedGtids } },
        select: { gtid: true, legalName: true, type: true },
      })
    : [];
  const tenantByGtid = new Map(tenants.map((t) => [t.gtid, t]));

  const rows: LeaderboardRow[] = ratedGtids.map((g) => {
    const s = statsByRatee.get(g) as {
      count: number;
      ratingSum: number;
      roleMix: Record<string, number>;
    };
    const tenant = tenantByGtid.get(g);
    return {
      rank: 0, // assigned after sort
      tenantGtid: g,
      tenantName: tenant?.legalName ?? g,
      tenantType: tenant?.type ?? null,
      score: vec.scores[g] ?? 50,
      votesReceived: s.count,
      avgRating: s.count > 0 ? round2(s.ratingSum / s.count) : null,
      roleMix: s.roleMix,
    };
  });

  rows.sort((a, b) => b.score - a.score || (a.tenantGtid < b.tenantGtid ? -1 : 1));
  rows.forEach((r, i) => {
    r.rank = i + 1;
  });
  return rows.slice(0, max);
}

// ─── reputationVector (per tenant) ───────────────────────────────────────────

/**
 * Per-tenant reputation vector: global EigenTrust score + per-role breakdown
 * (as rater vs as ratee) + the 10 most recent votes involving the tenant.
 */
export async function reputationVector(tenantGtid: string): Promise<ReputationVector> {
  const gtid = String(tenantGtid || "").trim();
  if (!gtid) {
    throw new Error("invalid state: gtid query parameter is required");
  }

  const tenant = await db.tenant.findFirst({
    where: { gtid },
    select: { gtid: true, legalName: true, type: true },
  });
  if (!tenant) {
    throw new Error(`Tenant ${gtid} not found`);
  }

  const vec = await ensureVector();

  const [given, received] = await Promise.all([
    db.reputationVote.findMany({ where: { raterGtid: gtid } }),
    db.reputationVote.findMany({ where: { rateeGtid: gtid } }),
  ]);

  const perRole = (list: { role: string; rating: number }[]) => {
    const mix: Record<string, { votes: number; avgRating: number | null }> = {};
    for (const v of list) {
      const cur = mix[v.role] ?? { votes: 0, avgRating: null };
      const votes = cur.votes + 1;
      const sum = (cur.avgRating ?? 0) * cur.votes + v.rating;
      mix[v.role] = { votes, avgRating: round2(sum / votes) };
    }
    return mix;
  };

  const avg = (list: { rating: number }[]) =>
    list.length > 0 ? round2(list.reduce((s, v) => s + v.rating, 0) / list.length) : null;

  // Recent votes (last 10 involving the tenant, newest first — deterministic
  // createdAt desc + id desc ordering).
  const all = [
    ...given.map((v) => ({ ...v, direction: "GIVEN" as const })),
    ...received.map((v) => ({ ...v, direction: "RECEIVED" as const })),
  ];
  all.sort((a, b) => {
    const d = new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    if (d !== 0) return d;
    return a.id < b.id ? 1 : -1;
  });
  const recent = all.slice(0, 10);

  const counterpartyIds = Array.from(
    new Set(recent.map((v) => (v.direction === "GIVEN" ? v.rateeGtid : v.raterGtid))),
  );
  const counterparties = counterpartyIds.length
    ? await db.tenant.findMany({
        where: { gtid: { in: counterpartyIds } },
        select: { gtid: true, legalName: true },
      })
    : [];
  const nameByGtid = new Map(counterparties.map((t) => [t.gtid, t.legalName]));

  return {
    tenantGtid: gtid,
    tenantName: tenant.legalName,
    tenantType: tenant.type,
    globalScore: vec.scores[gtid] !== undefined ? vec.scores[gtid] : null,
    inTrustVector: vec.scores[gtid] !== undefined,
    asRater: {
      votesCast: given.length,
      avgRatingGiven: avg(given),
      perRole: perRole(given),
    },
    asRatee: {
      votesReceived: received.length,
      avgRatingReceived: avg(received),
      perRole: perRole(received),
    },
    recentVotes: recent.map((v) => ({
      direction: v.direction,
      ustn: v.ustn,
      role: v.role,
      rating: v.rating,
      comment: v.comment,
      counterpartyGtid: v.direction === "GIVEN" ? v.rateeGtid : v.raterGtid,
      counterpartyName:
        nameByGtid.get(v.direction === "GIVEN" ? v.rateeGtid : v.raterGtid) ?? null,
      createdAt: new Date(v.createdAt).toISOString(),
    })),
  };
}

// ─── reputationStats ────────────────────────────────────────────────────────

/**
 * Network-level reputation statistics: votes count, participation rate
 * (voting tenants / tenants with eligible completed trades), average rating
 * and the recompute timestamp from the in-process vector cache.
 */
export async function reputationStats(): Promise<ReputationStats> {
  const votes = await db.reputationVote.findMany({
    select: { raterGtid: true, rateeGtid: true, role: true, rating: true },
  });

  // Tenants with eligible completed trades (fail-soft: status filter falls
  // back to in-memory isEligibleStatus when the vocabulary drifts).
  let eligibleTrades: Array<{ buyerGtid: string; sellerGtid: string }>;
  try {
    eligibleTrades = await db.trade.findMany({
      where: { status: { in: ELIGIBLE_STATUSES } },
      select: { buyerGtid: true, sellerGtid: true },
    });
  } catch {
    const rows = await db.trade.findMany({
      select: { buyerGtid: true, sellerGtid: true, status: true },
    });
    eligibleTrades = rows.filter((r) => isEligibleStatus(r.status));
  }

  const votingTenants = new Set(votes.map((v) => v.raterGtid));
  const eligibleTenants = new Set<string>();
  for (const tr of eligibleTrades) {
    eligibleTenants.add(tr.buyerGtid);
    eligibleTenants.add(tr.sellerGtid);
  }

  const roleMix: Record<string, number> = {};
  for (const v of votes) roleMix[v.role] = (roleMix[v.role] ?? 0) + 1;

  const votesCount = votes.length;
  const avgRating =
    votesCount > 0 ? round2(votes.reduce((s, v) => s + v.rating, 0) / votesCount) : null;

  const vec = await ensureVector();
  const cacheFresh = CACHE.vector !== null && CACHE.vector.votesCount === votesCount;

  return {
    votesCount,
    votingTenants: votingTenants.size,
    tenantsWithEligibleTrades: eligibleTenants.size,
    participationRate:
      eligibleTenants.size > 0 ? round4(votingTenants.size / eligibleTenants.size) : 0,
    avgRating,
    ratedTenants: new Set(votes.map((v) => v.rateeGtid)).size,
    roleMix,
    recomputeTimestamp: vec.computedAt,
    cacheFresh,
  };
}

/** Force-clear the in-process cache (operator/utility hook; deterministic). */
export function clearReputationCache(): void {
  CACHE.vector = null;
}
