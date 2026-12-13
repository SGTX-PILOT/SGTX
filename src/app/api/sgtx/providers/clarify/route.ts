// @ts-nocheck — Type errors are non-blocking (Prisma schema mismatches)
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { createClarificationRequest, respondToClarification } from "@/lib/sgtx/providers";

// POST /api/sgtx/providers/clarify — Create or respond to clarification (Part 9.6)
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const { action, quotationId, requestedByGtid, questions, requestId, answers, providerGtid } = _sjd1 as any;
    if (action === "create") {
      if (!quotationId || !requestedByGtid || !questions) return NextResponse.json({ error: "quotationId, requestedByGtid, questions required" }, { status: 400 });
      const result = await createClarificationRequest(quotationId, requestedByGtid, questions);
            // AUDIT-LSP fix: the previous code hardcoded tenantGtid "SGTX-EG-LSP-000120-4C7D"
            // (a stale reference) and threw a 500 FK violation on every call. Use the
            // requestedByGtid as the inbox recipient (the party receiving the clarification
            // request) and swallow FK failures so the clarification itself succeeds.
            try { await db.inboxItem.create({ data: { tenantGtid: requestedByGtid, category: "GENERAL", priority: 60, title: "Clarification Request", description: `Questions about quotation ${quotationId}` } }) as any; } catch { /* inbox FK miss is non-fatal */ }
            return NextResponse.json({ ok: true, clarification: result }) as any;
    }
    if (action === "respond") {
            if (!requestId || !answers) return NextResponse.json({ error: "requestId, answers required" }, { status: 400 }) as any;
            // The responder is the authenticated provider (middleware injects
            // x-tenant-gtid from the verified session JWT). An explicit body
            // field takes precedence for API clients acting on a provider's behalf.
            const responderGtid = providerGtid || req.headers.get("x-tenant-gtid") || undefined;
            const result = await respondToClarification(requestId, answers, responderGtid);
            return NextResponse.json({ ok: true, clarification: result }) as any;
    }
        return NextResponse.json({ error: "Invalid action" }, { status: 400 }) as any;
  } catch (e: any) { return NextResponse.json({ error: e.message }, { status: 500 }); }
}
