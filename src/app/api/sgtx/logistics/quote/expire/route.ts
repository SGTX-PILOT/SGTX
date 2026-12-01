// POST /api/sgtx/logistics/quote/expire
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
// Cron endpoint: find quotes past validUntil → EXPIRED; within 24h →
// RECONFIRM_REQUIRED. Safe to call repeatedly (idempotent updateMany).

import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { expireLogisticsQuotes } from "@/lib/sgtx/logistics";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    // Cron endpoints typically have no caller header; allow anonymous.
    const result = await expireLogisticsQuotes();
    return NextResponse.json({ ok: true, ...result });
  } catch (e: any) {
    logger.error("[logistics/quote/expire] error:", e);
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

export async function GET() {
  try {
    const result = await expireLogisticsQuotes();
    return NextResponse.json({ ok: true, ...result });
  } catch (e: any) {
    logger.error("[logistics/quote/expire] GET error:", e);
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
