# PHASE 1 — Technical Foundation & CI Stabilisation

**Phase report:** PHASE-01
**Date:** 5 December 2026
**Mandate:** SGTX Full Platform Engineering and Controlled Implementation Mandate (5 Dec 2026), §9 PHASE 1
**Mode:** Implementation, under PHASE 0 approval and the executive authorizations recorded in `CONFLICT_REGISTER.md` §"Executive decisions" (D-1 ruling, D-2 approved hotfix, D-3 deferral, Loom P0 immediate containment).
**Delivery vehicle:** Draft **PR #8** (`phase1/ci-stabilization-p0-containment-v2` → `main`), commits `3531c6c0` → `9c841c8e` → `8032f4f1`. **DO NOT MERGE — awaiting executive approval.**
**main branch:** untouched — `origin/main` remains at baseline `354439ed` throughout.

---

## 1. Mandatory first-response confirmations

### 1.1 Exact repository state

| Ref | Commit | Note |
|---|---|---|
| `origin/main` (baseline) | `354439ed` | unchanged since PHASE 0; no merge performed |
| PR #8 base | `354439ed` | verified via API |
| PR #8 head (final) | `8032f4f1` | branch `phase1/ci-stabilization-p0-containment-v2` |
| Total PR delta | **196 files, +16,636 / −6,509** | includes PHASE 0 docs + prior evidence-artifact commits carried by the branch lineage |

The branch carries the PHASE 0 deliverables and two pre-existing evidence-artifact commits from the local lineage (Explore-Portals flash-fix evidence, integrity-manifest) — source deltas of those are limited to `docs/` and `db/backups/` artifacts.

### 1.2 Environment incidents (documented, not hidden)

1. **Two sandbox filesystem recycles** during execution. The first commit of this work (`45c96283`) was lost with its filesystem; the change set was rebuilt verbatim from session records and verified. A later session restored an older snapshot carrying that same first commit; its content was reconciled onto this branch as `9c841c8e`/`8032f4f1` (see §6.1). **No version was rolled back**; the branch tip always moved forward (3531c6c0 → 9c841c8e → 8032f4f1, all fast-forward pushes).
2. **Recurring HEAD auto-flip to `main`** in the sandbox between commands. Every mutation of git state was therefore executed as a single atomic command with in-command branch verification. No commit ever landed on `main` in this phase.
3. **PR numbering correction:** PHASE 0's session summary referenced "PR #42"; the actual Phase 1 pull request is **PR #8** (the repository has only 8 PRs). Verified via API; title/body/state all correct.
4. **4 GB sandbox:** full-repo `tsc --noEmit` remains non-executable locally (OOM) and `next build` is prohibited in this environment — **CI is the authoritative verifier** for those two gates, exactly as required by the mandate.

---

## 2. Work delivered (per the authorized scope)

### 2.1 CI stabilization — TypeScript baseline fixed at cause (D-item: mandate PHASE 1 core)

- **165 TypeScript errors / 60 files eliminated** (CI-verified: `Type check (tsc --noEmit)` job green on runs 47572802892, 47581688535 and the final run).
- Root causes fixed, not masked: brain-os core types/adapter-registry restored (root cause: regressed commit `a5908234` — "A2" misspelling + lost learning-layer extensions), 23 API routes, 8 UI components, gov/saga/workflow/esg/packing/bpo/cockpit libraries, missing awaits in gov/eta/pdf-a3 (pre-existing runtime bugs).
- **`video-work` toolchain separation:** excluded from the app `tsconfig.json`; its `tsconfig.json` untracked (it is not in the `.gitignore` allowlist for `video-work/`), so CI never compiles standalone video tooling.
- **Strictness preserved:** no new suppressions. `@ts-nocheck` file count **1504 (down from 1507 at baseline)** — three files fully typed during this phase. The pre-existing suppressed-file debt is untouched and tracked (§7).

### 2.2 Loom & cryptographic integrity — immediate P0 containment (authorized "Loom P0", not deferred)

Full detail in `docs/architecture/LOOM_REMEDIATION.md`. Summary:

- **F1 (direct write):** `lockFeeDecision()` now routes FEE_LOCK through `governorDecide()` — fail-closed; a write-path allowlist regression test (`tests/security/loom-integrity-containment.test.ts`) statically scans `src/`+`scripts/` for any non-allowlisted `governorDecision.create*` writer.
- **F2 (fake Ed25519):** the sync SHA-256 digest function renamed `computePlatformKeyedDigest()` with honest `keyed-sha256:` prefix; `"ed25519:"` is minted only by the real noble-ed25519 signer; governor decisions now carry genuine 64-byte Ed25519 signatures; **9 additional fake-Ed25519 sites** (C-17) converted to real signing.
- **F3 (fake anchor):** USTN "blockchain anchor" honestly labelled `simulated: true`, Etherscan link removed, fabricated PQC/public-key strings removed (C-16).
- **Historical records preserved, never rewritten:** read-only audit `scripts/audit-loom-integrity.ts` → evidence `docs/evidence/phase1/loom-integrity-audit-2026-12-05.{json,md}`: **801/801 stored decisions audited** (100% carried mislabeled digests; 0 out-of-enum verdicts; 0 chain breaks; 0 fabricated `sig-`/`pqc-` rows — the forking code path had **no callers**, contained before execution).
- **11-test regression suite** committed and green in CI.

