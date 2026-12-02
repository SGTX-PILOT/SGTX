import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { db } from "@/lib/db";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
// SGTX Predictive Insights (Blueprint Part 19)
// GET /api/sgtx/trade-memory/insights — list insights for a tenant/USTN.
//
// Query params:
//   ?tenantGtid=...  filter by tenant GTID
//   ?ustn=...        filter by USTN
//   ?limit=50        default 50, capped at 500
//
// Returns newest-first ordering.

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const tenantGtid = sp.get("tenantGtid") || undefined;
    const ustn = sp.get("ustn") || undefined;

    const rawLimit = Number.parseInt(sp.get("limit") || "50", 10);
    const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(500, rawLimit)) : 50;

    // P0 SECURITY FIX (Task 6-D, Part C): partial tenant leak — the previous
    // `if (!tenantGtid && !ustn)` check allowed `ustn` alone, which is fine
    // only if USTNs are globally unique. The Task 6-D requirement is stricter:
    // tenantGtid is REQUIRED. ustn is still accepted as an additional scoping
    // filter (e.g. "show me all insights for this USTN within my tenant") but
    // no longer as the sole filter.
    if (!tenantGtid) {
      return NextResponse.json(
        { error: "tenantGtid required" },
        { status: 400 },
      );
    }

    const where: Record<string, unknown> = {};
    where.tenantGtid = tenantGtid;
    if (ustn) where.ustn = ustn;

    const insights = await db.predictiveInsight.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: limit,
    });

    return NextResponse.json({ insights });
  } catch (e: any) {
    logger.error("[trade-memory/insights] error:", e);
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
