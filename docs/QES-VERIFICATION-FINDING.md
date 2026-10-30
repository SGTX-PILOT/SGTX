# SGTX QES Verification Security Finding

**Finding ID:** `QES-VERIFY-DB-COMPARE`
**Date:** 2026-10-30
**Status:** OPEN — separate from the P0 platform-key correction (COO instruction §4)
**Scope:** documentation only — no QES redesign in PR #5 (per COO: "Do not expand PR #5 into a complete QES redesign")

---

## 1. Finding

The QES verification HTTP endpoint and its helper do **not** perform independent cryptographic signature verification.

### The actual call chain

```
POST /api/sgtx/qes/verify
  → verifyQesSignature(body, undefined)          [src/app/api/sgtx/qes/verify/route.ts:6]
    → db.qesSignature.findFirst({ documentHash }) [src/lib/sgtx/governor/constitutional-addons.ts:141]
    → timing-safe string comparison of stored signatureValue vs supplied value
```

### What `verifyQesSignature()` actually does (`constitutional-addons.ts:138-148`)

1. Looks up a `QesSignature` row in the database by `documentHash`.
2. Compares the **stored signature string** with the **supplied signature string** using `crypto.timingSafeEqual`.
3. Returns `{ valid, certificateRef }`.

### What it does NOT do

- **No independent cryptographic verification.** It never parses a signature format, never invokes any signature-verification primitive (Ed25519, RSA, ECDSA, or a TSP-specific scheme), and never validates a signed document against a public key. It compares two strings for equality.
- **No TSP certificate-chain validation.** It returns `certificateRef` from the DB row without verifying the referenced certificate, its chain, its accreditation, revocation status, validity period, or issuer.
- **The route misuses the helper.** `/api/sgtx/qes/verify/route.ts` passes the **entire parsed request body** as `documentSha256` and **`undefined`** as `signatureValue` (`verifyQesSignature(body as any, undefined as any)`). Under this call, `signatureValue` is `undefined`, so `Buffer.from(signatureValue || "")` is the empty buffer — the comparison can only succeed against an empty stored value.

### Important distinction (verified by the repository-wide audit, test 9.10)

- `verifyQES()` in `src/lib/sgtx/crypto/qes-hybrid.ts` **does** perform real cryptographic verification (it dispatches to `verifyPlatformSignature`, which does genuine Ed25519 verification, and TSP path checks).
- However, `verifyQES()` is called **only** by `selfTestQES()` — an internal self-test in the same file. **No HTTP route calls `verifyQES()`.**
- The HTTP route `/api/sgtx/qes/verify` calls the **different helper** `verifyQesSignature()` (DB string comparison) — this is what external clients actually receive.

## 2. Severity assessment

**A database equality match is not proof of a Qualified Electronic Signature.** Under eIDAS (and equivalent regimes), a QES requires a signature created by a qualified signature-creation device and backed by a qualified certificate. Verifying a QES requires validating the cryptographic signature against that qualified certificate and its chain. A stored-value comparison proves only that the database contains the same string the caller supplied — it is replayable, forgeable by anyone with DB write access, and carries no independent assurance.

**Current exposure is limited** because:
- TradeTrust is in `READ_ONLY_POC` mode; no production authorization path consumes this endpoint's result.
- The platform-key audit (test 9.10) confirms no authorization route consumes `verifyPlatformSignature` results.

**But the endpoint must not be represented** — in API responses, documentation, UI, or reports — as independently validating a qualified signature, its certificate chain, or its legal status.

## 3. Required corrections (recommendation — NOT implemented in PR #5)

Per the COO instruction, PR #5 is not expanded into a QES redesign. The following is the remediation recommendation for a separate change:

1. **Route fix (minimal):** `/api/sgtx/qes/verify` should extract `documentHash` and `signatureValue` from the body explicitly (not pass the whole body and `undefined`), and reject malformed requests.
2. **Real verification path:** route the endpoint through `verifyQES()` in `qes-hybrid.ts` (which already performs genuine Ed25519 platform-signature verification and TSP-path checks), or implement a dedicated QES verifier that:
   - parses the signature envelope,
   - performs the cryptographic verification against the issuer's public key,
   - validates the TSP certificate chain, accreditation, revocation, and validity period,
   - returns the verification result with explicit algorithm and certificate provenance.
3. **Honest response fields:** until real verification exists, the endpoint response must state that verification is a stored-record comparison, not independent cryptographic validation (e.g., `"verificationMode": "stored-record-comparison"`), and must not assert QES validity, legal status, or eIDAS compliance.
4. **Tests:** add integration tests distinguishing the route's behaviour from `verifyQES()`, covering: missing signature → invalid; mismatched signature → invalid; empty stored value → never valid; response fields never claim QES/eIDAS validity.

## 4. Evidence references

| Claim | Source |
|-------|--------|
| Route passes `(body, undefined)` | `src/app/api/sgtx/qes/verify/route.ts:6` |
| Helper does DB lookup + timing-safe string compare | `src/lib/sgtx/governor/constitutional-addons.ts:138-148` |
| `verifyQES()` performs real Ed25519 verification | `src/lib/sgtx/crypto/qes-hybrid.ts:309,325,369` (dispatches to `verifyPlatformSignature`) |
| `verifyQES()` called only by internal `selfTestQES()` | repository-wide audit (test 9.10) |
| No authorization path consumes the endpoint | platform-key call-site audit (test 9.10) + Governor source inspection |

**This finding is documented separately from the P0 platform-key remediation. The existing endpoint is not represented as independently validating a qualified signature or its legal status.**
