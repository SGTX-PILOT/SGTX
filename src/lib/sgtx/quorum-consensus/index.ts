// ═══════════════════════════════════════════════════════════════════════════
// SGTX — Cross-Portal Consensus Quorum Engine (2026-11-18 innovation cycle)
// ═══════════════════════════════════════════════════════════════════════════
//
// Research basis (docs/strategy/INNOVATION-ROADMAP-2026-11-18.md):
//   R2 (consensus mechanisms research) ranked "quorum-based k-of-n
//   multi-party approval" as the #1 missing mechanism for SGTX's 12-portal
//   model (9/10 applicability) — the literal cross-portal agreement
//   protocol the platform lacked: each portal advanced milestones
//   unilaterally with no second-portal corroboration.
//
// Design (production patterns mirrored from AWS Multi-Party Approval and
// Snowflake MPA — NO blockchain, NO threshold crypto; the entire Contour /
// TradeLens / we.trade graveyard shows consortia died of governance, not
// missing cryptography):
//
//   • A milestone advance may require k signoffs across role buckets:
//       MILESTONE:DELIVERED        → { LOGISTICS: 1, BUYER: 1 }
//       MILESTONE:CUSTOMS_CLEARED  → { LOGISTICS: 1, BUYER: 1 }
//       MILESTONE:CONTAINER_LOADED → { LOGISTICS: 1 }
//       SETTLEMENT:STAGE1          → { SELLER: 1 }
//       SETTLEMENT:STAGE2          → { BUYER: 1 }
//       SETTLEMENT:FINAL           → { BUYER: 1, SELLER: 1 }
//
//   • Signoffs are recorded in the QuorumSignoff ledger (unique per
//     ustn + milestoneKey + signerGtid — idempotent replays are free).
//     Historical Milestone rows are ALSO counted as *implied* signoffs so
//     the panel shows real network history, not an empty state.
//
//   • Modes: ADVISORY (default — flow-safe: the advance proceeds and the
//     unilateral gap is surfaced on every consensus panel) and BINDING
//     (enforced only when the PlatformFeatureToggle "quorum_consensus"
//     carries config { binding: true } — an advance with an unmet quorum
//     then returns 409 before any state is written).
//
//   • Every recorded signoff appends a QUORUM_SIGNOFF_RECORDED event to
//     the immutable CanonicalEvent spine (hash-chained, tamper-evident).
// ═══════════════════════════════════════════════════════════════════════════

import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";
import { appendEvent } from "@/lib/sgtx/event-spine";

// ============ Role model ============

export type QuorumRole =
  | "BUYER" | "SELLER" | "LSP" | "SHIP" | "CBR" | "LAB" | "QC"
  | "BANK" | "PFI" | "GOV" | "ADMIN" | "MKT" | "TRD";

/** tenantType → concrete portal role (TRD resolved via buyer/seller comparison). */
export const TENANT_TYPE_TO_ROLE: Record<string, QuorumRole> = {
  TRD: "TRD", LSP: "LSP", SHIP: "SHIP", LAB: "LAB", QC: "QC",
  CBR: "CBR", BANK: "BANK", PFI: "PFI", GOV: "GOV",
  ADM: "ADMIN", MKT: "MKT",
};

/**
 * Role buckets — a policy "requires" entry names a bucket; several concrete
 * portal roles satisfy the same bucket (LSP, SHIP and CBR all act as the
 * logistics leg of a trade; BANK and PFI both act as financiers).
 */
const ROLE_BUCKETS: Record<string, string[]> = {
  LOGISTICS: ["LSP", "SHIP", "CBR"],
  BUYER: ["BUYER"],
  SELLER: ["SELLER"],
  FINANCE: ["BANK", "PFI"],
  GOV: ["GOV"],
};

function roleSatisfiesBucket(role: string, bucket: string): boolean {
  const members = ROLE_BUCKETS[bucket];
  if (!members) return role === bucket;
  return members.includes(role);
}

// ============ Policies ============

export interface QuorumPolicy {
  key: string;
  label: string;
  description: string;
  requires: Record<string, number>;
}

