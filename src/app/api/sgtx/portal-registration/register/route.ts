// @ts-nocheck
// ═══════════════════════════════════════════════════════════════════════════════
// POST /api/sgtx/portal-registration/register
//
// Register a tenant for an additional portal. A tenant can register for
// MULTIPLE portals beyond their primary registration (which is set via the
// tenant.type field during onboarding).
//
// SPECIAL RULES:
//   • GOV (Government): registration ALWAYS requires SGTX admin approval.
//     The status is set to PENDING and the endpoint returns a message that
//     admin review is required. Admin can approve/reject via the [id]/approve
//     and [id]/reject endpoints.
//   • SHIP (Shipping Line): requires at least one ShippingLineRegistrationDoc
//     per jurisdiction. The body must include a `jurisdictions` array with
//     per-jurisdiction document metadata. The registration stays PENDING until
//     all docs are verified by an admin.
//   • All other portals (BUYER, SELLER, LSP, LAB, QC, CBR, FIN, PFI, MP):
//     auto-approved — status goes straight to APPROVED.
//
// Body:
//   {
//     tenantGtid: string,        // required — the tenant's GTID
//     portalCode: string,        // required — BUYER|SELLER|LSP|SHIP|LAB|QC|CBR|FIN|PFI|GOV|MP
//     isPrimary?: boolean,       // default false — set true only for the first portal
//     jurisdictions?: string[],  // required for SHIP — ISO 3166-1 alpha-2 codes
//     shippingLineDocs?: [{      // required for SHIP — one per jurisdiction
//       jurisdictionCode: string,
//       documentType: string,    // SHIPPING_LINE_LICENSE | FMC_TARIFF | MARITIME_REGISTRATION | NVOC_LICENSE
//       documentName: string,
//       documentHash: string,    // SHA-256 of the document binary
//       documentUrl?: string,
//       validFrom?: string,     // ISO date
//       validUntil?: string     // ISO date (license expiry)
//     }],
//     metadata?: object          // additional portal-specific metadata
//   }
//
// Returns:
//   {
//     ok: true,
//     registrationId: string,
//     portalCode: string,
//     status: "APPROVED" | "PENDING",
//     message: string,
//     requiresAdminApproval: boolean
//   }
// ═══════════════════════════════════════════════════════════════════════════════

import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { requireSameTenant } from "@/lib/sgtx/governor/assert-tenant-access";
import { db } from "@/lib/db";
import { verifyToken } from "@/lib/v1/auth";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

interface SessionPayload {
  sub: string;
  tenantGtid?: string;
  role?: string;
  [key: string]: any;
}

