// ═══════════════════════════════════════════════════════════════════════════
// SGTX — BPO/DVP Conditional Settlement Finality API (2026-11-18, N3)
// ═══════════════════════════════════════════════════════════════════════════
//
// GET  /api/sgtx/bpo
//   → network stats + recent obligations (with computed freshness)
//
// GET  /api/sgtx/bpo?ustn=SGTX-…
//   → every BPO obligation for one trade (milestone vector + match evidence)
//
// GET  /api/sgtx/bpo?obligationId=BPO-YYYYMMDD-NNN
//   → single obligation detail (parsed milestoneVector + matchEvidence)
//
// POST /api/sgtx/bpo   body: { action, ... }
//   action "create"   { ustn, amountUsd?, cutOffHours? } → new precondition
//   action "evaluate" { obligationId? | ustn? }         → live data-match
//   action "obligate" { obligationId? | ustn? }          → DVP finality point
//   action "settle"   { obligationId? | ustn? }          → mark PAID
//   action "expire"    {}                                → cut-off sweep
//
// ⚠ SIMULATION ONLY — no real payment rails; see lib/sgtx/bpo-finality.
// ═══════════════════════════════════════════════════════════════════════════
import { NextRequest, NextResponse } from "next/server";
import { v21DisabledSurface } from "@/lib/sgtx/http/disabled-route";
import { logger } from "@/lib/sgtx/logger";
import { mapDomainError } from "@/lib/sgtx/http-error-map";
import {
  BPO_SIMULATION,
  BPO_VECTOR_POLICY_KEYS,
  DEFAULT_CUTOFF_HOURS,
  BpoDomainError,
  bpoStats,
  listObligations,
  getObligationsForTrade,
  getObligationDetail,
} from "@/lib/sgtx/bpo-finality";

export const dynamic = "force-dynamic";

function errorResponse(e: unknown): NextResponse {
  // State-machine conflicts carry their own 409-style status; anything else
  // falls back to the shared domain-error mapper (404/400/500).
  if (e instanceof BpoDomainError) {
    return NextResponse.json(
      { ok: false, error: e.message, simulation: BPO_SIMULATION },
      { status: e.httpStatus },
    );
  }
  const mapped = mapDomainError(e);
  return NextResponse.json(
    { ok: false, error: mapped.message, simulation: BPO_SIMULATION },
    { status: mapped.status },
  );
}

export async function GET(req: NextRequest) {
  try {
    const params = req.nextUrl.searchParams;
    const obligationId = params.get("obligationId");
    const ustn = params.get("ustn");

    if (obligationId) {
      const detail = await getObligationDetail(obligationId);
      return NextResponse.json(detail);
    }

    if (ustn) {
      const obligations = await getObligationsForTrade(ustn.trim());
      return NextResponse.json({
        ok: true,
        simulation: BPO_SIMULATION,
        ustn,
        obligations,
      });
    }

    const limitRaw = params.get("limit");
    const limit = limitRaw ? Number(limitRaw) : 50;
    const [stats, obligations] = await Promise.all([
      bpoStats(),
      listObligations(Number.isFinite(limit) ? limit : 50),
    ]);
    return NextResponse.json({
      ok: true,
      simulation: BPO_SIMULATION,
      mechanism: {
        vectorPolicies: BPO_VECTOR_POLICY_KEYS,
        defaultCutOffHours: DEFAULT_CUTOFF_HOURS,
      },
      stats,
      obligations,
    });
  } catch (e: unknown) {
    logger.error("[api/bpo] GET failed", {
      error: e instanceof Error ? e.message : String(e),
    });
    return errorResponse(e);
  }
}

// POST RETIRED (v21.2.10 §13.5 / §14.5, 2026-12-14 audit FA-5): BPO
// "obligate → irrevocable payment obligation" and "settle → PAID" are
// settlement-finality claims SGTX may not make — no atomicity, no
// irrevocability, settlement is provider-source-reported only. GET
// (read-only obligation views) remains available for historical records.
export async function POST() {
  return v21DisabledSurface({
    handler: "POST /api/sgtx/bpo",
    blueprintRef: "v21.2.10 §13.5 / §14.5 / §13.3",
    reason:
      "SGTX never creates irrevocable payment obligations or marks trades PAID; settlement finality is determined by bank/payment-scheme/provider rules and reported by the provider source.",
    alternative:
      "Case-graph financial flow: /api/sgtx/cases/{id}/payable-group + provider-owned order status.",
  });
}
