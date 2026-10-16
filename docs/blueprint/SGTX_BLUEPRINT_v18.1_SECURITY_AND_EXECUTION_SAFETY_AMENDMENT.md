# SGTX Blueprint v18.1 — Security, Governance, Signing & Execution-Safety Amendment

**Document ID:** SGTX-BP-V18.1-SECURITY-EXECUTION  
**Effective date:** 2026-10-17  
**Baseline reviewed:** `main`, commit `31d2e6d180869520bdd5d2b0cd0c1d8dca528744`  
**Status:** Normative remediation blueprint; implementation verification **PENDING**  
**Scope:** All API routes, server actions, workers, cron jobs, webhooks, message consumers, admin actions, and integration adapters capable of consequential state changes or external side effects.

> **Release decision: NO-GO for live consequential execution until the P0 controls and verification gates in this amendment pass and the evidence is independently reviewed.** This document is a specification, not a claim that code has been fixed or production certified.

## 1. Precedence and preserved architecture

The repository's implementation report refers to `upload/sgtx_v18.docx`, but that DOCX was not present in the tracked repository tree reviewed for this amendment. This file is a versioned GitHub-held amendment to v18.0, not a replacement for that source. Distribute it with the authoritative master blueprint in future controlled releases.

This amendment hardens the implementation without replacing SGTX's constitutional architecture. Preserve:
- Governor, OPA, WasmEdge constitutional engine, Loom evidence model, NATS event fabric, GTID and USTN.
- The canonical governed execution pipeline and human authorization where required.
- Non-custodial trade/payment boundaries; SGTX does not hold or pool trade funds.
- Directed trade workflow, not a public marketplace or counterparty-ranking engine.
- AI as advisory, constraining, explanatory, or escalation-only. AI cannot authorize execution; A5 remains forbidden.
- Jurisdictional supremacy and the Global Customs Gateway with distinct jurisdiction-specific adapters (Egypt CargoX/Nafeza; US CBP ACE as US-only; EU systems as applicable).
- Existing fee, dispute, obligation, and closure rules. No adapter or convenience endpoint may bypass canonical state and evidence predicates.

## 2. Mandatory consequential-action pipeline

Every protected state transition and external side effect must enforce this sequence:

1. API gateway: input/schema/size validation, rate controls, trusted proxy configuration.
2. Authentication: cryptographically validate session/token, issuer, audience, expiry, revocation, and required assurance.
3. Authorization: resolve actor from trusted identity context; validate tenant, resource, GTID/USTN, role, delegation, jurisdiction, and action authority. Never trust caller-supplied tenant/role/signer/approver IDs without authoritative binding.
4. Business invariants: validate persisted current state and allowed transition.
5. Governor: evaluate the exact action, actor/tenant, resource/state version, jurisdiction, and canonical payload digest.
6. OPA + verified WasmEdge: evaluate versioned policy and verified immutable module artifacts. Missing, stale, conflicting, timed-out, or unverifiable inputs deny or hold.
7. AI/compliance consultation: advisory only; cannot convert DENY to ALLOW, mint authorization, fabricate approval, or suppress rules.
8. Required human approval: verify identity, authority, independence/dual control, and approval over the same action and payload digest.
9. Cryptographic evidence: bind exact artifact bytes and decision envelope using approved signing/trust services.
10. Atomic transition: persist state change and transactional outbox event atomically; enforce idempotency and concurrency controls.
11. Loom: persist durable, independently verifiable evidence.
12. NATS/external execution: least-privilege identities, durable delivery, idempotent consumers, verified authorization.
13. Reconciliation: track actual external outcome; timeout means unknown, not accepted or settled.
14. Closure: require all existing canonical closure predicates. No UI, webhook, AI, admin shortcut, or adapter may force closure.

If a route or worker cannot prove that this sequence is enforced, it is not approved for consequential execution.

## 3. P0 — release-blocking controls

### P0.1 Fail closed on Governor errors
**Observed concern:** `src/app/api/sgtx/contract/sign/route.ts` contains a Governor error path labelled “fail-safe ALLOW.”  
**Requirement:** Timeout, import/runtime failure, thrown exception, malformed or missing decision, stale policy, or unknown verdict must deny/hold. No signature, protected write, success evidence, event publication, or external side effect may occur. Retries must be bounded and must obtain a fresh valid decision.  
**Acceptance:** Fault-injection test proves each failure mode returns non-success and produces zero consequential side effects.

