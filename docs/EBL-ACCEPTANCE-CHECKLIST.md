# SGTX eBL Acceptance Checklist

**STATUS: `EBL_ACCEPTANCE = BLOCKED`**

> COO Mandate — Issuer-Authorized eBL Test Acceptance Checklist
> Owner: SGTX Platform Governance · Scope: SGTX–TradeTrust integration
> Gates whether SGTX may accept an eBL as verified trade-document evidence. Every
> gated item below is **BLOCKED** until an issuer-authorized eBL fixture exists.

---

## 1. Purpose & Scope

This checklist defines the acceptance criteria for treating an **electronic Bill of
Lading (eBL)** as verified evidence within SGTX. It is distinct from — and strictly
stronger than — the existing **generic TrustVC SDK integration** smoke test, which
uses a `PromissoryNote` fixture and proves only that the SDK's `verifyDocument()`
pipeline runs. SDK integration success does **NOT** constitute eBL acceptance.
Until all eleven gated items below move from `BLOCKED` to `PASS`, SGTX MUST treat
eBL acceptance as `BLOCKED` and MUST NOT assert eBL verification, title, customs
clearance, payment settlement, or cargo-release authority on the basis of SDK
integration alone.

---

## 2. Summary Table — Gated Requirements

All items are `BLOCKED` pending the issuer-authorized eBL fixture described in
§5 ("Required operator action to unblock").

| # | Requirement | Why it matters | Evidence needed | Status |
|---|-------------|----------------|-----------------|--------|
| 1 | Real, issuer-authorized signed eBL test document | Without a genuine eBL fixture, no eBL-specific acceptance claim is possible | Signed W3C VC eBL fixture authorized by a real issuer (carrier/bank/eBL platform) | BLOCKED |
| 2 | Issuer identity & trust-chain validation | Prevents acceptance of eBLs from untrusted or spoofed issuers | DID resolution + trusted-issuer-list match + trust-chain proof | BLOCKED |
| 3 | Signature & document-integrity verification | Proves the document was not tampered with and is issuer-authentic | Cryptographic signature valid against issuer's published public key; document hash matches | BLOCKED |
| 4 | Document type & credential-context validation | A PromissoryNote context is not an eBL context; type conflation invalidates acceptance | `credentialSubject.type` ∈ {DCSA eBL, Bolero eBL, TradeTrust BillOfLading}; correct JSON-LD `@context` | BLOCKED |
| 5 | Token Registry & external identifier verification | Tokenized eBLs must resolve on-chain to a real, expected registry | Token registry address validated; registry record resolves to the eBL | BLOCKED |
| 6 | External ID & token ID mapped to SGTX USTN without conflation | Conflation (external ID = USTN = token ID) corrupts SGTX canonical state | Mapping table proving `external_id ≠ USTN ≠ token_id`, each in its own namespace | BLOCKED |
| 7 | Holder / beneficiary distinctions maintained | Role conflation causes title and payment errors | Distinct, correctly-typed holder, beneficiary, consignee, notify-party fields | BLOCKED |
| 8 | Issuer / carrier / bank / customs / logistics authority boundaries respected | No party may gain capability outside its authority | Per-party capability matrix with no boundary violation | BLOCKED |
| 9 | State reconciliation & unresolved-conflict handling | Silent resolution of state conflict masks fraud | eBL state (issued/endorsed/surrendered/released) reconciles with SGTX state; conflicts surface as `UNRESOLVED` | BLOCKED |
| 10 | Loom evidence preservation | Verification events must be tamper-evidently auditable | Loom evidence-chain entries with cryptographic hashes for each verification event | BLOCKED |
| 11 | No implication that crypto verification establishes title/customs/payment/release | Cryptographic verification proves integrity + authenticity ONLY, not legal effect | Explicit attestation that crypto verification ≠ title/customs/payment/release | BLOCKED |

---

## 3. Gated Item Detail

Each gated item below uses `[ ]` for "not yet satisfied." A box may only become
`[x]` once the listed evidence is produced, reviewed, and recorded in the Loom
evidence chain (item 10).

### 3.1 Real, issuer-authorized signed eBL test document
- [ ] **Requirement:** A genuine electronic Bill of Lading signed test fixture,
  authorized by a real eBL issuer (a carrier, a bank operating an eBL platform,
  or an established eBL platform such as DCSA-aligned / Bolero / TradeTrust
  BillOfLading issuer). It must NOT be a PromissoryNote, NOT fabricated, and NOT
  a relabeled existing fixture.
- **Why it matters:** Every downstream check (issuer trust, signature, context,
  roles, state) depends on the document actually being an eBL. A non-eBL
  fixture cannot exercise eBL-specific acceptance paths.
- **Evidence needed:** Signed W3C Verifiable Credential whose
  `credentialSubject.type` is an eBL type and whose issuer is a real eBL-issuing
  entity; fixture path + issuer authorization statement.
- **Status: BLOCKED** — no authorized eBL fixture exists in the TrustVC SDK
  distribution or in SGTX test assets.

