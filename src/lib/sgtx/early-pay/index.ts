// ═══════════════════════════════════════════════════════════════════════════
// SGTX — Dynamic Discounting / Early-Pay Marketplace Engine (Innovation Cycle 2, N7)
// ═══════════════════════════════════════════════════════════════════════════
//
// Research basis (backlog N7, score 7.8): R1 gap — "working-capital product on
// the existing invoice/settlement rails — C2FO/Taulia gap." SGTX already holds
// the two raw inputs every dynamic-discounting marketplace needs but nobody
// else has together: verified commercial invoices (payer, payee, dueDate,
// partial-payment ledger) and per-tenant TRI trust passports. This engine
// turns them into a marketplace where a receivable holder (the invoice payee)
// sells an unpaid COMMERCIAL receivable at a deterministic discount to a
// BANK/PFI funder, who advances cash now and collects the face at due date.
//
// LIFECYCLE:
//   buildOffer()   seller (payee) lists the receivable  → OFFERED
//   acceptOffer() BANK/PFI funder takes the receivable  → ACCEPTED
//   settleOffer() funder's advance is paid to the seller → SETTLED
//                 (REAL Invoice mutation: paidAmountUsd += advanceUsd; when
//                  that covers the outstanding balance the invoice flips to
//                  PAID + paidAt — the "if fully covered" branch)
//   expireStale() past-window OFFERED offers            → EXPIRED
//
// PRICING — fully deterministic (NO Math.random anywhere):
//
//   daysEarly   = days until invoice dueDate (explicit override allowed),
//                 clamped to [5, 120]; no dueDate → 30 (net-30 convention);
//                 dueDate already past → clamped to the 5-day floor.
//   aprBase     = 6% baseline (money cost)
//               + payer-TRI risk premium:  TRI < 400 → +6%
//                                           400 ≤ TRI < 500 → +3%
//                                           TRI ≥ 500 → +0%
//                 (no TRI passport on the payer → +6%, conservative max —
//                 an unproven payer is priced as sub-400 risk)
//               + receivable-age premium:  invoice age < 90d → +0%
//                                           90–179d → +1%
//                                           ≥ 180d → +2%
//   discountPct = aprBase × daysEarly / 365          (% of face)
//                 floored at 0.1%, capped at 20%
//   advanceUsd  = faceUsd × (1 − discountPct/100)     (what the seller gets now)
//   aprEquiv    = (discountUsd/advanceUsd) × 365/daysEarly × 100
//                 (annualized yield to the funder — always ≥ aprBase because
//                 the discount is earned on the ADVANCED, smaller base)
//
// FACE = the OUTSTANDING receivable (amountUsd − paidAmountUsd), never the
// gross invoice amount — discounting more than is still owed would create
// money. Because the discount is strictly positive (0.1% floor), a single
// settlement records a real PARTIAL payment on the Invoice and the residual
// (the discount) stays outstanding; the invoice flips to PAID only when the
// cumulative advances cover the balance (e.g. a second offer at 0 pct —
// relationship pricing — or a residual settled by an explicit override).
//
// Every mutation appends a tamper-evident event to the CanonicalEvent spine
// (appendEvent is guarded — it never throws into callers and is idempotent
// via idempotencyKey).
// ═══════════════════════════════════════════════════════════════════════════

import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";
import { appendEvent } from "@/lib/sgtx/event-spine";

// ============ Errors ============

/** Domain error carrying an explicit HTTP status + machine code. */
export class EarlyPayError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = "EarlyPayError";
    this.status = status;
    this.code = code;
  }
}

const notFound = (what: string, key: string): EarlyPayError =>
  new EarlyPayError(`${what} not found: ${key}`, 404, "NOT_FOUND");

const invalid = (msg: string): EarlyPayError =>
  new EarlyPayError(msg, 400, "INVALID_INPUT");

const conflict = (msg: string): EarlyPayError =>
  new EarlyPayError(msg, 409, "OFFER_STATE_CONFLICT");

const ineligible = (msg: string): EarlyPayError =>
  new EarlyPayError(msg, 403, "INELIGIBLE_FUNDER");

// ============ Constants (deterministic pricing curve — no randomness) ============

