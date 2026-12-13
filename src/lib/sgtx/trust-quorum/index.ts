// ═══════════════════════════════════════════════════════════════════════════
// SGTX — Trust-Weighted Quorum Thresholds (Innovation Cycle 2, backlog N1,
// roadmap score 9.2) — R2 "trust-weighted quorum thresholds" intersection
// ═══════════════════════════════════════════════════════════════════════════
//
// The Cycle-1 quorum-consensus engine (src/lib/sgtx/quorum-consensus) gives
// every trade the SAME fixed k-of-n thresholds. This engine intersects that
// with the platform's three live trust engines (TRI passports, party-standing
// service holds, invoice obligation history) at the level of the BUYER↔SELLER
// DYAD:
//
//   HIGH band dyad   → lane "FAST"     — the principal-side (BUYER + SELLER)
//                                        quorum thresholds collapse to 1-of-2
//                                        (either principal corroborates); every
//                                        third-party bucket keeps its original k.
//   MEDIUM band dyad → lane "STANDARD" — the original k-of-n policy, unchanged.
//   LOW band dyad    → lane "FULL"     — the original k-of-n policy PLUS an
//                                        added independent QC corroboration
//                                        requirement (QC bucket +1), listed in
//                                        extraRequirements.
//
// Scoring is a deterministic weighted blend (NO randomness of any kind):
//
//   dyad trust (0-100) = 40% TRI passports (buyer+seller, neutral 50/100 when
//                        unrated) +
//                        30% party-standing states (11-state machine mapped to
//                        a deterministic score ladder) +
//                        20% dyad invoice history (paid vs overdue/disputed
//                        ratio between the two, neutral 50 when no history) +
//                        10% dyad tenure (trades between the pair, full 100 at
//                        10 trades)
//
//   bands: score >= 60 → HIGH · score >= 40 → MEDIUM · else LOW
//
// Fail-soft by design: missing demo data (no TRI passport, no invoices, no
// prior trades) degrades to NEUTRAL inputs — never throws. A broken quorum
// ledger still returns the trust-weighted threshold view with the underlying
// state marked unavailable. This engine NEVER modifies the Cycle-1 engine;
// it wraps evaluateQuorum/deriveSignerRole and re-derives its own adjusted
// threshold views on top.
// ═══════════════════════════════════════════════════════════════════════════

import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";
import { assessPartyStanding, type StandingState } from "@/lib/sgtx/party-standing";
import {
  QUORUM_POLICIES,
  getQuorumPolicy,
  evaluateQuorum,
  deriveSignerRole,
  type QuorumEval,
  type QuorumBucketView,
  type QuorumSignoffView,
} from "@/lib/sgtx/quorum-consensus";

// ============ Constants (deterministic policy parameters) ============

export type TrustBand = "HIGH" | "MEDIUM" | "LOW";
export type QuorumLane = "FAST" | "STANDARD" | "FULL";

export interface TrustWeights {
  tri: number;
  standing: number;
  invoiceHistory: number;
  dyadTenure: number;
}

/** Deterministic weighted blend — TRI 40 / standing 30 / invoices 20 / tenure 10. */
export const TRUST_WEIGHTS: TrustWeights = {
  tri: 0.4,
  standing: 0.3,
  invoiceHistory: 0.2,
  dyadTenure: 0.1,
};

/** Band cutoffs on the 0-100 dyad trust score. */
export const BAND_THRESHOLDS = { high: 60, medium: 40 } as const;

/** Dyad tenure reaches the full 100/100 component at this many trades. */
export const TENURE_FULL_AT_TRADES = 10;

/** Neutral value used for every missing/unknown input (fail-soft). */
export const NEUTRAL_SCORE = 50;

/** 11-state party-standing machine → deterministic score ladder. */
export const STANDING_STATE_SCORES: Record<string, number> = {
  ACTIVE: 100,
  REACTIVATED: 95,
  EXTENDED_CURRENT: 80,
  PAYMENT_DUE: 70,
  VERIFICATION_PENDING: 65,
  PARTIALLY_SETTLED: 55,
  EXTENSION_PENDING: 50,
  REACTIVATION_PENDING: 45,
  DISPUTED: 35,
  OVERDUE: 20,
  SUSPENDED: 10,
};

const PAID_STATUSES = ["PAID", "SETTLED", "PAID_VERIFIED"];
const SUBMITTED_STATUSES = ["SUBMITTED", "PAYMENT_PENDING_VERIFICATION", "PROCESSING"];

const PRINCIPAL_ROLES = ["BUYER", "SELLER"];

export const BAND_TO_LANE: Record<TrustBand, QuorumLane> = {
  HIGH: "FAST",
  MEDIUM: "STANDARD",
  LOW: "FULL",
};

