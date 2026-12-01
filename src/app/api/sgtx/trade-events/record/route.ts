// POST /api/sgtx/trade-events/record — Append a new event to the trade event
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// hash-chain graph.
//
// Body:
//   {
//     ustn?,                    // null for system-wide events
//     eventType,                // TRADE_REQUESTED | SGTX_FEE_PAID | ...
//     description?,
//     metadata?: object,        // any JSON-serializable object
//     actorGtid?,
//     source?                   // SYSTEM | USER | API | WEBHOOK | CRON (default "API")
//   }
//
// On success, the engine computes the eventHash from the previousHash + the
// event payload + createdAt, persists the row, and returns the full record.
//
// Response:
//   { ok, event: { id, ustn, eventType, eventHash, previousHash, createdAt, ... } }

import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { recordTradeEvent } from "@/lib/sgtx/trade-events";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.trade-events.record", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const {
      ustn = null,
      eventType,
      description,
      metadata,
      actorGtid,
      source = "API",
    } = body || {};

    if (!eventType) {
      return NextResponse.json({ error: "eventType is required" }, { status: 400 });
    }

    // Serialize metadata defensively — the engine will JSON.stringify it
    let serializedMeta: Record<string, any> | null = null;
    if (metadata && typeof metadata === "object") {
      try {
        serializedMeta = metadata;
      } catch {
        serializedMeta = null;
      }
    }

    const event = await recordTradeEvent({
      ustn,
      eventType,
      description,
      metadata: serializedMeta,
      actorGtid,
      source,
    });

    if (!event) {
      return NextResponse.json(
        { ok: false, error: "Failed to record trade event" },
        { status: 500 },
      );
    }

    return NextResponse.json({ ok: true, event });
  } catch (e: any) {
    logger.error("[trade-events/record] error", { error: e?.message || String(e) });
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
