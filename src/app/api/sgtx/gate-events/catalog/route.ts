// SGTX — §15 Gate Events: catalogue — the 7 event types, 8 evidence sources,
// and the provenance/idempotency rules (manual fallback requires operatorGtid
// + limitations; §27 business-identity dedup).
// GET /api/sgtx/gate-events/catalog
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { getGateEventCatalog } from "@/lib/sgtx/gate-events";

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest) {
  try {
    const result = await getGateEventCatalog();
    if (!result.ok) return NextResponse.json({ ok: false, error: result.reason }, { status: 400 });
    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[api/gate-events/catalog] GET failed", { error: e?.message });
    return NextResponse.json({ ok: false, error: e?.message || "internal error" }, { status: 500 });
  }
}