export const OFFER_STATUSES = ["OFFERED", "ACCEPTED", "SETTLED", "EXPIRED", "WITHDRAWN"] as const;
export type OfferStatus = (typeof OFFER_STATUSES)[number];

/** Invoice states whose receivable is still sellable (not PAID/OVERDUE/DISPUTED). */
export const SELLABLE_INVOICE_STATUSES = ["PENDING", "APPROVED"] as const;

/** Annualized baseline money cost, in percentage points. */
export const APR_BASE_PCT = 6;

/**
 * Payer TRI (TrustPassport, 0-1000) → risk premium in APR percentage points.
 * Ordered ladder — first matching bucket wins. Missing passport → max bucket.
 */
export const TRI_RISK_PREMIUM_LADDER: ReadonlyArray<{ below: number; premiumPct: number; label: string }> = [
  { below: 400, premiumPct: 6, label: "TRI < 400" },
  { below: 500, premiumPct: 3, label: "400 <= TRI < 500" },
  { below: Number.POSITIVE_INFINITY, premiumPct: 0, label: "TRI >= 500" },
];
export const TRI_PREMIUM_NO_PASSPORT_PCT = 6; // unknown payer → conservative max

/** Invoice age (days since issue) → extra APR premium (stale-receivable cost). */
export const AGE_PREMIUM_LADDER: ReadonlyArray<{ minDays: number; premiumPct: number; label: string }> = [
  { minDays: 180, premiumPct: 2, label: "age >= 180d" },
  { minDays: 90, premiumPct: 1, label: "90d <= age < 180d" },
  { minDays: 0, premiumPct: 0, label: "age < 90d" },
];

export const DISCOUNT_FLOOR_PCT = 0.1; // never free by default — marketplace take
export const DISCOUNT_CAP_PCT = 20; // hard sanity cap
export const DAYS_EARLY_MIN = 5;
export const DAYS_EARLY_MAX = 120;
export const DAYS_EARLY_NO_DUE_DATE = 30; // net-30 convention

const DAY_MS = 86_400_000;
/** Cent-level tolerance when deciding whether an Invoice is fully covered. */
const CENT_EPSILON = 0.005;

// ============ Types ============

export interface PricedCurve {
  aprBasePct: number;
  triScore: number | null;
  triRiskPremiumPct: number;
  ageDays: number;
  agePremiumPct: number;
  daysEarly: number;
  discountPct: number;
  discountUsd: number;
  advanceUsd: number;
  aprEquivalent: number;
  floorApplied: boolean;
  capApplied: boolean;
  notes: string[];
}

export interface OfferView {
  id: string;
  offerId: string;
  invoiceId: string | null;
  ustn: string;
  invoiceNumber: string;
  faceUsd: number;
  discountPct: number;
  discountUsd: number;
  advanceUsd: number;
  daysEarly: number;
  aprEquivalent: number;
  aprBasePct: number | null;
  sellerGtid: string;
  funderGtid: string | null;
  status: OfferStatus | string;
  createdAt: string;
  updatedAt: string;
  windowClosesAt: string | null; // createdAt + daysEarly — when the offer goes stale
}

export interface InvoiceCandidateView {
  id: string;
  number: string;
  status: string;
  amountUsd: number;
  paidAmountUsd: number;
  outstandingUsd: number;
  payerGtid: string;
  payeeGtid: string;
  dueDate: string | null;
}

export interface BuildOfferInput {
  ustn: string;
  invoiceId?: string;
  discountPct?: number;
  daysEarly?: number;
}

export interface BuildOfferResult {
  offer: OfferView;
  curve: PricedCurve;
  invoice: {
    id: string;
    number: string;
    amountUsd: number;
    paidAmountUsdBefore: number;
    outstandingUsd: number;
    status: string;
    payerGtid: string;
    payeeGtid: string;
    dueDate: string | null;
  };
  trade: { ustn: string; buyerGtid: string; sellerGtid: string; tradeValueUsd: number; status: string };
}

export interface SettleResult {
  offer: OfferView;
  invoice: {
    id: string;
    number: string;
    statusBefore: string;
    statusAfter: string;
    paidAmountUsdBefore: number;
    paidAmountUsdAfter: number;
    outstandingAfterUsd: number;
    fullyCovered: boolean;
    paidAt: string | null;
  };
}

