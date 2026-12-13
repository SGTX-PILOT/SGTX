// @ts-nocheck
// GET /api/sgtx/portal-registration/list
//
// List all portal registrations for a tenant. Returns all registrations
// (PENDING, APPROVED, REJECTED, SUSPENDED) so the tenant can see their
// full registration history.
//
// Query params:
//   ?tenantGtid=SGTX-... — required (or passed via x-tenant-gtid header)
//   ?status=APPROVED     — optional filter (PENDING|APPROVED|REJECTED|SUSPENDED)
//   ?portalCode=SHIP     — optional filter by portal
//
// Returns:
//   {
//     ok: true,
//     tenantGtid: string,
//     registrations: [{
//       id, portalCode, portalName, status, isPrimary, registeredAt,
//       approvedAt, approvedBy, rejectedAt, rejectedBy, rejectionReason,
//       metadata, shippingLineDocs?: [{...}]
//     }],
//     summary: { total, approved, pending, rejected, suspended }
//   }

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyToken } from "@/lib/v1/auth";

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
  if (tenantGtid) {
    return { sub: tenantGtid, tenantGtid, role: "USER" };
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

    const tenantGtid = req.nextUrl.searchParams.get("tenantGtid") || session.tenantGtid || session.sub;
    const statusFilter = req.nextUrl.searchParams.get("status");
    const portalFilter = req.nextUrl.searchParams.get("portalCode")?.toUpperCase();

    if (!tenantGtid) {
      return NextResponse.json(
        { error: "tenantGtid required (query param or x-tenant-gtid header)" },
        { status: 400 },
      );
    }

    const where: any = { tenantGtid };
    if (statusFilter) where.status = statusFilter.toUpperCase();
    if (portalFilter) where.portalCode = portalFilter;

    const registrations = await db.portalRegistration.findMany({
      where,
      include: { shippingLineDocs: true },
      orderBy: { registeredAt: "desc" },
    });

    const summary = {
      total: registrations.length,
      approved: registrations.filter(r => r.status === "APPROVED").length,
      pending: registrations.filter(r => r.status === "PENDING").length,
      rejected: registrations.filter(r => r.status === "REJECTED").length,
      suspended: registrations.filter(r => r.status === "SUSPENDED").length,
    };

    return NextResponse.json({
      ok: true,
      tenantGtid,
      registrations,
      summary,
    });
  } catch (e: any) {
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
