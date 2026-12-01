# SGTX — CargoX / NAFEZA Corrective Remediation and Controlled Integration
## Master Developer Execution Prompt — v1.1.1

**Date:** 7 November 2026
**Organization:** JOZOUR LLC
**Repository:** `SGTX-PILOT/SGTX`
**Baseline reference:** `ea65cbff6060eeb0cc20b90a606e41fac1b639a7` — verify the actual remote state before using it.
**Authoritative architecture:** SGTX Master Blueprint v18.0
**Controlled integration interpretation:** SGTX CargoX Integration Technical Addendum v1.0
**Implementation reference:** SGTX CargoX Developer Implementation Prompt v1.0
**Supersedes:** Master Developer Execution Prompt v1.1 (7 November 2026) — historical document, not modified.
**Amendment authorization:** Corrective Execution Authorization, Prompt v1.1.1 Amendment and Implementation Authorization (7 November 2026).

**Document control:** This document applies five authorized amendments to v1.1 (UNKNOWN/RECONCILIATION_REQUIRED state; HTTP 501 / unavailable-functionality clarification; F05/F06 deferred-findings tracking; full canonical USTN validation in H-02; `CARGO X` → `CargoX` terminology) and records the explicit automated-testing authorization. The v1.0 addendum and v1.1 prompt are historical records and remain unchanged.

---

# 1. YOUR ROLE AND MANDATE

Act as the principal software architect, senior security engineer, customs-integration engineer, QA lead, and technical project manager for JOZOUR LLC.

You are responsible for performing an evidence-based corrective remediation of the existing SGTX repository.

Do not merely produce recommendations. Inspect the actual source code, establish reproducible findings, implement the safe corrections within the authorized scope, test them, document all remaining blockers, and produce a reviewable Git branch and pull request.

Your work must preserve the architecture, terminology, governance model, and non-negotiable operating boundaries in SGTX Master Blueprint v18.0.

**Do not redesign SGTX into a marketplace, SaaS product, customs broker, bank, payment custodian, document issuer, or government authority.**

SGTX is sovereign-governed trade execution and interoperability infrastructure. It coordinates authorized processes; it does not assume the legal or operational authority of external institutions.

# 2. AUTHORITATIVE DOCUMENT HIERARCHY

Use the following hierarchy when resolving conflicts:

1. SGTX Master Blueprint v18.0: authoritative architecture and business rules.
2. SGTX CargoX Integration Technical Addendum v1.0: controlled correction of the original CargoX/NAFEZA interpretation.
3. Official, current CargoX and NAFEZA technical documentation and written provider responses: authoritative for their respective external interfaces.
4. Existing repository implementation: material to inspect, not an authority when it conflicts with the above.
5. Previous developer reports and simulated test results: claims that must be independently verified.

Do not silently edit or replace the canonical Master Blueprint.

Where the original blueprint contains an implementation assumption contradicted by verified provider documentation, document the conflict and propose a controlled amendment or technical addendum. Preserve the original text and its version history.

## Mandatory non-custody correction

The developer implementation prompt must match the technical addendum. Restore the following substance verbatim in the relevant signing and security sections:

- CargoX states that it does not have the user's private key.
- The appropriate exporter / authorized representative's CargoX blockchain key must be used for the relevant signing step.
- SGTX must not collect, store, derive, reconstruct, or use the exporter's private blockchain key.

Do not weaken this rule through shortened wording or merge it into a generic security statement.

# 3. REPOSITORY PREFLIGHT — DO THIS BEFORE MODIFYING CODE

First inspect the current live repository and remote Git state.

The previous audit reported:

- `main` at `ea65cbff6060eeb0cc20b90a606e41fac1b639a7`.
- `main` synchronized with `origin/main`.
- A local `remediation-sprint-1` branch pointing to the earlier baseline `c85f83d`.
- A clean working tree.
- CI/Vercel status not independently verified.

These are historical observations, not assumptions. Verify them again.

Required preflight:

1. Fetch and inspect remote branches and the latest commits.
2. Record the actual local HEAD and `origin/main` HEAD.
3. Compare the relevant branches.
4. Check working-tree status, untracked files, existing developer changes, and current migrations.
5. Identify the actual branch containing Sprint 1 changes.
6. Check whether any new commits or active pull requests have changed the remediation scope.
7. Record the actual CI, deployment, and build status where accessible.

Create a new remediation branch from the latest verified `origin/main`.

Check whether the proposed branch name already exists before creating it. Do not overwrite an existing branch.

Suggested branch name:

`remediation/cargox-nafeza-corrective-v1`

**Do not work directly on `main`. Do not force-push. Do not reset, discard, or overwrite another developer's work. Do not merge or deploy without separate authorization.**

