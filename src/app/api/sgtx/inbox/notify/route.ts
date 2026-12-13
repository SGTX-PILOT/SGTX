import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { logger } from "@/lib/sgtx/logger";
import { db } from "@/lib/db";
import { mapDomainError } from "@/lib/sgtx/http-error-map";

// POST /api/sgtx/inbox/notify — create a Smart Inbox item for a target tenant.
//
// DYNAMIC-3 companion: portal screens (e.g. the Contract Signing
// "Logistics Addenda — Remind" button) previously had no way to actually
// notify a counterparty/provider — the button was a no-op. This route gives
// them a real, auditable notification primitive (same InboxItem table the
// quote/counter + extension routes write into).
//
// Body:
//   {
//     tenantGtid: string,   // target tenant (required)
//     ustn?: string,        // optional trade linkage
//     category?: string,    // default "GENERAL"
//     priority?: number,    // default 70 (0-100)
//     title: string,        // required
//     description: string,  // required
//     ctaLabel?: string,
//   }
export const dynamic = "force-dynamic";

const ALLOWED_CATEGORIES = new Set([
  "NEEDS_SIGNATURE",
  "NEEDS_APPROVAL",
  "NEEDS_DOCUMENT",
  "NEEDS_PAYMENT",
  "SHIPMENT_ALERT",
  "NEW_OFFER",
  "NEGOTIATION",
  "COMPLIANCE",
  "CONTRACT",
  "ONBOARDING",
  "FINANCING_PRE_CLEARANCE",
  "REGULATORY_OVERSIGHT",
  "GENERAL",
]);

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, {
      action: "sgtx.inbox.notify",
      actorGtid: body?.actorGtid || body?.senderGtid,
      resourceUstn: body?.ustn,
      payload: body,
    });
    if (govResult) return govResult;

    const { tenantGtid, ustn, title, description } = body || {};
    if (!tenantGtid || typeof tenantGtid !== "string") {
      return NextResponse.json({ error: "tenantGtid required" }, { status: 400 });
    }
    if (!title || typeof title !== "string") {
      return NextResponse.json({ error: "title required" }, { status: 400 });
    }
    if (!description || typeof description !== "string") {
      return NextResponse.json({ error: "description required" }, { status: 400 });
    }

    // Target tenant must exist (InboxItem.tenantGtid is a real FK).
    const target = await db.tenant.findUnique({
      where: { gtid: tenantGtid },
      select: { gtid: true },
    });
    if (!target) {
      return NextResponse.json({ error: `Target tenant ${tenantGtid} not found` }, { status: 404 });
    }

    // Resolve ustn → tradeId (best-effort; an unknown ustn simply drops linkage).
    let tradeId: string | null = null;
    if (ustn && typeof ustn === "string") {
      const trade = await db.trade.findUnique({
        where: { ustn },
        select: { id: true },
      });
      tradeId = trade?.id || null;
    }

    const category = ALLOWED_CATEGORIES.has(String(body.category))
      ? String(body.category)
      : "GENERAL";
    const priority = Math.max(0, Math.min(100, Number(body.priority) || 70));

    const item = await db.inboxItem.create({
      data: {
        tenantGtid,
        tradeId,
        category,
        priority,
        title: String(title).slice(0, 200),
        description: String(description).slice(0, 500),
        ctaLabel: body.ctaLabel ? String(body.ctaLabel).slice(0, 40) : null,
      },
    });

    logger.info("[api/sgtx/inbox/notify] inbox item created", {
      itemId: item.id,
      tenantGtid,
      category,
      ustn: ustn || null,
    });

    return NextResponse.json(
      { ok: true, itemId: item.id, tenantGtid, category, priority, ustn: ustn || null },
      { status: 201 },
    );
  } catch (err: any) {
    logger.error("[api/sgtx/inbox/notify] POST failed", { error: err?.message });
    const __mapped = mapDomainError(err);
    return NextResponse.json({ error: __mapped.message }, { status: __mapped.status });
  }
}