export const QUORUM_POLICIES: QuorumPolicy[] = [
  {
    key: "MILESTONE:DELIVERED",
    label: "Delivery Confirmation",
    description:
      "Delivery requires BOTH the logistics provider that moved the goods AND the buyer that received them — no single portal can assert delivery alone.",
    requires: { LOGISTICS: 1, BUYER: 1 },
  },
  {
    key: "MILESTONE:CUSTOMS_CLEARED",
    label: "Customs Clearance",
    description:
      "Clearance requires the filing broker AND the buyer (as importer of record) to both corroborate.",
    requires: { LOGISTICS: 1, BUYER: 1 },
  },
  {
    key: "MILESTONE:CONTAINER_LOADED",
    label: "Container Loading",
    description:
      "Loading requires the carrier-side logistics portal that handled the container.",
    requires: { LOGISTICS: 1 },
  },
  {
    key: "SETTLEMENT:STAGE1",
    label: "Settlement Stage 1",
    description:
      "Stage 1 settlement approval is the seller-side release of the settlement instruction.",
    requires: { SELLER: 1 },
  },
  {
    key: "SETTLEMENT:STAGE2",
    label: "Settlement Stage 2",
    description:
      "Stage 2 settlement approval is the buyer-side release of the settlement instruction.",
    requires: { BUYER: 1 },
  },
  {
    key: "SETTLEMENT:FINAL",
    label: "Final Settlement",
    description:
      "Final settlement requires BOTH buyer and seller signoff — a single party approving both stages is surfaced as a unilateral settlement.",
    requires: { BUYER: 1, SELLER: 1 },
  },
];

export function getQuorumPolicy(milestoneKey: string): QuorumPolicy | undefined {
  return QUORUM_POLICIES.find((p) => p.key === milestoneKey);
}

// ============ Evaluation ============

export interface QuorumSignoffView {
  gtid: string;
  role: string;
  at: string;
  implied: boolean;
  source?: string;
}

export interface QuorumBucketView {
  bucket: string;
  required: number;
  satisfied: number;
  signers: QuorumSignoffView[];
  met: boolean;
}

export interface QuorumEval {
  milestoneKey: string;
  label: string;
  description: string;
  buckets: QuorumBucketView[];
  met: boolean;
  signature: string; // "2/2" style progress
  pendingRoles: string[]; // bucket names still short
  unilateral: boolean; // advanced without full quorum
}

/** Derive the concrete portal role for a GTID in the context of a trade. */
export async function deriveSignerRole(
  gtid: string,
  trade: { buyerGtid: string; sellerGtid: string },
): Promise<QuorumRole> {
  if (gtid === trade.buyerGtid) return "BUYER";
  if (gtid === trade.sellerGtid) return "SELLER";
  const tenant = await db.tenant.findUnique({
    where: { gtid },
    select: { type: true },
  });
  return TENANT_TYPE_TO_ROLE[tenant?.type || ""] || "TRD";
}

/**
 * Evaluate the quorum state for one (ustn, milestoneKey).
 * Counts explicit QuorumSignoff rows plus implied signoffs derived from
 * historical Milestone confirmations (real network history, zero seeding).
 */
export async function evaluateQuorum(
  ustn: string,
  milestoneKey: string,
): Promise<QuorumEval | null> {
  const policy = getQuorumPolicy(milestoneKey);
  if (!policy) return null;

  const trade = await db.trade.findUnique({
    where: { ustn },
    select: { buyerGtid: true, sellerGtid: true },
  });

  // Explicit signoffs from the ledger
  const rows = await db.quorumSignoff.findMany({
    where: { ustn, milestoneKey },
    orderBy: { signedAt: "asc" },
  });

  // Implied signoffs: historical milestone confirmations by OTHER portals
  // (only when no explicit ledger row exists from the same GTID — the
  // explicit ledger is the authoritative record going forward).
  const milestoneType = milestoneKey.startsWith("MILESTONE:")
    ? milestoneKey.slice("MILESTONE:".length)
    : null;
  const impliedConfirmedBy: { gtid: string; at: Date | null }[] = [];
  if (milestoneType) {
    const milestones = await db.milestone.findMany({
      where: { ustn, type: milestoneType, status: "CONFIRMED" },
      orderBy: { confirmedAt: "asc" },
    });
    for (const m of milestones) {
      if (m.confirmedByGtid && !rows.some((r) => r.signerGtid === m.confirmedByGtid)) {
        impliedConfirmedBy.push({ gtid: m.confirmedByGtid, at: m.confirmedAt });
      }
    }
  }

  // Resolve roles for the implied signoffs (explicit rows carry theirs)
  const impliedViews: QuorumSignoffView[] = [];
  for (const ic of impliedConfirmedBy) {
    const role = trade
      ? await deriveSignerRole(ic.gtid, trade)
      : TENANT_TYPE_TO_ROLE[""] || "TRD";
    impliedViews.push({
      gtid: ic.gtid,
      role: String(role),
      at: (ic.at ? new Date(ic.at) : new Date(0)).toISOString(),
      implied: true,
    });
  }
  const explicitViews: QuorumSignoffView[] = rows.map((r) => ({
    gtid: r.signerGtid,
    role: r.signerRole,
    at: r.signedAt.toISOString(),
    implied: false,
    source: r.source,
  }));

  const seen = new Set<string>();
  const distinctSigners = [...explicitViews, ...impliedViews].filter(
    (s) => (seen.has(s.gtid) ? false : (seen.add(s.gtid), true)),
  );

  const buckets: QuorumBucketView[] = Object.entries(policy.requires).map(
    ([bucket, required]) => {
      const signers = distinctSigners.filter((s) => roleSatisfiesBucket(s.role, bucket));
      return {
        bucket,
        required,
        satisfied: Math.min(signers.length, required),
        signers,
        met: signers.length >= required,
      };
    },
  );

  const totalRequired = Object.values(policy.requires).reduce((a, b) => a + b, 0);
  const totalSatisfied = buckets.reduce((a, b) => a + b.satisfied, 0);
  const met = buckets.every((b) => b.met);
  const anySignoff = rows.length + impliedConfirmedBy.length > 0;

  return {
    milestoneKey,
    label: policy.label,
    description: policy.description,
    buckets,
    met,
    signature: `${totalSatisfied}/${totalRequired}`,
    pendingRoles: buckets.filter((b) => !b.met).map((b) => b.bucket),
    unilateral: met ? false : anySignoff,
  };
}

