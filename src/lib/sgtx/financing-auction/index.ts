// ═══════════════════════════════════════════════════════════════════════════
// SGTX — Cargo-State-Aware Financing Auction Engine (Innovation Cycle 2, N2)
// ═══════════════════════════════════════════════════════════════════════════
//
// Research basis (docs/strategy/INNOVATION-ROADMAP-2026-11-18.md, backlog N2,
// score 9.0): R1 gap #2 — "cargo-state-aware multi-bank financing auction —
// nobody prices financing off live QC/customs state; Mitigram only does
// pricing RFQs. SGTX has the data."
//
// WHAT THIS ENGINE DOES (deterministic — zero randomness anywhere):
//
//   1. snapshotCargoState(ustn) — collapses the LIVE verified cargo state
//      (QC verdicts, lab certifications, customs declarations, confirmed
//      milestones, buyer/seller TRI scores, invoice health) into one
//      auditable JSON snapshot. Every source is fail-soft: an empty table
//      degrades to neutral values, never throws.
//
//   2. computeStateAdjustBps(snapshot) — converts the snapshot into a signed
//      basis-point pricing delta vs the network baseline (documented ladder,
//      clamped ±120):
//        customs CLEARED            −15 bps  (goods released, collateral safe)
//        QC PASS                     −10 bps  (quality corroborated by 3rd portal)
//        lab certified (PASS)         −5 bps  (test evidence on file)
//        disputed invoice            +40 bps  (commercial paper contested)
//        customs service-hold (HELD) +80 bps  (cargo seized / not releasable)
//
//   3. openAuction() — a borrower (trade party) opens a reverse auction:
//      banks + PFIs compete to FINANCE a verified shipment. The snapshot is
//      frozen into cargoStateJson at open time so every later bid is priced
//      against the exact published state (no mid-auction state drift).
//
//   4. placeBid() — financier bids (apr, amount). matchScore 0-100:
//        preference fit   50 pts (amount 20 + trust 15 + commodity 10 + stage 5)
//        cargo-state       30 pts (QC 8 + lab 6 + customs 8 + milestones 4 + invoices 4)
//        fraud-radar       −(MEDIUM 25 / HIGH 45 / CRITICAL 70) per distinct
//                          open finding on the buyer/seller GTIDs
//      A financier with its own CRITICAL fraud finding (or sanctions flag,
//       or non-BANK/PFI tenant type) is rejected — ineligible-financier.
//
//   5. awardAuction() — winner = highest composite (documented formula):
//          composite = matchScore * 0.6 + (10 − apr) * 4
//      quality contributes up to 60 pts, price up to 40 pts ((10−apr)*4 maps
//      the realistic 0–10% APR band to 0–40; APRs above 10% go negative and
//      are heavily penalised). Total-order tie-break: composite → matchScore
//      → apr → submittedAt → financierGtid. Deterministic.
//
// Every mutation appends a tamper-evident event to the CanonicalEvent spine
// (appendEvent is guarded — it never throws into callers and is idempotent
// via idempotencyKey).
// ═══════════════════════════════════════════════════════════════════════════

import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";
import { appendEvent } from "@/lib/sgtx/event-spine";
import { TENANT_TYPE_TO_ROLE } from "@/lib/sgtx/quorum-consensus";

// ============ Errors ============

/** Domain error carrying an explicit HTTP status + machine code. */
export class FinancingAuctionError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = "FinancingAuctionError";
    this.status = status;
    this.code = code;
  }
}

const notFound = (what: string, key: string): FinancingAuctionError =>
  new FinancingAuctionError(`${what} not found: ${key}`, 404, "NOT_FOUND");

const invalid = (msg: string): FinancingAuctionError =>
  new FinancingAuctionError(msg, 400, "INVALID_INPUT");

const closed = (msg: string): FinancingAuctionError =>
  new FinancingAuctionError(msg, 409, "AUCTION_CLOSED");

const ineligible = (msg: string): FinancingAuctionError =>
  new FinancingAuctionError(msg, 403, "INELIGIBLE_FINANCIER");

// ============ Types ============

export interface QcVerdictView {
  ustn: string;
  verdict: string; // PASS | FAIL | CONDITIONAL_PASS (or inspection status when no result yet)
  passedAt: string | null;
}

export interface CustomsDeclarationView {
  regime: string; // EXPORT | IMPORT
  status: string; // DRAFT | SUBMITTED | ASSESSED | CLEARED | HELD
  declarationNo: string | null;
  clearedAt: string | null;
}

export interface InvoiceHealthView {
  invoiceCount: number;
  commercialCount: number;
  commercialTotalUsd: number;
  disputedCount: number;
  overdueCount: number;
  paidCount: number;
  paidRatio: number; // 0-1
  healthy: boolean;
}

export interface CargoStateSnapshot {
  ustn: string;
  capturedAt: string; // ISO
  trade: {
    buyerGtid: string;
    sellerGtid: string;
    commodity: string;
    commodityHs: string | null;
    tradeValueUsd: number;
    status: string;
    phase: number;
    healthScore: number;
  } | null;
  qcVerdicts: QcVerdictView[];
  labCertified: number; // count of PASS lab tests
  customsState: {
    declarations: CustomsDeclarationView[];
    cleared: boolean;
    held: boolean;
  };
  milestonesMet: string[]; // distinct CONFIRMED/AUTO_CONFIRMED milestone types
  triBuyer: number | null; // TrustPassport TRI (0-1000)
  triSeller: number | null;
  invoiceHealth: InvoiceHealthView;
}

export interface MatchScoreBreakdown {
  preferencePts: number; // 0-50
  amountFitPts: number; // 0-20
  trustFitPts: number; // 0-15
  commodityFitPts: number; // 0-10
  financingStagePts: number; // 0-5
  cargoStatePts: number; // 0-30
  fraudPenaltyPts: number; // >= 0, subtracted
  matchScore: number; // 0-100
  notes: string[];
}