### P0.2 Replace placeholder contract signing
**Observed concern:** the signing route derives `signatureValue` using SHA-256 input containing the literal `SGTX-PASSKEY`; this does not prove the identified signer signed the contract bytes.  
**Requirement:**
- Freeze/canonicalize the exact contract version and compute a digest over the retained bytes.
- Bind signature to document digest, contract/version, USTN, tenant, verified signer identity/authority/role, intent/consent, nonce, timestamp, decision ID, and signature class.
- Use a maintained cryptographic implementation and approved signing provider/protected private key/hardware-backed credential as required. Never embed static signing secrets or simulate public-key verification using public metadata.
- Verify the signature over the same canonical bytes; validate trust chain, authority, validity/revocation, and timestamp where applicable.
- Enforce replay protection and idempotency. A prior record only counts if it matches the exact digest and authorized context.
- Treat STANDARD/AES/QES as labels until the relevant provider assurance and jurisdictional legal requirements are demonstrated. A hash is not by itself a legal digital signature.
**Acceptance:** Positive/negative vectors; modified-document, wrong signer/role/tenant, revoked/expired credential, stale version, and replay rejection; provider trace and legal review.

### P0.3 Verify actual WasmEdge module artifacts
**Observed concern:** `src/lib/sgtx/governor/wasm-modules.ts` describes Ed25519 verification as simulated and allows `multisigApproved === true` as an alternative to signature verification.  
**Requirement:**
- Compute digest locally from actual artifact bytes; never trust a caller-supplied hash, prefix, registry label, or stored value alone.
- Verify a real cryptographic signature over a domain-separated manifest binding module name/version, exact digest, build metadata, target/runtime, policy compatibility, and signer identity to a trusted root.
- Multisig means authenticated quorum of distinct authorized keyholders signing the same manifest digest/version/change request. A Boolean, UI state, or unsigned DB field is not proof.
- Define trusted key rotation, revocation, recovery, and separation of production signing authority from application credentials.
- Reject bad/missing signature, unknown/revoked key, duplicate/insufficient quorum, digest mismatch, unapproved version, or policy conflict. Activation must be atomic; failed upgrade leaves prior approved module active.
- Provide independent verification from stored bytes and trust roots.
**Acceptance:** Valid signature passes; one-byte mutation, wrong/revoked key, stale artifact, insufficient quorum and Boolean bypass all fail; cold-start reload re-verifies bytes.

### P0.4 Enforce authorization at every mutation boundary
Create a machine-readable inventory for every route, server action, worker, webhook, cron job, consumer, admin tool, internal RPC, and adapter. Record method/subject, sensitivity, authentication, tenant/resource model, capability/role, Governor action ID, approval requirements, idempotency strategy, side effects, owner, and tests.

Middleware exemptions must never make a consequential mutation authorized. Public routes must be genuinely non-mutating or independently authenticate provider/workload credentials and authorize every protected action. Internal jobs require workload identity and least privilege, not an unauthenticated URL or hard-coded fallback. Webhooks require provider signature verification, timestamp/replay protection, event deduplication, and scope checks. Break-glass access must be strongly authenticated, time-limited, scoped, independently approved where required, and audited; it cannot change constitutional invariants.

**Acceptance:** 100% mutation inventory; every mutation maps to Governor action and threat model; CI fails on unregistered mutations. Adversarial tests cover anonymous access, cross-tenant IDs, horizontal/vertical privilege escalation, revoked sessions, spoofed forwarded headers, replay, and public-route bypass.

### P0.5 Bind authorization to the exact action and payload
A reusable ALLOW flag is insufficient. The decision envelope must bind a unique decision/request ID; canonical action; actor, tenant, GTID, resource and USTN; current state/version; payload/document digest; jurisdiction; OPA policy version; verified Wasm module versions/digests; required approvers/evidence; verdict/conditions; issuance/expiry; and one-time replay nonce. Revalidate state at commit. Any relevant payload, amount, counterparty, contract, jurisdiction, authority, or policy change invalidates approval. Never reuse a decision for another action.

### P0.6 Atomicity, idempotency, concurrency
Enforce idempotency keys and durable uniqueness at the storage boundary. Use transactions, conditional state/version updates, and unique constraints to prevent duplicate signatures, releases, fees, customs submissions, settlement instructions, and transitions. Persist state and outbox event atomically; consumers use inbox/deduplication records. After crash/timeout, reconcile whether the action occurred before retrying. Conflicting transitions need deterministic outcomes and audit records.

