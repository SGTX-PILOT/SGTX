// @ts-nocheck
// POST /api/sgtx/portal-registration/[id]/approve
//
// Approve a pending portal registration. ONLY SGTX admins can approve.
// Used primarily for GOV portal registrations (which always require admin
// approval) and SHIP portal registrations (where shipping line docs must
// be verified).
//
// Auth: Authorization: Bearer <admin_jwt> with role=ADMIN
// Body: { approvedBy: string (admin GTID), verificationNotes?: string }
//
// For SHIP registrations: the body can include `verifiedDocs` array of
// { docId, status: "VERIFIED" | "REJECTED", rejectionReason? } to
// approve/reject individual shipping line documents. All docs must be
// VERIFIED for the registration to be APPROVED.

import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { db } from "@/lib/db";
import { verifyToken } from "@/lib/v1/auth";
import { logger } from "@/lib/sgtx/logger";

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

    // Only admins can approve. PLATFORM_ADMIN is the role minted by the demo
    // login for the admin portal tenant (SGTX-ZZ-ADM-000001-A1B2) — the queue
    // UI consumes the same route, so it must pass this gate too.
    const isAdmin =
      session.role === "ADMIN" ||
      session.role === "SGTX_ADMIN" ||
      session.role === "PLATFORM_ADMIN";
    if (!isAdmin) {
      return NextResponse.json(
        { error: "Only SGTX admins can approve portal registrations", code: "FORBIDDEN" },
        { status: 403 },
      );
    }

    const { id } = await context.params;
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const approvedBy = String(body?.approvedBy || session.tenantGtid || session.sub);
    const verificationNotes = body?.verificationNotes || "";
    const verifiedDocs = body?.verifiedDocs; // optional — for SHIP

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

    // For SHIP: verify all shipping line docs before approving
    if (registration.portalCode === "SHIP") {
      const docs = await db.shippingLineRegistrationDoc.findMany({
        where: { portalRegistrationId: id },
      });

      if (docs.length === 0) {
        return NextResponse.json(
          { error: "Cannot approve SHIP registration — no shipping line documents found", code: "NO_DOCS" },
          { status: 400 },
        );
      }

      // If verifiedDocs is provided, update individual doc statuses
      if (Array.isArray(verifiedDocs)) {
        for (const vd of verifiedDocs) {
          const docId = String(vd.docId);
          const docStatus = String(vd.status || "").toUpperCase();
          if (!["VERIFIED", "REJECTED"].includes(docStatus)) {
            return NextResponse.json(
              { error: `Invalid doc status '${vd.status}' for doc ${docId}. Must be VERIFIED or REJECTED.` },
              { status: 400 },
            );
          }
          await db.shippingLineRegistrationDoc.update({
            where: { id: docId },
            data: {
              status: docStatus,
              verifiedAt: new Date(),
              verifiedBy: approvedBy,
              rejectionReason: vd.rejectionReason || null,
            },
          });
        }
      }

      // Check if all docs are VERIFIED
      const updatedDocs = await db.shippingLineRegistrationDoc.findMany({
        where: { portalRegistrationId: id },
      });
      const allVerified = updatedDocs.every(d => d.status === "VERIFIED");
      const anyRejected = updatedDocs.some(d => d.status === "REJECTED");

      if (anyRejected) {
        // Reject the registration if any doc is rejected
        await db.portalRegistration.update({
          where: { id },
          data: {
            status: "REJECTED",
            rejectedAt: new Date(),
            rejectedBy: approvedBy,
            rejectionReason: `One or more shipping line documents were rejected. Verification notes: ${verificationNotes}`,
          },
        });
        return NextResponse.json({
          ok: true,
          registrationId: id,
          status: "REJECTED",
          message: "Registration REJECTED — one or more shipping line documents were rejected.",
          docs: updatedDocs,
        });
      }

      if (!allVerified) {
        return NextResponse.json({
          ok: true,
          registrationId: id,
          status: "PENDING",
          message: "Not all shipping line documents are verified yet. Registration remains PENDING.",
          docs: updatedDocs,
          verifiedCount: updatedDocs.filter(d => d.status === "VERIFIED").length,
          totalCount: updatedDocs.length,
        });
      }

      // All docs verified → approve
      await db.portalRegistration.update({
        where: { id },
        data: {
          status: "APPROVED",
          approvedAt: new Date(),
          approvedBy,
        },
      });

      // Update the tenant type if this is the primary registration
      if (registration.isPrimary) {
        await db.tenant.update({
          where: { gtid: registration.tenantGtid },
          data: { type: "CARRIER", traderMode: "SHIP" },
        });
      }

      // Inbox notification
      await db.inboxItem.create({
        data: {
          tenantGtid: registration.tenantGtid,
          category: "ONBOARDING",
          priority: 90,
          title: `Shipping Line registration APPROVED — ${registration.portalName}`,
          description: `All shipping line documents verified. Your SHIP portal registration is now APPROVED. Verification notes: ${verificationNotes}`,
          ctaLabel: "Open SHIP Portal",
        },
      }).catch(() => {});

      return NextResponse.json({
        ok: true,
        registrationId: id,
        status: "APPROVED",
        message: "Shipping Line registration APPROVED — all documents verified.",
        docs: updatedDocs,
      });
    }

    // For GOV: just approve (no docs to verify)
    await db.portalRegistration.update({
      where: { id },
      data: {
        status: "APPROVED",
        approvedAt: new Date(),
        approvedBy,
      },
    });

    // Update tenant type if primary
    if (registration.isPrimary) {
      await db.tenant.update({
        where: { gtid: registration.tenantGtid },
        data: { type: "GOV", traderMode: "GOV" },
      });
    }

    // Inbox notification
    await db.inboxItem.create({
      data: {
        tenantGtid: registration.tenantGtid,
        category: "ONBOARDING",
        priority: 90,
        title: `Portal registration APPROVED — ${registration.portalName}`,
        description: `Your ${registration.portalName} registration has been approved by SGTX admin ${approvedBy}. Notes: ${verificationNotes}`,
        ctaLabel: `Open ${registration.portalCode} Portal`,
      },
    }).catch(() => {});

    // Activity log
    await db.activity.create({
      data: {
        actorGtid: approvedBy,
        action: "PORTAL_REGISTRATION_APPROVED",
        type: "SUCCESS",
        description: `Admin ${approvedBy} approved ${registration.portalCode} registration for ${registration.tenantGtid}`,
        metadata: JSON.stringify({ registrationId: id, portalCode: registration.portalCode, tenantGtid: registration.tenantGtid }),
      },
    }).catch(() => {});

    return NextResponse.json({
      ok: true,
      registrationId: id,
      status: "APPROVED",
      message: `${registration.portalName} registration APPROVED.`,
    });
  } catch (e: any) {
    logger.error("[portal-registration/approve POST] error:", e);
    return NextResponse.json({ error: e?.message }, { status: 500 });
  }
}
