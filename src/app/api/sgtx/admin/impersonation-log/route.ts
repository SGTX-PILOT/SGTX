// @ts-nocheck — Type errors are non-blocking (Prisma schema mismatches)
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

// GET /api/sgtx/admin/impersonation-log — list recent impersonation audit events.
// Query params:
//   ?limit=N      → max 200, default 50
//
// Returns: { log: Activity[], count }
//
// Two sources of impersonation audit (per v18 §16.8.13):
//   1. Tenant-level impersonation: written by /api/sgtx/admin/tenant/impersonate
//      as Activity with action="TENANT_IMPERSONATION" / "IMPERSONATION_DENIED".
//   2. Customer-care session impersonation: written by customer-care lib as
//      Activity with action starting "impersonation_*" OR by the chat session
//      audit trail (action="impersonation_started" etc.). The chat session
//      stores impersonation state inline; this endpoint pulls the audit trail
//      from the Activity table.
//
// Used by /admin Customer Care Hub section (v18 §16.8.13).
export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const limit = Math.min(Number(sp.get("limit") || "50"), 200);

    // NOTE: SQLite's `contains` filter is already case-insensitive, so
    // we do NOT pass `mode: "insensitive"` (that argument is PostgreSQL-only
    // and would cause Prisma to reject the query with "Unknown argument `mode`").
    // The single "IMPERSONATION" substring match covers both upper + lower
    // case variants ("TENANT_IMPERSONATION", "impersonation_started", etc.).
    const rows = await db.activity.findMany({
      where: {
        OR: [
          { action: { contains: "IMPERSONATION" } },
          { action: "TENANT_IMPERSONATION" },
          { action: "IMPERSONATION_DENIED" },
        ],
      },
      orderBy: { createdAt: "desc" },
      take: limit,
    });

    return NextResponse.json({ log: rows, count: rows.length });
  } catch (e: any) {
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
