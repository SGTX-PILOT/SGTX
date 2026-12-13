// ═══════════════════════════════════════════════════════════════════════════
// SGTX — Trust-Weighted Quorum Thresholds API (Innovation Cycle 2, backlog N1)
// ═══════════════════════════════════════════════════════════════════════════
//
// GET /api/sgtx/trust-quorum?ustn=SGTX-…
//   → per-trade trust-weighted quorum state: dyad trust score/band, the
//     FAST/STANDARD/FULL lane, and every Cycle-1 policy with its original
//     k-of-n requirement plus the trust-adjusted requirement (FAST pools the
//     BUYER+SELLER buckets into a 1-of-2 PRINCIPALS requirement; FULL adds a
//     QC corroboration listed in extraRequirements). 404 when the trade
//     does not exist.
//
// GET /api/sgtx/trust-quorum
//   → network stats (lane counts across all trades and across trades with
//     quorum activity, average dyad trust per lane) + 30-day recent activity
//     tagged with each trade's lane + the trust-flywheel network context
//     (same aggregation shape as /api/sgtx/trust-network).
//
// The route is JWT-protected by the platform middleware — no auth code here.
// ═══════════════════════════════════════════════════════════════════════════
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { getFlywheelStatus } from "@/lib/sgtx/trust-flywheel";
import {
  trustQuorumForTrade,
  networkTrustQuorumStats,
  BAND_THRESHOLDS,
  TRUST_WEIGHTS,
  BAND_TO_LANE,
  LANE_DEFINITIONS,
} from "@/lib/sgtx/trust-quorum";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const ustn = req.nextUrl.searchParams.get("ustn");

    if (ustn) {
      const state = await trustQuorumForTrade(ustn);
      if (!state) {
        return NextResponse.json({ error: `Trade ${ustn} not found` }, { status: 404 });
      }
      return NextResponse.json({
        ok: true,
        laneDefinitions: LANE_DEFINITIONS,
        ...state,
      });
    }

    const stats = await networkTrustQuorumStats();
    const flywheel = await getFlywheelStatus().catch(() => null);
    return NextResponse.json({
      ok: true,
      laneDefinitions: LANE_DEFINITIONS,
      thresholds: {
        bandCutoffs: BAND_THRESHOLDS,
        weights: TRUST_WEIGHTS,
        bandToLane: BAND_TO_LANE,
      },
      stats,
      flywheel,
    });
  } catch (e: any) {
    logger.error("[api/trust-quorum] GET failed", { error: e?.message });
    const __mapped = mapDomainError(e);
    return NextResponse.json({ error: __mapped.message }, { status: __mapped.status });
  }
}
