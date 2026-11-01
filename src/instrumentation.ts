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

  // Runtime-only initialization (never during build)
  if (process.env.NODE_ENV === "production") {
    // In production runtime, lazily init without importing heavy modules
    console.log("[SGTX] instrumentation: runtime mode, lazy init");
    return;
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
