# B — Loom Forensic Report (Part 4)

**Audit:** SGTX v21.4.3 Independent Acceptance — Loom chain and data-loss incident investigation
**Status wording:** *Preparation and controlled proof of concept; not production-authorized.*
**Method:** Independent verification code written for this audit (`scripts/audit-loom-independent-verify.ts`, `scripts/audit-loom-orphan-search.ts`) — does not reuse the repair script or `auditFullLoomChain()`. All database access read-only.

---

## 1. Original Defect (4.1) — CONFIRMED and correctly fixed

**Defect:** `governorDecide()` built the canonical decision JSON with a raw `actorGtid` parameter. When the caller passed `undefined` (system decisions with no acting tenant), `JSON.stringify` **omitted the key**, while the audit-time recompute serialised the stored SQL `NULL` as `"actorGtid":null` — a different byte string, producing a different SHA-256 for every actor-less decision.

**Evidence:** Exactly **15 actor-absent decisions** exist in all three environments (count identical in local, Turso, Neon) — matching the 15 pre-repair content-hash mismatches recorded in both repair reports.

**Fix verified (code review + 8/8 determinism unit tests):**
- Creation side normalises `actorGtid: actorGtid || null` before serialisation.
- Undefined, null, and empty-string inputs all normalise to `null`; stored-null round-trips byte-identically (tests: actor-undefined, actor-null, actor-present, empty-string, genesis literal, non-genesis prefix, tie-break ordering, conditions round-trip — **8/8 pass**).
- Ordering is now a deterministic total order `(createdAt, id)` in BOTH `getPreviousLoomHash()` (desc) and `auditFullLoomChain()` (asc).

**Data-level note:** No duplicate `createdAt` values exist in any environment (tie-break has never been exercised by production data), but the code-level guarantee is now deterministic regardless.

## 2. The Four Orphaned Links (4.2) — root cause was NOT four lost rows

Pre-repair, four decisions referenced predecessors that were not their immediate predecessor in `(createdAt, id)` order. Independent investigation across 9 git snapshots + the Nov 14 backup + live Turso established **two distinct mechanisms**:

### Fork 1 — concurrent-creation fork (confirmed by duplicate pointer)
| Row | createdAt (UTC) | pre-repair previousHash |
|---|---|---|
| `dec-mw0tbsdhm90jms` | Nov 3 14:58:23.717 | (chain head at the time) |
| `dec-mw0tce3lw2palr` | Nov 3 14:58:51.874 | `sha256:8b1ea108…` ← |
| `dec-mw0tce9yvf4ofl` | Nov 3 14:58:52.102 | `sha256:8b1ea108…` ← **same pointer** |

Two decisions created **228 ms apart** both read the same chain head → a genuine fork. Exactly **one duplicate predecessor pointer** exists in the entire pre-repair Turso data — this one.

### Forks 2–4 — creation-vs-mirror races
| Orphaned successor | Created | Pointed to | Rows skipped |
|---|---|---|---|
| `dec-mw113kbr28tf3o` | Nov 3 18:35:56 | `dec-mt8ty26oq043yq` (Aug 25) | all rows Aug 25 → Nov 3 15:00 |
| `dec-mwi4jm5meqe6ix` | Nov 15 17:44:29 | `dec-mw0tezcamj0gii` (Nov 3 15:00) | Nov 3 15:00 → Nov 15 17:44 window |
| `dec-mwj5xu3skkpgyy` | Nov 16 11:11:18 | `dec-mwcbck8tbu3wr0` (Nov 11 16:08) | Nov 11 → Nov 15 19:37 window |

Each successor was created when the visible chain head was an **older** row (its creation-time environment did not yet contain the intervening rows); the intervening rows arrived later via Turso↔local mirror operations. Consistent with the platform's documented sync history (v21.3 "Turso/local zero-drift" cycles).

### Were records lost?
- **Turso (production): NO rows lost.** All 4 referenced predecessor rows exist in Turso today (verified by decisionId). Production holds 757 decisions with full historical row coverage.
- **Local (dev): 4 rows lost** (`dec-mw0tbsdhm90jms`, `dec-mw0tezcamj0gii`, `dec-mwcbck8tbu3wr0` lost; `dec-mt8ty26oq043yq` retained) — lost during local restore/data-loss cycles; **recoverable**: all four are present in git snapshot `49d475c8` (Nov 24) through `2e80f9ef` (Nov 30) and in live Turso.
- **No approval or authorization verdict was altered** by the loss or the repair: the repair writes only `loomHash` and `previousHash` (verified: `UPDATE GovernorDecision SET loomHash = ?, previousHash = ? WHERE id = ?`); every verdict/condition/signature is byte-identical to the pre-repair before-file.

## 3. Repair Operation Audit (4.3)

**Script reviewed:** `scripts/repair-loom-chain.ts` (committed `d3f357ca`).

| Property | Assessment |
|---|---|
| Deterministic order | ✓ `(createdAt, id)` — matches the patched chain-build and audit order |
| Fixed serialization applied | ✓ `actorGtid ?? null` — byte-identical to patched creation side |
| Content preservation | ✓ Only `loomHash`/`previousHash` written; verdicts, conditions, signatures untouched |
| Before-evidence | ✓ Full row dumps for all affected rows (`db/backups/loom-repair/*-before-*.json`) |
| After-evidence | ✓ Repair reports with counts, pre/post mismatch tallies, first 50 repair entries |
| Post-verification | ✓ Re-runs the audit algorithm after writing; reported 0 mismatches |
| Authorization trail | ⚠ Git commit + forensic files exist, but **no in-database repair/integrity-break marker** was written (see Finding L-1) |