export interface TradeOffersResult {
  ustn: string;
  offers: OfferView[];
  sellableInvoices: InvoiceCandidateView[];
}

export interface EarlyPayStats {
  totalOffers: number;
  byStatus: Record<string, number>;
  listedFaceUsd: number; // face of ALL offers ever listed
  openFaceUsd: number; // face of OFFERED
  acceptedFaceUsd: number; // face of ACCEPTED
  settledFaceUsd: number; // face of SETTLED
  settledAdvanceUsd: number; // cash actually advanced to sellers (SETTLED)
  avgDiscountPct: number | null; // over SETTLED+ACCEPTED
  avgAprEquivalent: number | null; // over SETTLED+ACCEPTED
  avgDaysEarly: number | null;
  expiredCount: number;
  fundingTenants: number; // distinct funders with >=1 ACCEPTED/SETTLED offer
}

// ============ Helpers ============

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

interface OfferRow {
  id: string;
  offerId: string;
  invoiceId: string | null;
  ustn: string;
  invoiceNumber: string;
  faceUsd: number;
  discountPct: number;
  advanceUsd: number;
  daysEarly: number;
  aprEquivalent: number;
  sellerGtid: string;
  funderGtid: string | null;
  status: string;
  createdAt: Date;
  updatedAt: Date;
}

function toOfferView(row: OfferRow): OfferView {
  return {
    id: row.id,
    offerId: row.offerId,
    invoiceId: row.invoiceId,
    ustn: row.ustn,
    invoiceNumber: row.invoiceNumber,
    faceUsd: round2(row.faceUsd),
    discountPct: round2(row.discountPct),
    discountUsd: round2(row.faceUsd - row.advanceUsd),
    advanceUsd: round2(row.advanceUsd),
    daysEarly: row.daysEarly,
    aprEquivalent: round2(row.aprEquivalent),
    aprBasePct: null, // filled by callers that hold the pricing curve
    sellerGtid: row.sellerGtid,
    funderGtid: row.funderGtid,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    windowClosesAt: new Date(row.createdAt.getTime() + row.daysEarly * DAY_MS).toISOString(),
  };
}

function toInvoiceCandidate(i: {
  id: string;
  number: string;
  status: string;
  amountUsd: number;
  paidAmountUsd: number;
  payerGtid: string;
  payeeGtid: string;
  dueDate: Date | null;
}): InvoiceCandidateView {
  return {
    id: i.id,
    number: i.number,
    status: i.status,
    amountUsd: i.amountUsd,
    paidAmountUsd: i.paidAmountUsd,
    outstandingUsd: round2(i.amountUsd - i.paidAmountUsd),
    payerGtid: i.payerGtid,
    payeeGtid: i.payeeGtid,
    dueDate: i.dueDate ? i.dueDate.toISOString() : null,
  };
}

/** Payer TRI from the TrustPassport (same read path as /api/sgtx/trust-network). */
async function payerTri(payerGtid: string): Promise<number | null> {
  try {
    const passport = await db.trustPassport.findUnique({
      where: { tenantGtid: payerGtid },
      select: { triScore: true },
    });
    return passport?.triScore ?? null;
  } catch {
    return null; // fail-soft: no passport → conservative premium
  }
}

// ============ 1) Deterministic pricing curve ============