// ============ Recording ============

export interface RecordSignoffInput {
  ustn: string;
  milestoneKey: string;
  signerGtid: string;
  signerRole: string;
  note?: string;
  source?: string;
}

export interface RecordSignoffResult {
  recorded: boolean;
  duplicate: boolean;
  state: QuorumEval | null;
}

/** Record a signoff (idempotent) and return the resulting quorum state. */
export async function recordSignoff(
  input: RecordSignoffInput,
): Promise<RecordSignoffResult> {
  let duplicate = false;
  let recorded = false;
  try {
    const existing = await db.quorumSignoff.findUnique({
      where: {
        ustn_milestoneKey_signerGtid: {
          ustn: input.ustn,
          milestoneKey: input.milestoneKey,
          signerGtid: input.signerGtid,
        },
      },
    });
    if (existing) {
      duplicate = true;
    } else {
      await db.quorumSignoff.create({
        data: {
          ustn: input.ustn,
          milestoneKey: input.milestoneKey,
          signerGtid: input.signerGtid,
          signerRole: input.signerRole,
          note: input.note || null,
          source: input.source || "PORTAL_ACTION",
        },
      });
      recorded = true;

      // Tamper-evident consensus trail on the immutable event spine.
      // appendEvent is internally guarded (never throws into callers) and
      // idempotent via idempotencyKey.
      await appendEvent({
        ustn: input.ustn,
        eventType: "QUORUM_SIGNOFF_RECORDED",
        eventTypeCategory: "CONFIRMATION",
        sourceSystem: "SGTX",
        actor: input.signerGtid,
        sourceReference: input.signerGtid,
        idempotencyKey: `quorum:${input.ustn}:${input.milestoneKey}:${input.signerGtid}`,
        notes: `Quorum signoff recorded: ${input.signerRole} (${input.signerGtid}) signed ${input.milestoneKey}${input.note ? ` — ${input.note}` : ""}`,
      });
    }
  } catch (err: any) {
    logger.warn("[quorum-consensus] signoff persistence failed (non-blocking)", {
      error: err?.message,
    });
  }

  const state = await evaluateQuorum(input.ustn, input.milestoneKey);
  return { recorded, duplicate, state };
}

// ============ Binding gate ============

export interface QuorumGate {
  allowed: boolean;
  reason?: string;
  state: QuorumEval | null;
}

/**
 * ADVISORY (default): always allowed — the quorum gap is surfaced on the
 * consensus panels.
 * BINDING: only when PlatformFeatureToggle "quorum_consensus" is active AND
 * its config carries { "binding": true }. Then an unmet quorum blocks the
 * advance (callers must check BEFORE writing any state).
 */
export async function isQuorumBinding(): Promise<boolean> {
  try {
    const toggle = await db.platformFeatureToggle.findUnique({
      where: { featureKey: "quorum_consensus" },
    });
    if (!toggle || !toggle.isActive) return false;
    const cfg = toggle.config ? JSON.parse(toggle.config) : {};
    return cfg.binding === true;
  } catch {
    return false;
  }
}

