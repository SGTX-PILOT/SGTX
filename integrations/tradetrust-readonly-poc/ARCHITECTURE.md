# Read-only proof-of-concept flow

```mermaid
flowchart TD
  A[Authorized test eBL supplied by issuer] --> B[Validate envelope and USTN syntax]
  B --> C[Issuer DID, registry address, chain ID and status allowlists]
  C -->|Preflight fails| X[Reject input; no SDK call]
  C --> D[Read-only RPC eth_chainId check]
  D -->|Wrong or unavailable network| Y[Unresolved; no SDK call]
  D --> E[TrustVC verifyDocument]
  E --> F[Require valid integrity fragment]
  F --> G[Require valid issuer identity and allowlist]
  G --> H[Require valid TransferableRecords registry-presence fragment]
  H --> I[Emit sanitized verification observation]
  I --> J[USTN existence: NOT_CHECKED]
  I --> K[Holder/beneficiary: NOT_CHECKED]
  J --> L[Reconciliation: UNRESOLVED]
  K --> L
  L --> M[Release authorization: NOT_GRANTED]
```

A successful v0.1 result means the supplied W3C VC passed configured integrity, issuer-resolution and TransferableRecords checks on the configured test network and its issuer was on the separately configured allowlist. It does **not** prove that the USTN exists in SGTX, establish current legal holder/beneficiary state, establish legal effect, or authorize release of cargo.
