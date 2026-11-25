// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { requireSameTenant } from "@/lib/sgtx/governor/assert-tenant-access";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// SGTX Platform — Part 18: Egyptian PDPL Compliance — Data Subject Rights
// GET  /api/sgtx/pdpl/dsr?tenantGtid=... | ?status=...   → list DSR requests
// POST /api/sgtx/pdpl/dsr                                → submit a new DSR request
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { db } from "@/lib/db";
import { getPlatformGovernanceGtid, isValidDsrType } from "@/lib/sgtx/pdpl";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
// ── POST ───────────────────────────────────────────────────────────────────
// Body: { tenantGtid, requestType, details? }
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const { tenantGtid, requestType, details } = _sjd1 as any;
    const idor = requireSameTenant(req, tenantGtid); if (idor) return idor;

    if (!tenantGtid || !requestType) {
      return NextResponse.json({ error: "tenantGtid and requestType are required" }, { status: 400 });
    }
    if (!isValidDsrType(requestType)) {
      return NextResponse.json(
        { error: "Invalid requestType. Must be one of: ACCESS, RECTIFICATION, ERASURE, RESTRICTION, PORTABILITY, OBJECTION" },
        { status: 400 },
      );
    }

    // Create the DSR request with PENDING status.
    const dsr = await db.dsrRequest.create({
      data: {
        tenantGtid,
        requestType,
        details: details || null,
        status: "PENDING",
      },
    });

    // Smart Inbox to compliance officer (priority 80).
    try {
      const officerGtid = await getPlatformGovernanceGtid();
      if (officerGtid) {
        const safeDetails = (typeof details === "string" && details.length)
          ? ` — ${details.slice(0, 200)}`
          : "";
        await db.inboxItem.create({
          data: {
            tenantGtid: officerGtid,
            category: "COMPLIANCE",
            priority: 80,
            title: `New DSR request from ${tenantGtid}`,
            description: `Data Subject Rights request — type: ${requestType}${safeDetails}. Review and respond within the PDPL statutory window (30 days). Reference: ${dsr.id}.`,
            ctaLabel: "Review DSR",
          },
        });
      }
    } catch (inboxErr) {
      // Non-fatal — DSR was persisted; log and continue.
      logger.error("[pdpl/dsr POST] inbox creation failed:", inboxErr);
    }

    return NextResponse.json({ ok: true, dsrId: dsr.id });
  } catch (e: any) {
    logger.error("[pdpl/dsr POST]", e);
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

// ── GET ────────────────────────────────────────────────────────────────────
export async function GET(req: NextRequest) {
  try {
    const tenantGtid = req.nextUrl.searchParams.get("tenantGtid");
    const status = req.nextUrl.searchParams.get("status");

    // P0 SECURITY FIX (Task 6-D, Part C): partial tenant leak — the previous
    // `if (tenantGtid) where.tenantGtid = tenantGtid` pattern meant a caller
    // could omit `tenantGtid` entirely and receive ALL tenants' DSR requests
    // (which include requestType=ACCESS/ERASURE/RECTIFICATION + free-form
    // details field that may contain PII). Now: tenantGtid is REQUIRED.
    if (!tenantGtid) {
      return NextResponse.json(
        { error: "tenantGtid required" },
        { status: 400 },
      );
    }

    const where: Record<string, string> = {};
    where.tenantGtid = tenantGtid;
    if (status) where.status = status;

    const requests = await db.dsrRequest.findMany({
      where,
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ requests });
  } catch (e: any) {
    logger.error("[pdpl/dsr GET]", e);
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
