// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// SGTX Phase 2 §7 ADMIN — Tariff Rules API
//   GET  /api/sgtx/regulatory/tariff/rules — list rules
//       Query: ?hs6=&jurisdictionId=&originCountry=&tariffType=&agreementId=
//   POST /api/sgtx/regulatory/tariff/rules — upsert a rule
import { NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { listTariffRules, upsertTariffRule } from "@/lib/sgtx/tariff";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

// GET — list TariffRule rows (only IN_FORCE within effective date window).
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const hs6 = url.searchParams.get("hs6") || undefined;
    const jurisdictionId = url.searchParams.get("jurisdictionId") || undefined;
    const originCountry = url.searchParams.get("originCountry") || undefined;
    const tariffType = url.searchParams.get("tariffType") || undefined;
    const agreementId = url.searchParams.get("agreementId") || undefined;

    const rules = await listTariffRules({
      hs6,
      jurisdictionId,
      originCountry,
      tariffType,
      agreementId,
    });
    return NextResponse.json({ rules, count: rules.length });
  } catch (err: any) {
    logger.error("[api/sgtx/regulatory/tariff/rules] GET failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

// POST — upsert a TariffRule (find-then-upsert keyed on
// (tariffType, hsCode, jurisdictionId, originCountry, agreementId)).
export async function POST(req: Request) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.regulatory.tariff.rules", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "request body required" },
        { status: 400 },
      );
    }
    if (!body.tariffType || !body.hsCode || !body.hs6) {
      return NextResponse.json(
        { error: "tariffType, hsCode and hs6 required" },
        { status: 400 },
      );
    }
    const rule = await upsertTariffRule(body);
    return NextResponse.json({ rule });
  } catch (err: any) {
    logger.error("[api/sgtx/regulatory/tariff/rules] POST failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