function extractSession(req: NextRequest): SessionPayload | null {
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

const PORTAL_NAMES: Record<string, string> = {
  BUYER: "Buyer Portal",
  SELLER: "Seller Portal",
  LSP: "Logistics Service Provider Portal",
  SHIP: "Shipping Line Portal",
  LAB: "Laboratory Portal",
  QC: "Quality Control Portal",
  CBR: "Customs Broker Portal",
  FIN: "Finance / Bank Portal",
  PFI: "Private Finance Institution Portal",
  GOV: "Government Agency Portal",
  ADM: "Platform Admin Portal",
  MP: "Marketplace Partner Portal",
};

const AUTO_APPROVED_PORTALS = new Set([
  "BUYER", "SELLER", "LSP", "LAB", "QC", "CBR", "FIN", "PFI", "MP",
]);

const ADMIN_APPROVAL_REQUIRED = new Set(["GOV"]);
const REQUIRES_JURISDICTION_DOCS = new Set(["SHIP"]);

export async function POST(req: NextRequest) {
  try {
    const session = extractSession(req);
    if (!session) {
      return NextResponse.json(
        { error: "Authentication required — supply Authorization: Bearer <access_jwt>" },
        { status: 401 },
      );
    }

    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    // R1 tenant-isolation boundary (assertTenantAccess wiring): an
    // authenticated non-admin caller can only register their own tenant.
    const idor = requireSameTenant(req, body?.tenantGtid); if (idor) return idor;
    const tenantGtid = String(body?.tenantGtid || "").trim();
    const portalCode = String(body?.portalCode || "").trim().toUpperCase();
    const isPrimary = Boolean(body?.isPrimary);
    const metadata = body?.metadata || {};

    if (!tenantGtid) {
      return NextResponse.json(
        { error: "tenantGtid is required", code: "MISSING_TENANT" },
        { status: 400 },
      );
    }
    if (!portalCode) {
      return NextResponse.json(
        { error: "portalCode is required", code: "MISSING_PORTAL" },
        { status: 400 },
      );
    }
    if (!PORTAL_NAMES[portalCode]) {
      return NextResponse.json(
        {
          error: `Unknown portalCode '${portalCode}'. Valid: ${Object.keys(PORTAL_NAMES).join(", ")}`,
          code: "UNKNOWN_PORTAL",
        },
        { status: 400 },
      );
    }

    // Verify the tenant exists
    const tenant = await db.tenant.findUnique({ where: { gtid: tenantGtid } });
    if (!tenant) {
      return NextResponse.json(
        { error: `Tenant ${tenantGtid} not found`, code: "TENANT_NOT_FOUND" },
        { status: 404 },
      );
    }

    // The actor must be the tenant themselves (or an admin)
    const actorGtid = session.tenantGtid || session.sub;
    const isAdmin = session.role === "ADMIN" || session.role === "SGTX_ADMIN";
    if (actorGtid !== tenantGtid && !isAdmin) {
      return NextResponse.json(
        { error: "You can only register your own tenant for additional portals", code: "FORBIDDEN" },
        { status: 403 },
      );
    }

    // Check if already registered for this portal
    const existing = await db.portalRegistration.findUnique({
      where: { tenantGtid_portalCode: { tenantGtid, portalCode } },
    });
    if (existing) {
      return NextResponse.json({
        ok: true,
        registrationId: existing.id,
        portalCode: existing.portalCode,
        status: existing.status,
        message: `Already registered for ${portalCode} (status: ${existing.status})`,
        requiresAdminApproval: existing.status === "PENDING",
      });
    }

    // ── Determine the registration path based on portal type ──────────────

    let status: "PENDING" | "APPROVED" = "APPROVED";
    let requiresAdminApproval = false;
    let message = `Successfully registered for ${PORTAL_NAMES[portalCode]}`;
    let registrationMeta = JSON.stringify({
      ...metadata,
      registeredBy: actorGtid,
      primaryRole: isPrimary,
    });

    // GOV: always requires admin approval
    if (ADMIN_APPROVAL_REQUIRED.has(portalCode)) {
      status = "PENDING";
      requiresAdminApproval = true;
      message = `Registration for ${PORTAL_NAMES[portalCode]} submitted — SGTX admin approval required. ` +
        `You will receive a Smart Inbox notification when your registration is reviewed.`;

      // Add government-specific metadata
      registrationMeta = JSON.stringify({
        ...metadata,
        registeredBy: actorGtid,
        primaryRole: isPrimary,
        approvalRequired: "SGTX_ADMIN",
        reason: "Government portal access requires compliance verification + SGTX admin approval",
      });
    }

    // SHIP: requires jurisdiction-specific shipping line registration docs
    if (REQUIRES_JURISDICTION_DOCS.has(portalCode)) {
      const jurisdictions = body?.jurisdictions;
      const shippingLineDocs = body?.shippingLineDocs;

      if (!Array.isArray(jurisdictions) || jurisdictions.length === 0) {
        return NextResponse.json(
          {
            error: "Shipping line registration requires a 'jurisdictions' array with at least one ISO 3166-1 alpha-2 country code",
            code: "MISSING_JURISDICTIONS",
          },
          { status: 400 },
        );
      }

      if (!Array.isArray(shippingLineDocs) || shippingLineDocs.length === 0) {
        return NextResponse.json(
          {
            error: "Shipping line registration requires 'shippingLineDocs' — one document per jurisdiction",
            code: "MISSING_SHIPPING_DOCS",
          },
          { status: 400 },
        );
      }

      // Verify each jurisdiction has at least one doc
      const docJurisdictions = new Set(shippingLineDocs.map((d: any) => String(d.jurisdictionCode || "").toUpperCase()));
      const missingJurisdictions = jurisdictions.filter((j: string) => !docJurisdictions.has(j.toUpperCase()));
      if (missingJurisdictions.length > 0) {
        return NextResponse.json(
          {
            error: `Missing shipping line documents for jurisdictions: ${missingJurisdictions.join(", ")}`,
            code: "MISSING_DOCS_FOR_JURISDICTION",
            missingJurisdictions,
          },
          { status: 400 },
        );
      }

      status = "PENDING";
      requiresAdminApproval = true;
      message = `Shipping line registration submitted for ${jurisdictions.length} jurisdiction(s): ${jurisdictions.join(", ")}. ` +
        `Registration is PENDING until all shipping line documents are verified by an SGTX admin.`;

      registrationMeta = JSON.stringify({
        ...metadata,
        registeredBy: actorGtid,
        primaryRole: isPrimary,
        jurisdictions,
        shippingLineName: body?.shippingLineName || tenant.legalName,
        approvalRequired: "SGTX_ADMIN",
        reason: "Shipping line docs must be verified per jurisdiction",
      });
    }

    // Auto-approved portals: BUYER, SELLER, LSP, LAB, QC, CBR, FIN, PFI, MP
    if (AUTO_APPROVED_PORTALS.has(portalCode)) {
      status = "APPROVED";
      requiresAdminApproval = false;
      message = `Successfully registered for ${PORTAL_NAMES[portalCode]} — auto-approved.`;
    }

    // Create the PortalRegistration
    const registration = await db.portalRegistration.create({
      data: {
        tenantGtid,
        portalCode,
        portalName: PORTAL_NAMES[portalCode],
        status,
        isPrimary,
        metadata: registrationMeta,
        approvedAt: status === "APPROVED" ? new Date() : null,
        approvedBy: status === "APPROVED" ? "SYSTEM_AUTO" : null,
      },
    });

    // For SHIP portal: create the ShippingLineRegistrationDoc rows
    if (REQUIRES_JURISDICTION_DOCS.has(portalCode)) {
      const shippingLineDocs = body?.shippingLineDocs || [];
      for (const doc of shippingLineDocs) {
        await db.shippingLineRegistrationDoc.create({
          data: {
            portalRegistrationId: registration.id,
            tenantGtid,
            jurisdictionCode: String(doc.jurisdictionCode || "").toUpperCase(),
            documentType: String(doc.documentType || "SHIPPING_LINE_LICENSE"),
            documentName: String(doc.documentName || ""),
            documentHash: String(doc.documentHash || ""),
            documentUrl: doc.documentUrl || null,
            status: "PENDING",
            validFrom: doc.validFrom ? new Date(doc.validFrom) : null,
            validUntil: doc.validUntil ? new Date(doc.validUntil) : null,
          },
        });
      }
      logger.info(`[portal-registration] Created ${shippingLineDocs.length} shipping line docs for ${tenantGtid}`);
    }

    // Send Smart Inbox notification
    try {
      await db.inboxItem.create({
        data: {
          tenantGtid,
          category: "ONBOARDING",
          priority: status === "APPROVED" ? 50 : 80,
          title: `Portal registration: ${PORTAL_NAMES[portalCode]} — ${status}`,
          description: message,
          ctaLabel: status === "APPROVED" ? "Open Portal" : "View Status",
        },
      });
    } catch (e: any) {
      logger.warn("[portal-registration] Inbox notify failed (non-blocking)", { error: e?.message });
    }

    // Activity log
    try {
      await db.activity.create({
        data: {
          actorGtid: actorGtid,
          action: "PORTAL_REGISTRATION",
          type: "SUCCESS",
          description: `Tenant ${tenantGtid} registered for ${PORTAL_NAMES[portalCode]} (status: ${status})`,
          metadata: JSON.stringify({ tenantGtid, portalCode, status, isPrimary }),
        },
      });
    } catch (e: any) {
      logger.warn("[portal-registration] Activity log failed (non-blocking)", { error: e?.message });
    }

    return NextResponse.json({
      ok: true,
      registrationId: registration.id,
      portalCode,
      portalName: PORTAL_NAMES[portalCode],
      status,
      message,
      requiresAdminApproval,
      ...(REQUIRES_JURISDICTION_DOCS.has(portalCode) && {
        shippingLineDocsCreated: (body?.shippingLineDocs || []).length,
      }),
    });
  } catch (e: any) {
    logger.error("[portal-registration/register POST] error:", e);
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

// GET — describes the endpoint + returns the portal catalog
export async function GET() {
  return NextResponse.json({
    endpoint: "POST /api/sgtx/portal-registration/register",
    description: "Register a tenant for an additional portal. Multiple portals per tenant are supported.",
    special_rules: {
      GOV: "Always requires SGTX admin approval — status starts PENDING",
      SHIP: "Requires shippingLineDocs[] with one document per jurisdiction — status starts PENDING",
      others: "Auto-approved (BUYER, SELLER, LSP, LAB, QC, CBR, FIN, PFI, MP)",
    },
    portals: Object.entries(PORTAL_NAMES).map(([code, name]) => ({
      code,
      name,
      requiresAdminApproval: ADMIN_APPROVAL_REQUIRED.has(code),
      requiresJurisdictionDocs: REQUIRES_JURISDICTION_DOCS.has(code),
    })),
    body_shape: {
      tenantGtid: "string (required)",
      portalCode: "string (required — BUYER|SELLER|LSP|SHIP|LAB|QC|CBR|FIN|PFI|GOV|MP)",
      isPrimary: "boolean (default false)",
      jurisdictions: "string[] (required for SHIP — ISO 3166-1 alpha-2 codes)",
      shippingLineDocs: "array (required for SHIP — { jurisdictionCode, documentType, documentName, documentHash, documentUrl?, validFrom?, validUntil? })",
      metadata: "object (optional — portal-specific metadata)",
    },
  });
}
