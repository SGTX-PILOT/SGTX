# PHASE 1 — Final-Acceptance Evidence Supplement

**Document:** PHASE-01-EVIDENCE-SUPPLEMENT.md
**Date:** 6 December 2026
**Purpose:** Six-item evidence supplement requested by the executive before the final Phase 1 acceptance decision. All facts below were re-verified directly against the repository, the live local database, the GitHub API and the Vercel API on 6 December 2026.
**Delivery vehicle:** draft PR #8, branch `phase1/ci-stabilization-p0-containment-v2`. **DO NOT MERGE.**

---

## 1. Loom integrity

### 1.1 The exact code path that previously wrote directly to Loom

`src/lib/sgtx/fee-engine/index.ts → lockFeeDecision()` at baseline `354439ed` wrote a protected `GovernorDecision` (Loom) row **directly**, bypassing the governance-controlled path:

```ts
// BEFORE (baseline 354439ed) — the audited P0 defect:
await db.governorDecision.create({
  data: {
    decisionId,
    action: "FEE_LOCK",
    resourceUstn: ustn,
    payload: JSON.stringify({ feeDecisionId, ustn, finalFee, ... loomHash }),
    verdict: "APPROVED",                    // <- outside the canonical ALLOW|DENY|CONDITIONAL enum
    loomHash,
    previousHash: null,                     // <- forks the global hash chain on every lock
    signature: `sig-${loomHash}`,           // <- fabricated signature string (not a signature)
    pqcSignature: `pqc-${loomHash}`,        // <- fabricated PQC string
    aiConfidence: 1.0,
  },
})
```

### 1.2 How the path is now blocked / redirected

The direct write is **removed**. `lockFeeDecision()` now routes the `FEE_LOCK` decision through **`governorDecide()`** — the single governance-controlled write path (from the current branch head):

```ts
// AFTER — governance-controlled, fail-closed:
governorResult = await governorDecide({
  action: "FEE_LOCK",
  resourceUstn: ustn,
  payload: { feeDecisionId, ustn, finalFee, ..., docHash },
});
// Governor error  -> "Governor decision failed — fee lock blocked (fail-closed)" — lock NOT performed
// Governor DENY   -> "Fee lock denied by Governor" — lock NOT performed
```

`governorDecide()` constitutionally evaluates the decision, chains it to the **real previous hash**, and signs it with the **real platform Ed25519 key**.

### 1.3 Why a fee event can no longer create an unauthorized `APPROVED` record or a `previousHash: null` chain entry

1. **The fee engine contains no `governorDecision.create` call at all** — asserted statically by regression test 8 (`the fee engine no longer writes GovernorDecision rows directly`), which also asserts the `governorDecide` import and `await governorDecide({ action: "FEE_LOCK"` call.
2. **The canonical verdict enum contains no `APPROVED` value** — `export type Verdict = "ALLOW" | "DENY" | "CONDITIONAL"` (regression test 11).
3. **No NEW direct writer of GovernorDecision exists anywhere** — regression test 7 walks the entire `src/` + `scripts/` tree and fails if any file outside the 18-file documented legacy allowlist matches `governorDecision.(create|createMany)(`. The fee engine is explicitly asserted clean.
4. **The fee engine no longer fabricates verdicts or signature strings** — regression test 9 asserts the absence of `verdict: "APPROVED"`, `pqcSignature:`, and the fabricated `sig-` prefix in the fee-engine source.
5. **Fail-closed** — regression test 10 asserts both denial branches (Governor error and Governor DENY).
6. **Historical proof the fork never executed**: the read-only audit of all stored records found **0 chain breaks and 0 out-of-enum verdicts** — the forking code path had **no callers** and was contained before it could ever execute.

### 1.4 Regression tests and results

`tests/security/loom-integrity-containment.test.ts` — 11 tests (F2 signature honesty ×6, F1 write-path containment ×5). Results:

