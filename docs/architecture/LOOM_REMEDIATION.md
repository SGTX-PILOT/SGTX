# SGTX — Loom & Cryptographic Integrity Remediation (PHASE 1)

**Document:** LOOM_REMEDIATION.md
**Phase:** PHASE 1 (immediate P0 containment per executive authorization)
**Date:** 5 December 2026
**Scope boundary:** this document describes IMMEDIATE CONTAINMENT only. It does not claim the Governor, OPA, WasmEdge, NATS or the full cryptographic architecture is complete.

## 1. Findings addressed (from PHASE 0 audit)

| ID | Finding | Severity |
|---|---|---|
| F1 | `fee-engine/index.ts lockFeeDecision()` wrote protected Loom (`GovernorDecision`) rows **directly**: `verdict:"APPROVED"` (outside the canonical ALLOW/DENY/CONDITIONAL enum), `previousHash:null` (forking the global hash chain), fabricated `sig-<hash>`/`pqc-<hash>` signature strings | P0 |
| F2 | Decision "signatures" were SHA-256 keyed digests (`sha256(data + ":" + key)`) **mislabeled with an `"ed25519:"` prefix** — 32-byte values that are cryptographically impossible as Ed25519 (64 bytes), with no public-key verification path | P0 |
| F2b | During containment, **9 additional fake-Ed25519 sites** were discovered by the new regression test (financing agreement signature, monthly statement signature, micro-contract governor signature, pallet VC proof, USTN QR signature + its offline "verifier", legal-recovery ×2, break-glass, constitutional-addons ×2, identity trust-passport) | P0 |
| F3 | USTN "blockchain anchor" presented a fabricated Ethereum txid ("Anchored on Ethereum" + Etherscan link), a fabricated `dilithium3:` PQC signature, and a fabricated public-key string; `getBlockchainProof` also contained a mangled array (`path: [ster...`) | P0 |

## 2. Corrections applied (all regression-tested)

### 2.1 F1 — protected-write containment

- `lockFeeDecision()` now routes the `FEE_LOCK` decision through **`governorDecide()`** — the single governance-controlled write path. The decision is constitutionally evaluated (fee bounds, modules, OPA-sim), chained to the real previous hash, and signed with the real platform key. **Fail-closed:** if the Governor denies or errors, the fee lock is NOT performed.
- **Write-path allowlist guard (regression test):** `tests/security/loom-integrity-containment.test.ts` scans the entire `src/` + `scripts/` tree and fails the build if ANY file outside the documented legacy allowlist writes `governorDecision.create/createMany`. The fee engine is explicitly asserted clean.

### 2.2 F2 — signature honesty

- **Governor decisions now carry real Ed25519 signatures**: `governorDecide()` awaits `signWithPlatformKey()` (@noble/ed25519, 64-byte signatures, verifiable against the published platform public key).
- The mislabeled sync function was **renamed and honestly prefixed**: `computePlatformKeyedDigest()` → `keyed-sha256:` (and `verifyPlatformKeyedDigest()`). The `"ed25519:"` prefix is now minted ONLY by the real noble signer.
- All 9 additional fake-Ed25519 sites converted to real Ed25519 (async): financing sign route, settlement statements, distressed micro-contract lock, packing VC proof (now async), USTN QR (now async + real offline verification), legal-recovery ×2, break-glass, constitutional-addons ×2, identity trust-passport.
- The fabricated `SGTX_PUBLIC_KEY` constant ("sgtx-ed25519-public-key:9a2b...") was **removed**; offline USTN verification now performs real Ed25519 verification against the platform public key.

### 2.3 F3 — anchor truthfulness

- `blockchain_anchor` now carries `simulated: true`, network "simulation (no live chain)", and `pqc_signature` prefixed `not-configured:dilithium3:`.
- The Etherscan verification link is removed (`verification_url: ""`); the UI shows "Anchor Record (SIMULATED — no on-chain transaction)" and "Local digest integrity only".
- The mangled `path` array was restored to valid syntax.

