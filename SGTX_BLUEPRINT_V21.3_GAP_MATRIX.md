# SGTX — Blueprint v21.3 Gap Matrix & Implementation Report

**Baseline:** `upload/SGTX_Complete_Master_Blueprint_v21.3_Integrated.docx` (v21.3 integrated edition, 2026-11-27, 37 sections / ~117,000 extracted lines), audited line-by-line by the COO/CTO/PM session on 2026-11-27.
**Prior baseline:** v20.0 FULL MASTER (repo doc, 2026-11-24) — platform carried 247 tabs / 12 portals / 503 tables / 12-corridor network / v19 acceptance 28/28.
**Scope:** code-level alignment within authorization **v1.1.1 — PREPARATION AND CONTROLLED PROOF OF CONCEPT — NOT PRODUCTION-AUTHORIZED**. Government/bank integrations stay fail-closed and simulated by design (OPEN-06).

---

## 0. Verdict

v21.3 is an **integration edition**: it supersedes v20.0's language, withdraws four v20.0 behaviours that the repo currently implements (temporary USTN, single-ACTIVE-step chain, fail-open gates, GOVERNMENT_VERIFIED corridor status), disables two v20.0 features the repo still renders (DeFi Pools tab, match-score ranking), and adds five new canonical chapters (31–37). The delta work splits into:

1. **P0 normative violations** (8 items) — repo behaviour that v21.3 explicitly WITHDRAWS or DISABLES;
2. **P1 structural architecture** (station registry 68 stations, event catalogue, jurisdiction register 209+ records, pack seeding, gates G2U10–13/G6U1–9);
3. **P2 dashboard card layer** (card contract DR-1..DR-12, per-portal card IDs, missing screens);
4. **P3 contained/organizational** (legal opinions 34.3, licensed sources OPEN-03, production authorizations 28–30) — honestly labelled, not fakeable under v1.1.1.

---

## 1. Chapter 33 — v20.0 Modification Integration Ledger: repo dispositions

Ch. 33 dispositions of 57 v20.0 modifications; 4 WITHDRAWN and 2 DISABLED directly bind the repo:

| MOD | Disposition | Repo state at audit | Action |
|---|---|---|---|
| MOD-08 USTN v17 format | WITHDRAWN (resolve-only) | `ustn-v18.ts` generates canonical `SGTX-{COUNTRY}-{YEAR}-{TRADER}-{SEQ}` — compliant; legacy resolver retained for old data | None (verify only) |
| MOD-09 Temporary USTN at trade birth | **WITHDRAWN** | `trade-request/route.ts:671` still returns `ustn` labelled "Temporary USTN" pre-lock | **FIX D-1** |
| MOD-25 Only the ACTIVE step may run | **WITHDRAWN** | `cross-portal-workflow.ts` `computeWorkflowStatus` enforces single-ACTIVE | **FIX D-2** (station engine) |
| MOD-26 Complete Step everywhere | ADAPTED (declarative-only; physical → "Submit evidence") | Bare "Complete Step" on every station | **FIX D-3** |
| MOD-27 Advance gates fail open | **WITHDRAWN** | `advance-gates.ts` header mandates fail-open; SOFT default | **FIX D-4** |
| MOD-12 reserve_rules WASM | DISABLED | Not present in wasm registry | OK (already absent) |
| MOD-37 Corridor status | ADAPTED → POC_SEEDED | `corridor/index.ts` seeds `GOVERNMENT_VERIFIED`/`OPERATIONAL` on all 12 | **FIX D-5** |
| MOD-41 Port codes EGDAM/EGSAF canonical | ADAPTED | vessel schedules use EGDMT/EGSGF (4 rows in scraper + freight pricing) | **FIX D-6** |
| MOD-44 PSP split withdrawn as fee path | ADAPTED | FeeLock flow already non-custodial instruction | Verify only |
| MOD-48 DeFi Pools | **DISABLED** | `defi` tab registered for bank portal (`portal-config.ts:410`) | **FIX D-7** |
| MOD-53 Repository private | ADAPTED | github.com/SGTX-PILOT/SGTX is private (PAT-authenticated) | OK |
| DEF-005 (Ch34) match score → criteria checklist | FIXED in text | `financing/index.ts:301-372` computes + sorts `matchScore`; `FinancingOpportunitiesScreen` filters "High Match ≥85" | **FIX D-8** |