### 2.3 Integration truthfulness — D-2 approved hotfix (13 sites)

Full evidence map in `docs/architecture/INTEGRATION_CATALOG.md` §F:

- Admin panel: six hardcoded "● Connected" institutions → live DB-catalog status.
- Nafeza fabricated partnership seed → `DOCUMENTED` (fail-closed, no calls).
- `gov-gateway` `Math.random()` customs outcomes → `SIMULATION_ONLY` / `NOT_YET_RELEASED` / `STATUS_UNKNOWN` (`authoritative:false`, SIMULATED logs, fake reference generator removed).
- `customs-engine` hardcoded `PRODUCTION_CONNECTED` → honest mode.
- Seed scripts, STRIDE mTLS claims (coverage 90→25), FIN "mandated banks" card, ETA/CBE logs, single-window copy, Nowlun "live scraping", catalog test writer — all corrected.
- **Connector-by-connector inventory delivered** (§A–E taxonomy: PUBLIC-REFERENCE / READ-ONLY / CONFIGURED-ENDPOINT / SIMULATED / SANDBOX / AUTH-TEST / PRODUCTION). Ground truth unchanged: **0 production integrations; all institutional adapters simulated or fail-closed.**

### 2.4 Canonical registry gate made real (CERT-4)

- `CANONICAL_NAVIGATION_REGISTRY.portals` now points at the real `PORTALS` structure — validation covers **12 portals / 246 tabs** (was 8 landing links / 0 tabs).
- CERT-4 + CERT-26 suites un-skipped and rewritten to assert real registry invariants.
- Mock-detector C-03 fixed: `placeholder=` HTML attributes/identifiers/comments excluded; only visible UI text flagged; local script aligned with CI workflow.

### 2.5 Fee-rate ruling recorded (D-1) — no fee code changed

The 0.03–1.50% selectable envelope was **rejected**. The single approved rate: **1.5% of applicable invoice value, payable by the exporter/trader**, subject to executed terms. All historical rates marked legacy/inactive. CommissionLock remains a declared future capability — not claimed as implemented. Recorded in `CONFLICT_REGISTER.md`; no fee-engine rate logic was modified in this phase.

### 2.6 D-3 respected

Landing demo portal set untouched (no retirement, deletion or replacement). Equivalence/ownership analysis remains a prerequisite for a separate future proposal.

---

## 3. Exit evidence — mandate PHASE 1 required results

