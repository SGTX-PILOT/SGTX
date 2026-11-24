import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { db } from "@/lib/db";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { onCustomsCleared } from "@/lib/sgtx/state-vector/event-spine";
import { logger } from "@/lib/sgtx/logger";
// DOMAIN→WORKFLOW EVENT BRIDGE (task 4-b) — a cleared customs declaration
// must also write the canonical CUSTOMS_RELEASED (G6) TradeEvent so the 11-step
// workflow (computed from TradeEvent rows) reflects real domain state.
import { bridgeDomainEvent } from "@/lib/sgtx/workflow/domain-event-bridge";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const { ustn, approvedByGtid, notes } = _sjd1 as any;
    if (!ustn) return NextResponse.json({ error: "ustn required" }, { status: 400 });

    // P0 FIX: Governor enforcement — customs clearance is a protected state transition
    const govResult = await requireGovernor(req, {
      action: "clearance.approve",
      actorGtid: approvedByGtid,
      resourceUstn: ustn,
      payload: { ustn, approvedByGtid, notes },
    });
    if (govResult) return govResult;

    await db.customsDeclaration.updateMany({ where: { trade: { ustn } }, data: { status: "CLEARED", clearedAt: new Date() } });
    // ── EVENT-SPINE WIRING (P0 harmony fix) ──
    // Customs clearance complete → advance the regulatory state-vector domain
    // from PENDING → COMPLETED so the unified finalityClass/transactionHealth
    // view reflects cross-portal progress. Non-fatal — never breaks clearance.
    await onCustomsCleared(ustn, `Customs cleared by ${approvedByGtid || "GOV"}`);

    // ── DOMAIN→WORKFLOW EVENT BRIDGE (task 4-b) ─────────────────────────
    // The primary write (declarations → CLEARED) succeeded above. Mirror it
    // into the canonical chain as CUSTOMS_RELEASED (G6). Regime gate: G6 models
    // the IMPORT-side release of cargo — bridge when an IMPORT declaration
    // exists for this USTN, or when no declarations exist at all (regime
    // undeterminable). An EXPORT-only clearance must NOT fire CUSTOMS_RELEASED.
    // Idempotent + never throws — a bridge failure NEVER fails the clearance.
    try {
      const declarations = await db.customsDeclaration.findMany({
        where: { trade: { ustn } },
        select: { id: true, regime: true },
      });
      const hasImport = declarations.some((d) => String(d.regime || "").toUpperCase() === "IMPORT");
      const hasExportOnly =
        declarations.length > 0 &&
        declarations.every((d) => String(d.regime || "").toUpperCase() === "EXPORT");
      if (hasImport || declarations.length === 0) {
        await bridgeDomainEvent({
          ustn,
          eventType: "CUSTOMS_RELEASED",
          description:
            declarations.length > 0
              ? `Customs cleared — cargo released (declaration${declarations.length === 1 ? "" : "s"} ${declarations.map((d) => d.id).join(", ")})`
              : "Customs cleared — no declaration rows on file for this USTN",
          actorGtid: approvedByGtid || null,
          source: "CBR",
          metadata: {
            declarations: declarations.map((d) => ({ id: d.id, regime: d.regime })),
            notes: notes || null,
          },
        });
      } else if (hasExportOnly) {
        logger.info("[clearance/approve] EXPORT-only clearance — CUSTOMS_RELEASED (G6) not bridged", { ustn });
      }
    } catch (bridgeErr: any) {
      logger.warn("[clearance/approve] domain-event bridge failed (non-blocking)", {
        ustn,
        error: bridgeErr?.message || String(bridgeErr),
      });
    }

    return NextResponse.json({ ok: true, ustn, status: "CLEARED", clearedAt: new Date().toISOString() });
  } catch (e: any) { return NextResponse.json({ error: e.message }, { status: 500 }); }
}
