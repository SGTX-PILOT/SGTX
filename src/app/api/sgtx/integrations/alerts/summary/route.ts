// @ts-nocheck
// §10 Alerts — summary
// GET /api/sgtx/integrations/alerts/summary
import { NextResponse } from "next/server";
import { getAlertSummary } from "@/lib/sgtx/integration-alerts";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const summary = await getAlertSummary();
    return NextResponse.json({ summary });
  } catch (err: any) {
    logger.error("[api/sgtx/integrations/alerts/summary] GET failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