export async function computePricingCurve(input: {
  faceUsd: number;
  dueDate: Date | null;
  createdAt: Date;
  payerGtid: string;
  daysEarlyOverride?: number;
  discountPctOverride?: number;
}): Promise<PricedCurve> {
  const notes: string[] = [];

  // -- days early ------------------------------------------------------------
  let daysEarly: number;
  if (typeof input.daysEarlyOverride === "number" && !Number.isNaN(input.daysEarlyOverride)) {
    daysEarly = Math.round(input.daysEarlyOverride);
    notes.push(`daysEarly explicitly set to ${daysEarly}d`);
  } else if (input.dueDate) {
    daysEarly = Math.ceil((input.dueDate.getTime() - Date.now()) / DAY_MS);
    notes.push(`daysEarly derived from dueDate ${input.dueDate.toISOString()}`);
  } else {
    daysEarly = DAYS_EARLY_NO_DUE_DATE;
    notes.push(`no dueDate on invoice — net-${DAYS_EARLY_NO_DUE_DATE} convention`);
  }
  if (daysEarly < DAYS_EARLY_MIN) {
    notes.push(`clamped daysEarly ${daysEarly}d → ${DAYS_EARLY_MIN}d (floor)`);
    daysEarly = DAYS_EARLY_MIN;
  }
  if (daysEarly > DAYS_EARLY_MAX) {
    notes.push(`clamped daysEarly ${daysEarly}d → ${DAYS_EARLY_MAX}d (cap)`);
    daysEarly = DAYS_EARLY_MAX;
  }

  // -- payer TRI risk premium -------------------------------------------------
  const triScore = await payerTri(input.payerGtid);
  let triRiskPremiumPct: number;
  if (triScore === null) {
    triRiskPremiumPct = TRI_PREMIUM_NO_PASSPORT_PCT;
    notes.push(`payer has no TRI passport — conservative +${TRI_PREMIUM_NO_PASSPORT_PCT}% premium`);
  } else {
    const bucket = TRI_RISK_PREMIUM_LADDER.find((b) => triScore < b.below)!;
    triRiskPremiumPct = bucket.premiumPct;
    notes.push(`payer TRI ${triScore} (${bucket.label}) → +${bucket.premiumPct}% premium`);
  }

  // -- receivable age premium ---------------------------------------------------
  const ageDays = Math.max(0, Math.floor((Date.now() - input.createdAt.getTime()) / DAY_MS));
  const ageBucket = AGE_PREMIUM_LADDER.find((b) => ageDays >= b.minDays)!;
  notes.push(`receivable age ${ageDays}d (${ageBucket.label}) → +${ageBucket.premiumPct}% premium`);

  const aprBasePct = APR_BASE_PCT + triRiskPremiumPct + ageBucket.premiumPct;

  // -- discount ------------------------------------------------------------------
  let floorApplied = false;
  let capApplied = false;
  let discountPct: number;
  if (typeof input.discountPctOverride === "number" && !Number.isNaN(input.discountPctOverride)) {
    discountPct = round2(input.discountPctOverride);
    if (discountPct < 0 || discountPct > DISCOUNT_CAP_PCT) {
      throw invalid(
        `discountPct override must be within [0, ${DISCOUNT_CAP_PCT}] — got ${discountPct}`,
      );
    }
    notes.push(`discountPct explicitly set to ${discountPct}% (relationship pricing)`);
  } else {
    discountPct = round2((aprBasePct * daysEarly) / 365);
    notes.push(`curve: ${aprBasePct}% APR x ${daysEarly}d / 365 = ${discountPct}% of face`);
    if (discountPct < DISCOUNT_FLOOR_PCT) {
      discountPct = DISCOUNT_FLOOR_PCT;
      floorApplied = true;
      notes.push(`floored at ${DISCOUNT_FLOOR_PCT}% (marketplace minimum take)`);
    }
    if (discountPct > DISCOUNT_CAP_PCT) {
      discountPct = DISCOUNT_CAP_PCT;
      capApplied = true;
      notes.push(`capped at ${DISCOUNT_CAP_PCT}%`);
    }
  }

  // -- cash amounts -------------------------------------------------------------
  const discountUsd = round2((input.faceUsd * discountPct) / 100);
  const advanceUsd = round2(input.faceUsd - discountUsd);

  // -- funder annualized yield -----------------------------------------------------
  const aprEquivalent =
    advanceUsd > 0 && daysEarly > 0
      ? round2((discountUsd / advanceUsd) * (365 / daysEarly) * 100)
      : 0;

  return {
    aprBasePct,
    triScore,
    triRiskPremiumPct,
    ageDays,
    agePremiumPct: ageBucket.premiumPct,
    daysEarly,
    discountPct,
    discountUsd,
    advanceUsd,
    aprEquivalent,
    floorApplied,
    capApplied,
    notes,
  };
}

// ============ 2) buildOffer ============

