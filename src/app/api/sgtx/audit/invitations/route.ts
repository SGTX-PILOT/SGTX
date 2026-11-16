// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { getCaller } from "@/lib/sgtx/auth/caller";
// SGTX v18 §16.8.9 — CBR Audit Representation
//
// GET  /api/sgtx/audit/invitations?brokerGtid=<gtid>
//   Returns audit invitations for this broker. Stored as FeedbackTicket rows
//   with type=AUDIT_INVITATION. If none exist, a synthesised "no invitations"
//   empty state is returned by the UI (this endpoint returns 0 rows, not 404).
//
//   Response shape:
//   {
//     ok: true,
//     count: N,
//     invitations: [
//       { auditId, agency, scope, date, status, brokerGtid, ticketId, ... }
//     ]
//   }
//
// POST /api/sgtx/audit/invitations
//   body: { auditId, brokerGtid, action: "accept" | "decline" | "complete", notes? }
//   → 200 { ok, auditId, newStatus, activityId }
//
// Persisted as FeedbackTicket updates (status: ACCEPTED / DECLINED / COMPLETED)
// plus an Activity log entry. No schema changes.

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

function parseAuditTicket(t: any) {
  // The FeedbackTicket stores audit metadata in subject/description.
  // Convention: subject="AUDIT — <agency> — <scope>", description="<ISO date> | <agency> | <scope> | <details>"
  let agency = "—";
  let scope = "—";
  let date: string | null = null;
  if (t.subject) {
    const m = String(t.subject).match(/AUDIT\s*[—\-:]\s*([^—\-:]+)\s*[—\-:]\s*(.+)/i);
    if (m) { agency = m[1].trim(); scope = m[2].trim(); }
    else { agency = String(t.subject); }
  }
  if (t.description) {
    const dMatch = String(t.description).match(/^(\d{4}-\d{2}-\d{2}(?:T[\d:.]+Z?)?)/i);
    if (dMatch) date = dMatch[1];
    const parts = String(t.description).split("|").map((s) => s.trim());
    if (parts.length >= 2) agency = parts[1] || agency;
    if (parts.length >= 3) scope = parts[2] || scope;
  }
  if (!date && t.createdAt) date = new Date(t.createdAt).toISOString();
  return {
    auditId: t.id,
    ticketId: t.id,
    agency,
    scope,
    date,
    status: (t.status || "PENDING").toUpperCase(),
    notes: t.userAgent || null,
    brokerGtid: t.tenantGtid,
    createdAt: t.createdAt ? new Date(t.createdAt).toISOString() : null,
    resolvedAt: t.resolvedAt ? new Date(t.resolvedAt).toISOString() : null,
  };
}

export async function GET(req: NextRequest) {
  try {
    const brokerGtid = req.nextUrl.searchParams.get("brokerGtid");
    if (!brokerGtid) {
      return NextResponse.json({ ok: false, error: "brokerGtid required" }, { status: 400 });
    }
    const tickets = await db.feedbackTicket.findMany({
      where: { tenantGtid: brokerGtid, type: "AUDIT_INVITATION" },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    const invitations = tickets.map(parseAuditTicket);
    return NextResponse.json({ ok: true, count: invitations.length, invitations });
  } catch (e: any) {
    logger.error("[audit/invitations/GET] error:", e);
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    // P0 SECURITY FIX (Task 6-D): IDOR — previously the route compared the
    // ticket's tenantGtid against the BODY-SUPPLIED brokerGtid (line ~123).
    // An attacker who knew a victim's brokerGtid + auditId could act on the
    // victim's audit invitation (accept / decline / complete) — the body-
    // supplied brokerGtid was treated as the caller's identity. Now we
    // resolve the caller's tenantGtid from the JWT (via getCaller) and
    // compare the ticket's tenantGtid to the caller's tenantGtid. The body-
    // supplied brokerGtid is kept only for the audit-log description (it
    // must still match the caller's tenantGtid, otherwise we 404).
    const caller = getCaller(req);
    if (!caller.isAuthenticated || !caller.tenantGtid) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ ok: false, error: "invalid JSON body" }, { status: 400 });
    }
    const auditId = String(body.auditId || body.ticketId || "");
    const brokerGtid = String(body.brokerGtid || "");
    const action = String(body.action || "").toLowerCase();
    const notes = body.notes ? String(body.notes) : null;
    if (!auditId || !brokerGtid || !action) {
      return NextResponse.json(
        { ok: false, error: "auditId, brokerGtid, action required" },
        { status: 400 },
      );
    }
    // Body-supplied brokerGtid must match the caller's tenantGtid — otherwise
    // a caller could pass a victim's brokerGtid to misattribute the action.
    if (brokerGtid !== caller.tenantGtid) {
      return NextResponse.json(
        { ok: false, error: "brokerGtid does not match caller identity" },
        { status: 403 },
      );
    }
    const newStatusMap: Record<string, string> = {
      accept: "ACCEPTED",
      accepted: "ACCEPTED",
      decline: "DECLINED",
      declined: "DECLINED",
      complete: "COMPLETED",
      completed: "COMPLETED",
    };
    const newStatus = newStatusMap[action];
    if (!newStatus) {
      return NextResponse.json(
        { ok: false, error: `unsupported action: ${action}` },
        { status: 400 },
      );
    }

    const ticket = await db.feedbackTicket.findUnique({
      where: { id: auditId },
      select: { id: true, tenantGtid: true, subject: true, description: true },
    });
    if (!ticket) {
      return NextResponse.json({ ok: false, error: "audit invitation not found" }, { status: 404 });
    }
    // Compare to the JWT-resolved caller.tenantGtid (not body-supplied).
    if (ticket.tenantGtid !== caller.tenantGtid) {
      return NextResponse.json({ ok: false, error: "audit invitation does not belong to this broker" }, { status: 403 });
    }

    await db.feedbackTicket.update({
      where: { id: auditId },
      data: {
        status: newStatus,
        resolvedAt: ["ACCEPTED", "DECLINED", "COMPLETED"].includes(newStatus) ? new Date() : undefined,
        userAgent: notes || undefined,
      },
    });

    let activityId: string | undefined;
    try {
      const a = await db.activity.create({
        data: {
          tradeId: null,
          actorGtid: brokerGtid,
          action: `AUDIT_${newStatus}`,
          description: `Broker ${brokerGtid} ${action}ed audit ${auditId} (${ticket.subject || "—"})${notes ? ` — notes: ${notes}` : ""}`,
          type: "INFO",
        },
      });
      activityId = a.id;
    } catch { /* best-effort */ }

    return NextResponse.json({ ok: true, auditId, newStatus, activityId });
  } catch (e: any) {
    logger.error("[audit/invitations/POST] error:", e);
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
