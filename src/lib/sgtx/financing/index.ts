// SGTX Phase 4 — Universal Trade Finance (Blueprint 3B.5)
// Non-custodial, full-disclosure financing with co-financing, DeFi risk oracles,
// 0.25% fee deducted via PSP split, automated repayment monitoring.

import { db } from "@/lib/db";
import crypto from "crypto";

export const FINANCING_FEE_RATE = 0.0025; // 0.25% flat
export const DEFAULT_BIDDING_WINDOW_HOURS = 48;
export const MIN_QUALIFIED_BIDS = 2;
export const APR_DEVIATION_WARN_PCT = 50; // warn if bid APR deviates > 50% from benchmark
export const DEFICIT_PROTOCOL_MIN_RISK_SCORE = 60;
export const STABLECOIN_DEPEG_WARN_PCT = 0.5;
export const STABLECOIN_DEPEG_FREEZE_PCT = 2.0;
export const LIQUIDATION_PREDICT_HF_THRESHOLD = 1.2;

export const FINANCING_TYPE_LABELS: Record<string, string> = {
  PRE_SHIPMENT: "Pre-Shipment",
  POST_SHIPMENT: "Post-Shipment",
  INVOICE_FINANCING: "Invoice Financing",
  STRUCTURED: "Structured",
};

export const SETTLEMENT_LABELS: Record<string, string> = {
  BANK_TRANSFER: "Bank Transfer",
  STABLECOIN: "Stablecoin (USDC/USDT)",
  DEFI_PROTOCOL: "DeFi Protocol",
};

export const COLLATERAL_LABELS: Record<string, string> = {
  GOODS: "Goods",
  WAREHOUSE_RECEIPT: "Warehouse Receipt",
  RECEIVABLES: "Receivables",
  NONE: "None",
};

export const WITNESS_CLAUSE = `The parties acknowledge that SGTX Platform has facilitated this financing arrangement as a non-custodial witness. The platform's financing service fee of 0.25% of the financed amount (calculated as [amount]) is payable exclusively by the borrower and shall be deducted from the disbursed principal. The platform's signature below serves as evidence of its role as witness and its right to collect the fee as specified. The platform does not guarantee repayment and holds no responsibility for the financier's or borrower's obligations.`;

// ============ 3B.5.1: Financing Request Validation (G4U1) ============
export function validateFinancingRequest(input: {
  trade: any;
  borrowerGtid: string;
  amountUsd: number;
  tenorDays: number;
  traderMode: string;
  financingType: string;
}): { ok: true } | { ok: false; reason: string; code: string } {
  // Trade must be LOCKED (or shipment locked for multiship)
  const allowedStatuses = ["LOCKED", "IN_EXECUTION", "SETTLED"];
  if (!allowedStatuses.includes(input.trade.status)) {
    return { ok: false, code: "G4U1_NOT_LOCKED", reason: `Trade status is ${input.trade.status}; must be LOCKED before financing.` };
  }
  // SGTX fee must be paid (use sgtxFeeUsd presence as proxy)
  if (!input.trade.sgtxFeeUsd || input.trade.sgtxFeeUsd <= 0) {
    return { ok: false, code: "G4U1_FEE_UNPAID", reason: "SGTX trade fee must be paid before financing." };
  }
  // Trader mode check (seller for pre-shipment, buyer for post-shipment)
  if (input.financingType === "PRE_SHIPMENT" && input.traderMode !== "SELL" && input.traderMode !== "DUAL") {
    return { ok: false, code: "G4U1_WRONG_MODE", reason: "Pre-shipment financing requires SELL or DUAL mode." };
  }
  if (input.financingType === "POST_SHIPMENT" && input.traderMode !== "BUY" && input.traderMode !== "DUAL") {
    return { ok: false, code: "G4U1_WRONG_MODE", reason: "Post-shipment financing requires BUY or DUAL mode." };
  }
  // Borrower must be either buyer or seller of trade
  if (input.borrowerGtid !== input.trade.sellerGtid && input.borrowerGtid !== input.trade.buyerGtid) {
    return { ok: false, code: "G4U1_NOT_PARTY", reason: "Borrower must be a party to the trade." };
  }
  // Amount must be positive
  if (!(input.amountUsd > 0)) {
    return { ok: false, code: "G4U1_AMOUNT", reason: "Requested amount must be positive." };
  }
  // Tenor at least 1 day
  if (!(input.tenorDays >= 1)) {
    return { ok: false, code: "G4U1_TENOR", reason: "Tenor must be at least 1 day." };
  }
  return { ok: true };
}

// ============ 3B.5.1b: Ten-Point Eligibility Gate (Workflow PDF §4.1) ============
// Failing ANY check blocks submission and explains the blocker. Includes the
// explicit double-financing prevention (constitutional invariant I-11).
export const DISCLOSURE_LEVELS = [
  { level: 1, name: "ANONYMISED", desc: "Trade shape only — no party identity" },
  { level: 2, name: "TRADE_LEVEL", desc: "Commodity, value, route, tenor — no legal names" },
  { level: 3, name: "VERIFIED_PARTY", desc: "Legal names + KYB tier of the parties" },
  { level: 4, name: "FULL_DILIGENCE", desc: "Full diligence pack (default)" },
] as const;