export const LANE_DEFINITIONS: Record<QuorumLane, string> = {
  FAST:
    "High-trust dyad: principal-side (BUYER+SELLER) quorum thresholds are pooled to a single 1-of-2 requirement — one principal signoff still corroborates the advance; third-party buckets keep their original k.",
  STANDARD:
    "Medium-trust dyad: the original Cycle-1 k-of-n policy applies unchanged across every role bucket.",
  FULL:
    "Low-trust dyad: the original k-of-n policy applies PLUS an added independent QC corroboration requirement (QC bucket +1) before the quorum can be met.",
};

function clamp100(v: number): number {
  if (Number.isNaN(v)) return NEUTRAL_SCORE;
  return Math.max(0, Math.min(100, v));
}

// ============ Dyad trust ============

export interface DyadInvoiceStats {
  paidCount: number;
  overdueCount: number;
  disputedCount: number;
  totalCount: number;
}

export interface DyadTrustInputs {
  /** TRI passport of the buyer, normalized to 0-100 (null = no passport → neutral). */
  triBuyer: number | null;
  /** TRI passport of the seller, normalized to 0-100 (null = no passport → neutral). */
  triSeller: number | null;
  standingBuyerState: StandingState | "UNKNOWN";
  standingSellerState: StandingState | "UNKNOWN";
  /** Invoice obligation history between the dyad (either direction). */
  invoiceStats: DyadInvoiceStats;
  /** Total trades concluded/underway between this buyer and seller (either direction). */
  tradeCountBetweenDyad: number;
}

export interface DyadTrustComponent {
  key: "TRI_PASSPORTS" | "PARTY_STANDING" | "INVOICE_HISTORY" | "DYAD_TENURE";
  score: number;
  weight: number;
  contribution: number;
  detail: string;
}

export interface DyadTrustResult {
  buyerGtid: string;
  sellerGtid: string;
  score0to100: number;
  band: TrustBand;
  lane: QuorumLane;
  inputs: DyadTrustInputs;
  weights: TrustWeights;
  components: DyadTrustComponent[];
  explanation: string[];
}

function triNormalized(raw: number): number {
  return clamp100(raw / 10); // TRI is 0-1000 → 0-100
}

/**
 * Deterministic dyad trust score for a buyer↔seller pair.
 * Every input degrades to NEUTRAL_SCORE when its data is missing — this
 * function NEVER throws.
 */