- **CI:** Vitest job green on run **47582564349** (commit `8032f4f1`) and run **47583606652** (commit `0f7c8f13`) — 175 passed / 22 conditionally skipped, 0 failed.
- **Local re-run this session (6 Dec 2026):** `vitest run tests/security/loom-integrity-containment.test.ts` → **11/11 passed** (1.06 s), every test name individually green.

### 1.5 Historically affected records — identified, preserved, NOT rewritten

Read-only audit `scripts/audit-loom-integrity.ts` → evidence `docs/evidence/phase1/loom-integrity-audit-2026-12-05.{md,json}` (record-by-record table of all affected IDs):

| Metric | Value |
|---|---|
| Total GovernorDecision records audited | **801** |
| Records with mislabeled SHA-256 digests (`ed25519:` prefix, 32 bytes) | **801 (100%)** |
| Verdicts outside canonical enum (incl. any `APPROVED`) | **0** (census: ALLOW 789 / DENY 12) |
| Chain linkage breaks (`previousHash` forks) | **0** |
| Fabricated `sig-`/`pqc-` rows in DB | **0** |

All 801 records remain in place, unmodified. Their mislabeled signature strings are documented as what they are (keyed SHA-256 digests, cryptographically impossible as Ed25519); their chain hashes still verify. New decisions carry genuine 64-byte Ed25519 signatures.

---

## 2. Cryptographic integrity

### 2.1 Every location where SHA-256 digests were previously labelled `ed25519:`

**Original site (F2):** `src/lib/sgtx/crypto/platform-key.ts` — `signWithPlatformKeySync()` computed `sha256(data + ":" + key)` and returned `"ed25519:" + hmac.slice(0, 128)`; `verifyPlatformSignatureSync()` mirrored it. This mislabeled digest was consumed by the Governor decision path.

**9 additional fake-Ed25519 sites (finding F2b / conflict C-17), all discovered by the new regression test during containment and all converted to real Ed25519:**

| # | Site | Use |
|---|---|---|
| 1 | `src/app/api/sgtx/financing/sign/route.ts` | financing agreement signature |
| 2 | `src/lib/sgtx/settlement/index.ts` | monthly statement signature |
| 3 | `src/lib/sgtx/distressed/index.ts` | micro-contract governor signature |
| 4 | `src/lib/sgtx/packing/index.ts` | pallet VC proof (now async) |
| 5 | `src/lib/sgtx/ustn/index.ts` | USTN QR signature (now async) |
| 6 | `src/lib/sgtx/ustn/index.ts` | USTN offline "verifier" (now real verification) |
| 7 | `src/app/api/sgtx/auth/legal-recovery/route.ts` | legal-recovery signature |
| 8 | `src/app/api/sgtx/auth/legal-recovery/[id]/route.ts` | legal-recovery signature |
| 9 | `src/app/api/sgtx/platform/break-glass/activate/route.ts` | break-glass authorization |
| 10 | `src/lib/sgtx/governor/constitutional-addons.ts` | constitutional add-on signatures (×2 functions) |
| 11 | `src/lib/sgtx/identity/index.ts` | identity trust-passport |

(The register records these as "9 additional sites"; the table enumerates the individual files/functions involved.)

### 2.2 Corrected implementation

- The sync mislabelled signer is **deleted**; its honest replacements are `computePlatformKeyedDigest()` / `verifyPlatformKeyedDigest()` with the **`keyed-sha256:`** prefix (regression test 5 asserts the prefix and that it does NOT verify as Ed25519).
- `"ed25519:"` is minted **only** by `signWithPlatformKey()` (`platform-key.ts:46`) using **@noble/ed25519** — real 64-byte signatures (128 hex chars), verifiable with `verifyPlatformSignature()` (regression tests 3 & 4: valid signature verifies; tampered payload fails).
- The Governor decision path awaits `signDecisionEd25519(decisionJson)` — the real async signer (regression test 6).
- The fabricated `SGTX_PUBLIC_KEY` constant was removed; USTN offline verification now performs **real Ed25519 verification** against the platform public key.

### 2.3 Hash-only operations — accurately labelled