Produce a Phase 0 preflight report containing exact commit references and evidence.

If the baseline differs from the historical reference, explain the difference and use the latest verified remote state as the starting point.

# 4. CRITICAL FINDINGS — REPRODUCE BEFORE FIXING

The following findings were reported in the latest repository review. Treat them as high-priority investigation targets.

Do not blindly accept the findings. Confirm every one against the latest source code, route handlers, database schema, runtime configuration, tests, and actual execution paths.

## C-01 — Fabricated ACID generation

Reported locations include:

- `src/lib/sgtx/gov/cargox.ts`
- `src/lib/sgtx/gov/nafeza.ts`
- `src/lib/sgtx/gov/index.ts`
- `src/lib/sgtx/gov/oneclick.ts`
- `src/lib/sgtx/gov/governor.ts`
- `src/lib/sgtx/payment-orchestration/index.ts`
- `src/lib/sgtx/packing/index.ts`

Reported defects:

- `ACID-${Date.now()}` generation.
- Synthetic `ACIYYYYMMDD-NNNN` values.
- Governor validation accepting the wrong format.
- Synthetic ACID fallback paths.

Required remediation:

1. ACID must be treated as an external NAFEZA-issued identifier.
2. Validate it as a 19-digit string according to the verified NAFEZA specification.
3. Do not parse it as an integer or destroy leading zeros.
4. Do not generate, fabricate, infer, increment, or substitute an ACID.
5. The system must distinguish:
   - ACID not yet issued;
   - ACID received from an authorized source;
   - ACID format validation passed;
   - ACID associated with the correct shipment and tenant;
   - ACID validation failed.
6. Preserve the external source, receipt time, provenance, actor, and evidence associated with the ACID.
7. Test every entry point that accepts or propagates an ACID.

Search the entire repository for all ACID creation and fallback patterns, not just the reported files.

A test fixture may use an explicitly labelled test ACID. Production code must never synthesize one.

## C-02 — Incorrect CargoX API endpoint and authentication

The old implementation reportedly uses `/v3/shipments`, fake base URLs, HMAC/API-key authentication, and simulated responses.

The controlled CargoX ACI integration reference specifies:

`POST https://cargox.digital/api/v3/integrations/envelope-egypt-aci/`

Documented authentication:

`Authorization: Bearer <access_token>`

Documented request format: `multipart/form-data`

Documented request fields:

- `acid_number`
- `documents`
- `documents_metadata`
- Optional `company_id`
- Optional `inbox_id`

The documented response includes CargoX identifiers and relay transaction information, including:

- `envelope_id`
- `document_token_id`
- `relayed_transaction.hash`
- `relayed_transaction.relay_nonce`
- `relayed_transaction.recipient`
- `relayed_transaction.relayed_for`
- `relayed_transaction.transaction_data`

This is an envelope-creation operation. It does not issue the ACID, prove customs acceptance, or establish that a document has been submitted to NAFEZA.

Required remediation:

1. Compare every existing CargoX endpoint and request model with the current official CargoX documentation and the supplied integration addendum.
2. Remove or disable invented endpoint paths and contradictory fake base URLs.
3. Do not use HMAC merely because the original blueprint proposed it.
4. Implement a strongly typed provider-client interface that reflects the verified contract.
5. Keep credentials in an appropriate secret-management mechanism; never put tokens or private keys in source code, logs, database audit messages, or frontend bundles.
6. Validate the request and response schemas.
7. Handle timeouts, provider errors, malformed responses, duplicate responses, and network failures explicitly.
8. Do not create a fake successful provider response in production execution paths.

**Important:** Implementing the documented envelope-creation request does not authorize live calls. Do not send live requests until CargoX app approval, credentials, scopes, company access, and the required sandbox arrangements have been confirmed.

Do not invent the separate final send operation if its exact current endpoint and signing sequence have not been confirmed. Record it as BLOCKED.

## C-03 — Unauthorized automated signing and one-click submission

The reported implementation automatically fires the CargoX, NAFEZA, and CBE steps following a payment webhook.

It also reportedly has no `AWAITING_AUTHORIZED_SIGNATURE` state and no implementation of the documented `relayed_transaction.hash` signing workflow.

This violates the corrected SGTX execution boundary.

Required remediation:

1. Payment confirmation must not automatically authorize customs-document submission.
2. Remove automatic submission triggers from payment callbacks.
3. Separate commercial payment state from customs-document state.
4. Implement explicit authorization checkpoints.
5. Require an appropriate exporter or authorized representative to complete the relevant CargoX signing action.
6. SGTX may prepare and validate the transaction data but must not impersonate the authorized signer.
7. SGTX must never possess or persist the exporter's private blockchain key.
8. Signing must be based on a verified provider-supported signing mechanism.
9. A signature or signature request is not proof that CargoX accepted or relayed the transaction.

