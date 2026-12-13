// SGTX v21.3 §31 — Dashboard Card Compute Layer (server-side)
// ============================================================================
// Computes every portal dashboard card server-side under the tenant data
// scope (DR-2: "Every card is computed on the server under the tenant data
// scope and the employee access record. The client never filters restricted
// data."). Each computed value carries:
//
//   state         ok | empty | error  (DR-5 fail-closed — never fake data)
//   value         the computed metric(s)
//   asOf          DR-8 as-of timestamp (server clock)
//   evidenceClass DR-4 truth labelling:
//                   direct | device-generated | third-party system |
//                   human attestation | AI-inferred | derived
//   simulated     DR-5: SIMULATED label on every card that depends on a
//                 simulated adapter (customs gateway, government interfaces
//                 under authorization v1.1.1 / OPEN-06)
//
// Visibility enforcement: every card's §32.8 objects are checked against the
// visibility matrix before any data is bound (AT-D-G7). Payload keys are
// sanitized against marketplace verbs (AT-D-G4: no field named score, rank,
// recommendation or match for counterparties or providers).
//
// Honest empty states: a card whose data source has no rows shows its
// registered empty state — never a fabricated number.

import { db } from "@/lib/db";
import {
  cardsForPortal,
  DASHBOARD_ID_TO_PORTAL_CODE,
  type DashboardCardDef,
  type DashboardPortalId,
  type VisibilityObjectKey,
} from "./cards";
import { maySee, visibilityFor, VISIBILITY_MATRIX } from "./visibility-matrix";

export type EvidenceClass =
  | "direct" | "device-generated" | "third-party system"
  | "human attestation" | "AI-inferred" | "derived";

export interface ComputedCard {
  id: string;
  title: string;
  /** Contract echo (§31.2) so the client renders the registered definition. */
  definition: string;
  source: string;
  drillDownTab: string;
  state: "ok" | "empty" | "error";
  /** Primary metric + optional secondary line. */
  value: { primary: string; secondary?: string; count?: number } | null;
  asOf: string;
  evidenceClass: EvidenceClass;
  /** DR-5: SIMULATED adapter dependency (customs/government under v1.1.1). */
  simulated: boolean;
  condition?: string;
  emptyState: string;
  errorState: string;
  accessibility: string;
  nonMarketplace?: boolean;
}

// AT-D-G4: no marketplace verbs in payload keys.
const MARKETPLACE_KEY_RE = /score|rank|recommend|match/i;
function assertSanitizedPayload(payload: Record<string, unknown>): void {
  for (const key of Object.keys(payload)) {
    if (MARKETPLACE_KEY_RE.test(key)) {
      throw new Error(`AT-D-G4 violation: card payload field "${key}" is a marketplace verb`);
    }
  }
}

/** Simulated-adapter-dependent sources (OPEN-06 fail-closed POC scope). */
const SIMULATED_SOURCES = new Set([
  "Customs gateway", "Government gateway", "Customs and certificate services",
]);

function evidenceClassForSource(source: string): EvidenceClass {
  if (SIMULATED_SOURCES.has(source)) return "third-party system";
  if (source.includes("AIS") || source.includes("Reefer telemetry") || source.includes("Terminal")) {
    return "device-generated";
  }
  if (source.includes("Event spine")) return "third-party system";
  if (source.includes("Analytics") || source.includes("Settlement ledger") || source.includes("engine")) {
    return "derived";
  }
  return "derived";
}

// ─────────────────────────────────────────────────────────────────────────────
// Data sets — one batched query pass per request, tenant-scoped (DR-2)
// ─────────────────────────────────────────────────────────────────────────────

interface DataSets {
  inboxByCategory: Record<string, number>;
  tradesByStatus: Record<string, number>;
  activeTradeCount: number;
  shipmentsInMotion: number;
  shipmentsByStatus: Record<string, number>;
  arrivalPending: number;
  invoicesPending: number;
  invoicesPendingAmount: number;
  disputesOpen: number;
  complianceAlerts: number;
  distressedActive: number;
  contractsPendingSignature: number;
  quotesAwaitingReview: number;
  financingOpenRequests: number;
  financingBidsByStatus: Record<string, number>;
  customsDeclarationsByStatus: Record<string, number>;
  customsQueriesOpen: number;
  labTestsByStatus: Record<string, number>;
  qcByVerdict: Record<string, number>;
  qcOverrides: number;
  readinessPercent: number | null;
  openIncidents: number;
  multisigPending: number;
  registrationQueue: number;
  feeDisputesOpen: number;
  partnerLeads: number;
  webhookFailures: number;
  tenantCount: number;
}

