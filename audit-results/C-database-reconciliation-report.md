# C — Database Reconciliation Report (Part 5)

**Audit:** SGTX v21.4.3 Independent Acceptance
**Status wording:** *Preparation and controlled proof of concept; not production-authorized.*
**Method:** `scripts/audit-db-reconcile.ts` (read-only, all 507 tables), `scripts/audit-recovery-test.ts` (isolated copy in /tmp only).

---

## 1. Environment Roles (established)

| Environment | Role | Write path |
|---|---|---|
| Turso (`sgtx-fortleem…turso.io`) | **Production system of record** (Vercel `sgtx.vercel.app`) | Production traffic only |
| Local `db/custom.db` | Development / test environment | Local dev server + test suites (`SGTX-E2E*` synthetic records) |
| Neon Postgres | **Point-in-time disaster-recovery mirror** of local (atomic TRUNCATE+INSERT) | Mirror sync only (`scripts/neon-mirror-full.ts`) |

Local and Turso share a common ancestry (repeatedly mirrored to "zero-drift" during v21.x) but have **diverged by design** since the last sync: local accumulates synthetic test data; Turso accumulates production traffic. Neither is a superset of the other.

## 2. Schema Comparison

| Check | Local | Turso | Neon | Result |
|---|---|---|---|---|
| Application tables | 507 | 507 | 507 (BASE TABLE) | ✓ identical inventory |
| Column-level diff (all 507 tables) | — | 1 table differs | n/a (type-mapped) | ✗ see D-1 |

**D-1 (P3): `Trade` table column drift.** Local has 82 columns; Turso has 81. Local-only column: `buyer_financing_required` — **not present in the Prisma schema** (orphan column from a historical local migration; harmless: Prisma never reads/writes it). No Turso-only columns. No PK/FK/unique-constraint differences detected in the compared catalogs.

**O-01 (Observation):** No `_prisma_migrations` journal — the project uses schema-push (`db:push`) with `schema-guard` runtime verification (507 expected models vs live tables). Schema state is guarded, not journaled.

## 3. Data Reconciliation (row counts, all 507 common tables)

- **478/507 tables: identical row counts** (includes all reference-data tables: HsCode, WorldwidePortRoute, ProductTariffRule, CorridorRelation, CountryTradeNeed, etc.)
- **29 tables divergent.** Every divergence is explained by the two write paths (below). No unexplained differences. No duplicate PKs anywhere (checked on all divergent + critical tables).

### Divergence classification (all 29 tables fall into 4 buckets)

| Bucket | Tables | Explanation |
|---|---|---|
| **A. Production activity since last sync** (Turso > Local) | Activity (Turso +785), InboxItem (+11 net), SimpleWorkflowEvent (+23), SimpleWorkflowStep (+10), Document (+8), TechProviderPocRun (+7), Incident (+4), ConfigurationHistory (+6), TradeEvent (+1), SimpleWorkflow (+1) | Real production traffic on Vercel after the last local←Turso mirror (Nov 30). E.g. Activity pk-set: only-turso=789, only-local=4. |
| **B. Local test-suite activity since last sync** (Local > Turso) | GovernorDecision (+20 net), ComplianceScreening (+15), JurisdictionFabric (+14), TradeStageLog (+9), CanonicalEvent (+8), CustomsDeclaration (+6), Dispute (+6), DisputeEvidence (+6), ArbitrationCase (+3), DistressedCargoListing (+3), LogisticsManualCost (+3), LogisticsRfqHeader (+3), Shipment (+3), TradeContainer (+3), TradeMemoryEvent (+3), TransactionStateVector (+1), TriHistory (+1) | Synthetic records from local e2e/harmony/scenario suites (Dec 1). GovernorDecision pk-set: only-local=27 (test), only-turso=7 (production). |
| **C. Divergent record SETS (both sides have unique rows)** | Trade (local 29 / turso 28; only-local=4 test trades, only-turso=3 production trades), InboxItem, Shipment, Activity | Mixed A+B on the same table. |
| **D. Local-only data never synced** | JurisdictionPack (local 11: EG, EU, DE, NL, FR, IT, PL, ES, GR, SA, AE / turso 0) | Jurisdiction packs are **lazily provisioned** by `src/lib/sgtx/jurisdiction-pack/index.ts` (find-or-create); the 11 local rows were created during dev testing. Production creates its own on demand — production audit is GREEN, so no functional impact. |