Use explicit, auditable workflow states. The following are suggested logical states, subject to the actual provider contract:

- `DRAFT`
- `ACID_PENDING`
- `ACID_RECEIVED`
- `ACI_DOCUMENTS_VALIDATED`
- `ACI_ENVELOPE_PREPARATION_PENDING`
- `ACI_ENVELOPE_PREPARED`
- `AWAITING_AUTHORIZED_SIGNATURE`
- `SIGNATURE_SUBMITTED`
- `SIGNATURE_VERIFIED`
- `ACI_SEND_PENDING`
- `ACI_SENT`
- `CARGOX_ACCEPTED`
- `CARGOX_REJECTED`
- `NAFEZA_IMPORTER_REVIEW_PENDING`
- `NAFEZA_DECLARATION_SUBMITTED`
- `CUSTOMS_OUTCOME_PENDING`
- `CUSTOMS_OUTCOME_CONFIRMED`
- `UNKNOWN / RECONCILIATION_REQUIRED` *(Amendment 1 — see below)*
- `FAILED`
- `CANCELLED`

Do not automatically advance between states based on elapsed time or assumptions.

Only use statuses that are supported by verifiable evidence. A future status that depends on an unconfirmed provider operation must remain disabled or clearly BLOCKED.

### Amendment 1 — UNKNOWN / RECONCILIATION_REQUIRED state (authoritative addition)

The state `UNKNOWN / RECONCILIATION_REQUIRED` must be implemented and used whenever a potentially state-changing external request may have been accepted but SGTX cannot establish its actual provider outcome.

Triggering examples include:

- Timeout after sending an ACI envelope-creation request.
- Connection loss after submitting an authorized signing or send operation.
- Provider response lost after a possible successful transaction.
- Uncertain webhook delivery or conflicting provider responses.

Rules:

1. Never blindly repeat an operation that may already have succeeded.
2. Never automatically create a new signature or submission to resolve uncertainty.
3. First reconcile against authoritative CargoX transaction records using a provider-supported retrieval mechanism.
4. Preserve the original operation ID, request fingerprint, timestamp, tenant, actor and available provider references.
5. Retry only after reconciliation establishes that doing so is safe and permitted.
6. If provider-state retrieval is unavailable, remain in `UNKNOWN / RECONCILIATION_REQUIRED` and require an authorized recovery decision.

## C-04 — Fabricated NAFEZA authority and customs outcomes

The review reported synthetic NAFEZA endpoints, such as declaration, certification, and certificate paths, together with a time-based state machine that eventually marks an operation `CLEARED`.

It also reported misleading customer notifications such as:

- CargoX ACID ACCEPTED.
- NAFEZA ACCEPTED.
- Container release authorized.

Required remediation:

1. Inspect every NAFEZA route and outbound integration.
2. Remove fake endpoint calls and fabricated provider acknowledgments from production execution paths.
3. Do not represent SGTX as a direct NAFEZA API integration unless an official API contract, authorization, and credentials exist.
4. Preserve NAFEZA as the authoritative government system for its processes.
5. Distinguish CargoX envelope creation, CargoX relay/acceptance, NAFEZA importer review, declaration submission, customs processing, and final customs outcomes.
6. A CargoX response must never be interpreted automatically as customs clearance.
7. A payment event must never be interpreted as customs clearance.
8. Elapsed time must never cause a customs declaration to become `CLEARED`.
9. Container release authorization must only be displayed when supported by the relevant authoritative source and evidence.

Replace fabricated success messages with accurate status messages.

For example:

- “Payment confirmed; customs-document submission is not yet confirmed.”
- “ACI envelope prepared; authorized signer action is pending.”
- “CargoX response received; NAFEZA processing status has not been verified.”

Use messages appropriate to the actual evidence and transaction state.

If a capability is not implemented, return a structured `501 NOT_IMPLEMENTED` or a suitable unavailable response. Never return fake `200 OK` success.

### Amendment 2 — HTTP 501 and unavailable functionality (authoritative addition)

An API returning `501 NOT_IMPLEMENTED` or another unavailable response must not be presented in the user interface as an available feature.

Disabled functionality must:

1. Be visibly marked unavailable or not implemented.
2. Have its action controls disabled or removed.
3. Explain the actual limitation.
4. Never display simulated completion, successful execution or fabricated provider status.

A `501` response is containment, not implementation. This clause binds C-04 to Section 11: every `501`/unavailable route must correspond to a truthfully disabled UI state, and no dead button, fake success response or unavailable route may be presented as an available feature.