export async function computeDyadTrust(
  buyerGtid: string,
  sellerGtid: string,
): Promise<DyadTrustResult> {
  const now = new Date();
  const explanation: string[] = [];

  // ---- 1. TRI passports (40%) ----
  let passportBuyer: { triScore: number; triStatus: string } | null = null;
  let passportSeller: { triScore: number; triStatus: string } | null = null;
  try {
    const passports = await db.trustPassport.findMany({
      where: { tenantGtid: { in: [buyerGtid, sellerGtid] } },
      select: { tenantGtid: true, triScore: true, triStatus: true },
    });
    const b = passports.find((p) => p.tenantGtid === buyerGtid);
    const s = passports.find((p) => p.tenantGtid === sellerGtid);
    passportBuyer = b ? { triScore: b.triScore, triStatus: b.triStatus } : null;
    passportSeller = s ? { triScore: s.triScore, triStatus: s.triStatus } : null;
  } catch (err: any) {
    logger.warn("[trust-quorum] TRI passport lookup failed — neutral fallback", {
      buyerGtid,
      sellerGtid,
      error: err?.message,
    });
  }
  const triBuyer = passportBuyer ? triNormalized(passportBuyer.triScore) : null;
  const triSeller = passportSeller ? triNormalized(passportSeller.triScore) : null;
  const triBuyerEffective = triBuyer ?? NEUTRAL_SCORE;
  const triSellerEffective = triSeller ?? NEUTRAL_SCORE;
  const triScore = clamp100((triBuyerEffective + triSellerEffective) / 2);
  const triDetail =
    `buyer ${passportBuyer ? `${passportBuyer.triScore}/1000 TRI (${passportBuyer.triStatus}) → ${triBuyerEffective}/100` : "no TRI passport → neutral 50/100"}; ` +
    `seller ${passportSeller ? `${passportSeller.triScore}/1000 TRI (${passportSeller.triStatus}) → ${triSellerEffective}/100` : "no TRI passport → neutral 50/100"}`;

  // ---- 2. Party standing (30%) ----
  const standingBuyer = await assessPartyStanding(buyerGtid, 7).catch(() => null);
  const standingSeller = await assessPartyStanding(sellerGtid, 7).catch(() => null);
  const standingBuyerState = (standingBuyer?.state ?? "UNKNOWN") as StandingState | "UNKNOWN";
  const standingSellerState = (standingSeller?.state ?? "UNKNOWN") as StandingState | "UNKNOWN";
  const standingBuyerScore =
    standingBuyerState === "UNKNOWN"
      ? NEUTRAL_SCORE
      : STANDING_STATE_SCORES[standingBuyerState] ?? NEUTRAL_SCORE;
  const standingSellerScore =
    standingSellerState === "UNKNOWN"
      ? NEUTRAL_SCORE
      : STANDING_STATE_SCORES[standingSellerState] ?? NEUTRAL_SCORE;
  const standingScore = clamp100((standingBuyerScore + standingSellerScore) / 2);
  const standingDetail = `buyer standing ${standingBuyerState} (${standingBuyerScore}/100); seller standing ${standingSellerState} (${standingSellerScore}/100)`;

  // ---- 3. Dyad invoice history (20%) ----
  const invoiceStats: DyadInvoiceStats = {
    paidCount: 0,
    overdueCount: 0,
    disputedCount: 0,
    totalCount: 0,
  };
  try {
    const dyadInvoices = await db.invoice.findMany({
      where: {
        OR: [
          { payerGtid: buyerGtid, payeeGtid: sellerGtid },
          { payerGtid: sellerGtid, payeeGtid: buyerGtid },
        ],
      },
      select: { status: true, dueDate: true, disputed: true },
    });
    invoiceStats.totalCount = dyadInvoices.length;
    for (const inv of dyadInvoices) {
      const paid = PAID_STATUSES.includes(inv.status);
      const submitted = SUBMITTED_STATUSES.includes(inv.status);
      const disputed = inv.status === "DISPUTED" || inv.disputed === true;
      const overdue =
        !paid &&
        !submitted &&
        !disputed &&
        (inv.status === "OVERDUE" ||
          (inv.dueDate !== null && new Date(inv.dueDate).getTime() < now.getTime()));
      if (paid) invoiceStats.paidCount += 1;
      if (overdue) invoiceStats.overdueCount += 1;
      if (disputed) invoiceStats.disputedCount += 1;
    }
  } catch (err: any) {
    logger.warn("[trust-quorum] dyad invoice lookup failed — neutral fallback", {
      buyerGtid,
      sellerGtid,
      error: err?.message,
    });
  }
  let invoiceScore: number;
  if (invoiceStats.totalCount === 0) {
    invoiceScore = NEUTRAL_SCORE; // no invoice history between the dyad — neutral
  } else {
    const paidRatio = invoiceStats.paidCount / invoiceStats.totalCount;
    const adverseRatio =
      (invoiceStats.overdueCount + invoiceStats.disputedCount) / invoiceStats.totalCount;
    invoiceScore = clamp100(Math.round(50 + 50 * paidRatio - 25 * adverseRatio));
  }
  const invoiceDetail =
    invoiceStats.totalCount === 0
      ? "no invoices between the dyad → neutral 50/100"
      : `${invoiceStats.paidCount}/${invoiceStats.totalCount} dyad invoices paid, ${invoiceStats.overdueCount} overdue, ${invoiceStats.disputedCount} disputed → ${invoiceScore}/100`;

  // ---- 4. Dyad tenure (10%) ----
  let tradeCountBetweenDyad = 0;
  try {
    tradeCountBetweenDyad = await db.trade.count({
      where: {
        OR: [
          { buyerGtid, sellerGtid },
          { buyerGtid: sellerGtid, sellerGtid: buyerGtid },
        ],
      },
    });
  } catch (err: any) {
    logger.warn("[trust-quorum] dyad trade count failed — neutral fallback", {
      buyerGtid,
      sellerGtid,
      error: err?.message,
    });
  }
  const tenureScore = clamp100(
    Math.round((100 * tradeCountBetweenDyad) / TENURE_FULL_AT_TRADES),
  );
  const tenureDetail = `${tradeCountBetweenDyad} trade(s) between the dyad → ${tenureScore}/100 (component maxes at ${TENURE_FULL_AT_TRADES} trades)`;

  // ---- Blend ----
  const components: DyadTrustComponent[] = [
    {
      key: "TRI_PASSPORTS",
      score: triScore,
      weight: TRUST_WEIGHTS.tri,
      contribution: TRUST_WEIGHTS.tri * triScore,
      detail: triDetail,
    },
    {
      key: "PARTY_STANDING",
      score: standingScore,
      weight: TRUST_WEIGHTS.standing,
      contribution: TRUST_WEIGHTS.standing * standingScore,
      detail: standingDetail,
    },
    {
      key: "INVOICE_HISTORY",
      score: invoiceScore,
      weight: TRUST_WEIGHTS.invoiceHistory,
      contribution: TRUST_WEIGHTS.invoiceHistory * invoiceScore,
      detail: invoiceDetail,
    },
    {
      key: "DYAD_TENURE",
      score: tenureScore,
      weight: TRUST_WEIGHTS.dyadTenure,
      contribution: TRUST_WEIGHTS.dyadTenure * tenureScore,
      detail: tenureDetail,
    },
  ];

  const raw = components.reduce((acc, c) => acc + c.contribution, 0);
  const score0to100 = clamp100(Math.round(raw));
  const band: TrustBand =
    score0to100 >= BAND_THRESHOLDS.high
      ? "HIGH"
      : score0to100 >= BAND_THRESHOLDS.medium
        ? "MEDIUM"
        : "LOW";
  const lane = BAND_TO_LANE[band];

  explanation.push(
    `Dyad trust = ${TRUST_WEIGHTS.tri * 100}% TRI passports + ${TRUST_WEIGHTS.standing * 100}% party standing + ${TRUST_WEIGHTS.invoiceHistory * 100}% dyad invoice history + ${TRUST_WEIGHTS.dyadTenure * 100}% dyad tenure = ${score0to100}/100 (${band} band, cutoffs: HIGH >= ${BAND_THRESHOLDS.high}, MEDIUM >= ${BAND_THRESHOLDS.medium}).`,
  );
  for (const c of components) {
    explanation.push(`${c.key} (weight ${Math.round(c.weight * 100)}%): ${c.detail}.`);
  }
  if (band === "HIGH") {
    explanation.push(
      `HIGH band → FAST lane: this dyad qualifies for the 1-of-2 principal fast lane — one BUYER-or-SELLER signoff still corroborates the advance (never zero-party), while every third-party bucket keeps its original k-of-n.`,
    );
  } else if (band === "MEDIUM") {
    explanation.push(
      `MEDIUM band → STANDARD lane: the original Cycle-1 k-of-n policy applies unchanged.`,
    );
  } else {
    explanation.push(
      `LOW band → FULL lane: the original k-of-n policy applies PLUS an added independent QC corroboration requirement (QC bucket +1).`,
    );
  }

  return {
    buyerGtid,
    sellerGtid,
    score0to100,
    band,
    lane,
    inputs: {
      triBuyer,
      triSeller,
      standingBuyerState,
      standingSellerState,
      invoiceStats,
      tradeCountBetweenDyad,
    },
    weights: TRUST_WEIGHTS,
    components,
    explanation,
  };
}