**No table showed a numeric shrink inconsistent with these buckets. No missing/extra record could not be attributed to A–D.**

### GovernorDecision reconciliation detail (chain table)
- Local 777 = 750 common + 27 local-test decisions (post-repair e2e runs, Dec 1)
- Turso 757 = 750 common + 7 production decisions (Nov 30 production traffic, `dec-mx3u*`)
- Neon 776 = exact mirror of local taken 2026-12-01 ~19:00 UTC (before the 19:03 local decision)
- Chain verifies 0/0 in all three (Report B, §4).

## 4. Neon Mirror Verification

- 507 tables, exact structural mirror of local at sync time
- Spot counts match local-at-mirror-time (Tenant 55, Trade 29, GovernorDecision 776, Document 12, InboxItem 120, Shipment 7, Activity 533)
- Neon is a **transformed exact-copy mirror** (SQLite→Postgres type mapping; TRUNCATE+INSERT atomic refresh), NOT a live replica — documented intent of `scripts/neon-mirror-full.ts`

## 5. Controlled Recovery Test (isolated copy — live DB untouched)

| Step | Result |
|---|---|
| 1. Snapshot integrity (`PRAGMA integrity_check`) | **ok** |
| 2. Restore procedure (ensure-db file-copy path) | OK |
| 3. Schema reconstruction | **507/507 tables PASS** |
| 4. Loom chain verification after restore | **776 decisions, 0 mismatches PASS** |
| 5. Read test | 55 tenants PASS |
| 6. Write test (txn insert → visible → rollback) | **PASS** (residual 0) |
| 7. Recovery time | **226 ms** (copy + verify + tests) |
| 8. Data loss vs live | 1 GovernorDecision (created 19:03, post-snapshot), 0 all other measured tables |

## 6. Findings Register (this report)

| ID | Severity | Finding | Disposition |
|---|---|---|---|
| D-1 | P3 | `Trade.buyer_financing_required` orphan column in local only (not in Prisma schema) | Cosmetic drift; optional cleanup; no functional impact |
| D-2 | Observation | 29/507 tables divergent between dev and production — all attributed to documented write paths (buckets A–D) | Accepted (dev/prod separation); re-sync recommended only at release boundaries |
| D-3 | Observation | Neon mirror requires retry for transient connection drops (Neon autosuspend) — retry wrapper added in v21.4.3 | Accepted |
| O-01 | Observation | No migration journal; schema-push + runtime schema-guard model | Accepted (guarded); note for institutional reviewers |

---
*Artifacts: `scripts/audit-db-reconcile.ts`, `scripts/audit-recovery-test.ts` (audit branch). All database access read-only except the isolated /tmp recovery copy.*

---

## 7. ADDENDUM (2026-12-01, final acceptance §4) — Disposition record & current state

**Taxonomy:** every divergence is classified **INTENTIONAL | UNRESOLVED | DEFECT**. Live Turso/Neon re-verification was not repeatable this session (credential vault lost to the sandbox session recycle); the last live-verified state (2026-12-01, Report C §§2–4) stands as evidence, and the read-only verification scripts are ready to re-run when credentials are restored.

### 7.1 Disposition of all 29 local↔Turso divergent tables (from §3)

