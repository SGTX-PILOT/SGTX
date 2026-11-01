// @ts-nocheck
// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — BOOT-TIME AUTO-HYDRATION GUARD (Turso → local SQLite, with durable fallback)
// ═══════════════════════════════════════════════════════════════════════════════
// PROBLEM (2026-11-01 recurring wipe incident):
//   The sandbox filesystem resets db/custom.db to an empty schema-only
//   baseline on every recycle. The dev.sh data-loss guard SKIPS
//   `prisma db push` because the file "exists" — but it is empty (405
//   tables, 0 rows). The app then serves against a wiped database until
//   the 6-hourly cron detects + restores. Window of data loss: up to 6h.
//
// FIX:
//   On every Next.js server boot (instrumentation.ts register()), probe
//   the local DB. If the sentinel table (Tenant) has 0 rows, the DB is
//   wiped → mirror an authoritative source into local BEFORE the app
//   serves traffic. Source priority (durable-first when remote is down):
//
//     1. Turso remote  — freshest, authoritative (when token is valid).
//     2. db/backups/safety-snapshot.db — git-committed, survives recycle
//        (force-included via .gitignore `!db/backups/safety-snapshot.db`).
//        Used when Turso is unreachable (401 / network / token revoked).
//
//   Non-fatal: any error is logged and swallowed so the server still boots.
// ═══════════════════════════════════════════════════════════════════════════════

// Turso credentials — env-overridable, with the same hardcoded fallback as
// scripts/restore-from-turso.ts so behaviour is identical when env is absent.
const TURSO_TOKEN =
  process.env.TURSO_AUTH_TOKEN ||
  "eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.eyJhIjoicnciLCJpYXQiOjE3ODYwNDkwNjAsImlkIjoiMDE5ZmQ4ZDEtNDQwMS03MTUwLWIzMjctZWU3NmE5YTcxODkyIiwia2lkIjoiMlNGbjFBZlVSdTVMUXlrTGRzR3djNXdWV1V2RGVxV2FWODZRdlhST0MxYyIsInJpZCI6ImQ0YjkzOWVhLTdmYzgtNGI5Mi04OGRkLTI1ODQyMjE0NTY4YSJ9.ChmrdozQVoOIOsTHvai6fAb5HlTst4vaBlFFIZ4OLlDVOOR8SXkWWNHv84sS7U5KHgwhoP07nYFzniHiu2LhDA";
const TURSO_URL =
  process.env.TURSO_LIBSQL_URL || "libsql://sgtx-fortleem.aws-us-east-1.turso.io";
const LOCAL_URL = process.env.DATABASE_URL || "file:/home/z/my-project/db/custom.db";

// Durable local fallback — git-committed snapshot (survives sandbox recycle).
// Force-included in .gitignore so it persists across recycles.
const SAFETY_SNAPSHOT_URL =
  process.env.SGTX_SAFETY_SNAPSHOT_URL ||
  "file:/home/z/my-project/db/backups/safety-snapshot.db";

const BATCH = 200; // rows per INSERT transaction batch

// In-process re-entrancy guard: register() should fire once per boot, but
// defend against double-invocation anyway.
let running = false;

export type HydrateResult = {
  hydrated: boolean;
  reason: string;
  source: string; // "turso" | "safety-snapshot" | "none"
  rows: number;
  tables: number;
  durationMs: number;
  failures: number;
};

/**
 * Probe the local DB. If the sentinel table (Tenant) is empty ⇒ wiped state
 * ⇒ mirror an authoritative source into local. Safe to call on every boot.
 * Never throws.
 */
