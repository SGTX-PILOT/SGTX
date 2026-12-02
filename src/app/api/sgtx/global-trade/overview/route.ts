// GET /api/sgtx/global-trade/overview — registry health + coverage snapshot
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest) {
  try {
    const [countries, treaties, corridorRelations, tariffRules, taxRules, tradeNeeds, sources, runs] =
      await Promise.all([
        db.globalCountry.count(),
        db.tradeTreaty.count(),
        db.corridorRelation.count(),
        db.productTariffRule.count(),
        db.countryTaxRule.count(),
        db.countryTradeNeed.count(),
        db.openDataSource.count(),
        db.tradeDataSyncRun.count(),
      ]);
    const wtoMembers = await db.globalCountry.count({ where: { memberOf: { not: null } } });
    const recentRuns = await db.tradeDataSyncRun.findMany({
      orderBy: { startedAt: "desc" },
      take: 8,
      select: { sourceKey: true, status: true, startedAt: true, finishedAt: true, ingested: true, updated: true, skipped: true, durationMs: true, error: true },
    });
    return NextResponse.json({
      ok: true,
      coverage: {
        countries, wtoMembersTracked: wtoMembers, treaties, corridorRelations,
        tariffRules, taxRules, tradeNeeds, sources,
      },
      recentRuns,
      generatedAt: new Date().toISOString(),
    });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e.message }, { status: 500 });
  }
}