| Bucket | Tables | Disposition | Rationale |
|---|---|---|---|
| A — production activity since last sync (Turso > local) | Activity, InboxItem, SimpleWorkflowEvent, SimpleWorkflowStep, Document, TechProviderPocRun, Incident, ConfigurationHistory, TradeEvent, SimpleWorkflow | **INTENTIONAL** | Production write path (Vercel traffic) on the system of record. Dev/prod separation is by design; re-sync only at release boundaries. |
| B — local test-suite activity since last sync (local > Turso) | GovernorDecision, ComplianceScreening, JurisdictionFabric, TradeStageLog, CanonicalEvent, CustomsDeclaration, Dispute, DisputeEvidence, ArbitrationCase, DistressedCargoListing, LogisticsManualCost, LogisticsRfqHeader, Shipment, TradeContainer, TradeMemoryEvent, TransactionStateVector, TriHistory | **INTENTIONAL** | Synthetic `SGTX-E2E*` records from the dev/test suites on the development database. Never production data. |
| C — divergent record sets | Trade, InboxItem, Shipment, Activity | **INTENTIONAL** | Mixed A+B write paths on the same tables (documented pk-set evidence §3). |
| D — local-only, never synced | JurisdictionPack (11 local / 0 Turso) | **INTENTIONAL** | Lazy find-or-create provisioning (`src/lib/sgtx/jurisdiction-pack/index.ts`); production provisions on demand. **Absent-pack safety now proven by tests** (`tests/unit/gov/jurisdiction-pack-absent-safety.test.ts`, 6/6 PASS: null resolution, fail-closed customs path AS-20, PACK_NOT_FOUND refusal, no auto-faking). |

**Result: 29/29 divergent tables INTENTIONAL. Zero UNRESOLVED. Zero DEFECT among the data divergences.**

### 7.2 Schema divergences

| Item | Disposition | Detail |
|---|---|---|
| D-1 `Trade.buyer_financing_required` (local 82 cols / Turso 81) | **DEFECT (cosmetic, P4, harmless)** | Orphan column from a historical local migration; absent from the Prisma schema, never read/written by Prisma. Present in the local dev lineage (including the committed snapshot). Not removable from production this session (§7 restrictions); cosmetic local cleanup deferred — zero functional impact. |
| L-4 `GovernorDecision.seq` column + UNIQUE indexes (seq, previousHash) | **INTENTIONAL** | This session's atomic-append remediation, applied to the LOCAL dev DB only. Production Turso deliberately NOT migrated (§7: no production database modification); `scripts/audit/loom-seq-backfill.ts` is idempotent and ready for the owner's post-acceptance migration. |
| `IntegrityEvent` table (audit-branch schema, 508th table) | **INTENTIONAL** | L-1 in-database audit trail. Local has 4 rows (chain repair + corrections + INT-3). Production has no such table until the audit branch is merged and migrated. |
| `Tenant.simulationLabel` column | **INTENTIONAL** | PV-1 synthetic-participant labelling (55 tenants labelled). Production application deferred with the branch. |

### 7.3 Current local state vs the committed production image (this session)

`scripts/audit/db-reconcile-current.ts` — baseline: git-committed `db/backups/safety-snapshot.db` @ `origin/audit/v21.4.3-independent-acceptance` (the on-disk snapshot is refreshed automatically by ensure-db on dev restarts and is NOT a stable baseline):

- **506/508 tables identical** (row counts); 508 models = 508 tables (schema parity; `_sgtx_integrity` ↔ model `SgtxIntegrity` via `@@map`).
- **Divergent (all INTENTIONAL):**
  - `GovernorDecision` 793 vs 792 (+1 L-4 verification append through the new atomic primitive, seq 793) + the seq/unique-index column drift (§7.2).
  - `IntegrityEvent` 4 vs 3 (+1 INT-3 correction event).
  - Content-level (count-invisible) divergences: INT-3 invalidations on `IntegrationCatalog`, `GovConnector`, `IntegrationHealth`, `ProviderValidation` — before/after forensic evidence in `audit-results/remediation-int3.json`.
- **Chain status (local): 793 decisions, seq 1..793 contiguous, 0 orphaned links, 0 forked predecessors, full hash verification GREEN** (`audit-results/loom-live-verification.json`).

### 7.4 Neon mirror

- Last live-verified 2026-12-01 (Report C §4): 507 tables, 88,204 rows, 0 mismatches, repaired chain present — a transformed point-in-time mirror of local at sync time, not a live replica.
- This session: unreachable (credential recycle). **UNRESOLVED (verification only)** — re-run `scripts/neon-mirror-full.ts` against the DIRECT endpoint when credentials return; no data action required or performed.

### 7.5 Environment synchronization statement (per §4 requirement)

The environments are **NOT exactly synchronized** — by design and by restriction: local carries this session's audit remediations (L-4 schema + INT-3 invalidations) that production does not, and production carries post-sync production traffic that local does not. No claim of exact synchronization is made. All differences are dispositioned above.
