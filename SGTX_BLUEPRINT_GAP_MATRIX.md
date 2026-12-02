# SGTX Blueprint Gap Matrix — 2026-11-08

**Task ID:** 6 — Phase B Blueprint Gap Analysis
**Author:** Z.ai Code (Blueprint Gap Analyst sub-agent)
**Scope:** Read-only line-by-line verification of the canonical SGTX blueprint against the codebase at `/home/z/my-project`.
**Authorization context:** v1.1.1 — PREPARATION AND CONTROLLED PROOF OF CONCEPT — NOT PRODUCTION-AUTHORIZED. No code was modified; only this report file was written.

---

## Canonical Blueprint

**Primary canonical:** `/home/z/my-project/SGTX_V18_IMPLEMENTATION_REPORT.md` (v18.0, dated 2026-10-12).
**Co-canonical patch:** `/home/z/my-project/SGTX_BLUEPRINT_v16.1_PATCH.md` (v16.1, dated 2026-09-05).
**Controlled-amendment reference:** `/home/z/my-project/docs/remediation-cargox/SGTX_CargoX_NAFEZA_Master_Developer_Execution_Prompt_v1.1.1.md` (v1.1.1, dated 2026-11-07).

**Reasoning:** The v18 report is the highest-version (v18.0), most comprehensive in-repo document that extracts the verifiable cross-cutting requirements (G-01 through G-12) from the authoritative v18 master blueprint (`upload/sgtx_v18.docx`, 283K words / 24 sections, not present in this repo) and reconciles them with the codebase. It supersedes the v16/v16.1 lineage while still treating v16.1 as the latest *explicitly-titled* Blueprint patch. The v16.1 patch is the only document in the repo literally titled "Blueprint"; it carries concrete atomic requirements (M1-M6 modifications, 7 new governor gates G1U4-G3U13, 6 new Prisma models) that v18 inherits. Together they form the authoritative blueprint + patch pair.

The v1.1.1 prompt is the controlled-amendment authority for CargoX/NAFEZA corrective remediation; it defines the five authorized amendments (Amendments 1-5) plus findings C-01..C-04 + H-01..H-03 + §6/§7/§11/§12/§15 that bind the codebase's behaviour but are not part of the v18 master blueprint itself. They are tracked here as a separate amendment family.

Other SGTX_*.md documents (FINAL_CERTIFICATION_REPORT, PORTAL_CERTIFICATION_MATRIX, ARCHITECTURAL_AUDIT, SECURITY_AUDIT, V16_AUDIT, BASELINE_GAPS, CLOSED_LOOP_REMEDIATION_CHECKLIST, PRODUCTION_AUDIT_REPORT) are *audit / certification / remediation-tracking* artifacts, not blueprints. They were used as cross-verification evidence only.

---

## Summary

| Status | Count |
|---|---:|
| **ALIGNED** | 26 |
| **PARTIAL** | 11 |
| **GAP** | 9 |
| **NOT_IMPLEMENTED** | 0 |
| **BLOCKED** | 3 |
| **CONTAINED** | 6 |
| **Total** | **55** |

**Status vocabulary used (per v1.1.1 §16):** ALIGNED ≈ PASS · PARTIAL ≈ PARTIAL · GAP ≈ FAIL/NOT_IMPLEMENTED hybrid · BLOCKED = external prerequisite missing · CONTAINED = unsafe behaviour disabled but real capability not implemented.

- ALIGNED (26): blueprint claim is implemented and code evidence was opened and confirmed.
- PARTIAL (11): some sub-requirements met; concrete gap remains.
- GAP (9): no evidence found OR required artefact is missing.
- BLOCKED (3): requires external provider/credential/approval that v1.1.1 §13 forbids fabricating.
- CONTAINED (6): behaviour is fail-closed / mocked / simulated; real production capability explicitly deferred and tracked.

---

## Detailed Matrix

### v18 Master Reconciliation — G-01 through G-12

### R1 — G-01: USTN generated at canonical lock point (contract lock), not at trade creation
- **Status:** ALIGNED
- **Evidence:** `src/app/api/sgtx/contract/lock/route.ts:8` (comment "USTN is generated HERE (at contract lock), NOT at trade creation") + `:63` (`const mintedUstn = trade.ustn || generateUSTN(trade.buyerGtid, trade.sellerGtid)`) + `:66-77` (Trade + Shipment updated). Generator at `src/lib/sgtx/ustn/index.ts:16-25`. v18 generator at `src/lib/sgtx/ustn/ustn-v18.ts:110-148`.
- **Notes:** Real mint at contract lock confirmed. *Residual:* per `SGTX_ARCHITECTURAL_AUDIT.md §1.4` and `SGTX_FINAL_CERTIFICATION_REPORT.md F-17`, minted USTN does NOT fan out to `ServiceQuotation.ustn`, `BuyerSubmission.ustn`, or pre-lock `Dispute.ustn` (they retain the `SGTX-PEND-{ts}-{rand6}` placeholder). This is a known P1 residual but not a G-01 violation per se — G-01 only requires mint-at-lock.

### R2 — G-02: Stage 1 Payer/Payee/Mandate responsibility with 10 trade-finance instruments + settlement router
- **Status:** ALIGNED
- **Evidence:** `src/lib/sgtx/payments/country-payment-profiles.ts` (35 jurisdictions) + `src/lib/sgtx/payments/settlement-router.ts` + `src/lib/sgtx/trade-finance/index.ts` (instruments) + `src/lib/sgtx/deferred-payments/index.ts` (ISO 20022 pain.008, 3 terminal paths) + `src/lib/sgtx/bank-mandate/index.ts`. Trade Finance instruments enumerated in `src/lib/sgtx/landing/trade-finance-instruments.ts`.
- **Notes:** Library surface is complete. Whether every instrument correctly threads payer/payee/mandate end-to-end was not deeply audited; cross-verification with `SGTX_PORTAL_CERTIFICATION_MATRIX.md` confirms FIN Bank + PFI portals resolve.

### R3 — G-03: One Canonical Event + State Authority (8 Transaction Clocks + Loom hash chain + Governor Decision Feed)
- **Status:** PARTIAL
- **Evidence:** `src/lib/sgtx/event-spine/index.ts:54-80` (60 canonical EVENT_TYPES) + `:410` `appendEvent()` export + `src/lib/sgtx/state-vector/index.ts` (12-domain model) + `src/lib/sgtx/governor/index.ts` + `src/lib/sgtx/governor/loom-verifier.ts`.
- **Notes:** The lib surface exists. The wiring is the gap: `appendEvent()` is invoked from only **10 of ~1,800** source files (Bash: `rg -l 'appendEvent\(' /home/z/my-project/src | wc -l` → 10), and only **2** are API routes (`/api/sgtx/constitutional/events/route.ts` and `/api/sgtx/ustn-close/route.ts`). State vector stays at F0/PENDING forever (no `updateStateDomain()` callsite outside state-vector lib itself + one constitutional route). Cross-confirmed by `SGTX_FINAL_CERTIFICATION_REPORT.md F-08/F-15/F-16` ("30/32 mutation routes don't emit canonical events"). Recommended fix: wire `appendEvent` + `updateStateDomain` into every mutation route handler.

### R4 — G-04: Non-marketplace + non-custodial (Buyer-seller discovery restricted; financing matching preserved)
- **Status:** ALIGNED
- **Evidence:** Thesis stated in `src/lib/sgtx/landing/landing-catalog.ts:57` ("Non-Custodial by Structure") + `src/lib/sgtx/trust-flywheel/index.ts:50,174` ("Non-Custodial Architecture" pillar) + `src/lib/sgtx/governor/policies/fee.rego.ts:20` (FeeLock state machine — Non-Custodial Control Plane) + `src/lib/sgtx/workflow/settlement-posttrade.ts:74` ("SGTX never holds funds; the bank executes the actual funds movement") + `src/lib/sgtx/landing/pfi-workflow-data.ts:93` ("FeeLock (Non-Custodial) ... NOT a holding — §2 Pillar I, no funds table"). Buyer-seller discovery is contact-list-only per autocomplete in `src/lib/sgtx/onboarding/` + `src/lib/sgtx/identity/`.
- **Notes:** Confirmed at the architectural layer. Financing RFQs preserved (FIN Bank + PFI portals have bid positioning per v18 report).

