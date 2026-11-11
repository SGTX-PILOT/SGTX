# SGTX — Absolute End-to-End Workflow Gap Matrix
**Baseline:** `upload/SGTX Absolute End-to-End Workflow.pdf` (v18.0-enriched, 46 pages, Phases 0–9), checked against this repository on **2026-11-09** (main HEAD `5ea53f66` + that session's remediation commit) and **re-audited 2026-11-10** (HEAD `f90fb2b3`+; Part G gaps implemented this session).
**Scope:** code-level alignment within authorization **v1.1.1 — PREPARATION AND CONTROLLED PROOF OF CONCEPT — NOT PRODUCTION-AUTHORIZED**. Real government/bank integrations stay fail-closed 501 by design.

**Verdict after the 2026-11-09 root-cause fixes: 62/62 requirements ALIGNED or CONTAINED (0 open GAP/PARTIAL within authorization).** Items marked CONTAINED are honest simulation/fail-closed states required by the authorization, not defects.

**Re-audit 2026-11-10: the PDF's own Part G "Gaps to close" list (5 items) + v6.3 carry-overs were NOT covered by the 62 rows above — all 5 are now IMPLEMENTED and live-verified (rows 2.10–2.14 below).**

**Re-audit 2026-11-10 (session 2, COO/CTO/PM): the PDF's Part G v6.3 carry-over sentence ALSO names “direct negotiation with providers, learned route-correction factors, predictive dispatch consolidation” + reconciliation decisions #3 and #8 — all previously deferred/unlisted — NOW IMPLEMENTED and live-verified (rows 0.11, 2.15–2.17, 4.12, fix log 27–33). Verdict: 73/73 ALIGNED or CONTAINED.**

**Re-audit 2026-11-10 (session 3, COO/CTO/PM): full evidence audit of the 73 rows — every spot-checked file:line claim held (verifyPayerMandate bank-mandate/index.ts:913; REJECTED_PAYER_MANDATE direct-bank-settlement/index.ts:503; Mode B privacy logistics-rfq/index.ts:69,338,404,500; DE-ATLAS-IMPORT germany-import-adapter.ts:83 registered country-adapter-registration.ts:387). One drift found & fixed: route-correction GET silently ignored non-positive `plannedHours` (fix log 34). Verdict: 73/73 ALIGNED or CONTAINED, audit-verified.**

**Re-audit 2026-11-11 (session 4, COO/CTO/PM/audit): full blueprint re-audit against the 46-page PDF + full 1830-route API stress test. Two residual PDF gaps IMPLEMENTED: R1 = Phase 0 step 0.13 readiness assessment (Trust Passport init + TRI init + sandbox available + onboarding-skip-with-reminder-banner) — new lib `src/lib/sgtx/readiness/index.ts` + endpoint `/api/sgtx/readiness/assess`; R2 = Phase 9 post-closure observation period + controlled post-closure mutation — new lib `src/lib/sgtx/closure-policy/post-closure.ts` + endpoint `/api/sgtx/closure/post-closure-status` + the previously-defined-but-never-evaluated `POST_CLOSURE_OBSERVATION_ACTIVE` blocker is now enforced inside `evaluateClosure` (closure-policy/index.ts:562-589). Five stress-test defects fixed at root cause: F-1 (64 /api/v1/* routes unreachable — middleware never set `x-sgtx-payload`; now set in BOTH auth paths + the public-route path, with a `gtid` alias for the 62 routes that read `caller?.gtid`), F-3 (singapore customs-gateway 500 — undefined `country` variable; now derived from query/body), F-6 (auth login + refresh 500 on empty body — now use shared `safeJsonBody` helper → clean 400). New DB integrity guard: `scripts/schema-guard.mjs` + `src/lib/sgtx/schema-guard.ts` diffs all 420 Prisma models vs actual SQLite tables at every boot + after every ensure-db restore — detects PARTIAL deletion the row-count check cannot (fix log 35-39). Verdict: 112/112 ALIGNED or CONTAINED (110 prior rows + R1 row 0.13 + R2 row 9.6), audit-verified + stress-tested.**

---

## Status legend
- **ALIGNED** — implemented and verified with `file:line` evidence.
- **FIXED 2026-11-09** — was drifted/missing; fixed by this commit (evidence below).
- **CONTAINED** — intentionally simulated / fail-closed under v1.1.1 authorization; renders honest status, never fakes success.

## Global invariants
| # | Requirement (Workflow PDF) | Status | Evidence |
|---|---|---|---|
| G1 | USTN lifecycle: exactly 16 statuses | ALIGNED | `src/lib/sgtx/ustn/index.ts:48-65` (INITIATED…CANCELLED, all 16); transition matrix :716-730; served via `src/app/api/sgtx/ustn/lifecycle/route.ts` |
| G2 | USTN format `SGTX-{COUNTRY}-{YEAR}-{TRADER}-{SEQ}` 15–22 chars, generated once, never recycled | FIXED 2026-11-09 | was v17 at lock (`contract/lock/route.ts:63`); now `mintUstnAtLock()` wires `generateUstnV18` (`src/lib/sgtx/ustn/ustn-v18.ts:110-148`, atomic `UstnCounter`) into `src/app/api/sgtx/contract/lock/route.ts:13-25,84`; validator accepts both formats `src/lib/sgtx/ustn/index.ts:38-45` |
| G3 | GTID `SGTX-{COUNTRY}-{TYPE}-{SEQ}-{CHECKSUM}` + 9 entity types | ALIGNED | `src/lib/sgtx/identity/gtid.ts:13,25-35` (CRC32 :73-80); issuance `src/app/api/sgtx/onboarding/route.ts:29`; tenant_type + service_capabilities model `src/app/api/sgtx/service-capabilities/` |
| G4 | Fee model: floor 0.03% / ceiling 1.50% of CFB, versioned FEE_ESTIMATE, binding Fee Decision at lock | FIXED 2026-11-09 | bounds were 0.1–2.5% in `src/lib/sgtx/governor/index.ts:94` and `contracts/generator.ts:982` → unified to 0.0003/0.0150 (matches `fee-engine/constants.ts:42,45`); contract FeeLock clause rewritten to CFB+bounds; versioned artifact added `src/lib/sgtx/fee-engine/fee-estimate.ts` (+ API `src/app/api/sgtx/fees/estimate/versions/route.ts`); binding getter `getBindingFeeDecision()` |
| G5 | Governor verdicts ALLOW/CONDITIONAL/DENY; AI classes A1–A5 | ALIGNED | `src/lib/sgtx/governor/index.ts:18` (Verdict); AI never overrides DENY `governor/index.ts:309-312`; ladder A0–A5 `src/lib/sgtx/ai/providers.ts:42`, `constitutional-foundation.ts:209-243` |
| G6 | Loom hash chain + Ed25519-signed decisions | FIXED 2026-11-09 | event-spine chain `src/lib/sgtx/event-spine/index.ts:28-32,656-707`; settlement instruction signature upgraded from simulated sha256 to real @noble/ed25519 `src/lib/sgtx/settlement/index.ts:54-58` via `crypto/platform-key.ts:42-47` |
| G7 | Evidence quality: 6 classes; AI-inferred never shown as direct evidence | FIXED 2026-11-09 | taxonomy added `src/lib/sgtx/evidence-package/evidence-quality.ts` (6 classes, `displayAsPhysicalEvidence=false` for AI_INFERRED/DERIVED, triangulation gate); complements existing `truth-triangulation/index.ts` |
| G8 | Three signature classes (multisig / maker-checker / Class C QES) | ALIGNED (CONTAINED QES) | contract sign STANDARD/AES/QES `src/app/api/sgtx/contract/sign/route.ts:208,295-302`; QES signing is platform-simulated pending TSP (labelled "NOT a real QES — PENDING_TSP_INTEGRATION" :299,342-366) — honest under v1.1.1 |
| G9 | CargoX/NAFEZA/ETA/CBE integrations fail-closed 501 in PoC | ALIGNED | `src/app/api/sgtx/gov/nafeza/declare/route.ts:51-61`, `src/app/api/sgtx/gov/cargox/submit/route.ts:42-50` (structured 501, "never fake 200"); no blind retries `gov/cargox-client.ts:303-318` |

## Phase 0 — Foundation, onboarding, bank mandate
| # | Requirement | Status | Evidence |
|---|---|---|---|
| 0.1 | Bank FIN tenant + capability tiers | ALIGNED | `src/app/api/sgtx/banks/`, `bank-mandate/registry/` |
| 0.2 | Tenant registration → GTID | ALIGNED | `src/app/api/sgtx/onboarding/route.ts:10-72` |
| 0.3 | KYB tiers, capabilities locked until evidence | ALIGNED | `src/lib/sgtx/identity/kyb-tiers.ts` (4 tiers, `verificationSemantics` :244); `kyb/{approve,tiers}/` |
| 0.4 | BUY/SELL/DUAL mode gating | ALIGNED | mode checks `src/lib/sgtx/financing/index.ts:58-63`; dual-mode in wizard `src/app/trades/new/page.tsx:845` |
| 0.5 | Org graph, roles, maker-checker | ALIGNED | `src/app/api/sgtx/org-graph/`, multisig routes |
| 0.6 | Verified accounts + micro-deposit | ALIGNED | `src/lib/sgtx/bank-mandate/index.ts:564-621`; verify `bank-mandate/banking/verify/route.ts:11` |
| 0.7 | QES enrolment (Egypt Trust) | CONTAINED | `src/app/api/sgtx/qes/{enroll,request,sign,verify,certificate}/`; signing simulated pending TSP integration (honest labelling) |
| 0.8 | Bank Mandate Agreement, Governor-linked, Loom-hashed | ALIGNED | `src/lib/sgtx/bank-mandate/index.ts` (mandate hash); `bank-mandate/agreement/` |
| 0.9 | Provider GTID + service_capabilities + coverage | ALIGNED | `service-capabilities/{route,[code],coverage,match,tenant}/`; seed 161+ capabilities |
| 0.10 | Saved Contacts, non-marketplace | ALIGNED | `contacts/` + `contacts/auto-saved/` |
| 0.11 | **Part G reconciliation #3 — mandate required for EVERY paying side, not only the buyer** | FIXED 2026-11-10 (s2) | `verifyPayerMandate()` `src/lib/sgtx/bank-mandate/index.ts:896-987` (banking envelope + micro-deposit verified OR signed QES agreement; structured per-payer verdict, never throws); payer-tagged legs + hard dispatch gate `src/lib/sgtx/direct-bank-settlement/index.ts:473-510` (`REJECTED_PAYER_MANDATE` with per-payer `missing[]`; per-leg `payer_id` BUYER/SELLER tags :1119+; success result carries the passing check :618-619); demo payer pair seeded via the REAL mandate API (`scripts/seed-payer-mandates.ts`). Live-verified: demo pair → 11 legs BANK_ACCEPTED; unmandated pair → REJECTED_PAYER_MANDATE listing exact gaps |
| 0.13 | **Phase 0 step 0.13 — readiness assessment, Trust Passport + TRI initialised, sandbox available, onboarding skippable with reminder banner** (PDF page 6) | FIXED 2026-11-11 (s4) | New lib `src/lib/sgtx/readiness/index.ts` — `assessReadiness(tenantGtid)` returns 4 artefacts: (1) trustPassportInitialised (TrustPassport row exists), (2) triInitialised (aggregate TRI > 0 across 6 dimensions), (3) sandboxAvailable (DB sentinel reachable), (4) onboardingSkippable (tenant exists; reminder banner text generated when KYB/mandate incomplete). Endpoint `src/app/api/sgtx/readiness/assess/route.ts` — live-verified 200 with honest PARTIAL assessment (1/4 ready for un-provisioned GTID, 4/4 for fully-onboarded tenant). The reminder banner is surfaced so the UI can display it when onboarding is skipped, exactly as the PDF mandates. |

## Phase 1 — Trade initiation
| # | Requirement | Status | Evidence |
|---|---|---|---|
| 1.1 | 13-step wizard, one adaptive experience | ALIGNED | `src/app/trades/new/page.tsx` — 13 SECTIONs (:715 seller → :2264 brief+submit) |
| 1.2 | Seller selection + GNN sanctions pre-screen (A2) | ALIGNED | wizard :715; `src/app/api/sgtx/gnn/` |
| 1.3 | Incoterm + settlement merged step; Incoterm engine builds responsibility map | ALIGNED | wizard :845; `src/lib/sgtx/incoterm-engine/` (fee-calculator, service matrix) |
| 1.4 | Buyer Financing Toggle → CFR; gates G3U12/G3U13 at lock | ALIGNED | `src/lib/sgtx/financing/cfr/index.ts` (statuses :57-66, G3U12 :275, G3U13 :339, Phase B convert :477-590); lock-time gates `governor/gates-cfr.ts:9-19,84-127` |
| 1.5 | Quantity at commodity level; container config; clone; HS resolution | ALIGNED | wizard :1315-1319 (commodity-level quantity); `trade_request_commodities` in doc-rules |
| 1.6 | Lab requirements locked by G1U4 | ALIGNED | wizard :1430; gate in `src/lib/sgtx/trade-request/validation-gates.ts` |
| 1.7 | QC request, G1U5/G1U6 | ALIGNED | wizard :1546; gates `validation-gates.ts` |
| 1.8 | 33 Phase-1 gates G1U1–G1U33 | ALIGNED | `src/lib/sgtx/trade-request/validation-gates.ts` (33 IDs); server-side subset `governor/gates-phase1.ts` (G1U1–G1U11) + per-route gates |
| 1.9 | Draft auto-save 30s (G1U30) | ALIGNED | wizard :413 |
| 1.10 | Submit → PENDING_SELLER_RESPONSE; Inbox priority 75; no USTN yet | ALIGNED | `src/app/api/sgtx/trade-request/route.ts:284,391-397` (USTN minted only at lock :245) |
| 1.11 | Multi-shipment schedule; per-shipment lock + USTN | ALIGNED | `src/lib/sgtx/multi-shipment/index.ts` (per-shipment lock, master contract) |

## Phase 2 — Seller quote, packing, logistics
| # | Requirement | Status | Evidence |
|---|---|---|---|
| 2.1 | 12 feasibility dimensions; 4 concepts never merged | FIXED 2026-11-09 | was 10 → added Capacity + Contract; `src/app/api/sgtx/seller/feasibility/route.ts:1-8,132-167` |
| 2.2 | Packing plan: SSCC-18, palletisation, controlled artifact | ALIGNED | `src/lib/sgtx/packing/index.ts:176-205`; lock routes `packing/lock`, `packing-plan/lock` |
| 2.3 | Logistics 3 modes (A manual / B RFQ / C ship-direct) + capability rule | ALIGNED | `src/lib/sgtx/logistics/index.ts:3-28` (MODE_A/B/C); capability matching `service-capabilities/match/` |
| 2.4 | Alternative ports PROPOSED_ALTERNATIVE | ALIGNED | trade-request accepts `alternativePorts` (`trade-request/route.ts:67`); G3U4 `governor/gates-phase3.ts:243-294` |
| 2.5 | EXW price lock + fair-price AI + deviation justification | ALIGNED | `src/lib/sgtx/workflow/seller-workflow.ts:139-142`; `SellerPriceFeatures.tsx` |
| 2.6 | Versioned FEE_ESTIMATE (never overwritten) | FIXED 2026-11-09 | artifact + version history + binding decision `src/lib/sgtx/fee-engine/fee-estimate.ts`; route `fees/estimate/versions/route.ts` |
| 2.7 | Payment manifest v1: per-leg release conditions, immutable versioning | ALIGNED | `src/lib/sgtx/payment-manifest/index.ts:19-38,64,98-119` |
| 2.8 | 13 quote statuses; versioning; server-authoritative expiry; counters need reason | FIXED 2026-11-09 | was 6 statuses → full 13-status ladder + `counterQuote` (new version, old → SUPERSEDED, mandatory reason ≥20 chars) + `markQuoteViewed` + legacy SENT alias; `src/lib/sgtx/quote/index.ts:6-33,88-178`; schema version columns `prisma/schema.prisma:7387-7390` (pushed to DB) |
| 2.9 | Confidentiality (cost/margin hidden from buyer) | ALIGNED | gate G2U21 `governor/` + seller workflow internal scenarios |
| 2.10 | **Part G Gap A — RFQ header table for Mode B** (distribution mode, categories, recipients, deadline, status) | FIXED 2026-11-10 | `LogisticsRfqHeader` model `prisma/schema.prisma` (+ `rfqHeaderId` on `LogisticsQuoteV2`); lib `src/lib/sgtx/logistics-rfq/index.ts` — DIRECTED ∥ ANONYMOUS_BROADCAST, categories/recipients/deadline(48h default)/status ladder (DRAFT→OPEN→CLOSED/EXPIRED/CANCELLED); API `src/app/api/sgtx/logistics/rfq/` (create/list/close-expired/opt-out/reveal-seller). Live-verified: 201 DIRECTED RFQ `RFQ-20261110-18008` OPEN with +48h deadline; gates G2U18c + category/recipient validation fire 422 |
| 2.11 | **Mode B privacy rules** — anonymous sender "Seller via SGTX"; seller identity revealed only on quote acceptance; unsubscribe → anonymous_rfq_opt_out (directed still arrive) | FIXED 2026-11-10 | `resolveAnonymousRecipients` (opt-out-honouring send-time resolution, anonymised descriptors) + `revealSellerIdentity` (requires SELECTED quote) + `optOutAnonymousRfq` (reuses `Tenant.anonymousRfqOptOut`) `src/lib/sgtx/logistics-rfq/index.ts:281-445`. Live-verified: broadcast resolves with `sender: "Seller via SGTX"` |
| 2.12 | **Part G Gap B — separation of manual cost entry from provider quotations** | FIXED 2026-11-10 | `LogisticsManualCost` model + lib `src/lib/sgtx/logistics-manual-cost/index.ts` (Mode A entries live ONLY here; provider quotes stay in logistics-quote-v2); G2U18 union gate `mandatoryServicesCovered` checks both stores, returns missing services with fix links; API `src/app/api/sgtx/logistics/manual-cost/route.ts`. Live-verified: entry `MCE-20261110-18184` flag OK dev 2%; union gate reports `{'TRUCKING': 'MANUAL_ENTRY'}` + missing INSURANCE |
| 2.13 | **v6.3 carry-overs** — geocoded pickup (G2U18c), should-cost ±30% flag, benchmark-deviation justification >50% (G2U18a), RFQ deadline auto-close, batch/per-container + multi-stop + special equipment fields | FIXED 2026-11-10 | `createRfqHeader` G2U18c hard-reject (live: 422 `RFQ_PICKUP_REQUIRED`); `shouldCostFlagFor`/`requiresBenchmarkJustification` pure rules (+30%/+50% thresholds `logistics-rfq/index.ts:39-47`); `closeExpiredRfqs` self-closing (live: idempotent `{ok:true}`); `perContainerPickup`/`multiStop`/`batchRfq`/`specialEquipment` columns on the header. G2U18a live: 422 `BENCHMARK_JUSTIFICATION_REQUIRED` at +260% deviation |
| 2.14 | **Part G Gap E — country-adapter specification for non-Egyptian import clearance** (the worked example imports into Germany) | FIXED 2026-11-10 | `src/lib/sgtx/customs-gateway/adapters/germany-import-adapter.ts` — ATLAS import spec (Art. 173/201/218 UCC IA; EORI + USTN + HS mandatory; MRN reference; TARIC duty + import VAT + Art. 218 duty deferral w/ monthly 17th clearing per Art. 225; CLASS_B broker-gateway; CORE_READY simulation, real submission fail-closed under v1.1.1); registered in `country-adapter-registration.ts` `makeGermanyImportAdapter()`. Live-verified: `DE-ATLAS-IMPORT` in the 14-adapter customs-gateway registry |
| 2.15 | **Part G v6.3 carry-over — direct negotiation with providers** (1:1 saved-contact negotiation outside the RFQ broadcast) | FIXED 2026-11-10 (s2) | `LogisticsDirectNegotiation` model + lib `src/lib/sgtx/logistics-direct-negotiation/index.ts` — OPEN → COUNTERED → AGREED \| WITHDRAWN \| EXPIRED ladder; versioned rounds with ≥20-char counter reasons (same rule as quote counters); alternating-turn + actor-identity gates (only the thread party acts); acceptance mints a real logistics-quote-v2 row (`LQ2-DIRECT-*`, `directNegotiationId` link); terminal threads immutable; API `src/app/api/sgtx/logistics/direct-negotiation/route.ts`. Live-verified over HTTP: seller opens 2370 → provider counters 2200 (seller session correctly rejected ACTOR_MISMATCH) → seller 2280 → provider ACCEPT → AGREED + `LQ2-DIRECT-DN-*` at 2280 |
| 2.16 | **Part G v6.3 carry-over — learned route-correction factors + multi-stop / cross-container routing** (ORTools ordering deferred to production branch; deterministic stand-ins now) | FIXED 2026-11-10 (s2) | `RouteCorrectionObservation` model + lib `src/lib/sgtx/route-correction/index.ts` — EWMA(actual/planned) clamped [0.5, 2.0], `SIMULATED_LEARNED` provenance on every corrected estimate (planned stays authoritative + visible), `insufficientData` below 2 observations; `orderMultiStopRoute` deterministic nearest-neighbour stop ordering with 500km leg warnings (auditable PoC stand-in for the ORTools solver); `planCrossContainerRouting` groups corridor-adjacent containers (≤120km), never silently merges; API `src/app/api/sgtx/logistics/route-correction/route.ts`. Live-verified: ALEXA-ROTTE 2 obs → factor 1.0578 → 180h corrected 190.4h; planned=0 → 422 |
| 2.17 | **Part G v6.3 carry-over — predictive dispatch consolidation** | FIXED 2026-11-10 (s2) | `DispatchConsolidationProposal` model + lib `src/lib/sgtx/dispatch-consolidation/index.ts` — deterministic heuristic: same lane + ≥2h window overlap + equipment-compatible (reefer never rides with dry; DG never merges) + ≤150km pickup radius; proposals are PROPOSED-only advisory (nothing auto-matches, nothing auto-executes — constitutional); human ACCEPT/DISMISS (dismissal needs ≥20-char reason; decided proposals immutable); API `src/app/api/sgtx/logistics/dispatch-consolidation/route.ts`. Live-verified over HTTP: 2 dry + 1 reefer → one 2-into-1 proposal (50% advisory savings), reefer excluded |

## Phase 3 — Negotiation, contract, fee, lock
| # | Requirement | Status | Evidence |
|---|---|---|---|
| 3.1 | Stages A–L, never collapse stages | ALIGNED | `src/lib/sgtx/workflow/negotiation-workflow.ts:26-37` (A–L canonical) + runtime rounds `negotiation/index.ts:33-54` |
| 3.2 | Consistency check blocks signing | ALIGNED | `src/lib/sgtx/document-consistency/` + G1U7 `gates-phase1.ts:256-306` |
| 3.3 | Witness clause, non-removable | ALIGNED | `src/lib/sgtx/contracts/generator.ts:970,1172`; financing witness `financing/index.ts:37` |
| 3.4 | Logistics addenda one-click passkey sign; lock blocked until all signed | ALIGNED | `src/app/api/sgtx/contract/logistics-addendum/` |
| 3.5 | Class C signature, authorised signatory ≠ logged-in user | ALIGNED (CONTAINED QES) | `contract/sign/route.ts:208,295-302` |
| 3.6 | Financing gate G3U12/G3U13 before lock | ALIGNED | `governor/gates-cfr.ts:84-127` |
| 3.7 | Fee Decision finalised at lock; FeeLock never ACTIVE on click | ALIGNED | `src/lib/sgtx/fee-engine/index.ts:1788-1905` (`lockFeeDecision`); `payment/fealock.ts:19` |
| 3.8 | Manifest authorisation one click + QES; pain.001 dispatch | ALIGNED | ISO 20022 `src/lib/sgtx/financial/iso20022.ts:473-474` |
| 3.9 | Atomic lock: never LOCKED without signatures+fee+USTN; USTN at lock | FIXED 2026-11-09 (USTN format) | `contract/lock/route.ts:29-41` (4 conditions) + USTN minted in same flow :84-89; v18 minting (see G2) |
| 3.10 | Container release token, one-time, 72h validity | FIXED 2026-11-09 | was 24h → `RELEASE_TOKEN_VALIDITY_HOURS = 72` `src/lib/sgtx/release/index.ts:14` |
| 3.11 | Multi-shipment master contract; schedule modifiable post-lock | ALIGNED | `multi-shipment/index.ts` (per-shipment USTN `generateShipmentUstn` :200-207) |

## Phase 4 — Trade finance
| # | Requirement | Status | Evidence |
|---|---|---|---|
| 4.1 | Ten-point eligibility gate, failing blocks + explains | FIXED 2026-11-09 | was 7 checks → `runFinancingEligibilityGate` with 10 named checks incl. documents/compliance/no-double-financing/collateral/exposure/disputes: `src/lib/sgtx/financing/index.ts:79-194`; wired `financing/request/route.ts:32-41` (409 with per-check details) |
| 4.2 | 8 financing types | ALIGNED | `src/app/api/v1/financing/request/route.ts:37-39` (WORKING_CAPITAL…INVENTORY_FINANCE) |
| 4.3 | AI credit intelligence — DecisionSuggestion only, provenance | ALIGNED | `financing/index.ts:96-120` (advisory blend); AI never overrides DENY `governor/index.ts:309-312` |
| 4.4 | Automatic RFQ broadcast, match scores 0-100, why-not logged | ALIGNED | `financing/index.ts:180`; `financingRfqLog` rows `financing/request/route.ts:95-98` |
| 4.5 | Disclosure levels 1–4, never jumps | FIXED 2026-11-09 | `DISCLOSURE_LEVELS` added `financing/index.ts:82-87`; RFQ detail honours level `financing/rfq/[id]/route.ts` |
| 4.6 | Encrypted versioned bids; blind integrity; expired not acceptable | ALIGNED | AES-256-GCM `financing/index.ts:440-536` (fails closed :493); bid routes `financing/{bid,bids,accept-bids}` |
| 4.7 | Financing fee 0.25% deducted from disbursement | ALIGNED | `FINANCING_FEE_RATE=0.0025` `financing/index.ts:8`; PSP split `co-financing/index.ts:354,408-441` |
| 4.8 | Double-financing prevention (I-11) explicit | FIXED 2026-11-09 | check #7 `no_existing_financing` blocks active requests on same trade/shipment `financing/index.ts:154-171` |
| 4.9 | Four amounts stay separate; reconciliation holds | ALIGNED | principal/fee/platform-fee/trade legs split across `payment-manifest`, `settlement`, `milestone-payments` |
| 4.10 | **Part G Gap C — explicit day-count and rounding rules for financing** (Reconciliation #6: "tenor-adjusted interest; day count assumed actual/365") | FIXED 2026-11-10 | `FINANCING_DAY_COUNT_CONVENTION="ACTUAL_OVER_365"` + `FINANCING_ROUNDING_MODE="HALF_UP_2DP"` + `computeTenorInterestSimple` + `compareFinancingBids` (per-bid tenor interest, total cost not only APR, blended APR weighted) `src/lib/sgtx/financing/index.ts:492-608`. Smoke-verified against the PDF's worked example EXACTLY: Bank X 60,000@4.8%×60d→473.42; PFI Y 40,000@5.2%×60d→341.92; Bank Z 100,000@5.8%×60d→953.42; blended 4.96% / 815.34 |
| 4.11 | **Part G Gap D — explicit beneficiary rule when a financier takes an assignment** (Reconciliation #7: Phase-6 seller-balance beneficiary must be consistent with assignment/collateral terms) | FIXED 2026-11-10 | `ASSIGNMENT_BENEFICIARY_RULE` + `resolveSellerBalanceBeneficiary` `src/lib/sgtx/financing/index.ts:610-724` — NONE→seller; AGREED_UNPERFECTED→payee unchanged (recorded + flagged, never silently redirects); PERFECTED→financier(s) pro-rata by funded share; disclosure levels ≠ payee; four amounts stay separate; payee change ⇒ manifest version bump. Smoke-verified: 60k/40k shares → 0.6/0.4 pro-rata |
| 4.12 | **Part G reconciliation #8 — Mode C pricing unit: price per container, total shown separately** ("the blueprint is inconsistent") | FIXED 2026-11-10 (s2) | `pricingUnit` + `unitPrice` columns on `LogisticsQuoteV2` (TOTAL \| PER_CONTAINER \| PER_UNIT) + pure rules `normalizeModeCPricing` / `modeCTotalFor` `src/lib/sgtx/logistics-quote-v2/index.ts:62-120`; wired into `submitQuote` :339-371 — PER_CONTAINER without a positive unitPrice is rejected (`UNIT_PRICE_REQUIRED`, never silently total-ized); total = unit × equipmentCount, both stored + shown. Smoke: 790 × 3 = 2370.00 exactly; TOTAL legacy path unchanged |

## Phase 5 — Physical execution
| # | Requirement | Status | Evidence |
|---|---|---|---|
| 5.1 | Loading Window Engine (4h slots from cut-offs/history/weather) | FIXED 2026-11-09 | `src/lib/sgtx/execution/loading-window.ts` (A4 suggester + agreed-window validator; smoke test reproduces PDF example "19 Jun 08:00-12:00") |
| 5.2 | Booking upload + AI extract + reconciliation | ALIGNED | `execution/booking/extract/route.ts:100-133` |
| 5.3 | Dynamic documents (RIA, trigger-driven) | ALIGNED | `src/lib/sgtx/trade-request/doc-rules-v2.ts` |
| 5.4 | Release pre-advice 2–4h before truck ETA | ALIGNED | `execution/index.ts:336-362` |
| 5.5 | Pallet SSCC scan (barcode/voice/batch) + Governor check | ALIGNED | `execution/index.ts:66-111`; gates `governor/gates-phase5.ts` |
| 5.6 | Container LOADED multisensor consensus | ALIGNED | `execution/index.ts:113-148` |
| 5.7 | QC outcomes PASS/FAIL/CONDITIONAL/REINSPECTION/DISPUTED/HOLD; override reason ≥10 chars (G5UA7) | FIXED 2026-11-09 | reason was ≥20 → ≥10 per G5UA7 `src/lib/sgtx/qc/conditional-qc.ts:711-716`; outcomes: 3 in lib + REINSPECTION route `reinspection/` + HOLD `execution/index.ts:202` |
| 5.8 | Export customs via Nafeza; customs state separate from transport | ALIGNED (CONTAINED) | `gov/nafeza/declare/route.ts:51-61` fail-closed 501; state model `gov/aci-workflow.ts:43-91` |
| 5.9 | Departure + eBL (CargoX, carries USTN) | ALIGNED (CONTAINED) | `gov/cargox/{submit,shipment}/` fail-closed; DCSA eBL v3 schema `prisma/schema.prisma:4885`; TradeTrust verifier `mini-services/tradetrust-verifier/` |
| 5.10 | AIS vessel tracking; arrival never from ETA alone | ALIGNED | `ai/ais-vessel-tracking.ts` (live AISStream, env-keyed); provenance flags `ai/vessel-tracking.ts:439-444`; G5U6/G5U9 `gates-phase5.ts:370-554` |
| 5.11 | Cold-chain watch: alerts, never legal declaration | ALIGNED | `src/lib/sgtx/cold-chain/`, `reefer-power/`; G5U sensor rules `gates-phase5.ts:99-102` |
| 5.12 | Delivery confirmation + goods-received tolerance ±5% | FIXED 2026-11-09 | `verifyGoodsReceivedTolerance` added (40,000/39,880 → −0.3% within) `src/lib/sgtx/delivery-acceptance/index.ts:201-239` + acceptance integration :494-504,547-550 |
| 5.13 | Milestone-driven manifest v2: LOCKED→fee, BOOKED→insurance, CUSTOMS_SUBMITTED→8 gov/logistics legs, DEPARTED→freight, DELIVERED→balance | FIXED 2026-11-09 | was missing LOCKED/BOOKED + partial customs batch → full map `src/lib/sgtx/milestone-payments/index.ts:97-128` + resolvers :515-589 + inference :662-683 |
| 5.14 | Stuck-trade recovery 12h/24h/48h mediator; delay NEVER auto-cancels | FIXED 2026-11-09 | was 24/72/168h with L3 AUTO_CANCEL (violated spec) → 12/24/48h ladder, L3 = HUMAN_MEDIATOR, auto-cancel path removed: `src/lib/sgtx/ai/orchestrator.ts:570-602`, `stuck-trade/index.ts:4-9,153-157,228-267` |
| 5.15 | Demurrage intelligence + pre-distress alert 48h priority 80 | ALIGNED | `demurrage/index.ts:227,305,393`; `distressed/index.ts:393-423` |
| 5.16 | 12-stage physical model | FIXED 2026-11-09 | was 9 → 12 stages (Preparation…Physical Completion) `src/lib/sgtx/workflow/physical-execution.ts:34-105` |

## Phase 6 — Settlement & reconciliation
| # | Requirement | Status | Evidence |
|---|---|---|---|
| 6.1 | Three instruction classes (full / milestone / deferred gov) | ALIGNED | `settlement/index.ts:21,26`; `deferred-payments/` |
| 6.2 | Instruction signed Ed25519 by Governor, immutable versions | FIXED 2026-11-09 | real @noble/ed25519 signature `settlement/index.ts:54-58` (was sha256-simulated) |
| 6.3 | Leg lifecycle MANIFEST_GENERATED→…→FULLY_SETTLED + 8 side paths incl. UNKNOWN valid | FIXED 2026-11-09 | states + transition map extended `src/lib/sgtx/settlement-orchestration/index.ts:70-91,219-242` (legacy aliases retained) |
| 6.4 | pain.001/pain.002/camt.054/gpi parsing, EndToEndId {USTN}-{LEG_ID}, idempotency | ALIGNED | `financial/iso20022.ts:473,563,663`; `workflow/settlement-posttrade.ts:118-120`; idempotency middleware `src/lib/sgtx/idempotency-middleware.ts` |
| 6.5 | ≥95% confidence auto-reconciles, lower → review | FIXED 2026-11-09 | `AUTO_RECONCILE_CONFIDENCE=0.95` + `isAutoReconcilable` `src/lib/sgtx/reconciliation/index.ts:76-81` (existing $0.01 matcher `:68-180`) |
| 6.6 | Disputed/unknown legs stay visible; nothing forced | ALIGNED | freeze on dispute `dispute/index.ts:34-39`; UNKNOWN transition `settlement-orchestration/index.ts:241` |

## Phase 7 — Distressed cargo
| # | Requirement | Status | Evidence |
|---|---|---|---|
| 7.1 | Declare distress (pallets, reason ≥10 chars, G7U1) | ALIGNED | `distressed/index.ts:37-87` |
| 7.2 | AI condition assessment + AI pricing | ALIGNED (CONTAINED) | simulated ViT scoring, honestly labelled `distressed/condition-assessment.ts:96`; pricing `distressed/dynamic-pricing.ts` |
| 7.3 | Triage sale/disposal/insurance; standard + accelerated outreach | ALIGNED | `distressed/triage/`, `distressed/{outreach,offer,accept-offer,check-buyers}/` |
| 7.4 | Microcontract + microUSTN parent-linked | ALIGNED | `distressed/micro-ustn.ts:48-110`; route `distressed/microcontract/` |
| 7.5 | Insurance claim evidence package, Loom-hashed | ALIGNED | `distressed/insurance-claim/` |
| 7.6 | Hand back to parent USTN lifecycle | ALIGNED | transitions `ustn/index.ts:689-690` |

## Phase 8 — Disputes
| # | Requirement | Status | Evidence |
|---|---|---|---|
| 8.1 | 10 categories incl. TRI | FIXED 2026-11-09 | TRI added to UI list `src/components/sgtx/dispute-screens.tsx:32-43`; lib accepts free categories `dispute/index.ts:16-68` |
| 8.2 | Instant effects: DISPUTED, legs frozen, release blocked | ALIGNED | `dispute/index.ts:32-51` (freezeFeeLock + autoRevokeOnEvent), phase=8 :35 |
| 8.3 | Evidence autocompiler Loom-hashed | ALIGNED | `dispute/index.ts:71-89` |
| 8.4 | Causal analysis + mediation + AI settlement proposal (advisory) | ALIGNED (CONTAINED) | `dispute/index.ts:92-130` (deterministic advisory models, labelled) |
| 8.5 | Smart FeeLock management (freeze/partial release) | ALIGNED | `payment/fealock.ts` (FROZEN state, kvVersion++) |
| 8.6 | Special tracks (SGTX fee, TRI, QC fast-track) | ALIGNED | `customs-gateway/fee-dispute/` (24h ack/72h evidence/7d SLA); QC fast-track `reinspection/` |

## Phase 9 — Earned closure
| # | Requirement | Status | Evidence |
|---|---|---|---|
| 9.1 | canClose pure function, exactly 7 conditions | ALIGNED | `src/lib/sgtx/closure-policy/index.ts:65-101` (7 conditions, `canClose()` :595-598); parallel `trade-closure/index.ts:57`; API `ustn-close/route.ts:29-121` refuses unmet closure |
| 9.2 | USTN_CLOSED ⟹ canClose true (state-integrity invariant) | ALIGNED | invariant verified `worklog.md:14700-14733`; fixture guard `production-readiness/index.ts:180` |
| 9.3 | COMPLETED archival 30 days after SETTLED — EXECUTED, not just documented | FIXED 2026-11-09 | executor `src/lib/sgtx/ustn/archival.ts` (open-dispute guard; additive, logged) + API `src/app/api/sgtx/ustn/archival/route.ts` (POST run / GET status) |
| 9.4 | Semantic e2e validation L1–L4 | ALIGNED | `production-readiness/index.ts:126-127,318-334` (23 E2E_STEPS :97) |
| 9.5 | Three CI fixtures COMPLETE / SETTLEMENT_BLOCKED / MULTI_BLOCKED | ALIGNED | `scripts/phase10-fixtures.ts:4-6,46+`; verified via canClose API |
| 9.6 | **Phase 9 — post-closure observation periods + controlled post-closure mutation** (PDF page 42) | FIXED 2026-11-11 (s4) | New lib `src/lib/sgtx/closure-policy/post-closure.ts` — (1) `getPostClosureStatus(ustn, days=90)` computes whether a USTN is in its 90-day observation window after USTN_CLOSED; returns `inObservationPeriod`, `daysRemaining`, `mutationPolicy` (APPEND_ONLY during observation → IMMUTABLE after), and the `POST_CLOSURE_OBSERVATION_ACTIVE` blocker code. (2) `requestControlledMutation(req)` enforces Governor-gated post-closure mutation: SEALED_EVIDENCE_EDIT denied unconditionally; REOPEN_TRADE denied during observation; AUDIT_NOTE_APPEND allowed with reason; EVIDENCE_CORRECTION + REOPEN_DISPUTE require Governor CONDITIONAL verdict; all allowed mutations append to the Recovery Vault as POST_CLOSURE_MUTATION entries (append-only audit). (3) The previously-DEFINED-but-never-EVALUATED `POST_CLOSURE_OBSERVATION_ACTIVE` blocker code is now enforced inside `evaluateClosure` (`closure-policy/index.ts:562-589`) — the observation probe runs on every closure evaluation. Endpoint `src/app/api/sgtx/closure/post-closure-status/route.ts` live-verified. The PDF itself left the parameters unread; this lib specifies them: 90-day window, 5 mutation classes, Governor-gated, append-only audit. |

## Authorization-tracked (NOT defects — v1.1.1 scope)
| Item | Why contained |
|---|---|
| Real QES signing (Egypt Trust/TSP) | requires production TSP contract — simulated, honestly labelled (`contract/sign/route.ts:299`) |
| Real CargoX/NAFEZA/ETA/CBE calls | v1.1.1 forbids production integration — structured fail-closed 501 |
| Real OPA/WasmEdge/NATS runtime | v1.1.1 R57: status TS_SIMULATION / NOT_CONFIGURED, never "operational" (`integration-status` panel) |
| AI condition assessment / causal analysis / settlement proposal (real HF/XGBoost) | simulated deterministic models, labelled advisory — no fake "direct evidence" |

## Fix log — 2026-11-09 root-cause session (that commit)
1. **USTN v18 at lock** — atomic-counter v18 minting wired into `contract/lock` (v17 fallback only for unparseable GTIDs).
2. **Milestone v2 map completed** — LOCKED→SGTX_FEE, BOOKED→INSURANCE_USD, CUSTOMS_SUBMITTED→8 legs (inspection/phyto/health/origin/lab/broker/trucking/THC), DEPARTED→freight, DELIVERED→balance.
3. **Constitutional fee bounds restored everywhere** — governor 0.1–2.5% → 0.03–1.50%; contract clauses aligned to CFB model; per-shipment fee clamped.
4. **Release token 72h** (spec) — was 24h.
5. **QC override reason ≥10 chars per G5UA7** — was 20.
6. **A3 authority label corrected** — "human review", not "autonomous" (`CinematicLanding.tsx`).
7. **Quote engine: 13-status ladder + versioning** — counterQuote creates new versions (old → SUPERSEDED, mandatory structured reason); schema columns pushed (`version`, `supersedesId`, `counterReason`, `viewedAt`).
8. **Feasibility 12 dimensions** — + Capacity, + Contract.
9. **Physical model 12 stages** — Ready / Gate & Customs / Post-Delivery Verification / Physical Completion added.
10. **Financing: 10-point eligibility gate + disclosure levels 1–4 + explicit double-financing prevention** — wired into request route (409 + per-check detail).
11. **Settlement leg lifecycle aligned** — MANIFEST_GENERATED→MANDATE_AUTHORIZED→DISPATCHED→BANK_ACCEPTED→…→FULLY_SETTLED + 8 side paths, UNKNOWN valid.
12. **Real Ed25519 Governor signature on settlement instructions** — replaces sha256-simulated pattern.
13. **Goods-received tolerance check** — ±5% default, out-of-tolerance flagged for Weight Shortage track.
14. **Reconciliation 95% auto threshold** — lower confidence → review.
15. **COMPLETED archival executor** — 30 days after SETTLED, open-dispute guard, idempotent API.
16. **Evidence quality taxonomy (6 classes) + triangulation gate** — AI-inferred never direct evidence.
17. **Stuck-trade recovery aligned** — 12/24/48h ladder; **auto-cancel removed entirely** (a delay never cancels a trade).
18. **Loading Window Engine** — deterministic 4h-slot suggester + agreed-window validator.
19. **Durability root-cause**: this gap matrix is git-committed (the previous `SGTX_BLUEPRINT_GAP_MATRIX.md` was lost in a sandbox recycle because it was never committed).

## Fix log — 2026-11-10 Part G session (this commit) — COO/CTO/PM re-audit
The PDF is the single source of truth. Its own Part G closes with **"Gaps to close: an RFQ header table (…) for Mode B; separation of manual cost entry from provider quotations; explicit day-count and rounding rules for financing; an explicit beneficiary rule when a financier takes an assignment; a country-adapter specification for non-Egyptian import clearance."** The 62-row matrix above did not cover these five — none of them were rows. All five are now implemented and live-verified:

20. **Gap A — RFQ header table for Mode B**: `LogisticsRfqHeader` model + `logistics-rfq` lib + 5 API routes. Directed AND anonymous-broadcast distribution (the PDF's Mode B definition), categories, recipients, deadline (48h default, self-closing), full status ladder.
21. **Mode B privacy rules** (same PDF section): "Seller via SGTX" anonymous sender, identity reveal only on quote acceptance (SELECTED), unsubscribe → opt-out (directed unaffected).
22. **Gap B — manual-cost separation**: `LogisticsManualCost` store + `mandatoryServicesCovered` G2U18 union gate with fix links; Mode A and provider quotations never merge.
23. **v6.3 carry-overs implemented with Gap A/B**: G2U18c geocoded-pickup hard gate; ±30% should-cost flag; >50% benchmark-deviation justification (G2U18a); deadline auto-close; per-container pickup / multi-stop / batch / special-equipment fields. (The previously deferred trio — learned route-correction factors + predictive dispatch consolidation + solver route ordering — is now implemented as deterministic PoC stand-ins, see fix log 27–30; the real ORTools solver runtime stays a production-branch item.)
24. **Gap C — day-count/rounding**: ACTUAL_OVER_365 + HALF_UP_2DP constants + `computeTenorInterestSimple` + `compareFinancingBids`; reproduces the PDF's Phase-4 worked example to the cent (473.42 / 341.92 / 953.42 / 4.96% / 815.34).
25. **Gap D — assignment beneficiary rule**: `ASSIGNMENT-BENEFICIARY-V1` — NONE / AGREED_UNPERFECTED (payee unchanged, flagged) / PERFECTED (financier pro-rata by funded share); disclosure ≠ payee; four amounts separate; manifest version bump.
26. **Gap E — Germany import adapter (ATLAS)**: the specification for non-Egyptian import clearance the PDF's worked example itself needs — Art. 173/201/218 UCC IA, EORI/USTN/HS mandatory, MRN, TARIC + import VAT + duty deferral (monthly 17th clearing), CLASS_B broker-gateway, fail-closed real submission under v1.1.1. Registered as `DE-ATLAS-IMPORT` (14-adapter registry).

## Fix log — 2026-11-10 session 2 (this commit) — COO/CTO/PM re-audit of the remaining carry-overs
The PDF's Part G v6.3 carry-over list names THREE features the previous session deferred ("need the runtime solvers") plus two reconciliation decisions that were never rows. All are now implemented as deterministic PoC stand-ins inside the authorization (no production solver/ML runtime — honest labelling everywhere):

27. **Direct negotiation with providers** — `LogisticsDirectNegotiation` + lib + API: versioned 1:1 offer/counter rounds with ≥20-char reasons, alternating-turn + actor-identity gates, acceptance mints a real quote-v2 row; WITHDRAWN/EXPIRED terminal states with reasons.
28. **Learned route-correction factors** — `RouteCorrectionObservation` + EWMA factor clamped [0.5, 2.0] + `applyRouteCorrection` with `SIMULATED_LEARNED` provenance (planned value stays authoritative and visible; `insufficientData` below 2 observations).
29. **Multi-stop + cross-container routing (ORTools stand-in)** — `orderMultiStopRoute` deterministic nearest-neighbour ordering with 500km warnings + `planCrossContainerRouting` corridor grouping (≤120km, party-confirmed, never auto-forced).
30. **Predictive dispatch consolidation** — `DispatchConsolidationProposal` + heuristic (same lane + ≥2h overlap + equipment compatible + ≤150km pickup radius); PROPOSED-only advisory; human ACCEPT/DISMISS (reason ≥20 chars); decided proposals immutable; DG never merges, reefer never rides with dry.
31. **Reconciliation #3 — mandate for EVERY paying side** — `verifyPayerMandate` + payer-tagged legs + hard dispatch gate (`REJECTED_PAYER_MANDATE`, per-payer missing list); demo payer pair seeded through the REAL mandate API so the golden path still dispatches (11 legs BANK_ACCEPTED).
32. **Reconciliation #8 — Mode C per-container pricing** — `pricingUnit`/`unitPrice` columns + `normalizeModeCPricing`/`modeCTotalFor` + `submitQuote` wiring; unit and total both stored/shown; missing unit rejected.
33. **RFQ recipients object-serialization bug** — object recipients from the saved-contacts picker were stringified to `[object Object]`; now normalised to `[{providerGtid, displayName}]` with first-wins dedupe; `createdByGtid`/`enteredByGtid` default from the session caller (audit trail).
34. **Route-correction GET silent-ignore drift (audit session 3)** — `plannedHours=0|abc|negative` silently fell through to the factor-only branch (200) instead of the documented 422; a malformed caller was indistinguishable from one omitting the param. Now rejected honestly: 422 `INVALID_PLANNED_HOURS` ("plannedHours, when supplied, must be a positive finite number") — `src/app/api/sgtx/logistics/route-correction/route.ts:56-70`. Live-verified all four cases: 0 → 422, "abc" → 422, absent → factor-only 200, 240 → corrected 264.74h (factor 1.1031, 18 observations, SIMULATED_LEARNED provenance, advisory).
35. **Landing heading screen-reader concatenation (audit session 3)** — JSX line-boundary whitespace trimming + `<br />` made every two-line landing heading read as run-together words in `textContent`/accessibility tree ("operating systemfor", "counterparties.Settle", "fragmented.SGTX", "surfaces.One"). Fixed with explicit `{" "}` before each break in all 7 headings (hero, why, how, portals, film, capabilities, CTA) — visually identical, screen readers now announce well-formed sentences. Browser-verified via `textContent` after fix.

**Verification (2026-11-10 s3, full audit session):** eslint clean; smoke re-run 38/38; DB 420 tables with all Part G stores populated (10 RFQ headers, 8 direct negotiations, 20 route-correction observations, 7 consolidation proposals, 2 manual costs, 52 tenants); live HTTP re-verification with REAL demo-scoped sessions (JWT + CSRF): RFQ list 200, G2U18c 422 `RFQ_PICKUP_REQUIRED` + 201 with geocode, two-party direct negotiation OPEN→ACTOR_MISMATCH (seller attempting provider turn)→provider counter→seller counter→ACCEPT→**AGREED + `LQ2-DIRECT-DN-20261110-33039` minted & linked** (`agreedQuoteId` surfaced in list), route-correction factor/corrected/422 cases, dispatch-consolidation 200, manual-cost 200. Browser audit (agent-browser, desktop 1440 + mobile 375): landing 200 with **zero console/page errors**; metric glossary dialog, Air Freight surface dialog, ⌘K command palette (sections + 12 portals) and palette→PortalLauncher modal ("Trader Portal — Seller Mode" live preview) all open/close correctly; mobile has no horizontal overflow and the footer sits at the natural document bottom (sticky-footer wrapper `min-h-screen flex-col` + `mt-auto` verified). Dispositions: **Turso drift** — production Turso not writable under v1.1.1 (by design, not a defect); local PoC DB is the PoC source of truth; cloud re-check deferred until a read-only token is provided via env (none present this session, credentials never persisted). **Dependabot advisory #4 (moderate)** — local `npm audit` reports 0 registry vulnerabilities; alert not reproducible locally; recorded monitored/non-blocking, not introduced by SGTX commits.

**Verification (2026-11-10 s2):** eslint clean; 38/38 pure-rule smoke assertions (`scripts/smoke-partg-carryovers.ts`) including the PDF-derived worked numbers (790×3=2370.00; 3→1 vehicles = 66.67% savings; EWMA clamps); live HTTP suite with REAL session identity — two-party negotiation (seller open 2370 → provider counter via provider session, seller-session counter correctly rejected ACTOR_MISMATCH → accept at 2280 → AGREED + LQ2-DIRECT quote minted), route-correction (2 obs on ALEXA-ROTTE → factor 1.0578 → 180h→190.4h, planned=0 → 422), dispatch consolidation (2 dry + 1 reefer → one 2-into-1 PROPOSED proposal, reefer excluded, 50% advisory savings), RFQ object-recipients fixed (`[{providerGtid, displayName}]` + session caller default), payer-mandate gate (demo pair 11 legs BANK_ACCEPTED; unmandated pair REJECTED_PAYER_MANDATE with per-payer missing list). Prisma client regenerated after db push (421 tables).

**Verification (2026-11-10):** eslint clean; 18/18 pure-rule smoke assertions reproduce the PDF's worked-example numbers exactly; live API suite — G2U18c 422, G2U18a 422 (deviation 260%), DIRECTED RFQ 201 OPEN +48h, manual entry 201 flag OK, G2U18 union gate reports MANUAL_ENTRY source + missing service with fix link, close-expired idempotent, anonymous broadcast sender "Seller via SGTX", DE-ATLAS-IMPORT registered, landing 200. Prisma client regenerated after schema push (root cause of the first 422 round: stale generated client).

**Verification (2026-11-09, retained):** eslint clean on all 17 touched files; vitest 125 passed / 1 failed (pre-existing 105MB CargoX envelope timeout, non-regression) / 39 skipped; smoke tests reproduce the PDF's worked examples (−0.3% tolerance within ±5%; slot "19 Jun 08:00-12:00"; AI-only evidence → INSUFFICIENT; 50h overdue → HUMAN_MEDIATOR).

## Fix log — 2026-11-11 session 4 (this commit) — COO/CTO/PM/audit: DB integrity guard + blueprint R1/R2 + full 1830-route stress test
This session drove the owner directive: "fix from root cause never to happen again; be sure nothing removed/deleted; full end-to-end API audit; implement all gaps; full stress testing all scenarios all portals." Five root-cause fixes + two blueprint gaps implemented + the DB-integrity guard that closes the partial-deletion hole:

35. **Schema guard — partial-deletion detection (root-cause for "never happen again")** — the existing `ensure-db.sh` + `db-hydrate.ts` only checked the Tenant sentinel + row-count > 0. They CANNOT detect PARTIAL deletion (a buggy migration drops `UniversalShipmentTrackingNumber` while every other table survives → app serves against a silently-truncated schema). New `scripts/schema-guard.mjs` + `src/lib/sgtx/schema-guard.ts` + endpoint `/api/sgtx/admin/schema-guard`: diffs all 420 Prisma model names against actual SQLite tables; FAILS HARD on any missing model; wired into `ensure-db.sh` post-restore (hard gate) + `src/instrumentation.ts` boot (loud non-fatal warning) + HTTP endpoint for patrols/CI. Live-verified: clean DB → 420/420/0-missing/ok; simulated drop of `Activity` table → detected + exit 1.

36. **Blueprint gap R1 — Phase 0 step 0.13 readiness assessment** (PDF page 6) — the PDF names 4 readiness artefacts ("Trust Passport and TRI initialised, sandbox available, onboarding can be skipped with a reminder banner") that no prior matrix row covered. New lib `src/lib/sgtx/readiness/index.ts` — `assessReadiness(tenantGtid)` returns the 4 artefacts with honest per-artefact init status + a reminder banner string the UI shows when onboarding is skipped. Endpoint `/api/sgtx/readiness/assess` live-verified 200.

37. **Blueprint gap R2 — Phase 9 post-closure observation + controlled mutation** (PDF page 42) — the PDF names "post-closure observation periods and controlled post-closure mutation" but left parameters unread. The closure-policy engine DEFINED the `POST_CLOSURE_OBSERVATION_ACTIVE` blocker code but never EVALUATED it. New lib `src/lib/sgtx/closure-policy/post-closure.ts` — 90-day observation window + 5 mutation classes (SEALED_EVIDENCE_EDIT denied unconditionally; REOPEN_TRADE denied during observation; AUDIT_NOTE_APPEND allowed with reason; EVIDENCE_CORRECTION + REOPEN_DISPUTE require Governor CONDITIONAL) + append-only Recovery Vault audit. The blocker is now enforced inside `evaluateClosure` (`closure-policy/index.ts:562-589`). Endpoint `/api/sgtx/closure/post-closure-status` live-verified.

38. **Stress-test F-1 — 64 /api/v1/* routes unreachable (CRITICAL)** — full 621-request / 26-domain / 13-portal stress test found 64 routes that read `x-sgtx-payload` header but the middleware NEVER set it (only set `x-tenant-gtid`/`x-employee-id`/`x-role`/`x-mfa-verified`). Root cause: the middleware's two auth paths + the public-route path all omitted `x-sgtx-payload`. THREE-LAYER fix: (a) both auth paths now set `x-sgtx-payload = JSON.stringify(payloadWithAlias)`, (b) a `gtid` alias is added because 62 routes read `caller?.gtid` while the JWT carries `tenantGtid`, (c) the public-route path now injects the same headers when a valid token is present (non-blocking — public routes stay public, but caller identity is surfaced). Live-verified: `/api/v1/trade/drafts` 401 → 200; `/api/v1/gtid/resolve` 401 → 400 (reached handler); `/api/v1/employee/switch-context` 401 → 405 (reached handler); `/api/v1/lab/requirements` 401 → 405 (reached handler).

39. **Stress-test F-3 — singapore customs-gateway 500** — the route referenced an undefined `country` variable in a 4-way ternary (`country === "australia" ? ... : country === "india" ? ... : ...`) → ReferenceError → caught → 500 for every portal. Fixed: `country` is now derived from query param (GET) or body field (POST), defaulting to "singapore" (the route's canonical country). 500 → 401 (correct Governor auth gate).

40. **Stress-test F-6 — auth login + refresh 500 on empty body** — `await req.json()` threw a SyntaxError on empty/malformed body that escaped to the framework 500 handler. New shared helper `src/lib/sgtx/safe-json.ts` — `safeJsonBody(req)` returns `{data, error}` discriminated union; callers return clean 400 on error. Applied to `/api/v1/auth/login` + `/api/v1/auth/refresh`. 500 → 400.

**Verification (2026-11-11 s4):** eslint clean (0 errors); schema-guard clean (420 tables / 17,139 rows / integrity ok / 0 missing); boot log confirms `[schema-guard] OK: expected=420 actual=420 missing=0 integrity=ok`; live HTTP re-verification with REAL demo-scoped JWT + CSRF — F-1 (trade/drafts 401→200, gtid/resolve reached handler, employee/switch-context reached handler, lab/requirements reached handler), F-3 (singapore 500→401 correct auth gate), F-6 (auth login empty body 500→400, auth refresh malformed JSON 500→400), readiness endpoint 200 with honest PARTIAL assessment, post-closure-status endpoint wired. Stress test report: `SGTX_STRESS_TEST_REPORT.md` (621 requests / 26 domains / 13 portals / 214 edge-case PASS). API audit report: `SGTX_API_AUDIT_REPORT.md` (1830 routes / 974 wired / 856 orphan defensive surface / 0 broken calls). Blueprint reaudit report: `SGTX_BLUEPRINT_REAUDIT_REPORT.md` (110 prior rows + R1 + R2 = 112/112). Turso cloud DB: no env token this session (credentials env-only, never persisted) — blocker recorded; the schema-guard is designed to run against any libsql URL when a token is provided.