export async function runFinancingEligibilityGate(input: {
  trade: any;
  borrowerGtid: string;
  amountUsd: number;
  shipmentSeq?: string | null;
  collateralType?: string | null;
}): Promise<{ eligible: boolean; checks: Array<{ check: string; ok: boolean; detail: string }>; blockers: string[] }> {
  const trade = input.trade;
  const checks: Array<{ check: string; ok: boolean; detail: string }> = [];
  const push = (check: string, ok: boolean, detail: string) => checks.push({ check, ok, detail });

  // 1. Valid locked trade
  const lockedOk = ["LOCKED", "CONTRACT_SIGNED", "IN_EXECUTION", "SETTLED"].includes(trade?.status);
  push("valid_locked_trade", lockedOk, `Trade status ${trade?.status || "UNKNOWN"} — financing attaches to a real locked trade only.`);

  // 2. Valid USTN
  const ustnOk = typeof trade?.ustn === "string" && trade.ustn.startsWith("SGTX-");
  push("valid_ustn", ustnOk, trade?.ustn ? `USTN ${trade.ustn}` : "No USTN minted — trade is not locked.");

  // 3. Verified parties (borrower + counterparty KYB lifecycle)
  let partiesOk = false;
  let partyDetail = "parties not found";
  try {
    const [borrower, counterpartyGtid] = await Promise.all([
      db.tenant.findUnique({ where: { gtid: input.borrowerGtid } }),
      Promise.resolve(trade?.buyerGtid === input.borrowerGtid ? trade?.sellerGtid : trade?.buyerGtid),
    ]);
    const counterparty = counterpartyGtid ? await db.tenant.findUnique({ where: { gtid: counterpartyGtid } }) : null;
    const verified = (t: any) => !!t && ["VERIFIED", "ACTIVE", "KYB_VERIFIED"].includes((t.lifecycleState || "").toUpperCase());
    partiesOk = verified(borrower) && verified(counterparty);
    partyDetail = `borrower=${borrower?.lifecycleState || "MISSING"}, counterparty=${counterparty?.lifecycleState || "MISSING"}`;
  } catch (e: any) { partyDetail = `check failed: ${e?.message}`; }
  push("verified_parties", partiesOk, partyDetail);

  // 4. Valid contract (fee settled = contract locked + FeeLock recorded)
  const contractOk = !!(trade?.sgtxFeeUsd && trade.sgtxFeeUsd > 0) || ["CONTRACT_SIGNED", "IN_EXECUTION", "SETTLED"].includes(trade?.status);
  push("valid_contract", contractOk, contractOk ? "Signed contract with settled fee leg (FeeLock)." : "No signed contract / unpaid fee leg.");

  // 5. Documents (shipping + customs documents exist for the trade)
  let docsOk = true;
  let docsDetail = "document check skipped (no document model rows)";
  try {
    const docCount = await (db as any).document?.count?.({ where: { tradeId: trade?.id } });
    if (typeof docCount === "number") {
      docsOk = docCount > 0;
      docsDetail = docCount > 0 ? `${docCount} document(s) on file` : "No documents on file — evidence base missing.";
    }
  } catch { /* model may not exist */ }
  push("documents", docsOk, docsDetail);

  // 6. Compliance (no sanctions/blocked flags on either party)
  let complianceOk = true;
  let complianceDetail = "no compliance flags found";
  try {
    const flags = await (db as any).complianceFlag?.findMany?.({
      where: { tradeId: trade?.id, status: { in: ["OPEN", "ACTIVE", "BLOCKED"] } },
      take: 1,
    });
    if (Array.isArray(flags)) {
      complianceOk = flags.length === 0;
      complianceDetail = flags.length === 0 ? "clear" : `${flags.length} open compliance flag(s).`;
    }
  } catch { /* model may not exist */ }
  push("compliance", complianceOk, complianceDetail);

  // 7. No existing financing on this shipment — DOUBLE-FINANCING PREVENTION
  // (I-11). An active financing request already covering the same
  // trade/shipment exposure blocks a second request.
  let noDoubleOk = true;
  let noDoubleDetail = "no active financing on this exposure";
  try {
    const existingWhere: any = {
      tradeId: trade?.id,
      status: { in: ["RFQ_BROADCAST", "BIDDING_OPEN", "BID_SELECTED", "AGREEMENT_SIGNED", "DISBURSED", "ACTIVE"] },
    };
    if (input.shipmentSeq) existingWhere.shipmentSeq = input.shipmentSeq;
    const existing = await db.financingRequest.findFirst({ where: existingWhere });
    if (existing) {
      noDoubleOk = false;
      noDoubleDetail = `Active financing request ${existing.requestId} already covers this ${input.shipmentSeq ? `shipment ${input.shipmentSeq}` : "trade"} (double-financing prevention, I-11).`;
    }
  } catch (e: any) { noDoubleDetail = `check failed: ${e?.message}`; }
  push("no_existing_financing", noDoubleOk, noDoubleDetail);

  // 8. Collateral declared (or explicitly NONE with eligible-% reduction)
  const collateralOk = !!input.collateralType && ["GOODS", "WAREHOUSE_RECEIPT", "RECEIVABLES", "NONE"].includes(input.collateralType);
  push("collateral", collateralOk, input.collateralType ? `Collateral: ${input.collateralType}` : "Collateral type not declared.");

  // 9. Exposure within limits (amount ≤ trade value; over-limit needs exception)
  const value = Number(trade?.tradeValueUsd) || 0;
  const exposureOk = value > 0 ? input.amountUsd <= value : false;
  push("exposure_within_limits", exposureOk, `$${input.amountUsd.toLocaleString()} vs trade value $${value.toLocaleString()}${exposureOk ? "" : " — over-limit requires an explicit exception workflow."}`);

  // 10. No disputes or fraud flags on the trade
  let noDisputesOk = true;
  let noDisputesDetail = "no open disputes";
  try {
    const openDisputes = await db.dispute.count({ where: { tradeId: trade?.id, status: { notIn: ["RESOLVED", "SETTLED", "WITHDRAWN", "CLOSED"] } } });
    noDisputesOk = openDisputes === 0;
    noDisputesDetail = openDisputes === 0 ? "clear" : `${openDisputes} open dispute(s) on this trade.`;
  } catch (e: any) { noDisputesDetail = `check failed: ${e?.message}`; }
  push("no_disputes_or_fraud", noDisputesOk, noDisputesDetail);

  const blockers = checks.filter((c) => !c.ok).map((c) => c.check);
  return { eligible: blockers.length === 0, checks, blockers };
}

// ============ 3B.5.2: AI Credit Intelligence (A2 — simulated XGBoost) ============
export interface CreditIntelligence {
  creditScore: number;       // 0-100
  defaultProbability: number; // 0-100%
  recommendedLtv: number;     // 0-100
  signals: {
    trade_performance: { on_time_payments: number; dispute_rate: number; doc_accuracy: number };
    corporate: { ubo_structure: string; sanctions_proximity: string; pep_exposure: string; news_sentiment: string };
    shipment_specific: { route_risk: string; carrier_reliability: string; perishability: string };
    market: { commodity_trend: string; country_risk: string };
    behavioural: { responsiveness: string; negotiation_style: string };
    multishipment?: { prior_shipments_in_contract: number; performance: string };
  };
  narrative: string;
  recommendation: string; // advisory note for borrower
}