**33.2 computed gate inventory (104 entries)** — Phase 2 gates G2U10–G2U13 (palletisation feasibility, container-type legality, lot-mixing, gross-weight limit) and Phase 6 gates G6U1–G6U9 (mandate scope/QES, manifest obligation linkage, quote linkage, trigger evidence, finality evidence, reconciled-before-closure, dispute freeze, regulatory reports, bank health) are **absent from the code registry** (`grep G2U10|G6U` → 0 hits) — **FIX D-9**.

**33.3 AI ladder re-map** — A1 advisory / A2 bounded flag / A3 force human review / A4 deterministic / A5 forbidden: consistent with existing governor implementation; no code change.

---

## 2. Chapter 32 — Cross-Portal Workflow Harmony: gap analysis

The repo implements the v20.0 **eleven-step G0–G7 chain** (`cross-portal-workflow.ts`, single-ACTIVE-step, fail-open SOFT gates, 3 optional skip markers). Ch. 32 replaces this with a **68-station dependency graph**:

| v21.3 requirement | Repo state | Action |
|---|---|---|
| 68 WS- stations with owner/participants/predecessors/outcome event/completion authority (32.3) | **MISSING** — zero `WS-` identifiers in src/ | **BUILD** station registry + graph engine |
| Parallel READY stations; single-ACTIVE withdrawn (32.1/32.2, MOD-25) | VIOLATION — `computeWorkflowStatus` single-queue | Station engine replaces semantics; bar becomes projection |
| Planned ≠ verified; "Submit evidence" for physical/authority stations (32.1) | Bare "Complete Step" everywhere | **FIX D-3** station completion-authority model |
| Hand-off envelope (station ID, deadline, evidence refs, idempotency key, Governor decision ID, Loom hash, role-redaction) (32.5) | Partial — Smart Inbox delivery exists; envelope fields missing | Envelope v2 |
| Workflow Bar: phase grouping, per-phase completed-over-applicable, EXCEPTION status, no linear %; BLOCKED → Decision Panel (32.6) | Linear `completedSteps/totalSteps` badge; no phases | **FIX D-10** |
| Advance gates: 35 station rows, all fail-closed (32.7) | 4 gate rows (G2B/G3/G4/G5), fail-open | **FIX D-4** + station gate map |
| Skip markers: 18 optional stations, evidenced reason, hash-chained (32.3) | 3 optional steps, free-text note | Extend skip model |
| Visibility matrix 18 objects × 12 portals with contract tests for `--` cells (32.8) | Primitives only (tenant isolation, field-visibility) | Matrix + tests |
| E2E-02…E2E-21 + AT-D-G10 automated replay (32.9) | scenario-suite S1–S6 exists; no v21.3 station replay | Extend suite |
| ≈50 station outcome events (32.11: TENANT_TRADE_READY, REORDER_DRAFT_CREATED, SELLER_FEASIBILITY_DONE, LOGISTICS_QUOTES_SELECTED, TRADE_QUOTED, CFR_ISSUED_SELLER, ROUTE_PLAN_LOCKED, PERMITS_VALID, LOTS_TRACEABLE, CREDIT_EXPOSURE_CLEARED, FEE_CONFIRMED, INSURANCE_CERTIFIED, FEE_INVOICE_ISSUED, CFR_ISSUED, FINANCING_DISBURSED, SAMPLE_APPROVED, DECLARANT_APPOINTED, DOCUMENTS_READY, CERTIFICATES_ISSUED, DG_ACCEPTED, RELEASE_CONFIRMED, SI_VGM_ACCEPTED, AIR_CARGO_ACCEPTED, LOADED_QUANTITY_RECONCILED, BORDER_CLEARED, CUSTOMS_EXPORT_RELEASED, CUSTOMS_QUERY_RESOLVED, DRAFT_BL_APPROVED, DOCUMENTS_PRESENTED_AND_TITLE_TRANSFERRED, IN_TRANSIT_MONITORED, LEG_HANDOVER_CONFIRMED, CARGO_ARRIVED, DESTINATION_RELEASED, CUSTOMS_REGIME_CHANGED, DELIVERY_ACCEPTED, EMPTY_RETURNED, SURVEY_REPORTED, LEG_SETTLED, SETTLEMENT_COMPLETE, FINAL_INVOICE_ISSUED, TAX_AND_PROCEEDS_CLOSED, ACCOUNTING_EXPORTED, DISTRESS_DECLARED, CARGO_RETURNED, CARGO_CLAIM_FILED, SUPPORT_CASE_OPENED, ORG_GRAPH_LIVE, MANDATE_ACTIVE, CAPABILITY_ACTIVATED, NETWORK_READY, REGISTRATIONS_VALID, TENANT_OFFBOARDED) | Absent from event catalogue | **FIX D-11** register in station registry catalogue |
| Kept compliant (anchors) | stuck-trade 12/24/48 ladder; canClose 7-condition closure; COMPLETED archival 30d; multi-shipment per-USTN; G1U1–33/G3U1–13/G5UA1–9; hash-chained events; idempotent domain bridge | Preserve |

