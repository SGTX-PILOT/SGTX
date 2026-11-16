// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// SGTX v13.1 Art 129 — Stage 3: Proforma Invoice
// GET  /api/sgtx/proforma   — list (filter: ?ustn=&sellerGtid=&buyerGtid=&status=)
// POST /api/sgtx/proforma   — create a DRAFT proforma
import { NextResponse } from "next/server";
import {
  createProforma,
  listProformas,
} from "@/lib/sgtx/proforma";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const ustn = url.searchParams.get("ustn") || undefined;
    const sellerGtid = url.searchParams.get("sellerGtid") || undefined;
    const buyerGtid = url.searchParams.get("buyerGtid") || undefined;
    const status = url.searchParams.get("status") || undefined;
    const rows = await listProformas({
      ustn: ustn || undefined,
      sellerGtid: sellerGtid || undefined,
      buyerGtid: buyerGtid || undefined,
      status: status || undefined,
    });
    return NextResponse.json({
      ok: true,
      proformas: rows,
      count: rows.length,
      filter: { ustn, sellerGtid, buyerGtid, status },
    });
  } catch (err: any) {
    logger.error("[api/sgtx/proforma] GET failed", {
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
    const govResult = await requireGovernor(req, { action: "sgtx.proforma", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "invalid body" }, { status: 400 });
    }
    const required = ["ustn", "tradeId", "sellerGtid", "buyerGtid", "incoterm", "items"];
    for (const f of required) {
      if (body[f] === undefined || body[f] === null || body[f] === "") {
        return NextResponse.json(
          { error: `${f} required` },
          { status: 400 },
        );
      }
    }
    const proforma = await createProforma({
      ustn: body.ustn,
      tradeId: body.tradeId,
      sellerGtid: body.sellerGtid,
      buyerGtid: body.buyerGtid,
      items: body.items,
      currency: body.currency,
      incoterm: body.incoterm,
      validUntil: body.validUntil || null,
      paymentTerms: body.paymentTerms || null,
      deliveryTerms: body.deliveryTerms || null,
      bankDetails: body.bankDetails || null,
      taxAmount: body.taxAmount,
    });
    if (!proforma) {
      return NextResponse.json(
        { error: "failed to create proforma invoice" },
        { status: 500 },
      );
    }
    return NextResponse.json({ ok: true, proforma }, { status: 201 });
  } catch (err: any) {
    logger.error("[api/sgtx/proforma] POST failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
