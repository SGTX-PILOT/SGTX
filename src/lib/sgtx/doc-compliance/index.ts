// ═══════════════════════════════════════════════════════════════════════════
// SGTX — N6 AI Document Compliance Checker (innovation cycle 2, backlog N6)
// ═══════════════════════════════════════════════════════════════════════════
//
// WHAT THIS IS
//   A deterministic document-compliance rule battery over the platform's REAL
//   persisted trade data (Invoice, DcsaElectronicBL, CertificateOfOrigin,
//   PackingList/PackingPlan, Document, Shipment, Trade), plus an OPTIONAL
//   5-provider AI consensus adjudication step for ambiguous WARN findings.
//
// R1 research context: "AI document checking is a consensus feature across
// leaders (HSBC Smart Checking going proprietary); SGTX's 5-provider consensus
// chain + document generator can close the gap for SMEs."
//
// DESIGN DECISIONS (honest ones):
//   1. PRIMARY provider is the deterministic RULE_BATTERY — findings are
//      derived only from real DB rows. No fabricated AI output, ever.
//   2. OPTIONAL adjudication: WARN findings are ambiguous by definition. When
//      the existing 5-provider consensus chain (src/lib/sgtx/ai/multi-provider.ts
//      — a GENERIC system_prompt/user_prompt → text interface, so it IS
//      reusable for doc-check verdicts) has keys configured, we ask it to
//      adjudicate each WARN → ESCALATE (to ERROR) | MAINTAIN (stay WARN) via
//      majority vote (src/lib/sgtx/ai/consensus-vote.ts). The chain's
//      "static" pseudo-provider is deliberately NOT wired — a static template
//      would be fabricated "AI" output. If no keys are configured, or fewer
//      than 2 live providers answer, or the verdict is unparseable, the
//      adjudication is SKIPPED gracefully and provider stays RULE_BATTERY.
//   3. Missing documents are NOT errors — each check emits a NO_DATA finding
//      at INFO severity so gaps stay visible (fail-soft per doc type).
//   4. z-ai-web-dev-sdk is NOT used (session-7 governance decision).
//
// SEVERITY / SCORING
//   ERROR −20, WARN −8, INFO −1, floor 0. compliant ⇔ zero ERROR findings.
// ═══════════════════════════════════════════════════════════════════════════

import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";
import { callProviderByName, getProviderHealth } from "@/lib/sgtx/ai/multi-provider";
import { runConsensusVote, type ModelResponse } from "@/lib/sgtx/ai/consensus-vote";

// ─── Public types ────────────────────────────────────────────────────────────

export type DocSeverity = "INFO" | "WARN" | "ERROR";

export type DocType =
  | "INVOICE"
  | "BILL_OF_LADING"
  | "CERT_OF_ORIGIN"
  | "PACKING_LIST";

export const DOC_TYPES: DocType[] = [
  "INVOICE",
  "BILL_OF_LADING",
  "CERT_OF_ORIGIN",
  "PACKING_LIST",
];

/** One rule-battery finding. `field`/`expected`/`actual` are null when a rule
 *  is advisory rather than a comparison. `adjudicated` is present only when the
 *  5-provider consensus chain actually ruled on this finding. */
export interface DocFinding {
  rule: string;
  severity: DocSeverity;
  message: string;
  field: string | null;
  expected: string | null;
  actual: string | null;
  adjudicated?: {
    provider: "CONSENSUS_CHAIN";
    verdict: "ESCALATE" | "MAINTAIN";
    models_succeeded: number;
    agreement_pct: number;
    winner_model: string;
  };
}

export interface AdjudicationVerdict {
  rule: string;
  field: string | null;
  verdict: "ESCALATE" | "MAINTAIN" | "SKIPPED";
  models_succeeded?: number;
  agreement_pct?: number;
  winner_model?: string;
  reason?: string;
  escalated?: boolean;
}

export interface AdjudicationInfo {
  status: "RAN" | "SKIPPED";
  provider: "RULE_BATTERY" | "CONSENSUS_CHAIN";
  reason?: string;
  warnFindingsTotal: number;
  adjudicatedCount: number;
  verdicts: AdjudicationVerdict[];
}

export interface DocCheckResult {
  checkId: string;
  ustn: string;
  docType: DocType;
  docName: string;
  findings: DocFinding[];
  score: number;
  compliant: boolean;
  provider: "RULE_BATTERY" | "CONSENSUS_CHAIN";
  checkedAt: string;
}

export interface FullCheckReport {
  ustn: string;
  trade: {
    ustn: string;
    status: string;
    tradeValueUsd: number;
    currency: string;
    buyerGtid: string;
    sellerGtid: string;
    incoterm: string;
    originCountry: string;
    destCountry: string;
  };
  provider: "RULE_BATTERY" | "CONSENSUS_CHAIN";
  adjudication: AdjudicationInfo;
  results: DocCheckResult[];
  aggregate: {
    score: number;
    compliant: boolean;
    findingsTotal: number;
    bySeverity: Record<DocSeverity, number>;
  };
}

// ─── Constants ───────────────────────────────────────────────────────────────

const SEVERITY_WEIGHT: Record<DocSeverity, number> = { ERROR: 20, WARN: 8, INFO: 1 };
const AMOUNT_TOL_PCT = 10; // invoice vs trade value (spec: ±10%)
const WEIGHT_TOL_PCT = 5; // weights are physical facts — tighter tolerance
const MAX_ADJUDICATED = 3; // cap AI adjudication cost per run
const ADJUDICATION_BUDGET_MS = 20_000; // wall-clock budget for the whole step
const MIN_MODELS_AGREED = 2; // a verdict needs ≥2 live model successes

/** Active shipment statuses — a B/L is expected once cargo has moved. */
const ACTIVE_SHIPMENT_STATUS = new Set([
  "DEPARTED",
  "IN_TRANSIT",
  "ARRIVED",
  "RELEASED",
  "DELIVERED",
]);

/** EU/EEA member ISO codes (for the EUR.1 preferential COO heuristic). */
const EU_COUNTRY_CODES = new Set([
  "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR",
  "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK",
  "SI", "ES", "SE",
]);

const DOC_TYPE_LABEL: Record<DocType, string> = {
  INVOICE: "Commercial Invoice",
  BILL_OF_LADING: "Bill of Lading",
  CERT_OF_ORIGIN: "Certificate of Origin",
  PACKING_LIST: "Packing List",
};

// ─── Small helpers ───────────────────────────────────────────────────────────

function f(finding: Omit<DocFinding, "adjudicated">): DocFinding {
  return finding;
}

function pctDeviation(actual: number, expected: number): number {
  if (expected === 0) return actual === 0 ? 0 : Infinity;
  return (Math.abs(actual - expected) / Math.abs(expected)) * 100;
}

function fmtNum(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
}

function fmtDate(d: Date | null | undefined): string | null {
  return d ? d.toISOString() : null;
}

/** Extract UN/LOCODE tokens (e.g. EGALX, DEHAM) from a free-text port string. */
function extractLocodes(s: string): string[] {
  const m = s.toUpperCase().match(/[A-Z]{2}[A-Z0-9]{3}/g);
  return m ? m : [];
}

