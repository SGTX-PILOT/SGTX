# PHASE 0 — Full Forensic Audit & Execution Blueprint

**Phase report:** PHASE-00
**Date:** 5 December 2026
**Mandate:** SGTX Full Platform Engineering and Controlled Implementation Mandate (5 Dec 2026), §9 PHASE 0
**Mode:** Read-only audit. **No application code was modified in this phase.** The only files created are the six PHASE 0 deliverable documents listed in §2.

---

## 1. Mandatory first-response confirmations

### 1.1 Exact repository commit inspected

- **Local HEAD (audit baseline):** `8d4a3174560d1191f0ee9c81705479988b4ea452` — 3 Dec 2026 17:00 UTC — branch `main`.
- **GitHub `origin/main` HEAD:** `354439ed4289deff016e1d242daf533d7b818497` (3 Dec 2026) — the commit recorded in blueprint §31.15.
- **Delta:** local is 2 commits ahead; both contain **only evidence artifacts** (Explore-Portals flash-fix screenshots/video + integrity-manifest timestamps). **Source code is identical.** All measurements therefore apply to GitHub main `354439ed`.
- Working tree at audit start: 1 pre-existing modification (`db/backups/integrity-manifest.json`, dev-server guard). No source modifications.

### 1.2 Source documents successfully read

1. **SGTX Complete Master Blueprint v21.0 — Controlled Consolidation (4 Dec 2026)** — full text extracted (76,516 lines) from `upload/SGTX_Complete_Master_Blueprint_v21.0_Controlled_Consolidation_2026-12-04.docx`; **Part 31 read in full** (31.1–31.24), plus controlling sections on GTID/USTN (§4–5), portals (§16), workflow (§25), onboarding (§4.3), and the pilot gates (31.17).
2. **JOZOUR | SGTX Stakeholder Fit Register v21.0 (4 Dec 2026)** — 17 sheets parsed (Master Accounts 152 accounts, Contacts 165, Engagement Log 173, Action Queue 28, Readiness Snapshot, Operating Rules, Dashboard). Treated strictly as **relationship context, not integration evidence** (per Part 31.23).
3. **Engineering Mandate (Pasted Content_1796463334335.txt, 1,348 lines)** — read in full.
4. **Repository** — full forensic inspection (see AS_BUILT.md): 2,944 TS/TSX files, 1,968 API handlers, 507-model × 3 Prisma schemas, 12 portals/246 tabs, CI workflow definition, test suites, mini-services, prior audit reports in-repo (cross-checked, not assumed).
5. **In-repo prior audit artifacts** (e.g. `SGTX_PORTAL_CERTIFICATION_MATRIX.md`, historical gap matrices) — used only as pointers; every count re-measured.

### 1.3 Current CI condition

Latest verified GitHub Actions evidence (run `47146663019` on `354439ed`, per blueprint §31.15 + CRM Readiness Snapshot):

| Stage | Result |
|---|---|
| Lint (ESLint) | ✅ Pass |
| Secrets scan | ✅ Pass |
| Placeholder detector | ✅ Pass (recorded) — **conflicts with local run; see C-03** |
| **TypeScript check** | 🔴 **FAIL (P0) — broad unresolved type errors** |
| Standalone build | ⏭ Skipped (blocked) |
| Prisma validate/generate (dedicated stage) | ⏭ Skipped |
| Registry validation | ⏭ Skipped |
| Vitest | ⏭ Skipped |
| Playwright E2E | ⏭ Skipped |

**Verdict: not CI-green. No build/test/E2E pass may be claimed.** Local gate reproduction (this phase): ESLint ✅; Vitest ✅ (145 pass / 39 skipped); secrets ✅; tradetrust-subset tsc ✅; full-repo tsc **not executable in this sandbox** (OOM at 4096 MB and 2600 MB heaps on a 4 GB/2 vCPU box) — recorded as an environment blocker, with CI FAIL standing as authoritative; mock-detector 🔴 locally (false-positive `placeholder=` attribute class — C-03); registry validation ⚠️ vacuous pass (validates 8 landing links, **0 tabs**).

---

## 2. Files delivered in this phase (all new; nothing modified or deleted)

| # | File | Purpose |
|---|---|---|
| 1 | `docs/architecture/AS_BUILT.md` | Forensic as-built map: measured inventory vs prior claims, layer-by-layer REAL/SIMULATED/MISSING status with file:line evidence, security/tenancy map, CI/test condition, top risks |
| 2 | `docs/architecture/TARGET_ARCHITECTURE.md` | Target state per mandate + Part 31: canonical decision path, 15 layers with delta, data/integration/UX targets, prohibited items |
| 3 | `docs/architecture/REQUIREMENT_TRACEABILITY.md` | Requirement→implementation traceability (mandate §7 domains, §4 governance invariants, §8 UX, §11 quality gates, blueprint section map) + **prioritized gap register** |
| 4 | `docs/architecture/CONFLICT_REGISTER.md` | 15 conflicts (C-01..C-15) with sides, canonical owner, proposed resolution, decision flags |
| 5 | `docs/architecture/DEPENDENCY_MATRIX.md` | Dependency inventory + versions + policy, absent-target matrix, data-store matrix, CI gate matrix, compatibility watchlist |
| 6 | `docs/phase-reports/PHASE-00.md` | This report |