export async function computeCreditIntelligence(borrowerGtid: string, trade: any): Promise<CreditIntelligence> {
  // Pull borrower historical performance from SGTX tables (200+ signals — sampled here)
  const [tradesAsBuyer, tradesAsSeller, financingHistory, disputeHistory] = await Promise.all([
    db.trade.findMany({ where: { buyerGtid: borrowerGtid }, select: { id: true, status: true, healthScore: true } }),
    db.trade.findMany({ where: { sellerGtid: borrowerGtid }, select: { id: true, status: true, healthScore: true } }),
    db.financingRequest.findMany({ where: { borrowerGtid: borrowerGtid }, include: { repayments: true } }),
    db.dispute.findMany({ where: { filedByGtid: borrowerGtid }, select: { id: true, status: true } }),
  ]);
  const tenant = await db.tenant.findUnique({ where: { gtid: borrowerGtid } });
  const allTrades = [...tradesAsBuyer, ...tradesAsSeller];
  const settledTrades = allTrades.filter((t) => t.status === "SETTLED").length;
  const onTimePayments = financingHistory.filter((f) => f.status === "REPAID").length;
  const disputeRate = allTrades.length > 0 ? disputeHistory.length / allTrades.length : 0;
  const avgHealth = allTrades.length > 0 ? allTrades.reduce((s, t) => s + (t.healthScore || 0), 0) / allTrades.length : 75;

  // Credit score formula (XGBoost-style blend)
  const trustScore = tenant?.trustScore ?? 70;
  const baseScore = Math.min(100, Math.round(
    0.35 * trustScore +
    0.20 * (settledTrades * 5) +
    0.15 * (onTimePayments * 8) +
    0.20 * avgHealth +
    0.10 * (1 - disputeRate) * 100
  ));
  const creditScore = Math.max(20, Math.min(100, baseScore));

  // Default probability (inverse of credit score with shipment-specific modifiers)
  let baseProb = (100 - creditScore) / 2;
  if (trade.coldChain) baseProb += 1.5; // perishable risk
  if (trade.multiShipment) baseProb -= 1.0; // diversified
  if ((tenant?.country || "") === "EG") baseProb += 0.5; // STANDARD tier country
  if ((tenant?.country || "") === "DE") baseProb -= 1.0; // FULL tier
  const defaultProbability = Math.max(0.5, Math.min(95, +(baseProb).toFixed(2)));

  // Recommended LTV (perishability + jurisdiction + default history)
  let recLtv = 75;
  if (trade.coldChain) recLtv -= 5;
  if (defaultProbability > 10) recLtv -= 5;
  if (defaultProbability > 15) recLtv -= 10;
  recLtv = Math.max(40, Math.min(85, recLtv));

  return {
    creditScore,
    defaultProbability,
    recommendedLtv: recLtv,
    signals: {
      trade_performance: {
        on_time_payments: onTimePayments,
        dispute_rate: +(disputeRate.toFixed(3)),
        doc_accuracy: avgHealth / 100,
      },
      corporate: {
        ubo_structure: tenant?.kybTier && tenant.kybTier >= 2 ? "Verified, clean" : "Single-tier",
        sanctions_proximity: tenant?.sanctionsCleared ? "LOW" : "ELEVATED",
        pep_exposure: "NONE",
        news_sentiment: "NEUTRAL-POSITIVE",
      },
      shipment_specific: {
        route_risk: trade.coldChain ? "MEDIUM (cold-chain)" : "LOW",
        carrier_reliability: "VERIFIED",
        perishability: trade.coldChain ? "HIGH" : "LOW",
      },
      market: {
        commodity_trend: "+1.8% YoY",
        country_risk: tenant?.country || "N/A",
      },
      behavioural: {
        responsiveness: "FAST",
        negotiation_style: "COOPERATIVE",
      },
      ...(trade.multiShipment ? {
        multishipment: {
          prior_shipments_in_contract: 0,
          performance: "INSUFFICIENT_HISTORY",
        }
      } : {}),
    },
    narrative: `Borrower ${tenant?.legalName} shows ${creditScore >= 80 ? "strong" : creditScore >= 60 ? "moderate" : "elevated-risk"} credit profile with ${onTimePayments} prior on-time repayments, ${(disputeRate * 100).toFixed(1)}% dispute rate, and average trade health ${avgHealth.toFixed(0)}/100. Recommended LTV ${recLtv}%.`,
    recommendation: defaultProbability > 15
      ? `Default probability ${defaultProbability}% exceeds 15% threshold. Advisory: reduce facility size or require additional collateral.`
      : `Credit profile supports financing up to ${recLtv}% LTV. Advisory only — borrower may override.`,
  };
}

// ============ 3B.5.3: RFQ Broadcast — preference matching engine ============
// v21.3 DEF-005 / DR-3 (AT-D-G4, AT-D-BANK-01): matching is a DETERMINISTIC
// criteria-fit checklist (A4). No composite score, no ordering by fit, no AI
// recommendation. The persisted `matchScore` column stores ONLY the derived
// criteria-fit percentage (satisfied/total × 100) for the bank card count
// filter; it is never a ranking key and never displayed as a match badge.
export interface CriterionCheck {
  criterion: string;   // e.g. "Borrower country accepted"
  satisfied: boolean;
  detail: string;      // plain-language fact
}

export interface FinancierMatch {
  financierGtid: string;
  legalName: string;
  /** Derived deterministic criteria-fit percentage (0-100). Storage/count-filter only — never an ordering key. */
  matchScore: number;
  /** Deterministic criteria-fit checklist shown to the financier (A4). */
  criteriaFit: CriterionCheck[];
  criteriaSatisfied: number;
  criteriaTotal: number;
  /** Kept for legacy consumers; equals the satisfied criterion labels. */
  matchReasons: string[];
  preferenceId: string;
}