- Keyed digests: `keyed-sha256:` prefix.
- USTN anchor PQC: `not-configured:dilithium3:` prefix; `blockchain_anchor.simulated: true`; network "simulation (no live chain)"; `verification_url: ""`; merkle scope `local-digest-integrity-only`; UI renders "Anchor Record (SIMULATED)" and "Local digest integrity only". The Etherscan button is gated on `verification_url` and therefore **cannot render** (the honest fallback message renders instead).
- Chain-hash verification remains hash-based and is labelled as such; Loom **signature** verification of stored decisions is explicitly documented as not yet wired into public verify endpoints (PHASE-5 item, LOOM_REMEDIATION §5.7).

### 2.4 No false cryptographic assurance remains

- **Independent scan this session:** exactly **one** `"ed25519:" +` mint site exists in `src/` — `platform-key.ts:46`, the real signer. All other `ed25519:` occurrences are verification/consumption paths or status vocabulary. (This is also enforced continuously by regression test 2.)
- **UI:** no "Anchored on Ethereum"/Etherscan claim is reachable (verified: gated on empty `verification_url`).
- **API responses:** `simulated: true`, `authoritative: false`, `SIMULATION_ONLY` on all government-gateway paths.
- **Logs:** `SIMULATED` labelling on ETA/CBE/gov-gateway paths.
- **Audit records:** the 801 historical mislabeled digests are preserved and **documented as mislabeled** (evidence file); no record claims to be something it is not.
- **Honest limitations remain documented:** dev-fallback deterministic key (dev-only; production requires `SGTX_PLATFORM_KEY` and fails closed), OPA/WasmEdge are TypeScript simulations, PQ signatures not configured.

---

## 3. Seven integration-truthfulness corrections — before/after matrix

The seven problems of conflict C-09 (D-2 authorization), with diffs re-verified against baseline `354439ed` this session. Thirteen correction sites were delivered in total (INTEGRATION_CATALOG §F); the seven core ones:

| # | File(s) | Old behaviour (baseline 354439ed) | Corrected behaviour (current) | Verification |
|---|---|---|---|---|
| 1 | `src/app/admin/page.tsx` | Six hardcoded "● Connected" institution badges (incl. an OFAC sync that does not exist) | Truthful status vocabulary (simulated / reference / configured / not configured) + footnote "No production integration is connected or authorized." | Catalog §A/§E; diff re-verified; mock-detector CI job green |
| 2 | `src/app/api/sgtx/government/connectors/route.ts` | Auto-seeded a fabricated signed Nafeza partnership (`legalAgreement: "…T&Cs signed 2024-11-08"`) with `status: "PRODUCTION_CONNECTED"` | `legalAgreement: null`, `certification: null`, `status: "DOCUMENTED"` + INT-3 remediation note ("no verifiable evidence of any agreement, approval, sandbox authorization or live connection") | Catalog §A; diff re-verified (before/after strings quoted in review) |
| 3 | `src/lib/sgtx/gov-gateway/index.ts` | Manufactured customs outcomes with `Math.random()` (~88% ACCEPTED), fabricated release references (`makeGovRef`), recorded `SUCCESS` call logs | All submit/status/amend/cancel/inspect/release/document/permit/certificate/payment paths return `SIMULATION_ONLY` / `NOT_YET_RELEASED` / `STATUS_UNKNOWN` with `authoritative:false`; logs `SIMULATED`; `makeGovRef` removed; release authority stays with the customs authority | Catalog §A; diff re-verified; Playwright golden flows green on customs surfaces |
| 4 | `src/lib/sgtx/customs-engine/index.ts` | Hardcoded `connectorStatus: "PRODUCTION_CONNECTED"` on every gateway result | `connectorStatus` derived from the actual gateway outcome | Catalog §F #4; diff re-verified |
| 5 | `scripts/phase8-seed.ts` + `scripts/seed.ts` | Seeded false `PRODUCTION_CONNECTED` / `SANDBOX_CONNECTED` / `OPERATIONAL` rows (Nafeza, AIG, Delta Freight, FASAH…) | All statuses truthful (`DOCUMENTED` / `SIMULATED`) with explicit "no agreement/authorization evidence exists" notes; Delta Freight marked synthetic demo tenant; live dev-DB IntegrationHealth rows verified truthful | Catalog §F #5; diff re-verified (before/after rows quoted in review) |
| 6 | `src/lib/sgtx/security/index.ts` (STRIDE GOVADAPTER-004) | Fictional mTLS adapter mitigations described as existing; `coverageScore: 90` | Honest description (threats marked modelled-against-future-design); `coverageScore: 25` | Diff re-verified this session (90 → 25 extracted from both revisions) |
| 7 | `src/app/_components/landing/portal-dashboard-fin.tsx` (+ `compliance/nowlun-integration.ts`) | "Bank Selection (mandated per currency)" card + green "{n} mandated banks" badge; Nowlun module described "live scraping" | "Bank Reference (illustrative — no mandates or connections)" + amber "illustrative — not connected" badge; Nowlun is a static reference dataset with an explicit no-scraping declaration | Catalog §B/§C; diff re-verified (before/after strings quoted in review) |

