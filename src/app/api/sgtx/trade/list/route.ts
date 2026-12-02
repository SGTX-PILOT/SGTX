import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { db } from "@/lib/db";

// GET /api/sgtx/trade/list — list trades for the GOV portal trade-flow monitor
// and other broad-monitoring consumers.
// Optional query params:
//   ?status=INITIATED       — filter by status (comma-separated for multiple)
//   ?limit=50               — max results (default 50, max 200)
//   ?tenant=GTID            — restrict to trades where the tenant is buyer or
//                             seller (STRICT filter — this is a per-party view,
//                             NOT a monitoring fallback; a GOV-type or ADM
//                             oversight caller must simply OMIT the param to
//                             receive the broad platform-wide monitoring list,
//                             which is what the gov portal does)
// IDOR fix (task 5-b): when `?tenant=` IS supplied, the middleware-injected
// `x-tenant-gtid` (verified JWT identity) must match it — otherwise any
// valid JWT could enumerate another tenant's trades. Platform admins
// (ADMIN / SGTX_ADMIN / PLATFORM_ADMIN) may legitimately inspect tenants
// (the admin Registration Queue depends on this pattern). Requests WITHOUT
// the `tenant` param are unchanged (broad monitoring list).
export async function GET(req: NextRequest) {
  try {
    const status = req.nextUrl.searchParams.get("status");
    const limitRaw = req.nextUrl.searchParams.get("limit");
    const tenant = req.nextUrl.searchParams.get("tenant");

    // ── Tenant isolation (task 5-b) ────────────────────────────────────
    if (tenant) {
      const callerGtid = req.headers.get("x-tenant-gtid");
      const callerRole = req.headers.get("x-role");
      const isAdmin =
        callerRole === "ADMIN" ||
        callerRole === "SGTX_ADMIN" ||
        callerRole === "PLATFORM_ADMIN";
      // P2 FIX (session-6, AUDIT-CROSS-PORTAL): harmonize with /dashboard's
      // IDOR policy — REGULATOR (GOV-type) has supervisory read access across
      // tenants (audit section S27 — RBAC). Previously /trade/list excluded
      // REGULATOR while /dashboard allowed GOV-type, causing inconsistent 403s.
      // Look up the caller's tenant type (same pattern as dashboard/route.ts).
      let isOversight = isAdmin;
      if (!isOversight && callerGtid) {
        try {
          const caller = await db.tenant.findUnique({
            where: { gtid: callerGtid },
            select: { type: true },
          });
          isOversight = caller?.type === "GOV" || caller?.type === "ADM";
        } catch {
          // lookup failed — fail safe (deny)
        }
      }
      if (callerGtid !== tenant && !isOversight) {
        return NextResponse.json(
          { error: "Cross-tenant access denied", code: "TENANT_SCOPE_VIOLATION" },
          { status: 403 },
        );
      }
    }

    const limit = Math.min(Math.max(parseInt(limitRaw || "50", 10) || 50, 1), 200);

    const where: any = {};
    if (status) {
      const statuses = status.split(",").map((s) => s.trim()).filter(Boolean);
      where.status = statuses.length === 1 ? statuses[0] : { in: statuses };
    }
    if (tenant) {
      where.OR = [{ buyerGtid: tenant }, { sellerGtid: tenant }];
    }

    const trades = await db.trade.findMany({
      where,
      include: {
        buyer: true,
        seller: true,
        shipments: { orderBy: { sequence: "asc" } },
      },
      orderBy: { createdAt: "desc" },
      take: limit,
    });

    return NextResponse.json({
      trades,
      total: trades.length,
    });
  } catch (e: any) {
    logger.error("[trade/list] error:", e);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
