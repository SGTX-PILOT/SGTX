// 7.8 — Government Integration Health Dashboard
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { TRIGGER_MAP } from "@/lib/sgtx/government";
import { PRODUCTION_AUTHORIZED } from "@/lib/sgtx/gov/integration-mode";

export async function GET() {
  const [logs, integrationHealth] = await Promise.all([
    db.integrationConnectorLog.findMany({ orderBy: { createdAt: "desc" }, take: 100 }),
    db.integrationHealth.findMany(),
  ]);

  const stats: Record<string, { total: number; success: number; failed: number; retrying: number; successRate: number }> = {};
  for (const log of logs) {
    if (!stats[log.apiName]) stats[log.apiName] = { total: 0, success: 0, failed: 0, retrying: 0, successRate: 0 };
    stats[log.apiName].total++;
    if (log.status === "SUCCESS") stats[log.apiName].success++;
    else if (log.status === "FAILED") stats[log.apiName].failed++;
    else if (log.status === "RETRYING") stats[log.apiName].retrying++;
  }
  for (const api of Object.keys(stats)) {
    stats[api].successRate = stats[api].total > 0 ? Math.round((stats[api].success / stats[api].total) * 100) : 0;
  }

  // INT-3 GUARD (audit addendum §2, 2026-12-01): while the platform is not
  // production-authorized, external integration telemetry is SIMULATED demo
  // data by construction — relabel at the API boundary so no stored data can
  // be misrepresented as an operational external connection.
  const guardedHealth = PRODUCTION_AUTHORIZED
    ? integrationHealth
    : integrationHealth.map((row) => ({
        ...row,
        name: row.name.startsWith("Simulated — ") ? row.name : `Simulated — ${row.name}`,
        status: "SIMULATED",
        lastIncident: "Synthetic demo telemetry — no live external connection (platform not production-authorized)",
      }));

  return NextResponse.json({
    apiStats: stats,
    integrationHealth: guardedHealth,
    triggerMap: TRIGGER_MAP,
    recentLogs: logs.slice(0, 20),
    totalCalls: logs.length,
  });
}
