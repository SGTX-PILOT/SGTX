# SGTX P0 Cryptographic & Release Acceptance Report

**Report ID:** `SGTX_P0_CRYPTO_AND_RELEASE_ACCEPTANCE_REPORT`
**Date:** 2026-10-30
**Prepared by:** Senior Technical Lead (implementation + evidence-gathering mandate)
**For:** COO review
**Repository:** `SGTX-PILOT/SGTX`
**PR:** [#5 — P0 Platform-Key Ed25519 Remediation](https://github.com/SGTX-PILOT/SGTX/pull/5) (DRAFT / HELD)
**Branch:** `fix/p0-platform-key-ed25519`
**Branch head (this report):** `06760bd`
**Main (frozen):** `a7720eb`
**RC tags (NOT modified):** `rc/p0-platform-key-ed25519-v1` → `a8599c6`; `rc/p0-platform-key-ed25519-v2` → `29116cd`

---

## 1. Executive Summary

This report covers the COO's final P0 cryptographic acceptance and release-governance mandate. The work is **implementation and evidence-gathering only** — NOT authorization to release. No merge, deploy, key rotation, tag modification, or CI weakening occurred.

**What was completed:**
- **§4 strict non-production key validation** — the dev/test branch of `getPrivateKeySeedHex()` now fails immediately on a malformed `SGTX_PLATFORM_KEY` (no silent warn+use). 11 new regression tests added (39 total platform-key tests). Commit `31155bc`.
- **§6 B-2 TradeTrust verifier deployment-readiness package + staging acceptance test plan** — two documents (1,043 lines) covering all 12 deployment sections + 8 staging scenarios. STATUS: BLOCKED (no deploy).
- **§7 eBL acceptance checklist** — 11 gated items requiring a real issuer-authorized eBL fixture. STATUS: BLOCKED.
- **§8 B-4 architecture ADRs** — ADR-OPA, ADR-WasmEdge, ADR-NATS (620 lines). STATUS: PROPOSED (operator decision required).
- **§9 CI** — all 10 jobs green on commit `31155bc`; 102 integration tests (0 skip) + 116 vitest tests; S1 VERIFIED + S2 REJECTED with real TrustVC SDK + live Polygon RPC.

**What is BLOCKED (external dependencies):**
- **§3 production key continuity attestation** — production deployment DISABLED (HTTP 402); Vercel API token EXPIRED (404/403). Fingerprint continuity = UNVERIFIABLE (no pre-existing record).
- **§5 remote release governance** — GitHub org on FREE plan; branch protection, rulesets, and tag protection all return 403. Remote enforcement BLOCKED.

**Ending status:** `SGTX IMPLEMENTATION STATUS: PREPARATION AND CONTROLLED PROOF OF CONCEPT — NOT PRODUCTION-AUTHORIZED`

---

## 2. Exact Commits

| Commit | SHA | Description | CI run |
|--------|-----|-------------|--------|
| COO-accepted (prior) | `29116cd` | Genuine SPKI PEM + no false active Dilithium + independent interop tests | #362 ✅ |
| **NEW — §4** | `31155bc` | Strict non-production key validation (fail immediately on malformed) + 11 regression tests | #363 ✅ |
| **NEW — docs** | `06760bd` | B-2 readiness + eBL checklist + B-4 ADRs | #364 (in progress) |

**Main (frozen, NOT deployed):** `a7720eb`
**PR #5:** open, DRAFT=True, 13 commits, head=`06760bd`, mergeable_state=unstable (DRAFT — cannot merge)

---

## 3. Changed Files and Commit SHAs

### Commit `31155bc` (§4 strict validation)
| File | Change |
|------|--------|
| `src/lib/sgtx/crypto/platform-key.ts` | `getPrivateKeySeedHex()` dev/test branch: `console.warn + return envKey` → `throw FATAL` on malformed (non-64-hex) key. JSDoc updated. (+28/-8 lines) |
| `tests/integration/platform-key-ed25519.test.ts` | New block 8: 11 regression tests covering all §4 table cells. (28→39 tests, +95 lines) |

### Commit `06760bd` (documentation)
| File | Lines | Content |
|------|-------|---------|
| `docs/adr/ADR-OPA.md` | 184 | OPA in-process TS deviation ADR (PROPOSED) |
| `docs/adr/ADR-WasmEdge.md` | 224 | WasmEdge in-process TS deviation ADR (PROPOSED) |
| `docs/adr/ADR-NATS.md` | 212 | NATS→Inngest+DB spine substitution ADR (PROPOSED) |
| `docs/B-2-TRADETRUST-VERIFIER-DEPLOYMENT-READINESS.md` | 536 | 12-section deployment-readiness package (BLOCKED) |
| `docs/B-2-STAGING-ACCEPTANCE-TEST-PLAN.md` | 507 | 8 staging scenarios (BLOCKED) |
| `docs/EBL-ACCEPTANCE-CHECKLIST.md` | 241 | 11 gated items (BLOCKED) |

---

## 4. Platform-Key Implementation Review

**File:** `src/lib/sgtx/crypto/platform-key.ts` (commit `29116cd` + `31155bc`)

| Feature | Status | Evidence |
|---------|--------|----------|
| Real Ed25519 (RFC 8032) async signing | ✅ Real | `@noble/ed25519` `signAsync()`, prefix `ed25519:v2:` |
| Real Ed25519 sync signing | ✅ Real | Node `crypto.sign(null, msg, privKey)` (pure Ed25519), prefix `ed25519:v2:` |
| Sync + async byte-identical (deterministic) | ✅ Verified | Test block 1.3: `sigSync === sigAsync` |
| Public key published (raw hex + SPKI PEM) | ✅ Real | `getPlatformPublicKeyHex()` + `getPlatformPublicKeyPem()` (Node `createPublicKey.export({type:'spki',format:'pem'})`) |
| Production fail-closed (missing key) | ✅ Enforced | `getPrivateKeySeedHex()` isProd → throw FATAL |
| Production fail-closed (malformed key) | ✅ Enforced | `getPrivateKeySeedHex()` isProd + non-64-hex → throw FATAL |
| **Dev/test fail on malformed (NEW §4)** | ✅ Enforced | `getPrivateKeySeedHex()` non-prod + non-64-hex → throw FATAL (was: warn+use) |
| Dev fallback (missing key only) | ✅ Documented | `DEV_PRIVATE_KEY_HEX` seed, never in production |
| Legacy `ed25519:` verify-only (64-hex hash) | ✅ Preserved | `verifyLegacyHashSync()` — `SHA-256(data+":"+secret)`, `timingSafeEqual` |
| Legacy `ed25519:` verify-only (128-hex Ed25519) | ✅ Preserved | `verifyLegacyEd25519Sync()` — old async real-Ed25519 sigs |
| No silent SHA-256 derivation of malformed keys | ✅ Fixed | `HEX_64_RE` validation; no `createHash` fallback |

**COO §4 table conformance:**

| Environment / configuration | Required | Actual |
|---|---|---|
| Production + valid 64-hex | Accept | ✅ Accept |
| Production + missing | Fail closed | ✅ Throw FATAL |
| Production + malformed | Fail closed | ✅ Throw FATAL |
| Dev/test + valid 64-hex | Accept | ✅ Accept |
| Dev/test + missing | Dev fallback | ✅ DEV seed |
| Dev/test + malformed | Fail immediately | ✅ Throw FATAL (NEW) |

---

## 5. Production Key Continuity Attestation

**STATUS: BLOCKED — production runtime inaccessible this session**

| Check | Result | Evidence |
|-------|--------|----------|
| A. Configuration present | **BLOCKED** | Production deployment returns HTTP 402 (`DEPLOYMENT_DISABLED`); Vercel API returns 404/403 (token expired). Cannot confirm runtime configuration this session. Previously confirmed (prior session B-1) via Vercel decrypt endpoint as env ID `DZ0v7Nja9Y1QkSRX`. |
| B. Key format valid (64 hex) | **Previously verified, not independently re-verified** | Prior session B-1 verified valid 64-hex via Vercel decrypt endpoint. NOT re-verified this session — Vercel API token expired (404 on `/v2/user`, 403 on `/v2/teams`). |
| C. Derive public key (no seed print) | **BLOCKED** | Cannot access production runtime (disabled) or Vercel API (token expired). |
| D. Public-key fingerprint | **BLOCKED (production)** | Cannot derive production public key. Dev fingerprint computed: `ec94600b37fda00effb0cd3f3596f95a0b43d865ca9e13633dfa6660797dd884` (dev seed — NOT production, for capability proof only). |
| E. Fingerprint continuity | **UNVERIFIABLE** | No trustworthy pre-existing record of the production Ed25519 public-key fingerprint exists in git history or docs (searched: `fingerprint`, `DZ0v7Nja9Y1QkSRX`, `approved.*production.*key` — all empty). The Ed25519 public key is NEW (introduced by the remediation); there is no pre-remediation Ed25519 fingerprint to compare. Per COO §3: "Do not substitute a newly generated fingerprint and call it continuity." |
| F. Published public key matches runtime | **BLOCKED** | Production endpoint returns 402 (deployment disabled); cannot retrieve the published public key from the runtime. |
| G. Independent signature verification | **PASS (dev environment)** | See §6 below — proves the capability end-to-end. Cannot do for production key (runtime inaccessible). |

**Runtime and environment identification:**
- Production: `sgtx.vercel.app` (Vercel), serving commit `a7720eb` (frozen main, NOT the fix branch). Deployment currently DISABLED (HTTP 402 `DEPLOYMENT_DISABLED`, hkg1 region).
- Vercel API: token expired/revoked (HTTP 404 on `/v2/user`, 403 on `/v2/teams`). Project `prj_baEkTUszg2IijJzO5bEWsHFFmTg` inaccessible.
- Dev/test: local Node v24.22.1, `@noble/ed25519` v3, fix branch commit `06760bd`.

**Timestamp of verification:** 2026-10-30 ~09:10–09:20 UTC.

**Evidence references:** attestation script output (§6); prior session B-1 finding (key verified 64-hex); git history search (no pre-existing fingerprint record).

---

## 6. Public-Key Interoperability Evidence

**Independent verification (dev environment, Part G of §3):**

A Node script signed a test message with the dev seed and verified the signature **independently** — using Node `crypto.verify(null, msg, createPublicKey(pem), sig)` and `@noble/ed25519 verifyAsync` with the raw key DER-decoded from the published PEM. The module's own `verifyPlatformSignature()` was NOT used as proof (it derives the key from the private seed).

| Step | Result |
|------|--------|
| Derived public key length | 32 bytes ✅ |
| SPKI PEM parses as `ed25519` (Node `createPublicKey`) | ✅ `asymmetricKeyType: ed25519` |
| Raw key from PEM matches `public_key_hex` field | ✅ true |
| Public-key fingerprint (SHA-256 of 32-byte pub key, dev) | `ec94600b37fda00effb0cd3f3596f95a0b43d865ca9e13633dfa6660797dd884` |
| Independent verify (Node `crypto.verify`, PEM-parsed key) | ✅ PASS |
| Tampered message rejected | ✅ PASS (tamper not accepted) |
| Independent verify (`@noble/ed25519`, raw key from PEM) | ✅ PASS |

**CI-verified interop tests (commit `31155bc`, CI run #363):**
- `tests/integration/public-key-interop.test.ts`: **16/16 pass** — exercises the actual route handler `GET()`, parses PEM with standard library, independently verifies v2 signatures without the private key, rejects tampering + unrelated keys + bit-flipped signatures, asserts no false active Dilithium key, preserves v2/legacy version distinction.

**SPKI PEM format (genuine, standard-parseable):**
```
-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAwgNTJBvJDGgE74sZJpQJ6LzAUXqcESGK5hAig4i3jIA=
-----END PUBLIC KEY-----
```
DER: 44 bytes (12-byte Ed25519 SPKI prefix `302a300506032b6570032100` + 32-byte raw key), base64-encoded. Parseable by OpenSSL, Node, WebCrypto, Python, Go.

---

## 7. Legacy Signature Preservation Evidence

**Policy (unchanged — COO restriction §5 honored):**

| Prefix | Meaning | Status |
|--------|---------|--------|
| `ed25519:v2:<128-hex>` | Real Ed25519 (RFC 8032), public-key verifiable | **Produced** (new signatures) |
| `ed25519:<64-hex>` | Legacy old-sync homemade hash (`SHA-256(data+secret).slice(0,128)`) | **Verify-only** (never produced) |
| `ed25519:<128-hex>` | Legacy old-async real Ed25519 (pre-fix prefix) | **Verify-only** (never produced) |

**Verification:** `verifyPlatformSignature` / `verifyPlatformSignatureSync` dispatch on prefix: `v2:` → real Ed25519 (`@noble/ed25519` / Node `crypto.verify`); `ed25519:` → legacy dispatcher (64-hex → hash reproduction + `timingSafeEqual`; 128-hex → real Ed25519 against platform public key).

**Tests (CI run #363):** block 6 (legacy compatibility) + block 8 (legacy async coexistence) — all pass. Production legacy verification fails closed if `SGTX_PLATFORM_KEY` unset (no DEV fallback in prod).

**Historical evidence:** NO historical signatures were re-signed, relabelled, or mutated. The legacy path preserves immutable historical evidence as-is.

---

## 8. Non-Production Configuration Validation

**§4 strict validation — commit `31155bc`:**

The previous dev/test branch of `getPrivateKeySeedHex()` was **lenient**: a present-but-malformed `SGTX_PLATFORM_KEY` (not 64-hex) triggered a `console.warn` and was then used as-is. Downstream `getPrivateKeyObject()` would later fail with a confusing "seed must be 32 bytes" error.

**Remediation:** the malformed branch now throws `FATAL` immediately:
```
FATAL: SGTX_PLATFORM_KEY must be a 32-byte hex string (64 hex chars) for Ed25519.
Received N chars in non-production. Refusing to start — set a valid 64-hex seed
or unset SGTX_PLATFORM_KEY to use the documented development fallback. Silent
hashing, truncation, or padding of malformed values is not permitted.
```

**Regression tests (block 8, 11 tests, all pass):**
1. dev + missing key → DEV fallback ✅
2. dev + empty key → DEV fallback ✅
3. dev + malformed passphrase → FATAL throw ✅
4. dev + short hex (32 chars) → FATAL throw ✅
5. dev + long hex (128 chars) → FATAL throw ✅
6. dev + partial-hex (64 chars w/ non-hex) → FATAL throw ✅
7. dev + valid 64-hex → accept ✅
8. prod + short hex → FATAL throw ✅
9. prod + long hex → FATAL throw ✅
10. prod + non-hex passphrase → FATAL throw ✅
11. DEV fallback never in production (no env → throw) ✅

**DEV fallback seed:** `3a52f5ed06846a660f44a23dde74f0921c00ac89d8936a29b683a9a9e0fca97b` — published in source, never honoured in production (enforced by `isProd` gate).

---

## 9. GitHub Branch Protection and RC Tag Governance

**STATUS: BLOCKED — GitHub FREE plan; remote enforcement unavailable**

| Control | API result | Available? |
|---------|-----------|------------|
| Branch protection (`main`) | 403: "Upgrade to GitHub Pro or make this repository public" | ❌ NO |
| Repository rulesets | 403: same message | ❌ NO |
| Tag protection rules | 404: not found / not available | ❌ NO |
| Organization 2FA enforcement | `two_factor_requirement_enabled: false` | ❌ NOT enforced |
| Dependabot / secret scanning | Not exposed/enabled on free plan | ❌ NO |
| Direct collaborators | 0 (org-admin only) | — |

**Organization:** `SGTX-PILOT` — plan: **free**, 1 filled seat, default repo permission: read.

**What IS in place (workstation-level, NOT server-enforced):**
- Local `pre-push` hook (blocks file deletions + non-fast-forward pushes) — bypassable with `--no-verify`.
- Documented two-person social rule (RELEASE-GOVERNANCE.md §2): Release Coordinator (COO) holds the merge button; reviewer approval required; no direct pushes to `main`.
- PR #5 is DRAFT (cannot be accidentally merged).

**Minimum administrative action required to unblock:**
1. Upgrade the GitHub organization to **Team** plan (or make the repository public) to enable branch protection + rulesets + tag protection.
2. On upgrade, configure for `main`:
   - Require pull request before merging.
   - Require status checks: all 10 CI jobs (typecheck, lint, mock-detector, secrets-scan, build, prisma, integration-services-up, vitest, e2e, registry).
   - Require approval by ≥1 authorized reviewer.
   - Require branches up-to-date before merge.
   - Prevent force pushes; prevent branch deletion.
   - Restrict pushes to `main` to admins only.
3. For `rc/*` tags: create a repository ruleset restricting creation/update/deletion to release administrators; prevent tag replacement/deletion.
4. Enable organization 2FA enforcement.
5. Use cryptographically signed annotated tags; verify signatures independently (note: annotated ≠ immutable; tag ≠ signed commit).

**RC tags (NOT modified — per COO restriction §4):**
- `rc/p0-platform-key-ed25519-v1` → `a8599c6` (annotated tag, untouched)
- `rc/p0-platform-key-ed25519-v2` → `29116cd` (annotated tag, untouched)
- **No new RC tag created** — per COO §5: "Do not create another RC tag yet. A new signed release tag can only be created after final review and explicit release approval."

**Remote governance rating:** BLOCKED. Local hooks are NOT equivalent to server-enforced protection.

---

## 10. CI Workflow URL and Job Conclusions

**CI run #363 (commit `31155bc` — §4 strict validation):**
- URL: https://github.com/SGTX-PILOT/SGTX/actions/runs/41031416521
- Conclusion: **SUCCESS** (all 10 jobs green)

| # | Job | Conclusion |
|---|-----|------------|
| 1 | Type check (tsc --noEmit) | ✅ success |
| 2 | Lint (ESLint) | ✅ success |
| 3 | Mock / placeholder detector (CERT-27) | ✅ success |
| 4 | Secrets scan (CERT-32) | ✅ success |
| 5 | Build (Next.js standalone) | ✅ success |
| 6 | Prisma validate + generate | ✅ success |
| 7 | Integration (services up, skip = fail) | ✅ success |
| 8 | Tests (Vitest) | ✅ success |
| 9 | E2E (Playwright) | ✅ success |
| 10 | Canonical registry validation (CERT-4) | ✅ success |

**CI run #364 (commit `06760bd` — documentation):** in_progress at report time (additive .md files only; no code change).

**Prior green runs:** #362 (`29116cd` ✅), #361 (`3c367c1` ✅).

---

## 11. Exact Test Totals

### Integration job (services-up, skip = fail) — CI run #363
- **Test Files: 4 passed (4)**
- **Tests: 102 passed (102)** — **0 failed, 0 skipped**
- `CI_FORCE_INTEGRATION=1` enforced (zero-skip policy)

### Vitest job — CI run #363
- **Test Files: 8 passed | 2 skipped (10)**
- **Tests: 116 passed | 39 skipped (155)**
- The 39 skips are the TradeTrust integration tests (S1/S2/H1/H2/EBL_GATE etc.) that require the verifier service. The Vitest job does not start the verifier; these tests skip when the verifier is unreachable. **They run with zero-skip in the Integration job** (102 passed, 0 skipped). There are **ZERO unexpected skips**.

### S1 / S2 strict-pass confirmation (Integration job, CI run #363)
- **S1 (VERIFIED):** real TrustVC SDK `@trustvc/trustvc@2.15.4` invoked on the PromissoryNote fixture → HTTP 200 + `VERIFIED` + `TransferableRecords: VALID` + `EcdsaW3CSignatureIntegrity: VALID` + `W3CIssuerIdentity: VALID`. Live Polygon RPC (`polygon-bor-rpc.publicnode.com`, chain 137, registry `0x0961d9C2dA9a7105fDFC9DC4ec45951C024F88B0`). Trivial `SKIPPED` fragments (Bbs, VP) are expected for this document type and do not affect the VERIFIED outcome.
- **S2 (REJECTED):** tampered signed claim (proof kept) → cryptographic rejection — strict assertion PASSED.
- **S3–S7, H1–H2, EBL_GATE, I1:** all pass (fail-closed policy, wrong-chain/registry/issuer rejection, verifier-unavailable→UNRESOLVED, read-only PoC enforcement, eBL gate BLOCKED).

### External-network-dependent tests (separated per COO §9)
| Category | Result |
|----------|--------|
| Deterministic test results | 116 vitest + 102 integration = 218 passed (0 unexpected skip) |
| External RPC test results | S1 PASS (live Polygon RPC, real TrustVC SDK) |
| JSON-LD context retrieval | Not separately tested (TrustVC SDK handles internally; S1 VALID confirms contexts resolved) |
| Network-dependent failures/timeouts | 0 |
| Staging verification status | BLOCKED (B-2 — no staging environment deployed) |

### Platform-key + interop test breakdown
| File | Tests | Status |
|------|-------|--------|
| `tests/integration/platform-key-ed25519.test.ts` | 39 (was 28, +11 §4) | ✅ all pass |
| `tests/integration/public-key-interop.test.ts` | 16 | ✅ all pass |
| `tests/integration/edge-auth-fallback.test.ts` | 14 | ✅ all pass |
| `tests/integration/tradetrust-remediation.test.ts` | 33 (11 deterministic + 22 integration) | ✅ all pass (22 run in Integration job, 0 skip) |

---

## 12. B-2 Staging Readiness and Blockers

**STATUS: BLOCKED — pending operator infrastructure approval + staging verification**

**Documentation delivered (commit `06760bd`):**
- `docs/B-2-TRADETRUST-VERIFIER-DEPLOYMENT-READINESS.md` (536 lines) — 12 sections: sidecar architecture, env vars (placeholder refs only), shared-secret auth, server-side RPC, chain-ID validation (137), token-registry validation, trusted-issuer config, network/TLS, health/monitoring, timeout/retry/rate-limit/fail-closed, log redaction, rollback/service-disable.
- `docs/B-2-STAGING-ACCEPTANCE-TEST-PLAN.md` (507 lines) — 8 scenarios: valid→VERIFIED, tampered→REJECTED, invalid-auth→401, wrong-chain→REJECTED, wrong-registry→REJECTED, untrusted-issuer→REJECTED, verifier-unavailable→UNRESOLVED, read-only-PoC enforcement (on-chain snapshot).

**Blocker:** the verifier sidecar is NOT deployed to any staging environment. Local dev verification works (verifier on :3005, S1/S2 pass in CI). Staging acceptance requires operator infrastructure approval + deployment. TradeTrust remains in `READ_ONLY_POC`.

---

## 13. eBL Acceptance Status and Evidence Gap

**STATUS: `EBL_ACCEPTANCE = BLOCKED`**

**Documentation delivered (commit `06760bd`):** `docs/EBL-ACCEPTANCE-CHECKLIST.md` (241 lines) — 11 gated items, all BLOCKED.

**Evidence gap:** the existing TrustVC fixture is a **PromissoryNote** (`credentialSubject.type=["PromissoryNote"]`, `promissory-note.json` context, maker/payee roles). It is legitimate generic SDK integration evidence (S1 PASS proves the SDK works), but it does NOT prove eBL acceptance. No issuer-authorized eBL fixture exists.

**Required to unblock:** a real, issuer-authorized signed eBL test document from a carrier/bank/eBL platform (DCSA, Bolero, CargoX, WaveBL, etc.). The checklist's 11 items (document type, credential context, issuer trust-chain, roles, token registry, USTN mapping, state reconciliation, Loom evidence, no-title-claim) must all pass.

**Item 11 (critical):** cryptographic verification proves document integrity + issuer authenticity ONLY — it does NOT establish title transfer, customs clearance, payment settlement, or cargo release.

---

## 14. OPA / WasmEdge / NATS ADRs

**STATUS: PROPOSED — operator decision required for each**

**Documentation delivered (commit `06760bd`):** 3 ADRs in `docs/adr/`.

| ADR | Current implementation | Blueprint requirement | Recommendation | Mandatory remediation |
|-----|----------------------|----------------------|----------------|----------------------|
| **ADR-OPA** | In-process TS named `.rego` (`policies.ts`); no OPA server | Real OPA + Rego engine (Stage #5) | **Option B** — retain in-process as approved deviation | Reconcile `.rego` display-strings ↔ `opaEvaluate()` executed-logic drift; ban un-annotated `.rego` naming in external UI |
| **ADR-WasmEdge** | In-process TS named `.wasm` (`index.ts:433`); no WasmEdge runtime | Real WasmEdge + Wasm modules (Stage #6) | **Option B for PoC** — retain in-process TS | Correct the false "compile-time" label (`index.ts:97`); correct hash semantics + hot-reload docs; **Option A mandatory before Stage #12 → transactionsSent=true** |
| **ADR-NATS** | Inngest + DB-backed event spine; no NATS | Real NATS broker (Stage #11) | **Option B** — formally approve Inngest + DB spine | Rename `feelock-nats/` → `feelock/`; correct header; correct `wasm-modules.ts:9` NATS subject reference |

**Honesty:** no simulated component is claimed to be real. The `.rego`/`.wasm`/`feelock-nats` misleading naming is addressed head-on in each ADR's mandatory remediation. The "No bypass" invariant is preserved — none of the three simulated stages gate a mutation directly.

**B-4 status:** pending until the operator explicitly approves Option A or B for each ADR and implementation/conformance evidence supports the resulting architecture.

---

## 15. Security Risks Remaining

| Risk | Severity | Status | Mitigation |
|------|----------|--------|------------|
| GitHub `main` unprotected (free plan) | **HIGH** | BLOCKED | Requires GitHub Team upgrade or public repo. Interim: DRAFT PR + two-person social rule + local pre-push hook (bypassable). |
| Org 2FA not enforced | MEDIUM | BLOCKED | Requires org setting change (available on free plan). |
| Production deployment disabled (402) | MEDIUM | External | Vercel billing/plan issue. The fix branch is NOT deployed. |
| Vercel API token expired | MEDIUM | External | Cannot re-verify production key this session. Prior session verified (B-1). |
| Production key fingerprint UNVERIFIABLE | LOW | Informational | Ed25519 public key is new (remediation); no pre-existing fingerprint record. Not a defect — documented honestly. |
| OPA/WasmEdge simulated | MEDIUM | PROPOSED (ADR) | Operator decision required. No bypass of Governor. |
| NATS substituted with Inngest | LOW | PROPOSED (ADR) | Operator decision required. DB event spine preserves ordering. |
| eBL acceptance not proven | LOW | BLOCKED | No authorized fixture. PromissoryNote is SDK evidence only. |
| RC tags not remotely protected | MEDIUM | BLOCKED | Free plan limitation. Tags are annotated but not immutable server-side. |

---

## 16. Release Recommendation

**DO NOT release. DO NOT merge PR #5. DO NOT deploy. DO NOT rotate keys.**

**Technical recommendation:** the cryptographic remediation (real Ed25519 v2, legacy verify-only, genuine SPKI PEM, strict key validation, independent interop verification) is **complete and CI-verified**. The code is ready for COO review. However:

1. **Production key continuity is UNVERIFIABLE** — the production deployment is disabled and the Vercel API token is expired. Before any deployment, the operator must: (a) restore the Vercel deployment, (b) rotate the Vercel API token, (c) independently re-verify the production `SGTX_PLATFORM_KEY` format (64-hex), (d) derive + record the production Ed25519 public-key fingerprint as the new approved baseline.
2. **Remote release governance is BLOCKED** — GitHub free plan provides no branch protection, rulesets, or tag protection. Upgrade to Team or make the repo public before merging anything to `main`.
3. **B-2 (verifier staging) is BLOCKED** — deploy the verifier sidecar + run the 8-scenario staging acceptance before any non-PoC TradeTrust use.
4. **eBL acceptance is BLOCKED** — procure an issuer-authorized eBL fixture.
5. **B-4 ADRs are PROPOSED** — operator must decide Option A/B for OPA, WasmEdge, NATS.

**The branch is ready for COO code review but NOT for merge or deployment.**

---

## 17. Explicit Actions Requiring Operator Approval

| # | Action | Why approval needed |
|---|--------|---------------------|
| 1 | Merge PR #5 to `main` | COO release authorization required. |
| 2 | Deploy fix branch to production (Vercel) | Replaces the disabled a7720eb deployment; deploys the new Ed25519 + strict validation. |
| 3 | Rotate/regenerate `SGTX_PLATFORM_KEY` | NOT authorized. If the current production key is not a valid 64-hex Ed25519 seed, rotation is required before deploy — but that is a separate operator action. |
| 4 | Restore Vercel deployment + rotate Vercel API token | Required to re-verify production key continuity (§3). |
| 5 | Upgrade GitHub org to Team (or make repo public) | Required to enable branch protection + rulesets + tag protection (§5). |
| 6 | Enable org 2FA enforcement | Governance hardening. |
| 7 | Create new signed RC tag at final commit | Only after final review + explicit release approval. Existing tags NOT modified. |
| 8 | Approve B-2 verifier deployment + staging acceptance | Required before non-PoC TradeTrust. |
| 9 | Procure issuer-authorized eBL fixture | Required for eBL acceptance. |
| 10 | Decide ADR-OPA / ADR-WasmEdge / ADR-NATS (Option A or B each) | Required for B-4 architecture conformance. |

---

## Evidence Classification

| Claim | Classification |
|-------|---------------|
| §4 strict validation throws on malformed dev key | **Independently verified** (local test run + CI #363) |
| 39 platform-key tests pass | **Independently verified** (local vitest + CI #363) |
| 16 interop tests independently verify v2 sigs without private key | **Independently verified** (local vitest + CI #363) |
| Genuine SPKI PEM parses as ed25519 | **Independently verified** (Node crypto.createPublicKey + CI #363) |
| Dev independent signature verification (Part G) | **Independently verified** (attestation script output) |
| S1 VERIFIED with real TrustVC SDK + live Polygon RPC | **Independently verified** (CI #363 Integration job logs) |
| S2 REJECTED (tampered claim) | **Independently verified** (CI #363 Integration job logs) |
| 102 integration tests, 0 skip | **Independently verified** (CI #363 logs) |
| 116 vitest tests pass, 39 skip (expected) | **Independently verified** (CI #363 logs) |
| Production SGTX_PLATFORM_KEY is valid 64-hex | **Reported (prior session B-1), not independently re-verified this session** (Vercel API token expired) |
| Production public-key fingerprint | **UNVERIFIABLE** (no pre-existing record + runtime inaccessible) |
| Branch protection / rulesets / tag protection unavailable | **Independently verified** (GitHub API 403 responses) |
| Production deployment disabled | **Independently verified** (HTTP 402 response) |
| Vercel API token expired | **Independently verified** (HTTP 404/403 responses) |
| B-2 staging readiness | **Reported (documentation), not verified** (no staging deploy) |
| eBL acceptance BLOCKED | **Verified** (no authorized fixture exists — factual) |
| OPA/WasmEdge/NATS simulated | **Independently verified** (codebase inspection in ADRs) |

---

**Report end.**

`SGTX IMPLEMENTATION STATUS: PREPARATION AND CONTROLLED PROOF OF CONCEPT — NOT PRODUCTION-AUTHORIZED`
`PR #5: DRAFT / HELD FOR COO REVIEW`
`PRODUCTION DEPLOYMENT: NOT AUTHORIZED`
`KEY ROTATION: NOT AUTHORIZED`
`HISTORICAL EVIDENCE: PRESERVED`
