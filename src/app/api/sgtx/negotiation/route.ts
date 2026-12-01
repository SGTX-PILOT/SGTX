// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// SGTX v13.1 Art 129 — Stage 1: Negotiation
// GET  /api/sgtx/negotiation            — list negotiations (optional ?ustn=)
// POST /api/sgtx/negotiation            — create a new negotiation round
import { NextResponse } from "next/server";
import {
  createNegotiation,
  listNegotiations,
  expireStaleNegotiations,
} from "@/lib/sgtx/negotiation";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const ustn = url.searchParams.get("ustn") || undefined;
    // Opportunistically expire stale negotiations on each list call.
    // Best-effort — non-blocking.
    try {
      await expireStaleNegotiations();
    } catch {
      // swallow — never break the list call
    }
    const rows = await listNegotiations(ustn);
    return NextResponse.json({
      ok: true,
      negotiations: rows,
      count: rows.length,
      filter: ustn ? { ustn } : null,
    });
  } catch (err: any) {
    logger.error("[api/sgtx/negotiation] GET failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

export async function POST(req: Request) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.negotiation", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "invalid body" }, { status: 400 });
    }
    if (!body.ustn || typeof body.ustn !== "string") {
      return NextResponse.json({ error: "ustn required" }, { status: 400 });
    }
    if (!body.tradeId || typeof body.tradeId !== "string") {
      return NextResponse.json({ error: "tradeId required" }, { status: 400 });
    }
    if (!body.proposedBy || typeof body.proposedBy !== "string") {
      return NextResponse.json(
        { error: "proposedBy required" },
        { status: 400 },
      );
    }
    if (!body.proposalType || typeof body.proposalType !== "string") {
      return NextResponse.json(
        { error: "proposalType required" },
        { status: 400 },
      );
    }
    if (
      body.proposalDetails === undefined ||
      body.proposalDetails === null
    ) {
      return NextResponse.json(
        { error: "proposalDetails required" },
        { status: 400 },
      );
    }
    const negotiation = await createNegotiation({
      ustn: body.ustn,
      tradeId: body.tradeId,
      proposedBy: body.proposedBy,
      proposalType: body.proposalType,
      proposalDetails: body.proposalDetails,
      expiresAt: body.expiresAt || null,
    });
    if (!negotiation) {
      return NextResponse.json(
        { error: "failed to create negotiation" },
        { status: 500 },
      );
    }
    return NextResponse.json({ ok: true, negotiation }, { status: 201 });
  } catch (err: any) {
    logger.error("[api/sgtx/negotiation] POST failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
