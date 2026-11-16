// SGTX Platform — Part 18: Egyptian PDPL Compliance — List Breach Notifications
// GET /api/sgtx/pdpl/breaches → { breaches }
import { NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { db } from "@/lib/db";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export async function GET() {
  try {
    const breaches = await db.dataBreachNotification.findMany({
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ breaches });
  } catch (e: any) {
    logger.error("[pdpl/breaches GET]", e);
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
