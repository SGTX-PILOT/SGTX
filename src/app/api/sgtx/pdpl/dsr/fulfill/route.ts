// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { getCaller } from "@/lib/sgtx/auth/caller";
// SGTX Platform — Part 18: Egyptian PDPL Compliance — Fulfill a DSR request
// POST /api/sgtx/pdpl/dsr/fulfill
// Body: { dsrId, status: "FULFILLED" | "REJECTED" }
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { db } from "@/lib/db";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
const VALID_FULFILL_STATUSES = new Set(["FULFILLED", "REJECTED"]);

export async function POST(req: NextRequest) {
  try {
    // P0 SECURITY FIX (Task 6-D): IDOR — previously the route fetched the
    // DSR request by body-supplied dsrId alone, so an authenticated tenant
    // could fulfill/reject another tenant's DSR request (mark it FULFILLED
    // or REJECTED, write an inbox notification to the victim's tenant,
    // alter the audit trail). Now scoped to the caller's tenantGtid via
    // post-fetch ownership check. (Admin/SGTX compliance officers can still
    // fulfill any tenant's DSR — they pass the ADMIN/PLATFORM_ADMIN gate.)
    const caller = getCaller(req);
    if (!caller.isAuthenticated || !caller.tenantGtid) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    const isAdmin =
      caller.role === "ADMIN" ||
      caller.role === "SGTX_ADMIN" ||
      caller.role === "PLATFORM_ADMIN" ||
      caller.role === "OWNER";

    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const { dsrId, status } = _sjd1 as any;

    if (!dsrId || !status) {
      return NextResponse.json({ error: "dsrId and status are required" }, { status: 400 });
    }
    if (!VALID_FULFILL_STATUSES.has(status)) {
      return NextResponse.json(
        { error: "Invalid status. Must be one of: FULFILLED, REJECTED" },
        { status: 400 },
      );
    }

    const dsr = await db.dsrRequest.findUnique({ where: { id: dsrId } });
    if (!dsr) {
      return NextResponse.json({ error: "DSR request not found" }, { status: 404 });
    }
    // Non-admin callers can only fulfill/reject their OWN tenant's DSRs.
    if (!isAdmin && dsr.tenantGtid !== caller.tenantGtid) {
      return NextResponse.json({ error: "DSR request not found" }, { status: 404 });
    }

    const now = new Date();
    await db.dsrRequest.update({
      where: { id: dsrId },
      data: {
        status,
        fulfilledAt: now,
      },
    });

    // Smart Inbox to the requesting tenant.
    try {
      await db.inboxItem.create({
        data: {
          tenantGtid: dsr.tenantGtid,
          category: "COMPLIANCE",
          priority: 70,
          title: `Your ${dsr.requestType} request has been ${status}`,
          description: `Your Data Subject Rights request (${dsr.requestType}) has been ${status.toLowerCase()}. Reference: ${dsrId}. If you have further questions, contact the SGTX compliance team.`,
          ctaLabel: "View Details",
        },
      });
    } catch (inboxErr) {
      logger.error("[pdpl/dsr/fulfill POST] inbox creation failed:", inboxErr);
    }

    return NextResponse.json({ ok: true });
  } catch (e: any) {
    logger.error("[pdpl/dsr/fulfill POST]", e);
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