export async function buildOffer(input: BuildOfferInput): Promise<BuildOfferResult> {
  const ustn = String(input.ustn || "").trim();
  if (!ustn) throw invalid("ustn is required");

  const trade = await db.trade.findUnique({
    where: { ustn },
    select: { id: true, ustn: true, buyerGtid: true, sellerGtid: true, tradeValueUsd: true, status: true },
  });
  if (!trade) throw notFound("Trade", ustn);

  // Unpaid PENDING/APPROVED COMMERCIAL receivables on this trade.
  const sellable = await db.invoice.findMany({
    where: {
      tradeId: trade.id,
      type: "COMMERCIAL",
      status: { in: [...SELLABLE_INVOICE_STATUSES] },
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }], // deterministic default pick
  });
  const unpaid = sellable.filter((i) => i.amountUsd - i.paidAmountUsd > CENT_EPSILON);
  if (unpaid.length === 0) {
    throw notFound(
      "Unpaid COMMERCIAL receivable",
      `trade ${ustn} (no PENDING/APPROVED COMMERCIAL invoice with an outstanding balance)`,
    );
  }

  let invoice = unpaid[0];
  if (input.invoiceId) {
    const wanted = unpaid.find((i) => i.id === input.invoiceId);
    if (!wanted) {
      throw notFound(
        "Invoice",
        `${input.invoiceId} on trade ${ustn} (not an unpaid PENDING/APPROVED COMMERCIAL invoice of this trade)`,
      );
    }
    invoice = wanted;
  }

  // One open offer per receivable at a time — no double-discounting.
  const openOffer = await db.discountOffer.findFirst({
    where: { invoiceId: invoice.id, status: { in: ["OFFERED", "ACCEPTED"] } },
    orderBy: { createdAt: "desc" },
  });
  if (openOffer) {
    throw conflict(
      `an open early-pay offer already exists for invoice ${invoice.number} (${openOffer.offerId}, status ${openOffer.status})`,
    );
  }

  // Face = the OUTSTANDING receivable (never more than is still owed).
  const outstandingUsd = round2(invoice.amountUsd - invoice.paidAmountUsd);

  const curve = await computePricingCurve({
    faceUsd: outstandingUsd,
    dueDate: invoice.dueDate,
    createdAt: invoice.createdAt,
    payerGtid: invoice.payerGtid,
    daysEarlyOverride: input.daysEarly,
    discountPctOverride: input.discountPct,
  });

  // Deterministic offer id: EPD-YYYYMMDD-NNN.
  const day = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const prefix = `EPD-${day}-`;
  const sameDay = await db.discountOffer.count({ where: { offerId: { startsWith: prefix } } });
  let row: Awaited<ReturnType<typeof db.discountOffer.create>> | null = null;
  let seq = sameDay + 1;
  for (let attempt = 0; attempt < 50 && !row; attempt++, seq++) {
    const offerId = `${prefix}${String(seq).padStart(3, "0")}`;
    try {
      row = await db.discountOffer.create({
        data: {
          offerId,
          invoiceId: invoice.id,
          ustn,
          invoiceNumber: invoice.invoiceNumber || invoice.number,
          faceUsd: outstandingUsd,
          discountPct: curve.discountPct,
          advanceUsd: curve.advanceUsd,
          daysEarly: curve.daysEarly,
          aprEquivalent: curve.aprEquivalent,
          sellerGtid: invoice.payeeGtid, // the receivable holder offering early pay
          status: "OFFERED",
        },
      });
    } catch (e: unknown) {
      // unique-offerId collision (concurrent builders) — deterministically retry
      const msg = e instanceof Error ? e.message : String(e);
      if (!/unique|constraint/i.test(msg)) throw e;
    }
  }
  if (!row) throw new EarlyPayError("could not allocate a unique offerId", 500, "ID_EXHAUSTED");

  logger.info("[early-pay] offer built", {
    offerId: row.offerId,
    ustn,
    invoiceNumber: row.invoiceNumber,
    faceUsd: row.faceUsd,
    discountPct: row.discountPct,
    advanceUsd: row.advanceUsd,
    aprEquivalent: row.aprEquivalent,
  });

  await appendEvent({
    ustn,
    eventType: "EARLY_PAY_OFFER_CREATED",
    eventTypeCategory: "ASSERTION",
    sourceSystem: "SGTX",
    actor: "SGTX",
    sourceReference: row.offerId,
    idempotencyKey: `epd:create:${row.offerId}`,
    notes:
      `Early-pay offer ${row.offerId} listed on ${ustn} for invoice ${row.invoiceNumber}: ` +
      `face ${outstandingUsd} USD, discount ${curve.discountPct}% (${curve.discountUsd} USD), ` +
      `advance ${curve.advanceUsd} USD, ${curve.daysEarly}d early, APR-equivalent ${curve.aprEquivalent}%. ` +
      `Pricing: APR base ${curve.aprBasePct}% (TRI premium +${curve.triRiskPremiumPct}%, age premium +${curve.agePremiumPct}%).`,
  }).catch(() => {});

  return {
    offer: { ...toOfferView(row), aprBasePct: curve.aprBasePct },
    curve,
    invoice: {
      id: invoice.id,
      number: invoice.number,
      amountUsd: invoice.amountUsd,
      paidAmountUsdBefore: invoice.paidAmountUsd,
      outstandingUsd,
      status: invoice.status,
      payerGtid: invoice.payerGtid,
      payeeGtid: invoice.payeeGtid,
      dueDate: invoice.dueDate ? invoice.dueDate.toISOString() : null,
    },
    trade: {
      ustn: trade.ustn,
      buyerGtid: trade.buyerGtid,
      sellerGtid: trade.sellerGtid,
      tradeValueUsd: trade.tradeValueUsd,
      status: trade.status,
    },
  };
}

