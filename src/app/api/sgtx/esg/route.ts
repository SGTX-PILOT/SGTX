// ═══════════════════════════════════════════════════════════════════════════
// SGTX — ESG Carbon Ledger API (2026-11-18 innovation cycle)
// ═══════════════════════════════════════════════════════════════════════════
//
// GET  /api/sgtx/esg → network ESG aggregates + ledger entries
// POST /api/sgtx/esg  body: { ustn? } → compute one trade (or all trades
//      when no ustn) using the canonical SGTX-CARBON-2.0 model and persist
//      to the CarbonLedgerEntry ledger.
// ═══════════════════════════════════════════════════════════════════════════
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { computeTradeCarbonEntry, computeAllTradeCarbon, getEsgLedger } from "@/lib/sgtx/esg";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const ledger = await getEsgLedger();
    return NextResponse.json({ ok: true, ...ledger });
  } catch (e: any) {
    logger.error("[api/esg] GET failed", { error: e?.message });
    const __mapped = mapDomainError(e);
    return NextResponse.json({ error: __mapped.message }, { status: __mapped.status });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { safeJsonBody } = await import("@/lib/sgtx/safe-json");
    const { data: body, error } = await safeJsonBody(req);
    if (error) return NextResponse.json({ error: `invalid body: ${error}` }, { status: 400 });

    const ustn = body?.ustn ? String(body.ustn) : null;
    if (ustn) {
      const result = await computeTradeCarbonEntry(ustn);
      if (!result) {
        return NextResponse.json(
          { error: `No computable trade ${ustn} (must be CONTRACT_SIGNED/IN_EXECUTION/DELIVERED/SETTLED with gross weight)` },
          { status: 404 },
        );
      }
      return NextResponse.json({ ok: true, ...result });
    }

    const result = await computeAllTradeCarbon();
    return NextResponse.json({ ok: true, ...result });
  } catch (e: any) {
    logger.error("[api/esg] POST failed", { error: e?.message });
    const __mapped = mapDomainError(e);
    return NextResponse.json({ error: __mapped.message }, { status: __mapped.status });
  }
}
