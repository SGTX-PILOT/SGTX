// @ts-nocheck
// POST /api/sgtx/ustn/archival — COMPLETED archival executor (Phase 9)
// -----------------------------------------------------------------------------
// Workflow PDF Phase 9: "The archival status COMPLETED arrives 30 days after
// SETTLED, but archival is not closure." This endpoint executes that rule.
// Idempotent: SETTLED trades younger than 30 days (or with open disputes)
// are skipped and reported, never force-advanced.
//
// POST  { dryRun?: boolean }  → run the archival sweep (dryRun reports what
//                               WOULD archive without writing).
// GET   ?ustn=                → archival status for one USTN.
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { runCompletedArchival, ARCHIVAL_DELAY_DAYS } from "@/lib/sgtx/ustn/archival";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const govResult = await requireGovernor(req, { action: "sgtx.ustn.archival.run", payload: await req.clone().json().catch(() => ({})) });
    if (govResult) return govResult;
    const body = await req.json().catch(() => ({}));
    const dryRun = Boolean(body?.dryRun);
    if (dryRun) {
      // Dry run: report candidates without writing.
      const cutoff = new Date(Date.now() - ARCHIVAL_DELAY_DAYS * 24 * 3600 * 1000);
      const candidates = await (await import("@/lib/db")).db.trade.findMany({
        where: { status: "SETTLED", updatedAt: { lt: cutoff } },
        select: { id: true, ustn: true, updatedAt: true },
        take: 500,
      });
      return NextResponse.json({ ok: true, dryRun: true, candidates, delayDays: ARCHIVAL_DELAY_DAYS });
    }
    const result = await runCompletedArchival();
    return NextResponse.json({ ok: true, ...result, delayDays: ARCHIVAL_DELAY_DAYS });
  } catch (e: any) {
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

export async function GET(req: NextRequest) {
  try {
    const ustn = req.nextUrl.searchParams.get("ustn");
    const db = (await import("@/lib/db")).db;
    if (ustn) {
      const trade = await db.trade.findUnique({ where: { ustn }, select: { id: true, ustn: true, status: true, updatedAt: true } });
      if (!trade) return NextResponse.json({ error: "Trade not found" }, { status: 404 });
      const daysSinceSettle = trade.updatedAt ? Math.floor((Date.now() - trade.updatedAt.getTime()) / (24 * 3600 * 1000)) : null;
      return NextResponse.json({
        ok: true,
        ustn,
        status: trade.status,
        daysSinceLastUpdate: daysSinceSettle,
        eligibleForArchival: trade.status === "SETTLED" && daysSinceSettle !== null && daysSinceSettle >= ARCHIVAL_DELAY_DAYS,
        delayDays: ARCHIVAL_DELAY_DAYS,
      });
    }
    const [settled, completed] = await Promise.all([
      db.trade.count({ where: { status: "SETTLED" } }),
      db.trade.count({ where: { status: "COMPLETED" } }),
    ]);
    return NextResponse.json({ ok: true, settled, completed, delayDays: ARCHIVAL_DELAY_DAYS });
  } catch (e: any) {
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
