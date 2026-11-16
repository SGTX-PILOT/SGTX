// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
// §1 Payments — submit (PENDING → SUBMITTED)
// POST /api/sgtx/finance/payments/[id]/submit
import { NextResponse } from "next/server";
import { submitPayment } from "@/lib/sgtx/payment-engine";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    if (!id) {
      return NextResponse.json({ error: "id required" }, { status: 400 });
    }
    const payment = await submitPayment(id);
    return NextResponse.json({ payment });
  } catch (err: any) {
    logger.error("[api/finance/payments/[id]/submit] POST failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