// ============ Signoff gathering (mirror of the Cycle-1 implied+explicit logic) ============

/**
 * All distinct signoffs for one (ustn, milestoneKey): explicit QuorumSignoff
 * ledger rows plus implied signoffs derived from historical CONFIRMED
 * milestones (roles derived via the Cycle-1 deriveSignerRole). Degrades to []
 * when the ledger is unavailable — never throws.
 */
async function gatherSignoffViews(
  ustn: string,
  milestoneKey: string,
  trade: { buyerGtid: string; sellerGtid: string },
): Promise<QuorumSignoffView[]> {
  try {
    const rows = await db.quorumSignoff.findMany({
      where: { ustn, milestoneKey },
      orderBy: { signedAt: "asc" },
    });
    const explicitViews: QuorumSignoffView[] = rows.map((r) => ({
      gtid: r.signerGtid,
      role: r.signerRole,
      at: r.signedAt.toISOString(),
      implied: false,
      source: r.source,
    }));

    const milestoneType = milestoneKey.startsWith("MILESTONE:")
      ? milestoneKey.slice("MILESTONE:".length)
      : null;
    const impliedViews: QuorumSignoffView[] = [];
    if (milestoneType) {
      const milestones = await db.milestone.findMany({
        where: { ustn, type: milestoneType, status: "CONFIRMED" },
        orderBy: { confirmedAt: "asc" },
      });
      for (const m of milestones) {
        if (m.confirmedByGtid && !rows.some((r) => r.signerGtid === m.confirmedByGtid)) {
          const role = await deriveSignerRole(m.confirmedByGtid, trade);
          impliedViews.push({
            gtid: m.confirmedByGtid,
            role: String(role),
            at: (m.confirmedAt ? new Date(m.confirmedAt) : new Date(0)).toISOString(),
            implied: true,
          });
        }
      }
    }

    const seen = new Set<string>();
    return [...explicitViews, ...impliedViews].filter(
      (s) => (seen.has(s.gtid) ? false : (seen.add(s.gtid), true)),
    );
  } catch (err: any) {
    logger.warn("[trust-quorum] signoff ledger unavailable (non-blocking)", {
      ustn,
      milestoneKey,
      error: err?.message,
    });
    return [];
  }
}