### 3.2 Issuer identity and trust-chain validation
- [ ] **Requirement:** The eBL issuer MUST resolve via DID (e.g.
  `did:web:...`) and MUST appear on the SGTX trusted-issuer list. The issuer's
  full trust chain (DID document → verification method → public key → registry
  of record) MUST verify end-to-end.
- **Why it matters:** A signed document from an untrusted or spoofed issuer is
  cryptographically valid but operationally untrustworthy.
- **Evidence needed:** DID resolution output, trusted-issuer-list match record,
  and a verified trust-chain proof (key lineage + registry attestation).
- **Status: BLOCKED**

### 3.3 Signature and document-integrity verification
- [ ] **Requirement:** The eBL's cryptographic proof MUST verify against the
  issuer's published public key, and the document hash MUST match the signed
  payload. Tampering MUST produce `DOCUMENT_INTEGRITY = INVALID`.
- **Why it matters:** Integrity failure means the document was altered after
  signing; signature failure means the signer cannot be authenticated.
- **Evidence needed:** SDK `verifyDocument()` fragment report with
  `EcdsaW3CSignatureIntegrity = VALID`, `DocumentIntegrity = VALID`, and a
  negative-control tamper test proving rejection.
- **Status: BLOCKED**

### 3.4 Document type and credential-context validation
- [ ] **Requirement:** The document MUST be a recognized eBL type — e.g. DCSA
  eBL, Bolero eBL, or TradeTrust `BillOfLading` / `BillOfLadingCarrier` — with
  the matching JSON-LD `@context` (a BillOfLading context, NOT
  `https://trustvc.io/context/promissory-note.json`). The
  `renderMethod.templateName` MUST reflect an eBL template, not `PROMISSORY_NOTE`.
- **Why it matters:** Document type determines which fields, roles, and legal
  semantics apply. A PromissoryNote context applied to an eBL claim is a
  category error.
- **Evidence needed:** Context-URL allowlist match, `credentialSubject.type`
  check, and `renderMethod.templateName` check; mismatch MUST be rejected.
- **Status: BLOCKED**

### 3.5 Token Registry and external identifier verification
- [ ] **Requirement:** If the eBL is tokenized, the token registry address
  declared in the document MUST match the SGTX-expected registry (e.g.
  `0x0961d9C2dA9a7105fDFC9DC4ec45951C024F88B0` on chain 137, or the configured
  production registry), and the registry record MUST resolve to the eBL's token
  ID. Caller-supplied RPC URLs and registry addresses MUST be ignored in favor
  of server-side pinned values.
- **Why it matters:** A wrong-chain or wrong-registry token is either a
  different document or a forgery.
- **Evidence needed:** Server-side preflight result (chain id, registry
  address), on-chain token-registry lookup resolving to the eBL.
- **Status: BLOCKED**

### 3.6 External document ID and token ID mapped to SGTX USTN without conflation
- [ ] **Requirement:** The eBL's external document ID and its token ID MUST be
  mapped into the SGTX USTN namespace (`SGTX-{BUYER6}-{SELLER6}-{TS}-{RND8}`)
  as cross-references — they MUST NOT be treated as equal to the USTN or to
  each other. Explicit invariant: `external_id ≠ USTN`, `token_id ≠ USTN`,
  `external_id ≠ token_id`.
- **Why it matters:** Conflating these identifiers corrupts SGTX canonical
  state, breaks reconciliation, and can mask duplicate or fraudulent documents.
- **Evidence needed:** Mapping record in SGTX state with three distinct fields
  and an invariant assertion proving non-equality.
- **Status: BLOCKED**

### 3.7 Holder and beneficiary distinctions maintained
- [ ] **Requirement:** The eBL roles — holder, beneficiary, consignee,
  notify-party — MUST be populated as distinct, correctly-typed parties where
  the eBL schema requires them, and MUST NOT be collapsed into a single
  "owner" field.
- **Why it matters:** Role conflation produces wrong title holders, wrong
  payment beneficiaries, and wrong delivery instructions.
- **Evidence needed:** Per-role field population with type checks; negative
  test proving role conflation is rejected.
- **Status: BLOCKED**

### 3.8 Issuer, carrier, bank, customs, and logistics authority boundaries respected
- [ ] **Requirement:** Each party's capability set MUST stay within its authority
  boundary. The issuer signs; the carrier transports and may endorse; the bank
  may hold for financing; customs clears; the logistics authority releases cargo.
  No party may gain a capability outside its boundary (e.g. a carrier must not
  gain payment-settlement authority; a bank must not gain cargo-release authority).
- **Why it matters:** Boundary violation grants unauthorized capability and
  creates legal and operational exposure.
- **Evidence needed:** Per-party capability matrix (party × capability) with
  boundary assertions; Governor policy evaluation showing no over-grant.
- **Status: BLOCKED**

### 3.9 State reconciliation and unresolved-conflict handling
- [ ] **Requirement:** The eBL lifecycle state (issued → endorsed →
  surrendered → released) MUST reconcile with the SGTX transaction state. Any
  mismatch MUST surface as `UNRESOLVED` — NEVER silently resolved to either
  side.
