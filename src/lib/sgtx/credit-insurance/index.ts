// ═══════════════════════════════════════════════════════════════════════════
// SGTX — PER-SHIPMENT TRADE CREDIT INSURANCE ENGINE (N5, innovation cycle 2)
// ═══════════════════════════════════════════════════════════════════════════
//
// R1 competitive gap #1: "no incumbent prices TCI off live cargo state;
// SGTX's QC/customs/trust data is the underwriting moat."
//
// Classic trade credit insurance prices off buyer country ratings, sector
// tables and annual turnover declarations that are months stale. This engine
// underwrites PER SHIPMENT against the live SGTX record of the cargo itself:
//
//   cargo state (what incumbents never see):
//     QC inspection verdicts  (QcInspection.result PASS ....... +35 pts)
//     lab certification        (LabTest.passFail PASS .......... +20 pts)
//     customs clearance state  (CustomsDeclaration CLEARED ..... +25 pts)
//     milestones met           (Milestone confirmed ........ up to +20 pts)
//     disputed / service-hold  (disputed invoices, active
//                               Dispute rows, §4 service holds → subtract)
//
//   counterparty trust (the TRI passport moat):
//     trustScoreInput from the BUYER's TrustPassport triScore
//     (0-1000 → 0-100; fallback 50 when no passport exists)
//
//   combined score = 0.5 × trust + 0.5 × cargo
//     LOW ≥ 80 · MEDIUM ≥ 60 · HIGH ≥ 40 · (below 40 stays HIGH — the worst
//     insurable band) · UNINSURABLE when either party is on §4 service hold
//     or the trade carries a disputed-invoice / active-dispute flag.
//
//   premium curve (deterministic — no randomness anywhere):
//     base rate by band: LOW 0.35% · MEDIUM 0.60% · HIGH 1.10%
//     ± 0.05% per 5 coverage-points away from the 90% anchor
//     (higher coverage loads the rate, lower coverage relieves it),
//     floored at 0.20%. premiumUsd = tradeValue × coverage% × rate.
//
// Fail-soft policy: missing QC/lab/customs/milestone data contributes a
// NEUTRAL 0 points (never blocks a quote); a failing party-standing lookup is
// treated as no hold (per-action gates re-verify). Only an unresolvable trade
// reference (404) aborts underwriting.
// ═══════════════════════════════════════════════════════════════════════════

import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";
import { assessPartyStanding } from "@/lib/sgtx/party-standing";
import type { StandingAssessment } from "@/lib/sgtx/party-standing";
import type { InsuranceQuote } from "@prisma/client";

// ── Bands & the deterministic premium curve ─────────────────────────────────

export const RISK_BANDS = ["LOW", "MEDIUM", "HIGH", "UNINSURABLE"] as const;
export type RiskBand = (typeof RISK_BANDS)[number];

export const BASE_RATE_PCT: Record<Exclude<RiskBand, "UNINSURABLE">, number> = {
  LOW: 0.35,
  MEDIUM: 0.6,
  HIGH: 1.1,
};

export const PREMIUM_CURVE = {
  anchorCoveragePct: 90,
  stepCoveragePoints: 5,
  stepRatePct: 0.05,
  minRatePct: 0.2,
} as const;

// ── Cargo-state point schedule (per N5 spec) ────────────────────────────────

const PTS = {
  QC_PASS: 35,
  LAB_CERTIFIED: 20,
  CUSTOMS_CLEARED: 25,
  MILESTONES_MAX: 20,
  DISPUTE_ITEM: -15, // each disputed invoice or active dispute row
  CUSTOMS_HELD: -10, // any customs declaration in HELD state
  SERVICE_HOLD_PARTY: -10, // each trade party on §4 service hold
} as const;

const MET_MILESTONE_STATUS = new Set(["CONFIRMED", "AUTO_CONFIRMED"]);
const ACTIVE_DISPUTE_STATUS = new Set(["FILED", "MEDIATION", "ARBITRATION", "ESCALATED"]);

