// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
// §1 Payments — process (SUBMITTED → PROCESSING)
// POST /api/sgtx/finance/payments/[id]/process
import { NextResponse } from "next/server";
import { processPayment } from "@/lib/sgtx/payment-engine";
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
    const payment = await processPayment(id);
    return NextResponse.json({ payment });
  } catch (err: any) {
    logger.error("[api/finance/payments/[id]/process] POST failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