export async function quorumGate(ustn: string, milestoneKey: string): Promise<QuorumGate> {
  const state = await evaluateQuorum(ustn, milestoneKey);
  const binding = await isQuorumBinding();
  if (!binding || !state) return { allowed: true, state };
  if (state.met) return { allowed: true, state };
  return {
    allowed: false,
    reason: `Consensus quorum not met (${state.signature}) — pending: ${state.pendingRoles.join(", ")}. Quorum consensus is in BINDING mode: the advance requires the missing portal signoff(s).`,
    state,
  };
}

// ============ Aggregate views ============

export interface ConsensusTradeState {
  ustn: string;
  tradeStatus: string;
  policies: (QuorumEval & { reached: boolean })[];
  consensusStrength: number; // 0-100: share of reached policies that are met
}

/** Full consensus state for one trade across every policy. */
export async function consensusStateForTrade(ustn: string): Promise<ConsensusTradeState | null> {
  const trade = await db.trade.findUnique({
    where: { ustn },
    select: { id: true, status: true, phase: true },
  });
  if (!trade) return null;

  const milestones = await db.milestone.findMany({
    where: { ustn, status: "CONFIRMED" },
    select: { type: true },
  });
  const confirmedTypes = new Set(milestones.map((m) => m.type));

  const policies: (QuorumEval & { reached: boolean })[] = [];
  for (const policy of QUORUM_POLICIES) {
    const evalState = await evaluateQuorum(ustn, policy.key);
    if (!evalState) continue;
    let reached: boolean;
    if (policy.key.startsWith("MILESTONE:")) {
      reached = confirmedTypes.has(policy.key.slice("MILESTONE:".length));
    } else {
      // Settlement policies are reached once the trade enters settlement
      // phases (phase 6+) or is settled.
      reached = trade.phase >= 6 || trade.status === "SETTLED";
    }
    policies.push({ ...evalState, reached });
  }

  const reachedPolicies = policies.filter((p) => p.reached);
  const consensusStrength =
    reachedPolicies.length === 0
      ? 100
      : Math.round((reachedPolicies.filter((p) => p.met).length / reachedPolicies.length) * 100);

  return { ustn, tradeStatus: trade.status, policies, consensusStrength };
}

export interface NetworkConsensusStats {
  signoffsRecorded30d: number;
  milestonesConfirmed30d: number;
  quorumMet30d: number;
  unilateralAdvances30d: number;
  averageQuorumStrength: number;
  recent: {
    ustn: string;
    milestoneKey: string;
    signature: string;
    met: boolean;
    unilateral: boolean;
    signedBy: QuorumSignoffView[];
  }[];
}

/** Network-level consensus statistics (last 30 days). */
export async function networkConsensusStats(): Promise<NetworkConsensusStats> {
  const since = new Date(Date.now() - 30 * 24 * 3600 * 1000);

  const signoffs = await db.quorumSignoff.count({
    where: { signedAt: { gte: since } },
  });

  const recentMilestones = await db.milestone.findMany({
    where: { confirmedAt: { gte: since }, status: "CONFIRMED" },
    orderBy: { confirmedAt: "desc" },
    take: 200,
    select: { ustn: true, type: true },
  });

  const recentMap = new Map<string, string[]>();
  for (const m of recentMilestones) {
    const list = recentMap.get(m.ustn) || [];
    if (!list.includes(m.type)) list.push(m.type);
    recentMap.set(m.ustn, list);
  }

  let quorumMet = 0;
  let unilateral = 0;
  const recent: NetworkConsensusStats["recent"] = [];
  for (const [ustn, types] of recentMap) {
    for (const type of types) {
      const key = `MILESTONE:${type}`;
      if (!getQuorumPolicy(key)) continue;
      const state = await evaluateQuorum(ustn, key);
      if (!state) continue;
      if (state.met) quorumMet += 1;
      else unilateral += 1;
      if (recent.length < 25) {
        recent.push({
          ustn,
          milestoneKey: key,
          signature: state.signature,
          met: state.met,
          unilateral: state.unilateral,
          signedBy: state.buckets.flatMap((b) => b.signers),
        });
      }
    }
  }

  const evaluated = quorumMet + unilateral;
  return {
    signoffsRecorded30d: signoffs,
    milestonesConfirmed30d: recentMilestones.length,
    quorumMet30d: quorumMet,
    unilateralAdvances30d: unilateral,
    averageQuorumStrength:
      evaluated === 0
        ? 100
        : Math.round((quorumMet / evaluated) * 100),
    recent: recent.slice(0, 25),
  };
}