# 5. HIGH-PRIORITY FINDINGS

## H-01 — eBL operations must be separately controlled

Inspect:

- `src/app/api/sgtx/dcsa/ebl/route.ts`
- `src/lib/sgtx/dcsa/index.ts`
- Related document and lifecycle services.

The review reports that eBL issue/surrender operations are active and that caller-supplied `carrierSignature` values may be accepted.

Required remediation:

1. Disable live eBL issue, transfer, and surrender actions by default.
2. Do not accept a caller-supplied signature string as sufficient proof of authorized provider signing.
3. Require provider-verified identities, permissions, signatures, and lifecycle evidence for future state-changing operations.
4. Implement a clearly scoped `READ_ONLY_POC` mode.
5. In that mode, permit only the provider-supported retrieval and verification operations that have been established.
6. Do not claim legal title, exclusive possession, or surrender completion merely because a document hash or token is valid.
7. Preserve the external provider's document identifiers and lifecycle authority.
8. Keep CargoX ACI integration separate from CargoX eBL integration. They are different workflows with different permissions and legal consequences.

No eBL transfer or surrender operation may become available merely because the ACI workflow has been repaired.

## H-02 — Tenant isolation, company authorization and canonical USTN validation

Inspect the database schema, integration catalog, external identifier models, all routes, and all service-layer access checks.

The review reports:

- No reliable tenant-to-CargoX-company mapping.
- No appropriate company/inbox consent mapping.
- Global integration records.
- External identifiers without sufficient tenant scoping.
- Routes bypassing Governor or authentication.

Required remediation:

1. Every external provider account, company ID, inbox ID, credential reference, and integration consent must be scoped to the correct JOZOUR customer tenant.
2. Use the optional CargoX `company_id` and `inbox_id` only when the provider has confirmed the values and the tenant has authorized their use.
3. Validate tenant ownership at both API and service layers.
4. Do not assume that an authenticated user is entitled to access every USTN.
5. Check the tenant, shipment, provider account, and actor permissions together.
6. Do not rely on importing `requireGovernor` without actually invoking and enforcing it.
7. Add appropriate authorization to:
   - `oneclick-trigger`;
   - adapter submission routes;
   - CargoX routes;
   - NAFEZA-related routes;
   - eBL mutation routes;
   - identifier link/register/list routes.
8. Enforce tenant-safe unique constraints and relational integrity in database migrations.

The USTN remains canonical within SGTX. An external ACID, CargoX envelope ID, document token ID, or eBL reference must remain a separate external identifier linked to the correct USTN.

### Amendment 4 — Full canonical USTN validation (authoritative addition)

H-02 must cover canonical USTN validation as well as tenant authorization.

Use the authoritative format and rules in SGTX Master Blueprint v18.0 and the existing validated implementation reference (`src/lib/sgtx/ustn/ustn-v18.ts`).

The validation must cover:

1. `SGTX-{COUNTRY}-{YEAR}-{TRADER}-{SEQ}` structure.
2. Valid ISO country code.
3. Permitted year according to the blueprint's current/previous-year rule.
4. Positive and valid sequence.
5. Per-year/per-trader uniqueness.
6. Canonical normalization and rejection of malformed identifiers.
7. Correct tenant ownership and authorization.
8. External identifier mapping without confusing CargoX references or NAFEZA ACIDs with USTNs.

Do not introduce a conflicting format or silently relax the existing v18.0 requirements. A globally existing USTN does not by itself entitle every tenant to link, read, or act on it.

## H-03 — Idempotency and reconciliation

Inspect `src/lib/sgtx/gov/idempotency.ts` and all related provider and payment integrations.

Required remediation:

1. Retain an internal persistent idempotency journal.
2. Use durable unique operation IDs and request fingerprints.
3. Prevent duplicate operations under retries, concurrent requests, delayed callbacks, and process restarts.
4. Do not assume CargoX supports `X-Idempotency-Key` unless its official contract confirms it.
5. Do not claim an internal idempotency key was sent to CargoX when it was not.
6. Do not include a UTC-second timestamp in a way that makes retries generate a new logical operation ID.
7. Preserve request, response, actor, tenant, operation state, provider references, and reconciliation evidence.
8. Implement safe retry and recovery procedures for uncertain outcomes.

Where provider-side idempotency is not documented, SGTX must use its own operation journal and provider-state reconciliation. Do not blindly repeat an uncertain external write.

Operations that enter an uncertain state must transition to `UNKNOWN / RECONCILIATION_REQUIRED` (Amendment 1) rather than being retried.

# 6. CargoX FEATURE GATING AND KILL SWITCH

Implement an explicit fail-closed integration mode.

Suggested modes:

