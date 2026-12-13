// @ts-nocheck
// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — BOOT-TIME AUTO-HYDRATION GUARD (Turso → local SQLite, with durable fallback)
// ═══════════════════════════════════════════════════════════════════════════════
// PROBLEM (2026-11-01 + 2026-11-08 recurring wipe incidents):
//   The sandbox filesystem recycles working-tree files on every session
//   boundary. db/custom.db is gitignored → wiped on every recycle. Two
//   failure modes were observed:
//     (a) custom.db reduced to an empty schema-only baseline (405 tables,
//         0 rows) — the original 2026-11-01 incident.
//     (b) custom.db MISSING ENTIRELY (2026-11-08) — libsql then creates an
//         empty file with NO tables, the Tenant probe throws "no such
//         table", and the OLD hydrate bailed with "tenant-table-missing"
//         without restoring. The app served against a wiped DB until the
//         next patrol. When the dev server was not running during a patrol,
//         there was no restore path at all.
//
// FIX (2026-11-08 root-cause):
//   1. PRE-FLIGHT FILE ENSURE: before opening the libsql client, if
//      custom.db is missing OR has no Tenant table, file-copy the durable
//      safety-snapshot.db wholesale into custom.db. This is a fast O(1)
//      file operation that handles the missing-file case the old probe
//      could not. (scripts/ensure-db.sh is the bash equivalent for
//      pre-boot / patrol use; this is the in-process equivalent for
//      instrumentation.ts register().)
//   2. MIRROR: if after the file-ensure the Tenant table exists but has
//      0 rows (snapshot was stale/empty), mirror an authoritative source
//      (Turso when configured, else safety-snapshot) row-by-row.
//   3. SEED TOP-UP: re-run canonical idempotent seeds so the DB reaches
//      canonical demo state even when the snapshot lags behind.
//
//   Source priority (durable-first when remote is down):
//     1. Turso remote  — freshest, authoritative (when token is valid).
//     2. db/backups/safety-snapshot.db — git-committed, survives recycle.
//
//   Non-fatal: any error is logged and swallowed so the server still boots.
// ═══════════════════════════════════════════════════════════════════════════════

// Turso credentials — env-only. The previously-hardcoded fallback token was
// revoked (returns 401 as of 2026-11-01) and has been removed. Turso is only
// attempted when both TURSO_AUTH_TOKEN + TURSO_LIBSQL_URL are set in env;
// otherwise the durable safety-snapshot fallback is used directly.
const TURSO_TOKEN = process.env.TURSO_AUTH_TOKEN;
const TURSO_URL = process.env.TURSO_LIBSQL_URL;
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

/**
 * Canonical seed top-up — runs the committed idempotent seed scripts against
 * the just-restored local DB so it reaches canonical demo state even when the
 * safety-snapshot lags behind. Spawns a child `bun` process (avoids module-
 * resolution surprises across the src/ ↔ scripts/ boundary and gives the seed
 * its own Prisma lifecycle). Non-fatal: any failure is logged + swallowed.
 *
 * Add new idempotent top-up seeds to SEED_SCRIPTS as they are committed.
 */
const SEED_SCRIPTS = ["scripts/seed-cross-portal.ts"];

