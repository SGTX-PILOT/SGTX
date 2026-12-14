# SGTX — Blueprint v21.2.10 Platform Gap Matrix & P0 Containment Report

**Date:** 2026-12-14 · **Regime:** COO+PM+CTO full authority (operator directives)
**Sole source of truth:** `audit/blueprint_full.txt` — *SGTX Integrated Trade Coordination Master Blueprint v21.2.10* (13 December 2026, 66,294 lines; source SHA-256 `12f352f8…b358ee01`). Volume I (lines 1–2352) is the normative target spec; Volume II is "filtered historical reference only and is not reactivated by this revision" (archive rule, line 2346).
**Authorization scope:** v21.2.10 §0.1 — "Preparation and controlled proof of concept; not production-authorized." L1 synthetic MVP with two isolated local simulators; no live bank/PSP integrations (L4/L5 separately gated).

---

## 0. Audit method

Four parallel code-level audits were executed against the blueprint (Volume I read in full, line-by-line):

| Task | Scope | Blueprint authority |
|---|---|---|
| 3-a | Financial boundary (payment model, initiation routes, ISO 20022, fees) | §13, §14, Annex D, Annex I |
| 3-b | Core workflow, data model, USTN/GTID, documents/evidence, validation, domain boundaries | §4–§12, Annex C |
| 3-c | Security/authorization, API/event contracts, adapters, AI boundaries, live-egress inventory | §8, §15–§19, §2.2–§2.5 |
| 3-d | P0.5 51-item inventory reconciliation + MVP-01..15 acceptance mapping | Annex A, §23 |

**Central structural finding (all four audits concur):** the platform contains TWO financial estates:
- **(A) the v21.2.10-compliant case-graph core** (`/api/sgtx/cases/*`, `src/lib/sgtx/{financial,rules,states}.ts`, the §5.2 Prisma models `TradeCase…PaymentProviderCapability` at schema.prisma:11837–12225, and `prisma/seed.ts` implementing the Annex F synthetic case with the Annex I.11 dual simulators) — **substantially compliant**; and
- **(B) the legacy v18/Volume-II payment-execution estate** (`/api/sgtx/settlement/*` 19 routes, `payment-engine`, `direct-bank-settlement`, `psp-split`, `fee-engine`/FeeLock, `bpo-finality`, `bank-mandate`, voice-execution surfaces) — **violating nearly every v21.2.10 boundary rule** and explicitly non-reactivatable under the Volume II archive rule.

§27.1 stop conditions (unauthorized payment creation/submission, false bank status, beneficiary capture, identity spoofing on money routes) were all live in estate (B). This session's P0 containment retires/disables the violating surfaces and hardens the platform-wide control plane.

---

## 1. Compliance verdicts (financial boundary — Task 3-a)

