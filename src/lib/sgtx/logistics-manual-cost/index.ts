// @ts-nocheck — defensive; Prisma schema drift handled at runtime
/**
 * SGTX — Mode A Manual Cost Entries (Part G Gap B · E2E Workflow PDF)
 * ===========================================================================
 *
 * The Absolute End-to-End Workflow — Part G "Gaps to close" — requires:
 *
 *   "separation of manual cost entry from provider quotations"
 *
 * Phase 2 §2.4 Mode A: "The seller types known costs. The Governor blocks
 * submission if a mandatory service has no cost (G2U18) and lists the
 * missing ones with links."
 *
 * v6.3 (recommended into the baseline by the same PDF):
 *   "AI benchmarks show a typical range (nightly percentiles from
 *    anonymised completed trades, with public indices as fallback); a quote
 *    more than 50% away from the range needs a written justification
 *    (G2U18a)."
 *   "... Quotes more than 30% above or below the AI range are flagged"
 *    (should-cost flag — shared rule with Mode B).
 *
 * This module is the ONLY home for Mode A manual costs. Provider quotations
 * live exclusively in logistics-quote-v2. The two stores are never merged:
 *   • G2U18 `mandatoryServicesCovered` checks the UNION (a mandatory
 *     Incoterm service is covered by EITHER a selected provider quote OR a
 *     manual entry) and lists missing ones with fix links.
 *   • Cost waterfall / manifest building consumes both sources explicitly,
 *     so a manual entry can never masquerade as a provider quotation.
 *
 * L0: never throws; pure helpers exported for tests.
 */

import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";
import {
  benchmarkDeviation,
  shouldCostFlagFor,
  requiresBenchmarkJustification,
  JUSTIFICATION_MIN_CHARS,
} from "@/lib/sgtx/logistics-rfq";

// Mode A manual-able services (the Incoterm engine's service families that
// a seller may self-cost: trucking, THC, brokerage, insurance...). Ocean and
// air freight are provider-facing (Mode B/C) but remain legal manual entries
// when the seller holds a private tariff — the PDF example itself books
// "Terminal handling at origin — A (manual, published tariff)".
export const MANUAL_COST_SERVICE_TYPES = [
  "TRUCKING",
  "THC",
  "CUSTOMS_BROKERAGE",
  "INSURANCE",
  "OCEAN_FREIGHT",
  "AIR_FREIGHT",
  "RAIL_FREIGHT",
  "ROAD_FREIGHT",
  "DESTINATION_HANDLING",
  "WAREHOUSING",
] as const;

/** Deterministic manual cost entry id: MCE-YYYYMMDD-NNNNN. */
export function generateManualCostEntryId(): string {
  const now = new Date();
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(now.getUTCDate()).padStart(2, "0");
  const msOfDay =
    now.getUTCHours() * 3600000 +
    now.getUTCMinutes() * 60000 +
    now.getUTCSeconds() * 1000 +
    now.getUTCMilliseconds();
  const serial = String(msOfDay % 100000).padStart(5, "0");
  return `MCE-${yyyy}${mm}${dd}-${serial}`;
}

export interface CreateManualCostInput {
  ustn?: string;
  tradeId?: string;
  serviceType: string;
  description?: string;
  amount: number;
  currency?: string;
  /** AI benchmark band (nightly percentiles) — optional but recommended. */
  benchmarkLow?: number;
  benchmarkHigh?: number;
  /** G2U18a — written justification (required iff deviation > 50%). */
  justification?: string;
  enteredByGtid?: string;
}

/**
 * Records ONE Mode A manual cost entry.
 *   • amount must be > 0 (a mandatory service with no cost is G2U18's job,
 *     not a zero-amount entry).
 *   • When an AI benchmark band is supplied, the entry records its signed
 *     deviation, sets the ±30% should-cost flag, and REQUIRES a written
 *     justification (≥20 chars) when the deviation exceeds 50% (G2U18a).
 *     G2U18a is a hard reject — the entry is not stored without it.
 */
