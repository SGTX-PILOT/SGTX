// @ts-nocheck
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
export const dynamic = "force-dynamic";

const CATEGORY_CRITICALITY: Record<string, number> = {
  DISPUTE: 100, COMPLIANCE: 90, REGULATORY_OVERSIGHT: 85, NEW_OFFER: 70,
  NEGOTIATION: 60, GENERAL: 40,
};


// v21.3 §32.5 — hand-off envelope v2 echo. Hand-off deliveries carry a
// deterministic "[WS-x.y] KIND" title and a structured description; this
// parser reconstructs the envelope fields for the UI (station id, action,
// evidence refs, idempotency key, Governor decision id, Loom hash) without
// any schema change. Commercial terms are never carried (32.8).
function parseHandoffEnvelope(item: any) {
  const m = /^\[WS-[0-9]+\.[0-9A-Z]+\] ([A-Z_]+) — /.exec(item.title || "");
  if (!m) return null;
  const parts = (item.description || "").split(" · ");
  const evidence = parts.find((x: string) => x.startsWith("Evidence: "));
  const governor = parts.find((x: string) => x.startsWith("Governor decision: "));
  const loom = parts.find((x: string) => x.startsWith("Loom: "));
  const idem = parts.find((x: string) => x.startsWith("Idempotency key: "));
  return {
    envelopeVersion: 2,
    stationId: (item.title as string).slice(1, item.title.indexOf("]")),
    kind: m[1],
    requiredAction: parts[0] || item.description,
    evidenceRefs: evidence ? evidence.replace("Evidence: ", "").split(", ") : [],
    governorDecisionId: governor ? governor.replace("Governor decision: ", "") : null,
    loomHash: loom ? loom.replace("Loom: ", "").replace(/…$/, "") : null,
    idempotencyKey: idem ? idem.replace("Idempotency key: ", "") : null,
    // §32.5: acknowledgement never changes station state.
    acknowledgementChangesState: false,
  };
}

export async function GET(req: NextRequest) {
  try {
    const tenantGtid = req.nextUrl.searchParams.get("tenantGtid");
    if (!tenantGtid) return NextResponse.json({ ok: false, error: "tenantGtid required" }, { status: 400 });
    // IDOR fix (task 5-b): the middleware injects `x-tenant-gtid` from the
    // verified session JWT. The query param must match it — otherwise any
    // valid JWT could read any tenant's inbox. Platform admins (ADMIN /
    // SGTX_ADMIN / PLATFORM_ADMIN) may legitimately inspect tenants (the
    // admin Registration Queue depends on this pattern).
    const callerGtid = req.headers.get("x-tenant-gtid");
    const callerRole = req.headers.get("x-role");
    const isAdmin = callerRole === "ADMIN" || callerRole === "SGTX_ADMIN" || callerRole === "PLATFORM_ADMIN";
    if (callerGtid !== tenantGtid && !isAdmin) {
      return NextResponse.json({ ok: false, error: "Cross-tenant access denied", code: "TENANT_SCOPE_VIOLATION" }, { status: 403 });
    }
    const limit = parseInt(req.nextUrl.searchParams.get("limit") || "20");
    const items = await db.inboxItem.findMany({
      // Only live items — dismissed and snoozed ones must not resurface
      // (same filter as /api/sgtx/inbox and the dashboard slice).
      where: {
        tenantGtid,
        dismissed: false,
        OR: [{ snoozedUntil: null }, { snoozedUntil: { lt: new Date() } }],
      },
      orderBy: { priority: "desc" }, take: limit * 2,
    });
    // Attach the trade USTN to trade-scoped items so portal surfaces (Smart
    // Inbox panel, inbox drawer) can deep-link — Simple Mode hand-offs
    // ([Simple Mode STEPKEY] titles) route to /trades/{ustn}/simple-mode.
    const tradeIds = [...new Set(items.map((i: any) => i.tradeId).filter(Boolean))] as string[];
    const tradesById = new Map<string, any>();
    if (tradeIds.length) {
      const trades = await db.trade.findMany({
        where: { id: { in: tradeIds } },
        select: { id: true, ustn: true },
      });
      for (const t of trades) tradesById.set(t.id, t);
    }
    const now = Date.now();
    const scored = items.map((item: any) => {
      const ageMs = now - new Date(item.createdAt).getTime();
      const ageHours = ageMs / (1000 * 60 * 60);
      let urgencyScore = 25;
      if (ageHours < 1) urgencyScore = 100;
      else if (ageHours < 6) urgencyScore = 75;
      else if (ageHours < 24) urgencyScore = 50;
      const criticalityScore = CATEGORY_CRITICALITY[item.category] || 50;
      const smartPriority = (item.priority * 0.4) + (50 * 0.3) + (urgencyScore * 0.2) + (criticalityScore * 0.1);
      const ustn = item.tradeId ? tradesById.get(item.tradeId)?.ustn ?? null : null;
      return { ...item, ustn, smartPriority: Math.round(smartPriority * 10) / 10, ageHours: Math.round(ageHours * 10) / 10, handoff: parseHandoffEnvelope(item) };
    }).sort((a: any, b: any) => b.smartPriority - a.smartPriority).slice(0, limit);
    return NextResponse.json({ ok: true, items: scored, count: scored.length });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e.message, items: [], count: 0 }, { status: 500 });
  }
}