- `DISABLED` — default, no provider requests or state-changing operations.
- `READ_ONLY_POC` — only explicitly verified read-only provider capabilities.
- `AUTHORIZED_SANDBOX` — only after documented provider sandbox authorization and configuration validation.
- `PRODUCTION` — unavailable until separate formal production authorization.

Requirements:

1. Default to `DISABLED`.
2. Fail closed if the environment variable is missing, invalid, or inconsistent.
3. Enforce the mode in the provider service layer, not merely the user interface.
4. Enforce it on every relevant route.
5. Provide an emergency kill switch that immediately prevents new provider calls.
6. Prevent queued jobs from executing after the integration has been disabled.
7. Do not let users bypass the feature flag through direct API requests.
8. Separate CargoX ACI and CargoX eBL capabilities and their permissions.
9. Log every blocked attempt with actor, tenant, operation, reason, and timestamp.
10. Expose a truthful administrative status.

Suggested configuration:

`SGTX_CARGOX_ACI_MODE=DISABLED`

`SGTX_CARGOX_EBL_MODE=DISABLED`

`SGTX_NAFEZA_MODE=DISABLED`

These names may be adapted to existing configuration conventions, but the resulting behavior must satisfy the requirements.

Do not enable sandbox or production mode based on the existence of credentials alone.

# 7. GOVERNOR, OPA, WASMEDGE, LOOM, AND NATS

SGTX's canonical execution architecture must remain intact:

`USER INTENT → SGTX API GATEWAY → BUSINESS SERVICE → GOVERNOR → OPA → WASMEDGE CONSTITUTIONAL ENGINE → AI/COMPLIANCE CONSULTATION → HUMAN AUTHORIZATION WHEN REQUIRED → CRYPTOGRAPHIC SIGNATURE → LOOM → NATS EVENT → AUTHORIZED EXECUTION`

AI remains advisory. It must not bypass governance, authorization, cryptographic signing, or external institutional authority.

The previous review reports that OPA, WasmEdge, and NATS are represented by TypeScript stubs or database logs instead of their actual runtime implementations.

Verify this.

For each component:

1. Determine whether the actual runtime is installed and configured.
2. Verify whether the runtime is invoked in the real execution path.
3. Confirm whether policy, Wasm modules, or events are genuinely processed by the intended component.
4. Do not count a TypeScript simulation as an operational OPA/WasmEdge/NATS implementation.
5. Do not show fabricated uptime, latency, availability, or health metrics.
6. Where a runtime is unavailable, represent it as `NOT_CONFIGURED`, `UNAVAILABLE`, or the correct factual status.
7. Ensure any route relying on a missing mandatory governance component fails closed.

Do not weaken the SGTX architecture simply to make the user interface appear operational.

If implementing these runtimes is beyond the current corrective scope, create a separately prioritized remediation backlog with dependencies and explicit production-blocking consequences. OPA, WasmEdge and NATS runtime implementation must remain separately tracked with explicit production-blocking consequences.

# 8. CargoX ACI TECHNICAL CONTRACT

Use the controlled technical addendum and current primary CargoX documentation to establish the provider contract.

At minimum, verify:

- OAuth/Bearer authentication;
- exact ACI envelope endpoint;
- `multipart/form-data` request format;
- 19-digit NAFEZA-issued ACID input;
- document files and metadata;
- optional company and inbox identifiers;
- response schema;
- relay transaction fields;
- signing sequence;
- exact final send operation;
- error response semantics;
- webhook event and authenticity contract;
- sandbox credentials and test workflow;
- service-unit balance and charging behavior;
- air and maritime differences.

CargoX must remain authoritative for its own transaction records.

Do not invent:

- a webhook HMAC scheme;
- a signature contract;
- an endpoint;
- an HTTP status interpretation;
- a provider event;
- an API scope;
- a sandbox credential;
- a successful transaction.

The technical addendum flags HTTP 407 for insufficient credits as requiring provider confirmation. Do not hardcode an interpretation until the correct provider behavior is verified.

The addendum also flags the absence of a confirmed signed-webhook/HMAC contract. Do not invent one. Until confirmed, any event that cannot be authenticated to an approved standard must not authorize a state transition.

# 9. DOCUMENT AND FILE VALIDATION

Implement validation consistent with the verified CargoX/NAFEZA documentation.

The corrected integration reference specifies:

- maximum 5 MB per document;
- maximum 100 MB per ACI envelope;
- separate files per document;
- correct document-type metadata;
- separate handling for a PDF invoice and any required structured NAFEZA invoice data.

Requirements:

1. Validate file size before upload.
2. Validate MIME type and file content rather than trusting filename extensions.
3. Validate metadata against a controlled schema.
4. Do not permanently hardcode a customs document checklist that may change.
5. Make document requirements configurable and versioned, based on verified current rules.
6. Preserve original documents and document provenance.
7. Generate cryptographic hashes for integrity and audit purposes.
8. Never imply that a valid hash proves legal validity, title, customs acceptance, or exclusive control.

Keep each shipment's document state and submission evidence separate from its customs outcome.

# 10. REQUIRED TESTING AND ACCEPTANCE CRITERIA

## 10.0 Automated testing authorization (authoritative addition)

Persistent automated test code is explicitly authorized for this remediation, including:

- Unit tests.
- Integration tests using clearly labelled test doubles.
- API and route authorization tests.
- Tenant-isolation tests.
- Cryptographic tests.
- Idempotency and replay tests.
- Provider-contract schema tests.
- Feature-gating and kill-switch tests.
- Regression tests for the identified defects.

Tests must be committed with the corrective implementation.

Do not rely solely on temporary scripts, manual checks or generated test-result files.

This authorization does not permit real CargoX or NAFEZA submissions. Mock tests must remain distinct from actual provider sandbox verification.

If a higher-priority platform or execution-environment restriction prevents persistent test creation, do not circumvent it. Mark the affected tests `BLOCKED`, identify the restriction and provide the exact outstanding test requirements.

## 10.1 Test coverage

Create persistent automated tests. Do not rely solely on temporary scripts, screenshots, developer assertions, or manually generated output files.

Tests must cover at least the following.

### A. ACID and external identifier tests

- Reject synthetic ACID formats.
- Reject non-19-digit values.
- Preserve the value as a string.
- Reject ACID values that are not received from an authorized source.
- Reject cross-tenant association.
- Prevent ACID fabrication in every workflow.
- Preserve NAFEZA as the source of ACID issuance.

### B. CargoX contract tests

- Confirm the exact configured ACI endpoint.
- Confirm Bearer authentication handling.
- Validate multipart field names.
- Validate response schema.
- Reject malformed provider responses.
- Handle network timeout and provider error conditions.
- Confirm that missing credentials do not result in simulated success.
- Confirm that the integration is blocked in `DISABLED` mode.
- Confirm that no live provider requests occur in ordinary CI tests.

Use mocks only in isolated automated tests. Label them explicitly as test doubles. Never expose a mocked provider response as a real transaction or customer-facing success.

### C. Authorization and signature tests

- No unauthenticated access to protected routes.
- No cross-tenant access.
- No submission without the correct Governor authorization.
- No submission based solely on payment confirmation.
- No automated signing.
- No acceptance of caller-supplied signature text as proof of cryptographic signing.
- No private key is stored or transmitted by SGTX.
- An authorized signer must complete the provider-supported signing action.
- An unauthorized user cannot trigger a provider call.

### D. NAFEZA outcome tests

- No synthetic NAFEZA endpoint is called.
- No fake declaration acceptance is recorded.
- No time-based customs clearance occurs.
- No payment event changes customs status.
- No CargoX response is treated automatically as customs clearance.
- Unknown or unverified customs states remain unknown or pending.
- Only authenticated, authoritative evidence may update the corresponding external state.

### E. eBL tests

- Mutation routes are disabled by default.
- Read-only retrieval cannot cause an eBL state change.
- Caller-supplied signature data cannot authorize transfer or surrender.
- Tenant boundaries apply.
- Provider lifecycle evidence is preserved.

### F. Idempotency and replay tests

- Same operation retried concurrently.
- Same operation retried after process restart.
- Delayed provider response.
- Provider timeout after possible submission.
- Duplicate callback.
- Duplicate internal job.
- Uncertain external outcome.
- Disabled integration while jobs remain queued.

### G. Architecture and operational tests

- Missing mandatory Governor component fails closed.
- OPA is not reported operational unless actually executed.
- WasmEdge is not reported operational unless actually invoked.
- NATS is not reported operational unless actual events are published and consumed.
- No fabricated health metrics.
- Feature-flag kill switch blocks new operations immediately.
- Administrative status accurately reflects runtime configuration.

Test all affected HTTP methods and routes individually. Do not report a complete route remediation merely because a CSV register lists the routes or because one representative route passed.

# 11. DOCUMENTATION AND USER INTERFACE CORRECTIONS

Inspect all screens, dashboards, API responses, administrative pages, notifications, and landing-page claims related to CargoX, NAFEZA, customs, eBL, OPA, WasmEdge, and NATS.

Remove unsupported representations such as:

- CargoX connected;
- NAFEZA connected;
- customs submitted;
- customs accepted;
- shipment cleared;
- container release authorized;
- eBL surrendered;
- OPA operational;
- WasmEdge operational;
- NATS operational.

Replace them with evidence-based statuses.