| # | Rule (v21.2.10) | Pre-fix status | Post-fix status |
|---|---|---|---|
| 1 | SGTX creates only non-submittable TradePayableGroups; never creates/signs/submits/executes payment orders (§13.5, §14.1, I.2) | VIOLATION (estate B: dispatch, routeToPsp, payment-engine, submitPaymentBatch, CBE settlement) | **CONTAINED** — dispatch/generate/instructions-POST/imports-submit/CBE-settlement retired with 410 + blueprint citation; compliant flow = `cases/{id}/payable-group` |
| 2 | No SGTX-generated pain.001; pacs not SGTX interfaces (§14.2) | VIOLATION (two pain.001 generators + pacs.008/pacs.002 generator) | **CONTAINED** — `settlement/pain001` + `financial/iso20022` retired (410) |
| 3 | No SGTX-created provider session/redirect/deep-link (§14.4.6, I.4) | COMPLIANT (advisory: `mockSessionRef` naming) | COMPLIANT (advisory recorded, backlog) |
| 4 | Route selector deterministic/fail-closed; NO auto-fallback on ambiguous outcome (§13.9, §14.11, I.6) | PARTIAL (case-graph half compliant; `bank/fallback` re-dispatched on SLA_TIMEOUT) | **CONTAINED** — fallback route retired (410); case-graph permittedRoutes fail-closed remains the flow |
| 5 | No custody/escrow/pooling; no mandate/account-ownership verification by SGTX (§13.5, §13.9.2) | VIOLATION (escrow semantics in orchestration; bank-mandate micro-deposit verification; full IBAN storage) | PARTIAL — bank-mandate family removed from public routes (JWT-gated); **backlog: reduce mandate registry to permitted references; strip escrow wording** (FA-7/FA-9) |
| 6 | §14.5 state mapping; settlement never inferred from ack/coin-flip/AI verdict/unauthenticated status (§14.5/§14.6) | VIOLATION (confirm hardcoded `verifiedByAi:true, aiVerdict:"MATCHED"`; `Math.random()>0.15` PSP outcomes; camt.054/gpi unauthenticated ingestion → SETTLED; orchestration SETTLED; BPO settle→PAID) | **CONTAINED** — confirm/approve/camt054/swift-gpi-POST/reconcile-POST/bpo-POST retired; provider-owned `cases/{id}/orders/{orderId}/status` is the only status path |
| 7 | No fee calculation, FeeLock, collection, deduction or remittance in the synthetic MVP (§20.2) | VIOLATION (7-layer fee engine live; FeeLock ACTIVE; LEG_SGTX_USD manifest leg; 0.25% financing fee split) | **CONTAINED** — `SGTX_FEES_ENABLED` gate (default off): calculateFee→null, lockFeeDecision refused, manifest SGTX-leg omitted/stripped, disburse fee split advisory-only + FeeLock DISABLED_V21210, fees/calculate + fealock/freeze + deferred-fees-POST + late-penalties-POST → 503/410 with §20.2 citation |
| 8 | Annex D field contract for TradePayableGroup / external order references | PARTIAL (core entities faithful; group lifecycle never reaches VALIDATED/REVIEW_REQUIRED/CLOSED) | PARTIAL — **backlog FA-13** (lifecycle completion); schema fields present |
| 9 | Provider-owned batch semantics; per-obligation outcomes; mixed routes (§13.3, §14.10) | COMPLIANT (core: mixed BANK_LED×3 + LICENSED_PSP_LED×1, per-order statuses, finality guard) | COMPLIANT |
| 10 | Capability registry with I.5 mandatory fields; recheck per route decision (§14.3, I.5) | PARTIAL (core fields present; I.5 extended fields missing; global findFirst eligibility) | PARTIAL — **backlog FA-14** |

## 2. Compliance verdicts (core model/domains — Task 3-b)

