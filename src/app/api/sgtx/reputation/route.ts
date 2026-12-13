// ═══════════════════════════════════════════════════════════════════════════
// SGTX — N10 EigenTrust-Lite Reputation API (Innovation Cycle 2, score 7.2)
// ═══════════════════════════════════════════════════════════════════════════
//
// GET  /api/sgtx/reputation
//   → network reputation stats + ranked EigenTrust leaderboard
//
// GET  /api/sgtx/reputation?gtid=SGTX-…
//   → per-tenant reputation vector (global score, per-role breakdown as
//     rater vs ratee, recent votes)
//
// POST /api/sgtx/reputation  body: { action: "vote", ustn, raterGtid,
//      rateeGtid, role, rating, comment? }
//   → cast a post-trade portal rating (validated: rating 1-5, ratee ≠ rater,
//     rater is a trade participant, trade is SETTLED/COMPLETED/DELIVERED;
//     upsert on (ustn, rater, ratee))
//
// POST /api/sgtx/reputation  body: { action: "recompute", iterations? }
//   → re-run the deterministic EigenTrust-lite propagation and return the
//     full score vector + convergence diagnostics
//
// Auth: protected route (JWT via sgtx-session cookie / Bearer) — mutations
// additionally require the X-CSRF-Token header (enforced by middleware).
// The rater identity in the body is cross-checked fail-soft against the
// caller's verified session tenant (x-tenant-gtid) — a mismatch surfaces
// as `identityMatch: false` in the response, it does not block the vote
// (matches the consensus route's signerGtid pattern).
// ═══════════════════════════════════════════════════════════════════════════
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { mapDomainError } from "@/lib/sgtx/http-error-map";
import {
  castVote,
  computeEigenTrust,
  reputationLeaderboard,
  reputationStats,
  reputationVector,
  REPUTATION_ROLES,
} from "@/lib/sgtx/reputation";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const gtid = req.nextUrl.searchParams.get("gtid");
    const limitParam = req.nextUrl.searchParams.get("limit");

    // Per-tenant reputation vector.
    if (gtid) {
      const vector = await reputationVector(gtid);
      return NextResponse.json({ ok: true, vector });
    }

    // Network stats + leaderboard.
    const limit = limitParam ? Number(limitParam) : undefined;
    const [stats, leaderboard] = await Promise.all([
      reputationStats(),
      reputationLeaderboard(Number.isFinite(limit) && (limit as number) > 0 ? (limit as number) : undefined),
    ]);
    return NextResponse.json({
      ok: true,
      stats,
      leaderboard,
    });
  } catch (e: unknown) {
    logger.error("[api/reputation] GET failed", { error: (e as Error)?.message });
    const __mapped = mapDomainError(e);
    return NextResponse.json({ error: __mapped.message }, { status: __mapped.status });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { safeJsonBody } = await import("@/lib/sgtx/safe-json");
    const { data: body, error } = await safeJsonBody(req);
    if (error) return NextResponse.json({ error: `invalid body: ${error}` }, { status: 400 });

    const action = body?.action;

    // ── action: vote ────────────────────────────────────────────────────────
    if (action === "vote") {
      const ustn = String(body?.ustn || "").trim();
      const raterGtid = String(body?.raterGtid || "").trim();
      const rateeGtid = String(body?.rateeGtid || "").trim();
      const role = String(body?.role || "").trim().toUpperCase();
      const ratingRaw = body?.rating;
      const rating = Number(ratingRaw);
      const comment = body?.comment ? String(body.comment) : undefined;

      if (!ustn || !raterGtid || !rateeGtid || !role || ratingRaw === undefined) {
        return NextResponse.json(
          {
            error:
              'action "vote" requires: ustn, raterGtid, rateeGtid, role (' +
              REPUTATION_ROLES.join(" | ") +
              "), rating (integer 1-5), optional comment",
          },
          { status: 400 },
        );
      }
      if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        return NextResponse.json(
          { error: `invalid rating: must be an integer between 1 and 5 (got ${JSON.stringify(ratingRaw)})` },
          { status: 400 },
        );
      }
      if (!REPUTATION_ROLES.includes(role as (typeof REPUTATION_ROLES)[number])) {
        return NextResponse.json(
          { error: `invalid role: must be one of ${REPUTATION_ROLES.join(" | ")} (got "${role}")` },
          { status: 400 },
        );
      }

      const vote = await castVote({ ustn, raterGtid, rateeGtid, role, rating, comment });

      // Fail-soft identity advisory: the verified session tenant (injected by
      // middleware as x-tenant-gtid) vs the declared raterGtid.
      const sessionTenant = req.headers.get("x-tenant-gtid");
      const identityMatch =
        !sessionTenant || sessionTenant === "null" || sessionTenant === raterGtid;

      return NextResponse.json({
        ok: true,
        action: "vote",
        vote,
        identityMatch,
        note: "vote recorded — trust vector invalidated; POST {action:\"recompute\"} to fold it into scores",
      });
    }

    // ── action: recompute ───────────────────────────────────────────────────
    if (action === "recompute") {
      const iterationsRaw = body?.iterations;
      const iterations = iterationsRaw === undefined ? undefined : Number(iterationsRaw);
      if (
        iterations !== undefined &&
        (!Number.isFinite(iterations) || iterations < 1 || iterations > 100)
      ) {
        return NextResponse.json(
          { error: `invalid iterations: must be an integer between 1 and 100 (got ${JSON.stringify(iterationsRaw)})` },
          { status: 400 },
        );
      }

      const result = await computeEigenTrust(iterations);
      const leaderboard = await reputationLeaderboard();
      return NextResponse.json({
        ok: true,
        action: "recompute",
        result: {
          computedAt: result.computedAt,
          iterations: result.iterations,
          votesCount: result.votesCount,
          voters: result.voters,
          convergence: result.convergence,
          scores: result.scores,
          rawVector: result.raw,
        },
        leaderboard,
      });
    }

    return NextResponse.json(
      { error: 'action must be "vote" or "recompute"' },
      { status: 400 },
    );
  } catch (e: unknown) {
    logger.error("[api/reputation] POST failed", { error: (e as Error)?.message });
    const __mapped = mapDomainError(e);
    return NextResponse.json({ error: __mapped.message }, { status: __mapped.status });
  }
}