// ============ 3) acceptOffer ============

export async function acceptOffer(offerId: string, funderGtid: string): Promise<OfferView> {
  if (!offerId) throw invalid("offerId is required");
  if (!funderGtid) throw invalid("funderGtid is required");

  const offer = await findOfferByKey(offerId);

  if (offer.status !== "OFFERED") {
    throw conflict(
      `cannot accept early-pay offer ${offer.offerId} in status ${offer.status} (only OFFERED offers can be accepted)`,
    );
  }

  // Funder must be a live, sanctions-clear BANK or PFI tenant.
  const funder = await db.tenant.findUnique({
    where: { gtid: funderGtid },
    select: { gtid: true, legalName: true, type: true, lifecycleState: true, sanctionsCleared: true },
  });
  if (!funder) throw notFound("Tenant", funderGtid);
  if (funder.type !== "BANK" && funder.type !== "PFI") {
    throw ineligible(
      `funder ${funderGtid} (${funder.legalName}) is a ${funder.type} tenant — only BANK/PFI tenants can take early-pay receivables`,
    );
  }
  if (funder.lifecycleState === "EXITED" || funder.lifecycleState === "SUSPENDED") {
    throw ineligible(`funder ${funderGtid} is ${funder.lifecycleState} — cannot take receivables`);
  }
  if (funder.sanctionsCleared === false) {
    throw ineligible(`funder ${funderGtid} is sanctions-flagged — cannot take receivables`);
  }
  if (funder.gtid === offer.sellerGtid) {
    throw ineligible(
      `funder ${funderGtid} is also the seller of offer ${offer.offerId} — self-dealing is rejected`,
    );
  }

  const updated = await db.discountOffer.update({
    where: { id: offer.id },
    data: { status: "ACCEPTED", funderGtid },
  });

  logger.info("[early-pay] offer accepted", {
    offerId: updated.offerId,
    funderGtid,
    advanceUsd: updated.advanceUsd,
  });

  await appendEvent({
    ustn: updated.ustn,
    eventType: "EARLY_PAY_OFFER_ACCEPTED",
    eventTypeCategory: "ASSERTION",
    sourceSystem: "SGTX",
    actor: funder.gtid,
    sourceReference: updated.offerId,
    idempotencyKey: `epd:accept:${updated.offerId}`,
    notes:
      `Early-pay offer ${updated.offerId} accepted by ${funder.legalName} (${funderGtid}, ${funder.type}): ` +
      `advances ${updated.advanceUsd} USD to seller ${updated.sellerGtid} against face ${updated.faceUsd} USD.`,
  }).catch(() => {});

  return toOfferView(updated);
}

// ============ 4) settleOffer ============