**Schema changes:** none. **API changes:** none. **Code changes:** none (phase constraint respected).

---

## 3. Headline findings (evidence in AS_BUILT.md §3–§8 and the three sub-audits)

**P0 — release blockers / integrity defects**
1. **CI red on TypeScript**; every downstream gate skipped — no evidence chain exists for build, Prisma, registry, unit, or E2E.
2. **Loom chain integrity broken:** `fee-engine/index.ts:1836-1866` writes `GovernorDecision` rows directly (`verdict:"APPROVED"` outside enum, `previousHash:null`, fake signatures) — forks the hash chain on every fee lock. Decision "signatures" are SHA-256(key‖data) digests mislabeled `ed25519:` while the genuine noble-ed25519 path sits unused.
3. **Seven misleading integration claims** in code/UI: admin panel renders six institutions "● Connected" from hardcoded strings; a government-connectors route auto-seeds a fabricated signed Nafeza partnership with `PRODUCTION_CONNECTED`; `gov-gateway` **manufactures customs outcomes with `Math.random()`** and logs `SUCCESS`; `customs-engine` hardcodes `PRODUCTION_CONNECTED`; seed scripts restore false statuses; STRIDE register claims non-existent mTLS adapters; FIN portal shows "6 mandated banks"; Nowlun claims live scraping over a static dataset. Ground truth: **0/10 catalog connectors connected; every institutional adapter is simulated** (most honestly labeled).

**P1 — architectural gaps**
4. Governor enforcement covers **27.8%** of API handlers (548/1,968 call it); **503 dead imports**; 55 DB-writing routes have zero governor reference; the **89-gate registry is decorative** (never consulted by `governorDecide`); OPA/WasmEdge/NATS are simulations; **transactional outbox entirely missing**.
5. **Fee policy conflict:** engine/constitution 0.03–1.50% vs simulated OPA layer 0.1–2.5% vs marketing 0.144%; **CommissionLock does not exist** (0 occurrences); dispute states only cover customs-fee disputes.
6. **Registry truth defect:** the CI "canonical registry validation" gate validates 8 landing marketing links and **0 tabs**, returns hardcoded `ok:true`; both registry test suites are `describe.skip`'d; stale counts (204/247 vs measured 246) persist in comments/tests.
7. **Triple portal duplication (~42k lines):** `/portal` dispatcher (real) vs bespoke cockpit re-implementations (`/operations` 7,457 L, `/money` 3,844 L…) vs landing demo set keyed by a **different numeric portal-id scheme**; plus **~10,900 lines of never-imported dead UI** in 12 files.
8. **Dual-mode toggle** UI never calls its real `switch-context` endpoint (two divergent client-only copies; absent from CockpitShell); **5 dead buttons** in `FeeDisputeScreens.tsx` including a second "File Dispute".

**P2 — quality debt**
9. i18n/RTL effectively absent in the portal layer (0 `t()` in the 12,749-line dispatcher; ~232 hardcoded strings in `/operations`); 3 parallel Prisma schemas with a live table off-by-one; no OTel; dev platform key hardcoded.

**What is genuinely working (preserve):** edge JWT/CSRF/rate-limit chain; tenant-isolation test; 245/246 tab resolution to real API-backed screens; trade wizard + draft autosave; USTN services; Loom SHA-256 chain mechanics; fee engine; honest simulation labels; real read-only TrustVC/AIS/EU touchpoints; a certification-grade CI skeleton.

---

## 4. Tests executed this phase (exact commands, exact results)

| Command | Result |
|---|---|
| `bun run lint` (eslint src scripts) | **PASS** — 0 errors, 3 warnings; 2 Babel >500 KB de-optimisation notes (`PortalContent.tsx`, `hs-code-database.ts`) |
| `npx tsc --noEmit` (heap 4096 MB) | **NOT EXECUTABLE** — OOM-killed (exit 137); sandbox 4 GB RAM, no swap |
| `npx tsc --noEmit` (heap 2600 MB) | **NOT EXECUTABLE** — OOM-killed (exit 137) |
| `npx tsc --noEmit -p tsconfig.tradetrust.json` | **PASS** (exit 0) |
| `bun run test` (vitest run) | **PASS** — 14 files passed / 2 skipped; **145 tests passed / 39 skipped**; 9.92 s |
| `bun run scripts/cert/validate-registry.ts` | **VACUOUS PASS** — reports `Portals: 8, Tabs: 0, OK: true` (validates landing links; zero tabs; hardcoded ok) |
| `bash scripts/cert/mock-detector.sh` | **FAIL** (exit 1) — `placeholder` matches are HTML `placeholder=` attributes (false-positive class); conflicts with CI-recorded pass (C-03) |
| `bash scripts/cert/secrets-scan.sh` | **PASS** — no credential literals |
| `bun run build` | **NOT RUN** — prohibited in this environment; also skipped in CI upstream |
| Playwright E2E | **NOT RUN** — skipped in CI; 1 spec file exists |