| Area | Verdict | Notes / post-fix |
|---|---|---|
| §4.2 state separation | COMPLIANT (case-graph) / legacy 16-status USTN lifecycle flagged (FB-11, backlog) | Canonical families all present in `states.ts`; no universal-status collapse in the canonical path |
| §6.3 USTN public resolver | VIOLATION → **FIXED** | `/api/v1/ustn/track` no longer discloses party legal names/GTIDs (role-presence flags only; §6.3 note included) |
| §6.3 USTN-as-capability routes | PARTIAL → **CONTAINED** | qc-hold freeze/lift, milestone-payments, feelock, deferred-payments, payment-retry removed from PUBLIC_ROUTES (JWT-gated); `requireGovernor` now DENIES anonymous actors on sensitive actions (§8.2 fail-closed) |
| §7 GTID internal handle | COMPLIANT (core); sanctions-badge public disclosure flagged (FB-16, backlog) | — |
| §9.2 document versioning | COMPLIANT (immutable linked versions, issuer-authority matrix) | — |
| §9.2 SGTX-prepared draft labelling | VIOLATION → **FIXED** | Certificates now persist `status: "SGTX_PREPARED_DRAFT"` with "(suggested issuer — not issued by SGTX)"; verify page relabelled honestly |
| §9.3 provenance classes | MISSING (only SYNTHETIC_SOURCE) | **Backlog FB-4** — implement PARTY_SUBMITTED/SOURCE_LINKED/SOURCE_CONFIRMED/CRYPTOGRAPHICALLY_VERIFIED classification |
| §9.4 digest semantics | VIOLATION (fabricated `lab-${id}-${Date.now()}` digests) → **FIXED** at lab-report site | Real SHA-256 over persisted bytes; other `sha-synth-` sites recorded in backlog (FA-15/FB-5) |
| §11.1/§11.2 lab/QC verdict ownership | VIOLATION → **FIXED** | MRL computation no longer overwrites the lab's passFail/result — recorded as a separate SGTX finding; CoA auto-issuance removed (§11.1.6) |
| §12.2 customs checklist-only | COMPLIANT (honest simulated adapters, CORE_READY labelling, fail-closed gov integrations) | Payment-batch auto-submission removed from declaration flow (§13.5) |
| §12.3 transport/eBL references-only | COMPLIANT (issueTD/surrenderEBL explicitly disabled fail-closed; TradeTrust verifier read-only) | — |
| Annex C rule catalogue | PARTIAL (R-* IDs cover ~60% semantically; DOC-002/004, LAB-002, QC-001, REF-001, EVD-001, AUTH-001 absent; metadata model unmet) | **Backlog FB-14** — re-key to Annex C with per-rule owner/rationale/tolerance/test vectors |

## 3. Compliance verdicts (security/API/AI/egress — Task 3-c)

| Area | Verdict | Post-fix |
|---|---|---|
| §8.2 single PEP, fail-closed | VIOLATION (fail-open helpers; ~30 money routes with dead requireGovernor; anonymous-ALLOW governor; spoofable identity headers on public fast-path) | **FIXED (control plane)** — (1) public fast-path now STRIPS `x-tenant-gtid/x-employee-id/x-role/x-mfa-verified/x-sgtx-payload` when no valid JWT; (2) `authorizeTenant`/`requireAdmin` fail CLOSED for unauthenticated callers; (3) `requireGovernor` DENIES anonymous actors on sensitive action classes (§8.2); (4) `settlement/approve` fail-open Governor retired with the route |
| §8.2/§8.3 beneficiary capture | VIOLATION (public bank-mandate banking capture) | **CONTAINED** — family JWT-gated; maker-checker backlog (FA-7) |
| §15.1/§15.2 event envelope | PARTIAL (8/20 fields) | **Backlog FC-10** |
| §15.3 adapter policy | SUBSTANTIALLY COMPLIANT (source-specific registry, honest status labels; ERP "connect" endpoint flagged) | Backlog: read/write scoping |
| §18.1 AI advisory-only | VIOLATION (voice-approve, voice/execute, execution/voice-command auto-executed with hardcoded `biometricVerified:true`) | **FIXED** — voice-approve + voice/execute retired (410); voice-command converted to propose-only (explicit human confirm required); sensitive-intent biometric assertion no longer trusted |
| §2.4/§17.1 egress (MVP-10) | VIOLATION (no technical egress denial; CSP `connect-src https:`) | **PARTIAL — CONTROL PLANE ADDED** — `src/lib/sgtx/net/egress-guard.ts` (classification, policy, ledger audit, guardedFetch) + **L3 gate default-disabled** on government/identity registries (Didit KYB, ePhyto, ICC eCO, GLEIF/VIES) via `SGTX_ENABLE_LIVE_REGISTRIES`. Operator-authorized live sources (AIS, AI providers, public reference data) remain enabled under §0.3 governance-decision precedence and are recorded in the egress ledger; CSP tightening + full call-site adoption = backlog (see §5) |
| §2.4 marketplace neutrality | PARTIAL (financing RFQ auto-broadcast; residual matchScore badge) | **Backlog FC-13** |
| §17.1 webhook integrity | VIOLATION (Inngest header-presence-only; PSP webhook sim secrets + non-timing-safe compare + 200-on-unverified) | **FIXED** — Inngest real HMAC-SHA256 signature verification (t/v1 + legacy, timing-safe, 401 on failure, fail-closed); PSP webhooks timing-safe compare + 401 on unverified (never 200) |