export interface AuctionBidView {
  id: string;
  financierGtid: string;
  financierRole: string;
  apr: number;
  amountUsd: number;
  matchScore: number;
  conditions: string | null;
  status: string;
  submittedAt: string;
}

export interface AuctionView {
  id: string;
  auctionId: string;
  ustn: string;
  requestId: string | null;
  amountUsd: number;
  currency: string;
  tenorDays: number;
  pricingModel: string;
  stateAdjustBps: number;
  openedAt: string;
  closesAt: string;
  status: string;
  winnerGtid: string | null;
  winnerApr: number | null;
  awardScore: number | null;
  awardedAt: string | null;
  bids: AuctionBidView[];
  bidCount: number;
  closed: boolean; // closesAt in the past (independent of lazy EXPIRED flip)
}

export interface FinancingAuctionStats {
  totalAuctions: number;
  open: number;
  awarded: number;
  cancelled: number;
  expired: number;
  other: number;
  totalBids: number;
  avgWinningApr: number | null;
  avgStateAdjustBps: number;
  totalRequestedVolumeUsd: number;
  totalAwardedVolumeUsd: number;
}

// ============ Constants (deterministic — no Math.random anywhere) ============

/** State-adjust ladder: signed basis points vs network baseline. Clamped ±120. */
export const STATE_ADJUST_LADDER: Record<string, number> = {
  customsCleared: -15,
  qcPassed: -10,
  labCertified: -5,
  disputedInvoice: 40,
  serviceHold: 80,
};
const STATE_ADJUST_CLAMP = 120;

/** Fraud-radar penalty per distinct open finding on a borrower GTID. */
export const FRAUD_SEVERITY_PENALTY: Record<string, number> = {
  LOW: 0,
  MEDIUM: 25,
  HIGH: 45,
  CRITICAL: 70,
};

/** Award composite: quality 60% + price 40% — see file header. */
export function compositeAwardScore(matchScore: number, apr: number): number {
  return Number((matchScore * 0.6 + (10 - apr) * 4).toFixed(2));
}

/** Fail-soft FinancierPreference defaults (mirror the Prisma model defaults). */
const PREF_DEFAULTS = {
  minTrustScore: 70,
  minTradeValue: 10000,
  maxFinancedPerRequest: 500000,
  minTrancheSize: 10000,
  defaultAprBenchmark: 5,
};

// ============ Helpers ============

async function safe<T>(fn: () => Promise<T>, fallback: T, label: string): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    logger.warn(`[financing-auction] ${label} unavailable (fail-soft)`, {
      error: err instanceof Error ? err.message : String(err),
    });
    return fallback;
  }
}

function safeJsonArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v) ? v.map((x) => String(x)) : [];
  } catch {
    return [];
  }
}

