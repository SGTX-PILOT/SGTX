# SGTX–TradeTrust Read-Only Verification PoC (v0.1)

**Status:** isolated non-production preparation package. Not production-ready. It does not mint, transfer, surrender, burn, sign, or authorize release of any document or cargo.

## Purpose

Exercise the first technical gate for SGTX: validate an explicitly supplied USTN format, verify an externally issued W3C Verifiable Credential that represents a transferable record using the maintained `@trustvc/trustvc` SDK, verify the issuer against an explicit test allowlist, validate the document's declared Token Registry/network against an independently configured test target, and emit a sanitized report. The SDK verification is performed read-only against the configured JSON-RPC provider.

This PoC deliberately does **not** claim a full SGTX reconciliation match, current holder/beneficiary state, legal effectiveness, customs clearance, payment settlement, or cargo-release authorization. It does not connect to the SGTX database, Governor, OPA, WasmEdge, Loom or NATS. The output marks SGTX USTN existence and holder/beneficiary state as `NOT_CHECKED`, the reconciliation as `UNRESOLVED`, and release authorization as `NOT_GRANTED`.

## Why the result is deliberately bounded

TrustVC `verifyDocument()` returns verification fragments. The SDK's TransferableRecords verifier checks that the token is minted on the registry specified by the document using the configured provider; that is not, by itself, a check of the current beneficiary and holder. Those roles must be read through the version-specific registry/escrow interface in a subsequent step, after the registry version and test deployment are confirmed. Cryptographic integrity and issuer-key resolution are also separate from SGTX's trust/authority policy: the issuer must be in the configured trusted issuer allowlist.

## Requirements

- Node.js 20 or later.
- A valid *authorized test* W3C credential in the TrustVC-supported format with `credentialStatus.type = "TransferableRecords"`.
- The correct testnet RPC URL, expected chain ID, expected Token Registry address, and explicit trusted issuer DID allowlist, supplied by the test issuer or confirmed through official references.
- Do not use a production eBL, production RPC target, production registry, live signing key, or real customer data for this PoC.

## Run the unit tests

```bash
npm test
```

The tests use Node's built-in test runner. They do not need a blockchain connection or TrustVC package installation.

## Run the verification CLI

1. Copy `.env.example` to `.env` and fill every required value from an approved test environment. Never commit `.env`.
2. Install the pinned dependency: `npm install`.
3. Place the issuer-provided test document inside a controlled local path, then create an envelope with this shape. The CLI loads `.env` from its current working directory (shell environment variables take precedence):

```json
{
  "ustn": "SGTX-EG-26-F3A-1",
  "documentFormat": "W3C_VC",
  "document": { "@context": [], "type": ["VerifiableCredential"] }
}
```

The JSON above is a shape illustration only, **not a valid signed eBL**. Do not expect it to verify. Replace `document` with the complete authorized test document without changing the signed bytes/fields.

4. Run:

```bash
node src/cli.mjs --input ./path/to/test-envelope.json --out ./verification.report.json
```

The CLI never accepts a caller-supplied `verified: true`, never treats an arbitrary JSON file as trusted, and never sends a transaction. Keep input documents and reports within approved access controls; reports intentionally omit the full payload and signatures.

## Input and policy rules

- The USTN must match the blueprint pattern `SGTX-{COUNTRY}-{YEAR}-{TRADER}-{SEQ}`; this is only a syntax check, not proof the USTN exists in SGTX.
- This first gate explicitly supports **W3C VC + TransferableRecords**. OpenAttestation v2 documents, W3C credentials without TransferableRecords status, and other formats are outside this first run and must be handled by a separately tested format-specific policy—not silently treated as verified.
- If `validFrom`/`issuanceDate` or `validUntil`/`expirationDate` is present, its date must parse and the credential must be currently valid. This temporal check does not substitute for issuer or legal review.
- `issuer` must resolve to a DID in `TRUSTVC_TRUSTED_ISSUER_DIDS`. A resolvable DID alone is not proof that the issuer is authorized to issue the relevant eBL.
- The document's `credentialStatus.tokenRegistry` and `credentialStatus.tokenNetwork.chainId` must match independently configured expected values.
- The RPC endpoint's `eth_chainId` must match the expected chain ID before the SDK is invoked.
- At least one `DOCUMENT_INTEGRITY` fragment must be `VALID`; an `ISSUER_IDENTITY` fragment must be `VALID`; the `TransferableRecords` `DOCUMENT_STATUS` fragment must be `VALID`; and any `INVALID` or `ERROR` fragment blocks acceptance. `SKIPPED` is never counted as `VALID` for a required check.
- No output from this PoC authorizes movement of goods, payment, title transfer, or other execution.

## Required follow-on work before SGTX integration

1. Agree an authorized test eBL and format with the issuer/TradeTrust team.
2. Confirm the exact network, registry deployment, SDK version and document/credential status shape.
3. Implement and test version-specific read-only Title Escrow/registry reads for current `holder` and `beneficiary`/owner. Do not infer those roles from token existence.
4. Add a trusted SGTX `USTN` lookup and an isolated repository service; never declare reconciliation `MATCHED` just because the supplied string has valid syntax.
5. Integrate observations into the existing SGTX reconciliation control plane and append an immutable Loom event through the established service—do not add a parallel or mutable canonical state.
6. Only after independent review, consider guarded transfer/surrender initiation; do not add write functions to this PoC.

## SGTX invariants

- USTN remains the canonical SGTX trade/shipment namespace. External document IDs, token IDs, registry addresses and transaction hashes are related external references, not replacements for USTN.
- Multiple documents, versions, shipments, amendments and replacements may relate to one trade. Preserve version/supersession links; never delete or silently overwrite history.
- Keep `holder` separate from `beneficiary`/owner. Their control/rights meanings are registry-specific and must be confirmed from the applicable implementation.
- Keep evidence integrity separate from source authority and legal effect.
- The current PoC has no authority to update canonical trade state, Governor policy, payment state, customs state, or cargo release.

## Official references reviewed

- TrustVC SDK: <https://github.com/TrustVC/trustvc>
- TrustVC Getting Started: <https://github.com/TrustVC/TrustVC-Documentation/blob/main/docs/getting-started.md>
- SGTX TradeTrust Integration Mandate v1.0 (internal working brief).
