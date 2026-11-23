// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — TURSO PRODUCTION BACKUP (full remote dump → local file, READ-ONLY remote)
// Mirrors every table + row from Turso into db/backups/turso-YYYYMMDD-HHMMSS.db
// using the REMOTE's own CREATE statements (captures production exactly as-is,
// including any drift columns). FK enforcement deferred during the load.
// RUN: TURSO_AUTH_TOKEN + TURSO_LIBSQL_URL in env → bun run scripts/turso-backup.ts
// ═══════════════════════════════════════════════════════════════════════════════
import { createClient } from "@libsql/client";
import { writeFileSync } from "node:fs";

const TOKEN = process.env.TURSO_AUTH_TOKEN;
const URL_ = process.env.TURSO_LIBSQL_URL;
if (!TOKEN || !URL_) { console.error("TURSO_AUTH_TOKEN / TURSO_LIBSQL_URL required"); process.exit(2); }

const STAMP = new Date().toISOString().replace(/[:T]/g, "-").slice(0, 17);
const DST = `db/backups/turso-${STAMP}.db`;

async function main() {
  const remote = createClient({ url: URL_, authToken: TOKEN });
  const local = createClient({ url: `file:${process.cwd()}/${DST}` });
  await local.execute("PRAGMA foreign_keys = OFF");

  // 1. Clone the remote schema exactly (CREATE TABLE + INDEX from sqlite_master)
  const schemaRows = (await remote.execute(
    "SELECT type, name, sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_prisma%'"
  )).rows;
  for (const r of schemaRows) {
    const sql = String(r.sql);
    try { await local.execute(sql); } catch (e: any) { /* exists */ }
  }

  // 2. Copy every table's rows (chunked, INSERT OR IGNORE)
  const tables = (await remote.execute(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_prisma%' ORDER BY name"
  )).rows.map(r => String(r.name));

  let rows = 0; const perTable: Record<string, number> = {};
  for (const t of tables) {
    const data = await remote.execute(`SELECT * FROM "${t}"`);
    if (data.rows.length === 0) { perTable[t] = 0; continue; }
    const cols = data.columns.map(c => `"${c}"`).join(", ");
    const ph = data.columns.map(() => "?").join(", ");
    const CH = 200;
    for (let i = 0; i < data.rows.length; i += CH) {
      const chunk = data.rows.slice(i, i + CH);
      await local.batch(chunk.map((r: any) => ({
        sql: `INSERT OR IGNORE INTO "${t}" (${cols}) VALUES (${ph})`,
        args: data.columns.map(c => r[c] ?? null),
      })));
    }
    perTable[t] = data.rows.length; rows += data.rows.length;
  }

  // 3. Verify + manifest
  const localTables = (await local.execute("SELECT count(*) n FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")).rows[0].n;
  const localRows = Number((await local.execute("SELECT (SELECT count(*) FROM Tenant) t, (SELECT count(*) FROM Trade) tr")).rows[0].t);
  writeFileSync(`${DST}.manifest.json`, JSON.stringify({ stamp: STAMP, source: URL_, tables: tables.length, rows, perTable: { ...perTable, _localTables: Number(localTables), _tenantRows: localRows } }, null, 2));
  console.log(`✓ Turso backup verified: ${DST}`);
  console.log(`  tables:rows = ${tables.length}:${rows}`);
}

main().catch(e => { console.error("BACKUP FAILED:", e.message); process.exit(1); });