// ── Public types ────────────────────────────────────────────────────────────

export type CargoStateBreakdown = {
  /** points contributed by QC inspection verdicts (0 or +35) */
  qcVerdicts: number;
  /** points contributed by completed lab certifications (0 or +20) */
  labCertified: number;
  /** points contributed by customs state (+25 cleared / -10 held / 0 other) */
  customsState: number;
  /** points contributed by confirmed logistics milestones (0..20) */
  milestonesMet: number;
  /** negative points from disputed invoices / active disputes */
  disputedInvoices: number;
};

export type CargoStateSignals = {
  qcTotal: number;
  qcPassed: number;
  qcFailed: number;
  qcConditional: number;
  qcPending: number;
  labTotal: number;
  labPassed: number;
  labFailed: number;
  labPending: number;
  customsTotal: number;
  customsCleared: number;
  customsHeld: number;
  milestonesTotal: number;
  milestonesConfirmed: number;
  disputedInvoiceCount: number;
  activeDisputeCount: number;
  /** GTIDs of trade parties currently on §4 service hold */
  serviceHoldParties: string[];
  /** negative points contributed by service-held parties */
  serviceHoldPenalty: number;
};

export type CargoStateAssessment = {
  ustn: string;
  /** 0-100 — verified cargo state score (0 = no verified signal, neutral) */
  cargoStateScore: number;
  breakdown: CargoStateBreakdown;
  signals: CargoStateSignals;
  /** false when the trade has no QC/lab/customs/milestone/invoice/dispute rows at all */
  dataComplete: boolean;
  partyStandings: {
    buyer: StandingAssessment | null;
    seller: StandingAssessment | null;
  };
  assessedAt: string;
};

export type UninsurableReason = {
  code: "PARTY_SERVICE_HOLD" | "ACTIVE_DISPUTE";
  detail: string;
  parties?: string[];
};

export type PremiumCurveDetail = {
  coveragePercent: number;
  anchorCoveragePct: number;
  stepsFromAnchor: number;
  baseRatePct: number;
  coverageAdjustmentPct: number;
  direction: "LOAD" | "RELIEF" | "NONE";
  rateFloorApplied: boolean;
  rateAppliedPct: number;
};

export type UnderwritingAssessment = {
  ustn: string;
  buyerGtid: string;
  sellerGtid: string;
  commodity: string;
  tradeStatus: string;
  trustScoreInput: number;
  trustSource: "TRI_PASSPORT" | "FALLBACK_50";
  cargoStateScore: number;
  combinedScore: number;
  riskBand: RiskBand;
  uninsurableReason: UninsurableReason | null;
  premiumCurve: PremiumCurveDetail | null;
  breakdown: CargoStateBreakdown;
  signals: CargoStateSignals;
  partyStandings: CargoStateAssessment["partyStandings"];
  assessedAt: string;
};

export type UnderwriteResult = {
  quote: InsuranceQuote;
  assessment: UnderwritingAssessment;
};

// ── Errors ─────────────────────────────────────────────────────────────────

/**
 * State-conflict error → HTTP 409 (bind on non-QUOTED / UNINSURABLE quotes).
 * The route checks this class BEFORE mapDomainError (which maps
 * "cannot bind" messages to 400; the N5 contract requires 409).
 */
export class InsuranceConflictError extends Error {
  readonly status = 409 as const;
  constructor(message: string) {
    super(message);
    this.name = "InsuranceConflictError";
  }
}

// ── Small helpers ───────────────────────────────────────────────────────────

