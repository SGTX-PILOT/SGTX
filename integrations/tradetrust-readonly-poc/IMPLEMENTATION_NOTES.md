# Internal implementation notes — SGTX / TradeTrust

## Repository observations

The SGTX `Trade` model already uses `ustn` as a unique canonical trade identifier. The current `Document` model stores lightweight metadata including `tradeId`, type/title/status, `hashSha256`, and `verifiedAt`; it does not model the full external TradeTrust document lifecycle, registry, token, current holder or beneficiary/owner. This PoC is isolated and does not add production schema fields or route handlers.

## Evidence lifecycle

1. Receive an issuer-supplied test document in a controlled local file.
2. Validate envelope, W3C format, issuer allowlist, TransferableRecords status, registry address and chain ID.
3. Call JSON-RPC `eth_chainId` and require an exact match with the independently configured chain ID.
4. Invoke TrustVC `verifyDocument(document, { rpcProviderUrl })` in read-only mode.
5. Require valid document integrity, valid issuer identity and a valid `TransferableRecords` document-status fragment. Any `INVALID` or `ERROR` fragment blocks acceptance. `SKIPPED` is never counted as success for a required check.
6. Emit a sanitized observation report. Do not write canonical state or authorize execution.
7. In a later phase, read current registry/Title Escrow role state through a separately reviewed version-specific adapter, then reconcile with authoritative SGTX trade and contract state.

## Proposed persistence model (not implemented)

Prefer a separate external-document relationship record rather than overloading USTN or assuming one document per shipment. Candidate fields, subject to schema review:

- internal primary key, tradeId/USTN relation and optional existing SGTX Document relation;
- provider (TRADETRUST), document format/version;
- external document ID, exact token ID, raw document hash, document version and supersedes/superseded-by links;
- exact Token Registry address, chain/network, transaction hashes and event references as separate fields;
- issuer DID plus validated evidence mapping the issuer to an authorized issuer/carrier GTID, where available;
- verification observation timestamp, SDK/verifier version, check results and append-only observation history.

Do not assert that token ID is universally a Merkle root, document hash, USTN, GTID, wallet address or issuer identity. Preserve each identifier in its native namespace and connect them through explicit relationships.

## Holder/beneficiary and authority boundary

Keep holder and beneficiary/owner as independent external role observations. Resolve GTID associations only with validated identity-binding evidence; do not map wallet address or DID to GTID by string similarity. Neither role, nor registry presence alone, authorizes cargo release. Any release decision must continue through the existing SGTX Governor, OPA, WasmEdge, required human authorization, cryptographic signature and Loom path, using applicable contract, financing, customs, logistics and legal state.

## Implementation gates

- **Gate A — Inputs:** authorized test document/format, issuer DID, testnet and registry deployment independently confirmed.
- **Gate B — SDK verification:** pinned dependency install/build and live test-network verification pass against the authorized fixture. This preparation environment's npm install timed out, so no live SDK run is claimed.
- **Gate C — Registry roles:** version-specific read-only reader verifies current holder and beneficiary/owner, with stale RPC, reorg/finality and wrong-network tests. No signer/write methods.
- **Gate D — SGTX reconciliation:** authenticated USTN lookup, tenant/authorization checks, canonical state comparison and immutable Loom evidence integrated through existing services. Document-only results must not be labelled MATCHED.
- **Gate E — controlled pilot:** security review and explicit sign-off. Issuance, transfer, rejection, return/surrender and burn remain out of scope.

## Sources

- SGTX private repository `SGTX-PILOT/SGTX`, current `main` branch; inspect `Trade.ustn`, `Document` and `Activity` models before future persistence changes.
- TrustVC maintained SDK `TrustVC/trustvc`; `verifyDocument()` returns verification fragments and the TransferableRecords verifier checks registry mint presence via the configured provider.
- SDK pinned in this isolated package: `@trustvc/trustvc@2.15.4`, subject to confirmation against the approved lockfile/runtime before use.
