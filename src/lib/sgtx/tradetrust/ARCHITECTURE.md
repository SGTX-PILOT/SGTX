# Read-only proof-of-concept flow

```mermaid
flowchart TD
  A[Authorized test eBL supplied by issuer] --> B[Local envelope and USTN syntax validation]
  B --> C[Issuer DID, registry address, chain ID and credential status allowlists]
  C -->|Preflight fails| X[Reject input; do not call SDK]
  C --> D[Read-only RPC eth_chainId check]
  D -->|Wrong or unavailable network| Y[Unresolved; do not call SDK]
  D --> E[TrustVC verifyDocument]
  E --> F[Require valid document integrity]
  F --> G[Require valid issuer identity and trusted issuer allowlist]
  G --> H[Require valid TransferableRecords registry-presence fragment]
  H --> I[Emit sanitized verification observation]
  I --> J[USTN existence: NOT_CHECKED]
  I --> K[Holder/beneficiary: NOT_CHECKED]
  J --> L[Reconciliation: UNRESOLVED]
  K --> L
  L --> M[Release authorization: NOT_GRANTED]
```

## What a successful v0.1 result means

The supplied W3C VC passed the configured integrity, issuer-resolution and TransferableRecords checks on the configured test network, and its issuer was on the separately configured allowlist. It **does not** prove that the USTN exists in SGTX, establish current legal holder/beneficiary state, establish legal effect, or authorize release of the cargo.
