// SGTX — Reserve credit (Master Logistics Baseline §3).
// POST /api/sgtx/credit-agreement/reserve  body: {
//   agreementId, debtorPartyGtid, reference, amount, notes?
// }
// Atomic against concurrent reservations; entity-isolation + standing gated.
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { reserveCredit } from "@/lib/sgtx/credit-agreement";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { safeJsonBody } = await import("@/lib/sgtx/safe-json");
    const { data: body, error } = await safeJsonBody(req);
    if (error) return NextResponse.json({ error: `invalid body: ${error}` }, { status: 400 });
    const result = await reserveCredit({
      agreementId: String(body?.agreementId || ""),
      debtorPartyGtid: String(body?.debtorPartyGtid || ""),
      reference: String(body?.reference || ""),
      amount: Number(body?.amount ?? 0),
      notes: body?.notes ? String(body.notes) : undefined,
    });
    if (!result.ok) {
      const status =
        result.code === "SERVICE_HOLD" ? 423
        : result.code === "INSUFFICIENT_CREDIT" ? 422
        : result.code === "ENTITY_ISOLATION" ? 403
        : 400;
      return NextResponse.json({ error: result.reason, code: result.code }, { status });
    }
    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[api/credit-agreement/reserve] POST failed", { error: e?.message });
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