function syntheticBucket(bucket: string, required: number): QuorumBucketView {
  // Degraded view used only when the underlying Cycle-1 evaluation failed —
  // thresholds are known from the policy; satisfaction is unknown (0).
  return {
    bucket,
    required,
    satisfied: 0,
    signers: [],
    met: false,
  };
}

function isPrincipalBucket(bucket: string): boolean {
  return bucket === "BUYER" || bucket === "SELLER";
}

// ============ Trust-weighted quorum (single policy) ============

export interface TrustExtraRequirement {
  bucket: string;
  add: number;
  reason: string;
}

export interface TrustQuorumPolicyView {
  ustn: string;
  milestoneKey: string;
  label: string;
  description: string;
  lane: QuorumLane;
  fastLaneEligible: boolean;
  dyadTrust: DyadTrustResult;
  /** Original Cycle-1 k-of-n requirement map. */
  originalRequires: Record<string, number>;
  /** Trust-adjusted requirement map actually applied by this engine. */
  adjustedRequires: Record<string, number>;
  /** Principal buckets pooled into the 1-of-2 requirement (FAST lane only). */
  pooledPrincipalBuckets: string[];
  extraRequirements: TrustExtraRequirement[];
  /** Trust-adjusted bucket views. */
  buckets: QuorumBucketView[];
  met: boolean;
  signature: string;
  pendingRoles: string[];
  /** The untouched Cycle-1 evaluation this view wraps (null if unavailable). */
  base: QuorumEval | null;
  baseAvailable: boolean;
  explanation: string[];
}

/**
 * Trust-weighted quorum for one (ustn, milestoneKey): wraps the Cycle-1
 * evaluateQuorum state and derives the trust-adjusted threshold view on top.
 * Returns null when the trade or the policy does not exist.
 */
