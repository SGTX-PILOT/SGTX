// ═══════════════════════════════════════════════════════════════════════════
// SGTX — ESG Carbon Ledger (2026-11-18 innovation cycle)
// ═══════════════════════════════════════════════════════════════════════════
//
// Research basis: R4 codebase gap map — the platform ALREADY computes a
// defensible per-shipment carbon footprint (SGTX-CARBON-2.0: ISO 14083 /
// GLEC-aligned transport factors + CBAM embedded emissions, EU Reg
// 2023/956 Annex I goods) via calculateCarbonFootprint() — but the result
// was response-only: never persisted, never surfaced, ZERO UI consumers.
// This module is the light-up: persist per-trade ledger entries and
// aggregate network-level ESG stats for the trader/ship portals.
//
// No new emission factors are invented — the canonical model in
// src/lib/sgtx/documents/carbon-footprint.ts remains the single source of
// truth. This layer only persists + aggregates.
// ═══════════════════════════════════════════════════════════════════════════

import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";
import { calculateCarbonFootprint } from "@/lib/sgtx/documents/carbon-footprint";

// ============ Compute + persist ============

const COMPUTABLE_STATUSES = new Set([
  "CONTRACT_SIGNED",
  "IN_EXECUTION",
  "DELIVERED",
  "SETTLED",
]);

export interface CarbonEntryResult {
  ustn: string;
  transportKg: number;
  productionKg: number;
  cbamApplicable: boolean;
  cbamGood: string | null;
  persisted: boolean;
}

/** Compute + persist the carbon ledger entry for one trade (idempotent upsert). */
export async function computeTradeCarbonEntry(ustn: string): Promise<CarbonEntryResult | null> {
  const trade = await db.trade.findUnique({
    where: { ustn },
    select: {
      id: true, ustn: true, status: true, transportMode: true,
      originCountry: true, destCountry: true, grossWeightKg: true,
      coldChain: true, commodityHs: true,
    },
  });
  if (!trade) return null;
  if (!COMPUTABLE_STATUSES.has(trade.status)) return null;
  if (!trade.grossWeightKg || trade.grossWeightKg <= 0) return null;

  const result = calculateCarbonFootprint({
    ustn: trade.ustn,
    transportMode: (trade.transportMode || "OCEAN").toUpperCase(),
    originCountry: (trade.originCountry || "EG").toUpperCase(),
    destCountry: (trade.destCountry || "DE").toUpperCase(),
    grossWeightKg: trade.grossWeightKg,
    coldChain: trade.coldChain === true,
    hsCode: trade.commodityHs || undefined,
  });

  try {
    await db.carbonLedgerEntry.upsert({
      where: { ustn: trade.ustn },
      update: {
        tradeId: trade.id,
        transportMode: (trade.transportMode || "OCEAN").toUpperCase(),
        originCountry: (trade.originCountry || "EG").toUpperCase(),
        destCountry: (trade.destCountry || "DE").toUpperCase(),
        scope1Kg: result.scope1,
        scope2Kg: result.scope2,
        scope3Kg: result.scope3,
        transportKg: result.total,
        productionKg: result.productionEmissionsKg,
        cbamApplicable: result.cbamApplicable,
        cbamGood: result.cbamGood || null,
        computedAt: new Date(),
      },
      create: {
        ustn: trade.ustn,
        tradeId: trade.id,
        transportMode: (trade.transportMode || "OCEAN").toUpperCase(),
        originCountry: (trade.originCountry || "EG").toUpperCase(),
        destCountry: (trade.destCountry || "DE").toUpperCase(),
        distanceKm: distanceUsedKm(trade.originCountry, trade.destCountry),
        weightTons: trade.grossWeightKg / 1000,
        scope1Kg: result.scope1,
        scope2Kg: result.scope2,
        scope3Kg: result.scope3,
        transportKg: result.total,
        productionKg: result.productionEmissionsKg,
        cbamApplicable: result.cbamApplicable,
        cbamGood: result.cbamGood || null,
      },
    });
  } catch (err: any) {
    logger.warn("[esg] carbon ledger upsert failed", { ustn, error: err?.message });
    return {
      ustn: trade.ustn,
      transportKg: result.total,
      productionKg: result.productionEmissionsKg,
      cbamApplicable: result.cbamApplicable,
      cbamGood: result.cbamGood ?? null,
      persisted: false,
    };
  }

  return {
    ustn: trade.ustn,
    transportKg: result.total,
    productionKg: result.productionEmissionsKg,
    cbamApplicable: result.cbamApplicable,
    cbamGood: result.cbamGood ?? null,
    persisted: true,
  };
}

