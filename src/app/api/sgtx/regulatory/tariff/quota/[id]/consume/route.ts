// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// SGTX Phase 2 §3 — Tariff Quota consumption API
//   POST /api/sgtx/regulatory/tariff/quota/[id]/consume
//   Body: { consumedQuantity }
//   Returns: the updated TariffRule row.
import { NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { applyQuotaConsumption } from "@/lib/sgtx/tariff";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    if (!id) {
      return NextResponse.json({ error: "id required" }, { status: 400 });
    }
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.regulatory.tariff.quota.id.consume", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "request body required" },
        { status: 400 },
      );
    }
    const consumedQuantity = Number(body.consumedQuantity);
    if (!Number.isFinite(consumedQuantity) || consumedQuantity < 0) {
      return NextResponse.json(
        { error: "consumedQuantity must be a non-negative number" },
        { status: 400 },
      );
    }
    const rule = await applyQuotaConsumption(id, consumedQuantity);
    return NextResponse.json({ rule });
  } catch (err: any) {
    logger.error(
      "[api/sgtx/regulatory/tariff/quota/[id]/consume] POST failed",
      { error: err?.message },
    );
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
