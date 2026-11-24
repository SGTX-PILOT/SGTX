// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — Neon Postgres analytics-replica sync (direct SQL via pg)
// ═══════════════════════════════════════════════════════════════════════════════
// PURPOSE: mirror the local SQLite demo/platform data for the Cycle-1 + Cycle-2
// innovation surfaces into the Neon Postgres analytics read-replica, so the
// analytics layer (neon-rest.ts / any BI tooling) can query real feature data.
//
// Design (mirrors the certified Turso sync posture):
//   - ADDITIVE ONLY: INSERT ... ON CONFLICT (id) DO NOTHING. Never UPDATE,
//     never DELETE — the replica keeps whatever it already has.
//   - Idempotent: re-running produces the same state.
//   - Parameterized queries only (no interpolation).
//   - Type mapping: SQLite INTEGER 0/1 → Postgres boolean; everything else
//     passes through (ISO strings land in timestamp columns natively).
//
// Usage:
//   set -a && . ./.env && set +a && bun run scripts/neon-sync-analytics.ts
// (NEON_DATABASE_URL must be set — the same var prisma.config-postgres.ts reads.)
// ═══════════════════════════════════════════════════════════════════════════════
import { createClient } from "@libsql/client";
import pg from "pg";

const NEON_URL = process.env.NEON_DATABASE_URL || process.env.DATABASE_URL_POSTGRES || "";
const SQLITE_FILE = "/home/z/my-project/db/custom.db";

// The analytics-relevant tables: Cycle-1 + Cycle-2 innovation surfaces, plus the
// join context (tenants/trades) needed for analytics queries to make sense.
const TABLES = [
  "Tenant",
  "Trade",
  "QuorumSignoff",
  "CarbonLedgerEntry",
  "FraudRadarScan",
  "FraudRadarFinding",
  "CanonicalEvent",
  "FinancingAuction",
  "AuctionBid",
  "SettlementObligation",
  "SagaStep",
  "InsuranceQuote",
  "DocumentCheck",
  "DiscountOffer",
  "TraceabilityEvent",
  "EblCustodyRecord",
  "ReputationVote",
];

async function main() {
  if (!NEON_URL) {
    console.error("NEON_DATABASE_URL not set — source .env first (set -a && . ./.env && set +a)");
    process.exit(2);
  }
  const local = createClient({ url: `file:${SQLITE_FILE}` });
  const pool = new pg.Pool({ connectionString: NEON_URL, max: 2 });

  let total = 0;
  for (const table of TABLES) {
    try {
      // Column list from BOTH sides (source order = local SQLite)
      const localCols = (await local.execute(`PRAGMA table_info('${table}')`)).rows.map((r: any) => String(r[1]));
      if (!localCols.length) { console.log(`${table}: not in local DB — skipped`); continue; }

      // Postgres column types (for boolean conversion)
      const colTypes = new Map<string, string>();
      const typeRes = await pool.query(
        `SELECT column_name, data_type FROM information_schema.columns WHERE table_schema='public' AND table_name=$1`,
        [table],
      );
      if (typeRes.rowCount === 0) { console.log(`${table}: table missing on Neon — skipped (run db:push-postgres first)`); continue; }
      for (const row of typeRes.rows) colTypes.set(row.column_name, row.data_type);

      // Only columns present on BOTH sides
      const cols = localCols.filter((c) => colTypes.has(c));

      // ── PRE-FILTER to NEW rows only (2026-11-21 root-cause fix) ──────
      // `INSERT … ON CONFLICT DO NOTHING` in a MULTI-ROW batch still validates
      // NOT NULL constraints for EVERY row in the statement — including rows
      // that would conflict-skip. Local rows legitimately have NULLs in
      // nullable-here / NOT-NULL-on-Neon columns (e.g. Tenant.serviceCapabilities
      // is `String?` locally, NOT NULL on the replica), so a full-batch insert
      // fails wholesale with "null value in column … violates not-null
      // constraint" even when the new rows themselves are clean. Filtering to
      // genuinely-new rows (id not yet on Neon) sidesteps both the constraint
      // failure and the pointless conflict traffic, and stays additive-only.
      const idIdx = localCols.indexOf("id");
      let rows: any[];
      if (idIdx >= 0 && cols.includes("id")) {
        const existing = new Set(
          (await pool.query(`SELECT id FROM "${table}"`)).rows.map((r: any) => String(r.id))
        );
        rows = ((await local.execute(`SELECT * FROM "${table}"`)).rows as any[]).filter(
          (r) => !existing.has(String(r[idIdx]))
        );
      } else {
        rows = (await local.execute(`SELECT * FROM "${table}"`)).rows as any[];
      }
      let inserted = 0;
      const chunk = 50;
      for (let i = 0; i < rows.length; i += chunk) {
        const batch = rows.slice(i, i + chunk);
        const values: any[][] = [];
        for (const r of batch) {
          const obj: any = {};
          localCols.forEach((c, idx) => (obj[c] = r[idx]));
          values.push(
            cols.map((c) => {
              const v = obj[c];
              if (v === null || v === undefined) return null;
              if (colTypes.get(c) === "boolean") return Boolean(v);
              return v;
            }),
          );
        }
        const placeholders = batch
          .map((_, ri) => `(${cols.map((_, ci) => `$${ri * cols.length + ci + 1}`).join(", ")})`)
          .join(", ");
        const flat = values.flat();
        const sql = `INSERT INTO "${table}" (${cols.map((c) => `"${c}"`).join(", ")}) VALUES ${placeholders} ON CONFLICT DO NOTHING`;
        const res = await pool.query(sql, flat);
        inserted += res.rowCount ?? 0;
      }
      total += inserted;
      console.log(`${table}: ${rows.length} local rows → ${inserted} new on Neon`);
    } catch (e: any) {
      console.log(`${table}: FAILED — ${e.message.slice(0, 110)}`);
    }
  }

  await pool.end();
  console.log(`DONE — ${total} rows newly inserted into the Neon analytics replica.`);
}

main().catch((e) => { console.error("FATAL:", e.message); process.exit(1); });