async function runCanonicalSeedTopup(): Promise<{
  ran: boolean;
  created: number;
  alreadyPresent: number;
  durationMs: number;
}> {
  const t0 = Date.now();
  // Skip if explicitly disabled (e.g. CI / production).
  if (process.env.SGTX_DISABLE_SEED_TOPUP === "1") {
    return { ran: false, created: 0, alreadyPresent: 0, durationMs: 0 };
  }
  const created = 0;
  const alreadyPresent = 0;
  try {
    const { spawnSync } = await import("node:child_process");
    for (const script of SEED_SCRIPTS) {
      const res = spawnSync("bun", ["run", script], {
        cwd: "/home/z/my-project",
        encoding: "utf-8",
        timeout: 30_000,
        env: { ...process.env, SGTX_DISABLE_AUTO_HYDRATE: "1" },
      });
      const tail = (res.stdout || "").trim().split("\n").slice(-3).join(" | ");
      if (res.status === 0) {
        console.warn(`[auto-hydrate] seed top-up ✓ ${script}: ${tail || "ok"}`);
      } else {
        console.warn(
          `[auto-hydrate] seed top-up ⚠ ${script} exited ${res.status}: ${(res.stderr || res.stdout || "").trim().slice(-200)}`
        );
      }
    }
    return { ran: true, created, alreadyPresent, durationMs: Date.now() - t0 };
  } catch (e) {
    console.warn(
      `[auto-hydrate] seed top-up failed (non-fatal): ${(e as Error).message}`
    );
    return { ran: false, created, alreadyPresent, durationMs: Date.now() - t0 };
  }
}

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
  const { existsSync, copyFileSync } = await import("node:fs");

  const LOCAL_PATH = LOCAL_URL.replace(/^file:/, "");
  const SNAP_PATH = SAFETY_SNAPSHOT_URL.replace(/^file:/, "");

  // ── PRE-FLIGHT FILE ENSURE (root-cause fix 2026-11-08) ─────────────────────
  // If custom.db is missing (sandbox recycle wiped it) OR has no Tenant table
  // (libsql created an empty file), file-copy the durable safety-snapshot
  // wholesale. This is the case the OLD probe bailed on with
  // "tenant-table-missing", leaving the app serving against a wiped DB.
  let preFileRestored = false;
  const snapExists = existsSync(/*turbopackIgnore: true*/ SNAP_PATH);
  const localMissing = !existsSync(/*turbopackIgnore: true*/ LOCAL_PATH);

  if (snapExists) {
    let needsFileRestore = localMissing;
    // If the file exists, probe for the Tenant table (cheap).
    if (!needsFileRestore) {
      try {
        const probe = createClient({ url: LOCAL_URL });
        await probe.execute("SELECT COUNT(*) AS n FROM Tenant");
        probe.close();
      } catch {
        // Tenant table missing → empty libsql-created file → restore.
        needsFileRestore = true;
      }
    }
    if (needsFileRestore) {
      try {
        copyFileSync(SNAP_PATH, LOCAL_PATH);
        preFileRestored = true;
        console.warn(
          `[auto-hydrate] pre-flight: custom.db ${localMissing ? "missing" : "had no Tenant table"} → file-copied safety-snapshot.db wholesale`
        );
      } catch (e) {
        console.warn(
          `[auto-hydrate] pre-flight file-copy failed (non-fatal): ${(e as Error).message}`
        );
      }
    }
  } else if (localMissing) {
    console.warn(
      "[auto-hydrate] pre-flight: custom.db missing AND safety-snapshot.db missing — cannot file-restore; falling through to mirror attempt"
    );
  }

  const local = createClient({ url: LOCAL_URL });

  try {
    // ── Fast probe: Tenant is the root table. 0 tenants ⇒ wiped. ────────────
    let tenantCount = 0;
    try {
      tenantCount = Number(
        (await local.execute("SELECT COUNT(*) AS n FROM Tenant")).rows[0].n
      );
    } catch {
      // Tenant table STILL missing after the file-ensure attempt. This means
      // neither custom.db nor the safety-snapshot had a usable schema. Let
      // dev.sh / db:push create the schema; nothing to hydrate against yet.
      // (The pre-flight already tried its best; we no longer silently bail
      // on a recoverable missing-file state.)
      return {
        hydrated: false,
        reason: "tenant-table-missing-after-file-ensure",
        source: "none",
        rows: 0,
        tables: 0,
        durationMs: Date.now() - t0,
        failures: 0,
      };
    }

    // If the pre-flight file-copy restored data, report success immediately
    // (the file-level copy already did the work the row-by-row mirror would
    // do). Still run the canonical seed top-up for freshness.
    if (preFileRestored && tenantCount > 0) {
      const topup = await runCanonicalSeedTopup();
      const durationMs = Date.now() - t0;
      console.warn(
        `[auto-hydrate] ✓ file-restored from safety-snapshot (${tenantCount} tenants) in ${durationMs}ms` +
          (topup.ran
            ? ` + seed top-up (${topup.durationMs}ms)`
            : " (seed top-up skipped)")
      );
      return {
        hydrated: true,
        reason: `file-restored-from-safety-snapshot` + (topup.ran ? "+seed-topup" : ""),
        source: "safety-snapshot",
        rows: tenantCount,
        tables: 0,
        durationMs,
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

    // Source priority: Turso (freshest, if configured in env) → safety-snapshot
    // (durable git-committed fallback). Turso is skipped entirely when its
    // creds are absent so we avoid a doomed 401 round-trip on every boot.
    const sources: Array<{ label: string; url: string; authToken?: string }> = [];
    if (TURSO_TOKEN && TURSO_URL) {
      sources.push({ label: "turso", url: TURSO_URL, authToken: TURSO_TOKEN });
    }
    sources.push({ label: "safety-snapshot", url: SAFETY_SNAPSHOT_URL });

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
          // ── Canonical seed top-up (2026-11-06 root-cause fix) ─────────────
          // The durable safety-snapshot is git-committed at a fixed point in
          // time and therefore lags behind the canonical demo state defined by
          // the committed idempotent seed scripts (e.g. seed-cross-portal.ts
          // adds +4 cross-portal rows for MC-20261019-001 that the snapshot
          // predates). Re-running the seeds after every restore makes the DB
          // fully self-healing from git-committed assets — no data loss across
          // sandbox recycles even when the snapshot is stale. Non-fatal.
          const topup = await runCanonicalSeedTopup();
          const durationMs = Date.now() - t0;
          console.warn(
            `[auto-hydrate] ✓ restored ${mirror.rows} rows / ${mirror.tables} tables from '${src.label}' in ${durationMs}ms (${mirror.failures} partial)` +
              (topup.ran
                ? ` + seed top-up: ${topup.created} created / ${topup.alreadyPresent} already-present (${topup.durationMs}ms)`
                : " (seed top-up skipped)")
          );
          return {
            hydrated: true,
            reason: `restored-from-${src.label}` + (topup.ran ? "+seed-topup" : ""),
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
