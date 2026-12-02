// ═══════════════════════════════════════════════════════════════════════════
// SGTX — Trade Fraud Radar (deterministic graph analytics, 2026-11-18)
// ═══════════════════════════════════════════════════════════════════════════
//
// Research basis: R2 (graph-based fraud detection ranked 8/10 — cycles,
// near-duplicate invoices, phantom shipments) + R1 (TBML detection is the
// hottest bank-side AI feature). R4 found ShipmentRiskAssessment scoring is
// Math.random()-based simulation — this engine is its deterministic
// replacement surface (network-level, persisted, explainable).
//
// Every finding is computed from REAL Prisma rows with ZERO randomness:
//
//   CIRCULAR_TRADE        — 2-cycles and 3-cycles in the buyer→seller trade
//                           graph (A buys from B while B buys from A; or
//                           A→B→C→A). Classic TBML vehicle for value
//                           transfer across borders.
//   DUAL_INVOICE          — near-duplicate COMMERCIAL invoice amounts
//                           (≤2% variance) between the same payer/payee
//                           pair with different invoice numbers.
//   VALUE_MISMATCH        — commercial invoices total deviates ≥50% from
//                           the trade's declared value (over/under-invoicing).
//   PHANTOM_CORROBORATION — in-execution trades whose shipments departed
//                           with ZERO customs declarations and ZERO completed
//                           QC inspections — no third-portal corroboration
//                           that the goods exist.
//   VELOCITY_ANOMALY      — buyer trade-creation velocity over the last 30
//                           days exceeding max(5, 2× network mean).
//
// Risk score: deterministic severity points (HIGH=25, MEDIUM=10, LOW=5),
// capped at 100. Scans persist to FraudRadarScan/FraudRadarFinding so the
// GOV/Bank/Admin portals get a full audit trail of every scan.
// ═══════════════════════════════════════════════════════════════════════════

import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";
import { randomUUID } from "crypto";

// ============ Types ============

export type FraudPattern =
  | "CIRCULAR_TRADE"
  | "DUAL_INVOICE"
  | "VALUE_MISMATCH"
  | "PHANTOM_CORROBORATION"
  | "VELOCITY_ANOMALY";

export type Severity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export interface FraudFinding {
  pattern: FraudPattern;
  severity: Severity;
  ustn?: string | null;
  subjectGtid?: string | null;
  detail: string;
  riskPoints: number;
}

export interface FraudScanResult {
  scanId: string;
  ranAt: string;
  riskScore: number; // 0 (clean) → 100 (worst)
  findingsCount: number;
  tradesScanned: number;
  tenantsScanned: number;
  findings: FraudFinding[];
}

const SEVERITY_POINTS: Record<Severity, number> = {
  LOW: 5,
  MEDIUM: 10,
  HIGH: 25,
  CRITICAL: 40,
};

// ============ Scan ============