export async function trustWeightedQuorum(
  ustn: string,
  milestoneKey: string,
): Promise<TrustQuorumPolicyView | null> {
  const policy = getQuorumPolicy(milestoneKey);
  if (!policy) return null;

  let trade: { buyerGtid: string; sellerGtid: string } | null = null;
  try {
    trade = await db.trade.findUnique({
      where: { ustn },
      select: { buyerGtid: true, sellerGtid: true },
    });
  } catch (err: any) {
    logger.warn("[trust-quorum] trade lookup failed", { ustn, error: err?.message });
  }
  if (!trade) return null;

  const dyadTrust = await computeDyadTrust(trade.buyerGtid, trade.sellerGtid);
  const lane = dyadTrust.lane;

  let base: QuorumEval | null = null;
  try {
    base = await evaluateQuorum(ustn, milestoneKey);
  } catch (err: any) {
    logger.warn("[trust-quorum] underlying quorum evaluation failed (degraded view)", {
      ustn,
      milestoneKey,
      error: err?.message,
    });
    base = null;
  }
  const baseAvailable = base !== null;

  const signers = await gatherSignoffViews(ustn, milestoneKey, trade);

  const buckets: QuorumBucketView[] = [];
  const adjustedRequires: Record<string, number> = {};
  const pooledPrincipalBuckets: string[] = [];
  const extraRequirements: TrustExtraRequirement[] = [];
  const explanation: string[] = [];

  if (lane === "FAST") {
    // FAST: BUYER + SELLER thresholds collapse to a single 1-of-2 PRINCIPALS
    // requirement; every other bucket keeps its original k-of-n.
    const principalSigners = signers.filter((s) => PRINCIPAL_ROLES.includes(s.role));
    const principalBucketView: QuorumBucketView = {
      bucket: "PRINCIPALS",
      required: 1,
      satisfied: Math.min(principalSigners.length, 1),
      signers: principalSigners,
      met: principalSigners.length >= 1,
    };
    let principalEmitted = false;
    for (const [bucket, required] of Object.entries(policy.requires)) {
      if (isPrincipalBucket(bucket)) {
        pooledPrincipalBuckets.push(bucket);
        if (!principalEmitted) {
          buckets.push(principalBucketView);
          adjustedRequires["PRINCIPALS"] = 1;
          principalEmitted = true;
        }
      } else {
        const view = base
          ? base.buckets.find((b) => b.bucket === bucket) ?? syntheticBucket(bucket, required)
          : syntheticBucket(bucket, required);
        buckets.push(view);
        adjustedRequires[bucket] = required;
      }
    }
    if (pooledPrincipalBuckets.length === 0) {
      explanation.push(
        "FAST lane eligible, but this policy has no principal-side (BUYER/SELLER) thresholds to relax — third-party corroboration is unchanged.",
      );
    } else {
      explanation.push(
        `FAST lane: the principal buckets ${pooledPrincipalBuckets.join("+")} are pooled into a single PRINCIPALS requirement of 1-of-2 — one BUYER-or-SELLER signoff still corroborates the advance.`,
      );
    }
  } else if (lane === "FULL") {
    // FULL: original k-of-n PLUS an added independent QC corroboration.
    for (const [bucket, required] of Object.entries(policy.requires)) {
      const view = base
        ? base.buckets.find((b) => b.bucket === bucket) ?? syntheticBucket(bucket, required)
        : syntheticBucket(bucket, required);
      buckets.push(view);
      adjustedRequires[bucket] = required;
    }
    const qcRequired = (policy.requires.QC ?? 0) + 1;
    const qcSigners = signers.filter((s) => s.role === "QC");
    const qcBucketView: QuorumBucketView = {
      bucket: "QC",
      required: qcRequired,
      satisfied: Math.min(qcSigners.length, qcRequired),
      signers: qcSigners,
      met: qcSigners.length >= qcRequired,
    };
    buckets.push(qcBucketView);
    adjustedRequires.QC = qcRequired;
    const reason = `LOW dyad trust (${dyadTrust.score0to100}/100) — an independent quality-control corroboration is required in addition to the original k-of-n policy.`;
    extraRequirements.push({ bucket: "QC", add: 1, reason });
    explanation.push(
      `FULL lane: original k-of-n PLUS QC corroboration ${qcRequired} (currently ${qcSigners.length} QC signoff${qcSigners.length === 1 ? "" : "s"} recorded).`,
    );
  } else {
    // STANDARD: the original Cycle-1 policy, unchanged.
    for (const [bucket, required] of Object.entries(policy.requires)) {
      const view = base
        ? base.buckets.find((b) => b.bucket === bucket) ?? syntheticBucket(bucket, required)
        : syntheticBucket(bucket, required);
      buckets.push(view);
      adjustedRequires[bucket] = required;
    }
    explanation.push(
      "STANDARD lane: the original Cycle-1 k-of-n policy applies unchanged.",
    );
  }

  const totalRequired = buckets.reduce((a, b) => a + b.required, 0);
  const totalSatisfied = buckets.reduce((a, b) => a + b.satisfied, 0);
  const met = buckets.length > 0 && buckets.every((b) => b.met);
  const pendingRoles = buckets.filter((b) => !b.met).map((b) => b.bucket);

  if (!baseAvailable) {
    explanation.push(
      "Underlying Cycle-1 quorum state unavailable (ledger error) — thresholds above are the trust-adjusted requirements; bucket satisfaction shows 0 until the ledger is reachable.",
    );
  }
  explanation.push(
    `Dyad trust ${dyadTrust.score0to100}/100 (${dyadTrust.band} band) — trust inputs: TRI ${dyadTrust.inputs.triBuyer ?? "n/a"}/${dyadTrust.inputs.triSeller ?? "n/a"} (0-100), standing ${dyadTrust.inputs.standingBuyerState}/${dyadTrust.inputs.standingSellerState}, dyad invoices ${dyadTrust.inputs.invoiceStats.totalCount} (${dyadTrust.inputs.invoiceStats.paidCount} paid / ${dyadTrust.inputs.invoiceStats.overdueCount} overdue / ${dyadTrust.inputs.invoiceStats.disputedCount} disputed), dyad trades ${dyadTrust.inputs.tradeCountBetweenDyad}.`,
  );

  return {
    ustn,
    milestoneKey,
    label: policy.label,
    description: policy.description,
    lane,
    fastLaneEligible: lane === "FAST",
    dyadTrust,
    originalRequires: { ...policy.requires },
    adjustedRequires,
    pooledPrincipalBuckets,
    extraRequirements,
    buckets,
    met,
    signature: `${totalSatisfied}/${totalRequired}`,
    pendingRoles,
    base,
    baseAvailable,
    explanation,
  };
}

// ============ Per-trade view ============

export interface TrustQuorumTradeState {
  ustn: string;
  tradeStatus: string;
  phase: number;
  buyerGtid: string;
  sellerGtid: string;
  dyadTrust: DyadTrustResult;
  lane: QuorumLane;
  policies: (TrustQuorumPolicyView & { reached: boolean })[];
  /** Share of reached policies whose ADJUSTED quorum is met (0-100). */
  trustQuorumStrength: number;
}

/**
 * Trust-weighted quorum state for one trade across every Cycle-1 policy.
 * Returns null when the trade does not exist.
 */