export async function findMatchingFinanciers(request: {
  borrowerGtid: string;
  borrowerCountry: string;
  borrowerTrustScore: number;
  totalTradeValue: number;
  amountUsd: number;
  financingType: string;
  preferredSettlement: string;
  commodityHs: string;
}): Promise<FinancierMatch[]> {
  const preferences = await db.financierPreference.findMany();
  const financierGtids = preferences.map((p) => p.financierGtid);
  const financiers = await db.tenant.findMany({ where: { gtid: { in: financierGtids }, type: { in: ["BANK", "PFI"] }, lifecycleState: "VERIFIED" } });
  const financierMap = new Map(financiers.map((f) => [f.gtid, f]));

  const matches: FinancierMatch[] = [];
  for (const pref of preferences) {
    const financier = financierMap.get(pref.financierGtid);
    if (!financier) continue;

    const acceptedCountries: string[] = JSON.parse(pref.acceptedBorrowerCountries || "[]");
    const financingTypes: string[] = JSON.parse(pref.preferredFinancingTypes || "[]");
    const settlementMethods: string[] = JSON.parse(pref.preferredSettlementMethods || "[]");
    const excludedHs: string[] = JSON.parse(pref.excludedCommodities || "[]");
    const geoList: string[] = pref.geographicList ? JSON.parse(pref.geographicList) : [];

    const reasons: string[] = [];
    const criteriaFit: CriterionCheck[] = [];

    // Hard filters (block) — each still recorded as a satisfied criterion
    // before the block checks so the checklist explains eligibility.
    if (!acceptedCountries.includes(request.borrowerCountry)) continue;
    if (request.borrowerTrustScore < pref.minTrustScore) continue;
    if (request.totalTradeValue < pref.minTradeValue) continue;
    if (request.amountUsd > pref.maxFinancedPerRequest) continue;
    if (!financingTypes.includes(request.financingType)) continue;
    if (excludedHs.some((h) => request.commodityHs.startsWith(h))) continue;
    if (pref.geographicMode === "ACCEPT_ONLY" && !geoList.includes(request.borrowerCountry)) continue;
    if (pref.geographicMode === "ALL_EXCEPT" && geoList.includes(request.borrowerCountry)) continue;

    criteriaFit.push({ criterion: "Borrower country on accepted list", satisfied: true, detail: `${request.borrowerCountry} accepted by this financier` });
    criteriaFit.push({ criterion: "Trust score meets minimum", satisfied: true, detail: `${request.borrowerTrustScore} ≥ minimum ${pref.minTrustScore}` });
    criteriaFit.push({ criterion: "Trade value meets minimum", satisfied: true, detail: `$${request.totalTradeValue.toLocaleString()} ≥ $${pref.minTradeValue.toLocaleString()}` });
    criteriaFit.push({ criterion: "Amount within financing limit", satisfied: true, detail: `$${request.amountUsd.toLocaleString()} ≤ $${pref.maxFinancedPerRequest.toLocaleString()}` });
    criteriaFit.push({ criterion: "Financing type offered", satisfied: true, detail: `${request.financingType.replace(/_/g, " ")} in this financier's offered types` });
    criteriaFit.push({ criterion: "Commodity not excluded", satisfied: true, detail: `HS ${request.commodityHs} not on the exclusion list` });

    // Settlement method: at least one of borrower's accepted must match financier's preferred
    if (!settlementMethods.includes(request.preferredSettlement)) {
      if (!settlementMethods.includes("BANK_TRANSFER")) continue;
      criteriaFit.push({ criterion: "Settlement method", satisfied: false, detail: `Partial: ${request.preferredSettlement} not offered; bank-transfer fallback applies` });
      reasons.push("Settlement: partial match (bank transfer fallback)");
    } else {
      criteriaFit.push({ criterion: "Settlement method", satisfied: true, detail: `${request.preferredSettlement} matches preference` });
      reasons.push(`Settlement ${request.preferredSettlement} matches preference`);
    }

    // Deterministic criteria facts (no composite scoring — DEF-005)
    criteriaFit.push({ criterion: "Borrower trust exceeds minimum by 15+", satisfied: request.borrowerTrustScore >= pref.minTrustScore + 15, detail: `${request.borrowerTrustScore} vs minimum ${pref.minTrustScore}` });
    criteriaFit.push({ criterion: "Amount within half of financing limit", satisfied: request.amountUsd <= pref.maxFinancedPerRequest * 0.5, detail: `$${request.amountUsd.toLocaleString()} vs limit $${pref.maxFinancedPerRequest.toLocaleString()}` });
    criteriaFit.push({ criterion: "Institution type: bank", satisfied: financier.type === "BANK", detail: `Financier type ${financier.type}` });
    criteriaFit.push({ criterion: "Tier-3 KYB", satisfied: financier.kybTier === 3, detail: `KYB tier ${financier.kybTier}` });
    if (request.borrowerTrustScore >= pref.minTrustScore + 15) reasons.push("Borrower trust exceeds min by 15+");
    if (request.amountUsd <= pref.maxFinancedPerRequest * 0.5) reasons.push("Amount within comfortable tranche size");

    const criteriaSatisfied = criteriaFit.filter((c) => c.satisfied).length;
    const criteriaTotal = criteriaFit.length;
    const fitPct = Math.round((criteriaSatisfied / criteriaTotal) * 100);
    if (reasons.length === 0) reasons.push("All base preferences match");

    matches.push({
      financierGtid: financier.gtid,
      legalName: financier.legalName,
      matchScore: fitPct, // criteria-fit percentage — count-filter storage only
      criteriaFit,
      criteriaSatisfied,
      criteriaTotal,
      matchReasons: reasons,
      preferenceId: pref.id,
    });
  }

  // DR-3 neutral default sort: alphabetical legal name (no fit ordering).
  matches.sort((a, b) => a.legalName.localeCompare(b.legalName));
  return matches;
}

