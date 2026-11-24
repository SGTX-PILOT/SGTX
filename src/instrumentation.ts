// SGTX instrumentation hook — defensive, never breaks build
export async function register() {
  // Skip entirely during build (NODE_ENV=production + no request context)
  if (process.env.NEXT_BUILD_PHASE === "phase-production-server") return;
  if (process.env.SGTX_DISABLE_BRAIN_OS_INIT === "1") return;

  // Only run on Node.js runtime (not Edge)
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  // ── BOOT HYDRATION GUARD (2026-11-01 recurring wipe incident) ────────────────
  // Sandbox recycle resets db/custom.db to an empty schema-only baseline (405
  // tables, 0 rows). Probe the local DB on EVERY server boot; if wiped, mirror
  // the authoritative Turso remote into local BEFORE the app serves traffic.
  // Runs before Brain OS init (Brain OS may depend on DB data). Non-fatal.
  if (process.env.SGTX_DISABLE_AUTO_HYDRATE !== "1") {
    try {
      const { autoHydrateIfEmpty } = await import("@/lib/sgtx/db-hydrate");
      const res = await autoHydrateIfEmpty();
      if (res.hydrated) {
        console.log(
          `[auto-hydrate] ✓ restored ${res.rows} rows / ${res.tables} tables from ${res.source} in ${res.durationMs}ms (${res.failures} partial)`
        );
      } else if (res.reason === "local-has-data") {
        console.log(`[auto-hydrate] local DB healthy (${res.rows} tenants) — no restore needed`);
      } else {
        console.log(`[auto-hydrate] skipped: ${res.reason}`);
      }
    } catch (e) {
      console.error("[auto-hydrate] init failed (non-fatal):", e);
    }
  }

  // ── SCHEMA GUARD (2026-11-11 root-cause: partial-deletion detection) ────────
  // The auto-hydrate above only checks the Tenant sentinel. It CANNOT detect
  // PARTIAL deletion (e.g. a buggy migration drops UniversalShipmentTrackingNumber
  // while every other table survives). This guard diffs every Prisma model
  // against actual SQLite tables in-process (~50ms) and LOUDLY warns on any
  // drift. Non-fatal at boot (server still starts so a fix can be applied);
  // the ensure-db.sh path is the hard gate that fails the restore.
  if (process.env.SGTX_DISABLE_SCHEMA_GUARD !== "1") {
    try {
      const { runSchemaGuard } = await import("@/lib/sgtx/schema-guard");
      const guard = await runSchemaGuard();
      if (guard.ok) {
        console.log(
          `[schema-guard] OK: expected=${guard.expectedCount} actual=${guard.actualCount} missing=0 integrity=${guard.integrity} rows=${guard.totalRows} uniqueIdx=${guard.actualIndexCount}/${guard.expectedUniqueIndexes.length}`
        );
      } else {
        if (guard.missing.length > 0) {
          console.error(
            `[schema-guard] ✗ DRIFT DETECTED — partial schema loss! missing=${guard.missingCount} (${guard.missing.slice(0, 10).join(", ")}) integrity=${guard.integrity}`
          );
          console.error("[schema-guard] → run `bash scripts/ensure-db.sh` to restore from durable snapshot");
        }
        if (guard.missingIndexes.length > 0) {
          // 2026-11-21 incident: a table-DDL-only DB rebuild silently drops every
          // secondary index — FK parent keys (Tenant.gtid) stop being unique and
          // inboxItem.create() fails with "foreign key mismatch".
          console.error(
            `[schema-guard] ✗ INDEX DRIFT DETECTED — ${guard.missingIndexes.length}/${guard.expectedUniqueIndexes.length} unique indexes missing (${guard.missingIndexes.slice(0, 10).join(", ")})`
          );
          console.error(
            "[schema-guard] → run `bun run scripts/restore-indexes-from-turso.ts` (with TURSO creds) to restore index DDL"
          );
        }
      }
    } catch (e) {
      console.warn(`[schema-guard] boot check failed (non-fatal): ${(e as Error).message}`);
    }
  }

  // Runtime-only initialization (never during build)
  if (process.env.NODE_ENV === "production") {
    // In production runtime, lazily init without importing heavy modules
    console.log("[SGTX] instrumentation: runtime mode, lazy init");
    return;
  }
  
  // ── GOVERNOR JURISDICTION CACHE PRE-WARM (2026-11-18 root-cause fix) ────────
  // The jurisdiction_matrix.wasm constitutional module has a 50ms hard timeout
  // but does real DB I/O. On a cold cache the first Governor decision hydrates
  // the cache inside the timeout window → spurious DENY. Pre-warm at boot so
  // every Governor call finds a hot in-memory Map (<1ms). Fire-and-forget.
  if (process.env.SGTX_DISABLE_GOVERNOR_WARM !== "1") {
    try {
      const { warmJurisdictionCache } = await import("@/lib/sgtx/governor");
      warmJurisdictionCache().then((n) => {
        if (n > 0) console.log(`[governor] jurisdiction cache pre-warmed (${n} countries)`);
      }).catch(() => {});
    } catch {
      // non-fatal
    }
  }

  // ── AIS MINI-SERVICE AUTO-START (2026-11-21 root-cause: sandbox reaper) ────
  // The corridor-radar on :3006 must run as an always-on process outside the
  // Next.js bundle. Orphaned background processes are reaped between sandbox
  // tool sessions, but the dev-server process tree survives — so the AIS
  // service is spawned as a detached child HERE (idempotent via /health probe,
  // respawns on every dev boot, inherits .env via process.env). Dev/preview
  // only; Vercel production never reaches this block.
  if (process.env.SGTX_DISABLE_AIS_SERVICE !== "1") {
    try {
      const { spawnAisService } = await import("@/lib/sgtx/ais-service-spawn");
      spawnAisService().catch(() => {});
    } catch {
      // non-fatal
    }
  }

  // Dev-only: full Brain OS initialization
  try {
    const brainMod = await import("@/lib/sgtx/brain-os");
    if (brainMod) {
      const { brainOrchestrator, registerAllCapabilities } = brainMod;
      await registerAllCapabilities().catch((e: any) => { console.warn("[SGTX Brain OS] init failed (non-fatal):", e?.message); });  // P1 FIX: was silently swallowed
      await brainOrchestrator.initialize().catch((e: any) => { console.warn("[SGTX Brain OS] init failed (non-fatal):", e?.message); });  // P1 FIX: was silently swallowed
      console.log("[SGTX Brain OS] auto-initialised via instrumentation hook");
    }
  } catch (e) {
    console.error("[SGTX Brain OS] auto-init failed (non-fatal):", e);
  }
}