export async function runFraudRadarScan(): Promise<FraudScanResult> {
  // ── Load the network graph (all real rows, bounded selects) ──
  const trades = await db.trade.findMany({
    select: {
      id: true, ustn: true, buyerGtid: true, sellerGtid: true,
      status: true, tradeValueUsd: true, createdAt: true,
    },
  });
  const tenantRows = await db.tenant.findMany({
    select: { gtid: true, legalName: true, type: true },
  });
  const tenantNames = new Map(tenantRows.map((t) => [t.gtid, t.legalName]));
  const commercialInvoices = await db.invoice.findMany({
    where: { type: "COMMERCIAL" },
    select: {
      id: true, number: true, amountUsd: true,
      payerGtid: true, payeeGtid: true, tradeId: true,
    },
  });
  const declarations = await db.customsDeclaration.findMany({
    select: { tradeId: true, status: true },
  });
  const qcInspections = await db.qcInspection.findMany({
    select: { tradeId: true, status: true, result: true },
  });
  const shipments = await db.shipment.findMany({
    select: { tradeId: true, status: true },
  });

  const tradesWithDeclaration = new Set(declarations.map((d) => d.tradeId));
  const tradesWithCompletedQc = new Set(
    qcInspections.filter((q) => q.status === "COMPLETED").map((q) => q.tradeId),
  );
  const tradesWithDepartedShipment = new Set(
    shipments
      .filter((s) => ["DEPARTED", "IN_TRANSIT", "ARRIVED", "RELEASED", "DELIVERED"].includes(s.status))
      .map((s) => s.tradeId),
  );

  const findings: FraudFinding[] = [];

  // ── 1) CIRCULAR_TRADE — 2-cycles and 3-cycles in the buyer→seller graph ──
  const edges = new Map<string, Set<string>>();
  for (const t of trades) {
    if (!t.buyerGtid || !t.sellerGtid || t.buyerGtid === t.sellerGtid) continue;
    if (!edges.has(t.buyerGtid)) edges.set(t.buyerGtid, new Set());
    edges.get(t.buyerGtid)!.add(t.sellerGtid);
  }
  const pairSeen = new Set<string>();
  for (const [a, outSet] of edges) {
    for (const b of outSet) {
      // 2-cycle: A→B and B→A
      if (edges.get(b)?.has(a)) {
        const pairKey = [a, b].sort().join("|");
        if (!pairSeen.has(pairKey)) {
          pairSeen.add(pairKey);
          findings.push({
            pattern: "CIRCULAR_TRADE",
            severity: "HIGH",
            subjectGtid: a,
            detail: `2-cycle: ${tenantNames.get(a) || a} buys from ${tenantNames.get(b) || b} while ${tenantNames.get(b) || b} buys from ${tenantNames.get(a) || a} — circular trading is a classic TBML value-transfer vehicle.`,
            riskPoints: SEVERITY_POINTS.HIGH,
          });
        }
      }
      // 3-cycle: A→B→C→A
      for (const c of edges.get(b) || []) {
        if (c !== a && c !== b && edges.get(c)?.has(a)) {
          const cycleKey = [a, b, c].sort().join("|");
          if (!pairSeen.has(cycleKey)) {
            pairSeen.add(cycleKey);
            findings.push({
              pattern: "CIRCULAR_TRADE",
              severity: "MEDIUM",
              subjectGtid: a,
              detail: `3-cycle: ${tenantNames.get(a) || a} → ${tenantNames.get(b) || b} → ${tenantNames.get(c) || c} → ${tenantNames.get(a) || a} — circular trade chain detected.`,
              riskPoints: SEVERITY_POINTS.MEDIUM,
            });
          }
        }
      }
    }
  }

  // ── 2) DUAL_INVOICE — near-duplicate amounts between same payer/payee ──
  const byPair = new Map<string, typeof commercialInvoices>();
  for (const inv of commercialInvoices) {
    if (!inv.payerGtid || !inv.payeeGtid) continue;
    const key = `${inv.payerGtid}→${inv.payeeGtid}`;
    if (!byPair.has(key)) byPair.set(key, []);
    byPair.get(key)!.push(inv);
  }
  for (const [pairKey, invoices] of byPair) {
    if (invoices.length < 2) continue;
    const sorted = [...invoices].sort((x, y) => x.amountUsd - y.amountUsd);
    for (let i = 0; i < sorted.length - 1; i++) {
      const a = sorted[i];
      const b = sorted[i + 1];
      const numbers = new Set([a.number, b.number]);
      if (numbers.size === 2 && a.amountUsd > 0) {
        const relDiff = Math.abs(b.amountUsd - a.amountUsd) / Math.max(a.amountUsd, b.amountUsd);
        if (relDiff <= 0.02) {
          const [payer, payee] = pairKey.split("→");
          findings.push({
            pattern: "DUAL_INVOICE",
            severity: "MEDIUM",
            subjectGtid: payer,
            detail: `Near-duplicate commercial invoices ${a.number} (${a.amountUsd.toLocaleString()} USD) and ${b.number} (${b.amountUsd.toLocaleString()} USD) between ${tenantNames.get(payer) || payer} and ${tenantNames.get(payee) || payee} — variance ${(relDiff * 100).toFixed(2)}% (≤2%). Possible dual invoicing.`,
            riskPoints: SEVERITY_POINTS.MEDIUM,
          });
          break; // one finding per payer/payee pair
        }
      }
    }
  }

  // ── 3) VALUE_MISMATCH — invoice total vs declared trade value ──
  const invoicesByTrade = new Map<string, { total: number; count: number }>();
  for (const inv of commercialInvoices) {
    if (!inv.tradeId) continue;
    const agg = invoicesByTrade.get(inv.tradeId) || { total: 0, count: 0 };
    agg.total += inv.amountUsd;
    agg.count += 1;
    invoicesByTrade.set(inv.tradeId, agg);
  }
  for (const t of trades) {
    const agg = invoicesByTrade.get(t.id);
    if (!agg || agg.count === 0 || !t.tradeValueUsd || t.tradeValueUsd <= 0) continue;
    const ratio = agg.total / t.tradeValueUsd;
    if (ratio >= 1.5 || ratio <= 0.5) {
      findings.push({
        pattern: "VALUE_MISMATCH",
        severity: "HIGH",
        ustn: t.ustn,
        subjectGtid: t.buyerGtid,
        detail: `USTN ${t.ustn}: commercial invoices total ${agg.total.toLocaleString()} USD vs declared trade value ${t.tradeValueUsd.toLocaleString()} USD (ratio ${ratio.toFixed(2)}×) — ${ratio > 1 ? "over" : "under"}-invoicing beyond the 50% tolerance band.`,
        riskPoints: SEVERITY_POINTS.HIGH,
      });
    }
  }

  // ── 4) PHANTOM_CORROBORATION — departed goods with zero third-party proof ──
  for (const t of trades) {
    if (t.status !== "IN_EXECUTION") continue;
    const departed = tradesWithDepartedShipment.has(t.id);
    if (!departed) continue;
    const hasDeclaration = tradesWithDeclaration.has(t.id);
    const hasCompletedQc = tradesWithCompletedQc.has(t.id);
    if (!hasDeclaration && !hasCompletedQc) {
      findings.push({
        pattern: "PHANTOM_CORROBORATION",
        severity: "MEDIUM",
        ustn: t.ustn,
        subjectGtid: t.buyerGtid,
        detail: `USTN ${t.ustn}: shipments departed with ZERO customs declarations and ZERO completed QC inspections — no third-portal corroboration that the goods exist.`,
        riskPoints: SEVERITY_POINTS.MEDIUM,
      });
    }
  }

  // ── 5) VELOCITY_ANOMALY — buyer trade-creation velocity ──
  const since30d = new Date(Date.now() - 30 * 24 * 3600 * 1000);
  const buyerCounts = new Map<string, number>();
  for (const t of trades) {
    if (t.createdAt >= since30d) {
      buyerCounts.set(t.buyerGtid, (buyerCounts.get(t.buyerGtid) || 0) + 1);
    }
  }
  const activeBuyers = [...buyerCounts.values()];
  const meanVelocity =
    activeBuyers.length === 0
      ? 0
      : activeBuyers.reduce((a, b) => a + b, 0) / activeBuyers.length;
  for (const [buyerGtid, count] of buyerCounts) {
    const threshold = Math.max(5, Math.ceil(meanVelocity * 2));
    if (count > threshold) {
      findings.push({
        pattern: "VELOCITY_ANOMALY",
        severity: count > threshold * 2 ? "HIGH" : "LOW",
        subjectGtid: buyerGtid,
        detail: `${tenantNames.get(buyerGtid) || buyerGtid} created ${count} trades in the last 30 days vs network mean ${meanVelocity.toFixed(1)} (threshold ${threshold}) — structuring/velocity anomaly.`,
        riskPoints: count > threshold * 2 ? SEVERITY_POINTS.HIGH : SEVERITY_POINTS.LOW,
      });
    }
  }

  // ── Deterministic risk score (no randomness anywhere) ──
  const riskScore = Math.min(
    100,
    findings.reduce((sum, f) => sum + f.riskPoints, 0),
  );

  const scanId = `FRS-${new Date().toISOString().replace(/[-:.TZ]/g, "").slice(0, 14)}-${randomUUID().slice(0, 8).toUpperCase()}`;
  const ranAt = new Date();

  // ── Persist the scan (audit trail for gov/bank/admin portals) ──
  try {
    await db.fraudRadarScan.create({
      data: {
        scanId,
        riskScore,
        findingsCount: findings.length,
        tradesScanned: trades.length,
        tenantsScanned: tenantRows.length,
        ranAt,
      },
    });
    if (findings.length > 0) {
      await db.fraudRadarFinding.createMany({
        data: findings.map((f) => ({
          scanId,
          pattern: f.pattern,
          severity: f.severity,
          ustn: f.ustn || null,
          subjectGtid: f.subjectGtid || null,
          detail: f.detail,
          riskPoints: f.riskPoints,
          detectedAt: ranAt,
        })),
      });
    }
  } catch (err: any) {
    logger.warn("[fraud-radar] scan persistence failed (findings still returned)", {
      error: err?.message,
    });
  }

  return {
    scanId,
    ranAt: ranAt.toISOString(),
    riskScore,
    findingsCount: findings.length,
    tradesScanned: trades.length,
    tenantsScanned: tenantRows.length,
    findings,
  };
}

// ============ Latest scan retrieval ============

export async function getLatestFraudRadar(): Promise<{
  scan: {
    scanId: string;
    riskScore: number;
    findingsCount: number;
    tradesScanned: number;
    tenantsScanned: number;
    ranAt: string;
  } | null;
  findings: FraudFinding[];
}> {
  const scan = await db.fraudRadarScan.findFirst({
    orderBy: { ranAt: "desc" },
  });
  if (!scan) return { scan: null, findings: [] };
  const rows = await db.fraudRadarFinding.findMany({
    where: { scanId: scan.scanId },
    orderBy: { riskPoints: "desc" },
  });
  return {
    scan: {
      scanId: scan.scanId,
      riskScore: scan.riskScore,
      findingsCount: scan.findingsCount,
      tradesScanned: scan.tradesScanned,
      tenantsScanned: scan.tenantsScanned,
      ranAt: scan.ranAt.toISOString(),
    },
    findings: rows.map((r) => ({
      pattern: r.pattern as FraudPattern,
      severity: r.severity as Severity,
      ustn: r.ustn,
      subjectGtid: r.subjectGtid,
      detail: r.detail,
      riskPoints: r.riskPoints,
    })),
  };
}