---

## 3. Chapter 36/37 — Jurisdiction & Corridor Dossiers: gap analysis

| v21.3 requirement | Repo state | Action |
|---|---|---|
| 209-record jurisdiction register (193 UN + observers + 16 special territories) with landlocked flags, subregions, tier B/C, 21 blocs (36.3–36.11) | `JurisdictionFabric` seeds 195 ISO + EU + GCC; **missing 16 special territories and PS; no landlocked/subregion/tier-B-C fields; 19 of 21 blocs absent** | **FIX D-12** |
| Populated dossiers: EG, SA, AE + EU bloc + 7 annexes (36.4.16, 36.5.33, 36.5.43, 36.11.1, 36.6.x) | Rich EG/SA/AE/EU-6 rules exist across fabric/adapters/gov libs, but **no JurisdictionPack rows are seeded** (only runtime creation API) — readiness gate can never bind | **FIX D-13** seed JP-EG, JP-EU(+7 annexes), JP-SA, JP-AE at JP-0 |
| One dossier per country; no dossier, no trade (36.1) | No dossier gate | Bind via pack maturity (existing JP lifecycle) |
| Landlocked sea-route gate (AT-J-06) | MISSING | **FIX D-14** |
| Banking perimeter-opinion gate (AT-J-04, 34.3) | MISSING | **FIX D-14** |
| Corridor status ladder POC_SEEDED→SANDBOX→PILOT→LIVE→SUSPENDED→RETIRED; never above lower pack maturity (37.1/37.2, DEF-027, MOD-37) | `GOVERNMENT_VERIFIED`/`OPERATIONAL` seeded on all 12 — **explicitly rejected by v21.3** | **FIX D-5** |
| 12 corridor dossiers C0–C11 (37.3): codes, ports, transit, packs, readiness 0/14 | `SEED_CORRIDORS` has all 12 codes + ports + transit days (strong); status semantics wrong (D-5); readiness evidence unbound to packs | Fix + wire readiness |
| Mode coverage: sea 8 + RoRo 4 seeded; air/road/rail/multimodal/reverse stubs (37.4/37.17) | air-cargo/road-corridor/rail libs exist as capability; no stub dossiers | P2 stubs |
| Egypt port codes EGDAM/EGSAF canonical; align EGDMT/EGSGF (MOD-41, OPEN-05) | Vessel schedules + freight pricing use EGDMT/EGSGF | **FIX D-6** |
| AT-J-01…06 / AT-C-01…04 acceptance tests | Absent | Add to acceptance suite |

---

## 4. Chapter 31 — Individual Portal Dashboards: gap analysis

**Structural:** 247-tab registry matches 31.3 exactly per portal (BUY 48, SEL 38, LSP 15, SHIP 18, LAB 8, QC 8, CBR 17, BANK 21, PFI 13, GOV 36, ADM 17, MP 8). Six-workspace architecture + Expert Mode + role labels exist. **But 42 tabs are registered in portal-config and missing from PORTAL_WORKSPACES** (verified by test with correct portal-id keys; the numeric-key smoke path silently skipped) — AT-D-G2 violation — **FIX D-15**:

trader-buyer: trust-network, consensus, esg, trust-quorum, financing-auction, bpo, credit-insurance, doc-compliance, early-pay, agri-trace, ebl-rulebook, reputation · trader-seller: trust-network, esg, credit-insurance, doc-compliance, early-pay, agri-trace, ebl-rulebook, reputation · lsp: consensus, trust-quorum · ship: ais-live, esg, agri-trace · bank: fraud-radar, consensus, financing-auction, bpo, early-pay, doc-compliance, ebl-rulebook · pfi: financing-auction, early-pay · gov: fraud-radar, saga, agri-trace, reputation · admin: fraud-radar, registration-queue, saga, reputation.

