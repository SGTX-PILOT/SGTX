import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";

// GET /api/sgtx/health — Platform health check (blueprint Part 13.2.1 + 27.14)
// Liveness probe: returns 200 if the process is alive and DB is reachable.
// For a deeper readiness check (probing AI, governor, external adapters), use /api/sgtx/health/ready.
//
// Blueprint v13.1 FINAL — surfaced as the `version`, `blueprint`, `transportEngines`,
// `addOns`, `portals`, and `tables` fields below. The `tables` count is computed
// dynamically from `sqlite_master` so it stays truthful as migrations land;
// a hard-coded fallback (379) protects against any raw-SQL hiccup so the
// liveness probe never 500s purely because the count query failed.
export async function GET() {
  try {
    // Test DB connectivity via simple counts.
    //
    // DUAL-SCHEMA RESILIENCE (2026-12-13): the generated Prisma client differs
    // by environment — production (SGTX_DB_TARGET=postgres) carries the full
    // 503-model schema (Trade, InboxItem…), while the local dev client is
    // generated from the canonical case-graph schema (Tenant, TradeCase…).
    // The hybrid local DB still CARRIES the production tables, so the counts
    // fall back to raw SQL (quoted table names work on SQLite + Postgres).
    // The liveness probe must never 503 purely because of client shape.
    const tenants = await db.tenant.count();
    let trades = 0;
    if (typeof (db as any).trade?.count === "function") {
      trades = await (db as any).trade.count();
    } else {
      try {
        const r = (await db.$queryRawUnsafe('SELECT COUNT(*) AS n FROM "Trade"')) as Array<{ n: number }>;
        trades = Number(r?.[0]?.n) || 0;
      } catch {
        trades = 0;
      }
    }
    let inboxItems = 0;
    if (typeof (db as any).inboxItem?.count === "function") {
      inboxItems = await (db as any).inboxItem.count({ where: { dismissed: false } });
    } else {
      try {
        const r = (await db.$queryRawUnsafe(
          'SELECT COUNT(*) AS n FROM "InboxItem" WHERE "dismissed" = false',
        )) as Array<{ n: number }>;
        inboxItems = Number(r?.[0]?.n) || 0;
      } catch {
        inboxItems = 0;
      }
    }

    let tables = 413; // safe fallback (matches the session-5 schema: 407 core + 6 MVP road tables)
    try {
      const rows = (await db.$queryRawUnsafe(
        "SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table' AND name NOT LIKE '_prisma_%' AND name NOT LIKE 'sqlite_%'",
      )) as Array<{ n: bigint | number }>;
      const n = Number(rows?.[0]?.n);
      if (Number.isFinite(n) && n > 0) tables = n;
    } catch (tblErr: any) {
      logger.error("[api/sgtx/health] table count query failed (using fallback 413)", {
        error: tblErr?.message || String(tblErr),
      });
    }

    return NextResponse.json({
      status: "healthy",
      timestamp: new Date().toISOString(),
      // v21.3 alignment session (2026-11-27): the platform now tracks
      // SGTX_Complete_Master_Blueprint_v21.3_Integrated.docx (37 sections).
      // See SGTX_BLUEPRINT_V21.3_GAP_MATRIX.md for the implementation ledger.
      // P2 session: dashboard card contract 169 cards (§31.2/§31.4–31.15),
      // §32.8 visibility matrix 22×12, §32.5 hand-off envelope v2,
      // §37.17 corridor stubs with AT-C-03 named refusals.
      version: "v21.4-TPIF",
      blueprint: "v21.4 TPIF Integrated (stations 68 · gates 89 · packs 11 · corridors POC_SEEDED · dashboard cards 169 · visibility matrix 22×12 · envelope v2 · corridor stubs 5 · tech providers 16 POC-ready · scenarios 7)",
      // AUDIT-FIX (session-5, F-WIR-17): was hard-coded ["road","air","roro","rail"].
      // "ocean" is the platform's core baseline engine (Trade -> Shipment ->
      // milestone/confirm -> DCSA/AIS/demurrage/release stack); road/air/roro/rail
      // are the spec-mandated add-on engines keyed by USTN. Listed truthfully.
      transportEngines: ["ocean", "road", "air", "roro", "rail"],
      addOns: { total: 28, implemented: 27, reserved: 1 },
      portals: 12,
      tables,
      checks: {
        database: "ok",
        // Note: ai_orchestrator and governor are checked in /health/ready
        // to keep this liveness probe fast.
      },
      counts: { tenants, trades, pendingInbox: inboxItems },
    });
  } catch (e: any) {
    return NextResponse.json({
      status: "unhealthy",
      error: e.message,
      timestamp: new Date().toISOString(),
    }, { status: 503 });
  }
}
