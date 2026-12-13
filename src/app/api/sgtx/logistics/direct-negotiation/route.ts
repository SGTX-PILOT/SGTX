import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import {
  openDirectNegotiation,
  counterDirectOffer,
  acceptDirectOffer,
  withdrawDirectNegotiation,
  listDirectNegotiations,
} from "@/lib/sgtx/logistics-direct-negotiation";
import { getCaller } from "@/lib/sgtx/auth/caller";

export const dynamic = "force-dynamic";

// POST /api/sgtx/logistics/direct-negotiation
// v6.3 "direct negotiation with providers" — 1:1 saved-contact negotiation
// outside the Mode B RFQ broadcast.
//
// Body actions:
//   { action: "OPEN",   sellerGtid, providerGtid, serviceType, openingPrice,
//     currency?, ustn?, category?, note?, validUntil?, deadline? }
//   { action: "COUNTER", negotiationId, side, price, reason, currency?,
//     validUntil?, note? }        — reason ≥ 20 chars (gate)
//   { action: "ACCEPT", negotiationId }
//   { action: "WITHDRAW", negotiationId, reason }
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const caller = getCaller(req);
    const action = String(body.action || "").toUpperCase();

    if (action === "OPEN") {
      const result = await openDirectNegotiation({
        ustn: body.ustn,
        tradeId: body.tradeId,
        serviceType: body.serviceType,
        category: body.category,
        // Caller identity (middleware-injected) defaults the seller side.
        sellerGtid: body.sellerGtid || caller.tenantGtid || "",
        providerGtid: body.providerGtid || "",
        openingPrice: Number(body.openingPrice),
        currency: body.currency,
        validUntil: body.validUntil,
        note: body.note,
        deadline: body.deadline,
      });
      if (result && result.ok === false && result.error) {
        return NextResponse.json(result, { status: 422 });
      }
      return NextResponse.json({ ok: true, negotiation: result }, { status: 201 });
    }

    if (action === "COUNTER") {
      const result = await counterDirectOffer(
        String(body.negotiationId || ""),
        body.side === "PROVIDER" ? "PROVIDER" : "SELLER",
        Number(body.price),
        String(body.reason || ""),
        {
          currency: body.currency,
          validUntil: body.validUntil,
          note: body.note,
          actorGtid: caller.tenantGtid || body.actorGtid || undefined,
        },
      );
      if (result && result.ok === false && result.error) {
        return NextResponse.json(result, { status: 422 });
      }
      return NextResponse.json({ ok: true, negotiation: result });
    }

    if (action === "ACCEPT") {
      const result = await acceptDirectOffer(
        String(body.negotiationId || ""),
        caller.tenantGtid || body.accepterGtid || undefined,
      );
      if (result && result.ok === false && result.error) {
        return NextResponse.json(result, { status: 422 });
      }
      return NextResponse.json({ ok: true, negotiation: result });
    }

    if (action === "WITHDRAW") {
      const result = await withdrawDirectNegotiation(
        String(body.negotiationId || ""),
        String(body.reason || ""),
        caller.tenantGtid || body.actorGtid || undefined,
      );
      if (result && result.ok === false && result.error) {
        return NextResponse.json(result, { status: 422 });
      }
      return NextResponse.json({ ok: true, negotiation: result });
    }

    return NextResponse.json(
      { error: "action must be one of OPEN | COUNTER | ACCEPT | WITHDRAW" },
      { status: 400 },
    );
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

// GET /api/sgtx/logistics/direct-negotiation?ustn=&sellerGtid=&providerGtid=&status=
export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const negotiations = await listDirectNegotiations({
      ustn: sp.get("ustn") || undefined,
      sellerGtid: sp.get("sellerGtid") || undefined,
      providerGtid: sp.get("providerGtid") || undefined,
      status: sp.get("status") || undefined,
    });
    return NextResponse.json({ ok: true, count: negotiations.length, negotiations });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