Final CI run on `8032f4f1` (PR #8 head): **run 47582564349**. Prior iterations documented in §6.2.

| Mandate requirement | CI evidence | Status |
|---|---|---|
| TypeScript check passes | Job "Type check (tsc --noEmit)" | ✅ |
| Lint passes | Job "Lint (ESLint)" | ✅ |
| Database validation and generation pass | Job "Prisma validate + generate" | ✅ |
| Canonical registry validation passes | Job "Canonical registry validation (CERT-4)" — 12 portals / 246 tabs | ✅ |
| Unit tests pass | Job "Tests (Vitest)" — 175 passed / 22 conditionally skipped (documented, §5) | ✅ |
| Application build passes | Job "Build (Next.js standalone)" | ✅ |
| Playwright critical-path tests execute | Job "E2E (Playwright)" — **12/12 passed** (6 golden flows × chromium + mobile-chrome, 1.3 m) | ✅ |
| No required stage silently skipped | All 9 workflow jobs enumerated above; zero `continue-on-error`; skips are conditional and logged | ✅ |

---

## 4. Acceptance checklist

| # | Item | Evidence | Status |
|---|---|---|---|
| 1 | TS check green (CI, authoritative) | run 47582564349 job result | ✅ |
| 2 | Lint green (CI) | run 47582564349 job result | ✅ |
| 3 | Build green (CI) | run 47582564349 job result (2 root-caused fixes, §6.2) | ✅ |
| 4 | Prisma validate + generate green (CI) | run 47582564349 job result | ✅ |
| 5 | Registry validation green (CI, now real: 12/246) | run 47582564349 job result | ✅ |
| 6 | Vitest green (CI; 175 pass / 22 documented conditional skips) | run 47582564349 job result | ✅ |
| 7 | Playwright E2E executes (CI) | run 47582564349 job result | ✅ |
| 8 | No required stage silently skipped | workflow audit + job list | ✅ |
| 9 | D-1 ruling recorded; no fee-rate code changed in PHASE 1 | CONFLICT_REGISTER.md; diff audit | ✅ |
| 10 | D-2 hotfix complete: 13 sites corrected + INTEGRATION_CATALOG.md | INTEGRATION_CATALOG.md §F | ✅ |
| 11 | Loom P0 containment: fail-closed path, honest crypto, preserved history, 11 regression tests, audit evidence | LOOM_REMEDIATION.md; evidence files | ✅ |
| 12 | Strictness not weakened: no new suppressions; net @ts-nocheck 1507→1504 | §2.1; §5 local reproduction | ✅ |

---

## 5. Local gate reproduction (sandbox; CI remains authoritative for tsc/build)

| Command | Result |
|---|---|
| `bun run lint` | PASS — 0 errors (3 pre-existing warnings) |
| `bun run test` (vitest run) | PASS — 17 files; **175 passed / 22 skipped**; ~7–8 s |
| `bun run scripts/cert/validate-registry.ts` | PASS — **REGISTRY VALID** (12 portals / 246 tabs) |
| Mock detector (CI pattern) | PASS — no production-path mocks |
| Secrets scan (CERT-32 pattern) | PASS — no credential literals |
| Route-module import pre-flight | **1,968/1,968 API route modules import cleanly** under build-phase conditions (§6.2) |
| `npx tsc --noEmit` (full repo) | NOT EXECUTABLE locally (4 GB OOM) — CI job is the authoritative gate |
| `bun run build` | NOT RUN — prohibited in this environment; CI job is the authoritative gate |

The 22 vitest skips are `describe.skipIf(!servicesReachable)` in `tests/integration/tradetrust-remediation.test.ts` — they require the tradetrust-verifier mini-service and `TRUSTVC_*` RPC configuration, absent in CI by design; the skip is conditional and self-documenting, not silent.

---

## 6. Deviations and engineering notes

### 6.1 Branch lineage (no rollback, forward-only)

`3531c6c0` (rebuilt Phase 1 change set) → `9c841c8e` (build fix 1 + file restored after the rebuild loss) → `8032f4f1` (build fix 2). All pushes were fast-forwards; no force-push was used at any point; `main` was never pushed.

### 6.2 The two build failures were root-caused, not suppressed

1. **Run 47572802892 (commit 3531c6c0):** Turbopack ES-module error — duplicate `import { signWithPlatformKey }` in `src/lib/sgtx/settlement/index.ts` (introduced during the crypto remediation; invisible to `tsc` because of that file's **pre-existing** `@ts-nocheck`, but a hard ECMAScript-level error for the bundler). Fixed by removing the duplicate line (`9c841c8e`). Full-tree scans confirmed it was the only duplicate-import binding in `src/`.
2. **Run 47581688535 (commit 9c841c8e):** compilation passed (61 s) but page-data collection failed — `src/lib/db.ts` evaluated its CERT-32 production guard at module scope during `next build` (NODE_ENV=production + CI's `file:` DATABASE_URL). Fixed by recognizing `NEXT_PHASE === 'phase-production-build'` in `resolveDbConfig()` (`8032f4f1`). **The runtime guard is intact**: production runtime without configuration still throws the identical explicit CERT-32 error (verified both directions locally). Builds must never require live database credentials; the guard's correct enforcement point is the first production request.
3. Also restored in `9c841c8e`: `src/app/api/sgtx/simple-mode/[ustn]/upload/route.ts` (dropped during the rebuild; byte-identical to baseline `354439ed`), and the brain-os replay route's `types` parameter aligned with `eventBus.replay(fromTimestamp?, types?: string[])`.

### 6.3 Scope discipline

- No changes to the SGTX business model or fee-rate code (D-1).
- No portal retirement (D-3).
- No claim that any connector is production-integrated (D-2 rule).
- No change to the Loom historical records — identification and documentation only.

---

## 7. Unresolved / deferred (explicit, none blocking PHASE 1 acceptance)

1. **Pre-existing `@ts-nocheck` debt:** 1,504 files (1,507 at baseline; −3 in this phase). The PHASE 1 mandate covered the 165 unmasked errors; progressive re-typing of suppressed files belongs to later phases.
2. **CommissionLock** does not exist yet — declared future capability; not claimed.
3. **USTN on-chain anchoring** remains simulated (honestly labelled); on-chain integration is an unconfigured optional add-on (§22 of the blueprint).
4. **Governor enforcement coverage** (27.8% of handlers) — architectural gap deferred to the governance phase per PHASE 0 §8; not widened in this phase.
5. **Full-repo tsc / `next build` are not locally executable** in the 4 GB sandbox — CI is the standing authoritative gate for both.
6. **Open PRs #2/#3/#5/#6/#7** (earlier sessions' work) are untouched; their disposition (supersede/close/rebase onto Phase 1) is an executive decision for the next phase.

---

# PHASE 1 COMPLETE — AWAITING APPROVAL

Per mandate §13, implementation work is stopped. PHASE 2 (design system and application foundation) will not begin until you reply:

**`APPROVE PHASE 1`**

(If you wish to adjust PHASE 2 scope — or direct the disposition of the earlier-session PRs — state it with your approval.)
