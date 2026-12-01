// @ts-nocheck
import { NextRequest, NextResponse } from "next/server";
import { runFullAudit } from "@/lib/sgtx/audit/full-audit";
import { logger } from "@/lib/sgtx/logger";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

// GET /api/v1/audit/full — Full platform audit (COO/CTO/PM executive view).
//
// Sections: executive RAG + KPIs, 12-portal audit, workflow chain integrity,
// database health, engines, technology-provider readiness, findings +
// recommendations. Public read — this is the standing audit beacon.

const RATE_LIMIT_MAX = 30;
const RATE_LIMIT_WINDOW_MS = 60_000;
const buckets: Map<string, { count: number; resetAt: number }> = new Map();

function ip(req: NextRequest): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  return req.headers.get("x-real-ip") || "unknown";
}

export async function GET(req: NextRequest) {
  const key = ip(req);
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || now > b.resetAt) buckets.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
  else if (++b.count > RATE_LIMIT_MAX) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  try {
    const report = await runFullAudit();
    return NextResponse.json({ ok: true, report });
  } catch (e: any) {
    logger.error?.(`[audit] full audit failed: ${e?.message ?? e}`);
    return NextResponse.json({ error: "Audit failed", detail: e?.message ?? String(e) }, { status: 500 });
  }
}