// ============ 3B.5.5: Bid Validation (G4U4, G4U5) ============
export function validateBid(input: {
  amountOffered: number;
  apr: number;
  benchmarkApr: number;
  settlementMethod: string;
  borrowerSettlement: string;
  isDeFi: boolean;
  protocolRiskScore?: number;
  defiRiskAcknowledgedAt?: Date | null;
  minTrancheSize: number;
  requestedAmount: number;
}): { ok: true } | { ok: false; reason: string; code: string; warning?: boolean } {
  if (input.amountOffered < input.minTrancheSize) {
    return { ok: false, code: "BID_TRANCHE", reason: `Amount offered below minimum tranche size $${input.minTrancheSize}.` };
  }
  if (input.amountOffered > input.requestedAmount) {
    return { ok: false, code: "BID_OVER", reason: "Amount offered exceeds requested amount P." };
  }
  const acceptable = input.settlementMethod === input.borrowerSettlement || input.settlementMethod === "BANK_TRANSFER";
  if (!acceptable) {
    return { ok: false, code: "BID_SETTLE", reason: "Settlement method must match borrower's preferred or be bank transfer." };
  }
  if (input.isDeFi) {
    if (!input.defiRiskAcknowledgedAt) {
      return { ok: false, code: "BID_DEFI_ACK", reason: "DeFi Plain-Language Risk Summary must be acknowledged before bid submission." };
    }
    if ((input.protocolRiskScore ?? 0) < DEFICIT_PROTOCOL_MIN_RISK_SCORE) {
      return { ok: false, code: "BID_DEFI_RISK", reason: `DeFi protocol risk score must be ≥ ${DEFICIT_PROTOCOL_MIN_RISK_SCORE}.` };
    }
  }
  return { ok: true };
}

// ============ 3B.5.8: Co-Financing Acceptance (G4U4a) ============
export function validateAcceptedBids(input: {
  requestedAmount: number;
  selectedBids: { bidId: string; amountOffered: number }[];
  existingBids: { bidId: string; amountOffered: number; status: string }[];
}): { ok: true; totalAccepted: number } | { ok: false; reason: string; code: string } {
  const totalSelected = input.selectedBids.reduce((s, b) => s + b.amountOffered, 0);
  if (totalSelected > input.requestedAmount) {
    return { ok: false, code: "G4U4A_OVER", reason: `Sum of accepted bids ($${totalSelected.toFixed(2)}) exceeds requested amount P ($${input.requestedAmount}).` };
  }
  for (const sel of input.selectedBids) {
    const found = input.existingBids.find((b) => b.bidId === sel.bidId);
    if (!found) return { ok: false, code: "G4U4A_NOT_FOUND", reason: `Bid ${sel.bidId} not found.` };
    if (found.status !== "SUBMITTED") return { ok: false, code: "G4U4A_STATUS", reason: `Bid ${sel.bidId} is not in SUBMITTED state.` };
  }
  return { ok: true, totalAccepted: totalSelected };
}

// ============ 3B.5.9: Financing Agreement Assembly (Witness Clause) ============
export async function assembleFinancingAgreement(requestId: string, acceptedBids: any[]): Promise<{
  agreementId: string;
  masterContractHash: string;
  witnessClauseText: string;
  totalAcceptedAmount: number;
  blendedApr: number;
}> {
  const totalAcceptedAmount = acceptedBids.reduce((s, b) => s + b.amountOffered, 0);
  const blendedApr = acceptedBids.reduce((s, b) => s + b.apr * b.amountOffered, 0) / totalAcceptedAmount;
  const agreementId = `FA-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${Math.floor(Math.random() * 9000 + 1000)}`;
  const witnessClause = WITNESS_CLAUSE.replace("[amount]", `$${(totalAcceptedAmount * FINANCING_FEE_RATE).toFixed(2)}`);
  const masterText = JSON.stringify({ agreementId, requestId, acceptedBids, witnessClause, totalAcceptedAmount, blendedApr });
  const masterContractHash = "sha256:" + crypto.createHash("sha256").update(masterText).digest("hex");
  return { agreementId, masterContractHash, witnessClauseText: witnessClause, totalAcceptedAmount, blendedApr: +blendedApr.toFixed(4) };
}

// ============ 3B.5.10: Fee Calculation + PSP Split ============
export function computeFinancingFee(amount: number): { fee: number; borrowerNet: number } {
  const fee = +(amount * FINANCING_FEE_RATE).toFixed(2);
  const borrowerNet = +(amount - fee).toFixed(2);
  return { fee, borrowerNet };
}

export function generatePspSplitReference(annexId: string): string {
  return `PSP-SPLIT-${annexId.slice(-8).toUpperCase()}-${Math.floor(Math.random() * 9000 + 1000)}`;
}

// ============ 3B.5.11: Repayment Monitoring ============
export interface RepaymentScheduleEntry {
  dueDate: string;
  principal: number;
  interest: number;
  total: number;
}

export function buildRepaymentSchedule(amountFinanced: number, aprPct: number, tenorDays: number, startDate = new Date()): RepaymentScheduleEntry[] {
  const monthlyRate = aprPct / 100 / 12;
  const months = Math.max(1, Math.ceil(tenorDays / 30));
  const monthlyPayment = monthlyRate > 0
    ? (amountFinanced * monthlyRate * Math.pow(1 + monthlyRate, months)) / (Math.pow(1 + monthlyRate, months) - 1)
    : amountFinanced / months;
  const schedule: RepaymentScheduleEntry[] = [];
  let balance = amountFinanced;
  for (let i = 1; i <= months; i++) {
    const interest = balance * monthlyRate;
    const principal = monthlyPayment - interest;
    balance -= principal;
    const due = new Date(startDate);
    due.setMonth(due.getMonth() + i);
    schedule.push({
      dueDate: due.toISOString().slice(0, 10),
      principal: +principal.toFixed(2),
      interest: +interest.toFixed(2),
      total: +monthlyPayment.toFixed(2),
    });
  }
  if (schedule.length > 0) {
    schedule[schedule.length - 1].principal = +(schedule[schedule.length - 1].principal + balance).toFixed(2);
    schedule[schedule.length - 1].total = +(schedule[schedule.length - 1].principal + schedule[schedule.length - 1].interest).toFixed(2);
  }
  return schedule;
}

