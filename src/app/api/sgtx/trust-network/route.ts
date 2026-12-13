// ═══════════════════════════════════════════════════════════════════════════
// SGTX — Trust Network API (2026-11-18 innovation cycle)
// ═══════════════════════════════════════════════════════════════════════════
//
// R4 codebase gap map found THREE fully-built trust engines with ZERO UI
// consumers (dark assets): trust-flywheel (7-layer moat), party-standing
// (11-state financial standing machine), TRI trust passports. This route
// aggregates them into one network view:
//
// GET /api/sgtx/trust-network?gtid=SGTX-…
//   → flywheel status + moat layers, the tenant's party-standing state,
//     and the TRI passport leaderboard (network-wide).
// ═══════════════════════════════════════════════════════════════════════════
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { db } from "@/lib/db";
import { getFlywheelStatus } from "@/lib/sgtx/trust-flywheel";
import { assessPartyStanding } from "@/lib/sgtx/party-standing";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const gtid = req.nextUrl.searchParams.get("gtid");

    const flywheel = await getFlywheelStatus().catch(() => null);

    // 11-state financial standing for the requesting tenant (real Invoice
    // history — payer buckets, overdue/disputed state, service holds).
    const standing = gtid
      ? await assessPartyStanding(gtid, 7).catch(() => null)
      : null;

    // TRI passport leaderboard — network-wide trust scores (0-1000 TRI).
    const passports = await db.trustPassport.findMany({
      orderBy: { triScore: "desc" },
      take: 20,
      select: {
        tenantGtid: true, triScore: true, triConfidence: true, triStatus: true,
        settlementReliability: true, complianceHealth: true, documentationQuality: true,
        financingPerformance: true, disputeResolution: true,
        issuedAt: true, expiresAt: true,
      },
    }).catch(() => []);
    type PassportRow = (typeof passports)[number];
    // Explicitly typed — an untyped `[]` would be inferred as never[] once the
    // push happens inside the awaited lookup loop below.
    const leaderboard: Array<PassportRow & { legalName: string; tenantType: string | null }> = [];
    for (const p of passports) {
      const tenant = p.tenantGtid
        ? await db.tenant.findUnique({
            where: { gtid: p.tenantGtid },
            select: { legalName: true, type: true },
          }).catch(() => null)
        : null;
      leaderboard.push({
        ...p,
        legalName: tenant?.legalName || p.tenantGtid,
        tenantType: tenant?.type || null,
      });
    }

    return NextResponse.json({
      ok: true,
      flywheel,
      standing,
      leaderboard,
    });
  } catch (e: any) {
    logger.error("[api/trust-network] GET failed", { error: e?.message });
    const __mapped = mapDomainError(e);
    return NextResponse.json({ error: __mapped.message }, { status: __mapped.status });
  }
}