export async function settleOffer(offerId: string): Promise<SettleResult> {
  if (!offerId) throw invalid("offerId is required");

  const offer = await findOfferByKey(offerId);

  if (offer.status !== "ACCEPTED") {
    throw conflict(
      `cannot settle early-pay offer ${offer.offerId} in status ${offer.status} (only ACCEPTED offers with a committed funder can settle)`,
    );
  }

  // REAL Invoice mutation — the funder's advance lands on the payee's ledger.
  let invoiceResult: SettleResult["invoice"] | null = null;
  if (offer.invoiceId) {
    const invoice = await db.invoice.findUnique({ where: { id: offer.invoiceId } });
    if (!invoice) throw notFound("Invoice", offer.invoiceId);

    const outstandingBefore = invoice.amountUsd - invoice.paidAmountUsd;
    if (invoice.status === "PAID" || outstandingBefore <= CENT_EPSILON) {
      throw conflict(
        `cannot settle early-pay offer ${offer.offerId}: invoice ${invoice.number} is already fully paid`,
      );
    }
    if (invoice.status === "DISPUTED") {
      throw conflict(
        `cannot settle early-pay offer ${offer.offerId}: invoice ${invoice.number} is DISPUTED`,
      );
    }

    const paidAfter = round2(invoice.paidAmountUsd + offer.advanceUsd);
    const fullyCovered = paidAfter + CENT_EPSILON >= invoice.amountUsd;

    const updatedInvoice = await db.invoice.update({
      where: { id: invoice.id },
      data: {
        paidAmountUsd: paidAfter,
        ...(fullyCovered ? { status: "PAID", paidAt: new Date() } : {}),
      },
    });

    invoiceResult = {
      id: invoice.id,
      number: invoice.number,
      statusBefore: invoice.status,
      statusAfter: updatedInvoice.status,
      paidAmountUsdBefore: invoice.paidAmountUsd,
      paidAmountUsdAfter: updatedInvoice.paidAmountUsd,
      outstandingAfterUsd: round2(invoice.amountUsd - updatedInvoice.paidAmountUsd),
      fullyCovered,
      paidAt: updatedInvoice.paidAt ? updatedInvoice.paidAt.toISOString() : null,
    };
  }

  const updated = await db.discountOffer.update({
    where: { id: offer.id },
    data: { status: "SETTLED" },
  });

  logger.info("[early-pay] offer settled", {
    offerId: updated.offerId,
    funderGtid: updated.funderGtid,
    advanceUsd: updated.advanceUsd,
    invoice: invoiceResult,
  });

  await appendEvent({
    ustn: updated.ustn,
    eventType: "EARLY_PAY_OFFER_SETTLED",
    eventTypeCategory: "ASSERTION",
    sourceSystem: "SGTX",
    actor: updated.funderGtid || "SGTX",
    sourceReference: updated.offerId,
    idempotencyKey: `epd:settle:${updated.offerId}`,
    notes:
      `Early-pay offer ${updated.offerId} settled: funder ${updated.funderGtid} advanced ` +
      `${updated.advanceUsd} USD to seller ${updated.sellerGtid}.` +
      (invoiceResult
        ? ` Invoice ${invoiceResult.number} paidAmountUsd ${invoiceResult.paidAmountUsdBefore} → ${invoiceResult.paidAmountUsdAfter}, ` +
          `status ${invoiceResult.statusBefore} → ${invoiceResult.statusAfter}` +
          (invoiceResult.fullyCovered
            ? " (fully covered, paidAt set)."
            : ` (partial — outstanding ${invoiceResult.outstandingAfterUsd} USD).`)
        : " (no linked invoice row)."),
  }).catch(() => {});

  return { offer: toOfferView(updated), invoice: invoiceResult! };
}

// ============ 5) expireStale ============

/**
 * Flip OFFERED offers whose early-pay window has elapsed (createdAt +
 * daysEarly days in the past — the discount was only priced for that window)
 * to EXPIRED. Returns the expired offer views.
 */
