// SGTX — Convert reservation to invoice / release reservation (Master Logistics Baseline §3).
// POST /api/sgtx/credit-agreement/convert  body: { reservationId, convertedInvoiceId }
//   → ATOMIC: outstandingCredit += amount AND reservation → CONVERTED in one
//     transaction (the §3 invariant: the same amount never counted twice).
// POST /api/sgtx/credit-agreement/convert  body: { action: "release", reservationId }
//   → release an ACTIVE reservation back to availability.
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { convertReservationToInvoice, releaseReservation } from "@/lib/sgtx/credit-agreement";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { safeJsonBody } = await import("@/lib/sgtx/safe-json");
    const { data: body, error } = await safeJsonBody(req);
    if (error) return NextResponse.json({ error: `invalid body: ${error}` }, { status: 400 });
    if (body?.action === "release") {
      const result = await releaseReservation(String(body?.reservationId || ""));
      if (!result.ok) return NextResponse.json({ error: result.reason, code: result.code }, { status: 400 });
      return NextResponse.json({ ok: true });
    }
    const result = await convertReservationToInvoice({
      reservationId: String(body?.reservationId || ""),
      convertedInvoiceId: String(body?.convertedInvoiceId || ""),
    });
    if (!result.ok) return NextResponse.json({ error: result.reason, code: result.code }, { status: 400 });
    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[api/credit-agreement/convert] POST failed", { error: e?.message });
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