**Numbers reconciled (independently recomputed from before-files):**
- Local: 751 decisions pre-repair, 15 content mismatches, 725 re-sealed — before-file contains 725 affected rows ✓
- Turso: 757 decisions pre-repair, 15 content mismatches, 731 re-sealed, 26 untouched ✓; pre-repair link breaks reconstructed from before-file = **4** (same rows as local) ✓

## 4. Independent Verification of All Environments (4.4)

Verification code written independently; canonical serialization reconstructed from the schema semantics, not copied from platform code. Results (2026-12-01 ~19:35 UTC):

| Environment | Decisions | Content mismatches | Link mismatches | Verdict |
|---|---:|---:|---:|---|
| Local `db/custom.db` | 777 | **0** | **0** | ✓ VERIFIED |
| Turso (production) | 757 | **0** | **0** | ✓ VERIFIED |
| Neon (mirror) | 776 | **0** | **0** | ✓ VERIFIED |

**Post-repair tamper check:** every re-sealed row in all three environments still carries exactly the hash produced by the 2026-12-01 18:31 repair (cross-checked against the repair reports) — **no tampering since repair**.

## 5. Chain Continuity Determination

- **Row-content continuity: PRESERVED.** All 750 common historical decisions retain identical verdicts/conditions/signatures; the 15 affected content hashes were recomputed from unchanged content under the corrected canonical serialization.
- **Hash continuity: NOT preserved across the repair boundary.** The pre-repair chain (built with the defective serialization and containing 4 fork breaks in BOTH local and Turso) is superseded by a deterministically re-sealed chain as of 2026-12-01T18:31Z. This is an **acknowledged repair boundary**, not a recovery of the original chain. The original chain state remains independently reconstructible and verifiable from the before-files and git history (demonstrated in §3).
- **Historical decisions lost:** none in production; 4 in local dev (recoverable from snapshots/Turso; identified by ID in §2).

## 6. Findings Register (this section)

| ID | Severity | Finding | Status |
|---|---|---|---|
| L-1 | **P3** | Repair created external forensic evidence but no in-database integrity-break/repair marker row; future auditors must rely on git + JSON files | Open — remediation candidate (audit branch) |
| L-2 | Observation | Tie-break `(createdAt,id)` never exercised by production data (0 duplicate timestamps); determinism guaranteed by code review + unit test only | Accepted — code-level guarantee adequate |
| L-3 | Observation | Local dev DB lost 4 rows across restore cycles; local is a dev mirror, not the system of record (Turso retains full history) | Accepted — environment roles documented |
| L-4 | Observation | `getPreviousLoomHash()` still reads "latest row" without serialization-locking; a concurrent fork can recur under simultaneous writes (Fork 1 mechanism) | Open — remediation candidate (audit branch) |

## 7. Recurrence Prevention

- Serialization determinism: fixed at root cause + 8/8 unit tests (this audit).
- Ordering determinism: fixed (total order).
- Remaining recurrence vector (L-4): concurrent `governorDecide()` calls can still fork the chain (read-head-then-write is not atomic). Candidate hardening for the audit branch: wrap decision creation in a transaction with a chain-head uniqueness constraint, or serialize via an append lock.

---
*All verification artifacts: `scripts/audit-loom-independent-verify.ts`, `scripts/audit-loom-orphan-search.ts` (audit branch). Evidence sources: `db/backups/loom-repair/` (4 files), git snapshots `1b2d1d58…2e80f9ef`, `db/backups/custom-20261114-234517.db`, live Turso/local/Neon (read-only).*

---

## ADDENDUM — L-4 CLOSURE (2026-12-01, final acceptance)

L-4 (concurrent append race) was elevated to P1 and CLOSED by root cause:
1. **Single atomic append primitive** (`src/lib/sgtx/governor/loom.ts`): tip-read → canonical serialization → INSERT, guarded by UNIQUE indexes on `seq` (monotonic chain order, immune to same-millisecond ambiguity) and `previousHash` (a predecessor can be claimed exactly once — forks are physically impossible). Losing writers are rejected by the database and retried against the fresh tip (jittered backoff ≤ 8 attempts; busy/timeout/phantom-commit also retried). Durability: read-back verification + FULL WAL checkpoint for local file databases.
2. **All 20 append sites unified** (previously: 10 sites with 4 different chain disciplines, including rows with no linkage at all — FEE_LOCK, gov.oneclick, and four routes whose writes used non-existent columns and always failed silently).
3. **Audit invariants extended**: seq contiguity, unique predecessors, fork + seq-gap detection.
4. **Stress evidence** (isolated copies of the production snapshot; live DBs untouched): 5 scenarios (concurrent, forced-race, duplicates, delayed-transaction, SIGKILL interruption) × 3 consecutive full PASS runs — chain integrity 100% in every scenario of every run.
5. **Live local chain**: 793 decisions, seq 1..793, 0 orphans, 0 forks, hashes GREEN (`loom-live-verification.json`). Forensic note: one deliberate verification append (seq 793, action `debug.test` — later replaced by the permanent `loom-live-verify.ts` runner) is part of the chain and hash-valid.
6. **Two storage-layer findings** documented during stress testing: (a) local SQLite files must run WAL journal mode for correct multi-process visibility (applied to the dev DB; backup scripts made WAL-safe); (b) the libsql local-file adapter can ack an INSERT before durability under extreme multi-process contention (phantom commit) — now detected and retried by the primitive. Neither can fork or gap the chain (unique constraints + verification held in all runs); remote Turso acks only after server-side durability.
7. **Production migration deliberately deferred** per addendum §7 — `scripts/audit/loom-seq-backfill.ts` is idempotent and ready; live Turso loom re-verification script ready (credentials lost to session recycle, documented).