export async function trustQuorumForTrade(ustn: string): Promise<TrustQuorumTradeState | null> {
  let trade: {
    status: string;
    phase: number;
    buyerGtid: string;
    sellerGtid: string;
  } | null = null;
  try {
    trade = await db.trade.findUnique({
      where: { ustn },
      select: { status: true, phase: true, buyerGtid: true, sellerGtid: true },
    });
  } catch (err: any) {
    logger.warn("[trust-quorum] trade lookup failed", { ustn, error: err?.message });
  }
  if (!trade) return null;

  let confirmedTypes = new Set<string>();
  try {
    const milestones = await db.milestone.findMany({
      where: { ustn, status: "CONFIRMED" },
      select: { type: true },
    });
    confirmedTypes = new Set(milestones.map((m) => m.type));
  } catch (err: any) {
    logger.warn("[trust-quorum] milestone lookup failed — reached flags degraded", {
      ustn,
      error: err?.message,
    });
  }

  const dyadTrust = await computeDyadTrust(trade.buyerGtid, trade.sellerGtid);

  const policies: (TrustQuorumPolicyView & { reached: boolean })[] = [];
  for (const policy of QUORUM_POLICIES) {
    const view = await trustWeightedQuorum(ustn, policy.key);
    if (!view) continue;
    let reached: boolean;
    if (policy.key.startsWith("MILESTONE:")) {
      reached = confirmedTypes.has(policy.key.slice("MILESTONE:".length));
    } else {
      reached = trade.phase >= 6 || trade.status === "SETTLED";
    }
    policies.push({ ...view, reached });
  }

  const reachedPolicies = policies.filter((p) => p.reached);
  const trustQuorumStrength =
    reachedPolicies.length === 0
      ? 100
      : Math.round(
          (reachedPolicies.filter((p) => p.met).length / reachedPolicies.length) * 100,
        );

  return {
    ustn,
    tradeStatus: trade.status,
    phase: trade.phase,
    buyerGtid: trade.buyerGtid,
    sellerGtid: trade.sellerGtid,
    dyadTrust,
    lane: dyadTrust.lane,
    policies,
    trustQuorumStrength,
  };
}

// ============ Network stats ============

export interface TrustQuorumRecentActivityItem {
  ustn: string;
  lane: QuorumLane;
  kind: "SIGNOFF" | "MILESTONE_CONFIRMED";
  milestoneKey?: string;
  milestoneType?: string;
  at: string;
  actorGtid: string | null;
  actorRole?: string;
}

export interface NetworkTrustQuorumStats {
  tradesTotal: number;
  tradesWithQuorumActivity: number;
  distinctDyads: number;
  /** Lane counts across ALL trades (network view). */
  laneCountsAllTrades: Record<QuorumLane, number>;
  /** Lane counts across trades with quorum activity (signoffs or confirmed milestones). */
  laneCounts: Record<QuorumLane, number>;
  averageDyadTrust: number;
  averageDyadTrustByLane: Record<QuorumLane, number>;
  recentActivity30d: TrustQuorumRecentActivityItem[];
}

/**
 * Network-wide trust-weighted quorum statistics: lane counts across all
 * trades (and across trades with quorum activity), network-average dyad
 * trust, and the 30-day recent activity trail tagged with each trade's lane.
 * All queries degrade to zero/empty on failure — never throws.
 */
