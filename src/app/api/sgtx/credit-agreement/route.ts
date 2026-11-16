// SGTX — Logistics credit agreement engine endpoints (Master Logistics Baseline §3).
//   POST /api/sgtx/credit-agreement/register  — register a signed agreement
//   GET  /api/sgtx/credit-agreement/availability?agreementId=CA-... — Available = Limit − Outstanding − Reservations
//   POST /api/sgtx/credit-agreement/reserve   — atomically reserve credit for a shipment/leg/order
//   POST /api/sgtx/credit-agreement/convert   — atomically convert a reservation into an outstanding invoice
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import {
  registerCreditAgreement,
  getCreditAvailability,
  reserveCredit,
  convertReservationToInvoice,
  releaseReservation,
} from "@/lib/sgtx/credit-agreement";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const agreementId = req.nextUrl.searchParams.get("agreementId");
    if (!agreementId) {
      return NextResponse.json({ error: "agreementId query parameter required" }, { status: 400 });
    }
    const availability = await getCreditAvailability(agreementId);
    if (!availability) {
      return NextResponse.json({ error: "AGREEMENT_NOT_FOUND" }, { status: 404 });
    }
    return NextResponse.json(availability);
  } catch (e: any) {
    logger.error("[api/credit-agreement] GET failed", { error: e?.message });
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