function clampScore(v: number, min = 0, max = 100): number {
  if (!Number.isFinite(v)) return min;
  return Math.min(max, Math.max(min, v));
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function round4(v: number): number {
  return Math.round(v * 10000) / 10000;
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

// ── Cargo-state assessment ──────────────────────────────────────────────────

/**
 * Assess the live cargo state of a trade from its real QC verdicts, lab
 * certifications, customs declarations, milestone confirmations, invoice
 * dispute flags and active dispute rows (plus §4 party service holds).
 * Fail-soft: missing data is NEUTRAL (0 points); internal errors degrade to
 * a neutral assessment rather than throwing. Unknown USTN throws
 * "Trade ... not found" (→ 404 through the route).
 */
export async function assessCargoState(ustn: string): Promise<CargoStateAssessment> {
  const trade = await db.trade.findUnique({
    where: { ustn },
    select: { id: true, ustn: true, buyerGtid: true, sellerGtid: true },
  });
  if (!trade) {
    throw new Error(`Trade ${ustn} not found`);
  }
  return assessCargoStateForTrade(trade);
}

async function assessCargoStateForTrade(trade: {
  id: string;
  ustn: string;
  buyerGtid: string;
  sellerGtid: string;
}): Promise<CargoStateAssessment> {
  const neutral = (): CargoStateAssessment => ({
    ustn: trade.ustn,
    cargoStateScore: 0,
    breakdown: {
      qcVerdicts: 0,
      labCertified: 0,
      customsState: 0,
      milestonesMet: 0,
      disputedInvoices: 0,
    },
    signals: {
      qcTotal: 0, qcPassed: 0, qcFailed: 0, qcConditional: 0, qcPending: 0,
      labTotal: 0, labPassed: 0, labFailed: 0, labPending: 0,
      customsTotal: 0, customsCleared: 0, customsHeld: 0,
      milestonesTotal: 0, milestonesConfirmed: 0,
      disputedInvoiceCount: 0, activeDisputeCount: 0,
      serviceHoldParties: [],
      serviceHoldPenalty: 0,
    },
    dataComplete: false,
    partyStandings: { buyer: null, seller: null },
    assessedAt: new Date().toISOString(),
  });

  try {
    const [qcRows, labRows, customsRows, milestoneRows, invoiceRows, disputeRows] =
      await Promise.all([
        db.qcInspection.findMany({
          where: { tradeId: trade.id },
          select: { status: true, result: true },
        }),
        db.labTest.findMany({
          where: { tradeId: trade.id },
          select: { status: true, passFail: true },
        }),
        db.customsDeclaration.findMany({
          where: { tradeId: trade.id },
          select: { status: true, clearedAt: true },
        }),
        db.milestone.findMany({
          where: { ustn: trade.ustn },
          select: { status: true },
        }),
        db.invoice.findMany({
          where: { tradeId: trade.id },
          select: { status: true, disputed: true },
        }),
        db.dispute.findMany({
          where: { tradeId: trade.id },
          select: { status: true },
        }),
      ]);

    // ── QC verdicts (+35 when at least one completed PASS and no FAIL) ──
    const qcPassed = qcRows.filter(
      (q) => q.status === "COMPLETED" && q.result === "PASS",
    ).length;
    const qcFailed = qcRows.filter((q) => q.result === "FAIL").length;
    const qcConditional = qcRows.filter((q) => q.result === "CONDITIONAL_PASS").length;
    const qcPending = Math.max(qcRows.length - qcPassed - qcFailed - qcConditional, 0);
    const qcPoints = qcPassed > 0 && qcFailed === 0 ? PTS.QC_PASS : 0;

    // ── Lab certification (+20 when at least one completed PASS and no FAIL)
    const labPassed = labRows.filter(
      (l) => l.status === "COMPLETED" && l.passFail === "PASS",
    ).length;
    const labFailed = labRows.filter((l) => l.passFail === "FAIL").length;
    const labPending = Math.max(labRows.length - labPassed - labFailed, 0);
    const labPoints = labPassed > 0 && labFailed === 0 ? PTS.LAB_CERTIFIED : 0;

    // ── Customs state (+25 CLEARED / -10 HELD / 0 otherwise) ──
    const customsCleared = customsRows.filter((c) => c.status === "CLEARED").length;
    const customsHeld = customsRows.filter((c) => c.status === "HELD").length;
    const customsPoints =
      customsCleared > 0
        ? PTS.CUSTOMS_CLEARED
        : customsHeld > 0
          ? PTS.CUSTOMS_HELD
          : 0;

    // ── Milestones met (up to +20, proportional to confirmed/total) ──
    const milestonesTotal = milestoneRows.length;
    const milestonesConfirmed = milestoneRows.filter((m) =>
      MET_MILESTONE_STATUS.has(m.status),
    ).length;
    const milestonePoints =
      milestonesTotal > 0
        ? Math.round((PTS.MILESTONES_MAX * milestonesConfirmed) / milestonesTotal)
        : 0;

    // ── Disputed invoices / active disputes (subtract) ──
    const disputedInvoiceCount = invoiceRows.filter(
      (i) => i.disputed === true || i.status === "DISPUTED",
    ).length;
    const activeDisputeCount = disputeRows.filter((d) =>
      ACTIVE_DISPUTE_STATUS.has(d.status),
    ).length;
    const disputePoints =
      PTS.DISPUTE_ITEM * (disputedInvoiceCount + activeDisputeCount);

    // ── §4 party service holds (subtract; fail-open on assessment error) ──
    const [buyerStanding, sellerStanding] = await Promise.all([
      assessPartyStanding(trade.buyerGtid).catch((e) => {
        logger.warn("[credit-insurance] buyer standing assessment failed (fail-open)", {
          ustn: trade.ustn,
          gtid: trade.buyerGtid,
          error: String(e),
        });
        return null;
      }),
      assessPartyStanding(trade.sellerGtid).catch((e) => {
        logger.warn("[credit-insurance] seller standing assessment failed (fail-open)", {
          ustn: trade.ustn,
          gtid: trade.sellerGtid,
          error: String(e),
        });
        return null;
      }),
    ]);
    const serviceHoldParties: string[] = [];
    if (buyerStanding?.onServiceHold) serviceHoldParties.push(trade.buyerGtid);
    if (sellerStanding?.onServiceHold) serviceHoldParties.push(trade.sellerGtid);
    const serviceHoldPenalty = PTS.SERVICE_HOLD_PARTY * serviceHoldParties.length;

    const raw =
      qcPoints +
      labPoints +
      customsPoints +
      milestonePoints +
      disputePoints +
      serviceHoldPenalty;
    const cargoStateScore = clampScore(raw);

    const dataComplete =
      qcRows.length +
        labRows.length +
        customsRows.length +
        milestoneRows.length +
        invoiceRows.length +
        disputeRows.length >
      0;

    return {
      ustn: trade.ustn,
      cargoStateScore,
      breakdown: {
        qcVerdicts: qcPoints,
        labCertified: labPoints,
        customsState: customsPoints,
        milestonesMet: milestonePoints,
        disputedInvoices: disputePoints,
      },
      signals: {
        qcTotal: qcRows.length,
        qcPassed,
        qcFailed,
        qcConditional,
        qcPending,
        labTotal: labRows.length,
        labPassed,
        labFailed,
        labPending,
        customsTotal: customsRows.length,
        customsCleared,
        customsHeld,
        milestonesTotal,
        milestonesConfirmed,
        disputedInvoiceCount,
        activeDisputeCount,
        serviceHoldParties,
        serviceHoldPenalty,
      },
      dataComplete,
      partyStandings: { buyer: buyerStanding, seller: sellerStanding },
      assessedAt: new Date().toISOString(),
    };
  } catch (e: any) {
    logger.warn(
      "[credit-insurance] cargo-state assessment failed — returning neutral (fail-soft)",
      { ustn: trade.ustn, error: String(e?.message || e) },
    );
    return neutral();
  }
}

// ── Trust score input (buyer TRI passport) ──────────────────────────────────

async function trustScoreForBuyer(
  buyerGtid: string,
): Promise<{ trustScoreInput: number; trustSource: "TRI_PASSPORT" | "FALLBACK_50" }> {
  try {
    const passport = await db.trustPassport.findUnique({
      where: { tenantGtid: buyerGtid },
      select: { triScore: true },
    });
    if (passport && typeof passport.triScore === "number" && passport.triScore > 0) {
      // TRI is 0-1000 → normalize to 0-100.
      return {
        trustScoreInput: round1(clampScore(passport.triScore / 10)),
        trustSource: "TRI_PASSPORT",
      };
    }
  } catch (e: any) {
    logger.warn("[credit-insurance] TRI passport lookup failed — using fallback 50", {
      buyerGtid,
      error: String(e?.message || e),
    });
  }
  return { trustScoreInput: 50, trustSource: "FALLBACK_50" };
}

// ── Risk band & premium curve (pure) ────────────────────────────────────────

function deriveRiskBand(
  combinedScore: number,
  cargo: CargoStateAssessment,
): { riskBand: RiskBand; uninsurableReason: UninsurableReason | null } {
  const holdParties = cargo.signals.serviceHoldParties;
  if (holdParties.length > 0) {
    const held = holdParties
      .map((g) => {
        const s =
          cargo.partyStandings.buyer?.partyGtid === g
            ? cargo.partyStandings.buyer
            : cargo.partyStandings.seller;
        return `${g} (${s?.state ?? "SERVICE_HOLD"}, ${s?.blockingOverdueCount ?? 0} blocking overdue)`;
      })
      .join("; ");
    return {
      riskBand: "UNINSURABLE",
      uninsurableReason: {
        code: "PARTY_SERVICE_HOLD",
        detail:
          `Trade party on SGTX §4 service hold: ${held}. Baseline §4.2 blocks new ` +
          `credit utilization — no trade credit coverage can be offered until every ` +
          `blocking obligation is settled or beneficiary-extended to current.`,
        parties: holdParties,
      },
    };
  }

  const disputeFlag =
    cargo.signals.disputedInvoiceCount > 0 || cargo.signals.activeDisputeCount > 0;
  if (disputeFlag) {
    return {
      riskBand: "UNINSURABLE",
      uninsurableReason: {
        code: "ACTIVE_DISPUTE",
        detail:
          `Trade carries a disputed-invoice / active-dispute flag ` +
          `(${cargo.signals.disputedInvoiceCount} disputed invoice(s), ` +
          `${cargo.signals.activeDisputeCount} active dispute row(s)) — ` +
          `the subject receivable's validity is contested; coverage deferred until resolution.`,
      },
    };
  }

  if (combinedScore >= 80) return { riskBand: "LOW", uninsurableReason: null };
  if (combinedScore >= 60) return { riskBand: "MEDIUM", uninsurableReason: null };
  return { riskBand: "HIGH", uninsurableReason: null }; // <40 stays HIGH: worst insurable band
}

function computePremiumCurve(
  riskBand: RiskBand,
  coveragePercent: number,
): { curve: PremiumCurveDetail | null; premiumRatePct: number } {
  if (riskBand === "UNINSURABLE") {
    return { curve: null, premiumRatePct: 0 };
  }
  const base = BASE_RATE_PCT[riskBand];
  const steps = Math.floor(
    Math.abs(coveragePercent - PREMIUM_CURVE.anchorCoveragePct) /
      PREMIUM_CURVE.stepCoveragePoints,
  );
  const adjustment = round4(PREMIUM_CURVE.stepRatePct * steps);
  const direction: PremiumCurveDetail["direction"] =
    coveragePercent > PREMIUM_CURVE.anchorCoveragePct
      ? "LOAD"
      : coveragePercent < PREMIUM_CURVE.anchorCoveragePct
        ? "RELIEF"
        : "NONE";
  let rate = round4(
    direction === "LOAD"
      ? base + adjustment
      : direction === "RELIEF"
        ? base - adjustment
        : base,
  );
  let floorApplied = false;
  if (rate < PREMIUM_CURVE.minRatePct) {
    rate = PREMIUM_CURVE.minRatePct;
    floorApplied = true;
  }
  return {
    curve: {
      coveragePercent,
      anchorCoveragePct: PREMIUM_CURVE.anchorCoveragePct,
      stepsFromAnchor: steps,
      baseRatePct: base,
      coverageAdjustmentPct: adjustment,
      direction,
      rateFloorApplied: floorApplied,
      rateAppliedPct: rate,
    },
    premiumRatePct: rate,
  };
}

// ── Exclusions (deterministic from real cargo signals) ──────────────────────

function deriveExclusions(
  riskBand: RiskBand,
  signals: CargoStateSignals,
): string[] {
  const exclusions: string[] = ["PRE_EXISTING_DISPUTES_AND_SERVICE_HOLDS"];
  if (riskBand === "UNINSURABLE") {
    exclusions.push("COVERAGE_NOT_OFFERED_UNINSURABLE_RISK");
    return exclusions;
  }
  if (signals.qcPassed === 0) {
    exclusions.push("UNVERIFIED_PRE_SHIPMENT_QUALITY_AT_BINDING");
  }
  if (signals.labPassed === 0) {
    exclusions.push("CARGO_NOT_LAB_CERTIFIED_AT_BINDING");
  }
  if (signals.customsCleared === 0) {
    exclusions.push("CUSTOMS_HOLD_SEIZURE_AND_REEXPORT_LOSSES");
  }
  if (
    signals.milestonesTotal === 0 ||
    signals.milestonesConfirmed < signals.milestonesTotal
  ) {
    exclusions.push("UNCONFIRMED_TRANSIT_MILESTONE_PERILS");
  }
  return exclusions;
}

// ── Quote ID (deterministic daily sequence: TCI-YYYYMMDD-NNN) ───────────────

async function nextQuoteId(): Promise<string> {
  const ymd = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const prefix = `TCI-${ymd}-`;
  let seq =
    (await db.insuranceQuote.count({
      where: { quoteId: { startsWith: prefix } },
    })) + 1;
  // Retry on unique collisions (concurrent inserts) — no randomness used.
  for (let attempt = 0; attempt < 20; attempt++) {
    const quoteId = `${prefix}${String(seq).padStart(3, "0")}`;
    const exists = await db.insuranceQuote.findUnique({
      where: { quoteId },
      select: { id: true },
    });
    if (!exists) return quoteId;
    seq += 1;
  }
  // Extremely unlikely fallback: millisecond suffix keeps uniqueness deterministic.
  return `${prefix}${String(new Date().getUTCMilliseconds()).padStart(3, "0")}`;
}

// ── Underwrite ──────────────────────────────────────────────────────────────

/**
 * Underwrite per-shipment trade credit insurance for a trade.
 *
 * @param input.ustn            the trade USTN (must exist — else "Trade not found" → 404)
 * @param input.coveragePercent optional coverage 1-100 (default 90)
 *
 * Returns the persisted InsuranceQuote (status QUOTED) plus the full
 * underwriting assessment (cargo breakdown, party standings, premium curve).
 * UNINSURABLE outcomes are still persisted (rate/premium 0) so the decision
 * is auditable; binding them is refused with 409.
 */
export async function underwrite(input: {
  ustn: string;
  coveragePercent?: number;
}): Promise<UnderwriteResult> {
  const ustn = String(input?.ustn || "").trim();
  if (!ustn) {
    throw new Error("invalid underwrite request: ustn is required");
  }

  const coveragePercent =
    input?.coveragePercent === undefined || input?.coveragePercent === null
      ? PREMIUM_CURVE.anchorCoveragePct
      : Number(input.coveragePercent);
  if (!Number.isFinite(coveragePercent) || coveragePercent < 1 || coveragePercent > 100) {
    throw new Error(
      `invalid coveragePercent: must be a number between 1 and 100 (got ${String(
        input?.coveragePercent,
      )})`,
    );
  }

  const trade = await db.trade.findUnique({
    where: { ustn },
    select: {
      id: true,
      ustn: true,
      buyerGtid: true,
      sellerGtid: true,
      tradeValueUsd: true,
      status: true,
      commodity: true,
    },
  });
  if (!trade) {
    throw new Error(`Trade ${ustn} not found`);
  }

  const cargo = await assessCargoStateForTrade(trade);
  const { trustScoreInput, trustSource } = await trustScoreForBuyer(trade.buyerGtid);
  const combinedScore = round1(0.5 * trustScoreInput + 0.5 * cargo.cargoStateScore);

  const { riskBand, uninsurableReason } = deriveRiskBand(combinedScore, cargo);
  const { curve, premiumRatePct } = computePremiumCurve(riskBand, coveragePercent);
  // premiumUsd = tradeValue × coverage% × rate — the rate is a PERCENT, so the
  // applied multiplier is rate/100 (e.g. 1.10% → 0.011).
  const premiumUsd =
    riskBand === "UNINSURABLE"
      ? 0
      : round2(
          trade.tradeValueUsd * (coveragePercent / 100) * (premiumRatePct / 100),
        );
  const exclusions = deriveExclusions(riskBand, cargo.signals);

  const quoteId = await nextQuoteId();
  const quote = await db.insuranceQuote.create({
    data: {
      quoteId,
      ustn: trade.ustn,
      tradeValueUsd: trade.tradeValueUsd,
      coveragePercent,
      premiumRatePct,
      premiumUsd,
      cargoStateScore: cargo.cargoStateScore,
      trustScoreInput,
      riskBand,
      exclusions: JSON.stringify(exclusions),
      status: "QUOTED",
    },
  });

  logger.info("[credit-insurance] quote issued", {
    quoteId: quote.quoteId,
    ustn,
    riskBand,
    trustScoreInput,
    cargoStateScore: cargo.cargoStateScore,
    combinedScore,
    premiumRatePct,
    premiumUsd,
  });

  const assessment: UnderwritingAssessment = {
    ustn: trade.ustn,
    buyerGtid: trade.buyerGtid,
    sellerGtid: trade.sellerGtid,
    commodity: trade.commodity,
    tradeStatus: trade.status,
    trustScoreInput,
    trustSource,
    cargoStateScore: cargo.cargoStateScore,
    combinedScore,
    riskBand,
    uninsurableReason,
    premiumCurve: curve,
    breakdown: cargo.breakdown,
    signals: cargo.signals,
    partyStandings: cargo.partyStandings,
    assessedAt: cargo.assessedAt,
  };

  return { quote, assessment };
}

// ── Bind ─────────────────────────────────────────────────────────────────────

/**
 * Bind a QUOTED policy → status BOUND + boundAt.
 * 404 when the quote is unknown; 409 (InsuranceConflictError) when the quote
 * is not in QUOTED status or is UNINSURABLE.
 */
export async function bindPolicy(quoteId: string): Promise<InsuranceQuote> {
  const id = String(quoteId || "").trim();
  if (!id) {
    throw new Error("invalid bind request: quoteId is required");
  }
  const quote = await db.insuranceQuote.findUnique({ where: { quoteId: id } });
  if (!quote) {
    throw new Error(`Insurance quote not found: ${id}`);
  }
  if (quote.riskBand === "UNINSURABLE") {
    throw new InsuranceConflictError(
      `cannot bind policy ${id}: quote is UNINSURABLE — no coverage was offered, only a refusal record`,
    );
  }
  if (quote.status !== "QUOTED") {
    throw new InsuranceConflictError(
      `cannot bind policy ${id}: quote status is ${quote.status} — only QUOTED quotes can be bound`,
    );
  }
  const bound = await db.insuranceQuote.update({
    where: { id: quote.id },
    data: { status: "BOUND", boundAt: new Date() },
  });
  logger.info("[credit-insurance] policy bound", {
    quoteId: bound.quoteId,
    ustn: bound.ustn,
    premiumUsd: bound.premiumUsd,
  });
  return bound;
}

// ── Reads ───────────────────────────────────────────────────────────────────

export async function quotesForTrade(ustn: string): Promise<InsuranceQuote[]> {
  return db.insuranceQuote.findMany({
    where: { ustn: String(ustn || "").trim() },
    orderBy: { createdAt: "desc" },
  });
}

export async function listQuotes(limit = 20): Promise<InsuranceQuote[]> {
  const take = Math.min(Math.max(Math.floor(limit) || 20, 1), 100);
  return db.insuranceQuote.findMany({
    orderBy: { createdAt: "desc" },
    take,
  });
}

export type InsuranceStats = {
  totalQuotes: number;
  byBand: { LOW: number; MEDIUM: number; HIGH: number; UNINSURABLE: number };
  boundCount: number;
  boundPremiumUsd: number;
  totalPremiumUsd: number;
  avgRatePct: number;
  avgCargoStateScore: number;
  avgTrustScoreInput: number;
  voidedCount: number;
  generatedAt: string;
};

export async function insuranceStats(): Promise<InsuranceStats> {
  const quotes = await db.insuranceQuote.findMany({
    select: {
      riskBand: true,
      status: true,
      premiumUsd: true,
      premiumRatePct: true,
      cargoStateScore: true,
      trustScoreInput: true,
    },
  });
  // VOIDED quotes (superseded / corrected records) stay in totalQuotes for the
  // audit trail but are excluded from every premium/rate aggregate.
  const live = quotes.filter((q) => q.status !== "VOIDED");
  const byBand = { LOW: 0, MEDIUM: 0, HIGH: 0, UNINSURABLE: 0 };
  let boundCount = 0;
  let boundPremiumUsd = 0;
  let totalPremiumUsd = 0;
  let rateSum = 0;
  let rateCount = 0;
  let cargoSum = 0;
  let trustSum = 0;
  for (const q of live) {
    if (q.riskBand in byBand) byBand[q.riskBand as keyof typeof byBand] += 1;
    if (q.status === "BOUND") {
      boundCount += 1;
      boundPremiumUsd += q.premiumUsd || 0;
    }
    totalPremiumUsd += q.premiumUsd || 0;
    if (q.premiumRatePct && q.premiumRatePct > 0) {
      rateSum += q.premiumRatePct;
      rateCount += 1;
    }
    cargoSum += q.cargoStateScore || 0;
    trustSum += q.trustScoreInput || 0;
  }
  return {
    totalQuotes: quotes.length,
    byBand,
    boundCount,
    boundPremiumUsd: round2(boundPremiumUsd),
    totalPremiumUsd: round2(totalPremiumUsd),
    avgRatePct: rateCount > 0 ? round4(rateSum / rateCount) : 0,
    avgCargoStateScore: live.length > 0 ? round1(cargoSum / live.length) : 0,
    avgTrustScoreInput: live.length > 0 ? round1(trustSum / live.length) : 0,
    voidedCount: quotes.length - live.length,
    generatedAt: new Date().toISOString(),
  };
}

// ── Serialization helper (exclusions JSON → array, dates → ISO) ────────────

export function toPublicQuote(q: InsuranceQuote) {
  let exclusionsList: string[] = [];
  try {
    const parsed = JSON.parse(q.exclusions || "[]");
    if (Array.isArray(parsed)) exclusionsList = parsed.map((x) => String(x));
  } catch {
    exclusionsList = [];
  }
  return {
    ...q,
    exclusionsList,
    createdAt: new Date(q.createdAt).toISOString(),
    boundAt: q.boundAt ? new Date(q.boundAt).toISOString() : null,
  };
}