export async function networkTrustQuorumStats(): Promise<NetworkTrustQuorumStats> {
  const since = new Date(Date.now() - 30 * 24 * 3600 * 1000);

  const laneCountsAllTrades: Record<QuorumLane, number> = { FAST: 0, STANDARD: 0, FULL: 0 };
  const laneCounts: Record<QuorumLane, number> = { FAST: 0, STANDARD: 0, FULL: 0 };
  const trustSumByLane: Record<QuorumLane, { sum: number; n: number }> = {
    FAST: { sum: 0, n: 0 },
    STANDARD: { sum: 0, n: 0 },
    FULL: { sum: 0, n: 0 },
  };

  let trades: { ustn: string; buyerGtid: string; sellerGtid: string }[] = [];
  try {
    trades = await db.trade.findMany({
      select: { ustn: true, buyerGtid: true, sellerGtid: true },
    });
  } catch (err: any) {
    logger.warn("[trust-quorum] trade listing failed — empty network stats", {
      error: err?.message,
    });
  }

  // Distinct signoff ustns / confirmed-milestone ustns = "quorum activity".
  let activityUstns = new Set<string>();
  try {
    const signoffUstns = await db.quorumSignoff.findMany({
      select: { ustn: true },
    });
    const milestoneUstns = await db.milestone.findMany({
      where: { status: "CONFIRMED" },
      select: { ustn: true },
    });
    activityUstns = new Set([
      ...signoffUstns.map((r) => r.ustn),
      ...milestoneUstns.map((r) => r.ustn),
    ]);
  } catch (err: any) {
    logger.warn("[trust-quorum] quorum activity lookup failed — zero activity", {
      error: err?.message,
    });
  }

  // Dyad trust is memoised per distinct (unordered) pair — deterministic.
  const dyadCache = new Map<string, DyadTrustResult>();
  const trustByUstn = new Map<string, DyadTrustResult>();
  let trustSum = 0;
  for (const t of trades) {
    const pairKey = [t.buyerGtid, t.sellerGtid].sort().join("|");
    let dyadTrust = dyadCache.get(pairKey);
    if (!dyadTrust) {
      dyadTrust = await computeDyadTrust(t.buyerGtid, t.sellerGtid);
      dyadCache.set(pairKey, dyadTrust);
    }
    trustByUstn.set(t.ustn, dyadTrust);
    laneCountsAllTrades[dyadTrust.lane] += 1;
    trustSumByLane[dyadTrust.lane].sum += dyadTrust.score0to100;
    trustSumByLane[dyadTrust.lane].n += 1;
    trustSum += dyadTrust.score0to100;
    if (activityUstns.has(t.ustn)) {
      laneCounts[dyadTrust.lane] += 1;
    }
  }

  const averageDyadTrustByLane: Record<QuorumLane, number> = {
    FAST:
      trustSumByLane.FAST.n === 0
        ? 0
        : Math.round(trustSumByLane.FAST.sum / trustSumByLane.FAST.n),
    STANDARD:
      trustSumByLane.STANDARD.n === 0
        ? 0
        : Math.round(trustSumByLane.STANDARD.sum / trustSumByLane.STANDARD.n),
    FULL:
      trustSumByLane.FULL.n === 0
        ? 0
        : Math.round(trustSumByLane.FULL.sum / trustSumByLane.FULL.n),
  };

  // 30-day recent activity, tagged with each trade's lane.
  const recent: TrustQuorumRecentActivityItem[] = [];
  try {
    const signoffs = await db.quorumSignoff.findMany({
      where: { signedAt: { gte: since } },
      orderBy: { signedAt: "desc" },
      take: 50,
      select: {
        ustn: true,
        milestoneKey: true,
        signerGtid: true,
        signerRole: true,
        signedAt: true,
      },
    });
    for (const s of signoffs) {
      recent.push({
        ustn: s.ustn,
        lane: trustByUstn.get(s.ustn)?.lane ?? "STANDARD",
        kind: "SIGNOFF",
        milestoneKey: s.milestoneKey,
        at: s.signedAt.toISOString(),
        actorGtid: s.signerGtid,
        actorRole: s.signerRole,
      });
    }
  } catch (err: any) {
    logger.warn("[trust-quorum] recent signoffs lookup failed", { error: err?.message });
  }
  try {
    const milestones = await db.milestone.findMany({
      where: { confirmedAt: { gte: since }, status: "CONFIRMED" },
      orderBy: { confirmedAt: "desc" },
      take: 50,
      select: { ustn: true, type: true, confirmedByGtid: true, confirmedAt: true },
    });
    for (const m of milestones) {
      recent.push({
        ustn: m.ustn,
        lane: trustByUstn.get(m.ustn)?.lane ?? "STANDARD",
        kind: "MILESTONE_CONFIRMED",
        milestoneType: m.type,
        at: (m.confirmedAt ? new Date(m.confirmedAt) : new Date(0)).toISOString(),
        actorGtid: m.confirmedByGtid,
      });
    }
  } catch (err: any) {
    logger.warn("[trust-quorum] recent milestones lookup failed", { error: err?.message });
  }

  // Deterministic ordering: newest first, tie-break by ustn then milestone then kind.
  recent.sort((a, b) => {
    if (a.at !== b.at) return a.at < b.at ? 1 : -1;
    if (a.ustn !== b.ustn) return a.ustn < b.ustn ? -1 : 1;
    const am = a.milestoneKey ?? a.milestoneType ?? "";
    const bm = b.milestoneKey ?? b.milestoneType ?? "";
    if (am !== bm) return am < bm ? -1 : 1;
    return a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0;
  });

  return {
    tradesTotal: trades.length,
    tradesWithQuorumActivity: trades.filter((t) => activityUstns.has(t.ustn)).length,
    distinctDyads: dyadCache.size,
    laneCountsAllTrades,
    laneCounts,
    averageDyadTrust: trades.length === 0 ? 0 : Math.round(trustSum / trades.length),
    averageDyadTrustByLane,
    recentActivity30d: recent.slice(0, 25),
  };
}