## 3. Affected historical records — identified, preserved, NOT rewritten

Audit script: `scripts/audit-loom-integrity.ts` (read-only). Evidence: `docs/evidence/phase1/loom-integrity-audit-2026-12-05.{json,md}`.

| Metric | Value |
|---|---|
| Total decisions audited | **801** |
| Records with mislabeled SHA-256 digests (`ed25519:` prefix, 32 bytes) | **801 / 801 (100%)** |
| Verdicts outside canonical enum | **0** |
| Chain linkage breaks among stored records | **0** |
| Fabricated `sig-`/`pqc-` records in DB | **0** (the fee-engine direct-write path had **no callers** — the fork existed in code but never executed; contained before it could) |
| Real Ed25519 signatures (post-fix) | 0 historical; all NEW decisions use real Ed25519 |

**Disposition:** historical records are preserved immutably per the evidence rules (corrections are linked events, never rewrites). Their hashes still verify (the chain recomputes from stored values); their signature STRINGS are provably not Ed25519 and are now documented as such. New decisions carry genuine signatures.

## 4. Regression tests (executed in CI)

`tests/security/loom-integrity-containment.test.ts` — 11 tests:
1. Legacy misnamed signer referenced nowhere in the source tree.
2. `"ed25519:"` string-minting exists only in the real noble signer module.
3. `signWithPlatformKey` produces a real 64-byte Ed25519 signature that verifies.
4. Tampered payloads fail verification.
5. The keyed digest is honestly labelled (`keyed-sha256:`) and does NOT verify as Ed25519.
6. The Governor decision path uses the real async signer.
7. No NEW direct `GovernorDecision` writer outside the documented legacy allowlist.
8. The fee engine uses `governorDecide()` for `FEE_LOCK`.
9. The fee engine no longer fabricates verdicts or signature strings.
10. The fee engine fails closed on Governor deny/error.
11. The canonical verdict enum contains no `APPROVED`.

## 5. Outstanding cryptographic limitations (explicitly NOT complete)

1. **Legacy direct writers remain** (18 files in the allowlist: v1 route mirrors, legal-recovery, break-glass, constitutional-addons, identity, gov/governor). They maintain chain linkage but bypass `governorDecide()`. Consolidation into the single governance-controlled path is **PHASE 5** work. The CI guard blocks any NEW writer meanwhile.
2. **OPA and WasmEdge are still TypeScript simulations** (0 `.rego` evaluations, 0 `.wasm` binaries). Real implementations are PHASE 5.
3. **NATS and the transactional outbox do not exist** (in-process event bus; PHASE 4).
4. **Post-quantum signatures are not configured** (now honestly labelled `not-configured:`); any PQ adoption requires a dedicated cryptographic compatibility and security assessment (mandate §6).
5. **Key management**: the dev fallback key is deterministic (dev-only; production requires `SGTX_PLATFORM_KEY` and fails closed). HSM/KMS integration is PHASE 13.
6. **Blockchain anchoring** is an optional add-on (§22) and is not configured — now labelled simulated everywhere.
7. **Loom signature verification is not yet wired into the public verify endpoints** as a cryptographic check (chain-hash verification IS wired and hourly-audited; real-signature verification of NEW decisions is available via `verifyPlatformSignature` and will be surfaced in the PHASE 5 verification endpoints).
8. The fee-engine file remains under `// @ts-nocheck` (pre-existing; flagged for a dedicated type-cleanup phase — removing it blind would surface an unknown error count without local tsc capacity).

## 6. What this containment does NOT claim

Per the executive instruction: containment of the two findings + honest labels is complete and regression-tested. **The Governor, OPA, WasmEdge, NATS, outbox, key custody and full cryptographic architecture remain as documented in the phase plan — not completed by this phase.**