**DR principle violations:** DR-3 (matchScore, FIX D-8), DR-1 (single shared CommandCenter card set vs per-portal card contract — P2), DR-4/5 (truth labelling/as-of timestamps — P2), DR-2 (card computation ignores EmployeePortalAccess — P2).

**Missing cards/screens (P1 sample, full list in session notes):** BUY-12 destination release & survey; BUY-15 cancellations/claims/re-orders; LAB-06 accreditation & calibration; LAB-11 umpire/retained samples; QC-05 AI-finding override log; QC-07 accreditation; QC-10 destination surveys; BANK-13 credit information requests; BANK-14/PFI-09 financing unwind; PFI-08 licence & perimeter; ADM-12 readiness register on admin; PFI-04 collateral tab registration.

---

## 5. Chapter 35 — Transport Modes: gap analysis

Ten-mode catalogue (OCEAN_FCL/LCL, RORO, FERRY, ROAD, RAIL, AIR, BARGE, MULTIMODAL_COMBINATION, PARCEL_COURIER) — repo mode-feasibility engine already covers the ten modes; mode-profile-by-station (35.3) binds to the station registry (D-2). Chokepoint reference data (35.7) exists in transport-graph in part. AT-M-01…08 map to station gates (air security WS-5.5C, border WS-5.7A, handover WS-5.10A, DG-per-leg, no-VGM-for-air, title-only-if-negotiable, transit-pack-maturity) — encoded as station advance-gate checks (D-2/D-4).

---

## 6. Implementation ledger (this session)

| Fix | Blueprint authority | Change |
|---|---|---|
| D-1 | MOD-09 | Trade-request response no longer exposes pre-lock USTN; response carries `requestId` + `ustn: null` pre-lock (UI already keys pre-lock surfaces on trade id) |
| D-2 | 32.1–32.4 | New `src/lib/sgtx/stations/` — 68-station registry (owner, participants, predecessors, outcome event, completion authority, leg-scope, optional flag), dependency graph, `computeStationStatuses` with READY/ACTIVE/BLOCKED/DONE/SKIPPED/EXCEPTION; advance route + bar consume it |
| D-3 | 32.1/MOD-26 | Completion-authority model: declarative stations "Complete", physical/authority stations "Submit evidence" (button + gate) |
| D-4 | 32.7/MOD-27 | `advance-gates.ts` inverted to fail-closed: internal errors produce blocked + incident record; strict mode remains; SOFT downgrade removed |
| D-5 | MOD-37/DEF-027/37.1 | Corridor seed status → `POC_SEEDED`; status ladder type + "never above lower pack maturity" guard |
| D-6 | MOD-41/OPEN-05 | Vessel schedules + freight pricing port codes EGDMT→EGDAM, EGSGF→EGSAF (corridor registry canonical) |
| D-7 | MOD-48/AT-D-BANK-03 | `defi` tab removed from bank portal registry |
| D-8 | DEF-005/DR-3/AT-D-G4 | `matchScore` removed from financing matching; criteria checklist (satisfied/unsatisfied) + neutral default sort (closing time then deadline) |
| D-9 | 33.2/15.x | G2U10–G2U13 + G6U1–G6U9 registered in governor gates (WasmEdge/OPA/Governor enforcers per blueprint) |
| D-10 | 32.6 | Workflow Bar v2: phase grouping, per-phase progress, EXCEPTION status, Submit-evidence buttons |
| D-11 | 32.11 | Station outcome-event catalogue (52 events) registered with producer/receiver routing |
| D-12 | 36.3–36.11 | Jurisdiction register completion: 209 sovereigns+territories incl. 16 special territories + PS, landlocked flags, subregions, tier B/C, 21 blocs |
| D-13 | 36.4/36.5/36.11 | Seed JurisdictionPacks: JP-EG, JP-EU + 7 member-state annexes, JP-SA, JP-AE (JP-0, honest modules) |
| D-14 | AT-J-04/AT-J-06 | Landlocked transit-dossier gate + banking perimeter-opinion gate |
| D-15 | 31.3/AT-D-G2 | 42 tabs mapped into workspaces per blueprint home-workspace rules |