## 4. P0.5 (Annex A) reconciliation summary — Task 3-d

Of 51 preserved items: pre-fix **28 OPEN / 23 PARTIAL / 0 REMEDIATED**. Root causes were systemic (anonymous-ALLOW governor on public routes; 471 dead `requireGovernor` imports; fail-open helpers). This session's control-plane fixes (header stripping, fail-closed helpers, anonymous-DENY on sensitive actions, PUBLIC_ROUTES surgery on 30+ mutation routes, webhook verification) close the *systemic* mechanism behind items **1, 3, 6, 8, 9, 12, 15, 16, 18, 25** and retire the settlement-fabrication surfaces behind **26–34** (confirm/approve/camt054/gpi/reconcile/bpo/settlement engines retired). Remaining OPEN/PARTIAL items (evidence ingestion #9–16, webhook edge JWT conflict #20, GTID minter divergence #35–38, origination Math.random #40, feePaid self-attestation #44, fee-policy conflicts #45–51 [fee stack now gated]) are scheduled in the remediation ledger below.

**MVP acceptance matrix (post-fix):** MVP-01–06, 08, 11, 13, 14 DEMONSTRATED (seed + case-graph code evidence) · MVP-07/15 PARTIAL→CONTAINED (legacy fallback retired; case-graph fail-closed posture governs) · MVP-09 PARTIAL (control-plane fixes applied; full actorTenantId-from-JWT migration = backlog) · MVP-10 PARTIAL (egress control plane + L3 gates; full adoption = backlog) · MVP-12 PARTIAL→CONTAINED (fee stack + payment-order routes + auto-fallback disabled; production connectors remain fail-closed). Automated golden-path test for the §23.2 demonstration = backlog (test debt).

## 5. Remediation ledger — executed this session (P0 containment)

| ID | Change | Blueprint authority |
|---|---|---|
| P0-C1 | PUBLIC_ROUTES surgery: payment-manifest (5), bank-mandate (7), settlement family (pain001/camt054/swift-gpi/bank-select/bank-fallback), feelock (3), deferred-payments (4), qc-hold-payments (3), milestone-payments (3), payment retry (2), constitutional settlement (5), voice/execute — all now JWT+CSRF-gated | §8.1, §15.1 |
| P0-C2 | Identity-header stripping on the public fast-path (no self-declared identity without a valid token) | §8.1, P0.5 #6 |
| P0-C3 | `authorizeTenant`/`requireAdmin` fail-closed for unauthenticated callers | §8.1, P0.5 #8 |
| P0-C4 | `requireGovernor` anonymous-DENY on sensitive action classes (money/payment/fee/beneficiary/evidence/voice) | §8.2, P0.5 #1/#3 |
| P0-C5 | Retired surfaces (410 + citation + compliant alternative): settlement/pain001, dispatch, bank/fallback, confirm, voice-approve, psp-recommend, generate, camt054, approve, swift-gpi-POST, reconcile-POST, instructions-POST, bpo-POST, financial/iso20022, gov/cbe/settlement, voice/execute, imports payments batch submit | §13.5, §14.2, §14.5, §14.11, §18.1, §14.9 |
| P0-C6 | Fee stack §20.2 gate (`SGTX_FEES_ENABLED`, default off): engine, FeeLock, manifest SGTX-leg, disbursement fee split, fee routes | §20.1–§20.2 |
| P0-C7 | Voice execution propose-only; no fabricated biometrics | §18.1, §2.4 |
| P0-C8 | Public USTN tracker: party identities withheld | §6.3 |
| P0-C9 | Lab verdict ownership: no MRL overwrite; no CoA auto-issuance; real SHA-256 digests for lab reports | §11.1–§11.2, §9.4 |
| P0-C10 | Certificates: `SGTX_PREPARED_DRAFT` status + suggested-issuer labelling + honest verify page | §9.2, §2.4 |
| P0-C11 | Webhook integrity: Inngest HMAC verification (fail-closed), PSP timing-safe + 401-on-unverified | §17.1, P0.5 #17/#22 |
| P0-C12 | Egress control plane (`net/egress-guard.ts`): classification, policy, ledger audit, guardedFetch + L3 default-disable of Didit/ePhyto/eCO/GLEIF/VIES | §2.2, §2.4, §17.1, MVP-10 |