**Confirmation sweep (this session):** `PRODUCTION_CONNECTED` now survives only in status-vocabulary enumerations, colour-mapping logic and comparison code — never as a static status claim. No "Anchored on Ethereum" rendered claim; no "mandated banks" claim (remaining "mandated bank" phrasing is internal workflow domain language whose execution layer explicitly declares "No real bank calls are made — this engine SIMULATES bank processing"). **0 production, 0 sandbox, 0 auth-test integrations** (catalog §G).

**Residuals found during this evidence review and corrected (comment/label/fixture text only — catalog §H):** two Nowlun inner comments ("scraped"/"live rates"), the money-portal FX section ("live rates" → "public reference rates + simulated CBE dispatch"), one readiness-test fixture that wrote a fictitious `PRODUCTION_CONNECTED` row (now `SIMULATED`; the alert query filters by certification only, so the test remains valid), and the Worldwide Routes header ("live prices" → "reference prices"). A full `fetch()`-target scan also completed the network-touchpoint inventory (public FX API, World Bank/restcountries sync, ipapi.co, keyed-dormant AI endpoints) — none is an institutional integration; catalog §G/§H updated.

---

## 4. Test and technical-debt classification

### 4.1 The 22 skipped Vitest tests

All 22 live in `tests/integration/tradetrust-remediation.test.ts` (conflict C-19), in **5 `describe.skipIf(!servicesReachable)` blocks**. `servicesReachable` is probed in `beforeAll` by fetching `${API_BASE}/api/sgtx/health` with a 3-second timeout; when the dev server and the isolated TradeTrust verifier mini-service are not running (the CI case), the suite logs "[tradetrust tests] Services not reachable — skipping (CI environment without dev server)" and skips — conditional and self-documenting, never silent.

| Block | Tests | What they cover |
|---|---|---|
| Prerequisites — services reachable | 2 | dev server health; verifier mini-service reachable, read-only, authRequired |
| Auth — exact access-token type (9-case matrix) | 11 | A1 no-auth→401; A2 forged tenant header→401; A3 corrupt bearer→401; A4 expired token→401; A5 revoked JWT rejected; A6 refresh token rejected; A7 onboarding token rejected; A8a/b/c wrong token types; A9 forged header + real token → correct audit attribution |
| SDK smoke — generic transferable record | 2 | S1 real TrustVC SDK on PromissoryNote fixture → VERIFIED; S2 tampered document cryptographically rejected |
| Mini-service hardening | 6 | H1 no shared-secret→401; H2 wrong secret→401; H3 caller-supplied RPC URL ignored (server-side URL enforced); H4 wrong chain → preflight reject; H5 wrong registry → preflight reject; H6 custom verifier URL reachability |
| eBL acceptance gate | 1 | EBL_GATE: the SDK ships **no authorized eBL fixture** — the gate asserts **BLOCKED**, not PASSED |

