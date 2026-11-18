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
import { logger } from "@/lib/sgtx/logger";
import { mapDomainError } from "@/lib/sgtx/http-error-map";
import {
  BPO_SIMULATION,
  BPO_VECTOR_POLICY_KEYS,
  DEFAULT_CUTOFF_HOURS,
  BpoDomainError,
  createObligation,
  evaluateDataMatch,
  obligate,
  settlePayment,
  expireStale,
  bpoStats,
  listObligations,
  getObligationsForTrade,
  getObligationDetail,
  resolveObligationRef,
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

export async function POST(req: NextRequest) {
  let action = "";
  try {
    const { safeJsonBody } = await import("@/lib/sgtx/safe-json");
    const { data: body, error } = await safeJsonBody(req);
    if (error) {
      return NextResponse.json({ ok: false, error: `invalid body: ${error}` }, { status: 400 });
    }

    action = String(body?.action || "");
    switch (action) {
      case "create": {
        const ustn = String(body?.ustn || "").trim();
        if (!ustn) {
          return NextResponse.json(
            { ok: false, error: "ustn is required for action \"create\"" },
            { status: 400 },
          );
        }
        const amountUsd =
          body?.amountUsd !== undefined && body?.amountUsd !== null
            ? Number(body.amountUsd)
            : undefined;
        if (amountUsd !== undefined && (!Number.isFinite(amountUsd) || amountUsd <= 0)) {
          return NextResponse.json(
            { ok: false, error: "amountUsd must be a positive number" },
            { status: 400 },
          );
        }
        const cutOffHours =
          body?.cutOffHours !== undefined && body?.cutOffHours !== null
            ? Number(body.cutOffHours)
            : undefined;
        if (
          cutOffHours !== undefined &&
          (!Number.isFinite(cutOffHours) || cutOffHours < 1 || cutOffHours > 720)
        ) {
          return NextResponse.json(
            { ok: false, error: "cutOffHours must be a number between 1 and 720" },
            { status: 400 },
          );
        }
        const result = await createObligation({ ustn, amountUsd, cutOffHours });
        return NextResponse.json(result);
      }

      case "evaluate":
      case "obligate":
      case "settle": {
        const obligationId = await resolveObligationRef({
          obligationId: body?.obligationId ? String(body.obligationId) : undefined,
          ustn: body?.ustn ? String(body.ustn).trim() : undefined,
        });
        if (action === "evaluate") {
          return NextResponse.json(await evaluateDataMatch(obligationId));
        }
        if (action === "obligate") {
          return NextResponse.json(await obligate(obligationId));
        }
        return NextResponse.json(await settlePayment(obligationId));
      }

      case "expire": {
        return NextResponse.json(await expireStale());
      }

      default:
        return NextResponse.json(
          {
            ok: false,
            error:
              'action must be one of "create" | "evaluate" | "obligate" | "settle" | "expire"',
          },
          { status: 400 },
        );
    }
  } catch (e: unknown) {
    logger.error("[api/bpo] POST failed", {
      action: action || "(unparsed)",
      error: e instanceof Error ? e.message : String(e),
    });
    return errorResponse(e);
  }
}