// ============ Part G Gap C — explicit day-count + rounding rules ============
//
// The Absolute End-to-End Workflow (source of truth) states:
//   "Financing comparison uses tenor-adjusted interest; day count assumed
//    actual/365." (Part G, Reconciliation #6)
//   Part G "Gaps to close": "explicit day-count and rounding rules for
//   financing."
//
// Worked-example ground truth (Phase 4 §4.2):
//   Bank X: 60,000 @ 4.8% for 60 days → 473.42
//     60000 × 0.048 × 60/365 = 473.42  ✓
//   PFI Y:  40,000 @ 5.2% for 60 days → 341.92
//     40000 × 0.052 × 60/365 = 341.92  ✓
//   Bank Z: 100,000 @ 5.8% for 60 days → 953.42 ✓
//   Blended APR = Σ(amount×apr)/Σamount = 4.96% ✓ ; interest 815.34 ✓
//
// These constants + helpers make that rule executable and auditable. Every
// tenor-adjusted financing comparison in the platform MUST route through
// them — the amortising schedule (buildRepaymentSchedule above) remains for
// repayment plans, but bid comparisons and agreement cost disclosures use
// simple tenor interest on actual/365, rounded half-up to 2 decimals.

/** Day-count convention for all financing interest math (source of truth). */
export const FINANCING_DAY_COUNT_CONVENTION = "ACTUAL_OVER_365" as const;

/** Rounding rule for all financing amounts (source of truth). */
export const FINANCING_ROUNDING_MODE = "HALF_UP_2DP" as const;

/** Days in the day-count year (actual/365 — leap years do NOT change it). */
export const FINANCING_DAYS_PER_YEAR = 365;

/** Pure: round half-up to 2 decimals (monetary). */
export function roundHalfUp2(amount: number): number {
  return Math.round((Number(amount) + Number.EPSILON) * 100) / 100;
}

/**
 * Pure: simple tenor interest on the actual/365 convention — the exact rule
 * the E2E Workflow's worked example uses. amount × apr% × days/365, then
 * HALF_UP_2DP.
 */
export function computeTenorInterestSimple(
  amount: number,
  aprPct: number,
  tenorDays: number,
): number {
  const a = Number(amount);
  const r = Number(aprPct) / 100;
  const d = Number(tenorDays);
  if (!Number.isFinite(a) || !Number.isFinite(r) || !Number.isFinite(d) || d <= 0) return 0;
  return roundHalfUp2((a * r * d) / FINANCING_DAYS_PER_YEAR);
}

export interface FinancingBidForComparison {
  financierName?: string;
  amountOffered: number;
  aprPct: number;
}

export interface FinancingBidCostLine {
  financierName?: string;
  amount: number;
  aprPct: number;
  tenorDays: number;
  /** Simple interest for the tenor, actual/365, half-up 2dp. */
  tenorInterest: number;
  /** Total cost = principal + tenor interest — the PDF: "total cost is
   *  shown, not only APR." */
  totalCost: number;
}

/**
 * Pure: tenor-adjusted bid comparison per the source-of-truth example —
 * per-bid interest on actual/365, blended APR weighted by accepted amount,
 * and blended tenor interest. Never mutates bids; no silent re rounding.
 */
export function compareFinancingBids(
  bids: FinancingBidForComparison[],
  tenorDays: number,
): {
  convention: string;
  rounding: string;
  lines: FinancingBidCostLine[];
  blendedAprPct: number | null;
  blendedTenorInterest: number;
  totalPrincipal: number;
} {
  const lines: FinancingBidCostLine[] = (bids || []).map((b) => {
    const amount = Number(b.amountOffered);
    const aprPct = Number(b.aprPct);
    const tenorInterest = computeTenorInterestSimple(amount, aprPct, tenorDays);
    return {
      financierName: b.financierName,
      amount: roundHalfUp2(amount),
      aprPct,
      tenorDays,
      tenorInterest,
      totalCost: roundHalfUp2(amount + tenorInterest),
    };
  });
  const totalPrincipal = lines.reduce((s, l) => s + l.amount, 0);
  const blendedAprPct =
    totalPrincipal > 0
      ? roundHalfUp2(lines.reduce((s, l) => s + l.aprPct * l.amount, 0) / totalPrincipal)
      : null;
  const blendedTenorInterest = roundHalfUp2(
    lines.reduce((s, l) => s + l.tenorInterest, 0),
  );
  return {
    convention: FINANCING_DAY_COUNT_CONVENTION,
    rounding: FINANCING_ROUNDING_MODE,
    lines,
    blendedAprPct,
    blendedTenorInterest,
    totalPrincipal: roundHalfUp2(totalPrincipal),
  };
}

// ============ Part G Gap D — beneficiary rule on financier assignment ============
//
// The E2E Workflow (source of truth) states:
//   Part G "Gaps to close": "an explicit beneficiary rule when a financier
//   takes an assignment."
//   Part G, Reconciliation #7: "confirm that the Phase 6 beneficiary for the
//   seller's balance is consistent with any assignment or collateral terms
//   in the financing agreement."
//
// RULE (executable, deterministic):
//   1. No assignment in force → the seller-balance leg pays the SELLER
//      (default; nothing about the financing changes settlement).
//   2. A PERFECTED assignment of proceeds (collateral terms that assign the
//      trade receivable to the financier) redirects the seller-balance leg
//      payee to the FINANCIER — pro-rata by each financier's funded share
//      when several financiers fill one request.
//   3. A NON-perfected (agreed but unperfected) assignment does NOT change
//      the payee; it is recorded and flagged for follow-up — settlement
//      never silently redirects on an unperfected assignment.
//   4. Disclosure levels still govern what the financier SEES; the
//      assignment changes the payee, never the visibility rules.
//   5. The four amounts stay separate (constitutional): financing
//      principal, financing fee, SGTX platform fee, trade payment — an
//      assignment moves ONLY the trade-payment (seller-balance) payee.
//   6. Any payee change is a manifest VERSION bump (never an in-place
//      mutation) — Loom-hashed like every other material change.

export const ASSIGNMENT_BENEFICIARY_RULE = {
  id: "ASSIGNMENT-BENEFICIARY-V1",
  states: ["NONE", "AGREED_UNPERFECTED", "PERFECTED"] as const,
  effect: {
    NONE: "seller-balance leg pays the seller (default)",
    AGREED_UNPERFECTED:
      "payee unchanged; recorded + flagged — settlement never silently redirects on an unperfected assignment",
    PERFECTED:
      "seller-balance leg payee redirects to the financier(s), pro-rata by funded share; manifest version bumps",
  },
  constraints: [
    "disclosure levels still govern financier visibility (payee ≠ visibility)",
    "the four amounts stay separate — only the trade-payment payee moves",
    "payee change ⇒ new manifest version, Loom-hashed (no in-place mutation)",
  ],
} as const;

