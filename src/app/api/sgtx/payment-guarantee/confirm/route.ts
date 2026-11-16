// POST /api/sgtx/payment-guarantee/confirm — confirm a payment guarantee
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
//
// Body:
//   {
//     guaranteeId: string,              // required
//     confirmationMethod?: string,      // e.g., "SWIFT_MT760", "SWIFT_MT799", "MANUAL"
//     confirmationReference?: string
//   }
//
// Idempotent: re-confirming an already-confirmed guarantee returns 200 with
// idempotent=true.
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
    const govResult = await requireGovernor(req, { action: "sgtx.payment-guarantee.confirm", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const { guaranteeId, confirmationMethod, confirmationReference } = body || {};

    if (!guaranteeId) {
      return NextResponse.json({ error: "Missing required field: guaranteeId" }, { status: 400 });
    }

    const existing = await (db as any).paymentGuarantee.findUnique({
      where: { id: guaranteeId },
    });
    if (!existing) {
      return NextResponse.json({ error: "payment guarantee not found" }, { status: 404 });
    }

    if (existing.confirmed) {
      return NextResponse.json({
        ok: true,
        guaranteeId: existing.id,
        confirmed: true,
        confirmedAt: existing.confirmedAt,
        idempotent: true,
      });
    }

    const data: any = {
      confirmed: true,
      confirmedAt: new Date(),
    };
    if (confirmationMethod) data.confirmationMethod = confirmationMethod;
    if (confirmationReference) data.confirmationReference = confirmationReference;

    const updated = await (db as any).paymentGuarantee.update({
      where: { id: guaranteeId },
      data,
    });

    logger.info("[payment-guarantee/confirm] confirmed", {
      guaranteeId,
      method: confirmationMethod || null,
    });

    return NextResponse.json({
      ok: true,
      guaranteeId: updated.id,
      confirmed: true,
      confirmedAt: updated.confirmedAt,
    });
  } catch (e: any) {
    logger.error("[payment-guarantee/confirm] error", { error: e?.message || String(e) });
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
