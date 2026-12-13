// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — DATABASE RESTORE FROM REMOTE TURSO → LOCAL SQLITE
// ═══════════════════════════════════════════════════════════════════════════════
// PURPOSE: The local db/custom.db was wiped by a destructive `prisma db push`
// during a dev-server restart (schema drift + --accept-data-loss). The remote
// Turso production database is intact. This script mirrors ALL data from the
// remote into the local SQLite file, table-by-table, in FK-safe order:
//
//   1. Read table list from remote (excluding sqlite_* / _prisma_* internals)
//   2. Intersect with local schema tables
//   3. Pull every row from remote, batch-insert into local inside a transaction
//   4. Report per-table restore counts + skipped tables
//
// SAFETY: READ-ONLY against the remote. Local is rebuilt from a fresh push.
//
// RUN: bun run scripts/restore-from-turso.ts
// ═══════════════════════════════════════════════════════════════════════════════

import { createClient } from "@libsql/client";

// ── Restore source: Turso (env-configured) with durable safety-snapshot fallback ──
// The previously-hardcoded Turso token was revoked (401 as of 2026-11-01) and
// removed. Turso is used only when TURSO_AUTH_TOKEN + TURSO_LIBSQL_URL are set
// in env; otherwise db/backups/safety-snapshot.db is the source (git-committed,
// survives recycle). Mirrors the fallback chain in src/lib/sgtx/db-hydrate.ts.
// 2026-11-03: active Turso names are commented out in dev .env (dev-isolation
// guard — local dev must never write to the remote authoritative DB), so this
// DR script falls back to the *_STORED credentials kept in .env for ops.
const TURSO_TOKEN = process.env.TURSO_AUTH_TOKEN || process.env.TURSO_AUTH_TOKEN_STORED;
const TURSO_URL = process.env.TURSO_LIBSQL_URL || process.env.TURSO_DATABASE_URL_STORED;
const SAFETY_SNAPSHOT_URL =
  process.env.SGTX_SAFETY_SNAPSHOT_URL ||
  "file:/home/z/my-project/db/backups/safety-snapshot.db";
const USE_TURSO = !!(TURSO_TOKEN && TURSO_URL);
const SOURCE_LABEL = USE_TURSO ? "turso" : "safety-snapshot";
const SOURCE_URL = USE_TURSO ? TURSO_URL! : SAFETY_SNAPSHOT_URL;

const LOCAL_URL = process.env.DATABASE_URL || "file:/home/z/my-project/db/custom.db";

const BATCH = 200; // rows per INSERT transaction batch

