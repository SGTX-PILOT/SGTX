// @ts-nocheck
// GET /api/sgtx/portal-registration/list-all
//
// ADMIN-ONLY cross-tenant view of every portal registration on the platform.
// Powers the Admin portal "Registration Queue" screen (approve/reject loop).
//
// Unlike /api/sgtx/portal-registration/list (tenant-scoped), this route is NOT
// scoped to a single tenant: it returns ALL registrations across ALL tenants,
// joined with the tenant's legalName / country / type for the queue table.
//
// Query params:
//   ?status=PENDING   — optional filter (PENDING|APPROVED|REJECTED|SUSPENDED)
//   ?portalCode=SHIP  — optional filter by portal
//
// Auth: admin JWT (Bearer) with role ADMIN | SGTX_ADMIN | PLATFORM_ADMIN.
// The x-tenant-gtid / x-role header pattern from list/route.ts is honored too
// (middleware-injected headers), but only admin roles pass the gate.
//
// Returns:
//   {
//     ok: true,
//     registrations: [{
//       ...PortalRegistration fields,
//       shippingLineDocs: [...],
//       tenantLegalName: string,
//       tenantCountry: string,
//       tenantType: string
//     }],
//     summary: { total, pending, approved, rejected, suspended }
//   }

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyToken } from "@/lib/v1/auth";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

function extractSession(req: NextRequest): any {
  const authHeader = req.headers.get("authorization") || "";
  if (authHeader.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token) {
      const payload = verifyToken(token);
      if (payload && payload.type !== "refresh") return payload;
    }
  }
  const tenantGtid = req.headers.get("x-tenant-gtid");
  const role = req.headers.get("x-role");
  if (tenantGtid) {
    return { sub: tenantGtid, tenantGtid, role: role || "USER" };
  }
  return null;
}

export async function GET(req: NextRequest) {
  try {
    const session = extractSession(req);
    if (!session) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 },
      );
    }

    // Admin-only. PLATFORM_ADMIN is the role minted by the demo login for the
    // admin portal tenant (SGTX-ZZ-ADM-000001-A1B2).
    const isAdmin =
      session.role === "ADMIN" ||
      session.role === "SGTX_ADMIN" ||
      session.role === "PLATFORM_ADMIN";
    if (!isAdmin) {
      return NextResponse.json(
        { error: "Only SGTX admins can view the registration queue", code: "FORBIDDEN" },
        { status: 403 },
      );
    }

    const statusFilter = req.nextUrl.searchParams.get("status");
    const portalFilter = req.nextUrl.searchParams.get("portalCode")?.toUpperCase();

    const where: any = {};
    if (statusFilter) where.status = statusFilter.toUpperCase();
    if (portalFilter) where.portalCode = portalFilter;

    // Cross-tenant: no tenantGtid scoping. Join the tenant profile (legalName,
    // country, type) so the queue table can show who submitted each request.
    const registrations = await db.portalRegistration.findMany({
      where,
      include: { shippingLineDocs: true },
      orderBy: { registeredAt: "desc" },
    });

    const tenants = await db.tenant.findMany({
      where: { gtid: { in: registrations.map((r: any) => r.tenantGtid) } },
      select: { gtid: true, legalName: true, country: true, type: true },
    });
    const tenantByGtid = new Map(tenants.map((t: any) => [t.gtid, t]));

    const joined = registrations.map((r: any) => {
      const tenant = tenantByGtid.get(r.tenantGtid);
      return {
        ...r,
        tenantLegalName: tenant?.legalName || "Unknown tenant",
        tenantCountry: tenant?.country || "—",
        tenantType: tenant?.type || "—",
      };
    });

    const summary = {
      total: joined.length,
      pending: joined.filter((r: any) => r.status === "PENDING").length,
      approved: joined.filter((r: any) => r.status === "APPROVED").length,
      rejected: joined.filter((r: any) => r.status === "REJECTED").length,
      suspended: joined.filter((r: any) => r.status === "SUSPENDED").length,
    };

    return NextResponse.json({
      ok: true,
      registrations: joined,
      summary,
    });
  } catch (e: any) {
    logger.error("[portal-registration/list-all GET] error:", e);
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
