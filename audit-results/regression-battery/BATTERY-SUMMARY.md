# Full Regression Battery — Final Acceptance (2026-12-01, after L-4 + INT-3 changes)

| # | Suite | Result | Evidence |
|---|---|---|---|
| 1 | P0 engines — 10 consecutive clean server starts | **410/410** (41 × 10 runs, zero intermittent failures; branch unchanged through all 10 restarts) | p0-runs/run-1..10.log, p0-runs/summary.txt |
| 2 | Vitest (unit + integration + security + tenant-isolation + route-coverage + NEW authorization-gate + jurisdiction-absent tests) | **167 passed / 0 failed** (39 skipped: environment-gated, unchanged) | console capture |
| 3 | E2E portal workflow v3 (auth-aware) | **51/51 (100%)** | e2e-v3.log |
| 4 | Portal harmony sweep (12 portals) | **181/181** | harmony-sweep.log |
| 5 | Scenario matrix (6 scenarios × 12 portals) | **All green** (1 expected G4U1 honest denial — control test) | scenario-matrix.log |
| 6 | Simple Mode — all shipping modes × 10 steps | **200/200** | simple-mode.log |
| 7 | L-4 concurrency stress suite × 3 consecutive | **5/5 scenarios × 3** | loom-stress-results*.json |
| 8 | Lint (eslint src scripts) | **Clean** | — |

No assertion or authorization test was weakened. Two environment defects were FIXED during the battery (not test changes):
1. `src/lib/sgtx/gov/governor.ts` — missing `logger` import surfaced when the refactored append error-path executed (latent pre-existing bug).
2. `scripts/restore-env.sh` — bootstrap-order defect: runtime secret generation ran AFTER the third-party credential check (which exits 1 when the vault is absent), so a credential-recycled sandbox booted without CRON_SECRET (cron endpoints fail-closed 503; e2e cron-auth checks regressed). Secrets now generate FIRST and persist to the durable vault.
