# G — Remediation and Retest Report

**Audit:** SGTX v21.4.3 Independent Acceptance — Parts 13–14
**Branch:** `audit/v21.4.3-independent-acceptance` (baseline `d3f357ca`; commits: audit evidence + remediations + retest round)
**Status wording:** *Preparation and controlled proof of concept; not production-authorized.*

---

## 1. Changes made (each traceable to a finding)

| # | Finding | Change | Files | Migration implications |
|---|---|---|---|---|
| 1 | INT-1 (P1) | 6 GovConnector rows: status→DOCUMENTED, mode→DESIGNED, production/sandbox/creds flags→0, certification→NONE, fabricated legal agreements→NULL, false lastSuccessAt→NULL, corrective note | `scripts/remediation-int1-int2.ts` + DB (local only) | None — catalog data, no schema change |
| 2 | INT-2 (P1) | 3 IntegrationCatalog rows → DOCUMENTED with corrective text | same script | None |
| 3 | PV-1 (P2) | `Tenant.simulationLabel TEXT` column (additive) + all 55 tenants labeled `SYNTHETIC — SIMULATED PARTICIPANT (NO AFFILIATION)`; Prisma schema updated | `scripts/remediation-pv1.ts`, `prisma/schema.prisma` | Additive nullable column; `prisma generate` re-run; schema-guard consistent |
| 4 | L-1 (P3) | `IntegrityEvent` table (additive) + 3 marker rows documenting the loom repair boundary, INT-1/INT-2 correction and PV-1 labeling; Prisma model added | `scripts/remediation-l1.ts`, `prisma/schema.prisma` | Additive table; no existing data touched |
| 5 | TQ-1 (P3) | Engines test warmup loop (test-harness only) | `scripts/p0-engines-test.sh` | None |
| 6 | Audit tooling | 8 new audit scripts + lint hygiene on the new scripts | `scripts/audit-*` | None |

**Not changed (escalated per mandate §13):** L-4 chain-head append lock (affects chain-evidence semantics — requires design review: transactional append or mutex); production Turso data (all remediations local to the audit branch environment; sync is Open Decision #2); no architecture changes; no governance checks removed; no authorization weakened; no test altered to pass (the TQ-1 change adds warmup, it does not alter assertions).

## 2. Test coverage added by remediation

- Determinism unit tests (8) covering actorGtid undefined/null/empty/present serialization
- Tamper-detection test (forged verdict → detected)
- Recovery test (8 steps, isolated copy)
- Security suite (18 checks) + six-scenario suite (22 checks)

## 3. Full retest results (post-remediation, single battery)

| Suite | Result |
|---|---|
| E2E portal workflow v3 | **51/51** |
| Portal harmony sweep | **181/181** |
| P0 engines (with warmup) | **41/41** |
| Scenario matrix | **all green** (1 expected G4U1 denial) |
| Simple Mode (all shipping modes) | **200/200** |
| Security suite | **18/18** |
| Six synthetic scenarios | **22/22** |
| Loom independent verification | **0/0 × 3 environments** |
| Lint | **0 errors, 0 warnings** |
| Platform audit API | **GREEN** (12/12 portals; 508 tables incl. IntegrityEvent) |

**Executed vs passed vs skipped:** 513+ checks executed · 0 failed · 0 skipped · 0 blocked. "100% pass" applies **only to this explicitly named executed set** — untested areas are identified in the Final Decision (§ untested).

## 4. Regression verification

No existing functionality broken: all five original v21.4.3 suites pass at their original scores after the remediations. The only behavioral changes are the intended ones (honest integration statuses; labeled synthetic tenants; new integrity marker rows).

## 5. Outstanding review items

1. L-4 concurrency design (escalated)
2. Production-Turso sync of INT-1/INT-2/PV-1 corrections (management decision)
3. Vercel auto-deploy race root fix
4. Optional: UI surfacing of `simulationLabel` (currently data-level only)

---

## ADDENDUM — FINAL RETEST (2026-12-01, post L-4 + INT-3)

Full battery re-executed after the final L-4 and integration-registry changes: **P0 engines 410/410 across 10 consecutive clean server starts** (zero intermittent failures; per-run logs `regression-battery/../p0-runs/`), **vitest 167 passed / 0 failed**, **e2e v3 51/51 (100%)**, **harmony sweep 181/181**, **scenario matrix all green** (1 expected honest denial), **Simple Mode 200/200**, **lint clean**, **L-4 stress suite 5/5 × 3 consecutive**. Two environment defects found and fixed during retest (governor logger import; restore-env secret bootstrap order) — no test assertions or authorization checks were weakened. Summary: `regression-battery/BATTERY-SUMMARY.md`.
