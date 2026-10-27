# Preparation status — 27 October 2026

## Completed

- Reviewed SGTX repository `SGTX-PILOT/SGTX` on `main` for current Trade/Document data model and test conventions.
- Reviewed maintained TrustVC SDK source and pinned `@trustvc/trustvc` to `2.15.4` for this isolated PoC.
- Built a standalone read-only CLI and policy wrapper for W3C VC TransferableRecords documents.
- Added USTN syntax validation, explicit issuer allowlist, expected registry address/chain checks, independent RPC `eth_chainId` check, and temporal validity checks when date claims are present.
- Added strict verification-fragment policy and sanitized JSON output with explicit SGTX state boundaries.
- Added unit tests for policy outcomes, wrong issuer/registry/network, skipped and failed fragments, temporal validity, missing configuration, and RPC chain checks.
- Local unit suite: **15 passed, 0 failed**; all .mjs files pass Node syntax checks.

## Not yet completed (not claimed)

- SDK dependency installation timed out in this preparation environment. The SDK-backed CLI has not been installed/built or exercised against a live testnet.
- No issuer-authorized test eBL was supplied, and no test registry address or issuer allowlist was independently confirmed. The sample JSON is a shape illustration, not a valid eBL.
- No read-only Title Escrow call for current holder/beneficiary is implemented.
- No SGTX database, production API, Governor, OPA, WasmEdge, Loom, NATS, production signing key or production service was touched.
- No production schema, endpoint or existing workflow was modified by this PoC.

## Decision

Run a live verification trial only after an authorized test document and exact test network, registry deployment and trusted issuer identity are confirmed. Next implement a read-only holder/beneficiary state reader, then authenticated SGTX USTN lookup/reconciliation. Keep production integration read-only until separate security review and authorization.