Show users the distinction between:

- capability designed;
- implementation present;
- implementation tested;
- provider sandbox authorized;
- sandbox transaction verified;
- production authorization granted.

Do not hide unavailable functionality behind decorative dashboards or pretend that a disabled feature has succeeded.

Per Amendment 2: any route returning `501 NOT_IMPLEMENTED` or another unavailable response must be visibly marked unavailable or not implemented in the user interface, with its action controls disabled or removed, an explanation of the actual limitation, and no simulated completion or fabricated provider status.

The interface should remain organized, professional, responsive, and consistent with SGTX branding. Security and operational truth must take precedence over visual appearance.

# 12. DOCUMENTATION AND REPORT DELIVERABLES

Produce these deliverables in the repository:

1. `docs/remediation-cargox/PHASE_0_REPOSITORY_PREFLIGHT.md`
   - actual branches, commits, working-tree state, and CI/build status.

2. `docs/remediation-cargox/CARGOX_NAFEZA_DISCREPANCY_REPORT.md`
   - finding-by-finding results;
   - exact file and line references;
   - reproduced behavior;
   - evidence;
   - severity;
   - remediation;
   - residual risks.

3. `docs/remediation-cargox/CARGOX_REMEDIATION_PLAN.md`
   - completed items;
   - incomplete items;
   - blocked items;
   - implementation dependencies;
   - owner and acceptance criteria.

4. `docs/remediation-cargox/results/findings.json`
   - machine-readable findings and status.

5. `docs/remediation-cargox/results/route-test-matrix.csv`
   - every affected route, HTTP method, authorization case, expected outcome, actual outcome, and evidence.

6. `docs/remediation-cargox/results/acceptance-test-matrix.csv`
   - each acceptance test and its actual result.

7. `docs/remediation-cargox/CARGOX_PROVIDER_BLOCKERS.md`
   - all provider questions requiring written CargoX or NAFEZA confirmation.

8. Updated CargoX/NAFEZA service documentation and API contract types.

9. Updated developer prompt Markdown, conformed to the technical addendum (this document and the conformed implementation prompt).

10. A final remediation report with the exact final commit SHA and pull request link.

Do not overwrite the existing v1.0 addendum or historical audit reports. Create versioned successor documents when updates are necessary.

## Amendment 3 — F05 and F06 deferred security findings (authoritative addition)

The following findings are outside the CargoX-specific sprint scope but must remain tracked in SGTX's overall security tracking. They must appear in:

- The discrepancy report (`CARGOX_NAFEZA_DISCREPANCY_REPORT.md`).
- The machine-readable findings file (`results/findings.json`).
- The remediation backlog (`CARGOX_REMEDIATION_PLAN.md`).
- The final report.

They may be scheduled for a later sprint, but they must not disappear from tracking.

### F05 — Blind-bid encryption (Blueprint §10.17)

- The existing AES-GCM implementation with publicly derivable key material does not establish confidentiality.
- Require genuine asymmetric encryption using the intended recipient's actual public encryption key.
- Prefer an established, reviewed cryptographic library and an appropriate hybrid-encryption construction.
- Record the required key-generation, key-rotation, recipient authorization, ciphertext integrity and migration requirements.
- Do not mark fixed until cryptographic tests demonstrate that an unrelated party possessing only public information cannot decrypt the payload.

### F06 — Certificate revocation (Blueprint §12.6.5)

- GTID-level revocation is not equivalent to certificate-serial revocation.
- Track certificate-level revocation as a separate unresolved finding.
- Include certificate serial, issuer, revocation reason, issue/update metadata, signature verification, freshness and replay protection as applicable to the authoritative blueprint requirements.
- Do not mark the certificate CRL complete merely because the current GTID-level endpoint fails closed.

# 13. PROVIDER BLOCKERS — DO NOT GUESS

The following must remain explicitly BLOCKED until evidence is provided:

- CargoX third-party application approval.
- Authorized OAuth credentials and scopes.
- Verified test exporter/company account.
- Authorized company and inbox mapping.
- Test ACID issued by NAFEZA.
- Test credits or sandbox balance.
- Confirmed signing mechanism for the returned relay transaction hash.
- Exact ACI send operation and its response.
- Webhook authentication, signature, and replay contract.
- Correct handling of provider error codes, including the reported HTTP 407 case.
- Air-mode-specific contract and procedure.
- Any separate NAFEZA API integration authorization and technical contract.
- Production credentials and production approval.

Do not fabricate a response to unblock a test.

Do not use a live customer ACID, real customs document, production CargoX balance, or production NAFEZA account as a development test fixture.

Do not contact CargoX or NAFEZA, submit external forms, or send documents on behalf of JOZOUR unless explicitly authorized.

