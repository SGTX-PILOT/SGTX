// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — RESTORE SECONDARY INDEXES FROM TURSO → LOCAL SQLITE (root-cause fix)
// ═══════════════════════════════════════════════════════════════════════════════
// INCIDENT (2026-11-21): the local db/custom.db and the git-committed
// safety-snapshot.db were found with ZERO user-defined secondary indexes
// (495 indexes, all PK autoindexes). Every unique constraint
// (Tenant.gtid, Trade.ustn, Employee.email, …) and every FK lookup index
// was missing. Consequence: `inboxItem.create()` fails with
// `SQLITE_ERROR: foreign key mismatch - "InboxItem" referencing "Tenant"`
// because SQLite requires the parent key of an FK (Tenant.gtid) to be
// uniquely indexed.
//
// ROOT CAUSE: the 2026-11-19 safety-snapshot refresh (6bb3b229) rebuilt the
// local DB from a Turso data reconcile using table-DDL-only reconstruction —
// the CREATE INDEX statements were never applied. The Turso production DB
// itself is healthy (1511 user-defined indexes), so it is the authoritative
// source for index DDL.
//
// FIX (this script, idempotent, local-write-only / Turso-read-only):
//   1. Read CREATE INDEX DDL from Turso sqlite_master.
//   2. Filter to tables that exist in the local DB.
//   3. Apply each index locally with IF NOT EXISTS semantics.
//   4. Report created / skipped / failed counts. Failures are reported,
//      not thrown — column drift between mirrors shows up in the report.
//
// RUN: TURSO_AUTH_TOKEN=… TURSO_LIBSQL_URL=… bun run scripts/restore-indexes-from-turso.ts
// ═══════════════════════════════════════════════════════════════════════════════

import { createClient } from "@libsql/client";

const TURSO_TOKEN = process.env.TURSO_AUTH_TOKEN || process.env.TURSO_AUTH_TOKEN_STORED;
const TURSO_URL = process.env.TURSO_LIBSQL_URL || process.env.TURSO_DATABASE_URL_STORED;

if (!TURSO_TOKEN || !TURSO_URL) {
  console.error("[restore-indexes] TURSO_AUTH_TOKEN + TURSO_LIBSQL_URL required (read-only source)");
  process.exit(2);
}

const LOCAL_URL = process.env.DATABASE_URL || "file:/home/z/my-project/db/custom.db";

async function main() {
  const remote = createClient({ url: TURSO_URL!, authToken: TURSO_TOKEN! });
  const local = createClient({ url: LOCAL_URL });

  // 1) Local table set
  const localTables = new Set(
    (
      await local.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_prisma_%'"
      )
    ).rows.map((r) => String(r.name))
  );

  // 2) Local existing index names (for IF NOT EXISTS semantics)
  const localIndexNames = new Set(
    (await local.execute("SELECT name FROM sqlite_master WHERE type='index'")).rows.map((r) =>
      String(r.name)
    )
  );

  // 3) Remote index DDL
  const remoteIndexes = (
    await remote.execute(
      "SELECT name, tbl_name, sql FROM sqlite_master WHERE type='index' AND sql IS NOT NULL ORDER BY name"
    )
  ).rows.map((r) => ({
    name: String(r.name),
    table: String(r.tbl_name),
    sql: String(r.sql),
  }));

  let created = 0;
  let skipped = 0;
  let alreadyThere = 0;
  const failures: { name: string; error: string }[] = [];

  for (const idx of remoteIndexes) {
    if (!localTables.has(idx.table)) {
      skipped++;
      continue;
    }
    if (localIndexNames.has(idx.name)) {
      alreadyThere++;
      continue;
    }
    // Normalise: ensure IF NOT EXISTS so the script is idempotent.
    let sql = idx.sql.trim().replace(/;$/, "");
    if (!/\bIF\s+NOT\s+EXISTS\b/i.test(sql)) {
      sql = sql.replace(/^CREATE\s+(UNIQUE\s+)?INDEX\s+/i, (m) => m.replace(/INDEX\s/i, "INDEX IF NOT EXISTS "));
    }
    try {
      await local.execute(sql);
      created++;
    } catch (e: any) {
      failures.push({ name: idx.name, error: String(e?.message || e).slice(0, 160) });
    }
  }

  // 4) Post-verification: canary unique/lookup indexes that MUST exist afterwards.
  //    (Tenant_gtid_key is the FK parent key for InboxItem.tenantGtid — the exact
  //    index whose absence caused the foreign-key-mismatch incident.)
  const canaries = [
    "Tenant_gtid_key",
    "Trade_ustn_key",
    "Employee_email_key",
    "InboxItem_tenantGtid_createdAt_idx",
  ];
  const canaryResults: Record<string, boolean> = {};
  for (const c of canaries) {
    const r = await local.execute("SELECT name FROM sqlite_master WHERE type='index' AND name = ?", [c]);
    canaryResults[c] = r.rows.length > 0;
  }

  console.log("╔════════════════════════════════════════════════════╗");
  console.log("║  SGTX INDEX RESTORE — Turso (read) → Local (write) ║");
  console.log("╚════════════════════════════════════════════════════╝");
  console.log(`remote indexes: ${remoteIndexes.length}`);
  console.log(`created locally: ${created}`);
  console.log(`already present: ${alreadyThere}`);
  console.log(`skipped (local table missing): ${skipped}`);
  console.log(`failed: ${failures.length}`);
  for (const f of failures.slice(0, 10)) console.log(`  ✗ ${f.name}: ${f.error}`);
  console.log("canary verification:", JSON.stringify(canaryResults));
  const allCanariesOk = Object.values(canaryResults).every(Boolean);
  console.log(allCanariesOk ? "[restore-indexes] OK — canaries green" : "[restore-indexes] ✗ CANARY FAILURE");

  remote.close();
  local.close();
  process.exit(allCanariesOk ? 0 : 1);
}

main().catch((e) => {
  console.error("[restore-indexes] fatal:", e);
  process.exit(1);
});