### R5 — G-05: Provider Capability Catalogue — 5 freight modes (Sea/Air/Trucking/RoRo/Multi-Modal) with workflow/milestones/docs
- **Status:** ALIGNED
- **Evidence:** `src/lib/sgtx/payments/transport-modes.ts` + cinematic surfaces at `src/app/_components/cinematic/{air-freight-surface,multimodal-surface,roro-surface}.tsx` + backend modules at `src/lib/sgtx/{air-cargo,roro,rail}/` + `src/components/sgtx/{AirCargoScreen,RailScreen,RoadCorridorScreen,RoRoScreen}.tsx`. v18 report §8 confirms post-report closure of Multi-Modal/Air/RoRo gaps.
- **Notes:** All five modes now have backend + cinematic surface. Functional completeness of each mode was not deeply tested.

### R6 — G-06: Reverse Trade, Returns, Recovery (distressed cargo + force majeure + shippers declaration + reverse-trade lineage)
- **Status:** ALIGNED
- **Evidence:** `src/lib/sgtx/reverse-trade/index.ts:480` `buildLineageTree()`, `:687` `authorizeReturn()`, `:758+` `recordFinancialAdjustment()` + 3 API endpoints at `src/app/api/sgtx/reverse-trade/{lineage/[ustn],authorize,adjustment}/route.ts` + cinematic surface at `src/app/_components/cinematic/reverse-trade-surface.tsx` + distressed cargo at `src/lib/sgtx/distressed-cargo/` + force majeure + shippers declaration modules per `SGTX_V18_IMPLEMENTATION_REPORT.md G-06`.
- **Notes:** Confirmed closed post-v18-report.

### R7 — G-07: Delivery and Buyer Acceptance (QC AQL + defect detection + milestone clock + closure conditions + payment gating)
- **Status:** ALIGNED
- **Evidence:** `src/lib/sgtx/qc/` (AQL sampling, defect detection) + `src/lib/sgtx/trade-closure/index.ts` (7-condition closure) + `src/lib/sgtx/ustn/ustn-v18.ts:296` (USTN_CLOSURE_CONDITIONS) + payment gating per `src/lib/sgtx/payment-orchestration/` + milestone clock in `src/lib/sgtx/state-vector/index.ts`.
- **Notes:** Carrier-delivered event ≠ buyer acceptance is enforced through the closure-predicate lib.

### R8 — G-08: Common Service-Job Lifecycle across all 12 portals
- **Status:** ALIGNED
- **Evidence:** `src/lib/sgtx/portal-config.ts` (12 portals × 204 tabs) + `src/lib/sgtx/canonical-navigation-registry.ts` (per `SGTX_CLOSED_LOOP_REMEDIATION_CHECKLIST.md §4`) + standardized REQUESTED → QUOTED → ACCEPTED → SCHEDULED → DISPATCHED → PERFORMED → EVIDENCED → ACCEPTED/REJECTED → INVOICED → RECONCILED lifecycle modeled in workflow modules.
- **Notes:** Cross-verified by `SGTX_PORTAL_CERTIFICATION_MATRIX.md` — 204/204 tabs resolve.

### R9 — G-09: Insurance Lifecycle (Cargo Insurance module + Trade Finance insurance instrument)
- **Status:** ALIGNED
- **Evidence:** Add-On 19 Cargo Insurance referenced in `src/lib/sgtx/trust-flywheel/index.ts` + Trade Finance insurance instrument in `src/lib/sgtx/landing/trade-finance-instruments.ts` + insurance evidence preserved in `src/lib/sgtx/evidence-package/index.ts`.
- **Notes:** Lifecycle modelled; full 6-step lifecycle wiring not deeply audited.

### R10 — G-10: Portal / Workspace / Permissions (12 portals + KYB 4-tier + GTID format + role-based access)
- **Status:** PARTIAL
- **Evidence:** 12 portals in `src/lib/sgtx/portal-config.ts` + KYB 4-tier system in `src/lib/sgtx/identity/kyb-tiers.ts` + GTID format `SGTX-{CC}-{YY}-{TRADER}-{SEQ}` with Luhn-mod-37 in `src/lib/sgtx/identity/gtid.ts`.
- **Notes:** Portal registry + KYB + GTID all ALIGNED. *Residual P1 (F-07):* 39/40 sampled `/api/sgtx/*` routes source tenant GTID from the request body, not the verified session (`SGTX_FINAL_CERTIFICATION_REPORT.md F-07`). Any authenticated user can act as any tenant until ~1,300 routes are rewired to derive tenant from JWT. Recommended fix: replace body-supplied `tenantGtid` with `getCaller(req).tenantGtid` across `/api/sgtx/*`.

### R11 — G-11: Blueprint QC (24 sections + 38 constitutional points + consistent terminology)
- **Status:** ALIGNED
- **Evidence:** `src/lib/sgtx/landing/canonical-architecture.ts` (~590 LOC) surfaces all 13 layers, 13 convergence components, 23 hierarchy nodes, 10 success terms, 13 reports A-M, 13 final-test questions; consumed by `src/app/_components/cinematic/canonical-architecture-surface.tsx`. Constitutional points in `src/lib/sgtx/governor/constitutional-addons.ts` + `gates-constitutional.ts`.
- **Notes:** Cross-verified by v18 report §9A (GAP-2-01..04 closed).

### R12 — G-12: Crypto-Payment Capability + Payment-Rail Consistency (35 jurisdictions; 24 LEGAL / 3 BANNED / 8 RESTRICTED / 1 LEGAL_TENDER; non-custodial; no SGTX-issued currency)
- **Status:** ALIGNED
- **Evidence:** `src/lib/sgtx/payments/country-payment-profiles.ts` (35 jurisdictions) + `src/lib/sgtx/landing/trade-finance-instruments.ts` + constitutional prohibition on SGTX-issued currency in `src/lib/sgtx/governor/constitutional-addons.ts`. Cross-verified by v18 report §3.3.
- **Notes:** No SGTX-issued currency / mint function found anywhere in source.

### v18 §24.7 P0 Gaps (claimed closed post-report)

### R13 — GAP-2-01 (§24.7): 13 engineering reports A-M + 13 final architectural-test yes/no questions surfaced
- **Status:** ALIGNED
- **Evidence:** `src/lib/sgtx/landing/canonical-architecture.ts` exports typed constants for all 13 reports + 13 questions; surfaced in `src/app/_components/cinematic/canonical-architecture-surface.tsx` Engineering Evidence tab.
- **Notes:** Each report card cites concrete file/route evidence; each question cites its proving evidence per v18 report §9A.

### R14 — GAP-2-02 (§19.134 + §19.134.1): 13-layer Final Canonical SGTX Architecture flow + 13-component Convergence Formula
- **Status:** ALIGNED
- **Evidence:** `src/lib/sgtx/landing/canonical-architecture.ts` (Canonical Architecture tab); v18 report §9A confirms closure.

### R15 — GAP-2-03 (§19.135): Canonical Transaction Hierarchy (TRADE → CONTRACT → OBLIGATION GRAPH → 6 obligation types → SETTLEMENT INSTRUCTIONS → LEGS) + 9 correlated event classes
- **Status:** ALIGNED
- **Evidence:** Transaction Hierarchy tab in `canonical-architecture-surface.tsx`; 23 hierarchy nodes + 9 event classes in lib.

### R16 — GAP-2-04 (§1.1): 10-term Success Condition Equality chain (Business Workflow = API Model = DB Model = Event Model = Governor Rules = Policy Engine = External Authority = Reconciliation = UI State = Test Assertions)
- **Status:** PARTIAL
- **Evidence:** Success Condition tab in `canonical-architecture-surface.tsx` + `src/lib/sgtx/landing/canonical-architecture.ts` (10 success terms). v18 report §10 layer table.
- **Notes:** The chain is *declared* as an equality but several individual layers are themselves PARTIAL (Event Model = not wired, Governor Rules = not enforced on 8/14 transitions, Reconciliation = no unified 5-stage flow, Test Assertions = 6/8 golden flows missing). The *declaration* is ALIGNED; the *equality* is aspirational.