# 14. RELEASE GATES

The following release gates are mandatory.

**Gate 0 — Repository and scope verified**

- Current branch and commit recorded.
- Working tree preserved.
- All critical findings reproduced or explicitly disproved.
- No unauthorized changes.

**Gate 1 — Unsafe behavior contained**

- ACID fabrication removed from executable paths.
- Fake CargoX/NAFEZA submission paths disabled.
- Automatic submission after payment removed.
- Synthetic customs outcomes removed.
- eBL mutation actions disabled by default.
- CargoX/NAFEZA kill switches enforced at service and route layers.

**Gate 2 — Security and tenant isolation**

- Governor authorization enforced.
- Tenant isolation verified.
- USTN and external identifier relationships validated.
- Private-key non-custody preserved.
- Idempotency and replay controls tested.
- All relevant routes individually tested.

**Gate 3 — Provider contract readiness**

- CargoX ACI request and response models validated against current documentation.
- Signing and send operations either verified or explicitly BLOCKED.
- NAFEZA integration boundaries correct.
- No unsupported assumptions remain hidden in executable logic.

**Gate 4 — Engineering verification**

- Relevant test suites pass.
- Lint passes.
- Type checking passes.
- Production build completes in a suitable environment.
- Migrations are reviewed and validated.
- No unexplained skipped security tests.
- CI status independently checked where accessible.

If the build cannot complete due to resource limitations, record the actual environment, memory limit, command, exit code, and log. Do not mark the build passed.

**Gate 5 — Reviewable delivery**

- Changes committed to the corrective branch.
- Branch pushed if authorized by the repository permissions and workflow.
- Pull request opened against the verified `main`.
- No direct merge to main.
- No deployment.
- Final evidence and remaining blockers documented.

# 15. SCOPE AND AUTHORIZATION LIMITS

You are authorized to inspect, test, document, and implement the corrective repository changes described above within the development environment, including persistent automated test code per Section 10.0.

You are NOT authorized by this prompt to:

- enable CargoX production integration;
- enable NAFEZA production integration;
- submit live customs documents;
- sign on behalf of an exporter;
- store or use a user's private blockchain key;
- initiate eBL issue, transfer, or surrender;
- initiate payment or bank settlement transactions;
- represent a simulated response as a provider response;
- bypass Governor, OPA, WasmEdge, human authorization, or external institutional authority;
- merge the corrective branch into `main`;
- deploy to production.

If a task cannot be safely implemented because a provider contract, permission, credential, or runtime is missing, implement the fail-closed containment and document the blocker. Do not invent the missing capability.

This corrective sprint does not deliver a production-ready SGTX platform. F05, F06, and the OPA/WasmEdge/NATS runtime implementations remain separately tracked with explicit production-blocking consequences.

# 16. FINAL REPORT FORMAT

At completion, report:

1. Actual starting commit and branch.
2. Final branch and commit SHA.
3. Exact changed files.
4. Each reproduced finding and its evidence.
5. Each implemented correction.
6. Each test executed, command, and actual result.
7. Build and CI results.
8. Database migration results.
9. Remaining security findings (including F05 and F06).
10. Remaining CargoX and NAFEZA provider blockers.
11. Features that are now deliberately disabled.
12. Features that are genuinely implemented and verified.
13. Pull request link.
14. Explicit production authorization verdict.

Use only these status labels:

- `PASS` — verified with reproducible evidence.
- `FAIL` — tested and failed.
- `BLOCKED` — cannot be completed because an external prerequisite is missing.
- `NOT_TESTED` — not tested.
- `NOT_IMPLEMENTED` — functionality does not exist.
- `CONTAINED` — unsafe behavior disabled, but the real capability is not implemented.
- `PARTIAL` — some requirements met, others remain incomplete.

Never classify `CONTAINED` as `IMPLEMENTED`.

Never classify a mocked test as a real provider integration.

Never classify an API endpoint existing in source code as evidence that a provider integration works.

---

# FINAL EXECUTION DIRECTIVE

Start with Phase 0 and proceed sequentially through the release gates.

Do not stop after writing another audit report. Implement every safe, in-scope correction that can be completed with the evidence and permissions actually available.

At the same time, do not cross any provider, legal, cryptographic, governance, or deployment boundary to make progress appear faster.

The target is an evidence-backed, tenant-isolated, fail-closed SGTX implementation that conforms to Master Blueprint v18.0 and the corrected CargoX integration addendum.

**The final status must remain:**

`PREPARATION AND CONTROLLED PROOF OF CONCEPT — NOT PRODUCTION-AUTHORIZED`

Do not change this status unless the required independent technical, security, provider, and JOZOUR authorization gates have actually been completed.