async function main() {
  console.log("╔════════════════════════════════════════════════════╗");
  console.log("║  SGTX DATABASE RESTORE — Source → Local SQLite     ║");
  console.log("╚════════════════════════════════════════════════════╝");
  console.log(`Source: ${SOURCE_LABEL} (${SOURCE_URL})`);
  console.log(`Local:  ${LOCAL_URL}
`);

  const remote = USE_TURSO
    ? createClient({ url: TURSO_URL!, authToken: TURSO_TOKEN })
    : createClient({ url: SAFETY_SNAPSHOT_URL });
  const local = createClient({ url: LOCAL_URL });

  // 0) Safety snapshot of local row counts before restore
  const localBefore = await countAll(local);
  console.log(`Local before restore:  ${localBefore.totalRows} rows in ${localBefore.nonEmpty} non-empty tables`);

  // 1) Table lists
  const remoteTables = (await remote.execute(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_prisma_%' ORDER BY name"
  )).rows.map((r) => String(r.name));
  const localTables = new Set(
    (await local.execute(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_prisma_%' ORDER BY name"
    )).rows.map((r) => String(r.name))
  );

  const restorable = remoteTables.filter((t) => localTables.has(t));
  const skippedRemoteOnly = remoteTables.filter((t) => !localTables.has(t));
  console.log(`Remote tables: ${remoteTables.length} | Local tables: ${localTables.size}`);
  console.log(`Restorable (in both): ${restorable.length} | Remote-only (skipped): ${skippedRemoteOnly.length}\n`);

  // ── PARTIAL-WIPE GUARD (2026-11-03 incident) ─────────────────────────────
  // If the local schema is missing >5% of the source tables, the local DB was
  // partially wiped (sandbox recycle restored an OLD baseline schema). Row-by-
  // row restore CANNOT fix this — it skips every missing-table. The correct
  // fix is a wholesale file copy of the snapshot (it is a complete SQLite DB
  // with schema+data). Only valid when source is the local snapshot file;
  // never wholesale-copy when the source is remote Turso.
  if (!USE_TURSO && skippedRemoteOnly.length > Math.ceil(remoteTables.length * 0.05)) {
    console.log(`⚠ PARTIAL-WIPE DETECTED: ${skippedRemoteOnly.length}/${remoteTables.length} tables missing locally.`);
    console.log("  → Wholesale copy: snapshot file → local DB (schema+data, atomic).");
    const { copyFileSync } = await import("node:fs");
    const localPath = LOCAL_URL.replace(/^file:/, "");
    copyFileSync(SAFETY_SNAPSHOT_URL, localPath);
    console.log(`  ✓ Wholesale-copied ${SAFETY_SNAPSHOT_URL} → ${localPath}`);
    console.log("  ✓ RESTORE COMPLETE (wholesale). Skipping row-by-row phase.");
    return;
  }

  if (skippedRemoteOnly.length > 0) {
    console.log("  Remote-only tables skipped: " + skippedRemoteOnly.join(", ") + "\n");
  }

  // 2) Restore: clear local table, then copy remote rows in batches
  let restoredRows = 0;
  const restoredTables: string[] = [];
  const failures: string[] = [];

  // Disable FK enforcement during the restore for insert-order independence
  await local.execute("PRAGMA foreign_keys = OFF");

  for (const table of restorable) {
    try {
      const remoteCount = Number(
        (await remote.execute(`SELECT COUNT(*) AS n FROM "${table}"`)).rows[0].n
      );
      if (remoteCount === 0) continue;

      // Clear local (restore = full mirror of remote)
      await local.execute(`DELETE FROM "${table}"`);

      // Pull all rows + remote column set
      const rows = await remote.execute(`SELECT * FROM "${table}"`);
      if (rows.rows.length === 0) continue;

      // ── Column intersection: only columns that exist in BOTH schemas.
      // Handles schema drift (remote schema-turso has extra columns the
      // local schema.prisma lacks, e.g. Tenant.contactEmail). Remote-only
      // columns are skipped; local-only columns fall back to defaults/NULL.
      const remoteCols = rows.columns;
      const localColsRes = await local.execute(`PRAGMA table_info("${table}")`);
      const localCols = new Set(localColsRes.rows.map((r) => String((r as Record<string, unknown>).name)));
      const sharedCols = remoteCols.filter((c) => localCols.has(c));
      const skippedCols = remoteCols.filter((c) => !localCols.has(c));
      if (skippedCols.length > 0) {
        process.stdout.write(`  ⚠ ${table}: skipping remote-only columns: ${skippedCols.join(", ")}\n`);
      }

      const colList = sharedCols.map((c) => `"${c}"`).join(", ");

      for (let i = 0; i < rows.rows.length; i += BATCH) {
        const chunk = rows.rows.slice(i, i + BATCH);
        const placeholders = chunk.map(() => `(${sharedCols.map(() => "?").join(", ")})`).join(", ");
        const values: unknown[] = [];
        for (const row of chunk) {
          for (const c of sharedCols) {
            let v = (row as Record<string, unknown>)[c];
            // Handle BigInt → number (libsql returns bigint for INTEGER)
            if (typeof v === "bigint") v = Number(v);
            values.push(v ?? null);
          }
        }
        await local.execute({
          sql: `INSERT INTO "${table}" (${colList}) VALUES ${placeholders}`,
          args: values as never[],
        });
      }

      restoredRows += remoteCount;
      restoredTables.push(`${table}:${remoteCount}`);
      process.stdout.write(`  ✓ ${table} — ${remoteCount} rows\n`);
    } catch (e) {
      failures.push(`${table}: ${(e as Error).message}`);
      process.stdout.write(`  ✗ ${table} — ${(e as Error).message}\n`);
    }
  }

  await local.execute("PRAGMA foreign_keys = ON");

  // 3) Final verification
  const localAfter = await countAll(local);
  console.log("\n──────────────────────────────────────────────────────");
  console.log(`RESTORED: ${restoredTables.length} tables, ${restoredRows} rows`);
  console.log(`FAILURES: ${failures.length}${failures.length ? " → " + failures.join("; ") : ""}`);
  console.log(`Local after restore:  ${localAfter.totalRows} rows in ${localAfter.nonEmpty} non-empty tables`);

  if (localAfter.totalRows === restoredRows) {
    console.log("\n✅ RESTORE VERIFIED — local row count matches remote copy.");
  } else {
    console.log("\n⚠️  Row-count mismatch — inspect failures above.");
  }

  remote.close();
  local.close();
}

async function countAll(client: ReturnType<typeof createClient>) {
  const tables = (await client.execute(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_prisma_%'"
  )).rows.map((r) => String(r.name));
  let totalRows = 0;
  let nonEmpty = 0;
  for (const t of tables) {
    try {
      const n = Number((await client.execute(`SELECT COUNT(*) AS n FROM "${t}"`)).rows[0].n);
      totalRows += n;
      if (n > 0) nonEmpty++;
    } catch {
      /* ignore */
    }
  }
  return { totalRows, nonEmpty };
}

main().catch((e) => {
  console.error("FATAL:", e);
  process.exit(1);
});