/** Mirror of the canonical model's route-distance resolution (for the ledger row). */
function distanceUsedKm(origin: string | null, dest: string | null): number {
  const ROUTE_DISTANCES: Record<string, number> = {
    "EG-DE": 2900, "EG-IT": 2500, "EG-SA": 1800, "EG-AE": 2800,
    // Egypt ↔ EU corridor counterpart lanes (aligned with ai/carbon DISTANCE_KM)
    "EG-PL": 2900, "EG-GR": 900, "EG-FR": 3200, "EG-ES": 3000,
    "EG-NL": 3200, "EG-GB": 3500,
    "VN-DE": 9500, "VN-US": 11500, "US-CN": 10500, "DE-US": 7500,
    "EG-JP": 9500, "EG-US": 8500,
  };
  const key = `${(origin || "").toUpperCase()}-${(dest || "").toUpperCase()}`;
  return ROUTE_DISTANCES[key] || 5000;
}

/** Compute + persist entries for every computable trade (bounded at 500). */
export async function computeAllTradeCarbon(): Promise<{
  computed: number;
  persisted: number;
  skipped: number;
}> {
  const trades = await db.trade.findMany({
    where: { status: { in: [...COMPUTABLE_STATUSES] } },
    select: { ustn: true },
    take: 500,
  });
  let computed = 0;
  let persisted = 0;
  let skipped = 0;
  for (const t of trades) {
    const r = await computeTradeCarbonEntry(t.ustn);
    if (!r) {
      skipped += 1;
      continue;
    }
    computed += 1;
    if (r.persisted) persisted += 1;
  }
  return { computed, persisted, skipped };
}

// ============ Aggregates ============

export interface EsgLedgerView {
  totals: {
    trades: number;
    totalTransportKg: number;
    totalProductionKg: number;
    totalScope1Kg: number;
    totalScope2Kg: number;
    totalScope3Kg: number;
    cbamTrades: number;
    tonnesShipped: number;
    kgPerTonneShipped: number;
  };
  byMode: { mode: string; trades: number; transportKg: number }[];
  entries: {
    ustn: string;
    transportMode: string;
    originCountry: string;
    destCountry: string;
    weightTons: number;
    transportKg: number;
    productionKg: number;
    cbamApplicable: boolean;
    cbamGood: string | null;
    methodology: string;
    computedAt: string;
  }[];
}

/** Network-level ESG ledger view (aggregates + top entries). */
export async function getEsgLedger(): Promise<EsgLedgerView> {
  const entries = await db.carbonLedgerEntry.findMany({
    orderBy: { transportKg: "desc" },
    take: 100,
  });

  const totalsRow = await db.carbonLedgerEntry.aggregate({
    _count: { ustn: true },
    _sum: {
      transportKg: true, productionKg: true,
      scope1Kg: true, scope2Kg: true, scope3Kg: true, weightTons: true,
    },
  });

  const cbamCount = await db.carbonLedgerEntry.count({
    where: { cbamApplicable: true },
  });

  const modeGroups = new Map<string, { trades: number; transportKg: number }>();
  for (const e of entries) {
    const g = modeGroups.get(e.transportMode) || { trades: 0, transportKg: 0 };
    g.trades += 1;
    g.transportKg += e.transportKg;
    modeGroups.set(e.transportMode, g);
  }

  const totalTransportKg = totalsRow._sum.transportKg || 0;
  const tonnesShipped = totalsRow._sum.weightTons || 0;

  return {
    totals: {
      trades: totalsRow._count.ustn,
      totalTransportKg,
      totalProductionKg: totalsRow._sum.productionKg || 0,
      totalScope1Kg: totalsRow._sum.scope1Kg || 0,
      totalScope2Kg: totalsRow._sum.scope2Kg || 0,
      totalScope3Kg: totalsRow._sum.scope3Kg || 0,
      cbamTrades: cbamCount,
      tonnesShipped,
      kgPerTonneShipped:
        tonnesShipped > 0 ? Math.round((totalTransportKg / tonnesShipped) * 100) / 100 : 0,
    },
    byMode: [...modeGroups.entries()]
      .map(([mode, g]) => ({ mode, ...g }))
      .sort((a, b) => b.transportKg - a.transportKg),
    entries: entries.map((e) => ({
      ustn: e.ustn,
      transportMode: e.transportMode,
      originCountry: e.originCountry,
      destCountry: e.destCountry,
      weightTons: e.weightTons,
      transportKg: e.transportKg,
      productionKg: e.productionKg,
      cbamApplicable: e.cbamApplicable,
      cbamGood: e.cbamGood,
      methodology: e.methodology,
      computedAt: e.computedAt.toISOString(),
    })),
  };
}
