// SGTX — §32 Logistics SLA: breach sweep (cron-able).
// POST /api/sgtx/logistics-sla/check-breaches
// No body required. CRON_SECRET-protected (route ends in /check-breaches, not
// /cron — so it is NOT auto-flagged as a cron route by middleware; callers
// still need a valid session JWT). Returns counts of newly-breached + escalated.
import { NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { checkBreaches } from "@/lib/sgtx/logistics-sla";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const result = await checkBreaches();
    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[api/logistics-sla/check-breaches] POST failed", { error: e?.message });
    return NextResponse.json({ ok: false, error: e?.message || "internal error" }, { status: 500 });
  }
}