function normalizeText(s: string): string {
  return s.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** Ports match if their UN/LOCODE sets intersect, else by normalized text. */
function portsMatch(a: string | null | undefined, b: string | null | undefined): boolean | null {
  if (!a || !b) return null;
  const locA = extractLocodes(a);
  const locB = extractLocodes(b);
  if (locA.length > 0 && locB.length > 0) {
    return locA.some((c) => locB.includes(c));
  }
  return normalizeText(a) === normalizeText(b);
}

async function requireTrade(ustn: string) {
  const trade = await db.trade.findUnique({ where: { ustn } });
  if (!trade) throw new Error(`Trade not found: ${ustn}`);
  return trade;
}

// ─── Rule battery: commercial invoice vs trade ───────────────────────────────

/**
 * Invoice ↔ Trade consistency:
 *  - amount vs trade value bounds (±10% tolerance)
 *  - payer/payee GTID vs trade buyer/seller (COMMERCIAL invoices)
 *  - currency consistency, required fields (number, dates)
 */
export async function checkInvoiceAgainstTrade(ustn: string): Promise<DocFinding[]> {
  const trade = await requireTrade(ustn);
  const invoices = await db.invoice.findMany({
    where: { trade: { ustn } },
    orderBy: { createdAt: "asc" },
  });
  const findings: DocFinding[] = [];

  if (invoices.length === 0) {
    findings.push(
      f({
        rule: "INV_NO_DATA",
        severity: "INFO",
        message: "No invoices on file for this trade — invoice compliance not yet assessable (missing doc, not an error).",
        field: "invoice.*",
        expected: "≥1 invoice row",
        actual: "0 rows",
      }),
    );
    return findings;
  }

  const commercial = invoices.filter((i) => i.type === "COMMERCIAL");

  for (const inv of invoices) {
    const isCommercial = inv.type === "COMMERCIAL";

    if (!inv.number || inv.number.trim() === "") {
      findings.push(
        f({
          rule: "INV_NUMBER_MISSING",
          severity: "ERROR",
          message: `${inv.type} invoice is missing its number — unusable in a documentary collection set.`,
          field: "invoice.number",
          expected: "non-empty invoice number",
          actual: inv.number || "null",
        }),
      );
    }

    if (!(inv.amountUsd > 0)) {
      findings.push(
        f({
          rule: "INV_ZERO_AMOUNT",
          severity: "ERROR",
          message: `${inv.number}: amount is ${inv.amountUsd} — an invoice must carry a positive amount.`,
          field: "invoice.amountUsd",
          expected: "> 0",
          actual: fmtNum(inv.amountUsd),
        }),
      );
    }

    if (inv.currency && trade.currency && inv.currency !== trade.currency) {
      findings.push(
        f({
          rule: "INV_CURRENCY_MISMATCH",
          severity: "ERROR",
          message: `${inv.number}: invoice currency ${inv.currency} differs from trade currency ${trade.currency}.`,
          field: "invoice.currency",
          expected: trade.currency,
          actual: inv.currency,
        }),
      );
    }

    if (inv.status === "DISPUTED") {
      findings.push(
        f({
          rule: "INV_DISPUTED",
          severity: "WARN",
          message: `${inv.number} is formally disputed — settlement-relevant documents cannot be treated as clean.`,
          field: "invoice.status",
          expected: "not DISPUTED",
          actual: "DISPUTED",
        }),
      );
    }

    if (inv.status === "PENDING" && inv.dueDate && inv.dueDate < new Date()) {
      findings.push(
        f({
          rule: "INV_OVERDUE",
          severity: "WARN",
          message: `${inv.number} is PENDING past its due date ${inv.dueDate.toISOString().slice(0, 10)}.`,
          field: "invoice.dueDate",
          expected: "due date ≥ today for PENDING invoices",
          actual: inv.dueDate.toISOString().slice(0, 10),
        }),
      );
    }

    if (!inv.dueDate) {
      findings.push(
        f({
          rule: "INV_DUE_DATE_MISSING",
          severity: isCommercial ? "WARN" : "INFO",
          message: `${inv.number}: no due date on file${isCommercial ? " — a commercial invoice in a documentary flow needs a determinable maturity" : ""}.`,
          field: "invoice.dueDate",
          expected: "set due date",
          actual: "null",
        }),
      );
    }

    if (isCommercial) {
      if (inv.payerGtid !== trade.buyerGtid) {
        findings.push(
          f({
            rule: "INV_PAYER_MISMATCH",
            severity: "ERROR",
            message: `${inv.number}: payer ${inv.payerGtid} is not the trade buyer — drawee/consignee mismatch blocks settlement.`,
            field: "invoice.payerGtid",
            expected: trade.buyerGtid,
            actual: inv.payerGtid,
          }),
        );
      }
      if (inv.payeeGtid !== trade.sellerGtid) {
        findings.push(
          f({
            rule: "INV_PAYEE_MISMATCH",
            severity: "ERROR",
            message: `${inv.number}: payee ${inv.payeeGtid} is not the trade seller — beneficiary mismatch blocks settlement.`,
            field: "invoice.payeeGtid",
            expected: trade.sellerGtid,
            actual: inv.payeeGtid,
          }),
        );
      }
      if (!inv.ublXml) {
        findings.push(
          f({
            rule: "INV_UBL_MISSING",
            severity: "INFO",
            message: `${inv.number}: no UBL 2.1 XML representation on file (machine-readability / e-invoicing gap).`,
            field: "invoice.ublXml",
            expected: "UBL 2.1 XML payload",
            actual: "null",
          }),
        );
      }
    } else {
      // Service invoices (LOGISTICS/SGTX_FEE/BROKER/LAB/QC/FINANCING) — payer
      // must be one of the trade parties; payee is legitimately a third party.
      if (inv.payerGtid !== trade.buyerGtid && inv.payerGtid !== trade.sellerGtid) {
        findings.push(
          f({
            rule: "INV_PAYER_NOT_PARTY",
            severity: "WARN",
            message: `${inv.number}: payer ${inv.payerGtid} is neither the buyer nor the seller of this trade.`,
            field: "invoice.payerGtid",
            expected: `${trade.buyerGtid} or ${trade.sellerGtid}`,
            actual: inv.payerGtid,
          }),
        );
      }
    }
  }

  // Aggregate amount check against the trade value (±10% tolerance).
  if (commercial.length > 0 && trade.tradeValueUsd > 0) {
    const sum = commercial.reduce((s, i) => s + i.amountUsd, 0);
    const dev = pctDeviation(sum, trade.tradeValueUsd);
    const bound = trade.tradeValueUsd * (1 + AMOUNT_TOL_PCT / 100);
    const boundLow = trade.tradeValueUsd * (1 - AMOUNT_TOL_PCT / 100);
    const scope =
      commercial.length === 1
        ? `invoice ${commercial[0].number}`
        : `${commercial.length} commercial invoices (sum)`;
    if (dev > AMOUNT_TOL_PCT) {
      findings.push(
        f({
          rule: "INV_AMOUNT_OUT_OF_BOUNDS",
          severity: "ERROR",
          message: `${scope}: amount ${fmtNum(sum)} falls outside the ±${AMOUNT_TOL_PCT}% tolerance of trade value ${fmtNum(trade.tradeValueUsd)} — over/under-invoicing.`,
          field: "invoice.amountUsd",
          expected: `[${fmtNum(boundLow)}, ${fmtNum(bound)}] (±${AMOUNT_TOL_PCT}% of ${fmtNum(trade.tradeValueUsd)})`,
          actual: fmtNum(sum),
        }),
      );
    } else if (dev > 0) {
      findings.push(
        f({
          rule: "INV_AMOUNT_DEVIATION",
          severity: "INFO",
          message: `${scope}: amount ${fmtNum(sum)} deviates ${dev.toFixed(2)}% from trade value ${fmtNum(trade.tradeValueUsd)} — within the ±${AMOUNT_TOL_PCT}% tolerance.`,
          field: "invoice.amountUsd",
          expected: fmtNum(trade.tradeValueUsd),
          actual: fmtNum(sum),
        }),
      );
    }
  }

  return findings;
}

// ─── Rule battery: bill of lading vs shipment ────────────────────────────────

/**
 * B/L ↔ Shipment/Trade consistency. Primary source: DcsaElectronicBL rows
 * (pol/pod/vessel/weights/dates). When no eBL exists, fall back to the
 * Document table's BILL_LADING rows (status + count coverage vs Shipments).
 */
export async function checkBillOfLading(ustn: string): Promise<DocFinding[]> {
  const trade = await requireTrade(ustn);
  const ebls = await db.dcsaElectronicBL.findMany({ where: { ustn } });
  const shipments = await db.shipment.findMany({ where: { ustn }, orderBy: { sequence: "asc" } });
  const docRows = await db.document.findMany({ where: { trade: { ustn }, type: "BILL_LADING" } });
  const findings: DocFinding[] = [];

  const activeShipments = shipments.filter((s) => ACTIVE_SHIPMENT_STATUS.has(s.status));

  if (ebls.length > 0) {
    const maxEta = shipments.reduce<Date | null>((m, s) => {
      if (s.eta && (!m || s.eta > m)) return s.eta;
      return m;
    }, null);

    for (const ebl of ebls) {
      if (!ebl.blNumber) {
        findings.push(
          f({
            rule: "BL_NO_NUMBER",
            severity: "WARN",
            message: `eBL ${ebl.eblId}: no carrier B/L number on file.`,
            field: "eBL.blNumber",
            expected: "carrier B/L number",
            actual: "null",
          }),
        );
      }
      if (ebl.tdStatus !== "ISSUED" && ebl.tdStatus !== "SURRENDERED") {
        findings.push(
          f({
            rule: "BL_NOT_ISSUED",
            severity: "WARN",
            message: `eBL ${ebl.blNumber || ebl.eblId}: transport document status is ${ebl.tdStatus}, not ISSUED.`,
            field: "eBL.tdStatus",
            expected: "ISSUED",
            actual: ebl.tdStatus,
          }),
        );
      }
      const polOk = portsMatch(ebl.pol, trade.originPort);
      if (polOk === false) {
        findings.push(
          f({
            rule: "BL_PORT_MISMATCH",
            severity: "ERROR",
            message: `eBL ${ebl.blNumber || ebl.eblId}: port of loading ${ebl.pol} does not match trade origin port ${trade.originPort}.`,
            field: "eBL.pol",
            expected: trade.originPort,
            actual: ebl.pol || "null",
          }),
        );
      }
      const podOk = portsMatch(ebl.pod, trade.destPort);
      if (podOk === false) {
        findings.push(
          f({
            rule: "BL_PORT_MISMATCH",
            severity: "ERROR",
            message: `eBL ${ebl.blNumber || ebl.eblId}: port of discharge ${ebl.pod} does not match trade destination port ${trade.destPort}.`,
            field: "eBL.pod",
            expected: trade.destPort,
            actual: ebl.pod || "null",
          }),
        );
      }
      if (
        ebl.vesselName &&
        shipments.some((s) => s.vesselName) &&
        !shipments.some((s) => s.vesselName && normalizeText(s.vesselName) === normalizeText(ebl.vesselName || ""))
      ) {
        findings.push(
          f({
            rule: "BL_VESSEL_MISMATCH",
            severity: "WARN",
            message: `eBL ${ebl.blNumber || ebl.eblId}: vessel ${ebl.vesselName} does not match any shipment vessel for this trade.`,
            field: "eBL.vesselName",
            expected: shipments.map((s) => s.vesselName).filter(Boolean).join(" | "),
            actual: ebl.vesselName,
          }),
        );
      }
      if (ebl.grossWeightKg && trade.grossWeightKg > 0) {
        const dev = pctDeviation(ebl.grossWeightKg, trade.grossWeightKg);
        if (dev > WEIGHT_TOL_PCT) {
          findings.push(
            f({
              rule: "BL_WEIGHT_MISMATCH",
              severity: "ERROR",
              message: `eBL ${ebl.blNumber || ebl.eblId}: gross weight ${fmtNum(ebl.grossWeightKg)}kg deviates ${dev.toFixed(2)}% from trade gross weight ${fmtNum(trade.grossWeightKg)}kg (tolerance ±${WEIGHT_TOL_PCT}%).`,
              field: "eBL.grossWeightKg",
              expected: `≈ ${fmtNum(trade.grossWeightKg)}kg (±${WEIGHT_TOL_PCT}%)`,
              actual: `${fmtNum(ebl.grossWeightKg)}kg`,
            }),
          );
        }
      }
      if (ebl.tdIssuedAt && maxEta && ebl.tdIssuedAt > maxEta) {
        findings.push(
          f({
            rule: "BL_ISSUED_AFTER_ARRIVAL",
            severity: "WARN",
            message: `eBL ${ebl.blNumber || ebl.eblId}: issued ${ebl.tdIssuedAt.toISOString().slice(0, 10)} after latest ETA ${maxEta.toISOString().slice(0, 10)}.`,
            field: "eBL.tdIssuedAt",
            expected: `≤ ${maxEta.toISOString().slice(0, 10)}`,
            actual: ebl.tdIssuedAt.toISOString().slice(0, 10),
          }),
        );
      }
    }
  } else if (docRows.length > 0) {
    for (const doc of docRows) {
      if (doc.status === "UPLOADED") {
        findings.push(
          f({
            rule: "BL_PENDING_VERIFICATION",
            severity: "WARN",
            message: `Bill of Lading "${doc.title}" is uploaded but not yet VERIFIED — unverified transport documents cannot support a documentary draw.`,
            field: "document.status",
            expected: "VERIFIED",
            actual: doc.status,
          }),
        );
      } else if (doc.status === "REQUIRED" || doc.status === "MISSING") {
        findings.push(
          f({
            rule: "BL_NOT_UPLOADED",
            severity: "INFO",
            message: `Bill of Lading "${doc.title}" is still ${doc.status} (missing doc — visible, not an error).`,
            field: "document.status",
            expected: "UPLOADED or VERIFIED",
            actual: doc.status,
          }),
        );
      } else if (doc.status === "REJECTED") {
        findings.push(
          f({
            rule: "BL_REJECTED",
            severity: "ERROR",
            message: `Bill of Lading "${doc.title}" was REJECTED.`,
            field: "document.status",
            expected: "UPLOADED or VERIFIED",
            actual: doc.status,
          }),
        );
      }
    }

    // Count coverage: every active (departed+) shipment leg should be covered
    // by a B/L document row.
    if (docRows.length < activeShipments.length) {
      findings.push(
        f({
          rule: "BL_COUNT_LT_SHIPMENTS",
          severity: "WARN",
          message: `${activeShipments.length} active shipment leg(s) but only ${docRows.length} B/L document row(s) on file.`,
          field: "document.BILL_LADING",
          expected: `${activeShipments.length} B/L documents`,
          actual: `${docRows.length} B/L documents`,
        }),
      );
    }

    // Container cross-reference: each active shipment's container should be
    // referenced by some B/L document title (e.g. "B/L-MSCU-4471823").
    for (const s of activeShipments) {
      if (!s.containerNo) continue;
      const norm = normalizeText(s.containerNo);
      const covered = docRows.some((d) => normalizeText(d.title).includes(norm));
      if (!covered) {
        findings.push(
          f({
            rule: "BL_CONTAINER_UNCOVERED",
            severity: "WARN",
            message: `Active shipment #${s.sequence} container ${s.containerNo} has no B/L document referencing it.`,
            field: "document.BILL_LADING.title",
            expected: `B/L covering container ${s.containerNo}`,
            actual: docRows.map((d) => d.title).join(" | ") || "no titles",
          }),
        );
      }
    }
  } else {
    // No eBL rows and no Document rows — missing doc, visible, not an error.
    findings.push(
      f({
        rule: "BL_NO_DATA",
        severity: "INFO",
        message:
          activeShipments.length > 0
            ? `No Bill of Lading on file while ${activeShipments.length} shipment leg(s) have already departed/arrived — B/L issuance gap is visible for follow-up.`
            : "No Bill of Lading on file for this trade yet (missing doc, not an error).",
        field: "document.BILL_LADING",
        expected: "≥1 B/L (eBL row or document row)",
        actual: "0 rows",
      }),
    );
  }

  return findings;
}

// ─── Rule battery: certificate of origin ─────────────────────────────────────

/**
 * Certificate of Origin ↔ Trade: origin/destination country, invoice value,
 * validity window. Primary source: CertificateOfOrigin rows; fallback to the
 * Document table's CERTIFICATE_ORIGIN rows.
 */
export async function checkCertificateOfOrigin(ustn: string): Promise<DocFinding[]> {
  const trade = await requireTrade(ustn);
  const coos = await db.certificateOfOrigin.findMany({ where: { ustn } });
  const docRows = await db.document.findMany({ where: { trade: { ustn }, type: "CERTIFICATE_ORIGIN" } });
  const findings: DocFinding[] = [];
  const now = new Date();

  if (coos.length > 0) {
    for (const coo of coos) {
      if (coo.originCountry !== trade.originCountry) {
        findings.push(
          f({
            rule: "COO_ORIGIN_MISMATCH",
            severity: "ERROR",
            message: `COO ${coo.certificateNumber}: origin country ${coo.originCountry} differs from trade origin country ${trade.originCountry} — customs would reject the preference claim.`,
            field: "coo.originCountry",
            expected: trade.originCountry,
            actual: coo.originCountry,
          }),
        );
      }
      if (coo.destinationCountry !== trade.destCountry) {
        findings.push(
          f({
            rule: "COO_DEST_MISMATCH",
            severity: "WARN",
            message: `COO ${coo.certificateNumber}: destination country ${coo.destinationCountry} differs from trade destination ${trade.destCountry} (acceptable for transshipment/re-routing, but must be explained).`,
            field: "coo.destinationCountry",
            expected: trade.destCountry,
            actual: coo.destinationCountry,
          }),
        );
      }
      if (trade.tradeValueUsd > 0) {
        const dev = pctDeviation(coo.invoiceValue, trade.tradeValueUsd);
        if (dev > AMOUNT_TOL_PCT) {
          findings.push(
            f({
              rule: "COO_VALUE_OUT_OF_BOUNDS",
              severity: "WARN",
              message: `COO ${coo.certificateNumber}: declared invoice value ${fmtNum(coo.invoiceValue)} falls outside ±${AMOUNT_TOL_PCT}% of trade value ${fmtNum(trade.tradeValueUsd)}.`,
              field: "coo.invoiceValue",
              expected: `≈ ${fmtNum(trade.tradeValueUsd)} (±${AMOUNT_TOL_PCT}%)`,
              actual: fmtNum(coo.invoiceValue),
            }),
          );
        }
      }
      if (coo.expiryDate && coo.expiryDate < now) {
        findings.push(
          f({
            rule: "COO_EXPIRED",
            severity: "ERROR",
            message: `COO ${coo.certificateNumber} expired on ${coo.expiryDate.toISOString().slice(0, 10)}.`,
            field: "coo.expiryDate",
            expected: `> ${now.toISOString().slice(0, 10)}`,
            actual: coo.expiryDate.toISOString().slice(0, 10),
          }),
        );
      } else if (coo.expiryDate) {
        const days = (coo.expiryDate.getTime() - now.getTime()) / 86_400_000;
        if (days < 30) {
          findings.push(
            f({
              rule: "COO_EXPIRING_SOON",
              severity: "WARN",
              message: `COO ${coo.certificateNumber} expires in ${Math.floor(days)} day(s) — may lapse before presentation.`,
              field: "coo.expiryDate",
              expected: "> 30 days remaining",
              actual: `${Math.floor(days)} days`,
            }),
          );
        }
      }
      if (coo.status === "REJECTED" || coo.status === "REVOKED" || coo.status === "EXPIRED") {
        findings.push(
          f({
            rule: "COO_BAD_STATUS",
            severity: "ERROR",
            message: `COO ${coo.certificateNumber} status is ${coo.status}.`,
            field: "coo.status",
            expected: "ISSUED | PRESENTED | VERIFIED",
            actual: coo.status,
          }),
        );
      }
    }
  } else if (docRows.length > 0) {
    for (const doc of docRows) {
      if (doc.status === "UPLOADED") {
        findings.push(
          f({
            rule: "COO_PENDING_VERIFICATION",
            severity: "WARN",
            message: `Certificate of Origin "${doc.title}" is uploaded but not yet VERIFIED — customs preference claims need a verified COO.`,
            field: "document.status",
            expected: "VERIFIED",
            actual: doc.status,
          }),
        );
      } else if (doc.status === "REQUIRED" || doc.status === "MISSING") {
        findings.push(
          f({
            rule: "COO_NOT_UPLOADED",
            severity: "INFO",
            message: `Certificate of Origin "${doc.title}" is still ${doc.status} (missing doc — visible, not an error).`,
            field: "document.status",
            expected: "UPLOADED or VERIFIED",
            actual: doc.status,
          }),
        );
      } else if (doc.status === "REJECTED") {
        findings.push(
          f({
            rule: "COO_REJECTED",
            severity: "ERROR",
            message: `Certificate of Origin "${doc.title}" was REJECTED.`,
            field: "document.status",
            expected: "UPLOADED or VERIFIED",
            actual: doc.status,
          }),
        );
      }
      // Preferential-doc heuristic: an EUR.1 movement certificate only makes
      // sense for an EU destination.
      if (doc.title.toUpperCase().includes("EUR.1") && !EU_COUNTRY_CODES.has(trade.destCountry)) {
        findings.push(
          f({
            rule: "COO_TYPE_MISMATCH",
            severity: "WARN",
            message: `Certificate of Origin "${doc.title}" is an EUR.1 preferential document but the trade destination ${trade.destCountry} is outside the EU preferential area.`,
            field: "document.title",
            expected: `non-EUR.1 COO for destination ${trade.destCountry}`,
            actual: doc.title,
          }),
        );
      }
    }
  } else {
    findings.push(
      f({
        rule: "COO_NO_DATA",
        severity: "INFO",
        message: "No Certificate of Origin on file for this trade (missing doc, not an error).",
        field: "document.CERTIFICATE_ORIGIN",
        expected: "≥1 COO row",
        actual: "0 rows",
      }),
    );
  }

  return findings;
}

// ─── Rule battery: packing list vs cargo weight ──────────────────────────────

/**
 * Packing List ↔ cargo weights. Sources: PackingList rows (contents/contentJson
 * weight totals), PackingPlan rows (totalNetKg/totalGrossKg), Document
 * PACKING_LIST rows (status). Compares against Trade gross/net weights.
 */
export async function checkPackingList(ustn: string): Promise<DocFinding[]> {
  const trade = await requireTrade(ustn);
  const pls = await db.packingList.findMany({ where: { ustn } });
  const plans = await db.packingPlan.findMany({ where: { ustn } });
  const docRows = await db.document.findMany({ where: { trade: { ustn }, type: "PACKING_LIST" } });
  const findings: DocFinding[] = [];

  // Weight comparison helper (used for both PackingList content and PackingPlan).
  const compareWeights = (
    srcNet: number | null,
    srcGross: number | null,
    fieldPrefix: string,
    label: string,
  ) => {
    const tradeNet = trade.netWeightKg;
    const tradeGross = trade.grossWeightKg;
    if ((srcNet === null || srcNet <= 0) && (srcGross === null || srcGross <= 0)) return;

    if (tradeNet <= 0 && tradeGross <= 0) {
      findings.push(
        f({
          rule: "PL_TRADE_WEIGHT_MISSING",
          severity: "WARN",
          message: `${label} declares net ${fmtNum(srcNet ?? 0)}kg / gross ${fmtNum(srcGross ?? 0)}kg but the trade row carries no cargo weights — trade data incomplete, reconciliation impossible.`,
          field: `${fieldPrefix} vs trade.netWeightKg`,
          expected: `net≈${fmtNum(srcNet ?? 0)}kg / gross≈${fmtNum(srcGross ?? 0)}kg`,
          actual: `net=${fmtNum(tradeNet)}kg / gross=${fmtNum(tradeGross)}kg`,
        }),
      );
      return;
    }
    if (srcNet !== null && srcNet > 0 && tradeNet > 0) {
      const dev = pctDeviation(srcNet, tradeNet);
      if (dev > WEIGHT_TOL_PCT) {
        findings.push(
          f({
            rule: "PL_WEIGHT_MISMATCH",
            severity: "ERROR",
            message: `${label} net weight ${fmtNum(srcNet)}kg deviates ${dev.toFixed(2)}% from trade net weight ${fmtNum(tradeNet)}kg (tolerance ±${WEIGHT_TOL_PCT}%).`,
            field: `${fieldPrefix}.net`,
            expected: `≈ ${fmtNum(tradeNet)}kg (±${WEIGHT_TOL_PCT}%)`,
            actual: `${fmtNum(srcNet)}kg`,
          }),
        );
      } else if (dev > 0) {
        findings.push(
          f({
            rule: "PL_NET_DEVIATION",
            severity: "INFO",
            message: `${label} net weight ${fmtNum(srcNet)}kg deviates ${dev.toFixed(2)}% from trade net weight ${fmtNum(tradeNet)}kg — within tolerance.`,
            field: `${fieldPrefix}.net`,
            expected: fmtNum(tradeNet),
            actual: fmtNum(srcNet),
          }),
        );
      }
    }
    if (srcGross !== null && srcGross > 0 && tradeGross > 0) {
      const dev = pctDeviation(srcGross, tradeGross);
      if (dev > WEIGHT_TOL_PCT) {
        findings.push(
          f({
            rule: "PL_WEIGHT_MISMATCH",
            severity: "ERROR",
            message: `${label} gross weight ${fmtNum(srcGross)}kg deviates ${dev.toFixed(2)}% from trade gross weight ${fmtNum(tradeGross)}kg (tolerance ±${WEIGHT_TOL_PCT}%).`,
            field: `${fieldPrefix}.gross`,
            expected: `≈ ${fmtNum(tradeGross)}kg (±${WEIGHT_TOL_PCT}%)`,
            actual: `${fmtNum(srcGross)}kg`,
          }),
        );
      }
    }
  };

  for (const pl of pls) {
    // Weight totals live in `contents` (rendered JSON) or `contentJson`.
    let parsed: Record<string, unknown> | null = null;
    for (const raw of [pl.contents, pl.contentJson]) {
      if (!raw) continue;
      try {
        const obj = JSON.parse(raw);
        if (obj && typeof obj === "object" && Object.keys(obj as object).length > 0) {
          parsed = obj as Record<string, unknown>;
          break;
        }
      } catch {
        // unparseable content — handled by the empty-content rule below
      }
    }

    let net: number | null = null;
    let gross: number | null = null;
    if (parsed) {
      const footer = (parsed.footer ?? {}) as Record<string, unknown>;
      const pickNum = (v: unknown): number | null => (typeof v === "number" && v > 0 ? v : null);
      net = pickNum(parsed.totalNetKg ?? footer.totalNetKg);
      gross = pickNum(parsed.totalGrossKg ?? footer.totalGrossKg);
    }

    if (net === null && gross === null) {
      findings.push(
        f({
          rule: "PL_EMPTY_CONTENT",
          severity: "WARN",
          message: `Packing list ${pl.listId || pl.id} exists (status ${pl.status}) but carries no weight data — cargo weights cannot be reconciled against the trade.`,
          field: "packingList.contentJson",
          expected: "weight totals (net/gross kg)",
          actual: "empty or absent",
        }),
      );
    } else {
      compareWeights(net, gross, "packingList", `Packing list ${pl.listId || pl.id}`);
    }

    if (pl.status === "DRAFT") {
      findings.push(
        f({
          rule: "PL_DRAFT",
          severity: "INFO",
          message: `Packing list ${pl.listId || pl.id} is still DRAFT (not locked).`,
          field: "packingList.status",
          expected: "LOCKED",
          actual: "DRAFT",
        }),
      );
    }
  }

  for (const plan of plans) {
    if (plan.totalGrossKg > 0 && plan.totalNetKg > 0 && plan.totalGrossKg < plan.totalNetKg) {
      findings.push(
        f({
          rule: "PL_GROSS_LT_NET",
          severity: "ERROR",
          message: `Packing plan ${plan.planId || plan.id}: gross ${fmtNum(plan.totalGrossKg)}kg is less than net ${fmtNum(plan.totalNetKg)}kg — physically impossible.`,
          field: "packingPlan.totalGrossKg",
          expected: `≥ ${fmtNum(plan.totalNetKg)}kg`,
          actual: `${fmtNum(plan.totalGrossKg)}kg`,
        }),
      );
    }
    compareWeights(
      plan.totalNetKg > 0 ? plan.totalNetKg : null,
      plan.totalGrossKg > 0 ? plan.totalGrossKg : null,
      "packingPlan",
      `Packing plan ${plan.planId || plan.id}`,
    );
  }

  for (const doc of docRows) {
    if (doc.status === "UPLOADED") {
      findings.push(
        f({
          rule: "PL_PENDING_VERIFICATION",
          severity: "WARN",
          message: `Packing List "${doc.title}" is uploaded but not yet VERIFIED.`,
          field: "document.status",
          expected: "VERIFIED",
          actual: doc.status,
        }),
      );
    } else if (doc.status === "REQUIRED" || doc.status === "MISSING") {
      findings.push(
        f({
          rule: "PL_NOT_UPLOADED",
          severity: "INFO",
          message: `Packing List "${doc.title}" is still ${doc.status} (missing doc — visible, not an error).`,
          field: "document.status",
          expected: "UPLOADED or VERIFIED",
          actual: doc.status,
        }),
      );
    } else if (doc.status === "REJECTED") {
      findings.push(
        f({
          rule: "PL_REJECTED",
          severity: "ERROR",
          message: `Packing List "${doc.title}" was REJECTED.`,
          field: "document.status",
          expected: "UPLOADED or VERIFIED",
          actual: doc.status,
        }),
      );
    }
  }

  if (pls.length === 0 && plans.length === 0 && docRows.length === 0) {
    findings.push(
      f({
        rule: "PL_NO_DATA",
        severity: "INFO",
        message: "No packing list / packing plan on file for this trade (missing doc, not an error).",
        field: "document.PACKING_LIST",
        expected: "≥1 packing list row",
        actual: "0 rows",
      }),
    );
  }

  return findings;
}

// ─── Optional 5-provider consensus adjudication ──────────────────────────────

type LiveProvider = "gemini" | "nvidia" | "openrouter" | "huggingface" | "groq";
const LIVE_PROVIDERS: LiveProvider[] = ["gemini", "nvidia", "openrouter", "huggingface", "groq"];

const ADJUDICATOR_SYSTEM_PROMPT =
  "You are a trade-document compliance adjudicator for the SGTX platform. " +
  "A deterministic rule battery flagged one ambiguous WARN finding on a trade document set. " +
  "Decide whether it must be ESCALATE (an error that blocks compliance — a bank or customs would " +
  "reject the document set under trade-finance practice such as UCP 600 / ISM) or MAINTAIN " +
  "(an advisory warning only — a data-quality or follow-up item that does not block). " +
  "Answer with EXACTLY one word: ESCALATE or MAINTAIN. No other text.";

/** Normalize a model's free-text answer to a strict verdict token. */
function normalizeVerdict(text: string): string {
  const t = (text || "").toUpperCase();
  if (t.includes("ESCALATE")) return "ESCALATE";
  if (t.includes("MAINTAIN") || t.includes("KEEP") || t.includes("WARN")) return "MAINTAIN";
  return "";
}

/**
 * Adjudicate WARN findings through the existing 5-provider consensus chain.
 * NEVER fabricates output: the "static" fallback provider is not wired, and a
 * verdict is only applied when ≥2 live models returned a parseable token and
 * the majority token is ESCALATE or MAINTAIN. On any failure the adjudication
 * is skipped gracefully and the caller keeps provider=RULE_BATTERY.
 */
async function adjudicateWarnFindings(
  trade: { ustn: string; tradeValueUsd: number; currency: string; buyerGtid: string; sellerGtid: string; incoterm: string; originCountry: string; destCountry: string },
  findings: DocFinding[],
): Promise<AdjudicationInfo> {
  const warns = findings.filter((x) => x.severity === "WARN");
  const info: AdjudicationInfo = {
    status: "SKIPPED",
    provider: "RULE_BATTERY",
    warnFindingsTotal: warns.length,
    adjudicatedCount: 0,
    verdicts: [],
  };
  if (warns.length === 0) {
    info.reason = "no WARN findings to adjudicate";
    return info;
  }

  const health = getProviderHealth();
  const live = LIVE_PROVIDERS.filter((p) => health[p].keyConfigured);
  if (live.length === 0) {
    info.reason = "no AI provider keys configured — 5-provider consensus chain unavailable (skipped gracefully, RULE_BATTERY only)";
    return info;
  }

  const deadline = Date.now() + ADJUDICATION_BUDGET_MS;
  const targets = warns.slice(0, MAX_ADJUDICATED);
  let processed = 0;

  for (const finding of targets) {
    if (Date.now() > deadline - 3_000) {
      info.verdicts.push({
        rule: finding.rule,
        field: finding.field,
        verdict: "SKIPPED",
        reason: "adjudication time budget exhausted",
      });
      continue;
    }

    const userPrompt = JSON.stringify({
      task: "adjudicate this WARN finding: ESCALATE (make it an ERROR) or MAINTAIN (keep as WARN)",
      trade: {
        ustn: trade.ustn,
        valueUsd: trade.tradeValueUsd,
        currency: trade.currency,
        buyer: trade.buyerGtid,
        seller: trade.sellerGtid,
        incoterm: trade.incoterm,
        originCountry: trade.originCountry,
        destCountry: trade.destCountry,
      },
      finding: {
        rule: finding.rule,
        message: finding.message,
        field: finding.field,
        expected: finding.expected,
        actual: finding.actual,
      },
    });

    const modelFns: Array<() => Promise<ModelResponse>> = live.map((p) => async () => {
      const r = await callProviderByName(p, ADJUDICATOR_SYSTEM_PROMPT, userPrompt, {
        maxTokens: 64,
        temperature: 0.1,
      });
      const token = normalizeVerdict(r.content);
      if (!token) {
        return {
          model: r.model,
          provider: r.provider,
          answer: "",
          latencyMs: r.latency_ms,
          error: "unparseable verdict",
        };
      }
      return { model: r.model, provider: r.provider, answer: token, latencyMs: r.latency_ms };
    });

    try {
      const res = await runConsensusVote(userPrompt, modelFns, "majorityVote");
      const usable =
        res.models_succeeded >= MIN_MODELS_AGREED &&
        (res.answer === "ESCALATE" || res.answer === "MAINTAIN");
      if (!usable) {
        info.verdicts.push({
          rule: finding.rule,
          field: finding.field,
          verdict: "SKIPPED",
          reason: `consensus insufficient (${res.models_succeeded}/${res.models_queried} models returned parseable verdicts)`,
        });
        continue;
      }
      if (res.answer === "ESCALATE") finding.severity = "ERROR";
      finding.adjudicated = {
        provider: "CONSENSUS_CHAIN",
        verdict: res.answer === "ESCALATE" ? "ESCALATE" : "MAINTAIN",
        models_succeeded: res.models_succeeded,
        agreement_pct: res.agreement_pct,
        winner_model: res.winner_model,
      };
      processed++;
      info.verdicts.push({
        rule: finding.rule,
        field: finding.field,
        verdict: res.answer === "ESCALATE" ? "ESCALATE" : "MAINTAIN",
        models_succeeded: res.models_succeeded,
        agreement_pct: res.agreement_pct,
        winner_model: res.winner_model,
        escalated: res.answer === "ESCALATE",
      });
    } catch (e: any) {
      info.verdicts.push({
        rule: finding.rule,
        field: finding.field,
        verdict: "SKIPPED",
        reason: `provider chain error: ${e?.message ?? String(e)}`,
      });
    }
  }

  if (processed > 0) {
    info.status = "RAN";
    info.provider = "CONSENSUS_CHAIN";
    info.adjudicatedCount = processed;
  } else {
    info.reason = info.verdicts.find((v) => v.reason)?.reason ?? "consensus chain produced no usable verdicts";
  }
  return info;
}

// ─── Persistence & aggregation ───────────────────────────────────────────────

function scoreFindings(findings: DocFinding[]): number {
  const penalty = findings.reduce((s, x) => s + SEVERITY_WEIGHT[x.severity], 0);
  return Math.max(0, 100 - penalty);
}

function isCompliant(findings: DocFinding[]): boolean {
  return findings.every((x) => x.severity !== "ERROR");
}

/** Deterministic sequential checkId: DOCCHK-YYYYMMDD-NNN (no randomness). */
async function nextCheckId(): Promise<string> {
  const day = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const prefix = `DOCCHK-${day}-`;
  for (let attempt = 0; attempt < 5; attempt++) {
    const count = await db.documentCheck.count({ where: { checkId: { startsWith: prefix } } });
    const candidate = `${prefix}${String(count + 1 + attempt).padStart(3, "0")}`;
    const existing = await db.documentCheck.findUnique({ where: { checkId: candidate } });
    if (!existing) return candidate;
  }
  return `${prefix}${Date.now().toString().slice(-6)}`;
}

async function docNameFor(docType: DocType, ustn: string): Promise<string> {
  if (docType === "INVOICE") {
    const inv = await db.invoice.findFirst({
      where: { trade: { ustn }, type: "COMMERCIAL" },
      orderBy: { createdAt: "asc" },
      select: { number: true },
    });
    return inv ? `Commercial Invoice ${inv.number}` : "Commercial Invoice";
  }
  if (docType === "BILL_OF_LADING") {
    const ebl = await db.dcsaElectronicBL.findFirst({
      where: { ustn },
      orderBy: { createdAt: "asc" },
      select: { blNumber: true, eblId: true },
    });
    if (ebl) return `eBL ${ebl.blNumber || ebl.eblId}`;
    const doc = await db.document.findFirst({
      where: { trade: { ustn }, type: "BILL_LADING" },
      orderBy: { createdAt: "asc" },
      select: { title: true },
    });
    return doc ? doc.title : "Bill of Lading";
  }
  if (docType === "CERT_OF_ORIGIN") {
    const coo = await db.certificateOfOrigin.findFirst({
      where: { ustn },
      orderBy: { issueDate: "asc" },
      select: { certificateType: true, certificateNumber: true },
    });
    if (coo) return `${coo.certificateType} ${coo.certificateNumber}`;
    const doc = await db.document.findFirst({
      where: { trade: { ustn }, type: "CERTIFICATE_ORIGIN" },
      orderBy: { createdAt: "asc" },
      select: { title: true },
    });
    return doc ? doc.title : "Certificate of Origin";
  }
  const doc = await db.document.findFirst({
    where: { trade: { ustn }, type: "PACKING_LIST" },
    orderBy: { createdAt: "asc" },
    select: { title: true },
  });
  if (doc) return doc.title;
  const pl = await db.packingList.findFirst({
    where: { ustn },
    orderBy: { createdAt: "asc" },
    select: { listId: true },
  });
  return pl?.listId ? `Packing List ${pl.listId}` : "Packing List";
}

/**
 * Run the document compliance battery for one trade — all four doc types, or a
 * single `docType`. Fail-soft per doc type (a crashing check becomes a WARN
 * finding, never a 500). Persists one DocumentCheck row per doc type and
 * returns the full report (findings, per-doc score, aggregate score,
 * compliant flag, adjudication info).
 */
export async function runFullCheck(ustn: string, docType?: DocType): Promise<FullCheckReport> {
  const trade = await requireTrade(ustn);

  const targets: DocType[] = docType ? [docType] : DOC_TYPES;
  const checkFns: Record<DocType, (u: string) => Promise<DocFinding[]>> = {
    INVOICE: checkInvoiceAgainstTrade,
    BILL_OF_LADING: checkBillOfLading,
    CERT_OF_ORIGIN: checkCertificateOfOrigin,
    PACKING_LIST: checkPackingList,
  };

  // 1. Run the deterministic rule battery (fail-soft per doc type).
  const perDoc: { docType: DocType; findings: DocFinding[] }[] = [];
  for (const t of targets) {
    try {
      const findings = await checkFns[t](ustn);
      perDoc.push({ docType: t, findings });
    } catch (e: any) {
      logger.error(`[doc-compliance] ${t} check failed (fail-soft) for ${ustn}`, { error: e?.message });
      perDoc.push({
        docType: t,
        findings: [
          f({
            rule: "CHECK_INTERNAL_ERROR",
            severity: "WARN",
            message: `${DOC_TYPE_LABEL[t]} check could not complete: ${e?.message ?? String(e)}. Other doc types were still checked.`,
            field: null,
            expected: null,
            actual: null,
          }),
        ],
      });
    }
  }

  // 2. Optional consensus adjudication of ambiguous WARN findings.
  const allFindings = perDoc.flatMap((d) => d.findings);
  const adjudication = await adjudicateWarnFindings(
    {
      ustn: trade.ustn,
      tradeValueUsd: trade.tradeValueUsd,
      currency: trade.currency,
      buyerGtid: trade.buyerGtid,
      sellerGtid: trade.sellerGtid,
      incoterm: trade.incoterm,
      originCountry: trade.originCountry,
      destCountry: trade.destCountry,
    },
    allFindings,
  );
  const provider = adjudication.provider;

  // 3. Score, persist, and build the report.
  const results: DocCheckResult[] = [];
  for (const d of perDoc) {
    const checkId = await nextCheckId();
    const score = scoreFindings(d.findings);
    const compliant = isCompliant(d.findings);
    const docName = await docNameFor(d.docType, ustn);
    try {
      await db.documentCheck.create({
        data: {
          checkId,
          ustn,
          docType: d.docType,
          docName,
          findingsJson: JSON.stringify(d.findings),
          compliant,
          score,
          provider,
        },
      });
    } catch (e: any) {
      // Persistence failure must not lose the check result itself.
      logger.error(`[doc-compliance] failed to persist DocumentCheck ${checkId}`, { error: e?.message });
    }
    results.push({
      checkId,
      ustn,
      docType: d.docType,
      docName,
      findings: d.findings,
      score,
      compliant,
      provider,
      checkedAt: new Date().toISOString(),
    });
  }

  const bySeverity: Record<DocSeverity, number> = { ERROR: 0, WARN: 0, INFO: 0 };
  for (const x of allFindings) bySeverity[x.severity]++;
  const aggregateScore = scoreFindings(allFindings);

  return {
    ustn,
    trade: {
      ustn: trade.ustn,
      status: trade.status,
      tradeValueUsd: trade.tradeValueUsd,
      currency: trade.currency,
      buyerGtid: trade.buyerGtid,
      sellerGtid: trade.sellerGtid,
      incoterm: trade.incoterm,
      originCountry: trade.originCountry,
      destCountry: trade.destCountry,
    },
    provider,
    adjudication,
    results,
    aggregate: {
      score: aggregateScore,
      compliant: bySeverity.ERROR === 0,
      findingsTotal: allFindings.length,
      bySeverity,
    },
  };
}

// ─── Query helpers ───────────────────────────────────────────────────────────

function parseFindings(raw: string): DocFinding[] {
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed as DocFinding[];
  } catch {
    // fall through
  }
  return [];
}