export async function autoHydrateIfEmpty(): Promise<HydrateResult> {
  if (running) {
    return { hydrated: false, reason: "already-running", source: "none", rows: 0, tables: 0, durationMs: 0, failures: 0 };
  }
  running = true;

  const t0 = Date.now();
  const { createClient } = await import("@libsql/client");
  const local = createClient({ url: LOCAL_URL });

  try {
    // ── Fast probe: Tenant is the root table. 0 tenants ⇒ wiped. ────────────
    let tenantCount = 0;
    try {
      tenantCount = Number(
        (await local.execute("SELECT COUNT(*) AS n FROM Tenant")).rows[0].n
      );
    } catch {
      // Tenant table itself missing → schema not pushed yet → let dev.sh /
      // db:push handle it; nothing to hydrate against.
      return {
        hydrated: false,
        reason: "tenant-table-missing",
        source: "none",
        rows: 0,
        tables: 0,
        durationMs: Date.now() - t0,
        failures: 0,
      };
    }

    if (tenantCount > 0) {
      // Healthy — nothing to do.
      return {
        hydrated: false,
        reason: "local-has-data",
        source: "none",
        rows: tenantCount,
        tables: 0,
        durationMs: Date.now() - t0,
        failures: 0,
      };
    }

    // ── WIPED → mirror an authoritative source into local ───────────────────
    console.warn("[auto-hydrate] local DB wiped (Tenant=0) → restoring");

    // Source priority: Turso (freshest) → safety-snapshot (durable fallback).
    const sources: Array<{ label: string; url: string; authToken?: string }> = [
      { label: "turso", url: TURSO_URL, authToken: TURSO_TOKEN },
      { label: "safety-snapshot", url: SAFETY_SNAPSHOT_URL },
    ];

    await local.execute("PRAGMA foreign_keys = OFF");

    let lastError = "";
    for (const src of sources) {
      let srcClient;
      try {
        srcClient = createClient(
          src.authToken ? { url: src.url, authToken: src.authToken } : { url: src.url }
        );
        // Connectivity probe (fast fail before the heavy mirror).
        const probe = await srcClient.execute(
          "SELECT COUNT(*) AS n FROM Tenant"
        );
        const srcTenants = Number(probe.rows[0].n);
        if (srcTenants === 0) {
          console.warn(`[auto-hydrate] source '${src.label}' has 0 tenants → skipping`);
          srcClient.close();
          continue;
        }
        console.warn(
          `[auto-hydrate] source '${src.label}' reachable (${srcTenants} tenants) → mirroring`
        );
        const mirror = await mirrorTo(srcClient, local);
        srcClient.close();

        if (mirror.rows > 0) {
          await local.execute("PRAGMA foreign_keys = ON");
          const durationMs = Date.now() - t0;
          console.warn(
            `[auto-hydrate] ✓ restored ${mirror.rows} rows / ${mirror.tables} tables from '${src.label}' in ${durationMs}ms (${mirror.failures} partial)`
          );
          return {
            hydrated: true,
            reason: `restored-from-${src.label}`,
            source: src.label,
            rows: mirror.rows,
            tables: mirror.tables,
            durationMs,
            failures: mirror.failures,
          };
        } else {
          console.warn(`[auto-hydrate] source '${src.label}' yielded 0 rows → trying next`);
        }
      } catch (e) {
        lastError = (e as Error).message;
        console.warn(
          `[auto-hydrate] source '${src.label}' failed (${lastError}) → trying next`
        );
        try { srcClient?.close(); } catch { /* ignore */ }
      }
    }

    await local.execute("PRAGMA foreign_keys = ON");
    return {
      hydrated: false,
      reason: `all-sources-failed: ${lastError}`,
      source: "none",
      rows: 0,
      tables: 0,
      durationMs: Date.now() - t0,
      failures: 0,
    };
  } catch (e) {
    const durationMs = Date.now() - t0;
    console.error("[auto-hydrate] FATAL (non-fatal to server):", e);
    return {
      hydrated: false,
      reason: `error: ${(e as Error).message}`,
      source: "none",
      rows: 0,
      tables: 0,
      durationMs,
      failures: 0,
    };
  } finally {
    local.close();
    running = false;
  }
}

/**
 * Mirror all non-empty tables from `src` into `dst` (DELETE + batch INSERT).
 * Column-intersection handles schema drift. On batch constraint failure,
 * falls back to row-by-row so non-violating rows still land.
 */
async function mirrorTo(
  src: any,
  dst: any
): Promise<{ rows: number; tables: number; failures: number }> {
  const remoteTables = (
    await src.execute(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_prisma_%' ORDER BY name"
    )
  ).rows.map((r) => String(r.name));
  const dstTables = new Set(
    (
      await dst.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_prisma_%' ORDER BY name"
      )
    ).rows.map((r) => String(r.name))
  );
  const restorable = remoteTables.filter((t) => dstTables.has(t));

  let restoredRows = 0;
  let restoredTables = 0;
  let failures = 0;

  for (const table of restorable) {
    try {
      const srcCount = Number(
        (await src.execute(`SELECT COUNT(*) AS n FROM "${table}"`)).rows[0].n
      );
      if (srcCount === 0) continue;

      await dst.execute(`DELETE FROM "${table}"`);
      const rows = await src.execute(`SELECT * FROM "${table}"`);
      if (rows.rows.length === 0) continue;

      const srcCols = rows.columns;
      const dstColsRes = await dst.execute(`PRAGMA table_info("${table}")`);
      const dstCols = new Set(
        dstColsRes.rows.map((r) => String((r as Record<string, unknown>).name))
      );
      const sharedCols = srcCols.filter((c) => dstCols.has(c));
      const colList = sharedCols.map((c) => `"${c}"`).join(", ");
      const rowPh = `(${sharedCols.map(() => "?").join(", ")})`;

      let inserted = 0;
      try {
        for (let i = 0; i < rows.rows.length; i += BATCH) {
          const chunk = rows.rows.slice(i, i + BATCH);
          const placeholders = chunk.map(() => rowPh).join(", ");
          const values: unknown[] = [];
          for (const row of chunk) {
            for (const c of sharedCols) {
              let v = (row as Record<string, unknown>)[c];
              if (typeof v === "bigint") v = Number(v);
              values.push(v ?? null);
            }
          }
          await dst.execute({
            sql: `INSERT INTO "${table}" (${colList}) VALUES ${placeholders}`,
            args: values as never[],
          });
          inserted += chunk.length;
        }
      } catch (batchErr) {
        console.warn(
          `[auto-hydrate] ${table}: batch failed (${(batchErr as Error).message}) → row-by-row fallback`
        );
        for (const row of rows.rows) {
          try {
            const values: unknown[] = [];
            for (const c of sharedCols) {
              let v = (row as Record<string, unknown>)[c];
              if (typeof v === "bigint") v = Number(v);
              values.push(v ?? null);
            }
            await dst.execute({
              sql: `INSERT INTO "${table}" (${colList}) VALUES ${rowPh}`,
              args: values as never[],
            });
            inserted++;
          } catch {
            // skip violating row
          }
        }
      }

      restoredRows += inserted;
      restoredTables++;
      if (inserted < srcCount) failures++;
    } catch (e) {
      failures++;
      console.warn(`[auto-hydrate] ${table}: ${(e as Error).message}`);
    }
  }

  return { rows: restoredRows, tables: restoredTables, failures };
}
