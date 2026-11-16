// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// §2b Financier Relationships — platform-wide approve financing entity
// POST /api/sgtx/finance/financiers/approve  body: { financierGtid, authorizedBy, creditLimitUsd? }
import { NextResponse } from "next/server";
import { approveFinancierEntity } from "@/lib/sgtx/financier-relationship";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.finance.financiers.approve", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "invalid body" }, { status: 400 });
    }
    if (!body.financierGtid || !body.authorizedBy) {
      return NextResponse.json(
        { error: "financierGtid and authorizedBy required" },
        { status: 400 },
      );
    }
    const scope: any = {};
    if (body.creditLimitUsd != null) {
      scope.creditLimitUsd = Number(body.creditLimitUsd);
    }
    const relationship = await approveFinancierEntity(
      body.financierGtid,
      body.authorizedBy,
      Object.keys(scope).length > 0 ? scope : undefined,
    );
    return NextResponse.json({ relationship });
  } catch (err: any) {
    logger.error("[api/finance/financiers/approve] POST failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