*Note: per mandate §11, nothing skipped is reported as passed. The two NOT-EXECUTABLE/NOT-RUN gates are stated as such.*

---

## 5. Unresolved issues

1. Full-repo TypeScript error inventory cannot be produced in this sandbox (memory). PHASE 1 must run on an adequate runner (CI-class: 4 GB heap succeeded per CI comment; requires ≥8 GB RAM machine or CI itself).
2. CI-recorded vs local mock-detector discrepancy (C-03) — needs the actual CI log to reconcile.
3. Live SQLite shows 508 tables vs 507 models at boot (schema-guard passes; count source needs reconciliation) — C-15.
4. `tradetrust-verifier` mini-service was down at audit; its fail-closed behavior (`UNRESOLVED`) is correct but the service should be running for PHASE 8 verification.
5. The exact per-error TypeScript fix plan is deliberately deferred to PHASE 1 (this phase modifies no code).

---

## 6. Decisions requiring your approval

1. **D-1 (C-01):** Adopt **0.03%–1.50%** as the single constitutional fee envelope, with **1.5% of agreed invoice value to the trader/exporter** as the JOZOUR per-deal commercial rate — and retire the 0.1–2.5% policy layer + 0.144% marketing references. *(Blocks PHASE 9 unification; not PHASE 1.)*
2. **D-2 (C-09 scheduling):** Approve shipping the **integration-truthfulness hotfix** (the 7 defect sites only) inside **PHASE 1**, so no false "Connected/PRODUCTION" claim persists during remediation. Recommended: yes.
3. **D-3 (C-06):** Confirm the **landing demo portal set** (12 dashboard + 12 workflow files, numeric-id scheme) is **retired, not maintained**, once the PHASE 2 design system lands. *(Blocks PHASE 2 scope.)*

---

## 7. Phase acceptance criteria

| Criterion (mandate PHASE 0) | Status |
|---|---|
| Read source specifications | ✅ (blueprint v21.0 full extraction + Part 31 complete; CRM 17 sheets; mandate complete) |
| Inspect complete repository | ✅ (2,944 files; deep sub-audits: Governor P0-A, Integrations P0-B, Frontend P0-C) |
| Inspect main branch and CI | ✅ (commit + run 47146663019 condition; local gate reproduction) |
| Inventory portals/routes/tabs/APIs/models | ✅ (12/246, 18+1 routes, 1,968 handlers, 507×3 models — all re-measured) |
| Identify duplicated/unused code | ✅ (3 surface sets; ~10.9k dead UI; 503 dead imports; 12 dead files listed) |
| Identify mocked/incomplete functionality | ✅ (OPA/WasmEdge/NATS/outbox/CommissionLock/AFER; 7 misleading claims) |
| Map existing architecture | ✅ (AS_BUILT §2–§3) |
| Identify integrations + actual status | ✅ (0/10 connected; complete real-call list; simulation census) |
| Map security/tenancy/roles enforcement | ✅ (summary level; deep ABAC matrix explicitly deferred to PHASE 3 per mandate scope) |
| Feature-to-code traceability matrix | ✅ (REQUIREMENT_TRACEABILITY.md) |
| Identify technical/spec conflicts | ✅ (CONFLICT_REGISTER.md, C-01..C-15) |
| Dependency/compatibility matrix | ✅ (DEPENDENCY_MATRIX.md) |
| Prioritized gap register | ✅ (REQUIREMENT_TRACEABILITY.md §F) |
| Proposed architecture + phase dependency map | ✅ (TARGET_ARCHITECTURE.md) |

**All PHASE 0 acceptance criteria: PASS.** No code was modified. The audit is evidence-based; every count is re-measured; every NOT-RUN gate is reported as such.

---

## 8. Proposed PHASE 1 scope (for approval — not started)

**PHASE 1 — Technical foundation and CI stabilisation:** restore CI green honestly — fix TypeScript errors at cause on an adequate runner (no `any`, no blanket exclusions, no suppressions); reconcile shared API contracts; verify Prisma generation/migration integrity; make the registry-validation gate real (validate `PORTALS`, un-skip CERT-4/26, correct counts); resolve C-03 (mock-detector pattern); optionally include the D-2 truthfulness hotfix if approved; exit evidence = full pipeline green including build + Playwright on CI.

---

# PHASE 0 COMPLETE — AWAITING APPROVAL

Per mandate §13, implementation work is stopped. PHASE 1 will not begin until you reply:

**`APPROVE PHASE 0`**

(If you wish to adjust scope — e.g., approve decisions D-1/D-2/D-3 or split PHASE 1 — state it with your approval.)