## 6. Residual backlog (P1/P2 — next sessions, honestly labelled)

1. **FA-7/FA-9** bank-mandate registry reduction to permitted references; escrow/ALL_OR_NONE wording removal in settlement-orchestration.
2. **FA-13** TradePayableGroup lifecycle completion (VALIDATED/REVIEW_REQUIRED/CLOSED transitions).
3. **FA-14 / §I.5** capability registry extension (evidence source, payer-journey/SCA owner, technical profile, commercial roles, profile version, per-decision recheck + per-obligation corridor/currency matching).
4. **FB-4** §9.3 provenance classes + evidence status family implementation.
5. **FB-13** §5.2 missing first-class entities (PartyAuthority, ContractRecord, DocumentField) + EvidenceRecord fields.
6. **FB-14** Annex C rule-pack re-key (DOC-002/004, LAB-002, QC-001, REF-001, EVD-001, AUTH-001; per-rule metadata; UNKNOWN-on-missing).
7. **FB-8 / MVP-09** actor identity from JWT across `/api/sgtx/cases/*` (replace client-declared `actorTenantId`); + FB-7 resolveUSTN participant scoping; demo-mode self-declared role removal.
8. **FC-10** §15.2 event envelope completion (10+ fields).
9. **FC-13** financing RFQ nomination-only + matchScore badge removal.
10. **FC-12** OpenAPI regeneration grouped by §15.1 domains.
11. **FC-7/MVP-10 full adoption** — wrap remaining live fetch sites in guardedFetch; CSP tightening; egress-denial regression test.
12. **P0.5 #20** webhook receiver JWT/HMAC edge conflict (customs/psp/didit external senders 401'd by the edge gate — needs external-sender bypass channel with signature verification only).
13. **P0.5 #35–37** GTID minter unification (canonical minter dead code vs live divergent mints; cross-incompatible checksums).
14. **P0.5 #40** origination Math.random USTN mint → CSPRNG canonical minter.
15. **P0.5 #44** contract-lock self-attested feePaid (fee stack now gated, reducing exposure).
16. **FB-17** float→Decimal money/quantity migration.
17. **FB-15** exception auto-close authority labelling; **FB-16** sanctions-badge auth; **FA-15** Math.random ID minting in persisted paths.
18. **OPEN-07** USTN historical-payment-identifier reconciliation (release blocker per §6.3).
19. **GOV-01…GOV-15** governance decisions (§30.1) — organizational, operator-held.
20. **Test debt:** automated §23.2 golden-path test (MVP-01..15 evidence); portal-wizard surface unaffected (33/33).

## 7. Verification (this session)

| Check | Result |
|---|---|
| `bun run lint` | clean (no errors) |
| Vitest full suite | **213 passed / 22 skipped / 0 failed** (18 files; includes portal-wizards 33/33) |
| Containment posture | 17 surfaces return 410 with blueprint citation + compliant alternative; fee stack 503/410 with §20.2 citation; webhooks 401 on unverified |
| Dev server | healthy (v21.4-TPIF core, database ok, 13 tenants after canonical seed) |

**Standing posture:** the case-graph core is the single financial estate; every retired legacy surface cites its blueprint authority and the compliant alternative in its 410 response. Fees, payment-order generation, status fabrication and auto-fallback are technically disabled (not merely hidden) pending the §20.2/§2.5 activation gates.