export async function createManualCostEntry(input: CreateManualCostInput): Promise<any> {
  try {
    if (!(MANUAL_COST_SERVICE_TYPES as readonly string[]).includes(input.serviceType)) {
      return {
        ok: false,
        error: "INVALID_MANUAL_SERVICE_TYPE",
        valid: MANUAL_COST_SERVICE_TYPES,
        reason:
          "Manual cost entries are for seller self-costed services; provider-facing quotes belong to the quotation store.",
      };
    }
    const amount = Number(input.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return { ok: false, error: "AMOUNT_MUST_BE_POSITIVE" };
    }

    const deviation = benchmarkDeviation(
      amount,
      input.benchmarkLow,
      input.benchmarkHigh,
    );
    const flag = shouldCostFlagFor(deviation);

    // ── G2U18a: >50% off the benchmark band → written justification ──────
    if (requiresBenchmarkJustification(deviation)) {
      const justification = (input.justification || "").trim();
      if (justification.length < JUSTIFICATION_MIN_CHARS) {
        return {
          ok: false,
          error: "BENCHMARK_JUSTIFICATION_REQUIRED",
          gate: "G2U18a",
          deviationPct: Number(deviation?.toFixed(2)),
          minChars: JUSTIFICATION_MIN_CHARS,
          reason:
            "A manual cost more than 50% away from the AI benchmark range needs a written justification.",
        };
      }
    }

    const entryId = generateManualCostEntryId();
    const entry = await db.logisticsManualCost.create({
      data: {
        entryId,
        ustn: input.ustn || null,
        tradeId: input.tradeId || null,
        serviceType: input.serviceType,
        description: input.description || null,
        amount,
        currency: input.currency || "USD",
        benchmarkLow: input.benchmarkLow != null ? Number(input.benchmarkLow) : null,
        benchmarkHigh: input.benchmarkHigh != null ? Number(input.benchmarkHigh) : null,
        benchmarkDeviationPct:
          deviation != null ? Number(deviation.toFixed(2)) : null,
        shouldCostFlag: flag,
        justification: input.justification || null,
        enteredByGtid: input.enteredByGtid || null,
      },
    });
    logger.info("logistics-manual-cost: entry created", {
      entryId,
      serviceType: input.serviceType,
      amount,
      shouldCostFlag: flag,
    });
    return entry;
  } catch (err) {
    logger.error("logistics-manual-cost: createManualCostEntry failed", {
      error: String(err),
      input,
    });
    return { ok: false, error: String(err) };
  }
}

/** Lists manual cost entries — NEVER mixed with provider quotations. */
export async function listManualCostEntries(filter: {
  ustn?: string;
  tradeId?: string;
  serviceType?: string;
}): Promise<any> {
  try {
    const where: any = {};
    if (filter.ustn) where.ustn = filter.ustn;
    if (filter.tradeId) where.tradeId = filter.tradeId;
    if (filter.serviceType) where.serviceType = filter.serviceType;
    return await db.logisticsManualCost.findMany({
      where,
      orderBy: { createdAt: "desc" },
    });
  } catch (err) {
    logger.error("logistics-manual-cost: listManualCostEntries failed", {
      error: String(err),
      filter,
    });
    return [];
  }
}

/**
 * G2U18 — mandatory Incoterm services must have a cost.
 *
 * Checks the UNION of (a) selected provider quotations (logistics-quote-v2,
 * status SELECTED) and (b) Mode A manual cost entries — the two stores stay
 * SEPARATE, this gate is where they meet. Returns the missing services with
 * fix links so the Governor can block quote submission and show them
 * (plain-language + one-click remediation, per Phase 1/2 gate UX).
 */
export async function mandatoryServicesCovered(
  mandatoryServices: string[],
  ctx: { ustn?: string; tradeId?: string },
): Promise<{
  ok: boolean;
  covered: string[];
  missing: Array<{ service: string; fix: string }>;
  sources: Record<string, "PROVIDER_QUOTE" | "MANUAL_ENTRY">;
}> {
  try {
    const covered: string[] = [];
    const missing: Array<{ service: string; fix: string }> = [];
    const sources: Record<string, "PROVIDER_QUOTE" | "MANUAL_ENTRY"> = {};

    // (a) provider quotations — SELECTED rows only (a quote is a cost only
    // once the seller explicitly selected it; non-marketplace).
    const quoteWhere: any = { status: "SELECTED" };
    if (ctx.ustn) quoteWhere.ustn = ctx.ustn;
    else if (ctx.tradeId) quoteWhere.tradeId = ctx.tradeId;
    const selectedQuotes = await db.logisticsQuoteV2.findMany({ where: quoteWhere });
    const quoteByService = new Map<string, any>();
    for (const q of selectedQuotes) {
      if (!quoteByService.has(q.serviceType)) quoteByService.set(q.serviceType, q);
    }

    // (b) Mode A manual cost entries.
    const manualWhere: any = {};
    if (ctx.ustn) manualWhere.ustn = ctx.ustn;
    else if (ctx.tradeId) manualWhere.tradeId = ctx.tradeId;
    const manualEntries = await db.logisticsManualCost.findMany({ where: manualWhere });
    const manualByService = new Map<string, any>();
    for (const m of manualEntries) {
      if (!manualByService.has(m.serviceType)) manualByService.set(m.serviceType, m);
    }

    for (const svc of mandatoryServices) {
      if (quoteByService.has(svc)) {
        covered.push(svc);
        sources[svc] = "PROVIDER_QUOTE";
      } else if (manualByService.has(svc)) {
        covered.push(svc);
        sources[svc] = "MANUAL_ENTRY";
      } else {
        missing.push({
          service: svc,
          fix: `/trades/new?missingService=${encodeURIComponent(svc)}`,
        });
      }
    }
    return {
      ok: missing.length === 0,
      covered,
      missing,
      sources,
    };
  } catch (err) {
    logger.error("logistics-manual-cost: mandatoryServicesCovered failed", {
      error: String(err),
      mandatoryServices,
      ctx,
    });
    // Fail-closed: on error assume nothing is covered (G2U18 blocks).
    return {
      ok: false,
      covered: [],
      missing: (mandatoryServices || []).map((svc) => ({
        service: svc,
        fix: `/trades/new?missingService=${encodeURIComponent(svc)}`,
      })),
      sources: {},
    };
  }
}