function rowToResult(row: {
  checkId: string;
  ustn: string | null;
  docType: string;
  docName: string;
  findingsJson: string;
  compliant: boolean;
  score: number;
  provider: string;
  checkedAt: Date;
}): DocCheckResult {
  return {
    checkId: row.checkId,
    ustn: row.ustn ?? "",
    docType: row.docType as DocType,
    docName: row.docName,
    findings: parseFindings(row.findingsJson),
    score: row.score,
    compliant: row.compliant,
    provider: row.provider as "RULE_BATTERY" | "CONSENSUS_CHAIN",
    checkedAt: row.checkedAt.toISOString(),
  };
}

/** Most recent checks (newest first). limit default 20, clamped 1..100. */
export async function listChecks(limit = 20): Promise<DocCheckResult[]> {
  const take = Math.max(1, Math.min(100, Math.floor(limit) || 20));
  const rows = await db.documentCheck.findMany({
    orderBy: [{ checkedAt: "desc" }, { checkId: "desc" }],
    take,
  });
  return rows.map(rowToResult);
}

/** All persisted checks for one trade (newest first). */
export async function checksForTrade(ustn: string): Promise<DocCheckResult[]> {
  const rows = await db.documentCheck.findMany({
    where: { ustn },
    orderBy: [{ checkedAt: "desc" }, { checkId: "desc" }],
  });
  return rows.map(rowToResult);
}