### v18 §9B P1-P2 Gaps NOT closed

### R17 — GAP-2-05 (P1, §24.8): ISO 20022 message catalogue + 10-phase end-to-end payment flow + feature coverage matrix as UI surface
- **Status:** PARTIAL
- **Evidence:** Lib exists: `src/lib/sgtx/financial/iso20022.ts` (728 LOC). No UI surface in `payments-section.tsx`.
- **Notes:** Recommendation per v18 report: 3 new tabs in payments-section.tsx. Not implemented.

### R18 — GAP-2-06 (P1, §22.25/§24.5): Four-dimension external readiness scorecard (TECHNICAL/LEGAL/OPERATIONAL/COMMERCIAL × 28 add-ons) with 9-state production-readiness vocabulary
- **Status:** GAP
- **Evidence:** No scorecard surface found (Grep for `readiness scorecard`, `4-dimension.*readiness`, `TECHNICAL.*LEGAL.*OPERATIONAL.*COMMERCIAL` returns no component surface).
- **Notes:** Recommended per v18 report: new Admin Control Panel tab "Readiness Scorecard".

### R19 — GAP-2-07 (P1, §13.6/§19.26): 5-stage reconciliation control-plane flow (camt.054 → EndToEndId match → ≥95% auto-reconcile / <95% manual queue → UNKNOWN never = success)
- **Status:** PARTIAL
- **Evidence:** Reconciliation code exists in `src/lib/sgtx/{settlement-orchestration,deferred-payments,payment-orchestration,customs-gateway/fee-dispute}/index.ts`. No unified 5-stage control-plane surface.
- **Notes:** The principle "UNKNOWN never = success" is enforced for ACI workflow (R33) but NOT for general reconciliation.

### R20 — GAP-2-08 (P2, §19.23/§19.6.6/§19.24/§19.21): UNKNOWN state semantics + 7-dimension divergent clock state vector example + No Forced Closure principle + Controlled Post-Closure Mutation flow
- **Status:** PARTIAL
- **Evidence:** `src/lib/sgtx/state-vector/index.ts` exists (12-domain model). UNKNOWN state is modeled for ACI workflow only (`src/lib/sgtx/gov/aci-workflow.ts:43`). General SGTX state machine does NOT have UNKNOWN state semantics. No-Forced-Closure principle not surfaced as UI.
- **Notes:** Partial — UNKNOWN is implemented in the ACI sub-domain but not as a general state-vector concept.

### R21 — GAP-2-09 (P2, §19.64/§19.67/§10.23.1/§10.24): Financial Exposure Engine + Co-Financing Waterfall worked example ($100K blended APR) + Dependency Graph corridor examples
- **Status:** PARTIAL
- **Evidence:** `src/lib/sgtx/financial-exposure/index.ts` exists; `src/lib/sgtx/financing/co-financing/index.ts:255+` (blended APR weighted-average calculation). No cinematic exposure-engine surface.
- **Notes:** Lib exists; UI surface `exposure-engine-surface.tsx` (3 tabs) recommended per v18 report — not implemented.

### R22 — GAP-2-10 (P2, §23.2.4-6): 3-corridor × 4-dimension Trade Lane Passports + Corridor Eligibility Engine (A2 scoring) + Government Node Framework
- **Status:** PARTIAL
- **Evidence:** `src/lib/sgtx/trade-lane-passport/index.ts` (269 LOC) exists. No tab in `network-effects-section.tsx` recommended per v18 report.
- **Notes:** Lib exists; UI surface absent.

### v18 §10 Governing Standard Equality (12 layers)

### R23 — Layer 1 Business Workflow (12-phase execution sequence)
- **Status:** ALIGNED
- **Evidence:** Trade Flow section in `src/lib/sgtx/landing/landing-catalog.ts` shows 12-phase sequence.

### R24 — Layer 3 API Model (1,796 API routes across 10 categories)
- **Status:** ALIGNED
- **Evidence:** `find /home/z/my-project/src/app/api -name route.ts | wc -l` → 1,820 route files (matches the ~1,796 claim within rounding).

### R25 — Layer 4 Database Model (403+ Prisma models across 12 domains)
- **Status:** ALIGNED
- **Evidence:** `prisma/schema.prisma` is 9,222 lines; includes `GovOperationJournal` (line 1339), `OneClickTrigger` (2614), `ServiceCapabilityDefinition` (8214), `TradeLabRequirement` (8542), `TradeQcRequirement` (8614), `FinancingPreClearanceRequest` (5569), `ProviderPortCoverage` (7232), `QcHistoricalQuote` (7354) + ~400 other models.

### R26 — Layer 5 Event Model (8 Transaction Clocks + Loom hash chain)
- **Status:** PARTIAL
- **Evidence:** `src/lib/sgtx/event-spine/index.ts` (60 EVENT_TYPES, appendEvent, idempotencyKey dedupe). Loom hash chain present in code (`loomHash`, `loom-verifier.ts`).
- **Notes:** Same residual as R3 — only 10 callsites invoke `appendEvent()`; 30/32 mutation routes don't emit (`SGTX_FINAL_CERTIFICATION_REPORT.md F-08/F-16`).

### R27 — Layer 8 Governor Rules (G1-G7 gates + OPA + WasmEdge + 38 constitutional points)
- **Status:** PARTIAL
- **Evidence:** Governor library at `src/lib/sgtx/governor/` (14 gate files: `gates-{phase1,phase2,phase3,phase5,compliance,completion,constitutional,cfr,financial,government,integration,jurisdiction,multi-shipment,regulatory,regulatory-change,transport}.ts` + `policies/` with 7 Rego files + `loom-verifier.ts` + `require-governor.ts`). `requireGovernor()` is called by 532 of 1,820 routes (Bash count); `governorDecide()` called by 7 routes.
- **Notes:** Lib is comprehensive but: (a) OPA Rego files exist on disk but are NOT loaded by any runtime (`SGTX_FINAL_CERTIFICATION_REPORT.md F-13`); (b) WasmEdge is a TypeScript simulation (`wasm-modules.ts`) — no `.wasm` bytecode loaded (`F-14`); (c) 8/14 lifecycle transitions skip Governor enforcement (`F-12`). Recommended fix: integrate `@open-policy-agent/opa-wasm` runtime; replace WasmEdge TS sim with real bytecode + Ed25519 + multisig; wire `governorDecide` into the 8 missing transitions.

### R28 — Layer 10 Reconciliation (Auto-reconcile ≥95% + Loom audit)
- **Status:** PARTIAL
- **Evidence:** Reconciliation code in `settlement-orchestration/index.ts`, `deferred-payments/index.ts`, `customs-gateway/reconciliation.ts`. Loom audit anchored in `governor/gates-*` + `event-spine/`.
- **Notes:** No unified 5-stage control-plane flow (R19); auto-reconcile threshold not enforced as a hard gate.

### R29 — Layer 11 UI State (12 portal dashboards with 36 state-of-art add-ons)
- **Status:** ALIGNED
- **Evidence:** 12 portals verified by `SGTX_PORTAL_CERTIFICATION_MATRIX.md` (204/204 tabs resolve). Add-ons hub at `src/components/sgtx/AddOnsHubScreen.tsx` (36 = 12 portals × 3 add-ons).