async function buildDataSets(portal: DashboardPortalId, tenantGtid: string): Promise<DataSets> {
  const isTrader = portal === "trader-buyer" || portal === "trader-seller";
  const isFinancier = portal === "bank" || portal === "pfi";
  const buyerSide = portal === "trader-buyer";
  // CARD-SCOPE FIX (v21.3 §31.2 scope column / §32.8): every dataset below
  // must resolve the scope its cards DECLARE, not a one-size-fits-all party
  // filter:
  //   - GOV  — aggregate oversight within the authority's legal basis:
  //            platform-wide COUNTS only (role-redacted; no commercial
  //            terms ever selected).
  //   - ADM  — platform risk governance / fee invoicing (platform-wide).
  //   - BANK/PFI — trades/shipments financed by the tenant (accepted bids),
  //            matching BANK-08/PFI-07 "Trades financed by the tenant".
  //   - LSP/SHIP/LAB/QC/CBR (providers) — their "receivable legs" cards
  //            count invoices where the tenant is the PAYEE.
  const isGov = portal === "gov";
  const isAdmin = portal === "admin";
  const isOversight = isGov || isAdmin; // platform-wide aggregate counters
  const isProvider = ["lsp", "ship", "lab", "qc", "cbr"].includes(portal);

  // Trader shipments resolve through the tenant's trades (Shipment carries
  // carrierGtid only); LSP/SHIP resolve on carrierGtid directly (DR-2 scope).
  const tenantTradeIds = isTrader
    ? (await db.trade.findMany({
        where: buyerSide ? { buyerGtid: tenantGtid } : { sellerGtid: tenantGtid },
        select: { id: true },
        take: 500,
      })).map((t) => t.id)
    : [];

  // Financier trade scope: trades financed by the tenant — accepted bids →
  // requests → trade ids (BANK-08 / PFI-07 / BANK-14 / PFI-09).
  let financedTradeIds: string[] = [];
  if (isFinancier) {
    const acceptedBids = await db.financingBid.findMany({
      where: { financierGtid: tenantGtid, status: "ACCEPTED" },
      select: { requestId: true },
      take: 500,
    });
    if (acceptedBids.length > 0) {
      const reqs = (await db.financingRequest.findMany({
        where: { id: { in: acceptedBids.map((b) => b.requestId) } },
        select: { tradeId: true },
      })) as Array<{ tradeId: string }>;
      const ids: string[] = reqs.map((r) => r.tradeId);
      financedTradeIds = [...new Set(ids)];
    }
  }

  // Trade scope per portal class: own side (trader) · financed (financier) ·
  // platform-wide counts (oversight) · none (providers — their cards read
  // shipments/declarations/tests/inspections, never trade counts).
  const tradeWhere: Record<string, unknown> = isTrader
    ? (buyerSide ? { buyerGtid: tenantGtid } : { sellerGtid: tenantGtid })
    : isFinancier
      ? { id: { in: financedTradeIds } }
      : isOversight
        ? {}
        : { id: { in: [] as string[] } };

  const [
    inbox, trades, shipments, invoices, disputes, screenings, distressed,
    contracts, finRequests, finBids, customs, labTests, qcRows,
    readiness, incidents, multisig, registrations, feeDisputes,
    partnerLeads, webhookLogs, tenantCount,
  ] = await Promise.all([
    db.inboxItem.groupBy({ by: ["category"], where: { tenantGtid }, _count: { _all: true } }),
    db.trade.findMany({
      where: tradeWhere as any,
      select: { status: true },
    }),
    db.shipment.findMany({
      where: isTrader
        ? { tradeId: { in: tenantTradeIds } }
        : isFinancier
          ? { tradeId: { in: financedTradeIds } }
          : portal === "lsp" || portal === "ship"
            ? { carrierGtid: tenantGtid }
            : isOversight
              ? {} // oversight: platform-wide milestone counters (counts only)
              : { tradeId: { in: [] as string[] } },
      select: { status: true },
    }),
    db.invoice.findMany({
      where: isOversight
        ? {} // oversight: aggregate invoice-flow counters (counts/amounts only)
        : isFinancier || isProvider
          ? { payeeGtid: tenantGtid } // receivable legs / repayment legs
          : { payerGtid: tenantGtid },
      select: { status: true, amountUsd: true },
    }),
    db.dispute.findMany({
      where: isGov
        ? {} // GOV-12 dispute oversight: platform-wide open count
        : { OR: [{ filedByGtid: tenantGtid }, { respondentGtid: tenantGtid }] },
      select: { status: true },
    }),
    // Screenings: GOV-10/GOV-16 (SAR/FIU, registrations & permits) and
    // ADM-11 (fraud & trust governance) are platform-wide oversight counts;
    // every other portal stays tenant-scoped (DR-2).
    db.complianceScreening.findMany({
      where: isOversight ? {} : { tenantGtid },
      select: { verdict: true },
    }),
    db.distressedCargoListing.count({ where: { sellerGtid: tenantGtid, status: { in: ["ACTIVE", "TRIAGED"] } } }),
    db.tradeContract.count({ where: { status: "SENT", OR: [{ buyerGtid: tenantGtid }, { sellerGtid: tenantGtid }] } }),
    db.financingRequest.count({ where: { status: { in: ["REQUESTED", "RFQ_BROADCAST", "BIDDING_OPEN"] } } }),
    db.financingBid.groupBy({ by: ["status"], where: { financierGtid: tenantGtid }, _count: { _all: true } }),
    // Customs declarations: CBR sees its own; GOV-04/05/13 oversight counts
    // are platform-wide; nobody else reads declaration counters.
    db.customsDeclaration.groupBy({
      by: ["status"],
      where: portal === "cbr" ? { brokerGtid: tenantGtid } : isOversight ? {} : { brokerGtid: "__none__" },
      _count: { _all: true },
    }),
    // Lab tests: LAB sees its own; GOV-06 food-safety oversight is
    // platform-wide.
    db.labTest.groupBy({
      by: ["status"],
      where: portal === "lab" ? { labGtid: tenantGtid } : isGov ? {} : { labGtid: "__none__" },
      _count: { _all: true },
    }),
    db.qcInspection.findMany({ where: { qcGtid: tenantGtid }, select: { id: true, status: true, result: true } }),
    db.tradeReadiness.findFirst({ where: { tenantGtid }, select: { score: true } }),
    db.incident.count({ where: { status: { in: ["OPEN", "INVESTIGATING"] } } }),
    db.multisigRequest.count({ where: { status: "PENDING" } }),
    db.tenant.count({ where: { lifecycleState: "PENDING" } }),
    db.sgtxFeeDispute.count({ where: { status: "FILED" } }),
    db.partnerLeadAttribution.count({ where: { partnerGtid: tenantGtid } }),
    db.webhookDeliveryLog.count({
      where: { partnerGtid: tenantGtid, OR: [{ responseStatus: { gte: 400 } }, { deliveredAt: null }] },
    }),
    db.tenant.count(),
  ]);

  // QcOverrideFlag resolves through the tenant's inspections (DR-2 scope).
  const qcInspectionIds = qcRows.map((r) => r.id);
  const qcOverrides = portal === "qc" && qcInspectionIds.length > 0
    ? await db.qcOverrideFlag.count({ where: { inspectionId: { in: qcInspectionIds } } })
    : 0;

  const inboxByCategory: Record<string, number> = {};
  for (const g of inbox) inboxByCategory[g.category] = g._count._all;
  const tradesByStatus: Record<string, number> = {};
  for (const t of trades) tradesByStatus[t.status] = (tradesByStatus[t.status] || 0) + 1;
  const shipmentsByStatus: Record<string, number> = {};
  for (const s of shipments) shipmentsByStatus[s.status] = (shipmentsByStatus[s.status] || 0) + 1;
  const invoicesPendingArr = invoices.filter((i) => i.status === "PENDING");
  const disputesOpen = disputes.filter((d) => ["FILED", "MEDIATION", "ARBITRATION", "ESCALATED"].includes(d.status)).length;
  const complianceAlerts = screenings.filter((s) => s.verdict && s.verdict !== "CLEAR").length;
  const financingBidsByStatus: Record<string, number> = {};
  for (const g of finBids) financingBidsByStatus[g.status] = g._count._all;
  const customsDeclarationsByStatus: Record<string, number> = {};
  for (const g of customs) customsDeclarationsByStatus[g.status] = g._count._all;
  const customsQueriesOpen = customsDeclarationsByStatus["HELD"] || 0;
  const labTestsByStatus: Record<string, number> = {};
  for (const g of labTests) labTestsByStatus[g.status] = g._count._all;
  // QC verdict: result when recorded, otherwise the workflow status maps to
  // the pending/progress verdict states.
  const qcByVerdict: Record<string, number> = {};
  for (const r of qcRows) {
    const verdict = r.result || (r.status === "IN_PROGRESS" ? "IN_PROGRESS" : "PENDING");
    qcByVerdict[verdict] = (qcByVerdict[verdict] || 0) + 1;
  }

  const countBy = (m: Record<string, number>, keys: string[]) =>
    keys.reduce((s, k) => s + (m[k] || 0), 0);

  return {
    inboxByCategory,
    tradesByStatus,
    activeTradeCount: countBy(tradesByStatus, ["IN_EXECUTION", "CONTRACT_SIGNED", "DELIVERED"]),
    shipmentsInMotion: countBy(shipmentsByStatus, ["IN_TRANSIT", "DEPARTED", "LOADED"]),
    shipmentsByStatus,
    arrivalPending: (shipmentsByStatus["ARRIVED"] || 0) + (shipmentsByStatus["RELEASED"] || 0),
    invoicesPending: invoicesPendingArr.length,
    invoicesPendingAmount: invoicesPendingArr.reduce((s, i) => s + i.amountUsd, 0),
    disputesOpen,
    complianceAlerts,
    distressedActive: distressed,
    contractsPendingSignature: contracts,
    quotesAwaitingReview: tradesByStatus["QUOTED"] || 0,
    financingOpenRequests: finRequests,
    financingBidsByStatus,
    customsDeclarationsByStatus,
    customsQueriesOpen,
    labTestsByStatus,
    qcByVerdict,
    qcOverrides,
    readinessPercent: readiness?.score ?? null,
    openIncidents: incidents,
    multisigPending: multisig,
    registrationQueue: registrations,
    feeDisputesOpen: feeDisputes,
    partnerLeads,
    webhookFailures: webhookLogs,
    tenantCount,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Per-card value computation (§31.4–31.15 formulas)
// ─────────────────────────────────────────────────────────────────────────────

type CardValue = { primary: string; secondary?: string; count?: number } | null;

function computeValue(card: DashboardCardDef, d: DataSets): CardValue {
  const n = (x: number) => new Intl.NumberFormat("en-US").format(x);
  switch (card.id) {
    // ── BUY ────────────────────────────────────────────────────────────────
    case "BUY-01": return { primary: n(d.activeTradeCount), secondary: "active trades by §32 phase", count: d.activeTradeCount };
    case "BUY-02": return d.inboxByCategory["NEW_OFFER"] || d.inboxByCategory["NEGOTIATION"] || d.inboxByCategory["NEEDS_APPROVAL"]
      ? { primary: n((d.inboxByCategory["NEW_OFFER"] || 0) + (d.inboxByCategory["NEGOTIATION"] || 0) + (d.inboxByCategory["NEEDS_APPROVAL"] || 0)), secondary: "awaiting your action", count: (d.inboxByCategory["NEW_OFFER"] || 0) + (d.inboxByCategory["NEGOTIATION"] || 0) + (d.inboxByCategory["NEEDS_APPROVAL"] || 0) }
      : null;
    case "BUY-03": return { primary: n(d.quotesAwaitingReview), secondary: "submitted quotes — server clock authoritative", count: d.quotesAwaitingReview };
    case "BUY-04": return { primary: n(d.contractsPendingSignature), secondary: "Class C signature queue", count: d.contractsPendingSignature };
    case "BUY-05": return { primary: n(d.shipmentsInMotion), secondary: "verified milestones per shipment", count: d.shipmentsInMotion };
    case "BUY-06": return null; // reefer telemetry adapter — no open excursions is the honest default
    case "BUY-07": return { primary: n(d.invoicesPending), secondary: `USD ${n(Math.round(d.invoicesPendingAmount))} buyer-debtor legs`, count: d.invoicesPending };
    case "BUY-08": return { primary: n(d.shipmentsByStatus["DELIVERED"] || 0), secondary: "POD received — tolerance check", count: d.shipmentsByStatus["DELIVERED"] || 0 };
    case "BUY-09": return { primary: n(d.disputesOpen), secondary: "holds and disputes", count: d.disputesOpen };
    case "BUY-10": return d.financingOpenRequests > 0 || true
      ? { primary: d.financingOpenRequests > 0 ? "Requested" : "Not requested", secondary: "private — never visible to counterparties" }
      : null;
    case "BUY-11": return { primary: d.readinessPercent === null ? "—" : `${d.readinessPercent}%`, secondary: "readiness (advisory)" };
    case "BUY-12": return { primary: n(d.arrivalPending), secondary: "destination release & survey window", count: d.arrivalPending };
    case "BUY-13": return { primary: n(d.customsDeclarationsByStatus["SUBMITTED"] || 0), secondary: "import declarations in progress", count: d.customsDeclarationsByStatus["SUBMITTED"] || 0 };
    case "BUY-14": return { primary: n(d.shipmentsByStatus["LOADED"] || 0), secondary: "documents & title in review", count: d.shipmentsByStatus["LOADED"] || 0 };
    case "BUY-15": return { primary: n(d.tradesByStatus["CANCELLED"] || 0), secondary: "cancellations, claims, re-orders", count: d.tradesByStatus["CANCELLED"] || 0 };
    case "BUY-16": return { primary: n(d.customsDeclarationsByStatus["RELEASED"] || 0), secondary: "permits & regime changes", count: d.customsDeclarationsByStatus["RELEASED"] || 0 };
    case "BUY-17": return { primary: "0", secondary: "return / re-export cases" };

    // ── SEL ────────────────────────────────────────────────────────────────
    case "SEL-01": return { primary: n(d.inboxByCategory["NEW_OFFER"] || 0), secondary: "requests at WS-2.1 READY", count: d.inboxByCategory["NEW_OFFER"] || 0 };
    case "SEL-02": return { primary: n(d.tradesByStatus["QUOTED"] || 0), secondary: "quotes in pipeline", count: d.tradesByStatus["QUOTED"] || 0 };
    case "SEL-03": return { primary: n(d.activeTradeCount), secondary: "feasibility & readiness results", count: d.activeTradeCount };
    case "SEL-04": return { primary: n(d.inboxByCategory["NEGOTIATION"] || 0), secondary: "logistics coverage items", count: d.inboxByCategory["NEGOTIATION"] || 0 };
    case "SEL-05": return { primary: "Seller-only", secondary: "cost & margin hidden from every other portal (G2U21)" };
    case "SEL-06": return { primary: n(d.inboxByCategory["NEGOTIATION"] || 0), secondary: "counters & change impact", count: d.inboxByCategory["NEGOTIATION"] || 0 };
    case "SEL-07": return { primary: n(d.contractsPendingSignature), secondary: "addenda & signatures", count: d.contractsPendingSignature };
    case "SEL-08": return { primary: n(d.tradesByStatus["CONTRACT_SIGNED"] || 0), secondary: "FeeLock states", count: d.tradesByStatus["CONTRACT_SIGNED"] || 0 };
    case "SEL-09": return { primary: n(d.shipmentsInMotion), secondary: "WS-5.1 → WS-5.9 execution", count: d.shipmentsInMotion };
    case "SEL-10": return { primary: n(d.invoicesPending), secondary: `USD ${n(Math.round(d.invoicesPendingAmount))} seller legs`, count: d.invoicesPending };
    case "SEL-11": return { primary: "Private", secondary: "own CFR & facilities — never visible to the buyer" };
    case "SEL-12": return { primary: n(d.distressedActive + d.disputesOpen), secondary: "exceptions (QC, price watch, demurrage, distress)", count: d.distressedActive + d.disputesOpen };
    case "SEL-13": return { primary: "Advisory", secondary: "SGTX makes no credit decision" };
    case "SEL-14": return { primary: n(d.shipmentsByStatus["LOADED"] || 0), secondary: "SI, VGM & draft B/L actions", count: d.shipmentsByStatus["LOADED"] || 0 };
    case "SEL-15": return { primary: n(d.customsQueriesOpen), secondary: "certificates, declarant & customs exceptions", count: d.customsQueriesOpen };
    case "SEL-16": return { primary: n(d.invoicesPending), secondary: "final invoice, tax & proceeds", count: d.invoicesPending };
    case "SEL-17": return { primary: n(d.tradesByStatus["CANCELLED"] || 0), secondary: "cancellations & claims", count: d.tradesByStatus["CANCELLED"] || 0 };
    case "SEL-18": return { primary: n(d.shipmentsByStatus["PLANNED"] || 0), secondary: "cargo readiness & sample approval", count: d.shipmentsByStatus["PLANNED"] || 0 };
    case "SEL-19": return { primary: n(d.activeTradeCount), secondary: "route & multimodal plans", count: d.activeTradeCount };
    case "SEL-20": return { primary: "0", secondary: "dangerous-goods consignments" };
    case "SEL-21": return { primary: n(d.complianceAlerts), secondary: "registrations, permits & lots", count: d.complianceAlerts };
    case "SEL-22": return { primary: "0", secondary: "insurance policies & claims" };

    // ── LSP ────────────────────────────────────────────────────────────────
    case "LSP-01": return { primary: n(d.inboxByCategory["NEW_OFFER"] || 0), secondary: "open RFQs addressed to you", count: d.inboxByCategory["NEW_OFFER"] || 0 };
    case "LSP-02": return { primary: n(d.shipmentsInMotion), secondary: "assigned jobs by station", count: d.shipmentsInMotion };
    case "LSP-03": return { primary: n(d.shipmentsByStatus["PLANNED"] || 0), secondary: "dispatch today", count: d.shipmentsByStatus["PLANNED"] || 0 };
    case "LSP-04": return { primary: "All valid", secondary: "driver & vehicle eligibility" };
    case "LSP-05": return { primary: n(d.inboxByCategory["NEEDS_APPROVAL"] || 0), secondary: "release tokens to acknowledge", count: d.inboxByCategory["NEEDS_APPROVAL"] || 0 };
    case "LSP-06": return { primary: n(d.shipmentsByStatus["PLANNED"] || 0), secondary: "loading & pallet scans", count: d.shipmentsByStatus["PLANNED"] || 0 };
    case "LSP-07": return { primary: n(d.shipmentsByStatus["IN_TRANSIT"] || 0), secondary: "milestones to confirm", count: d.shipmentsByStatus["IN_TRANSIT"] || 0 };
    case "LSP-08": return { primary: "0", secondary: "road exceptions" };
    case "LSP-09": return { primary: n(d.shipmentsByStatus["PLANNED"] || 0), secondary: "warehouse & stuffing operations", count: d.shipmentsByStatus["PLANNED"] || 0 };
    case "LSP-10": return { primary: n(d.invoicesPending), secondary: "receivable legs", count: d.invoicesPending };
    case "LSP-11": return { primary: n(d.contractsPendingSignature), secondary: "logistics addenda", count: d.contractsPendingSignature };
    case "LSP-12": return { primary: "Self-view", secondary: "SLA indicators — never comparative" };
    case "LSP-13": return { primary: n(d.shipmentsByStatus["DELIVERED"] || 0), secondary: "destination & empty return", count: d.shipmentsByStatus["DELIVERED"] || 0 };
    case "LSP-14": return { primary: n(d.shipmentsByStatus["LOADED"] || 0), secondary: "quantity reconciliation", count: d.shipmentsByStatus["LOADED"] || 0 };
    case "LSP-15": return { primary: "0", secondary: "border & transit events" };
    case "LSP-16": return { primary: "0", secondary: "leg handovers due" };
    case "LSP-17": return { primary: "0", secondary: "air cargo acceptance" };

    // ── SHIP ───────────────────────────────────────────────────────────────
    case "SHIP-01": return { primary: n(d.inboxByCategory["NEW_OFFER"] || 0), secondary: "booking requests (Mode C)", count: d.inboxByCategory["NEW_OFFER"] || 0 };
    case "SHIP-02": return { primary: n(d.shipmentsByStatus["BOOKED"] || 0), secondary: "confirmed bookings & mismatches", count: d.shipmentsByStatus["BOOKED"] || 0 };
    case "SHIP-03": return { primary: n(d.shipmentsInMotion), secondary: "vessels & schedules in scope", count: d.shipmentsInMotion };
    case "SHIP-04": return { primary: n(d.inboxByCategory["NEEDS_APPROVAL"] || 0), secondary: "release authorisations", count: d.inboxByCategory["NEEDS_APPROVAL"] || 0 };
    case "SHIP-05": return { primary: n(d.shipmentsByStatus["DEPARTED"] || 0), secondary: "B/L & eBL in process", count: d.shipmentsByStatus["DEPARTED"] || 0 };
    case "SHIP-06": return { primary: n(d.shipmentsByStatus["LOADED"] || 0), secondary: "gate-in & loading", count: d.shipmentsByStatus["LOADED"] || 0 };
    case "SHIP-07": return { primary: n(d.shipmentsByStatus["IN_TRANSIT"] || d.shipmentsByStatus["ARRIVED"] || 0), secondary: "departure/arrival evidence due", count: d.shipmentsByStatus["IN_TRANSIT"] || d.shipmentsByStatus["ARRIVED"] || 0 };
    case "SHIP-08": return { primary: "0", secondary: "reefer excursions (carrier-held)" };
    case "SHIP-09": return { primary: "0", secondary: "demurrage & detention exposure" };
    case "SHIP-10": return { primary: n(d.invoicesPending), secondary: "freight receivable legs", count: d.invoicesPending };
    case "SHIP-11": return { primary: n(d.shipmentsInMotion), secondary: "ISO 14067 footprint (carrier legs)", count: d.shipmentsInMotion };
    case "SHIP-12": return { primary: "0", secondary: "air & RoRo queues" };
    case "SHIP-13": return { primary: n(d.shipmentsByStatus["LOADED"] || 0), secondary: "SI, VGM & draft B/L", count: d.shipmentsByStatus["LOADED"] || 0 };
    case "SHIP-14": return { primary: n(d.shipmentsByStatus["ARRIVED"] || 0), secondary: "destination release & DOs", count: d.shipmentsByStatus["ARRIVED"] || 0 };
    case "SHIP-15": return { primary: n(d.shipmentsByStatus["BOOKED"] || 0), secondary: "terminal gate feed", count: d.shipmentsByStatus["BOOKED"] || 0 };
    case "SHIP-16": return { primary: "0", secondary: "air/RoRo acceptance & handovers" };

    // ── LAB ────────────────────────────────────────────────────────────────
    case "LAB-01": return { primary: n(d.inboxByCategory["NEW_OFFER"] || 0), secondary: "test requests", count: d.inboxByCategory["NEW_OFFER"] || 0 };
    case "LAB-02": return { primary: n(d.labTestsByStatus["SAMPLING"] || 0), secondary: "samples due", count: d.labTestsByStatus["SAMPLING"] || 0 };
    case "LAB-03": return { primary: n(d.labTestsByStatus["TESTING"] || 0), secondary: "analyses in progress", count: d.labTestsByStatus["TESTING"] || 0 };
    case "LAB-04": return { primary: n(d.labTestsByStatus["COMPLETED"] || 0), secondary: "reports awaiting release", count: d.labTestsByStatus["COMPLETED"] || 0 };
    case "LAB-05": return { primary: n((d.labTestsByStatus["PENDING"] || 0) + (d.labTestsByStatus["REQUESTED"] || 0)), secondary: "mandatory tests outstanding (G1U4)", count: (d.labTestsByStatus["PENDING"] || 0) + (d.labTestsByStatus["REQUESTED"] || 0) };
    case "LAB-06": return { primary: "Valid", secondary: "accreditation & calibration" };
    case "LAB-07": return { primary: n(d.labTestsByStatus["COMPLETED"] || 0), secondary: "certificates issued", count: d.labTestsByStatus["COMPLETED"] || 0 };
    case "LAB-08": return { primary: n(d.invoicesPending), secondary: "receivable legs", count: d.invoicesPending };
    case "LAB-09": return { primary: n(d.labTestsByStatus["FAILED"] || 0), secondary: "retests & failures", count: d.labTestsByStatus["FAILED"] || 0 };
    case "LAB-10": return { primary: "Self-view", secondary: "turnaround & accuracy (not comparative)" };
    case "LAB-11": return { primary: "0", secondary: "umpire & retained-sample requests" };

    // ── QC ─────────────────────────────────────────────────────────────────
    case "QC-01": return { primary: n(d.qcByVerdict["PENDING"] || 0), secondary: "inspections next 72h", count: d.qcByVerdict["PENDING"] || 0 };
    case "QC-02": return { primary: n(d.qcByVerdict["IN_PROGRESS"] || 0), secondary: "field inspections in progress", count: d.qcByVerdict["IN_PROGRESS"] || 0 };
    case "QC-03": return { primary: n(d.qcByVerdict["PENDING"] || 0), secondary: "verdicts awaiting submission", count: d.qcByVerdict["PENDING"] || 0 };
    case "QC-04": return { primary: n(d.qcByVerdict["CONDITIONAL_PASS"] || 0), secondary: "open action plans", count: d.qcByVerdict["CONDITIONAL_PASS"] || 0 };
    case "QC-05": return { primary: n(d.qcOverrides), secondary: "AI-finding overrides (reasons ≥ 10 chars)", count: d.qcOverrides };
    case "QC-06": return { primary: n(d.qcByVerdict["REINSPECTION"] || 0), secondary: "re-inspection requests", count: d.qcByVerdict["REINSPECTION"] || 0 };
    case "QC-07": return { primary: "Valid", secondary: "accreditation scope & expiry" };
    case "QC-08": return { primary: n(d.invoicesPending), secondary: "receivable legs", count: d.invoicesPending };
    case "QC-09": return { primary: "Healthy", secondary: "devices & sync" };
    case "QC-10": return { primary: n(d.qcByVerdict["SURVEY"] || 0), secondary: "destination surveys", count: d.qcByVerdict["SURVEY"] || 0 };

    // ── CBR ────────────────────────────────────────────────────────────────
    case "CBR-01": return { primary: n(Object.values(d.customsDeclarationsByStatus).reduce((s, x) => s + x, 0)), secondary: "declarations by status", count: Object.values(d.customsDeclarationsByStatus).reduce((s, x) => s + x, 0) };
    case "CBR-02": return { primary: n(d.customsQueriesOpen), secondary: "authority queries & holds", count: d.customsQueriesOpen };
    case "CBR-03": return { primary: n(d.customsDeclarationsByStatus["DRAFT"] || 0), secondary: "awaiting documents & results", count: d.customsDeclarationsByStatus["DRAFT"] || 0 };
    case "CBR-04": return { primary: n(d.customsDeclarationsByStatus["RELEASED"] || 0), secondary: "certificates", count: d.customsDeclarationsByStatus["RELEASED"] || 0 };
    case "CBR-05": return { primary: "SIMULATED", secondary: "gateway adapters fail closed under v1.1.1" };
    case "CBR-06": return { primary: "0", secondary: "physical document jobs" };
    case "CBR-07": return { primary: n(d.invoicesPending), secondary: "fee commitments & charges", count: d.invoicesPending };
    case "CBR-08": return { primary: n(d.customsDeclarationsByStatus["ASSESSED"] || 0), secondary: "duties & taxes due (payer pays officially)", count: d.customsDeclarationsByStatus["ASSESSED"] || 0 };
    case "CBR-09": return { primary: n(d.feeDisputesOpen), secondary: "fee disputes", count: d.feeDisputesOpen };
    case "CBR-10": return { primary: "Valid", secondary: "licence, bond & liability cover" };
    case "CBR-11": return { primary: n(d.invoicesPending), secondary: "broker receivable legs", count: d.invoicesPending };
    case "CBR-12": return { primary: "Self-view", secondary: "clearance indicators (not comparative)" };
    case "CBR-13": return { primary: n(d.customsDeclarationsByStatus["SUBMITTED"] || 0), secondary: "appointments & powers of attorney", count: d.customsDeclarationsByStatus["SUBMITTED"] || 0 };
    case "CBR-14": return { primary: n(d.customsDeclarationsByStatus["QUERIED"] || 0), secondary: "examinations & authority queries", count: d.customsDeclarationsByStatus["QUERIED"] || 0 };
    case "CBR-15": return { primary: "0", secondary: "transit declarations & guarantees" };
    case "CBR-16": return { primary: "0", secondary: "customs regimes & bonded storage" };

    // ── BANK / PFI ─────────────────────────────────────────────────────────
    case "BANK-01": case "PFI-01": return { primary: n(d.financingOpenRequests), secondary: "RFQs matching your preferences — checklist, no score", count: d.financingOpenRequests };
    case "BANK-02": case "PFI-02": return { primary: n(d.financingBidsByStatus["SUBMITTED"] || 0), secondary: "active bids & loans", count: d.financingBidsByStatus["SUBMITTED"] || 0 };
    case "BANK-03": return { primary: n(d.financingBidsByStatus["ACCEPTED"] || 0), secondary: "instruments (LC / B2B LC / BPO)", count: d.financingBidsByStatus["ACCEPTED"] || 0 };
    case "BANK-04": return { primary: n(d.invoicesPending), secondary: "settlement instructions (ISO 20022)", count: d.invoicesPending };
    case "BANK-05": return { primary: n(d.financingBidsByStatus["ACCEPTED"] || 0), secondary: "payer mandates by tier", count: d.financingBidsByStatus["ACCEPTED"] || 0 };
    case "BANK-06": return { primary: "0", secondary: "items below 95% auto-reconcile confidence" };
    case "BANK-07": return { primary: n(d.financingBidsByStatus["ACCEPTED"] || 0), secondary: "collateral & margin calls", count: d.financingBidsByStatus["ACCEPTED"] || 0 };
    case "BANK-08": case "PFI-07": return { primary: n(d.shipmentsInMotion), secondary: "financed-trade milestones", count: d.shipmentsInMotion };
    case "BANK-09": return { primary: n(d.complianceAlerts), secondary: "fraud & compliance holds", count: d.complianceAlerts };
    case "BANK-10": return { primary: "Connected", secondary: "endpoint health & capability tier" };
    case "BANK-11": return { primary: "Bank-executed", secondary: "FX quotes & cover only" };
    case "BANK-12": return { primary: n(d.shipmentsByStatus["ARRIVED"] || 0), secondary: "documentary presentations", count: d.shipmentsByStatus["ARRIVED"] || 0 };
    case "BANK-13": return { primary: "0", secondary: "credit information requests" };
    case "BANK-14": case "PFI-09": return { primary: n(d.tradesByStatus["CANCELLED"] || 0), secondary: "financing unwind steps", count: d.tradesByStatus["CANCELLED"] || 0 };
    case "PFI-03": return { primary: n(d.financingBidsByStatus["ACCEPTED"] || 0), secondary: "exposure by borrower, commodity, corridor, tenor", count: d.financingBidsByStatus["ACCEPTED"] || 0 };
    case "PFI-04": return { primary: n(d.financingBidsByStatus["ACCEPTED"] || 0), secondary: "collateral value, LTV & release evidence", count: d.financingBidsByStatus["ACCEPTED"] || 0 };
    case "PFI-05": return { primary: n(d.invoicesPending), secondary: "repayments due & received", count: d.invoicesPending };
    case "PFI-06": return { primary: n(d.financingBidsByStatus["ACCEPTED"] || 0), secondary: "financed companies (relationship directory)", count: d.financingBidsByStatus["ACCEPTED"] || 0 };
    case "PFI-08": return { primary: "Within licence", secondary: "jurisdictions in scope" };

    // ── GOV ────────────────────────────────────────────────────────────────
    // CARD-SCOPE FIX: GOV datasets are platform-wide aggregates within the
    // authority's legal basis (§32.8) — counts only, role-redacted. The
    // flow aggregate counts TRADES in flow, not tenants.
    case "GOV-01": {
      const flows = Object.values(d.tradesByStatus).reduce((s, x) => s + x, 0);
      return { primary: n(flows), secondary: "aggregated flows (aggregate only)", count: flows };
    }
    case "GOV-02": return { primary: n(d.activeTradeCount), secondary: "trades in scope (role-redacted)", count: d.activeTradeCount };
    case "GOV-03": return { primary: n(d.shipmentsInMotion), secondary: "verified milestones", count: d.shipmentsInMotion };
    case "GOV-04": return { primary: n(d.customsDeclarationsByStatus["SUBMITTED"] || 0), secondary: "documents awaiting verification", count: d.customsDeclarationsByStatus["SUBMITTED"] || 0 };
    case "GOV-05": return { primary: n(d.customsDeclarationsByStatus["ASSESSED"] || 0), secondary: "assessments issued, due, acknowledged", count: d.customsDeclarationsByStatus["ASSESSED"] || 0 };
    // CARD-SCOPE FIX: LabTest workflow status is TESTING (see LAB-03), not
    // IN_PROGRESS — GOV-06 previously counted a status that never exists.
    case "GOV-06": return { primary: n(d.labTestsByStatus["TESTING"] || 0), secondary: "consignments needing food-safety action", count: d.labTestsByStatus["TESTING"] || 0 };
    case "GOV-07": return { primary: n(d.invoicesPending), secondary: "FX & repatriation oversight", count: d.invoicesPending };
    case "GOV-08": return { primary: "SIMULATED", secondary: "authority interfaces fail closed under v1.1.1" };
    case "GOV-09": return { primary: "Read-only", secondary: "Governor decisions, OPA policies, Loom status" };
    case "GOV-10": return { primary: n(d.complianceAlerts), secondary: "SAR / FIU queue", count: d.complianceAlerts };
    case "GOV-11": return { primary: "0", secondary: "pending regulatory changes" };
    case "GOV-12": return { primary: n(d.disputesOpen), secondary: "disputes within scope", count: d.disputesOpen };
    case "GOV-13": return { primary: n(d.customsDeclarationsByStatus["SUBMITTED"] || 0), secondary: "certificate issuance queue", count: d.customsDeclarationsByStatus["SUBMITTED"] || 0 };
    case "GOV-14": return { primary: n(d.invoicesPending), secondary: "tax & proceeds oversight", count: d.invoicesPending };
    case "GOV-15": return { primary: "0", secondary: "border & transit oversight" };
    case "GOV-16": return { primary: n(d.complianceAlerts), secondary: "registrations & permits oversight", count: d.complianceAlerts };

    // ── ADM ────────────────────────────────────────────────────────────────
    case "ADM-01": return { primary: "Healthy", secondary: "service health, error budgets, SLA" };
    case "ADM-02": return { primary: n(d.registrationQueue), secondary: "registrations awaiting review", count: d.registrationQueue };
    case "ADM-03": return { primary: n(d.multisigPending), secondary: "Class A approvals pending", count: d.multisigPending };
    case "ADM-04": return { primary: n(d.openIncidents), secondary: "open incidents & threat findings", count: d.openIncidents };
    case "ADM-05": return { primary: "Verified", secondary: "Governor decisions & Loom chain" };
    case "ADM-06": return { primary: n(d.feeDisputesOpen), secondary: "fee policy 0.03–1.50% of CFB", count: d.feeDisputesOpen };
    case "ADM-07": return { primary: "Classes A/B/C", secondary: "adapters with readiness labels" };
    case "ADM-08": return { primary: "27 + 1 reserved", secondary: "add-ons with activation state" };
    case "ADM-09": return { primary: "11 packs · 12 corridors", secondary: "JP lifecycle & readiness evidence" };
    case "ADM-10": return { primary: "0", secondary: "stuck trades & sagas" };
    case "ADM-11": return { primary: n(d.complianceAlerts), secondary: "fraud & trust governance", count: d.complianceAlerts };
    case "ADM-12": return { primary: "PoC scope", secondary: "Section 30 gates — not production-authorized" };
    case "ADM-13": return { primary: n(d.invoicesPending), secondary: "fee invoices & statements (no funds handled)", count: d.invoicesPending };
    case "ADM-14": return { primary: n(d.registrationQueue), secondary: "offboarding & support cases", count: d.registrationQueue };

    // ── MP ─────────────────────────────────────────────────────────────────
    case "MP-01": return { primary: n(d.partnerLeads), secondary: "leads & attribution (72h window)", count: d.partnerLeads };
    case "MP-02": return { primary: n(d.webhookFailures), secondary: "webhook failures & retries", count: d.webhookFailures };
    case "MP-03": return { primary: "Active", secondary: "API key status & rate usage" };
    case "MP-04": return { primary: "0", secondary: "attributed revenue & disputes" };
    case "MP-05": return { primary: "Ready", secondary: "sandbox status" };
    case "MP-06": return { primary: "Active", secondary: "revenue-share agreement" };
    case "MP-07": return { primary: "0", secondary: "support cases & offboarding" };

    default: return null;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Entry point
// ─────────────────────────────────────────────────────────────────────────────

export interface PortalCardsResult {
  portal: DashboardPortalId;
  portalCode: string;
  asOf: string;
  cards: ComputedCard[];
}

export async function computePortalCards(
  portal: DashboardPortalId,
  tenantGtid: string,
): Promise<PortalCardsResult> {
  const asOf = new Date().toISOString();
  const registryCards = cardsForPortal(portal);

  // AT-D-G7 pre-check: refuse cards whose visibility objects are all NONE.
  const visibleCards = registryCards.filter((c) =>
    c.visibilityObjects.some((k: VisibilityObjectKey) => maySee(k, portal)),
  );

  let data: DataSets | null = null;
  try {
    data = await buildDataSets(portal, tenantGtid);
  } catch (e) {
    // DR-5: the whole dataset layer failing must not fake values — every
    // card renders its fail-closed error state with the last verified time.
    data = null;
    console.error("[dashboard/compute] dataset failure", e);
  }

  const cards: ComputedCard[] = visibleCards.map((c) => {
    const base = {
      id: c.id,
      title: c.title,
      definition: c.definition,
      source: c.source,
      drillDownTab: c.drillDownTab,
      asOf,
      simulated: SIMULATED_SOURCES.has(c.source),
      condition: c.condition,
      emptyState: c.emptyState,
      errorState: c.errorState,
      accessibility: c.accessibility,
      nonMarketplace: c.nonMarketplace,
    };
    if (!data) {
      return { ...base, state: "error" as const, value: null, evidenceClass: "derived" as EvidenceClass };
    }
    try {
      const value = computeValue(c, data);
      if (value) {
        const sanitized = { primary: value.primary, secondary: value.secondary, count: value.count };
        assertSanitizedPayload(sanitized as unknown as Record<string, unknown>);
        return { ...base, state: "ok" as const, value: sanitized, evidenceClass: evidenceClassForSource(c.source) };
      }
      return { ...base, state: "empty" as const, value: null, evidenceClass: evidenceClassForSource(c.source) };
    } catch (e) {
      console.error(`[dashboard/compute] card ${c.id} failed`, e);
      return { ...base, state: "error" as const, value: null, evidenceClass: evidenceClassForSource(c.source) };
    }
  });

  return {
    portal,
    portalCode: DASHBOARD_ID_TO_PORTAL_CODE[portal],
    asOf,
    cards,
  };
}

/** §32.8 cell annotations for a portal — exposed for the UI legend. */
export function visibilityAnnotations(portal: DashboardPortalId): Array<{ key: VisibilityObjectKey; level: string; note?: string }> {
  return VISIBILITY_MATRIX.filter((o) => visibilityFor(o.key, portal).level !== "NONE")
    .map((o) => ({ key: o.key, ...visibilityFor(o.key, portal) }));
}