/** Network-wide document-compliance stats (computed from persisted checks). */
export async function docStats(): Promise<{
  total: number;
  compliant: number;
  nonCompliant: number;
  complianceRate: number;
  avgScore: number;
  distinctTrades: number;
  byProvider: Record<string, number>;
  byDocType: Record<string, { count: number; avgScore: number; compliant: number }>;
  severityTotals: Record<DocSeverity, number>;
  lastCheckedAt: string | null;
}> {
  const total = await db.documentCheck.count();
  if (total === 0) {
    return {
      total: 0,
      compliant: 0,
      nonCompliant: 0,
      complianceRate: 0,
      avgScore: 0,
      distinctTrades: 0,
      byProvider: {},
      byDocType: {},
      severityTotals: { ERROR: 0, WARN: 0, INFO: 0 },
      lastCheckedAt: null,
    };
  }

  const [compliantCount, agg, distinctRows, byProviderRows, byDocTypeRows, lastRow, recentRows] =
    await Promise.all([
      db.documentCheck.count({ where: { compliant: true } }),
      db.documentCheck.aggregate({ _avg: { score: true } }),
      db.documentCheck.findMany({ distinct: ["ustn"], select: { ustn: true } }),
      db.documentCheck.groupBy({ by: ["provider"], _count: { _all: true } }),
      db.documentCheck.groupBy({ by: ["docType"], _count: { _all: true }, _avg: { score: true } }),
      db.documentCheck.findFirst({ orderBy: { checkedAt: "desc" }, select: { checkedAt: true } }),
      db.documentCheck.findMany({ orderBy: { checkedAt: "desc" }, take: 500, select: { findingsJson: true } }),
    ]);

  const severityTotals: Record<DocSeverity, number> = { ERROR: 0, WARN: 0, INFO: 0 };
  for (const row of recentRows) {
    for (const finding of parseFindings(row.findingsJson)) {
      if (finding.severity in severityTotals) severityTotals[finding.severity]++;
    }
  }

  const byProvider: Record<string, number> = {};
  for (const r of byProviderRows) byProvider[r.provider] = r._count._all;

  const byDocType: Record<string, { count: number; avgScore: number; compliant: number }> = {};
  for (const r of byDocTypeRows) {
    byDocType[r.docType] = {
      count: r._count._all,
      avgScore: Math.round((r._avg.score ?? 0) * 10) / 10,
      compliant: 0,
    };
  }

  const compliantByType = await db.documentCheck.groupBy({
    by: ["docType"],
    where: { compliant: true },
    _count: { _all: true },
  });
  for (const r of compliantByType) {
    if (byDocType[r.docType]) byDocType[r.docType].compliant = r._count._all;
  }

  const avgScore = Math.round((agg._avg.score ?? 0) * 10) / 10;
  return {
    total,
    compliant: compliantCount,
    nonCompliant: total - compliantCount,
    complianceRate: Math.round((compliantCount / total) * 1000) / 10,
    avgScore,
    distinctTrades: distinctRows.filter((r) => r.ustn).length,
    byProvider,
    byDocType,
    severityTotals,
    lastCheckedAt: lastRow ? fmtDate(lastRow.checkedAt) : null,
  };
}

