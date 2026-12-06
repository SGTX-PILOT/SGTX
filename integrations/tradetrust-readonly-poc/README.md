# SGTX–TradeTrust Read-Only Verification PoC (v0.1)

**Status:** isolated non-production preparation package. Not production-ready. It does not mint, transfer, surrender, burn, sign, or authorize release of any document or cargo.

## Purpose

Exercise the first SGTX technical gate: validate a supplied USTN's syntax; verify an externally issued W3C Verifiable Credential that represents a transferable record with the maintained `@trustvc/trustvc` SDK; check the issuer against an explicit test allowlist; verify the declared Token Registry and chain against independently configured expectations; and emit a sanitized report.

The current version supports **W3C VC + `credentialStatus.type = "TransferableRecords"`** only. OpenAttestation v2 and other formats need their own tested policy and are not silently accepted by this first gate.

## Strict result boundaries

TrustVC `verifyDocument()` returns verification fragments. The SDK's TransferableRecords verifier checks whether the token is minted on the registry specified by the document using the configured provider; that is **not** by itself proof of current holder/beneficiary state. This PoC does not query Title Escrow for those roles and does not connect to SGTX's canonical USTN lookup/reconciliation control plane.

Every report therefore states:
- SGTX USTN existence: `NOT_CHECKED`
- current holder and beneficiary/owner: `NOT_CHECKED`
- legal effect: `NOT_DETERMINED`
- customs and bank settlement: `NOT_CHECKED`
- reconciliation: `UNRESOLVED`
- cargo release: `NOT_GRANTED`

It never calls a transaction method, uses a signer, or authorizes execution.

## Requirements

- Node.js 20 or later.
- An authorized issuer-provided test W3C VC transferable-record document.
- Correct approved testnet RPC URL, expected chain ID, expected Token Registry address, and an explicit allowlist of issuer DIDs.
- No production credentials, production RPC target, production registry, live signing keys, or real customer documents.

## Run tests

```bash
npm test
```

Unit tests use Node's built-in test runner and do not need a chain or SDK installation.

## Run the read-only verification CLI

1. Copy `.env.example` to `.env` and fill it only with values confirmed for the authorized test environment. The CLI loads `.env` from the working directory; actual shell environment variables take precedence. Do not commit `.env`.
2. Install the pinned SDK: `npm install`.
3. Create an envelope using the exact issuer-provided signed document:

```json
{
  "ustn": "SGTX-EG-26-F3A-1",
  "documentFormat": "W3C_VC",
  "document": { "REPLACE_WITH": "complete issuer-provided signed credential" }
}
```

This is a shape illustration only, **not a valid signed eBL**. Run:

```bash
npm run verify -- --input ./path/to/test-envelope.json --out ./verification.report.json
```

The report omits the full document payload and signature material. Keep source documents and reports within approved access controls.

## Policy

- USTN must match `SGTX-{COUNTRY}-{YEAR}-{TRADER}-{SEQ}`; this validates syntax only and does not prove existence in SGTX.
- `issuer` must be in `TRUSTVC_TRUSTED_ISSUER_DIDS`; successful DID resolution alone is not proof of issuer authority.
- `credentialStatus.tokenRegistry` and `credentialStatus.tokenNetwork.chainId` must match independently configured values.
- The RPC endpoint's `eth_chainId` must match the expected chain before TrustVC runs.
- If `validFrom`/`issuanceDate` or `validUntil`/`expirationDate` is present, dates must parse and the document must be currently valid.
- At least one `DOCUMENT_INTEGRITY` fragment, an `ISSUER_IDENTITY` fragment, and the `TransferableRecords` `DOCUMENT_STATUS` fragment must be `VALID`. Any `INVALID` or `ERROR` fragment blocks acceptance. `SKIPPED` is never treated as `VALID` for a required check.
- No output authorizes title transfer, payment, customs clearance, or cargo release.

## Next gates

1. Confirm the authorized test document, format, issuer, chain and registry deployment.
2. Run the SDK verification against that document in the approved test environment.
3. Add a separately reviewed version-specific *read-only* Title Escrow reader for current holder and beneficiary/owner state.
4. Add authenticated SGTX USTN lookup and reconcile using existing canonical controls.
5. Append observations through the existing Loom/event mechanism after service review; do not create parallel mutable canonical state.
6. Keep all write operations out of this PoC. Any later production change requires separate authorization and security review.

## SGTX invariants

USTN stays SGTX's canonical trade/shipment namespace. External document IDs, token IDs, registry addresses, chain IDs and transaction hashes are distinct identifiers stored as explicit relationships—not aliases for USTN. A trade may relate to multiple documents, versions, shipments and amendments. Supersession and revocation are events, not deletion. Evidence integrity is separate from source authority and legal effect.

## References

- TrustVC SDK: https://github.com/TrustVC/trustvc
- TrustVC Getting Started: https://github.com/TrustVC/TrustVC-Documentation/blob/main/docs/getting-started.md
- SGTX TradeTrust Integration Mandate v1.0 (internal working brief).
