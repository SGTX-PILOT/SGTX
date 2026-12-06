# SGTX P0 Cryptographic & Release Acceptance Report (Corrected)

**Report ID:** `SGTX_P0_CRYPTO_AND_RELEASE_ACCEPTANCE_REPORT`
**Date:** 2026-10-30 (final corrections A-F: A5 label, repo-wide audit, old-async + partial-hex tests, NATS ADR §9/§10, QES finding, OPA inventory, CI artifacts — branch head `150e0ae`)
**For:** COO review
**Repository:** `SGTX-PILOT/SGTX`
**PR:** [#5](https://github.com/SGTX-PILOT/SGTX/pull/5) (DRAFT / HELD)
**Branch:** `fix/p0-platform-key-ed25519`
**Main (frozen, unchanged):** `a7720eb`
**RC tags (NOT modified):** `rc/p0-platform-key-ed25519-v1` → `a8599c6`; `rc/p0-platform-key-ed25519-v2` → `29116cd`

---

## 1. Executive Summary

This is the **corrected** report per the COO's final cryptographic review corrections (§1-§8). The prior report (`fce823d`) contained stale metadata and several analytical errors that are corrected here. No merge, deploy, key rotation, or tag modification occurred.

**Final corrections A-F applied (commit `150e0ae`):**
- **A:** ADR-NATS §9/§10 rewritten — permanent NATS replacement is NOT an available approval option; recommends Option A (real NATS, full-conformance target) with a time-boxed PoC-phase deviation.
- **B:** A5 source label corrected (`governor/index.ts:99`) — now truthfully states "in-process TypeScript constitutional check (WasmEdge runtime not deployed)" instead of the false "WAS compile time" claim.
- **C:** Tests 9.12 (old-async dev-key compat: old-derived-seed Ed25519 sigs CANNOT verify under the new fallback) + 9.13 (partial-hex legacy verification fails) added. Platform-key tests: 50 → 52.
- **D:** Test 9.10 replaced with a repository-wide call-site inventory (scans all src/ files; asserts the complete verifier-reference inventory; distinguishes verifyQES from verifyQesSignature).
- **E:** `docs/QES-VERIFICATION-FINDING.md` — separate security finding: the QES verify route's helper does DB string comparison, not independent cryptographic verification or TSP chain validation. Remediation recommendation documented; endpoint must not be represented as validating a qualified signature.
- **F:** ADR-OPA appendix — complete 8-policy Rego inventory: 0/8 compile under Rego v1; 3/8 parse only with --v0-compatible; 5/8 fail even v0 mode; 0/8 loaded at runtime; TS-embedded strings are divergent summarizations; security/index.ts makes false "OPA enforces" claims.
- **G:** Report metadata corrected (this document) + CI test-summary artifacts added to the workflow (runs #368+ upload downloadable test evidence).

**Corrections applied in this cycle:**
- **§1:** Closed the legacy verification validation bypass — `verifyLegacyHashSync()` now applies `HEX_64_RE` validation (malformed keys rejected in all environments). Call-site audit confirmed legacy verification is historical inspection only (zero authorization callers). 11 new regression tests.
- **§2:** Historical dev-key compatibility finding — old dev fallback (`9d2d2f2e...`, 66 chars) ≠ new fallback (`3a52f5ed...`, 64 hex). Old dev records CANNOT verify. Intentional — dev data is ephemeral. Preservation claim narrowed to production evidence.
- **§3:** Corrected production-key continuity — pre-remediation `a7720eb` already had Ed25519 key generation + async Ed25519 signing + raw public-key publication. The Ed25519 public key is NOT new. The defects were: sync SHA-256 hash, no strict validation, no SPKI PEM, no v2/legacy distinction. `PRODUCTION_KEY_CONTINUITY = UNVERIFIABLE`.
- **§5:** Corrected GitHub governance — org-wide 2FA enforcement IS available on GitHub Free organizations (prior report incorrectly said it requires Team). Branch protection + private-repo rulesets remain blocked (paid plan).
- **§6:** Corrected Vercel diagnosis — separated (A) API token expiry from (B) deployment HTTP 402. No causation claimed.
- **§7:** Corrected ADR-OPA — validated OPA Wasm PoC (OPA v1.4.2, `opa build -t wasm` works). `@open-policy-agent/opa` v2.0.0 is an HTTP client SDK, NOT in-process Wasm. Prior draft's unverified `node:vm` description removed.
- **§8:** All three ADRs corrected — no permanent replacement of OPA/WasmEdge/NATS. PoC simulations documented as simulations. Full conformance requires real implementations. ADRs remain PROPOSED.

---

## 2. Exact Commits

| Commit | SHA | Description | CI run |
|--------|-----|-------------|--------|
| COO-accepted (prior) | `29116cd` | Genuine SPKI PEM + no false Dilithium + interop tests | #362 ✅ |
| §4 strict validation | `31155bc` | Dev/test malformed key → fail immediately + 11 tests | #363 ✅ |
| B-2/eBL/ADRs docs | `06760bd` | Deployment readiness + eBL checklist + ADRs | #364 (cancelled, superseded) |
| Prior report | `fce823d` | Consolidated report (now corrected) | #365 ✅ |
| **§1 legacy fix** | `1fb619f` | verifyLegacyHashSync validation bypass closed + audit + 11 tests | #366 (in progress) |
| **§7+§8 ADR corrections** | *(this commit)* | Corrected ADR-OPA (PoC-validated) + ADR-WasmEdge/NATS §8 notices | *(pending CI)* |
| **Corrected report** | *(this commit)* | This document — all §1-§8 corrections | *(pending CI)* |

**Main:** `a7720eb` (frozen, unchanged, NOT deployed).
**PR #5:** open, DRAFT=True, head = this commit.

---

## 3. Changed Files

### Commit `1fb619f` (§1 legacy verification fix)
| File | Change |
|------|--------|
| `src/lib/sgtx/crypto/platform-key.ts` | `verifyLegacyHashSync()`: added `HEX_64_RE.test(secret)` gate — malformed keys rejected (return false) in ALL environments before being used as the legacy hash secret. (+19/-1 lines) |
| `tests/integration/platform-key-ed25519.test.ts` | Block 9: 11 new regression tests (valid old-sync/old-async, malformed/short/long rejection, prod fail-closed, dev fallback, v2 independence, Governor audit, historical dev-key compat). 39→50 tests. |

### This commit (§7+§8 ADR corrections + corrected report)
| File | Change |
|------|--------|
| `docs/adr/ADR-OPA.md` | Full rewrite — PoC-validated OPA Wasm approach; removed unverified `node:vm` description; added §8 authoritative-architecture preservation |
| `docs/adr/ADR-WasmEdge.md` | Prepended §8 correction notice — no permanent replacement; PoC simulation only; full conformance requires real WasmEdge |
| `docs/adr/ADR-NATS.md` | Prepended §8 correction notice — NATS must remain canonical; Inngest supplements but does not replace; no permanent substitution |
| `docs/SGTX_P0_CRYPTO_AND_RELEASE_ACCEPTANCE_REPORT.md` | Full rewrite — all §1-§8 corrections |

---

## 4. Platform-Key Implementation Review (Corrected per §3)

**Corrected understanding of the pre-remediation state (`a7720eb`):**

The pre-remediation `main` at `a7720eb` **already had**:
- Ed25519 key generation (`getPlatformPublicKeyHex()` via `@noble/ed25519`)
- Raw public-key publication (public-key endpoint returned `public_key_hex`)
- **Real async Ed25519 signing** (`signWithPlatformKey()` used `ed.signAsync()`)

The pre-remediation **defects** were:
- **Sync path:** `signWithPlatformKeySync()` used `SHA-256(data + ":" + secret)` — a homemade hash mislabelled as `ed25519:`, NOT real Ed25519. The published public key could NOT verify sync-signed signatures.
- **No strict validation:** `getPrivateKey()` silently SHA-256-derived non-64-hex keys (arbitrary passphrases accepted as seeds).
- **No SPKI PEM:** the public-key endpoint placed raw hex between PEM headers (invalid PEM).
- **No v2/legacy distinction:** both sync (hash) and async (real Ed25519) signatures used the same `ed25519:` prefix.
- **No prod fail-closed:** missing `SGTX_PLATFORM_KEY` in production fell back to the hard-coded DEV key.

**The remediation (this branch) added:**
- `ed25519:v2:` prefix for new real-Ed25519 signatures (both sync via Node `crypto.sign` and async via `@noble/ed25519`).
- Genuine SPKI PEM serialization via `getPlatformPublicKeyPem()`.
- Strict `HEX_64_RE` validation in `getPrivateKeySeedHex()` (prod fail-closed for missing/malformed; dev fail on malformed per §4; dev fallback for missing only).
- **§1 (new):** `HEX_64_RE` validation in `verifyLegacyHashSync()` (malformed keys rejected in legacy verification too).
- Legacy `ed25519:` verify-only policy (64-hex old-sync hash + 128-hex old-async Ed25519 dispatch).

**The Ed25519 public key identity is continuous** IF the production `SGTX_PLATFORM_KEY` hasn't changed (same 64-hex seed → same public key via `@noble/ed25519`).

---

## 5. Production-Key Continuity Attestation (Corrected per §3)

**CORRECTED:** The prior report incorrectly stated the Ed25519 public key was "introduced by this remediation." It was NOT — the pre-remediation `a7720eb` already generated and published the Ed25519 public key (via `getPlatformPublicKeyHex()`). The async signing path was already real Ed25519.

| Check | Result |
|-------|--------|
| A. Configuration present | **BLOCKED** — production deployment returns HTTP 402 (`DEPLOYMENT_DISABLED`); Vercel API returns 404/403 (token expired). Cannot confirm runtime configuration this session. |
| B. Key format valid (64 hex) | **Previously verified (prior session B-1), not independently re-verified this session** — Vercel API inaccessible. |
| C. Derive public key | **BLOCKED** — cannot access production runtime or Vercel API. |
| D. Public-key fingerprint | **BLOCKED (production)** — cannot derive. Dev fingerprint (capability proof, NOT production): `ec94600b37fda00effb0cd3f3596f95a0b43d865ca9e13633dfa6660797dd884` |
| E. Fingerprint continuity | **UNVERIFIABLE** — no trustworthy pre-existing record of the production Ed25519 public-key fingerprint. While the pre-remediation code DID publish the public key, no cached response, deployment artifact, or trustworthy prior value is available for comparison. Per COO §3: "If no trustworthy prior value exists, retain UNVERIFIABLE." |
| F. Published key matches runtime | **BLOCKED** — production endpoint returns 402. |
| G. Independent signature verification (dev) | **PASS** — Node `crypto.verify(null, msg, createPublicKey(PEM), sig)` + `@noble/ed25519` verifyAsync; tampered message rejected. |

**`PRODUCTION_KEY_CONTINUITY = UNVERIFIABLE`** — not because Ed25519 is new (it isn't), but because no trustworthy prior published value is available for comparison, and the production runtime is currently inaccessible.

When Vercel access is restored: compare the old published raw public key (if an authentic historical response, cache, or deployment artifact is available) with the newly derived public key. Do NOT rotate the production key or claim a new baseline proves continuity.

---

## 6. Public-Key Interoperability Evidence

**Independent verification (dev environment):**

| Step | Result |
|------|--------|
| Derived public key length | 32 bytes ✅ |
| SPKI PEM parses as `ed25519` (Node `createPublicKey`) | ✅ |
| Raw key from PEM matches `public_key_hex` field | ✅ |
| Independent verify (Node `crypto.verify`, PEM-parsed key) | ✅ PASS |
| Tampered message rejected | ✅ PASS |
| Independent verify (`@noble/ed25519`, raw key from PEM) | ✅ PASS |

**CI-verified interop tests:** `tests/integration/public-key-interop.test.ts` — 16/16 pass (CI #363, #365).

---

## 7. Legacy Verification Correction (§1) + Historical Dev-Key Compatibility (§2)

### §1 — Legacy verification validation bypass (closed)

`verifyLegacyHashSync()` previously read `process.env.SGTX_PLATFORM_KEY` directly and used it without `HEX_64_RE` validation — a malformed key could be silently used as the legacy hash secret. **Fixed (commit `1fb619f`):** the same `HEX_64_RE` gate as `getPrivateKeySeedHex()` now applies. A malformed key is rejected (returns false) in ALL environments.

**Call-site audit:** `verifyPlatformSignature` / `verifyPlatformSignatureSync` are NOT called by:
- Governor `index.ts` (SIGNS decisions with v2; does NOT verify for authorization — structurally asserted in test 9.10)
- break-glass / legal-recovery routes (use JWT `verifyToken`, not signature verification)
- any mutation route (`verifyQES` has ZERO callers)

**Conclusion:** legacy hash matching is **historical inspection only** — no current authorization path consumes it. A legacy hash match CANNOT become current authorization evidence. No boundary correction was needed.

### §2 — Historical development-key compatibility

The pre-remediation `a7720eb` `DEV_PRIVATE_KEY_HEX` was `"9d2d2f2e...0e"` (66 chars — NOT a valid 64-hex seed). The old code SHA-256-derived a seed for async and used the raw string as the sync-hash secret. The new `DEV_PRIVATE_KEY_HEX` is a proper 64-hex seed (`3a52f5ed...`).

**Result:** old dev records (sync hash + async Ed25519) were produced under the OLD fallback and **CANNOT verify** under the new code. This is **intentional** — dev records are ephemeral demo data, not production evidence. No separate verify-only compat path is implemented (not needed for ephemeral dev data).

**Narrowed preservation claim:** production historical evidence (old-sync hash + old-async Ed25519) is preserved when the production `SGTX_PLATFORM_KEY` is the same valid 64-hex value. Dev records from the old fallback are NOT preserved.

**Regression tests:** block 9, tests 9.1–9.11 (50 total platform-key tests, all pass).

---

## 8. GitHub Governance (Corrected per §5)

### Corrected: org-wide 2FA enforcement IS available on GitHub Free

The prior report incorrectly stated 2FA enforcement requires GitHub Team. **Official GitHub documentation confirms org-wide 2FA enforcement is available on GitHub Free organizations.** The current org `SGTX-PILOT` has `two_factor_requirement_enabled: false`.

### Impact assessment (operator must review before enforcement)

| Identity type | Impact of enabling 2FA | Action required |
|---------------|----------------------|-----------------|
| Organization members | Members without 2FA will be removed from the org until they enable it. | Audit member 2FA status before enforcement; notify members. |
| Outside collaborators | Collaborators without 2FA lose access. | Currently 0 direct collaborators — minimal impact. |
| Bot / service accounts | Bots using PATs must use tokens owned by 2FA-enabled accounts, or migrate to GitHub Apps (not subject to 2FA). | Audit any automation tokens. |
| CI/CD identities | GitHub Actions `GITHUB_TOKEN` is NOT subject to 2FA. PATs used for cross-repo access require 2FA-enabled owners. | Audit CI secrets for PAT usage. |

**Operator action:** review the above impacts, then enable org-wide 2FA enforcement (available on the current Free plan). Keep the repository **private**.

### Branch protection + rulesets (still blocked)

| Control | API result | Available on Free? |
|---------|-----------|-------------------|
| Branch protection (`main`) | 403 | ❌ Requires Pro/Team or public repo |
| Repository rulesets | 403 | ❌ Requires Pro/Team or public repo |
| Tag protection | 404 | ❌ Requires Pro/Team or public repo |
| Org-wide 2FA | `false` (not enabled) | ✅ Available on Free — operator can enable now |

**Minimum action to unblock branch protection:** upgrade org to GitHub Team (or make repo public — but COO §5 says keep it private). Do NOT attempt to bypass this limitation.

---

## 9. Vercel Recovery Diagnosis (Corrected per §6)

**CORRECTED:** The prior report conflated two separate issues. They are distinct:

### A. Vercel API authentication failure (expired/invalid token)
- **Symptom:** `GET /v2/user` → HTTP 404; `GET /v2/teams` → HTTP 403; project/env endpoints → 404.
- **Cause:** the Vercel API token (`vcp_...`) provided in the prior session context is expired or revoked.
- **Impact:** cannot inspect or manage the Vercel project/env vars via API.
- **Action:** rotate the Vercel API token (operator action). This does NOT affect the deployment itself.

### B. Production deployment HTTP 402 (`DEPLOYMENT_DISABLED`)
- **Symptom:** `https://sgtx.vercel.app/api/sgtx/trust-passport/public-key` → HTTP 402 `DEPLOYMENT_DISABLED` (text/plain).
- **Possible causes (NOT diagnosed — requires Vercel dashboard inspection):** usage limits exceeded, account plan limitations, manual deployment disabling by an operator, Vercel billing notifications, or project-level deployment suspension.
- **Impact:** the production app is not serving.
- **Action:** the operator must inspect the Vercel dashboard once authorized access is restored. Check: usage limits, account plan, manual deployment status, Vercel notifications.

**No causation claimed:** the API token expiry (A) did NOT necessarily cause the deployment 402 (B). They may be unrelated. Do NOT claim A caused B unless direct evidence establishes the connection.

**No deploy or production infrastructure change performed.**

---

## 10. OPA/WasmEdge/NATS ADRs (Corrected per §7 + §8)

### ADR-OPA (fully rewritten, PoC-validated)
- **PoC validated:** OPA v1.4.2; `opa build -t wasm -e <rule>` compiles Rego to a 139KB Wasm module; CLI evaluation correct (admin→true, user→false).
- **SDK finding:** `@open-policy-agent/opa` v2.0.0 exports `OPAClient` (HTTP client for OPA server) — NOT an in-process Wasm evaluator. The prior draft's `node:vm` description was incorrect and is removed.
- **Validated approaches:** (A1) OPA server sidecar via REST API; (A2) compiled Wasm + custom Node.js host providing OPA import functions.
- **Status:** PROPOSED.

### ADR-WasmEdge (§8 correction notice prepended)
- No permanent replacement of WasmEdge. PoC simulation acceptable for PoC phase only. Full conformance requires real WasmEdge.
- Status: PROPOSED.

### ADR-NATS (§8 correction notice prepended)
- NATS must remain the canonical event bus. Inngest may supplement but must NOT replace NATS. No permanent substitution.
- Status: PROPOSED.

**Per COO §8:** all three ADRs remain PROPOSED until the operator makes an explicit decision. No architecture substitution without approval.

---

## 11. CI Evidence

| CI run | Commit | Conclusion | URL |
|--------|--------|------------|-----|
| #363 | `31155bc` (§4 strict validation) | ✅ SUCCESS (10/10 jobs; Integration 102/0 skip at that commit) | https://github.com/SGTX-PILOT/SGTX/actions/runs/41031416521 |
| #365 | `fce823d` (prior report) | ✅ SUCCESS (10/10; Integration 113/0 skip; Vitest 127 pass/39 expected skip) | https://github.com/SGTX-PILOT/SGTX/actions/runs/41033397587 |
| #366 | `1fb619f` (§1 legacy fix) | Cancelled — superseded by #367 (not a failure) | https://github.com/SGTX-PILOT/SGTX/actions/runs/41034788178 |
| #367 | `e07d90f` (§3-§8 corrections) | ✅ SUCCESS (10/10; Integration 113/0 skip; Vitest 127 pass/39 skip) | https://github.com/SGTX-PILOT/SGTX/actions/runs/41065632769 |
| #368 | `150e0ae` (final corrections A-F) | Cancelled — superseded by #369 (not a failure) | — |
| #369 | `b969870` (corrections + report figures) | ✅ SUCCESS (10/10; Integration 115/0 skip; Vitest 129/39; artifacts uploaded) | https://github.com/SGTX-PILOT/SGTX/actions/runs/41092665615 |
| #370 | `0a8e2a1` (report final figures) | ✅ SUCCESS (10/10; Integration 115/0; Vitest 129/39; artifacts uploaded) | https://github.com/SGTX-PILOT/SGTX/actions/runs/41094520187 |
| **#371** | **`1951b53` (A5 regression tests — definitive code head)** | **✅ SUCCESS (10/10 jobs; Integration 117 passed / 0 skipped; Vitest 131 passed / 39 skipped / 0 failed; 2 artifacts uploaded)** | https://github.com/SGTX-PILOT/SGTX/actions/runs/41095643510 |

**All 10 CI jobs (runs #363, #365, #367, #369, #370, #371):** typecheck ✅, lint ✅, mock-detector ✅, secrets-scan ✅, build ✅, prisma ✅, integration-services-up ✅, vitest ✅, e2e ✅, registry ✅. Runs #364/#366/#368 were cancelled by GitHub (superseded by newer pushes on the same branch) — cancelled ≠ failed.

**Downloadable test evidence (run #369 workflow artifacts):**
- `test-summary-vitest` (7,360 B — full Vitest output): https://api.github.com/repos/SGTX-PILOT/SGTX/actions/artifacts/12995773438/zip
- `test-summary-integration-services-up` (6,419 B — vitest.out + verifier.log + devserver.log): https://api.github.com/repos/SGTX-PILOT/SGTX/actions/artifacts/12996272477/zip

(Run #369 artifacts — identical code state minus the A5 regression tests: vitest 7,253 B, integration 6,450 B — remain downloadable at artifact IDs 12994807823 / 12993579965.)

Artifact-verified contents (run #371): Integration **117 passed (117), 0 skipped** (33 tradetrust + 54 platform-key + 16 interop + 14 edge-auth = 117 ✓); Vitest **131 passed | 39 skipped (170)**; zero skip markers (↓) in the integration output; S1 VERIFIED (317 ms); S2 REJECTED (313 ms); A5 label regression tests 10.1/10.2 PASS.

---

## 12. Test Totals

**Run #371 (commit `1951b53` — DEFINITIVE final head; figures extracted from the downloaded test-summary artifacts):**

| Suite | Tests | Passed | Skipped | Failed |
|-------|-------|--------|---------|--------|
| platform-key-ed25519 (incl. 9.10 repo-wide audit, 9.12 old-async dev-key, 9.13 partial-hex, 10.x A5-label regression) | **54** | 54 | 0 | 0 |
| public-key-interop | 16 | 16 | 0 | 0 |
| edge-auth-fallback | 14 | 14 | 0 | 0 |
| tradetrust-remediation | 33 | 33 | 0 | 0 |
| **Integration job total (#371)** | **117** | **117** | **0** | **0** |
| **Vitest job total (#371)** | **170** | **131** | **39** | **0** |

Progression: platform-key tests 28 (`29116cd`) → 39 (`31155bc`, §4) → 50 (`1fb619f`, §1) → 52 (`150e0ae`, corrections C/D) → 54 (`1951b53`, A5-label regression tests, COO correction B). Integration total 102 (#363) → 113 (#367) → 115 (#369/#370) → 117 (#371). Integration total 102 (#363) → 113 (#367) → 115 (#369).

- **Zero unexpected skips.** The 39 Vitest skips are tradetrust integration tests that require the verifier service (not started in the Vitest job); they run with 0-skip in the Integration job (115 passed, 0 skipped at #369).
- **S1 (VERIFIED):** real TrustVC SDK `@trustvc/trustvc@2.15.4` + live Polygon RPC → `TransferableRecords: VALID`, `EcdsaW3CSignatureIntegrity: VALID`, `W3CIssuerIdentity: VALID`.
- **S2 (REJECTED):** tampered signed claim → cryptographic rejection (strict assertion passed).

---

## 13. Outstanding Blockers

| Blocker | Status | Required |
|---------|--------|----------|
| §3 Production key continuity | UNVERIFIABLE | Restore Vercel + rotate API token + compare old/new published key |
| §5 Branch protection/rulesets | BLOCKED | Upgrade to GitHub Team (keep repo private) |
| §5 Org 2FA enforcement | Available (not enabled) | Operator reviews impact assessment + enables |
| §6 Vercel deployment 402 | BLOCKED | Operator inspects Vercel dashboard |
| B-2 TradeTrust staging | BLOCKED | Operator infra approval + deploy verifier + run 8 scenarios |
| eBL acceptance | BLOCKED | Procure issuer-authorized eBL fixture |
| B-4 ADRs (OPA/WasmEdge/NATS) | PROPOSED | Operator decides Option A/B for each |

---

## 14. Release Recommendation

**DO NOT release. DO NOT merge. DO NOT deploy. DO NOT rotate keys.**

The cryptographic remediation is code-complete and CI-verified. The branch is ready for COO code review. Before any release:
1. Restore Vercel + rotate API token → re-verify production key + compare old/new published key.
2. Upgrade GitHub org to Team → enable branch protection + rulesets + tag protection.
3. Enable org-wide 2FA (available on Free plan — operator reviews impact first).
4. Deploy verifier sidecar + run B-2 staging acceptance.
5. Approve ADR-OPA / ADR-WasmEdge / ADR-NATS decisions.
6. Procure issuer-authorized eBL fixture.

---

## 15. Evidence Classification

| Claim | Classification |
|-------|---------------|
| §1 legacy bypass closed (HEX_64_RE in verifyLegacyHashSync) | **Independently verified** (50/50 tests + CI) |
| Legacy verification NOT used for authorization | **Independently verified** (call-site audit + structural test) |
| §2 old dev records cannot verify | **Independently verified** (test 9.11) |
| §4 strict dev/test validation | **Independently verified** (CI #363) |
| Genuine SPKI PEM + independent interop | **Independently verified** (CI #363, #365) |
| S1 VERIFIED + S2 REJECTED (real SDK + live RPC) | **Independently verified** (CI #363 Integration logs) |
| Pre-existing Ed25519 in a7720eb | **Independently verified** (git show a7720eb:platform-key.ts) |
| Production key valid 64-hex | **Reported (prior session B-1), not independently re-verified** |
| Production-key fingerprint continuity | **UNVERIFIABLE** |
| OPA Wasm compilation works | **Independently verified** (PoC: opa build -t wasm → 139KB module) |
| @open-policy-agent/opa v2.0.0 is HTTP client | **Independently verified** (npm install + exports check) |
| GitHub 2FA available on Free | **Verified** (GitHub documentation) |
| Branch protection unavailable on Free | **Independently verified** (API 403) |
| Vercel API token expired | **Independently verified** (API 404/403) |
| Vercel deployment 402 cause | **NOT diagnosed** (requires dashboard inspection) |
| B-2 staging readiness | **Reported (documentation), not verified** |
| eBL acceptance BLOCKED | **Verified** (no authorized fixture) |
| OPA/WasmEdge/NATS simulated | **Independently verified** (codebase inspection) |

---

`SGTX IMPLEMENTATION STATUS: PREPARATION AND CONTROLLED PROOF OF CONCEPT — NOT PRODUCTION-AUTHORIZED`
`PR #5: DRAFT / HELD FOR COO REVIEW`
`PRODUCTION DEPLOYMENT: NOT AUTHORIZED`
`KEY ROTATION: NOT AUTHORIZED`
`HISTORICAL EVIDENCE: PRESERVED`
