// POST /api/sgtx/back-to-back-lc/create — create a back-to-back LC
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
//
// Body:
//   {
//     primaryLcId?: string,
//     secondaryLcId?: string,
//     buyerGtid: string,           // required
//     sellerGtid: string,          // required
//     supplierGtid: string,        // required
//     amount: number,              // required — positive
//     currency: string,            // required — e.g., USD
//     status?: string              // optional — default PENDING
//   }
//
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.back-to-back-lc.create", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const {
      primaryLcId,
      secondaryLcId,
      buyerGtid,
      sellerGtid,
      supplierGtid,
      amount,
      currency,
      status,
    } = body || {};

    const missing: string[] = [];
    if (!buyerGtid) missing.push("buyerGtid");
    if (!sellerGtid) missing.push("sellerGtid");
    if (!supplierGtid) missing.push("supplierGtid");
    if (!currency) missing.push("currency");
    if (amount == null) missing.push("amount");
    if (missing.length > 0) {
      return NextResponse.json(
        { error: `Missing required fields: ${missing.join(", ")}` },
        { status: 400 },
      );
    }

    const amt = Number(amount);
    if (isNaN(amt) || amt <= 0) {
      return NextResponse.json({ error: "amount must be a positive number" }, { status: 400 });
    }

    const data: any = {
      buyerGtid: String(buyerGtid).trim(),
      sellerGtid: String(sellerGtid).trim(),
      supplierGtid: String(supplierGtid).trim(),
      amount: +amt.toFixed(2),
      currency: String(currency).trim(),
      status: status || "PENDING",
    };
    if (primaryLcId) data.primaryLcId = primaryLcId;
    if (secondaryLcId) data.secondaryLcId = secondaryLcId;

    const lc = await (db as any).backToBackLc.create({ data });

    logger.info("[back-to-back-lc/create] created", {
      lcId: lc.id,
      buyerGtid: data.buyerGtid,
      sellerGtid: data.sellerGtid,
      supplierGtid: data.supplierGtid,
      amount: data.amount,
      currency: data.currency,
    });

    return NextResponse.json({ ok: true, lcId: lc.id, status: data.status });
  } catch (e: any) {
    logger.error("[back-to-back-lc/create] error", { error: e?.message || String(e) });
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