### P0.7 Loom evidence is durable and independently verifiable
Define deterministic canonical serialization and a versioned record containing sequence/event ID, previous and current digest, tenant/actor, action/decision ID, GTID/USTN, timestamp source, payload digest, policy/module versions, approvals, external correlation IDs, and outcome. Restrict writes to append-only service identities; ordinary app identities cannot rewrite prior evidence. Provide independent chain verifier, periodic integrity checks, alerts, durable backups, tested restore, retention/access audit, key rotation and compromise recovery. Distinguish “recorded”, “externally anchored”, “independently verified”, and “recovery-tested”. Do not report demo counts/volume/uptime as measured production facts without dated evidence.

### P0.8 Secure NATS and external side effects
Use least-privilege workload identities and subject ACLs; TLS as applicable; separate test/production credentials. Configure durable delivery, explicit acknowledgements, bounded retries, dead-letter handling, replay protection, and alerts. Consumers verify schema/version, issuer, decision envelope, payload digest, and preconditions. Reconcile DB/outbox, broker acknowledgement, consumer result and external outcome. Publication is not execution/finality. Recovery must not forge success or bypass Governor.

### P0.9 Truthful customs/institutional states
The Global Customs Gateway remains an adapter architecture. Represent at least: `DRAFT`, `PREPARED`, `LOCALLY_VALIDATED`, `SUBMISSION_PENDING`, `SUBMITTED`, `ACKNOWLEDGED`, `ACCEPTED`, `REJECTED`, `OUTCOME_UNKNOWN`. Preserve authority response/reference, message version, payload digest, idempotency key, timestamps, retry and poll history. Local schema pass, HTTP success, queue publication or timeout is not authority acceptance. Reconcile uncertain outcomes before retrying to avoid duplicate legal filings. Sandbox responses must be labelled as simulated. Egypt CargoX/Nafeza, US ACE, and EU adapters remain jurisdiction-specific.

## 4. P1 — assurance and operations
- Maintain threat models for identity/tenancy, Governor, OPA/WASM, signing provider, DB, Loom, NATS, admin operations, customs, institutions and AI.
- Use managed secret delivery, least privilege, rotation and recovery runbooks; separate signing, encryption, API, webhook and session keys.
- Pin dependencies/runtime, generate SBOM, run dependency/secret/SAST/license scans, verify artifact provenance and protect CI credentials. General CI jobs must not have production signing keys.
- Correlate request, decision, GTID/USTN, outbox, NATS, provider and Loom IDs; redact secrets/sensitive payloads without losing forensic linkage.
- Test backup restore, evidence verification, RPO/RTO, key compromise/loss and reconciliation after restore.
- Enforce separation of deployment, policy approval, signing-key administration, production authorization and audit review.
- Minimize/protect personal, financial, identity, customs and commercial data; enforce retention, encryption and per-tenant segregation.
- The API route count alone is not a defect and does not justify a blind mass refactor. First inventory all mutation paths; consolidate only where duplicated invariants justify it and compatibility tests exist.

## 5. Required verification matrix

| Gate | Test/evidence | Pass condition |
|---|---|---|
| V1 Identity/tenancy | Anonymous, expired/revoked sessions, spoofed identity, cross-tenant IDs, privilege escalation | All denied without protected side effects |
| V2 Governor | Unavailable, timeout, exception, malformed/stale/unknown verdict | No mutation or external action |
| V3 Signatures | Valid/altered bytes, wrong signer, revoked key, wrong version, replay | Only exact authorized artifact accepted |
| V4 Wasm | Actual bytes, trusted signature, trust root, quorum | Untrusted artifact never activates |
| V5 Decision binding | Change payload, amount, tenant, role, state, jurisdiction or policy after approval | Old decision invalidated |
| V6 Atomicity | Crash around commit, duplicates, concurrency, outbox retry | No lost event, duplicate effect or false success |
| V7 Loom | Modify/delete/reorder/corrupt, restore backup, independent verify | Tampering detected; recovery proven |
| V8 NATS | Duplicate/replay/delay/poison message/consumer crash/dead letter | Idempotent and reconcilable |
| V9 Customs | Submit timeout, lost acknowledgement, duplicate retry, rejection, poll mismatch | No presumed acceptance or duplicate filing |
| V10 Jurisdiction/legal | Rule source/version, conflicts, unsupported country, signature class | Fail closed or escalate |
| V11 End-to-end | Intent → gateway → Governor → transition → evidence → event → authority → reconciliation → UI | State, evidence and UI agree; no false closure |
| V12 Release | Independent security review, rollback, open findings, accountable sign-off | No unresolved Critical/High; formal Go recorded |