**Release-criticality classification: none of the 22 is release-critical.** They gate a read-only TradeTrust verification POC (mode pinned `READ_ONLY_POC`, no issuance/transfer/surrender authority) that requires external `TRUSTVC_*` RPC configuration which is deliberately absent. The protected financial/Loom/governor/identity paths are covered by the 11-test Loom containment suite, the CERT-32 security suites, tenant-isolation and golden-flow tests — all of which run and pass in CI. The skip is a documented external-dependency deferral, and the one acceptance-gating test in the file asserts the honest BLOCKED state.

### 4.2 The 1,504 pre-existing `@ts-nocheck` files

Scope-accurate count (committed trees, `git grep`): **`src/` = 1,504 at branch head** (baseline `354439ed` = 1,507; net −3, files fully typed this phase). Including `scripts/`: 1,507 (baseline 1,510).

Classification by protected domain (of the 1,507 src+scripts files):

| Domain | Files | Release-critical? |
|---|---|---|
| Customs / compliance / regulated gateways | 171 | Regulated surfaces — but all gateways are SIMULATION_ONLY/fail-closed (no production authority) |
| Governance (governor / loom / constitutional / dispute) | 109 | Partially — **note: `governor/index.ts` itself is NOT suppressed**; suppressed files are adjacent modules |
| Identity / auth / ustn / gtid | 90 | Partially — `ustn/index.ts` is NOT suppressed |
| Financial (fee-engine / settlement / financing / payment) | 75 | **Yes — `fee-engine/index.ts` itself is `@ts-nocheck`** (pre-existing, LOOM_REMEDIATION §5.8) |
| Crypto / evidence / audit | 26 | Low — the crypto core (`platform-key.ts`) is fully typed |
| Other (API routes 1,113 / UI 9 / libs, landing, reference) | 1,036 | Mostly route handlers and UI |

**Key protections despite the debt:** (a) the Loom/crypto containment is enforced by **static regression tests that scan the fee-engine source as text**, independent of its type suppression — the P0 containment cannot silently regress through `@ts-nocheck`; (b) `tsc --noEmit` in CI covers all un-suppressed files (165-error baseline cleared) and the Build job compiles every route module including suppressed ones (both Phase 1 build failures were caught in suppressed files — evidence the bundler gate backstops the type debt); (c) removing the fee-engine suppression blind is deferred to a dedicated type-cleanup phase because full-repo tsc is CI-authoritative in this 4 GB sandbox. Progressive re-typing of the 1,504 files is standing later-phase work (PHASE-01 §7.1); no new suppressions were added this phase.

---

## 5. Development environment — provenance and isolation

### 5.1 The 55 tenants and 88,591 rows

- **Store:** one local SQLite file — `db/custom.db` (`DATABASE_URL=file:/home/z/my-project/db/custom.db`; the entire `.env` is that single line; no other env files exist).
- **Live count this session:** **509 tables / 88,591 rows / 55 tenants**. The committed integrity manifest at the branch head records 507 tables / 88,571 rows at 2026-12-05T22:26Z; the +2 tables / +20 rows are routine local dev-server activity (telemetry) between the two measurements.
- **Provenance: 100% synthetic demo/reference data**, seeded by the repository's own scripts (`seed-demo-tenants.ts`, `seed-demo-tenants-v2.ts`, `phase2–10` seeds, `sync-world-reference*.ts`, `seed-hs-codes.ts`, …). The largest tables are world reference data: CorridorRelation 30,370 · ProductTariffRule 16,142 · CountryTradeNeed 15,577 · WorldwidePortRoute 13,448 · HsCode 4,479. Business demo scale: Trade 31 · Shipment 9 · Employee 34 · GovernorDecision 801. "Delta Freight" is a documented synthetic demo tenant. **No live customer data exists in any environment** — the platform has no production customers (preparation/controlled-PoC status).

### 5.2 Isolation and absence of production credentials