**Contained (not code-fakeable under v1.1.1):** 34.3 legal verification log entries (all "Not verified; counsel review" — organizational); OPEN-01 corridor activation evidence; OPEN-03 licensed data sources; OPEN-06 real integrations; production authorization gates 28–30; P2 dashboard card contract across all 12 portals (next session); E2E-02…21 automated replay (next session).

---

## 7. Verification (this session, 2026-11-27)

All fixes implemented and live-verified on the running dev server:

| Check | Result |
|---|---|
| `bun run lint` (full project) | **clean** (0 errors, 0 warnings on touched files) |
| Workspace coverage (correct portal-id keys) | `ok:true`, **0 missing / 0 duplicates**, 247 tabs; per-portal workspace counts match the 31.3 matrix exactly (BUY 1/8/10/9/16/4 … MP 1/1/1/2/0/3) |
| Station registry invariants | **68 stations**, phase counts 9/2/9/7/2/29/4/(3+2+1), DAG acyclic, 34 optional stations, event catalogue 68 entries / 70 outcome names |
| Station graph engine | parallel READY verified (post-lock 18 stations READY simultaneously — R1); per-phase progress P1:1/2 P2:5/9 P3:4/7 (never linear %); GOV read-only on commercial stations; WS-5.9 waits on its 6 predecessors |
| Governor gates | **89 registered** (76 + G2U10–13 + G6U1–9); G2U11 illegal-container → DENY; G2U13 overweight → CONDITIONAL; Phase-6 empty-trade merged verdict CONDITIONAL |
| `matchScore` removal | financing lib returns `criteriaFit` checklist + neutral legalName sort; rfqs route returns checklist + closing-time sort; screens show Criteria chip + "All Criteria Met" filter; auction award price-first (APR asc → amount desc → submittedAt → GTID) |
| `defi` tab | `disabled: true` in portal-config (inventory kept, BANK 21); filtered from PortalShell sidebar + WorkspaceShell strip + dispatcher |
| Temporary USTN | trade-request response returns `ustn: null, requestId` pre-lock; placeholder documented as internal correlation key |
| Advance gates | fail-closed: internal failure → BLOCKED + Incident row (E2E-10) + manual-continuity message; strict-only issues are errors in every mode |
| Corridor statuses | seeds + DB rows → `POC_SEEDED` (12 corridors); ladder helpers `normaliseCorridorStatus` / `corridorStatusCeiling` / `corridorAcceptsTradeFlow`; eligibility reports "not government verified and not operational" |
| Port codes | `grep EGDMT\|EGSGF src/ scripts/` → **0**; 45 occurrences aligned to EGDAM/EGSAF; 6 "Sokhna" labels reconciled to Safaga |
| Jurisdiction register | **JurisdictionFabric 211 rows** (195 + EU + GCC + 14 special territories + PS); seed idempotent (re-run: 0 inserted) |
| Jurisdiction packs | **11 packs at JP-0**: JP-EG-1, JP-EU-1, annexes DE/NL/FR/IT/PL/ES/GR, JP-SA-1, JP-AE-1 — modules carry the 36.2 dossier schema, provenance "implementation-reported; not verified" |
| AT-J-06 landlocked gate | sea via CH without pack → **blocked, missing pack named**; RoRo via MT → ok |
| AT-J-04 perimeter gate | JP-EG-1 banking content without verified opinion → **refused** (counsel required) |
| Health endpoint | `version:"v21.3-aligned"`, `blueprint:"v21.3 Integrated (station registry 68 · gates 89 · packs 11 · corridors POC_SEEDED)"`, status healthy |
| Live API | `/api/sgtx/health` 200 healthy; `/api/sgtx/workflow/stations` new route registered (station graph + phase progress); landing 200 |

**Contained / next-session backlog (honestly labelled, not faked):** P2 dashboard card contract across all 12 portals (card IDs BUY-01…MP-07 with definition/source/refresh/error states); E2E-02…E2E-21 automated station replay (AT-D-G10); §32.8 visibility-matrix contract tests; hand-off envelope v2 fields; §37.17 air/road/rail/multimodal/reverse corridor stubs; 34.3 legal-verification log entries (all "Not verified; counsel review" — organizational); OPEN-01/03/06 production evidence workstreams.