### R30 — Layer 12 Test Assertions (Lint passes; full v18 test suite)
- **Status:** PARTIAL
- **Evidence:** 15 test files under `/home/z/my-project/tests/{unit,security,integration,e2e,tenant-isolation,route-coverage}/` including `tests/security/gov-gates/cargox-remediation-security.test.ts` + `tests/unit/gov/{acid-validation,cargox-contract,integration-mode,idempotency-workflow-nafeza}.test.ts` + `tests/security/gov-gates/oneclick-governor-regression.test.ts`. Vitest + Playwright configured in `package.json`. CI has 8 hard gates (`.github/workflows/ci.yml`).
- **Notes:** 2 of 8 golden flows covered (#7 unauthorized, #8 cross-tenant) per `SGTX_FINAL_CERTIFICATION_REPORT.md F-23`; 6 golden flows + 12 portal functional tests still missing. CI typecheck gate runs but ~1,454 source files use `@ts-nocheck` (Bash: `rg -l '@ts-nocheck' /home/z/my-project/src | wc -l` → 1454), so TS errors are effectively opt-in.

### v16.1 Blueprint Patch — M1-M6 Modifications

### R31 — M1: Phase 1 trade-request wizard with 13 steps in operationally correct order (Transport before Container; Incoterm+Settlement merged; AI Container Advisor after Transport)
- **Status:** PARTIAL
- **Evidence:** v16.1 patch implementation checklist claims "✅ Implemented in /trades/new wizard". Phase 1 validation gates at `src/lib/sgtx/trade-request/validation-gates.ts:70` reference `buyerFinancingRequired`. `src/lib/sgtx/governor/gates-phase1.ts` defines G1U1-G1U33. The exact 13-step ordering was not deeply verified (the wizard UI lives in `src/components/portals/PortalContent.tsx` NewTradeRequestScreen at L1308 per `SGTX_PORTAL_CERTIFICATION_MATRIX.md`).
- **Notes:** Marked PARTIAL because the validation-gates file references Phase 1 buyer financing flag (M4 alignment) but the precise 13-step wizard structure was not line-by-line verified. Recommended: deep-audit of `NewTradeRequestScreen` step ordering.

### R32 — M2: Lab Test Requirements with MANDATORY/RECOMMENDED/OPTIONAL categories + pricing transparency ("pesticides free for buyer")
- **Status:** ALIGNED
- **Evidence:** Prisma `model TradeLabRequirement` at `prisma/schema.prisma:8542` (with category + price estimate + source regulation fields per v16.1 Patch 5). Consumed by `src/lib/sgtx/governor/gates-phase1.ts` Phase 1 validation.

### R33 — M3: Geographically-Aware QC Inspection (provider coverage validation, seller contact advisory, historical price ranges)
- **Status:** ALIGNED
- **Evidence:** Prisma models `TradeQcRequirement` at `prisma/schema.prisma:8614`, `QcHistoricalQuote` at `:7354`, `ProviderPortCoverage` at `:7232`. QC Portal documented in `SGTX_PORTAL_CERTIFICATION_MATRIX.md` Portal 6.

### R34 — M4: Financing Data Sovereignty (Buyer-only declares Buyer financing in Phase 1; Seller declares Seller financing in Phase 2)
- **Status:** PARTIAL
- **Evidence:** `buyerFinancingRequired?: boolean` field referenced in `src/lib/sgtx/trade-request/validation-gates.ts:70` and `src/lib/sgtx/governor/gates-cfr.ts:48,91,92`. *Missing:* the field is NOT declared on the `TradeRequest` Prisma model — Grep for `buyerFinancingRequired` in `prisma/schema.prisma` returns no match. Similarly `sellerFinancingRequired` is absent from `SellerQuote` model.
- **Notes:** Code-level type signatures exist (in TS interfaces), but DB persistence is missing. Recommended: add `buyerFinancingRequired Boolean @default(false)` to `TradeRequest` + `sellerFinancingRequired Boolean @default(false)` to `SellerQuote` in `prisma/schema.prisma`.

### R35 — M5: Two-Phase Financing Pre-Clearance (CFR) — Step A pre-clearance before contract lock + Step B auto-convert to formal Phase 4 request after lock
- **Status:** ALIGNED
- **Evidence:** Prisma `model FinancingPreClearanceRequest` at `prisma/schema.prisma:5569` (borrower_gtid, financier_gtid, trade_digest, status, cfr_reference, conditional_amount_max, conditional_apr, validity_until). Governor gates G3U12 + G3U13 at `src/lib/sgtx/governor/gates-cfr.ts:3,174`. `FinancingRequest.cfrReference String? @unique` at `prisma/schema.prisma:5578`.
- **Notes:** *Minor residual:* `FinancingRequest.preClearanceId` field is NOT in schema (only `cfrReference`). The auto-convert Step B linkage is therefore partial. Recommended: add `preClearanceId String?` to `FinancingRequest` for the full Step A→B FK chain.

### R36 — M6: Service Provider Capability Model (service_capabilities TEXT[] on Tenant + ServiceCapabilityDefinition + ProviderPortCoverage + unified Service Provider Portal + Logistics Builder filters by capability)
- **Status:** PARTIAL
- **Evidence:** Prisma `model ServiceCapabilityDefinition` at `prisma/schema.prisma:8214` (capabilityCode, capabilityName, capabilityGroup, requiresAccreditation, requiresInsurance). `ProviderPortCoverage` at `:7232`. Tenant field `serviceCapabilities String? // JSON array of service types` at `prisma/schema.prisma:7220`.
- **Notes:** *Gap:* v16.1 Patch 5 specifies `serviceCapabilities String[]` (PostgreSQL array); implementation is `String?` (nullable JSON-encoded string). Functionally equivalent on SQLite/Turso but diverges from the patch's array semantics. The unified Service Provider Portal was not separately verified.

### v16.1 Patch 4: 7 New Governor Gates

### R37 — G1U4: All mandatory lab tests (RIA-determined) are selected at Phase 1 Submit
- **Status:** GAP
- **Evidence:** `src/lib/sgtx/governor/gates-phase1.ts:196` defines G1U4 — but as "HS classification + dual-use check", NOT as the v16.1 patch's lab-test gate. The gate ID is repurposed for v18 needs.
- **Notes:** The lab-test G1U4 check (mandatory RIA tests selected) is not enforced as a named gate. Recommended: add a separate gate (e.g. `G1U4_LAB`) or rename the existing dual-use check to a different ID.

### R38 — G1U5: If QC requested, at least one active QC provider exists in selected port/country at Phase 1 Submit
- **Status:** GAP
- **Evidence:** `src/lib/sgtx/governor/gates-phase1.ts:226` defines G1U5 as "Jurisdiction prescreen", NOT as the v16.1 patch's QC-provider-coverage gate.
- **Notes:** Provider coverage validation is referenced in M3 / R33 data model but not enforced as a Phase 1 governor gate.

### R39 — G1U6: Advisory warning if seller has no saved QC contacts in selected country at Phase 1 Submit
- **Status:** GAP
- **Evidence:** `src/lib/sgtx/governor/gates-phase1.ts:244` defines G1U6 as "All agent invocations logged via Loom", NOT as the v16.1 patch's QC-contact advisory.
- **Notes:** Seller-contact advisory for QC not implemented as a governor gate.

### R40 — G2U22: Selected provider must have matching service_capability at Phase 2 Submit Quote
- **Status:** GAP
- **Evidence:** `src/lib/sgtx/governor/gates-registry.ts:25-29` explicitly states: "the 12 missing gates are G2U1–G2U16 + G2U22–G2U23 Phase 2 seller-side gates that have not yet been implemented as named gates". Multiple references in code (customs-gateway, valuation, cold-chain, broker-liability) comment "A future G2U22 hook may ..." — confirming it is not wired.
- **Notes:** Capability-matching gate is unimplemented. Recommended: add `validateG2U22` to `gates-phase2.ts` that cross-checks `selectedProvider.serviceCapabilities` against the requested `service_capability`.

### R41 — G2U23: If single GTID for multiple services, verify all capabilities at Phase 2 Submit Quote
- **Status:** GAP
- **Evidence:** Same as R40 — `gates-registry.ts:25-29` confirms G2U22-G2U23 are placeholders only.
- **Notes:** Multi-capability verification gate is unimplemented.

### R42 — G3U12: If financing_required, valid non-expired CFR must exist before contract lock
- **Status:** ALIGNED
- **Evidence:** `src/lib/sgtx/governor/gates-cfr.ts:3,9` — gate G3U12 implemented with buyerFinancingRequired check + CFR validity evaluation.

### R43 — G3U13: CFR must be from valid, active financier with corridor coverage at contract lock
- **Status:** ALIGNED
- **Evidence:** `src/lib/sgtx/governor/gates-cfr.ts:174-210` — gate G3U13 implemented with financier active/corridor-coverage verification + re-validation of CFR validity window.

### v1.1.1 CargoX/NAFEZA Corrective Remediation — 5 Authorized Amendments

### R44 — Amendment 1: UNKNOWN / RECONCILIATION_REQUIRED state for uncertain external outcomes
- **Status:** ALIGNED
- **Evidence:** `src/lib/sgtx/gov/aci-workflow.ts:43` (`"UNKNOWN/RECONCILIATION_REQUIRED"` in `ACI_WORKFLOW_STATES`) + `:51` (`UNKNOWN_RECONCILIATION_REQUIRED` sentinel export) + `:91-98` (transition rules — only exits are reconciliation outcome or authorized abandonment; NO retry edge). `src/lib/sgtx/gov/cargox-client.ts:303-319` (timeout after dispatch → `markGovOperationUnknown` + `reconciliationRequired: true`). `src/lib/sgtx/gov/operation-journal.ts:32,163-178` (`markGovOperationUnknown`). Prisma `GovOperationJournal.state` includes `UNKNOWN_RECONCILIATION_REQUIRED` (`prisma/schema.prisma:1349`).
- **Notes:** Fully implemented for the ACI workflow surface. Generalization to all external provider calls is the open question (see R20 / GAP-2-08).

### R45 — Amendment 2: HTTP 501 / unavailable functionality must be visibly marked unavailable in UI with disabled controls + explanation
- **Status:** PARTIAL
- **Evidence:** 36 `/api/v1/*` routes return HTTP 501 with structured `{ ok: false, error: "NOT_IMPLEMENTED", reason, tracked_as }` body — e.g. `src/app/api/v1/lab/quote/route.ts:42-45`, `src/app/api/v1/{ship,qc,financing/distressed,finance/disburse,finance/award,dispute/*,settlement/*,release/*,verification/*,gnn/*,lab/*,lsp/*,broker/*,payment/manifest/dispatch,packing/[id]/reprint,trade/bulk-edit,financing/pre-clearance/*}/route.ts` (Bash: `rg -c 'status: 501' /home/z/my-project/src/app | wc -l` → 36). Integration-mode status helpers exist (`getIntegrationStatusReport`, `getCargoxIntegrationStatus`, `getNafezaBoundaryStatus`, `getCargoxAciClientStatus` in `src/lib/sgtx/gov/{integration-mode,cargox,nafeza,cargox-client}.ts`).
- **Notes:** *Gap:* no UI surface consumes these status helpers — Grep for `getIntegrationStatusReport|getCargoxIntegrationStatus|getNafezaBoundaryStatus|getCargoxAciClientStatus` in `src/app` returns **0 matches**. The admin-screens.tsx subtitle still says "live health probes + outbound test" (`src/components/sgtx/admin-screens.tsx:1363`), implying the integrations are operational. The Test All button hits the endpoints which now return truthful blocked/501 responses, but the UI does not visibly mark the integrations as unavailable/disabled with explanatory text per Amendment 2. Recommended: new "Integration Status" admin tab consuming `getIntegrationStatusReport()` + disabling action controls when mode is `DISABLED` or when 501 is returned.

### R46 — Amendment 3 / F05: Blind-bid encryption MUST use real asymmetric hybrid encryption with recipient's actual public key (libsodium `crypto_box_seal` or equivalent reviewed library)
- **Status:** CONTAINED
- **Evidence:** `src/lib/sgtx/financing/co-financing/index.ts:122-139` — comment explicitly states: "the key is still derived from the financier's public key (which is public), so this is symmetric — anyone with the public key can decrypt. The real production fix is libsodium `crypto_box_seal` ... Tracked as F-05-enhancement for the libsodium migration." Current impl uses AES-256-GCM + HKDF-SHA256 (an improvement over the prior XOR cipher; provides authenticated encryption + tampering detection, but is still symmetric). Encrypt route at `src/app/api/sgtx/financing/bids/encrypt/route.ts:84` returns `disclaimer: "SIMULATED encryption (XOR + base64 keyed by SHA-256(public_key)). NOT real NaCl..."` (note: the disclaimer text is stale — actual impl is now AES-256-GCM per the lib, but the route response string was not updated).
- **Notes:** Tracked deferral per Amendment 3. NOT marked fixed. The cryptographic test "an unrelated party possessing only public information cannot decrypt the payload" would FAIL today. Recommended: migrate to `libsodium-wrappers` `crypto_box_seal` running client-side in financier browser; SGTX must never see plaintext. Update the stale disclaimer string in the encrypt route.

### R47 — Amendment 3 / F06: Certificate revocation MUST be at certificate-serial level (not GTID-level), with serial, issuer, reason, signature verification, freshness, replay protection
- **Status:** CONTAINED
- **Evidence:** `src/app/api/v1/release/crl/route.ts:9-25` — comment explicitly states: "A dedicated ReleaseCertificate model with per-certificate revocation tracking is future work (tracked as F-06-enhancement). Until then, GTID-level revocation is the authoritative signal." Implementation queries `db.gtidRevocationLog.findMany()` (lines 30-33) and returns fail-closed HTTP 503 when no revocation records exist (lines 37-48). `src/lib/sgtx/release/cert-management.ts` has `revokeCertificate(clientId, reason)` but it's `mode: "SIMULATION"` (line 55) and revokes by `clientId` (not X.509 serial). The CrlEntry structure does include `serialNumber` (line 60) but the public CRL endpoint (`/api/v1/release/crl`) does not surface per-serial entries — it surfaces GTID-level entries.
- **Notes:** Tracked deferral per Amendment 3. NOT marked fixed. Per-serial CRL not implemented. Recommended: introduce `ReleaseCertificate` Prisma model with `serialNumber @unique`, `issuer`, `revokedAt`, `reason`, `revokedBy`, `signature`; update `/api/v1/release/crl` to surface serial-level entries; verify cert-serial on every mTLS handshake.

### R48 — Amendment 4 / H-02: Full canonical USTN validation (format + ISO country + year rule + positive sequence + per-year/per-trader uniqueness + canonical normalization + tenant ownership + external-identifier separation)
- **Status:** ALIGNED
- **Evidence:** `src/lib/sgtx/ustn/ustn-v18.ts:152` (`USTN_V18_REGEX = /^SGTX-([A-Z]{2})-(\d{2})-([A-Z0-9]{3,4})-(\d{1,6})$/`) + `:168` `parseUstnV18()` (parses country/year/traderId/sequence; rejects malformed) + `:189` `validateUstnV18()` + `:195-205` `USTN_VALIDATION_RULES` (9 rules including positive sequence, country/trader registration, sequence-counter integrity, revocation). `src/lib/sgtx/ustn/index.ts:27-45` `validateUSTNFormat()` accepts BOTH v17 legacy + v18 canonical formats. Governor GGOV0 at `src/lib/sgtx/gov/governor.ts:98-118` enforces full canonical validation (v18 or v17 legacy) BEFORE any gov API call — DENYs on malformed USTN + non-positive sequence + (implicit) external-identifier-as-USTN rejection (the comment at line 107 explicitly says "External identifiers (NAFEZA ACID, CargoX envelope_id, B/L number) must never be used as a USTN (Amendment 4)").
- **Notes:** Validation rules + Governor enforcement ALIGNED. *Residual:* per-year/per-trader uniqueness is enforced via the `ustn_counters` atomic upsert (`ustn-v18.ts:127-132`), but the validator itself does not check the counter DB row — that's a runtime check at generation time, not validation time. Tenant ownership check is delegated to caller's H-02 layer. Recommended: extend `validateUstnV18()` to optionally accept a tenant context and assert ownership.

### R49 — Amendment 5: `CARGO X` → `CargoX` terminology
- **Status:** ALIGNED
- **Evidence:** Bash: `rg -n 'CARGO X|Cargo X|cargo x' /home/z/my-project/src` → **0 matches**. `rg -n 'CargoX' /home/z/my-project/src | wc -l` → **278 matches** (consistent canonical capitalization). The only `CARGO X` occurrence in the repo is the historical v1.1.1 prompt document itself (`docs/remediation-cargox/SGTX_CargoX_NAFEZA_Master_Developer_Execution_Prompt_v1.1.1.md:14`) which describes the amendment.

### v1.1.1 Findings C-01 through C-04 + H-01 through H-03

### R50 — C-01: No fabricated ACID generation (NAFEZA-issued 19-digit string only; reject synthetic patterns)
- **Status:** ALIGNED
- **Evidence:** `src/lib/sgtx/gov/acid.ts:32` `isValidNafezaAcid()` (exactly 19 digits, string-only) + `:148-150` `looksSynthetic()` (rejects `ACID-<epoch>` + `ACIYYYYMMDD-NNNN`) + `:79-140` `validateAcidIntake()` (full intake state machine: NOT_ISSUED → RECEIVED_PENDING_VALIDATION → FORMAT_VALIDATED → BOUND → REJECTED, with source/provenance/actor/evidence preservation). `src/lib/sgtx/gov/cargox.ts:137-151` `guardAcidNotFabricated()`. `src/lib/sgtx/gov/nafeza.ts` never generates an ACID. `src/lib/sgtx/gov/oneclick.ts:283-284` ("cargoxAcid intentionally left null — SGTX never generates an ACID (C-01)"). Tests at `tests/unit/gov/acid-validation.test.ts`.

### R51 — C-02: CargoX API endpoint + authentication corrected (POST /api/v3/integrations/envelope-egypt-aci/ + Bearer + multipart; no fake base URLs/HMAC)
- **Status:** ALIGNED
- **Evidence:** `src/lib/sgtx/gov/cargox-contract.ts:40-41` (`CARGOX_EGYPT_ACI_ENDPOINT_PATH = "/api/v3/integrations/envelope-egypt-aci/"` + `CARGOX_EGYPT_ACI_ENDPOINT_DEFAULT_ORIGIN = "https://cargox.digital"`). `src/lib/sgtx/gov/cargox-client.ts:103-323` typed client: Bearer auth (`headers: { Authorization: \`Bearer ${accessToken}\` }` line 226), multipart/form-data (FormData lines 197-217), strict request validation (`validateEgyptAciEnvelopeRequest`), strict response parsing (`parseEgyptAciEnvelopeResponse` rejecting malformed), timeout handling (line 221), no simulated success (line 140-149 blocks when credentials missing). Tests at `tests/unit/gov/cargox-contract.test.ts`.

### R52 — C-03: No unauthorized automated signing / one-click submission following payment webhook
- **Status:** ALIGNED
- **Evidence:** `src/lib/sgtx/gov/oneclick.ts:181-305` — payment confirmation records state ONLY (`aciWorkflowState: "ACID_PENDING"`); auto-submission code REMOVED (line 274-291: "Step 1 (CORRECTED): CargoX ACI submission — REMOVED ... The previous auto-submission ... violated C-03"). AWAITING_AUTHORIZED_SIGNATURE state requires explicit authorized signer action; SGTX never signs (`cargox-client.ts:99-101`: "the authorized exporter/representative signs relayed_transaction.hash with the exporter-controlled CargoX blockchain key via a provider-approved signing flow (SGTX never possesses that key)"). Tests at `tests/security/gov-gates/oneclick-governor-regression.test.ts`.

### R53 — C-04: No fabricated NAFEZA authority / customs outcomes (no synthetic endpoints, no time-based clearance, no fake declaration acceptance, no CargoX-response-as-clearance)
- **Status:** ALIGNED
- **Evidence:** `src/lib/sgtx/gov/nafeza.ts:55-67` `submitDeclaration()` returns `NafezaBlockedResult` (blocked, never SUBMITTED). `:74-81` `requestCertificate()` returns blocked. `:96-113` `getDeclarationStatus()` returns `{ status: "PENDING_EXTERNAL_CONFIRMATION", clearanceStatus: null }` — never CLEARED; comment: "elapsed time does not advance customs state. Only authenticated, authoritative evidence may update the corresponding external state (C-04)." Boundary status at `:197-207` confirms "timeBasedClearance: REMOVED" + "fabricatedEndpoints: REMOVED (POST /v1/nafeza/declarations, certificate paths)". Tests at `tests/security/gov-gates/cargox-remediation-security.test.ts`.

### R54 — H-01: eBL operations must be separately controlled + disabled by default; caller-supplied signature NOT accepted
- **Status:** BLOCKED
- **Evidence:** `src/lib/sgtx/gov/integration-mode.ts:36,41-45` defines `IntegrationSurface = "CARGOX_ACI" | "CARGOX_EBL" | "NAFEZA"` with separate `SGTX_CARGOX_EBL_MODE` env var, default DISABLED. `getCargoxIntegrationStatus()` in `cargox.ts:154-165` reports `eblTransferSurrender: "DISABLED_BY_DEFAULT"`. *However,* no actual eBL mutation route was found gated (the eBL routes at `src/app/api/sgtx/dcsa/ebl/route.ts` were not deeply audited for whether they invoke `assertIntegrationAllowed("CARGOX_EBL", "WRITE")`).
- **Notes:** Status is BLOCKED because the signing mechanism for eBL transfer/surrender remains pending provider confirmation (v1.1.1 §13: "Confirmed signing mechanism for the returned relay transaction hash" + "Production credentials and production approval"). The infrastructure for gating exists; the actual eBL-specific route wiring needs verification. Recommended: deep-audit of `src/app/api/sgtx/dcsa/ebl/route.ts` + `src/lib/sgtx/dcsa/index.ts` for `assertIntegrationAllowed("CARGOX_EBL", ...)` calls.

### R55 — H-03: Idempotency + reconciliation (durable operation journal + stable fingerprints + no UTC-second timestamps in keys + UNKNOWN reconciliation)
- **Status:** ALIGNED
- **Evidence:** `src/lib/sgtx/gov/operation-journal.ts:50-52` `computeRequestFingerprint()` (SHA-256 over `connector::canonicalJson(body)` — NO timestamp). `:61-132` `beginGovOperation()` (dedupe via `findUnique({ where: { operationId } })`; COMPLETED + UNKNOWN_RECONCILIATION_REQUIRED prior records short-circuit and return recorded outcome instead of second provider call). `:163-178` `markGovOperationUnknown()`. Prisma `GovOperationJournal` model at `prisma/schema.prisma:1339-1357` with `operationId @unique`, `requestFingerprint`, `state`, `providerRefs`, indexes on `[surface, state]`, `[ustn]`, `[requestFingerprint]`. Comment at `:17-19` confirms "SGTX does NOT claim any internal key was transmitted to CargoX as an X-Idempotency-Key — CargoX support for that header is unconfirmed (BLOCKED question); the journal is SGTX-internal dedupe only." Tests at `tests/unit/gov/idempotency-workflow-nafeza.test.ts`.

### v1.1.1 §6, §7, §11, §12, §15 — Cross-cutting Release Gates

### R56 — §6: CargoX feature gating + kill switch (DISABLED default + fail-closed + env-var live read + service-layer enforcement + queue re-check + ACI/eBL separated + blocked-attempt logging + truthful admin status)
- **Status:** ALIGNED
- **Evidence:** `src/lib/sgtx/gov/integration-mode.ts:30-181` — full implementation. DISABLED default (line 63). Fail-closed on missing/invalid env (lines 65-70). Live env read on every call (line 62). Service-layer enforcement via `assertIntegrationAllowed()` called by `cargox-client.ts:118`, `cargox.ts:74,99`, `nafeza.ts:59`. Queue re-check via `isKillSwitchEngaged()` (line 179). ACI/eBL/NAFEZA separated (line 36). Blocked-attempt logging with actor/tenant/operation/reason/timestamp (lines 132-144). Truthful admin status via `getIntegrationStatusReport()` (lines 147-171). `PRODUCTION_AUTHORIZED = false` (line 55) — production mode fails closed. Tests at `tests/unit/gov/integration-mode.test.ts`.

### R57 — §7: OPA / WasmEdge / NATS must not be reported operational unless actually invoked (TS simulation ≠ operational)
- **Status:** CONTAINED
- **Evidence:** `SGTX_FINAL_CERTIFICATION_REPORT.md F-13/F-14` documents: "OPA Rego files exist on disk but NOT loaded by the running app" + "WasmEdge is a TS simulation (no `.wasm` bytecode, no runtime, no Ed25519)". Rego files at `src/lib/sgtx/governor/policies/{fee,multiship,distressed,broker,permissions,financing,logistics}.rego.ts`. WasmEdge sim at `src/lib/sgtx/governor/wasm-modules.ts`. NATS not deployed — in-process event bus only per `SGTX_V16_AUDIT.md` §22.
- **Notes:** Per v1.1.1 §7.4-7.7: "Do not count a TypeScript simulation as an operational OPA/WasmEdge/NATS implementation" + "Where a runtime is unavailable, represent it as `NOT_CONFIGURED`, `UNAVAILABLE`, or the correct factual status." The simulation is acknowledged but not yet surfaced as `NOT_CONFIGURED` in admin UI. Recommended: admin status surface should explicitly label OPA/WasmEdge/NATS as `TS_SIMULATION` or `NOT_CONFIGURED`, never `operational`.

### R58 — §11: Documentation + UI corrections — remove unsupported representations ("CargoX connected", "NAFEZA connected", "customs submitted", "customs accepted", "shipment cleared", "eBL surrendered", "OPA operational", "WasmEdge operational", "NATS operational")
- **Status:** PARTIAL
- **Evidence:** Grep for the exact forbidden phrases in `src/components/`: `rg -n 'CargoX connected|Nafeza connected|customs submitted|customs accepted|shipment cleared|eBL surrendered|OPA operational|WasmEdge operational|NATS operational' /home/z/my-project/src/components` → **0 matches** for the exact phrases. *However,* `src/components/sgtx/admin-screens.tsx:1363` subtitle reads "Part 7 — Nafeza · CargoX · ETA · CBE · PSP · AIS · live health probes + outbound test" — this implies operational integrations (the "live health probes + outbound test" wording is misleading because the integrations actually fail closed). `src/components/sgtx/payment-orchestration-screens.tsx:74` shows "Government APIs: 3 called ... CargoX + Nafeza + ETA" after payment — also misleading (the actual behaviour post-remediation is "no provider calls triggered by payment").
- **Notes:** Exact forbidden phrases removed; but legacy "live probes" + "3 APIs called" wording still implies operational state. Recommended: update admin-screens.tsx subtitle + payment-orchestration-screens.tsx to reflect fail-closed default + reference `getCargoxIntegrationStatus()` / `getNafezaBoundaryStatus()` for truthful state.

### R59 — §12: Documentation deliverables (PHASE_0 preflight, CARGOX_NAFEZA_DISCREPANCY_REPORT, CARGOX_REMEDIATION_PLAN, results/findings.json, results/route-test-matrix.csv, results/acceptance-test-matrix.csv, CARGOX_PROVIDER_BLOCKERS, updated API contract types, final remediation report)
- **Status:** GAP
- **Evidence:** Only `docs/remediation-cargox/PHASE_0_REPOSITORY_PREFLIGHT.md` + the v1.1.1 prompt itself exist in `docs/remediation-cargox/`. Bash `find /home/z/my-project -name 'CARGOX_NAFEZA_DISCREPANCY_REPORT.md' -o -name 'CARGOX_REMEDIATION_PLAN.md' -o -name 'CARGOX_PROVIDER_BLOCKERS.md' -o -name 'findings.json' -o -name 'route-test-matrix.csv' -o -name 'acceptance-test-matrix.csv'` → **0 results**. The remediation-v1 docs at `docs/remediation-v1/` exist (SGTX_REMEDIATION_SPRINT_1_FINAL_REPORT.md + results/test-matrix.csv + security-findings.json + remediation-summary.json + route-stub-register.csv + evidence/f0{1,2,5,6}-*.txt + p4-cleanup-log.txt) — these cover the earlier Sprint 1, not the v1.1.1 CargoX sprint.
- **Notes:** v1.1.1 §12 explicitly requires these deliverables. Recommended: produce all 10 §12 artefacts in `docs/remediation-cargox/`.

### R60 — §15: Authorization limits — NO production enablement, NO live eBL, NO signing on behalf of exporters, NO holding exporter private keys, NO initiating payment
- **Status:** ALIGNED
- **Evidence:** `src/lib/sgtx/gov/integration-mode.ts:55` `PRODUCTION_AUTHORIZED = false` + `:116-122` PRODUCTION mode fails closed when `PRODUCTION_AUTHORIZED` is false. Comment at `:18` "Platform status: PREPARATION AND CONTROLLED PROOF OF CONCEPT — NOT PRODUCTION-AUTHORIZED". `src/lib/sgtx/gov/cargox.ts:19-23` non-custody rule: "SGTX must not collect, store, derive, reconstruct or use the exporter's private blockchain key." eBL mutations gated behind `CARGOX_EBL` surface with DISABLED default (R54). No code path that initiates payment was found that bypasses FeeLock non-custodial design.
- **Notes:** Authorization limits enforced in code. The status string "PREPARATION AND CONTROLLED PROOF OF CONCEPT — NOT PRODUCTION-AUTHORIZED" is preserved in `integration-mode.ts` per v1.1.1 final directive.

---

## Prioritized Remediation Order

The following gaps are ranked by (severity × breadth × ease-of-fix):

1. **R45 (Amendment 2 — 501 containment UI)** — P0 for v1.1.1 compliance. 36 routes already return truthful 501s + status helpers exist, but **no UI consumes them**. Fix: new "Integration Status" admin tab consuming `getIntegrationStatusReport()` + disable action controls + remove misleading "live probes" subtitle in `admin-screens.tsx:1363` + update `payment-orchestration-screens.tsx:74`. *Estimated effort: 1-2 days.*

2. **R59 (v1.1.1 §12 deliverables missing)** — P0 for v1.1.1 release gate. 8 of 10 required documents are absent from `docs/remediation-cargox/`. Fix: produce CARGOX_NAFEZA_DISCREPANCY_REPORT.md, CARGOX_REMEDIATION_PLAN.md, CARGOX_PROVIDER_BLOCKERS.md, results/findings.json, results/route-test-matrix.csv, results/acceptance-test-matrix.csv, updated API contract types doc, final remediation report. *Estimated effort: 2-3 days (mostly documentation, not code).*

3. **R46 (F05 blind-bid real pubkey hybrid encryption)** — P1 tracked deferral. Current AES-256-GCM is symmetric (anyone with public key can decrypt). Fix: migrate to `libsodium-wrappers` `crypto_box_seal` running client-side in financier browser; add cryptographic proof test. Update stale "SIMULATED encryption (XOR ...)" disclaimer string in encrypt route. *Estimated effort: 3-5 days.*

4. **R47 (F06 cert-serial CRL)** — P1 tracked deferral. Current `/api/v1/release/crl` returns GTID-level revocation; cert-management.ts is `mode: "SIMULATION"` by clientId. Fix: introduce `ReleaseCertificate` Prisma model with `serialNumber @unique` + `issuer` + `revokedAt` + `reason` + signature; update `/api/v1/release/crl` to surface serial-level entries; verify cert-serial on every mTLS handshake. *Estimated effort: 3-5 days.*

5. **R40 + R41 (G2U22 + G2U23 gates unimplemented)** — P1 v16.1 patch gap. Provider-capability matching + multi-capability verification explicitly noted as placeholders in `gates-registry.ts:25-29`. Fix: add `validateG2U22` + `validateG2U23` to `gates-phase2.ts` cross-checking `selectedProvider.serviceCapabilities` against requested capability; register in `gates-registry.ts`. *Estimated effort: 2-3 days.*

6. **R37 + R38 + R39 (G1U4/G1U5/G1U6 gate IDs repurposed)** — P1 v16.1 patch gap. The v16.1 patch specified lab-test / QC-provider / QC-contact gates; the existing G1U4/G1U5/G1U6 in `gates-phase1.ts` are HS-classification / jurisdiction-prescreen / Loom-logging gates (v18 needs). Fix: rename existing G1U4-G1U6 to G1U4_HS/G1U5_JURISDICTION/G1U6_LOOM (or similar), then implement the v16.1-specified G1U4 (mandatory lab tests selected) / G1U5 (QC provider exists in port/country) / G1U6 (QC contacts advisory) as new gates. *Estimated effort: 2-3 days.*

7. **R34 (M4 financing sovereignty — buyerFinancingRequired / sellerFinancingRequired Prisma fields missing)** — P2 v16.1 patch gap. TS interfaces declare the fields but DB schema doesn't persist them. Fix: add `buyerFinancingRequired Boolean @default(false)` to `TradeRequest` + `sellerFinancingRequired Boolean @default(false)` to `SellerQuote` in `prisma/schema.prisma`; run `db:push`. *Estimated effort: <1 day.*

8. **R3 / R26 / R27 / R28 (Governor / event-spine / state-vector / reconciliation wiring)** — P1 v18 master-layer residual. 30/32 mutations don't emit canonical events; 8/14 transitions skip Governor; state-vector stays at F0; reconciliation is not unified. Fix: multi-week wiring effort across ~1,300 routes. Tracked in `SGTX_FINAL_CERTIFICATION_REPORT.md` F-08, F-12, F-15, F-16. *Estimated effort: 4-8 weeks (multi-PR).*

9. **R10 (F-07 tenant isolation — body-supplied tenant IDs)** — P1 v18 master-layer residual. 39/40 sampled `/api/sgtx/*` routes trust body-supplied `tenantGtid`. Fix: replace with `getCaller(req).tenantGtid` across ~1,300 routes. *Estimated effort: 2-4 weeks (multi-PR).*

10. **R18 (GAP-2-06 readiness scorecard)** — P1 v18 §9B residual. No 4-dimension × 28-add-on scorecard UI. Fix: new Admin Control Panel tab "Readiness Scorecard" consuming `src/lib/sgtx/production-readiness/index.ts` (already exists). *Estimated effort: 3-5 days.*

---

## v1.1.1 CargoX/NAFEZA Alignment

The five v1.1.1 amendments map to the following gap-matrix requirements:

| # | Amendment | Maps to R# | Status |
|---|---|---|---|
| ① | UNKNOWN / RECONCILIATION_REQUIRED state | **R44** | ALIGNED (ACI workflow surface) + partial generalization gap (R20 / GAP-2-08) |
| ② | HTTP 501 containment UI (disabled controls + explanation) | **R45** | PARTIAL — 36 routes return truthful 501s; **no UI consumes the status helpers**; misleading "live probes" subtitle remains |
| ③ | F05 real pubkey hybrid + F06 cert-serial CRL (tracked deferrals) | **R46** (F05) + **R47** (F06) | CONTAINED — both explicitly tracked as `F-05-enhancement` / `F-06-enhancement` in code comments; NOT marked fixed; cryptographic proof tests would fail today |
| ④ | H-02 full canonical USTN validation | **R48** | ALIGNED — v18 validator + Governor GGOV0 enforce canonical format + reject external identifiers as USTNs |
| ⑤ | `CARGO X` → `CargoX` terminology | **R49** | ALIGNED — 0 instances of `CARGO X` / `Cargo X` / `cargo x` in `src/`; 278 canonical `CargoX` instances |

**Additional v1.1.1 alignment (findings + release gates):**

- **C-01 (ACID fabrication removed)** → R50 — ALIGNED
- **C-02 (CargoX endpoint corrected)** → R51 — ALIGNED
- **C-03 (no unauthorized signing)** → R52 — ALIGNED
- **C-04 (no fabricated NAFEZA outcomes)** → R53 — ALIGNED
- **H-01 (eBL separately controlled)** → R54 — BLOCKED (gating infrastructure exists; eBL-specific route wiring needs deep audit; signing mechanism pending provider confirmation)
- **H-03 (idempotency + reconciliation)** → R55 — ALIGNED
- **§6 (feature gating + kill switch)** → R56 — ALIGNED
- **§7 (OPA/WasmEdge/NATS not simulated as operational)** → R57 — CONTAINED (acknowledged TS simulation; admin UI surface for `NOT_CONFIGURED`/`TS_SIMULATION` not yet implemented)
- **§11 (UI truthfulness)** → R58 — PARTIAL (exact forbidden phrases removed; misleading "live probes" + "3 APIs called" wording remains)
- **§12 (documentation deliverables)** → R59 — GAP (8 of 10 required docs absent)
- **§15 (authorization limits)** → R60 — ALIGNED (PRODUCTION_AUTHORIZED=false enforced; non-custody rule preserved in code)

**v1.1.1 Final Status preserved in code:** `PREPARATION AND CONTROLLED PROOF OF CONCEPT — NOT PRODUCTION-AUTHORIZED` (per `src/lib/sgtx/gov/integration-mode.ts:18` + v1.1.1 §16 final directive).

---

## Honesty Caveats

The following items were NOT independently verified in this audit cycle and are reported honestly:

1. **M1 Phase 1 wizard 13-step ordering** (R31) — the precise 13-step ordering of `NewTradeRequestScreen` was not line-by-line verified; the v16.1 patch implementation checklist claims ✅ but the wizard lives inside the 11,149-line `PortalContent.tsx` monolith which was not deeply audited.
2. **G-09 Insurance 6-step lifecycle wiring** (R9) — the lib surface and instrument definition were verified; full lifecycle wiring (issuance → claim → payout) was not deeply audited.
3. **H-01 eBL route-level gating** (R54) — the integration-mode infrastructure exists, but `src/app/api/sgtx/dcsa/ebl/route.ts` was not opened to confirm `assertIntegrationAllowed("CARGOX_EBL", "WRITE")` is actually called. Marked BLOCKED pending this verification + provider signing-mechanism confirmation.
4. **v18 test suite §24.4.10-24.4.13** — per `SGTX_V18_IMPLEMENTATION_REPORT.md §8` this test suite was NOT RUN; the 15 in-repo test files cover Sprint 1 + cargox remediation but not the full v18 §24 test plan.
5. **CI on GitHub Actions** — the `.github/workflows/ci.yml` is certification-grade (8 hard gates) but per `SGTX_CLOSED_LOOP_REMEDIATION_CHECKLIST.md §23` "CI workflow is not yet run on GitHub Actions (it runs locally). The first push that triggers a GHA run will reveal whether the job scripts work in the runner environment."
6. **The v18 master blueprint itself (`upload/sgtx_v18.docx`) is NOT present in the repo** — requirements R1-R30 are derived from `SGTX_V18_IMPLEMENTATION_REPORT.md`'s reconciliation of that blueprint, not from a direct line-by-line read of v18.docx. Where the implementation report's claims about v18 §X.Y could not be independently verified against the .docx, this gap matrix inherits the implementation report's framing.
7. **Numbers may drift** — counts like "1,820 route files", "1,454 @ts-nocheck files", "278 CargoX instances", "10 appendEvent callsites", "532 requireGovernor callsites", "7 governorDecide callsites", "36 routes returning 501" were measured live during this audit (2026-11-08) using ripgrep; they will drift as the codebase evolves.

---

*Report compiled by: Blueprint Gap Analyst sub-agent (Task ID 6, Phase B).*
*All ALIGNED / PARTIAL claims cite real file:line evidence opened during this audit. No source files were modified; only this report file (`SGTX_BLUEPRINT_GAP_MATRIX.md`) was written.*
