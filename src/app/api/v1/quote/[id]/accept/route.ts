// @ts-nocheck
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { fireSpineEvent } from "@/lib/sgtx/event-spine/wiring";
export const dynamic = "force-dynamic";
// POST /api/v1/quote/{id}/accept — Quote acceptance (v18 §8.2.22)
interface CallerPayload { gtid?: string; tenantGtid?: string; role?: string; }
function getCaller(req: NextRequest): CallerPayload | null { const raw = req.headers.get("x-sgtx-payload"); if (!raw) return null; try { return JSON.parse(raw); } catch { return null; } }
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    // Next.js 16 — `params` is a Promise and must be unwrapped before use
    // (the previous direct `params.id` access silently resolved to undefined
    // and logged a sync-dynamic-apis error).
    const { id: quoteId } = await params;
    const caller = getCaller(req);
    if (!caller?.gtid) return NextResponse.json({ error: "Authentication required" }, { status: 401, headers: { "X-SGTX-Version": "v18.0" } });
    let body: any = {}; try { body = await req.json(); } catch {}

    // L6 (2026-11-18) — event-spine wiring: quote acceptance by a buyer is a
    // canonical QUOTE_ACCEPTED event. Resolve the quote's USTN (best-effort)
    // so the event lands on the trade's hash chain; fall back to the body's
    // ustn, then null (an unchained but still hashed+idempotent event).
    let quoteUstn: string | null = null;
    try {
      const { freshDb } = await import("@/lib/db-fresh");
      const quoteRow = await freshDb.serviceQuotation.findUnique({ where: { id: quoteId }, select: { ustn: true } });
      quoteUstn = quoteRow?.ustn ?? null;
    } catch (e: any) {
      logger.warn("[v1/quote/[id]/accept] quote USTN lookup failed (non-fatal):", { error: e?.message });
    }
    const ustnForSpine = quoteUstn || (typeof body?.ustn === "string" ? body.ustn.toUpperCase() : null);
    fireSpineEvent({
      ustn: ustnForSpine,
      eventType: "QUOTE_ACCEPTED",
      eventTypeCategory: "ASSERTION",
      sourceSystem: "SGTX",
      actor: caller.gtid,
      sourceReference: quoteId,
      evidenceReference: [quoteId],
      authorizationContext: {
        quote_id: quoteId,
        accepted_by: caller.gtid,
        resolved_ustn: ustnForSpine,
      },
      idempotencyKey: `quote-accepted:${quoteId}`,
      notes: `Quote ${quoteId} accepted by ${caller.gtid}${ustnForSpine ? ` for USTN ${ustnForSpine}` : " (USTN unresolved)"}.`,
    }, "[v1/quote/[id]/accept]");

    return NextResponse.json({ quote_id: quoteId, accepted_by: caller.gtid, status: "ACCEPTED", accepted_at: new Date().toISOString(), body }, { headers: { "X-SGTX-Version": "v18.0" } });
  } catch (e: any) { return NextResponse.json({ error: "Quote acceptance failed" }, { status: 503, headers: { "X-SGTX-Version": "v18.0" } }); }
}