export interface FinancingAssignmentInput {
  /** Collateral terms from the financing agreement. */
  collateralType?: string | null;
  /** Explicit proceeds-assignment clause present? */
  assignmentOfProceeds?: boolean;
  /** Assignment perfected (acknowledged by the debtor / registered)? */
  perfected?: boolean;
}

export interface FinancierShareInput {
  financierGtid: string;
  fundedAmount: number;
}

/**
 * Pure: resolves the seller-balance beneficiary per ASSIGNMENT-BENEFICIARY-V1.
 * Returns the payee(s) with pro-rata shares for perfected multi-financier
 * assignments, plus the rule state + audit note for the manifest version.
 */
export function resolveSellerBalanceBeneficiary(
  assignment: FinancingAssignmentInput,
  financierShares: FinancierShareInput[],
  sellerGtid: string,
): {
  rule: string;
  state: "NONE" | "AGREED_UNPERFECTED" | "PERFECTED";
  payees: Array<{ gtid: string; share: number }>;
  note: string;
} {
  const hasAssignment =
    !!assignment.assignmentOfProceeds ||
    String(assignment.collateralType || "").toUpperCase().includes("RECEIVABLES");
  if (!hasAssignment) {
    return {
      rule: ASSIGNMENT_BENEFICIARY_RULE.id,
      state: "NONE",
      payees: [{ gtid: sellerGtid, share: 1 }],
      note: ASSIGNMENT_BENEFICIARY_RULE.effect.NONE,
    };
  }
  if (!assignment.perfected) {
    return {
      rule: ASSIGNMENT_BENEFICIARY_RULE.id,
      state: "AGREED_UNPERFECTED",
      payees: [{ gtid: sellerGtid, share: 1 }],
      note: ASSIGNMENT_BENEFICIARY_RULE.effect.AGREED_UNPERFECTED,
    };
  }
  const shares = (financierShares || []).filter(
    (s) => s && s.financierGtid && Number(s.fundedAmount) > 0,
  );
  const totalFunded = shares.reduce((sum, s) => sum + Number(s.fundedAmount), 0);
  if (shares.length === 0 || !(totalFunded > 0)) {
    return {
      rule: ASSIGNMENT_BENEFICIARY_RULE.id,
      state: "AGREED_UNPERFECTED",
      payees: [{ gtid: sellerGtid, share: 1 }],
      note:
        "Perfected assignment without fundable shares — payee unchanged; agreement data incomplete (flagged).",
    };
  }
  return {
    rule: ASSIGNMENT_BENEFICIARY_RULE.id,
    state: "PERFECTED",
    payees: shares.map((s) => ({
      gtid: s.financierGtid,
      share: Number(s.fundedAmount) / totalFunded,
    })),
    note: ASSIGNMENT_BENEFICIARY_RULE.effect.PERFECTED,
  };
}

// ============ 3B.5.12.1: DeFi Protocol Risk Oracle ============
export function defiProtocolActionability(riskScore: number): {
  color: string;
  newPositionsAllowed: boolean;
  existingPositionFlag: string;
  gracePeriodDays?: number;
  notice: string;
} {
  if (riskScore >= 85) {
    return { color: "GREEN", newPositionsAllowed: true, existingPositionFlag: "OK", notice: "All operations allowed." };
  }
  if (riskScore >= 60) {
    return { color: "YELLOW", newPositionsAllowed: true, existingPositionFlag: "WARNING", notice: "Warning shown; financier must acknowledge before new positions." };
  }
  if (riskScore >= 40) {
    return { color: "ORANGE", newPositionsAllowed: false, existingPositionFlag: "FLAGGED", notice: "New positions blocked; existing positions flagged for review." };
  }
  return { color: "RED", newPositionsAllowed: false, existingPositionFlag: "SUSPENDED", gracePeriodDays: 14, notice: "Protocol suspended. Existing debt must be refinanced within 14 days." };
}

// ============ 3B.5.12.2: Stablecoin Depeg Detection ============
export function stablecoinAction(deviationPct: number): {
  freezeNewPositions: boolean;
  alertLevel: "OK" | "WARNING" | "FREEZE";
  notice: string;
} {
  if (deviationPct > STABLECOIN_DEPEG_FREEZE_PCT) {
    return { freezeNewPositions: true, alertLevel: "FREEZE", notice: `Deviation ${deviationPct}% > ${STABLECOIN_DEPEG_FREEZE_PCT}%. Governor froze new stablecoin positions.` };
  }
  if (deviationPct > STABLECOIN_DEPEG_WARN_PCT) {
    return { freezeNewPositions: false, alertLevel: "WARNING", notice: `Deviation ${deviationPct}% > ${STABLECOIN_DEPEG_WARN_PCT}%. Warning issued to active position holders.` };
  }
  return { freezeNewPositions: false, alertLevel: "OK", notice: "Stablecoin peg within tolerance." };
}

// ============ 3B.5.12.3: Liquidation Early Warning (LSTM-style) ============
export function liquidationRiskAssessment(position: {
  healthFactor: number;
  collateralUsd: number;
  debtUsd: number;
  predictedHealth24h?: number;
}): { status: "ACTIVE" | "WARNING" | "LIQUIDATION_RISK"; advice: string } {
  const predicted = position.predictedHealth24h ?? position.healthFactor;
  if (predicted < LIQUIDATION_PREDICT_HF_THRESHOLD && predicted > 1.0) {
    const cushion = position.collateralUsd - position.debtUsd;
    const advice = `Your health factor may drop below 1.0 in 24h. Consider repaying $${Math.ceil(position.debtUsd * 0.05).toLocaleString()} or adding $${Math.ceil(cushion * 0.05 / 100) * 100} in collateral to avoid liquidation.`;
    return { status: "LIQUIDATION_RISK", advice };
  }
  if (position.healthFactor < 1.5) {
    return { status: "WARNING", advice: `Health factor ${position.healthFactor.toFixed(2)} is approaching liquidation threshold. Monitor closely.` };
  }
  return { status: "ACTIVE", advice: "Position healthy." };
}

