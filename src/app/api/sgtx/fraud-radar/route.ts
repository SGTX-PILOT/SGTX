// ═══════════════════════════════════════════════════════════════════════════
// SGTX — Trade Fraud Radar API (2026-11-18 innovation cycle)
// ═══════════════════════════════════════════════════════════════════════════
//
// GET  /api/sgtx/fraud-radar → latest persisted scan + findings
// POST /api/sgtx/fraud-radar → run a new deterministic network scan
//
// Surfaces on the GOV / Bank / Admin portals. Every finding is computed
// from real Prisma rows with zero randomness (see the fraud-graph lib).
// ═══════════════════════════════════════════════════════════════════════════
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { runFraudRadarScan, getLatestFraudRadar } from "@/lib/sgtx/fraud-graph";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const result = await getLatestFraudRadar();
    return NextResponse.json({ ok: true, ...result });
  } catch (e: any) {
    logger.error("[api/fraud-radar] GET failed", { error: e?.message });
    const __mapped = mapDomainError(e);
    return NextResponse.json({ error: __mapped.message }, { status: __mapped.status });
  }
}

export async function POST(req: NextRequest) {
  try {
    const result = await runFraudRadarScan();
    return NextResponse.json({ ok: true, ...result });
  } catch (e: any) {
    logger.error("[api/fraud-radar] POST failed", { error: e?.message });
    const __mapped = mapDomainError(e);
    return NextResponse.json({ error: __mapped.message }, { status: __mapped.status });
  }
}
