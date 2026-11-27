// GET /api/sgtx/global-trade/sources — the free-open-source registry itself
// (every source: no key, no registration, no billing — ever) + recent sync runs
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest) {
  try {
    const sources = await db.openDataSource.findMany({
      orderBy: [{ category: "asc" }, { key: "asc" }],
    });
    const runs = await db.tradeDataSyncRun.findMany({
      orderBy: { startedAt: "desc" },
      take: 12,
    });
    return NextResponse.json({
      ok: true,
      count: sources.length,
      policy: "All sources are free, key-free, registration-free. No billing details are ever required or requested.",
      sources: sources.map((s) => ({
        key: s.key, name: s.name, category: s.category, kind: s.kind,
        baseUrl: s.baseUrl, docsUrl: s.docsUrl, license: s.license,
        requiresKey: s.requiresKey, billingNever: s.billingNever,
        refreshCron: s.refreshCron, cadenceLabel: s.cadenceLabel,
        coverageNotes: s.coverageNotes,
        lastSyncAt: s.lastSyncAt, lastSyncStatus: s.lastSyncStatus,
        lastSyncRows: s.lastSyncRows, lastSyncError: s.lastSyncError,
      })),
      recentRuns: runs.map((r) => ({
        sourceKey: r.sourceKey, mode: r.mode, status: r.status,
        startedAt: r.startedAt, finishedAt: r.finishedAt,
        ingested: r.ingested, updated: r.updated, skipped: r.skipped,
        durationMs: r.durationMs, error: r.error,
      })),
    });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e.message }, { status: 500 });
  }
}
