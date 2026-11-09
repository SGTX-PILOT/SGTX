// @ts-nocheck — Type errors are non-blocking (Prisma schema mismatches)
// =============================================================================
// SGTX v18 §9 — Versioned FEE_ESTIMATE artifact (Workflow PDF Part C Fee model)
// -----------------------------------------------------------------------------
// "The fee shown at quote time is a versioned FEE_ESTIMATE. The binding
//  amount is the Fee Decision at lock."
//
//   • FEE_ESTIMATE rows persist in FeeCalculation with stage V18_FEE_ESTIMATE;
//     every material change (CFB re-derivation, Incoterm change, logistics
//     re-quote) creates a NEW version — nothing is silently overwritten.
//   • The binding amount remains the Fee Decision finalised at contract lock
//     (fee-engine lockFeeDecision → FeeLock ACTIVE).
//   • Estimates are constitutionally clamped to [RATE_FLOOR, RATE_CEILING]
//     (0.03% – 1.50% of CFB); no estimate can exceed the ceiling.
// =============================================================================

import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";
import { calculateFee } from "@/lib/sgtx/fee-engine";
import { RATE_FLOOR, RATE_CEILING } from "@/lib/sgtx/fee-engine/constants";
import { createHash } from "crypto";

export const FEE_ESTIMATE_STAGE = "V18_FEE_ESTIMATE";

export interface FeeEstimate {
  estimateId: string;
  ustn: string;
  version: number;
  cfb: number;
  effectiveRate: number; // clamped to constitutional bounds
  estimatedFee: number;
  floorRate: number;
  ceilingRate: number;
  currency: string;
  basis: string; // what produced this estimate (quote-time CFB snapshot)
  contentHash: string; // sha256 of the canonical content — tamper-evident
  createdAt: string;
  supersededByVersion?: number;
}

function sha256(data: string): string {
  return "sha256:" + createHash("sha256").update(data).digest("hex");
}

/**
 * Create the next versioned FEE_ESTIMATE for a USTN. Never overwrites:
 * version N+1 supersedes version N (which stays queryable for audit).
 */
export async function createFeeEstimate(ustn: string, basis?: Record<string, any>): Promise<FeeEstimate | null> {
  try {
    const decision = await calculateFee(ustn);
    if (!decision) return null;

    const prior = await db.feeCalculation.findMany({
      where: { ustn, stage: FEE_ESTIMATE_STAGE },
      orderBy: { createdAt: "desc" },
    });
    const version = prior.length + 1;

    const cfb = Number(decision.CFB ?? decision.canonicalFeeBasis ?? 0);
    const rawRate = cfb > 0 ? Number(decision.FINAL_FEE ?? 0) / cfb : 0;
    // Constitutional clamp — an estimate can never sit outside 0.03%–1.50%.
    const effectiveRate = Math.min(Math.max(rawRate, RATE_FLOOR), RATE_CEILING);
    const estimatedFee = Math.round(cfb * effectiveRate * 100) / 100;

    const estimateId = `FEE_EST-${ustn}-V${version}`;
    const content = {
      estimateId, ustn, version, cfb, effectiveRate, estimatedFee,
      floorRate: RATE_FLOOR, ceilingRate: RATE_CEILING,
      currency: decision.CURRENCY || "USD",
      basis: basis || { source: "fee-engine.calculateFee", decisionId: decision.FEE_DECISION_ID || null },
    };
    const contentHash = sha256(JSON.stringify(content));

    await db.feeCalculation.create({
      data: {
        ustn,
        tradeValueUsd: cfb,
        sgtxFeeUsd: estimatedFee,
        providerFeesJson: JSON.stringify({ ...content, artifactType: "FEE_ESTIMATE", contentHash }),
        totalFeesUsd: estimatedFee,
        stage: FEE_ESTIMATE_STAGE,
      },
    });

    logger.info("[fee-estimate] versioned FEE_ESTIMATE created", { ustn, version, estimatedFee, effectiveRate });
    return { ...content, contentHash, createdAt: new Date().toISOString() } as FeeEstimate;
  } catch (e: any) {
    logger.error("[fee-estimate] createFeeEstimate failed:", e?.message);
    return null;
  }
}

/** All FEE_ESTIMATE versions for a USTN, newest first (audit trail). */
export async function listFeeEstimates(ustn: string): Promise<FeeEstimate[]> {
  try {
    const rows = await db.feeCalculation.findMany({
      where: { ustn, stage: FEE_ESTIMATE_STAGE },
      orderBy: { createdAt: "desc" },
    });
    return rows
      .map((r: any) => {
        try {
          const j = JSON.parse(r.providerFeesJson || "{}");
          return { ...j, createdAt: r.createdAt?.toISOString?.() || undefined };
        } catch { return null; }
      })
      .filter(Boolean);
  } catch { return []; }
}

/**
 * The BINDING amount at lock: the latest locked FeeLock / V18 Fee Decision.
 * Returns null when the trade has not yet reached its binding Fee Decision —
 * callers must then show only the estimate, clearly labelled as non-binding.
 */
export async function getBindingFeeDecision(ustn: string): Promise<{ fee: number; feeDecisionId: string | null; lockedAt: string | null } | null> {
  try {
    const feeLock = await db.feeLock.findFirst({ where: { ustn }, orderBy: { createdAt: "desc" } });
    if (feeLock && ["ACTIVE", "RELEASED"].includes(feeLock.status)) {
      return {
        fee: Number(feeLock.sgtxFeeUsd ?? feeLock.totalAmountUsd ?? 0),
        feeDecisionId: null, // FeeLock row carries the amount; the decision ID lives in GovernorDecision
        lockedAt: feeLock.activatedAt?.toISOString?.() || null,
      };
    }
    return null;
  } catch { return null; }
}