- **No production credentials in the environment or repository:** `.env` contains only the SQLite URL; the Turso/Neon/Vercel/Inngest credentials supplied by the executive exist in the chat channel only and are committed nowhere. CI uses **zero secrets** (the workflow references no `secrets.*`) and the Secrets scan (CERT-32) job is green. `src/lib/db.ts` previously embedded a live Turso JWT fallback — that was removed (CERT-32 fix) and regression tests assert no Turso JWT literals in `db.ts` / `db-fresh.ts` / `prisma.config.ts`.
- **No unauthorized external transaction execution:** 0 production/sandbox/auth-test integrations; all institutional adapters simulated or fail-closed; the only network-capable endpoints are public no-key reference APIs and keyed-dormant AI inference endpoints (full inventory in catalog §G/§H); the bank layer self-declares "No real bank calls are made."
- **No deployment from Phase 1 work:** every Vercel deployment attempt triggered by the Phase 1 branch pushes (2026-12-05 19:15–23:39Z) is in **BLOCKED** state (Vercel bot: "@SGTX-PILOT must be a member of the tonsy team to deploy"). The last successful (READY) production deployment is **2026-12-03T16:06:49Z** — before Phase 1 began.

---

## 6. Branch and CI evidence

| Item | Value |
|---|---|
| PR | **#8** (draft, open, **DO NOT MERGE**), `phase1/ci-stabilization-p0-containment-v2` → `main` |
| Base commit | `354439ed4289deff016e1d242daf533d7b818497` (= `origin/main`, unchanged throughout) |
| Head at evidence-review start | `0f7c8f130541c0edebbf8edc96a57f0fbd48d06f` (PR delta: 197 files, +16,807/−6,509, 8 commits) |
| Head after this supplement | *(the commit carrying this document — reported in the PR comment)* |

**Complete CI run history on the branch (GitHub Actions, workflow "CI", 9 jobs):**

| Run | Commit | Result | Note |
|---|---|---|---|
| 47572802892 | `3531c6c0` | ❌ failure | Build: duplicate `import { signWithPlatformKey }` in `settlement/index.ts` (pre-existing `@ts-nocheck` hid it from tsc) — root-caused, fixed in `9c841c8e`. TypeScript job already green (165-error baseline cleared) |
| 47581688535 | `9c841c8e` | ❌ failure | Build: `db.ts` CERT-32 production guard fired at module scope during `next build` — fixed in `8032f4f1` (build-phase carve-out; runtime guard intact and verified both directions) |
| 47582564349 | `8032f4f1` | ✅ **success 9/9** | first fully-green CI run in repository history |
| 47583606652 | `0f7c8f13` | ✅ **success 9/9** | consecutive green run; job-level results verified via API (Type check 12/12 steps, Lint 10/10, Secrets scan 5/5, Mock detector 5/5, Build 13/13, Vitest 11/11, Registry 11/11, Prisma 11/11, E2E 14/14) |

E2E (Playwright) on run 47583606652: **12 passed (56.2 s)** — 6 golden flows × chromium + mobile-chrome (wizard 13-section render, role-perspective nav, deep-link reload survival, unauthenticated redirect, admin-route hiding, all-nav-resolves).

**main unchanged:** `origin/main` verified at `354439ed` via API and local fetch; the last CI run on main is 47146663019 (2026-12-03) — no push to main since the baseline; PR #8 remains open/draft/`merged:false`; **no merge and no deployment have occurred**.

**Environment incidents during this evidence session (documented, not hidden):** the known sandbox HEAD auto-flip (v2→main) occurred once at ~10:40 local time during the fix preparation; no work was lost (the change set was preserved as a patch and re-attached to the v2 branch; every git mutation was executed as a single atomic command with in-command branch verification, per PHASE-01 §1.2). The local sandbox `main` checkout carries an orphaned, never-pushed local lineage (the lost first push) — `origin/main` is unaffected.

---

## 7. Status

Phase 1 scope is unchanged: CI stabilization, Loom/crypto P0 containment, D-2 truthfulness, D-1 recorded, D-3 deferred and untouched. The residual polish in this supplement is comment/label/fixture text plus catalog completeness — squarely within the D-2 authorization class, with no behaviour change.

**PHASE 1 — FINAL ACCEPTANCE PENDING EVIDENCE REVIEW. Phase 2 has not started.**