A workflow config, code presence, lint pass, UI rendering, or a green unit test alone is not evidence of these gates. Record commit SHA, dependency/runtime, command, timestamp, result and artifacts. Run against isolated test databases and sandbox integrations.

## 6. Modes and release stops

- **DEMO:** synthetic/test data and simulated responses only; visibly labelled; no real signatures, legal filings, fund movement or irreversible effects.
- **SANDBOX:** sandbox credentials/counterparties and server-enforced endpoint restrictions only.
- **PRODUCTION:** enabled only after V1–V12 evidence is independently reviewed and formally approved. Caller-supplied environment flags or UI state cannot enable production. Missing/inconsistent configuration fails closed.

Block release for any fail-open authorization; simulated cryptography on consequential paths; unregistered mutation; tenant isolation defect; replayable/unbound approval; non-idempotent side effect; unverifiable audit persistence; false external-success state; unresolved Critical/High issue; or missing independent sign-off. Website availability and transaction-execution readiness must be reported separately.

## 7. Remediation plan

**Phase A — Contain P0:** gate live signing/irreversible actions relying on simulation; remove fail-open paths; secure public/exempt mutation routes; block unverified module activation; add regression tests.

**Phase B — Prove coverage:** generate complete route/worker/webhook/consumer/admin inventory; map each mutation to identity, tenant/resource, Governor action, approvals, invariants, idempotency, Loom event and side effects; fail CI on unregistered actions; test tenancy and fail-closed behavior.

**Phase C — Evidence/recovery:** implement real signing and module verification with approved key custody; atomic outbox and idempotent consumers; unknown external outcome states; independent Loom verification, restore exercises, dead-letter recovery and reconciliation. Execute V1–V12 and retain evidence tied to a commit.

**Phase D — Narrow pilot:** only after Phase A–C pass, use one jurisdiction, one trade workflow, vetted institutional participants and sandbox adapters first. Conduct controlled shadow mode before live consequential execution. Expand only after jurisdiction-specific legal, security and reconciliation gates.

## 8. What changes — and what remains invariant

**Must change:** fail-open handling; simulated contract/module cryptography on consequential paths; authorization coverage; decision-to-payload binding; missing atomicity/idempotency; unverifiable audit/recovery assumptions; misleading readiness claims; verification gaps.

**Must remain:** Governor, OPA, WasmEdge, Loom, NATS, GTID/USTN, non-custodial model, directed non-marketplace workflow, AI advisory-only boundary, jurisdiction supremacy, Global Customs Gateway and jurisdiction-specific integrations.

No blind route-wide rewrite is authorized by this amendment. Preserve workflow semantics and regional differences.

## 9. Governance and status semantics

- **Owner:** Platform Governance Authority; implementation owners include Security Engineering, Governor/Policy, Identity/Access, Signing/Trust, Data/Event Platform, Customs/Institutional Integration, QA and SRE.
- **Status definitions:** `REQUIRED` = normative; `IMPLEMENTED` = code merged; `TESTED` = passing executed tests with retained evidence; `VERIFIED` = independent evidence review; `RELEASE-APPROVED` = accountable formal Go decision. These states are not interchangeable.
- Every control maps to a change-control ledger entry, code commit/PR, tests, evidence artifact, owner and acceptance decision.
- Existing constitutional/L0 change rules remain in force, including existing multisig and notice requirements. This amendment does not claim to change L0.
- No retroactive certification: rerun evidence against the exact release commit.

## 10. Review observations and truthful status

Source files inspected in the baseline:
- `src/app/api/sgtx/contract/sign/route.ts`: Governor error path labelled fail-safe ALLOW; signing material includes literal `SGTX-PASSKEY`.
- `src/lib/sgtx/governor/wasm-modules.ts`: Ed25519 verification described as simulated; `multisigApproved === true` can substitute for signature verification.
- `src/lib/sgtx/governor/index.ts`: simulation markers require production suitability to be proven from executable behavior and tests.
- `src/middleware.ts`: extensive route-publicity/exception logic warrants complete mutation-coverage audit; this amendment does not assert every public route is exploitable.

These are source-review observations, not proof that a full test suite, penetration test, cryptographic conformance test or legal validation has run. No successful build or test run is asserted here.

**Blueprint:** v18.1 amendment authored.  
**Implementation:** P0 findings remain OPEN until code fixes and acceptance evidence are linked.  
**Live consequential execution:** **NOT APPROVED by this amendment.**

*End of SGTX Blueprint v18.1 Security and Execution-Safety Amendment.*