function iso(d: Date | null | undefined): string | null {
  return d ? new Date(d).toISOString() : null;
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

interface BidRowShape {
  id: string;
  financierGtid: string;
  financierRole: string;
  apr: number;
  amountUsd: number;
  matchScore: number;
  conditions: string | null;
  status: string;
  submittedAt: Date;
}

function toBidView(b: BidRowShape): AuctionBidView {
  return {
    id: b.id,
    financierGtid: b.financierGtid,
    financierRole: b.financierRole,
    apr: b.apr,
    amountUsd: b.amountUsd,
    matchScore: b.matchScore,
    conditions: b.conditions,
    status: b.status,
    submittedAt: b.submittedAt.toISOString(),
  };
}

interface AuctionRowShape {
  id: string;
  auctionId: string;
  ustn: string;
  requestId: string | null;
  amountUsd: number;
  currency: string;
  tenorDays: number;
  pricingModel: string;
  stateAdjustBps: number;
  openedAt: Date;
  closesAt: Date;
  status: string;
  winnerGtid: string | null;
  winnerApr: number | null;
  awardScore: number | null;
  awardedAt: Date | null;
  bids?: BidRowShape[];
}

function toAuctionView(a: AuctionRowShape, bids?: AuctionBidView[]): AuctionView {
  const bidViews = bids ?? (a.bids ?? []).map(toBidView);
  return {
    id: a.id,
    auctionId: a.auctionId,
    ustn: a.ustn,
    requestId: a.requestId,
    amountUsd: a.amountUsd,
    currency: a.currency,
    tenorDays: a.tenorDays,
    pricingModel: a.pricingModel,
    stateAdjustBps: a.stateAdjustBps,
    openedAt: a.openedAt.toISOString(),
    closesAt: a.closesAt.toISOString(),
    status: a.status,
    winnerGtid: a.winnerGtid,
    winnerApr: a.winnerApr,
    awardScore: a.awardScore,
    awardedAt: iso(a.awardedAt),
    bids: bidViews,
    bidCount: bidViews.length,
    closed: a.closesAt.getTime() <= Date.now(),
  };
}

// ============ 1) Cargo-state snapshot ============

/**
 * Collapse the live verified cargo state of a trade into one auditable
 * snapshot. Fail-soft per source: an empty/missing source degrades to a
 * neutral value instead of throwing (a half-integrated trade is still
 * financeable — just at a worse price).
 */
export async function snapshotCargoState(ustn: string): Promise<CargoStateSnapshot> {
  const capturedAt = new Date();

  const trade = await safe(
    () =>
      db.trade.findUnique({
        where: { ustn },
        select: {
          id: true,
          buyerGtid: true,
          sellerGtid: true,
          commodity: true,
          commodityHs: true,
          tradeValueUsd: true,
          status: true,
          phase: true,
          healthScore: true,
        },
      }),
    null,
    `trade lookup for ${ustn}`,
  );

  const qcVerdicts: QcVerdictView[] = [];
  let labRows: { passFail: string | null }[] = [];
  let customsRows: {
    regime: string;
    status: string;
    declarationNo: string | null;
    clearedAt: Date | null;
  }[] = [];

  if (trade) {
    const qcRows = await safe(
      () =>
        db.qcInspection.findMany({
          where: { tradeId: trade.id },
          orderBy: [{ completedAt: "asc" }, { createdAt: "asc" }],
          select: { result: true, status: true, completedAt: true },
        }),
      [] as { result: string | null; status: string; completedAt: Date | null }[],
      `QC inspections for ${ustn}`,
    );
    for (const q of qcRows) {
      qcVerdicts.push({
        ustn,
        verdict: q.result || q.status,
        passedAt: iso(q.completedAt),
      });
    }

    labRows = await safe(
      () =>
        db.labTest.findMany({
          where: { tradeId: trade.id },
          orderBy: [{ completedAt: "asc" }, { createdAt: "asc" }],
          select: { passFail: true },
        }),
      [] as { passFail: string | null }[],
      `lab tests for ${ustn}`,
    );

    customsRows = await safe(
      () =>
        db.customsDeclaration.findMany({
          where: { tradeId: trade.id },
          orderBy: [{ clearedAt: "asc" }, { createdAt: "asc" }],
          select: { regime: true, status: true, declarationNo: true, clearedAt: true },
        }),
      [] as typeof customsRows,
      `customs declarations for ${ustn}`,
    );
  }

  const milestonesMet = await safe(
    () =>
      db.milestone
        .findMany({
          where: { ustn, status: { in: ["CONFIRMED", "AUTO_CONFIRMED"] } },
          orderBy: { type: "asc" },
          select: { type: true },
        })
        .then((rows) => [...new Set(rows.map((m) => m.type))]),
    [] as string[],
    `milestones for ${ustn}`,
  );

  const triRows = trade
    ? await safe(
        () =>
          db.trustPassport.findMany({
            where: { tenantGtid: { in: [trade.buyerGtid, trade.sellerGtid] } },
            select: { tenantGtid: true, triScore: true },
          }),
        [] as { tenantGtid: string; triScore: number }[],
        `trust passports for ${ustn}`,
      )
    : [];
  const triMap = new Map(triRows.map((r) => [r.tenantGtid, r.triScore]));
  const triBuyer = trade ? (triMap.get(trade.buyerGtid) ?? null) : null;
  const triSeller = trade ? (triMap.get(trade.sellerGtid) ?? null) : null;

  const invoiceRows = trade
    ? await safe(
        () =>
          db.invoice.findMany({
            where: { tradeId: trade.id },
            select: { type: true, amountUsd: true, status: true, disputed: true },
          }),
        [] as { type: string; amountUsd: number; status: string; disputed: boolean }[],
        `invoices for ${ustn}`,
      )
    : [];

  const commercial = invoiceRows.filter((i) => i.type === "COMMERCIAL");
  const disputedCount = invoiceRows.filter(
    (i) => i.disputed === true || i.status === "DISPUTED",
  ).length;
  const overdueCount = invoiceRows.filter((i) => i.status === "OVERDUE").length;
  const paidCount = invoiceRows.filter((i) => i.status === "PAID").length;
  const invoiceHealth: InvoiceHealthView = {
    invoiceCount: invoiceRows.length,
    commercialCount: commercial.length,
    commercialTotalUsd: commercial.reduce((a, i) => a + i.amountUsd, 0),
    disputedCount,
    overdueCount,
    paidCount,
    paidRatio: invoiceRows.length === 0 ? 0 : paidCount / invoiceRows.length,
    healthy: disputedCount === 0 && overdueCount === 0,
  };

  return {
    ustn,
    capturedAt: capturedAt.toISOString(),
    trade: trade
      ? {
          buyerGtid: trade.buyerGtid,
          sellerGtid: trade.sellerGtid,
          commodity: trade.commodity,
          commodityHs: trade.commodityHs,
          tradeValueUsd: trade.tradeValueUsd,
          status: trade.status,
          phase: trade.phase,
          healthScore: trade.healthScore,
        }
      : null,
    qcVerdicts,
    labCertified: labRows.filter((l) => l.passFail === "PASS").length,
    customsState: {
      declarations: customsRows.map((c) => ({
        regime: c.regime,
        status: c.status,
        declarationNo: c.declarationNo,
        clearedAt: iso(c.clearedAt),
      })),
      cleared: customsRows.some((c) => c.status === "CLEARED"),
      held: customsRows.some((c) => c.status === "HELD"),
    },
    milestonesMet,
    triBuyer,
    triSeller,
    invoiceHealth,
  };
}

// ============ 2) State → basis points ============

/**
 * Deterministic signed basis-point pricing delta from a cargo-state snapshot.
 * Ladder (clamped to ±120):
 *   customs CLEARED −15 | QC PASS −10 | lab certified −5
 *   disputed invoice +40 | customs service-hold (HELD) +80
 */
export function computeStateAdjustBps(state: CargoStateSnapshot): number {
  let bps = 0;

  if (state.customsState.cleared) bps += STATE_ADJUST_LADDER.customsCleared;
  if (state.qcVerdicts.some((v) => v.verdict === "PASS")) bps += STATE_ADJUST_LADDER.qcPassed;
  if (state.labCertified > 0) bps += STATE_ADJUST_LADDER.labCertified;
  const disputed =
    state.invoiceHealth.disputedCount > 0 || state.trade?.status === "DISPUTED";
  if (disputed) bps += STATE_ADJUST_LADDER.disputedInvoice;
  if (state.customsState.held) bps += STATE_ADJUST_LADDER.serviceHold;

  return clamp(bps, -STATE_ADJUST_CLAMP, STATE_ADJUST_CLAMP);
}

// ============ 3) Open auction ============

export interface OpenAuctionInput {
  ustn: string;
  amountUsd?: number;
  tenorDays?: number;
  closesInHours?: number;
  requestId?: string;
}

/** Deterministic FQA-YYYYMMDD-NNN id: count of today's auctions + 1. */
async function nextAuctionId(): Promise<string> {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const prefix = `FQA-${date}-`;
  const existing = await db.financingAuction.count({
    where: { auctionId: { startsWith: prefix } },
  });
  return `${prefix}${String(existing + 1).padStart(3, "0")}`;
}

export async function openAuction(input: OpenAuctionInput): Promise<AuctionView> {
  const ustn = String(input?.ustn || "").trim();
  if (!ustn) throw invalid("ustn is required");

  const trade = await db.trade.findUnique({
    where: { ustn },
    select: { id: true, tradeValueUsd: true },
  });
  if (!trade) throw notFound("Trade", ustn);

  const amountUsd =
    input.amountUsd === undefined || input.amountUsd === null
      ? trade.tradeValueUsd
      : Number(input.amountUsd);
  if (!Number.isFinite(amountUsd) || amountUsd <= 0) {
    throw invalid("amountUsd must be a positive number");
  }
  if (trade.tradeValueUsd <= 0) {
    throw invalid(
      "amountUsd is required when the trade has no declared value (tradeValueUsd <= 0)",
    );
  }
  if (amountUsd > trade.tradeValueUsd) {
    throw invalid(
      `amountUsd (${amountUsd}) exceeds the declared trade value (${trade.tradeValueUsd}) — financing is capped at the trade value`,
    );
  }

  const tenorDays =
    input.tenorDays === undefined || input.tenorDays === null ? 90 : Number(input.tenorDays);
  if (!Number.isInteger(tenorDays) || tenorDays < 1 || tenorDays > 365) {
    throw invalid("tenorDays must be an integer between 1 and 365");
  }

  const closesInHours =
    input.closesInHours === undefined || input.closesInHours === null
      ? 48
      : Number(input.closesInHours);
  if (!Number.isFinite(closesInHours) || closesInHours < 1 || closesInHours > 720) {
    throw invalid("closesInHours must be a number between 1 and 720");
  }

  const snapshot = await snapshotCargoState(ustn);
  const stateAdjustBps = computeStateAdjustBps(snapshot);
  const closesAt = new Date(Date.now() + closesInHours * 3600 * 1000);

  // Deterministic id + retry on rare unique collision (concurrent opens).
  let created: { auctionId: string } | null = null;
  let lastErr: unknown = null;
  for (let attempt = 0; attempt < 5 && !created; attempt++) {
    const auctionId = await nextAuctionId();
    try {
      created = await db.financingAuction.create({
        data: {
          auctionId,
          ustn,
          requestId: input.requestId ? String(input.requestId) : null,
          amountUsd,
          currency: "USD",
          tenorDays,
          cargoStateJson: JSON.stringify(snapshot),
          pricingModel: "CARGO_STATE_AWARE",
          stateAdjustBps,
          openedAt: new Date(),
          closesAt,
          status: "OPEN",
        },
        select: { auctionId: true },
      });
    } catch (err) {
      lastErr = err;
      const code = (err as { code?: string })?.code;
      if (code !== "P2002") break; // not an id collision — give up cleanly
    }
  }
  if (!created) {
    logger.error("[financing-auction] open persistence failed", {
      ustn,
      error: lastErr instanceof Error ? lastErr.message : String(lastErr),
    });
    throw new FinancingAuctionError(
      "could not persist the financing auction",
      500,
      "PERSISTENCE_ERROR",
    );
  }

  const row = await db.financingAuction.findUnique({
    where: { auctionId: created.auctionId },
    include: { bids: { orderBy: [{ matchScore: "desc" }, { submittedAt: "asc" }] } },
  });
  const view = toAuctionView(row!);

  logger.info("[financing-auction] auction opened", {
    auctionId: view.auctionId,
    ustn,
    amountUsd,
    stateAdjustBps,
    qcVerdicts: snapshot.qcVerdicts.length,
    labCertified: snapshot.labCertified,
    customsCleared: snapshot.customsState.cleared,
  });

  // Tamper-evident trail on the immutable event spine (guarded, idempotent).
  await appendEvent({
    ustn,
    eventType: "FINANCING_AUCTION_OPENED",
    eventTypeCategory: "ASSERTION",
    sourceSystem: "SGTX",
    actor: "SGTX",
    sourceReference: view.auctionId,
    idempotencyKey: `fqa:open:${view.auctionId}`,
    notes: `Cargo-state-aware financing auction ${view.auctionId} opened on ${ustn}: ${amountUsd} USD, tenor ${tenorDays}d, state adjust ${stateAdjustBps} bps (QC ${snapshot.qcVerdicts.length}, lab ${snapshot.labCertified}, customs ${snapshot.customsState.cleared ? "CLEARED" : "not-cleared"}).`,
  });

  return view;
}

// ============ 4) Match score ============

interface BidContext {
  auctionAmountUsd: number;
  trade: {
    buyerGtid: string;
    sellerGtid: string;
    commodity: string;
    commodityHs: string | null;
    tradeValueUsd: number;
    status: string;
  } | null;
  buyerTrustScore: number | null;
  sellerTrustScore: number | null;
  triBuyer: number | null;
  triSeller: number | null;
  snapshot: CargoStateSnapshot | null;
  pref: {
    minTrustScore: number;
    minTradeValue: number;
    maxFinancedPerRequest: number;
    minTrancheSize: number;
    preferredFinancingTypes: string[];
    excludedCommodities: string[];
  };
}

async function buildBidContext(
  auctionRow: { ustn: string; amountUsd: number; cargoStateJson: string },
  financierGtid: string,
): Promise<BidContext> {
  const trade = await safe(
    () =>
      db.trade.findUnique({
        where: { ustn: auctionRow.ustn },
        select: {
          buyerGtid: true,
          sellerGtid: true,
          commodity: true,
          commodityHs: true,
          tradeValueUsd: true,
          status: true,
        },
      }),
    null,
    `trade lookup for ${auctionRow.ustn}`,
  );

  const parties = trade ? [trade.buyerGtid, trade.sellerGtid] : [];
  const tenants = await safe(
    () =>
      db.tenant.findMany({
        where: { gtid: { in: parties } },
        select: { gtid: true, trustScore: true },
      }),
    [] as { gtid: string; trustScore: number }[],
    `tenant trust scores for ${auctionRow.ustn}`,
  );
  const trustMap = new Map(tenants.map((t) => [t.gtid, t.trustScore]));

  const triRows = await safe(
    () =>
      db.trustPassport.findMany({
        where: { tenantGtid: { in: parties } },
        select: { tenantGtid: true, triScore: true },
      }),
    [] as { tenantGtid: string; triScore: number }[],
    `trust passports for ${auctionRow.ustn}`,
  );
  const triMap = new Map(triRows.map((r) => [r.tenantGtid, r.triScore]));

  const prefRow = await safe(
    () => db.financierPreference.findUnique({ where: { financierGtid } }),
    null,
    `financier preferences for ${financierGtid}`,
  );

  let snapshot: CargoStateSnapshot | null = null;
  try {
    snapshot = JSON.parse(auctionRow.cargoStateJson) as CargoStateSnapshot;
  } catch {
    snapshot = null;
  }

  return {
    auctionAmountUsd: auctionRow.amountUsd,
    trade,
    buyerTrustScore: trade ? (trustMap.get(trade.buyerGtid) ?? null) : null,
    sellerTrustScore: trade ? (trustMap.get(trade.sellerGtid) ?? null) : null,
    triBuyer: trade ? (triMap.get(trade.buyerGtid) ?? null) : null,
    triSeller: trade ? (triMap.get(trade.sellerGtid) ?? null) : null,
    snapshot,
    pref: {
      minTrustScore: prefRow?.minTrustScore ?? PREF_DEFAULTS.minTrustScore,
      minTradeValue: prefRow?.minTradeValue ?? PREF_DEFAULTS.minTradeValue,
      maxFinancedPerRequest:
        prefRow?.maxFinancedPerRequest ?? PREF_DEFAULTS.maxFinancedPerRequest,
      minTrancheSize: prefRow?.minTrancheSize ?? PREF_DEFAULTS.minTrancheSize,
      preferredFinancingTypes: safeJsonArray(prefRow?.preferredFinancingTypes),
      excludedCommodities: safeJsonArray(prefRow?.excludedCommodities),
    },
  };
}

interface FraudFindingView {
  severity: string;
  pattern: string;
  ustn: string | null;
  detail: string;
}

/** Distinct open fraud-radar findings for the given subject GTIDs (deduped across re-scans). */
async function fraudFindingsFor(gtids: string[]): Promise<Map<string, FraudFindingView>> {
  const rows = await safe(
    () =>
      db.fraudRadarFinding.findMany({
        where: { subjectGtid: { in: gtids } },
        orderBy: { detectedAt: "desc" },
        select: {
          pattern: true,
          severity: true,
          ustn: true,
          subjectGtid: true,
          detail: true,
        },
      }),
    [] as {
      pattern: string;
      severity: string;
      ustn: string | null;
      subjectGtid: string | null;
      detail: string;
    }[],
    "fraud-radar findings",
  );
  // Scans re-detect the same issue on every run — dedupe identical findings
  // (same subject + ustn + pattern + severity) so penalties reflect distinct
  // issues, not scan frequency. Deterministic.
  const byKey = new Map<string, FraudFindingView>();
  for (const r of rows) {
    const key = `${r.subjectGtid ?? ""}|${r.ustn ?? ""}|${r.pattern}|${r.severity}`;
    if (!byKey.has(key)) {
      byKey.set(key, {
        severity: r.severity,
        pattern: r.pattern,
        ustn: r.ustn,
        detail: r.detail,
      });
    }
  }
  return byKey;
}

/**
 * Deterministic matchScore 0-100 for a financier bidding on an auction:
 *   preference fit 50 (amount 20 + trust 15 + commodity 10 + stage 5)
 *   + cargo-state quality 30 (QC 8 + lab 6 + customs 8 + milestones 4 + invoices 4)
 *   − fraud-radar penalty (MEDIUM 25 / HIGH 45 / CRITICAL 70 per distinct finding
 *     on the buyer/seller GTIDs)
 */
export function computeMatchScore(
  ctx: BidContext,
  bidAmountUsd: number,
  fraudFindings: Map<string, FraudFindingView>,
): MatchScoreBreakdown {
  const notes: string[] = [];

  // --- Amount fit (max 20) ---
  let amountFitPts = 0;
  if (bidAmountUsd <= ctx.pref.maxFinancedPerRequest) amountFitPts += 8;
  else
    notes.push(
      `amount ${bidAmountUsd} exceeds the financier cap ${ctx.pref.maxFinancedPerRequest}`,
    );
  if (bidAmountUsd >= ctx.pref.minTradeValue) amountFitPts += 6;
  else
    notes.push(
      `amount ${bidAmountUsd} below the financier min trade value ${ctx.pref.minTradeValue}`,
    );
  if (bidAmountUsd >= ctx.pref.minTrancheSize) amountFitPts += 6;
  else
    notes.push(
      `amount ${bidAmountUsd} below the financier min tranche size ${ctx.pref.minTrancheSize}`,
    );

  // --- Trust fit (max 15) ---
  // Effective borrower trust = per party min(tenant trustScore 0-100, TRI/10),
  // then the weaker of the two parties (both are obligors of the financed trade).
  const effBuyer =
    ctx.buyerTrustScore === null
      ? null
      : Math.min(
          ctx.buyerTrustScore,
          ctx.triBuyer === null ? ctx.buyerTrustScore : Math.round(ctx.triBuyer / 10),
        );
  const effSeller =
    ctx.sellerTrustScore === null
      ? null
      : Math.min(
          ctx.sellerTrustScore,
          ctx.triSeller === null ? ctx.sellerTrustScore : Math.round(ctx.triSeller / 10),
        );
  const effTrust = [effBuyer, effSeller].filter((v): v is number => v !== null);
  const borrowerTrust = effTrust.length === 0 ? 0 : Math.min(...effTrust);

  let trustFitPts = 0;
  if (effTrust.length > 0) {
    if (borrowerTrust >= ctx.pref.minTrustScore + 10) trustFitPts = 15;
    else if (borrowerTrust >= ctx.pref.minTrustScore) trustFitPts = 10;
    else if (borrowerTrust >= ctx.pref.minTrustScore - 10) trustFitPts = 5;
    else {
      trustFitPts = 0;
      notes.push(
        `borrower trust ${borrowerTrust} below the financier minimum ${ctx.pref.minTrustScore}`,
      );
    }
  } else {
    trustFitPts = 5; // no trust data on file — neutral partial credit
    notes.push("no trust data on file for the borrower parties");
  }

  // --- Commodity fit (max 10) — excluded HS chapters ---
  let commodityFitPts = 10;
  const hs = ctx.trade?.commodityHs || null;
  if (hs && ctx.pref.excludedCommodities.length > 0) {
    const hit = ctx.pref.excludedCommodities.find(
      (code) => code && hs.startsWith(code.toUpperCase()),
    );
    if (hit) {
      commodityFitPts = 0;
      notes.push(`commodity HS ${hs} is on the financier exclusion list (${hit})`);
    }
  } else if (!hs) {
    notes.push("trade has no HS code — commodity screen skipped (neutral)");
  }

  // --- Financing-stage fit (max 5) ---
  // Deterministic stage derivation from the published cargo state: customs
  // cleared ⇒ goods have shipped ⇒ POST_SHIPMENT, else PRE_SHIPMENT.
  const stage = ctx.snapshot?.customsState.cleared ? "POST_SHIPMENT" : "PRE_SHIPMENT";
  const financingStagePts = ctx.pref.preferredFinancingTypes.includes(stage) ? 5 : 0;
  if (financingStagePts === 0) {
    notes.push(`financier does not prefer ${stage} financing`);
  }

  const preferencePts = amountFitPts + trustFitPts + commodityFitPts + financingStagePts;

  // --- Cargo-state quality (max 30) from the published snapshot ---
  let cargoStatePts = 0;
  const s = ctx.snapshot;
  if (s) {
    if (s.qcVerdicts.some((v) => v.verdict === "PASS")) cargoStatePts += 8;
    else if (s.qcVerdicts.some((v) => v.verdict === "CONDITIONAL_PASS")) cargoStatePts += 4;
    else notes.push("no passing QC inspection on the financed trade");

    if (s.labCertified > 0) cargoStatePts += 6;
    else notes.push("no certified lab test on the financed trade");

    if (s.customsState.cleared) cargoStatePts += 8;
    else notes.push("customs not cleared on the financed trade");

    if (s.milestonesMet.length >= 3) cargoStatePts += 4;
    else if (s.milestonesMet.length >= 1) cargoStatePts += 2;
    else notes.push("no confirmed milestones on the financed trade");

    if (s.invoiceHealth.disputedCount === 0 && s.invoiceHealth.overdueCount === 0) {
      cargoStatePts += 4;
    } else if (s.invoiceHealth.disputedCount === 0) {
      cargoStatePts += 2;
      notes.push("overdue invoices on the financed trade");
    } else {
      notes.push("disputed invoices on the financed trade");
    }
  } else {
    cargoStatePts = 0;
    notes.push("no cargo-state snapshot on the auction (degraded)");
  }

  // --- Fraud-radar penalty ---
  let fraudPenaltyPts = 0;
  for (const f of fraudFindings.values()) {
    const pts = FRAUD_SEVERITY_PENALTY[f.severity] ?? 0;
    if (pts > 0) {
      fraudPenaltyPts += pts;
      notes.push(`fraud-radar ${f.severity} ${f.pattern}: -${pts}`);
    }
  }

  const matchScore = clamp(
    Math.round(preferencePts + cargoStatePts - fraudPenaltyPts),
    0,
    100,
  );

  return {
    preferencePts,
    amountFitPts,
    trustFitPts,
    commodityFitPts,
    financingStagePts,
    cargoStatePts,
    fraudPenaltyPts,
    matchScore,
    notes,
  };
}

// ============ 5) Place bid ============

export interface PlaceBidInput {
  auctionId: string;
  financierGtid: string;
  apr: number;
  amountUsd: number;
  conditions?: string;
}

async function loadAuctionByBusinessId(auctionId: string) {
  const row = await db.financingAuction.findUnique({
    where: { auctionId },
    include: { bids: true },
  });
  if (!row) throw notFound("Auction", auctionId);
  return row;
}

/** Bid-gate: auction must be OPEN and inside its closing window. */
function ensureBidWindowOpen(row: { status: string; closesAt: Date; auctionId: string }): void {
  if (row.status !== "OPEN") {
    throw closed(
      `Auction ${row.auctionId} is ${row.status} — bids are only accepted while OPEN`,
    );
  }
  if (row.closesAt.getTime() <= Date.now()) {
    throw closed(
      `Auction ${row.auctionId} closed at ${row.closesAt.toISOString()} — bidding window has ended`,
    );
  }
}

/** Lazy EXPIRED flip when a bid arrives after the closing window. */
async function lazilyExpire(row: {
  id: string;
  auctionId: string;
  status: string;
  closesAt: Date;
}): Promise<void> {
  if (row.status === "OPEN" && row.closesAt.getTime() <= Date.now()) {
    await db.financingAuction.update({
      where: { id: row.id },
      data: { status: "EXPIRED" },
    });
    logger.info("[financing-auction] auction lazily expired", { auctionId: row.auctionId });
  }
}

export async function placeBid(input: PlaceBidInput): Promise<{
  auctionId: string;
  bid: AuctionBidView;
  matchScore: MatchScoreBreakdown;
}> {
  const auctionId = String(input?.auctionId || "").trim();
  const financierGtid = String(input?.financierGtid || "").trim();
  if (!auctionId || !financierGtid) throw invalid("auctionId and financierGtid are required");

  const apr = Number(input.apr);
  const amountUsd = Number(input.amountUsd);
  if (!Number.isFinite(apr) || apr <= 0 || apr > 100) {
    throw invalid("apr must be a number in (0, 100]");
  }
  if (!Number.isFinite(amountUsd) || amountUsd <= 0) {
    throw invalid("amountUsd must be a positive number");
  }

  const row = await loadAuctionByBusinessId(auctionId);
  ensureBidWindowOpen(row);
  await lazilyExpire(row);

  if (amountUsd > row.amountUsd) {
    throw invalid(
      `bid amountUsd (${amountUsd}) exceeds the auction amount (${row.amountUsd})`,
    );
  }

  // --- Financier eligibility (tenant type, sanctions, fraud-scored) ---
  const tenant = await db.tenant.findUnique({
    where: { gtid: financierGtid },
    select: { gtid: true, legalName: true, type: true, sanctionsCleared: true },
  });
  if (!tenant) throw notFound("Tenant (financier)", financierGtid);

  const role = TENANT_TYPE_TO_ROLE[tenant.type] || "";
  if (role !== "BANK" && role !== "PFI") {
    throw ineligible(
      `Tenant ${financierGtid} (${tenant.legalName}, type ${tenant.type}) is not a financier — only BANK and PFI tenants can bid`,
    );
  }
  if (tenant.sanctionsCleared === false) {
    throw ineligible(
      `Tenant ${financierGtid} (${tenant.legalName}) is sanctions-flagged — ineligible to bid`,
    );
  }

  // Fraud-scored bidding eligibility: a financier carrying its own CRITICAL
  // fraud-radar finding cannot bid at all.
  const financierFindings = await fraudFindingsFor([financierGtid]);
  const criticalOwn = [...financierFindings.values()].some((f) => f.severity === "CRITICAL");
  if (criticalOwn) {
    throw ineligible(
      `Financier ${financierGtid} has an open CRITICAL fraud-radar finding — bidding eligibility revoked`,
    );
  }

  // --- Deterministic match score ---
  const buyerSeller = await safe(
    () =>
      db.trade
        .findUnique({
          where: { ustn: row.ustn },
          select: { buyerGtid: true, sellerGtid: true },
        })
        .then((t) => (t ? [t.buyerGtid, t.sellerGtid] : [])),
    [] as string[],
    `trade parties for ${row.ustn}`,
  );
  const borrowerFindings = await fraudFindingsFor(buyerSeller);

  const ctx = await buildBidContext(row, financierGtid);
  const breakdown = computeMatchScore(ctx, amountUsd, borrowerFindings);

  // --- Upsert on @@unique([auctionId, financierGtid]) — re-bids supersede ---
  const existing = row.bids.find((b) => b.financierGtid === financierGtid);
  if (existing && (existing.status === "WON" || existing.status === "LOST")) {
    throw closed(
      `Auction ${auctionId} already has a terminal bid from ${financierGtid} (${existing.status})`,
    );
  }

  const submittedAt = new Date();
  const saved = await db.auctionBid.upsert({
    where: { auctionId_financierGtid: { auctionId: row.id, financierGtid } },
    create: {
      auctionId: row.id,
      financierGtid,
      financierRole: role,
      apr,
      amountUsd,
      matchScore: breakdown.matchScore,
      conditions: input.conditions ? String(input.conditions).slice(0, 2000) : null,
      status: "SUBMITTED",
      submittedAt,
    },
    update: {
      apr,
      amountUsd,
      matchScore: breakdown.matchScore,
      conditions: input.conditions ? String(input.conditions).slice(0, 2000) : null,
      status: "SUBMITTED",
      submittedAt,
    },
  });

  logger.info("[financing-auction] bid placed", {
    auctionId,
    financierGtid,
    apr,
    amountUsd,
    matchScore: breakdown.matchScore,
    superseded: Boolean(existing),
  });

  await appendEvent({
    ustn: row.ustn,
    eventType: "FINANCING_AUCTION_BID_PLACED",
    eventTypeCategory: "ASSERTION",
    sourceSystem: "SGTX",
    actor: financierGtid,
    sourceReference: auctionId,
    idempotencyKey: `fqa:bid:${row.id}:${financierGtid}:${submittedAt.getTime()}`,
    notes: `${role} ${financierGtid} bid on ${auctionId}: ${amountUsd} USD @ ${apr}% APR, matchScore ${breakdown.matchScore} (pref ${breakdown.preferencePts}/50, cargo ${breakdown.cargoStatePts}/30, fraud -${breakdown.fraudPenaltyPts}).`,
  });

  return {
    auctionId,
    bid: toBidView(saved),
    matchScore: breakdown,
  };
}

// ============ 6) Award ============

export async function awardAuction(auctionId: string): Promise<{
  auction: AuctionView;
  winnerComposite: number;
}> {
  const id = String(auctionId || "").trim();
  if (!id) throw invalid("auctionId is required");

  const row = await loadAuctionByBusinessId(id);
  if (row.status !== "OPEN") {
    throw closed(`Auction ${id} is ${row.status} — only OPEN auctions can be awarded`);
  }
  const liveBids = row.bids.filter((b) => b.status === "SUBMITTED" || b.status === "WITHDRAWN");
  if (liveBids.length === 0) {
    throw closed(`Auction ${id} has no bids to award`);
  }

  // Deterministic total order: composite desc → matchScore desc → apr asc →
  // submittedAt asc → financierGtid asc (the last key makes ties impossible).
  const ranked = [...liveBids]
    .map((b) => ({
      bid: b,
      composite: compositeAwardScore(b.matchScore, b.apr),
    }))
    .sort((a, b) => {
      if (b.composite !== a.composite) return b.composite - a.composite;
      if (b.bid.matchScore !== a.bid.matchScore) return b.bid.matchScore - a.bid.matchScore;
      if (a.bid.apr !== b.bid.apr) return a.bid.apr - b.bid.apr;
      const t = a.bid.submittedAt.getTime() - b.bid.submittedAt.getTime();
      if (t !== 0) return t;
      return a.bid.financierGtid.localeCompare(b.bid.financierGtid);
    });

  const winner = ranked[0];
  const awardedAt = new Date();

  await db.$transaction([
    db.auctionBid.update({
      where: { id: winner.bid.id },
      data: { status: "WON" },
    }),
    db.auctionBid.updateMany({
      where: { auctionId: row.id, id: { not: winner.bid.id } },
      data: { status: "LOST" },
    }),
    db.financingAuction.update({
      where: { id: row.id },
      data: {
        status: "AWARDED",
        winnerGtid: winner.bid.financierGtid,
        winnerApr: winner.bid.apr,
        awardScore: winner.composite,
        awardedAt,
      },
    }),
  ]);

  const fresh = await db.financingAuction.findUnique({
    where: { auctionId: id },
    include: { bids: { orderBy: [{ matchScore: "desc" }, { submittedAt: "asc" }] } },
  });

  logger.info("[financing-auction] auction awarded", {
    auctionId: id,
    winnerGtid: winner.bid.financierGtid,
    winnerApr: winner.bid.apr,
    awardScore: winner.composite,
    bids: liveBids.length,
  });

  await appendEvent({
    ustn: row.ustn,
    eventType: "FINANCING_AUCTION_AWARDED",
    eventTypeCategory: "CONFIRMATION",
    sourceSystem: "SGTX",
    actor: "SGTX",
    sourceReference: id,
    idempotencyKey: `fqa:award:${row.id}`,
    notes: `Auction ${id} awarded to ${winner.bid.financierGtid} at ${winner.bid.apr}% APR (composite ${winner.composite}: matchScore ${winner.bid.matchScore}×0.6 + (10−${winner.bid.apr})×4); ${liveBids.length - 1} losing bid(s).`,
  });

  return { auction: toAuctionView(fresh!), winnerComposite: winner.composite };
}

// ============ 7) Cancel ============

export async function cancelAuction(auctionId: string): Promise<AuctionView> {
  const id = String(auctionId || "").trim();
  if (!id) throw invalid("auctionId is required");

  const row = await loadAuctionByBusinessId(id);
  if (row.status !== "OPEN") {
    throw closed(`Auction ${id} is ${row.status} — only OPEN auctions can be cancelled`);
  }

  await db.financingAuction.update({
    where: { id: row.id },
    data: { status: "CANCELLED" },
  });

  logger.info("[financing-auction] auction cancelled", {
    auctionId: id,
    bids: row.bids.length,
  });

  await appendEvent({
    ustn: row.ustn,
    eventType: "FINANCING_AUCTION_CANCELLED",
    eventTypeCategory: "CLOSURE",
    sourceSystem: "SGTX",
    actor: "SGTX",
    sourceReference: id,
    idempotencyKey: `fqa:cancel:${row.id}`,
    notes: `Auction ${id} cancelled by the borrower side while OPEN (${row.bids.length} submitted bid(s) voided without award).`,
  });

  const fresh = await db.financingAuction.findUnique({
    where: { auctionId: id },
    include: { bids: { orderBy: [{ matchScore: "desc" }, { submittedAt: "asc" }] } },
  });
  return toAuctionView(fresh!);
}

// ============ 8) Reads ============

export async function listAuctions(limit = 20): Promise<AuctionView[]> {
  const take = Math.max(1, Math.min(100, Math.floor(limit) || 20));
  const rows = await db.financingAuction.findMany({
    orderBy: { openedAt: "desc" },
    take,
    include: { bids: { orderBy: [{ matchScore: "desc" }, { submittedAt: "asc" }] } },
  });
  return rows.map((r) => toAuctionView(r));
}

export async function getAuctionDetail(
  ustn: string,
): Promise<{ auction: AuctionView; cargoState: CargoStateSnapshot | null } | null> {
  const row = await db.financingAuction.findFirst({
    where: { ustn },
    orderBy: { openedAt: "desc" },
    include: { bids: { orderBy: [{ matchScore: "desc" }, { submittedAt: "asc" }] } },
  });
  if (!row) return null;

  let cargoState: CargoStateSnapshot | null = null;
  try {
    cargoState = JSON.parse(row.cargoStateJson) as CargoStateSnapshot;
  } catch {
    cargoState = null;
  }
  return { auction: toAuctionView(row), cargoState };
}

export async function auctionStats(): Promise<FinancingAuctionStats> {
  const grouped = await safe(
    () => db.financingAuction.groupBy({ by: ["status"], _count: { _all: true } }),
    [] as { status: string; _count: { _all: number } }[],
    "auction status groupBy",
  );
  const byStatus = new Map(grouped.map((g) => [g.status, g._count._all]));

  const totalAuctions = [...byStatus.values()].reduce((a, b) => a + b, 0);
  const open = byStatus.get("OPEN") ?? 0;
  const awarded = byStatus.get("AWARDED") ?? 0;
  const cancelled = byStatus.get("CANCELLED") ?? 0;
  const expired = byStatus.get("EXPIRED") ?? 0;
  const other = Math.max(0, totalAuctions - open - awarded - cancelled - expired);

  const totalBids = await safe(
    () => db.auctionBid.count(),
    0,
    "bid count",
  );

  const allRows = await safe(
    () =>
      db.financingAuction.findMany({
        select: { stateAdjustBps: true, amountUsd: true, winnerApr: true, status: true },
      }),
    [] as { stateAdjustBps: number; amountUsd: number; winnerApr: number | null; status: string }[],
    "auction aggregate rows",
  );

  const requested = allRows.reduce((a, r) => a + r.amountUsd, 0);
  const awardedRows = allRows.filter((r) => r.status === "AWARDED");
  const awardedVolume = awardedRows.reduce((a, r) => a + r.amountUsd, 0);
  const winnerAprs = awardedRows
    .map((r) => r.winnerApr)
    .filter((v): v is number => v !== null);
  const avgWinningApr =
    winnerAprs.length === 0
      ? null
      : Number((winnerAprs.reduce((a, b) => a + b, 0) / winnerAprs.length).toFixed(2));
  const avgStateAdjustBps =
    allRows.length === 0
      ? 0
      : Math.round(allRows.reduce((a, r) => a + r.stateAdjustBps, 0) / allRows.length);

  return {
    totalAuctions,
    open,
    awarded,
    cancelled,
    expired,
    other,
    totalBids,
    avgWinningApr,
    avgStateAdjustBps,
    totalRequestedVolumeUsd: requested,
    totalAwardedVolumeUsd: awardedVolume,
  };
}
