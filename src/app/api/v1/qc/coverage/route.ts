// @ts-nocheck
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";

export const dynamic = "force-dynamic";

// GET /api/v1/qc/coverage — QC provider coverage check (v18 §11.5)
//
// Auth: Bearer JWT required. Rate limited. Uses freshDb lazy Proxy.

interface CallerPayload { gtid?: string; tenantGtid?: string; role?: string; activeTraderMode?: string; }
function getCaller(req: NextRequest): CallerPayload | null {
  const raw = req.headers.get("x-sgtx-payload");
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

const RATE_LIMIT_MAX = 20;
const RATE_LIMIT_WINDOW_MS = 60_000;
const rateBuckets: Map<string, { count: number; resetAt: number }> = new Map();
let gcCounter = 0;
function checkRateLimit(key: string) {
  if (++gcCounter >= 50) { gcCounter = 0; const now = Date.now(); for (const [k, v] of rateBuckets) if (v.resetAt <= now) rateBuckets.delete(k); }
  const now = Date.now();
  const existing = rateBuckets.get(key);
  if (!existing || now > existing.resetAt) { const resetAt = now + RATE_LIMIT_WINDOW_MS; rateBuckets.set(key, { count: 1, resetAt }); return { allowed: true, remaining: RATE_LIMIT_MAX - 1, resetAt }; }
  if (existing.count >= RATE_LIMIT_MAX) { return { allowed: false, remaining: 0, resetAt: existing.resetAt }; }
  existing.count += 1;
  return { allowed: true, remaining: RATE_LIMIT_MAX - existing.count, resetAt: existing.resetAt };
}

export async function GET(req: NextRequest) {
  try {
    const caller = getCaller(req);
    if (!caller?.gtid) return NextResponse.json({ error: "Authentication required" }, { status: 401, headers: { "X-SGTX-Version": "v18.0" } });
    const rl = checkRateLimit(caller.gtid);
    if (!rl.allowed) return NextResponse.json({ error: "RATE_LIMIT_EXCEEDED" }, { status: 429, headers: { "X-SGTX-Version": "v18.0", "X-RateLimit-Remaining": String(rl.remaining) } });

    // F-07-stub-route RESOLVED (audit rec-5, 2026-11-17): the documented
    // v18 §11.5 QC provider coverage check is now implemented against real
    // Prisma data. Given the caller's trader mode (or an explicit ?gtid=
    // provider query param), it reports the QC inspection stats + coverage
    // the QC portal dashboard needs: total inspections handled by the QC
    // provider, pass rate, conditional holds pending, and the trades under
    // active coverage.
    const { freshDb } = await import("@/lib/db-fresh");
    const providerGtid = req.nextUrl.searchParams.get("gtid") || caller.gtid;

    // The caller may be the QC provider itself (role QC) or a trader asking
    // about a provider. QC inspections are keyed by qcGtid.
    const [total, completed, passes, fails, conditionalPending, scheduled, inProgress] = await Promise.all([
      freshDb.qcInspection.count({ where: { qcGtid: providerGtid } }),
      freshDb.qcInspection.count({ where: { qcGtid: providerGtid, status: "COMPLETED" } }),
      freshDb.qcInspection.count({ where: { qcGtid: providerGtid, result: "PASS" } }),
      freshDb.qcInspection.count({ where: { qcGtid: providerGtid, result: "FAIL" } }),
      freshDb.qcInspection.count({ where: { qcGtid: providerGtid, conditionalPassStatus: "PENDING" } }),
      freshDb.qcInspection.count({ where: { qcGtid: providerGtid, status: "SCHEDULED" } }),
      freshDb.qcInspection.count({ where: { qcGtid: providerGtid, status: "IN_PROGRESS" } }),
    ]);

    // Recent coverage rows — the provider's last 10 inspections with trade context.
    const recent = await freshDb.qcInspection.findMany({
      where: { qcGtid: providerGtid },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: {
        id: true, tradeId: true, inspectionType: true, status: true, result: true,
        defectCount: true, conditionalPassStatus: true, completedAt: true, createdAt: true,
      },
    });

    const evaluated = passes + fails;
    return NextResponse.json(
      {
        ok: true,
        providerGtid,
        coverage: {
          totalInspections: total,
          completed,
          scheduled,
          inProgress,
          conditionalPending,
          passRate: evaluated > 0 ? Math.round((passes / evaluated) * 100) : null,
          passes,
          fails,
        },
        recent,
        generatedAt: new Date().toISOString(),
      },
      { status: 200, headers: { "Cache-Control": "no-store, max-age=0", "X-SGTX-Version": "v18.0", "X-RateLimit-Remaining": String(rl.remaining) } }
    );
  } catch (e: any) {
    logger.error("[v1/qc/coverage] error:", { error: e?.message || String(e) });
    return NextResponse.json({ error: "Request failed" }, { status: 503, headers: { "X-SGTX-Version": "v18.0" } });
  }
}