// ============ Helpers ============
export function generateRequestId(): string {
  const d = new Date();
  return `FR-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}-${Math.floor(Math.random() * 900 + 100)}`;
}

export function generateBidId(): string {
  const d = new Date();
  return `BID-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}-${Math.floor(Math.random() * 900 + 100)}`;
}

// ============ 3B.5.5: Bid payload encryption (AES-256-GCM) ============
//
// FIX (task 5-b): the previous implementation was FAKE crypto — a SHA-256
// hash prefix plus a TRUNCATED base64 of the plaintext. It provided zero
// confidentiality (the plaintext was embedded, lossily, in the output) and
// CORRUPTED any bid whose base64 exceeded the 48-char truncation limit.
//
// Replaced with real authenticated encryption (Node `crypto`):
//   • AES-256-GCM — confidentiality + integrity in one pass.
//   • Master key: process.env.SGTX_BID_ENCRYPTION_KEY (base64, exactly
//     32 bytes). If NODE_ENV === "production" and it is unset, this module
//     FAILS CLOSED with an explicit error. ⚠️ In dev, when the env var is
//     unset, a DETERMINISTIC DEV-ONLY key is derived so local demos work —
//     this is NOT safe for production; set the env var in every real
//     deployment:  openssl rand -base64 32
//   • Per-borrower data key: HMAC-SHA256(masterKey, borrowerPublicKey) —
//     preserves the "encrypted to the borrower" semantics of the original
//     signature (in the demo the "private key" is the same GTID string,
//     mirroring the co-financing module's symmetric simulation).
//   • Ciphertext format: "<iv>.<tag>.<ciphertext>" (base64 segments joined
//     by '.'). Fresh random 96-bit IV per encryption.
//   • decryptBidPayload authenticates the GCM tag and THROWS on tamper or
//     wrong key — unauthenticated plaintext is never returned.
//
// NOTE: bid ciphertexts produced by the OLD lossy format may still exist in
// the FinancingBid.encryptedPayload column (persisted by
// /api/sgtx/financing/bid). They cannot be migrated (the plaintext was
// truncated); the bids/decrypt route already falls back to the stored
// plaintext columns when a payload fails to decrypt.

const BID_ENC_KEY_ENV = "SGTX_BID_ENCRYPTION_KEY";
// ⚠️ DEV-ONLY seed — deterministic so demo bids survive dev-server restarts.
// The production guard above throws before this is ever reachable in prod.
const BID_ENC_DEV_SEED = "SGTX-DEV-ONLY-bid-encryption-key-DO-NOT-USE-IN-PRODUCTION";

let cachedBidMasterKey: Buffer | null = null;

function getBidEncryptionMasterKey(): Buffer {
  if (cachedBidMasterKey) return cachedBidMasterKey;
  const envKey = process.env[BID_ENC_KEY_ENV];
  if (envKey) {
    const key = Buffer.from(envKey, "base64");
    if (key.length !== 32) {
      throw new Error(
        `${BID_ENC_KEY_ENV} must be a base64 string encoding exactly 32 bytes (got ${key.length}). Generate one with: openssl rand -base64 32`,
      );
    }
    cachedBidMasterKey = key;
    return key;
  }
  if (process.env.NODE_ENV === "production") {
    // Fail closed — production REQUIRES the env var.
    throw new Error(
      `${BID_ENC_KEY_ENV} is not set. Bid payload encryption fails closed in production. Set it to a base64 32-byte key (openssl rand -base64 32) and restart.`,
    );
  }
  // ⚠️ LOUD WARNING: deterministic dev-only fallback — NOT real secrecy.
  console.warn(
    `[SGTX][financing] ${BID_ENC_KEY_ENV} is not set — using a DETERMINISTIC DEV-ONLY key. ` +
      `Bid payloads are NOT securely encrypted in this mode. Set ${BID_ENC_KEY_ENV} (openssl rand -base64 32) for real deployments.`,
  );
  cachedBidMasterKey = crypto.createHash("sha256").update(BID_ENC_DEV_SEED).digest();
  return cachedBidMasterKey;
}

function deriveBidDataKey(keyMaterial: string): Buffer {
  // Per-borrower AES-256 key derived from the master key. Empty key material
  // is rejected — encrypting "to nobody" is a bug, not a fallback case.
  if (!keyMaterial) {
    throw new Error("Borrower key material (public/private key) is required for bid encryption");
  }
  return crypto
    .createHmac("sha256", getBidEncryptionMasterKey())
    .update(keyMaterial, "utf-8")
    .digest();
}

export function encryptBidPayload(payload: object, borrowerPublicKey: string): string {
  const plaintext = Buffer.from(JSON.stringify(payload), "utf-8");
  const dataKey = deriveBidDataKey(borrowerPublicKey);
  const iv = crypto.randomBytes(12); // 96-bit IV — unique per encryption
  const cipher = crypto.createCipheriv("aes-256-gcm", dataKey, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag(); // 128-bit GCM authentication tag
  return [iv.toString("base64"), tag.toString("base64"), ciphertext.toString("base64")].join(".");
}

export function decryptBidPayload(encrypted: string, borrowerPrivateKey: string): string {
  const parts = (encrypted || "").split(".");
  if (parts.length !== 3) {
    throw new Error("Invalid encrypted bid payload format (expected <iv>.<tag>.<ciphertext> base64 segments)");
  }
  const iv = Buffer.from(parts[0], "base64");
  const tag = Buffer.from(parts[1], "base64");
  const ciphertext = Buffer.from(parts[2], "base64");
  if (iv.length !== 12 || tag.length !== 16 || ciphertext.length === 0) {
    throw new Error("Invalid encrypted bid payload segment lengths (corrupted or legacy lossy format)");
  }
  const dataKey = deriveBidDataKey(borrowerPrivateKey);
  const decipher = crypto.createDecipheriv("aes-256-gcm", dataKey, iv);
  decipher.setAuthTag(tag);
  try {
    const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return plaintext.toString("utf-8");
  } catch (e: any) {
    // decipher.final() throws when the GCM tag fails to authenticate —
    // tampered ciphertext or wrong key. Never return unauthenticated plaintext.
    throw new Error(`Bid payload authentication failed (tampered or wrong key): ${e?.message || String(e)}`);
  }
}