/** Normalize user-supplied docType aliases to canonical DocType values. */
export function normalizeDocType(input: unknown): DocType {
  const raw = String(input ?? "").trim().toUpperCase().replace(/[\s-]+/g, "_");
  if (!raw) throw new Error("Invalid docType: empty");
  const alias: Record<string, DocType> = {
    INVOICE: "INVOICE",
    COMMERCIAL_INVOICE: "INVOICE",
    CI: "INVOICE",
    BILL_OF_LADING: "BILL_OF_LADING",
    BL: "BILL_OF_LADING",
    B_L: "BILL_OF_LADING",
    EBL: "BILL_OF_LADING",
    BILL_LADING: "BILL_OF_LADING",
    CERT_OF_ORIGIN: "CERT_OF_ORIGIN",
    CERTIFICATE_OF_ORIGIN: "CERT_OF_ORIGIN",
    COO: "CERT_OF_ORIGIN",
    CERTIFICATE_ORIGIN: "CERT_OF_ORIGIN",
    PACKING_LIST: "PACKING_LIST",
    PL: "PACKING_LIST",
    PACKING: "PACKING_LIST",
  };
  const mapped = alias[raw];
  if (!mapped) throw new Error(`Invalid docType: ${String(input)} (expected INVOICE | BILL_OF_LADING | CERT_OF_ORIGIN | PACKING_LIST)`);
  return mapped;
}