export async function expireStale(): Promise<{ expired: OfferView[] }> {
  const now = Date.now();
  const open = await db.discountOffer.findMany({ where: { status: "OFFERED" } });
  const stale = open.filter((o) => o.createdAt.getTime() + o.daysEarly * DAY_MS < now);

  const expired: OfferView[] = [];
  for (const o of stale) {
    const updated = await db.discountOffer.update({
      where: { id: o.id },
      data: { status: "EXPIRED" },
    });
    expired.push(toOfferView(updated));
    await appendEvent({
      ustn: updated.ustn,
      eventType: "EARLY_PAY_OFFER_EXPIRED",
      eventTypeCategory: "ASSERTION",
      sourceSystem: "SGTX",
      actor: "SGTX",
      sourceReference: updated.offerId,
      idempotencyKey: `epd:expire:${updated.offerId}`,
      notes: `Early-pay offer ${updated.offerId} expired — its ${updated.daysEarly}d early-pay window closed without a funder accepting.`,
    }).catch(() => {});
  }

  if (expired.length > 0) {
    logger.info("[early-pay] stale offers expired", { count: expired.length });
  }
  return { expired };
}

// ============ 6) Reads ============

export async function earlyPayStats(): Promise<EarlyPayStats> {
  const rows = await db.discountOffer.findMany();
  const byStatus: Record<string, number> = {};
  for (const s of OFFER_STATUSES) byStatus[s] = 0;
  for (const r of rows) byStatus[r.status] = (byStatus[r.status] || 0) + 1;

  const priced = rows.filter((r) => r.status === "ACCEPTED" || r.status === "SETTLED");
  const avg = (nums: number[]): number | null =>
    nums.length === 0 ? null : round2(nums.reduce((a, b) => a + b, 0) / nums.length);

  return {
    totalOffers: rows.length,
    byStatus,
    listedFaceUsd: round2(rows.reduce((a, r) => a + r.faceUsd, 0)),
    openFaceUsd: round2(
      rows.filter((r) => r.status === "OFFERED").reduce((a, r) => a + r.faceUsd, 0),
    ),
    acceptedFaceUsd: round2(
      rows.filter((r) => r.status === "ACCEPTED").reduce((a, r) => a + r.faceUsd, 0),
    ),
    settledFaceUsd: round2(
      rows.filter((r) => r.status === "SETTLED").reduce((a, r) => a + r.faceUsd, 0),
    ),
    settledAdvanceUsd: round2(
      rows.filter((r) => r.status === "SETTLED").reduce((a, r) => a + r.advanceUsd, 0),
    ),
    avgDiscountPct: avg(priced.map((r) => r.discountPct)),
    avgAprEquivalent: avg(priced.map((r) => r.aprEquivalent)),
    avgDaysEarly: avg(priced.map((r) => r.daysEarly)),
    expiredCount: byStatus["EXPIRED"] || 0,
    fundingTenants: new Set(
      rows
        .filter((r) => r.funderGtid && (r.status === "ACCEPTED" || r.status === "SETTLED"))
        .map((r) => r.funderGtid as string),
    ).size,
  };
}

export async function listOffers(limit = 20): Promise<OfferView[]> {
  const rows = await db.discountOffer.findMany({
    orderBy: { createdAt: "desc" },
    take: Math.max(1, Math.min(100, Math.floor(limit) || 20)),
  });
  return rows.map(toOfferView);
}

export async function offersForTrade(ustn: string): Promise<TradeOffersResult> {
  if (!ustn) throw invalid("ustn is required");
  const trade = await db.trade.findUnique({ where: { ustn }, select: { id: true, ustn: true } });
  if (!trade) throw notFound("Trade", ustn);

  const rows = await db.discountOffer.findMany({
    where: { ustn },
    orderBy: { createdAt: "desc" },
  });

  // Receivables still sellable on this trade (marketplace candidates).
  const sellable = await db.invoice.findMany({
    where: { tradeId: trade.id, type: "COMMERCIAL", status: { in: [...SELLABLE_INVOICE_STATUSES] } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  const candidates = sellable
    .filter((i) => i.amountUsd - i.paidAmountUsd > CENT_EPSILON)
    .map(toInvoiceCandidate);

  return { ustn, offers: rows.map(toOfferView), sellableInvoices: candidates };
}

// ============ shared lookup ============

async function findOfferByKey(key: string) {
  const offer =
    (await db.discountOffer.findUnique({ where: { offerId: key } })) ||
    (await db.discountOffer.findUnique({ where: { id: key } }));
  if (!offer) throw notFound("Early-pay offer", key);
  return offer;
}
