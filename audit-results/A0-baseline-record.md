# A0 — Audit Baseline Record (Part 3)

**Audit:** SGTX v21.4.3 Independent Acceptance, Forensic Validation, Controlled Remediation and Full-Cycle Retesting
**Commissioned by:** JOZOUR, LLC
**Status wording (all reports):** *Preparation and controlled proof of concept; not production-authorized.*

---

## 1. Repository Baseline (verified 2026-12-01T19:32:34Z)

| Item | Verified value |
|---|---|
| Active branch (start) | `main` |
| Local HEAD | `d3f357caa4b39a3014bc95bae9d7febc755b192b` |
| Remote `origin/main` | `d3f357caa4b39a3014bc95bae9d7febc755b192b` (identical) |
| Working tree | Clean (0 modified, 0 untracked) |
| Reported release commit | `d3f357ca` — **MATCHES verified baseline** |
| Vercel production (independent API check) | `READY` @ 2026-12-01 18:51 UTC on `d3f357ca...` from `main` — **MATCHES** |
| Vercel build anomalies | Two earlier `BLOCKED` auto-deployments (18:26, 18:49) superseded by the READY API deployment — see Part 11 |
| Audit branch | `audit/v21.4.3-independent-acceptance` created at `d3f357ca` (verified v21.4.3 baseline) |

## 2. Database Migration State

- Prisma provider: `sqlite`
- Migration directory: `prisma/migrations/` (4 entries: `0_init`, `20260705000000_baseline`, README, lock)
- **No `_prisma_migrations` table present in the live DB** — the project operates a schema-push
  (`db:push`) workflow, not a migrate-deploy workflow. Applied-schema integrity is governed by
  `src/lib/sgtx/schema-guard.ts` (507 expected models vs actual tables) rather than a migration
  journal. Recorded as **Observation O-01** (migration journal absent; schema state is guarded,
  not versioned in-DB).

## 3. Backup and Restore Points (available at baseline)

| Restore point | Timestamp | Size |
|---|---|---|
| `db/backups/safety-snapshot.db` | 2026-12-01 18:47 UTC (post-repair) | 43,143,168 bytes |
| `db/backups/custom-20261114-234517.db` | 2026-11-26 20:53 UTC (older manual backup) | 11,902,976 bytes |
| `db/backups/loom-repair/` | 2026-12-01 18:31 UTC | 4 forensic JSON files |
| Neon Postgres mirror | 2026-12-01 ~19:00 UTC (507 tables / 88,204 rows) | remote |
| Git-tracked safety-snapshot | commit `2e80f9ef` (2026-11-30) and later | durable in-repo |

## 4. CI/CD Configuration (recorded, unmodified)

- Vercel project `sgtx` (team `team_bVAdJfvsNGW6Os3KxkhvHoq8`), framework `nextjs`, Node 26.x
- GitHub integration: auto-deploy on push to `main` (production target) — currently exhibiting a
  duplicate/BLOCKED race (Part 11 investigation)
- No other CI pipelines execute in this environment; test suites are script-driven (`scripts/*.sh|ts|cjs`)

## 5. Loom Repair Evidence Preservation (Part 3, item 10)

Pre-existing evidence preserved intact and read-only during this audit:

- `db/backups/loom-repair/local-before-2026-12-01T18-31-13-806Z.json` (affected rows, pre-repair hashes)
- `db/backups/loom-repair/local-report-2026-12-01T18-31-13-828Z.json` (repair report)
- `db/backups/loom-repair/turso-before-2026-12-01T18-31-18-298Z.json`
- `db/backups/loom-repair/turso-report-2026-12-01T18-31-22-540Z.json`
- `scripts/repair-loom-chain.ts` (repair implementation, under review in Part 4.3)
- Git history: commits `95e5382d`, `f93cf5fa`, `d3f357ca`

## 6. Ground Rules Adopted (per mandate)

1. No modifications to `main`; all corrections on `audit/v21.4.3-independent-acceptance`.
2. No production deployments or redeployments.
3. No destructive operations on live databases (local, Turso, Neon). Read-only verification;
   synthetic-test records created by existing test suites are permitted and clearly labeled
   (existing prefixes: `SGTX-E2E*`, `SGTX-PEND-*`).
4. No external institution contact; no live provider endpoint calls.
5. No secret values printed in any report — names/presence only.
6. Findings classified P0/P1/P2/P3/Observation with IDs; every fix traceable to a finding.
