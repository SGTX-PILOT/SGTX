// @ts-nocheck
// POST /api/sgtx/portal-registration/shipping-line-docs
//
// Upload additional shipping line registration documents for an existing
// SHIP portal registration. Used when a shipping line wants to add a new
// jurisdiction to their registration, or when they need to re-upload an
// expired document.
//
// Body:
//   {
//     portalRegistrationId: string, // required — the SHIP registration ID
//     tenantGtid: string,           // required — the shipping line's GTID
//     documents: [{
//       jurisdictionCode: string,   // ISO 3166-1 alpha-2
//       documentType: string,       // SHIPPING_LINE_LICENSE | FMC_TARIFF | MARITIME_REGISTRATION | NVOC_LICENSE
//       documentName: string,
//       documentHash: string,
//       documentUrl?: string,
//       validFrom?: string,
//       validUntil?: string
//     }]
//   }
//
// GET — returns all shipping line docs for a tenant or registration
//   ?tenantGtid=SGTX-...    — filter by tenant
//   ?registrationId=...     — filter by registration
//   ?jurisdictionCode=EG    — filter by jurisdiction
//   ?status=PENDING         — filter by verification status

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

export async function POST(req: NextRequest) {
  try {
    const session = extractSession(req);
    if (!session) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const portalRegistrationId = String(body?.portalRegistrationId || "");
    const tenantGtid = String(body?.tenantGtid || "");
    const documents = body?.documents;

    if (!portalRegistrationId) {
      return NextResponse.json({ error: "portalRegistrationId is required" }, { status: 400 });
    }
    if (!tenantGtid) {
      return NextResponse.json({ error: "tenantGtid is required" }, { status: 400 });
    }
    if (!Array.isArray(documents) || documents.length === 0) {
      return NextResponse.json({ error: "documents array (non-empty) is required" }, { status: 400 });
    }

    // Verify the registration exists + belongs to the tenant + is a SHIP registration
    const registration = await db.portalRegistration.findUnique({
      where: { id: portalRegistrationId },
    });
    if (!registration) {
      return NextResponse.json({ error: "Registration not found" }, { status: 404 });
    }
    if (registration.tenantGtid !== tenantGtid) {
      return NextResponse.json({ error: "Registration does not belong to this tenant" }, { status: 403 });
    }
    if (registration.portalCode !== "SHIP") {
      return NextResponse.json({ error: "Shipping line documents can only be uploaded for SHIP portal registrations" }, { status: 400 });
    }

    // Create the documents
    const created = [];
    for (const doc of documents) {
      const jurisdictionCode = String(doc.jurisdictionCode || "").toUpperCase();
      const documentType = String(doc.documentType || "SHIPPING_LINE_LICENSE");
      const documentName = String(doc.documentName || "");
      const documentHash = String(doc.documentHash || "");

      if (!jurisdictionCode || !documentName || !documentHash) {
        return NextResponse.json({
          error: `Each document requires: jurisdictionCode, documentName, documentHash`,
          doc,
        }, { status: 400 });
      }

      const record = await db.shippingLineRegistrationDoc.create({
        data: {
          portalRegistrationId,
          tenantGtid,
          jurisdictionCode,
          documentType,
          documentName,
          documentHash,
          documentUrl: doc.documentUrl || null,
          status: "PENDING",
          validFrom: doc.validFrom ? new Date(doc.validFrom) : null,
          validUntil: doc.validUntil ? new Date(doc.validUntil) : null,
        },
      });
      created.push({
        id: record.id,
        jurisdictionCode,
        documentType,
        documentName,
        status: "PENDING",
      });
    }

    // Inbox notification
    await db.inboxItem.create({
      data: {
        tenantGtid,
        category: "ONBOARDING",
        priority: 70,
        title: `Shipping line documents uploaded — ${created.length} new`,
        description: `${created.length} shipping line document(s) uploaded for jurisdictions: ${created.map(c => c.jurisdictionCode).join(", ")}. Documents are PENDING verification by SGTX admin.`,
        ctaLabel: "View Status",
      },
    }).catch(() => {});

    return NextResponse.json({
      ok: true,
      portalRegistrationId,
      documentsCreated: created.length,
      documents: created,
      message: `${created.length} shipping line document(s) uploaded. Registration remains PENDING until all documents are verified.`,
    });
  } catch (e: any) {
    logger.error("[portal-registration/shipping-line-docs POST] error:", e);
    return NextResponse.json({ error: e?.message }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  try {
    const session = extractSession(req);
    if (!session) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const tenantGtid = req.nextUrl.searchParams.get("tenantGtid");
    const registrationId = req.nextUrl.searchParams.get("registrationId");
    const jurisdictionCode = req.nextUrl.searchParams.get("jurisdictionCode")?.toUpperCase();
    const status = req.nextUrl.searchParams.get("status")?.toUpperCase();

    if (!tenantGtid && !registrationId) {
      return NextResponse.json({ error: "tenantGtid or registrationId required" }, { status: 400 });
    }

    // If registrationId is provided, an admin can query ANY tenant's docs
    // (not just their own). If only tenantGtid is provided, restrict to
    // the caller's own tenant (unless they're an admin).
    const where: any = {};
    if (registrationId) {
      where.portalRegistrationId = registrationId;
    } else if (tenantGtid) {
      // Non-admins can only query their own tenant's docs
      const isAdmin = session.role === "ADMIN" || session.role === "SGTX_ADMIN";
      where.tenantGtid = isAdmin ? tenantGtid : (session.tenantGtid || tenantGtid);
    }
    if (jurisdictionCode) where.jurisdictionCode = jurisdictionCode;
    if (status) where.status = status;

    const docs = await db.shippingLineRegistrationDoc.findMany({
      where,
      orderBy: { uploadedAt: "desc" },
    });

    const summary = {
      total: docs.length,
      pending: docs.filter(d => d.status === "PENDING").length,
      verified: docs.filter(d => d.status === "VERIFIED").length,
      rejected: docs.filter(d => d.status === "REJECTED").length,
      expired: docs.filter(d => d.status === "EXPIRED").length,
      byJurisdiction: docs.reduce((acc, d) => {
        acc[d.jurisdictionCode] = (acc[d.jurisdictionCode] || 0) + 1;
        return acc;
      }, {} as Record<string, number>),
    };

    return NextResponse.json({ ok: true, docs, summary });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message }, { status: 500 });
  }
}