- **Why it matters:** Silent resolution masks fraud, double-release, and
  double-financing.
- **Evidence needed:** Reconciliation report with per-field state comparison;
  at least one negative test demonstrating an unresolved conflict is reported
  as `UNRESOLVED`, not auto-corrected.
- **Status: BLOCKED**

### 3.10 Loom evidence preservation
- [ ] **Requirement:** Every eBL verification event (submission, issuer
  resolution, signature check, integrity check, registry lookup, role
  validation, reconciliation, release decision) MUST be appended to the Loom
  evidence chain with a tamper-evident hash linked to the prior entry.
- **Why it matters:** Without tamper-evident evidence, verification claims
  cannot be audited after the fact.
- **Evidence needed:** Loom chain entries for each event, hash linkage proof,
  and a tamper-detection test proving chain breakage is detectable.
- **Status: BLOCKED**

### 3.11 No implication that cryptographic verification establishes title, customs clearance, payment settlement, or cargo release
- [ ] **Requirement:** Cryptographic verification of the eBL proves **ONLY**
  document integrity and issuer authenticity. It does NOT establish title
  transfer, customs clearance, payment settlement, or cargo-release authority.
  Each requires its own authoritative process (title: endorsement chain +
  registry; customs: customs authority decision; payment: PSP / financing
  settlement; cargo release: carrier + logistics authority).
- **Why it matters:** Over-claiming from cryptographic proof creates false
  legal and operational entitlements — the most dangerous failure mode in
  trade-document automation.
- **Evidence needed:** Explicit attestation in the verification report that
  `execution.releaseAuthorized = false`, `execution.transactionsSent = false`,
  and `stateBoundaries.* = NOT_CHECKED` until the respective authoritative
  processes have independently run.
- **Status: BLOCKED**

---

## 4. Why the current PromissoryNote fixture does NOT satisfy eBL acceptance

The TrustVC SDK (`@trustvc/trustvc@2.15.4`) ships exactly one signed W3C
transferable-record fixture in
`node_modules/@trustvc/trustvc/dist/esm/__tests__/fixtures/`:
`pol-w3c-transferable-record-minted.json`. This fixture is a **PromissoryNote**,
not an electronic Bill of Lading:

- **Document type:** `credentialSubject.type = ["PromissoryNote"]` — a financial instrument, not a transport document.
- **Credential context:** `@context` includes `https://trustvc.io/context/promissory-note.json` — a PromissoryNote JSON-LD context, not a BillOfLading context.
- **Render template:** `renderMethod.templateName = "PROMISSORY_NOTE"` — a PromissoryNote layout, not an eBL layout.
- **Roles:** The fixture carries PromissoryNote roles (maker, payee) — there are no carrier, consignee, notify-party, or vessel/voyage/port fields that an eBL requires.
- **Legal weight:** A PromissoryNote is a promise to pay; an eBL is a transport document of title. They share a W3C VC envelope but differ in credential subject, context, roles, fields, and legal effect.

The `@trustvc/w3c-context` package DOES ship JSON-LD context definitions for `BillOfLading` and `BillOfLadingCarrier` (fields: `blNumber`, `scac`, `vessel`, `voyageNo`, `portOfLoading`, `portOfDischarge`, `carrierName`). This proves the SDK **supports** eBL credentials at the schema level — but **no signed test fixture exists** for them in the SDK distribution.

Therefore the existing PromissoryNote fixture is legitimate evidence of **generic SDK integration** (the `verifyDocument()` pipeline runs, signatures validate, tampering is rejected) but is **NOT evidence of eBL acceptance**. Acceptance requires an actual eBL document — with eBL type, context, roles, and legal semantics — none of which the PromissoryNote fixture provides.

---

## 5. Required operator action to unblock

To move any gated item from `BLOCKED` to `PASS`, the operator (COO-authorized
SGTX platform governance) MUST obtain and authorize a real eBL test document
from a party that genuinely issues eBLs. Acceptable sources include:

- A **carrier** (shipping line) operating a DCSA-aligned eBL platform.
- A **bank** operating an eBL / trade-finance platform (e.g. Bolero, eTradeConnect).
- A **recognized eBL platform** (eTradeConnect, CargoX, WaveBL, Bolero, edoxOnline)
  that can issue a signed test eBL authorized for SGTX acceptance testing.

The operator MUST:

1. Procure an issuer-authorized signed eBL test fixture (W3C VC, eBL
   `credentialSubject.type`, eBL `@context`).
2. Record the issuer authorization (issuer name, DID, authorization scope) in
   the SGTX trusted-issuer list.
3. Run the full eleven-item checklist against that fixture.
4. Record all evidence in the Loom evidence chain (item 10).
5. Re-issue this checklist with the affected items marked `[x] PASS` and a
   signed operator attestation.

Until that operator action completes, `EBL_ACCEPTANCE` remains `BLOCKED`.

---

## 6. Closing statement

`EBL_ACCEPTANCE = BLOCKED` — no authorized eBL fixture exists. Cryptographic SDK
integration (PromissoryNote) is verified but is NOT eBL acceptance.
