// @ts-nocheck
// POST /api/sgtx/portal-registration/[id]/reject
//
// Reject a pending portal registration. Only SGTX admins can reject.
// Used for GOV registrations (compliance issues) and SHIP registrations
// (shipping line docs rejected).
//
// P0 SECURITY FIX (Task 6-D): IDOR defense-in-depth — the route already
// had an admin-role check via extractSession (lines 43-52). We add a BELT-
// AND-BRACES check via getCaller (middleware-injected x-tenant-gtid +
// x-role headers). We also now IGNORE the body-supplied `rejectedBy`
// field and always derive it from the verified session — previously a
// malicious admin could pass another admin's GTID to misattribute the
// rejection in the audit trail.

import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { db } from "@/lib/db";
import { verifyToken } from "@/lib/v1/auth";
import { getCaller } from "@/lib/sgtx/auth/caller";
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

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const session = extractSession(req);
    if (!session) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    // PLATFORM_ADMIN is the role minted by the demo login for the admin
    // portal tenant (SGTX-ZZ-ADM-000001-A1B2) — the queue UI consumes the
    // same route, so it must pass this gate too.
    const isAdmin =
      session.role === "ADMIN" ||
      session.role === "SGTX_ADMIN" ||
      session.role === "PLATFORM_ADMIN";
    if (!isAdmin) {
      return NextResponse.json(
        { error: "Only SGTX admins can reject portal registrations", code: "FORBIDDEN" },
        { status: 403 },
      );
    }

    // P0 SECURITY FIX (Task 6-D): belt-and-braces — re-derive the admin
    // identity from the middleware-injected headers (tamper-proof in prod).
    const caller = getCaller(req);
    if (!caller.isAuthenticated || !caller.tenantGtid) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (
      caller.role !== "ADMIN" &&
      caller.role !== "SGTX_ADMIN" &&
      caller.role !== "PLATFORM_ADMIN" &&
      caller.role !== "OWNER"
    ) {
      return NextResponse.json(
        { error: "Only SGTX admins can reject portal registrations", code: "FORBIDDEN" },
        { status: 403 },
      );
    }

    const { id } = await context.params;
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    // P0 SECURITY FIX (Task 6-D): ignore body.rejectedBy — always derive the
    // rejecter identity from the verified session so the audit trail can't
    // be misattributed.
    const rejectedBy = String(caller.tenantGtid || session.tenantGtid || session.sub);
    const rejectionReason = String(body?.rejectionReason || "Not specified");

    const registration = await db.portalRegistration.findUnique({ where: { id } });
    if (!registration) {
      return NextResponse.json(
        { error: `Registration ${id} not found`, code: "NOT_FOUND" },
        { status: 404 },
      );
    }

    if (registration.status !== "PENDING") {
      return NextResponse.json({
        ok: true,
        registrationId: id,
        status: registration.status,
        message: `Registration is already ${registration.status} (no action taken)`,
      });
    }

    await db.portalRegistration.update({
      where: { id },
      data: {
        status: "REJECTED",
        rejectedAt: new Date(),
        rejectedBy,
        rejectionReason,
      },
    });

    // For SHIP: reject all docs
    if (registration.portalCode === "SHIP") {
      await db.shippingLineRegistrationDoc.updateMany({
        where: { portalRegistrationId: id },
        data: {
          status: "REJECTED",
          verifiedAt: new Date(),
          verifiedBy: rejectedBy,
          rejectionReason,
        },
      });
    }

    // Inbox notification
    await db.inboxItem.create({
      data: {
        tenantGtid: registration.tenantGtid,
        category: "ONBOARDING",
        priority: 90,
        title: `Portal registration REJECTED — ${registration.portalName}`,
        description: `Your ${registration.portalName} registration was rejected by SGTX admin ${rejectedBy}. Reason: ${rejectionReason}`,
        ctaLabel: "Contact Support",
      },
    }).catch(() => {});

    // Activity log
    await db.activity.create({
      data: {
        actorGtid: rejectedBy,
        action: "PORTAL_REGISTRATION_REJECTED",
        type: "WARNING",
        description: `Admin ${rejectedBy} rejected ${registration.portalCode} registration for ${registration.tenantGtid}. Reason: ${rejectionReason}`,
        metadata: JSON.stringify({ registrationId: id, portalCode: registration.portalCode, tenantGtid: registration.tenantGtid, rejectionReason }),
      },
    }).catch(() => {});

    return NextResponse.json({
      ok: true,
      registrationId: id,
      status: "REJECTED",
      message: `${registration.portalName} registration REJECTED. Reason: ${rejectionReason}`,
    });
  } catch (e: any) {
    logger.error("[portal-registration/reject POST] error:", e);
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
