# SGTX Baseline Gap Analysis — Parts IV–VII (§17–§37)

**Task:** LOG-D (read-only audit) · **Scope:** Master Logistics Architecture Corrective Baseline, Parts IV–VII vs. codebase at `/home/z/my-project`
**Sources inspected:** `SGTX_LOGISTICS_BASELINE_EXTRACTED.txt` lines 779–1248 · `src/lib/sgtx/**` · `src/app/api/sgtx/**` · `prisma/schema.prisma` (9,465 lines, ~420 models)
**Legend:** ✅ ALREADY-IMPLEMENTED · 🟡 PARTIAL · ❌ MISSING — with `file:line` evidence. Priority: P0 (blocks production authorization of a mode/engine), P1, P2.

---

## §17 Ocean Freight

| Req | Status | Evidence / Gap | Priority |
|---|---|---|---|
| Full lifecycle (booking→acceptance→amend→equipment alloc→empty pickup→stuffing→VGM→SI→draft B/L→issue→vessel events→discharge→import release→container return) | 🟡 PARTIAL | **Have:** `LogisticsBooking` model PENDING\|CONFIRMED\|CANCELLED\|AMENDED + `amendedFrom` (schema:6502–6518); `BookingConfirmation` w/ vessel/voyage/POL/POD (schema:3032–3050); VGM engine `src/lib/sgtx/execution/vgm.ts:86–240` (`submitVgm`, `isVgmCompliant`, `submitVgmToCarrier`) + `VgmVerification` model (schema:9120) + SOLAS blockers in `execution/index.ts:678–700,730–774`; SI submit `dcsa/index.ts:119–134`; vessel events `DcsaTrackingEvent` DEPARTURE/ARRIVAL/GATE_IN/GATE_OUT/LOADED/DISCHARGED/RECEIVED/DELIVERED/CUSTOMS_RELEASE (`dcsa/index.ts:225–249`); JIT port calls, IoT, gate moves, load lists (`dcsa/index.ts:308–601`). **Missing:** equipment allocation, empty pickup, stuffing lifecycle, discharge→import release→container return as a tracked container lifecycle; no named ocean execution engine (mode engine comment: "the future ocean/rail/ferry engines" — `transport-documents/index.ts:13`). | P0 |
| §17.1 B/L draft receipt/review, amendment, surrender request/confirmation, TELEX RELEASE (carrier-authoritative) | 🟡 PARTIAL | **Have:** `transport-documents/index.ts` — 11 doc types incl. BILL_OF_LADING/E_BL (42–95); state machine DRAFT→ISSUED→SURRENDERED→RELEASED/AMENDED/CANCELLED (56–133); `amendDocument` preserves pre-amendment snapshot + re-hash (530–569); `verifyDocument` SHA-256 (653); DCSA eBL create + SI (`dcsa/index.ts:72–134`); **eBL issue/surrender correctly fail-closed** ("CONTAINED, not IMPLEMENTED" — `dcsa/index.ts:137–185`). **Gaps:** `surrenderDocument(id)` takes NO actor/authority param (`transport-documents/index.ts:447–476`) and its API route imports `requireGovernor` but **never calls it** (`api/sgtx/transport/documents/[id]/surrender/route.ts:2,11–38` — dead import) → any caller flips ISSUED→SURRENDERED; `releaseDocument` records `releasedBy` GTID but does not verify carrier authority (`:486–521`); **TELEX RELEASE: 0 hits codebase-wide** (grep `telex|TELEX` across `src/`); no surrender request→confirmation two-step; no amendment-after-issue approval flow. | **P0** |
| §17.2 Vessel schedules + cutoffs (booking/SI/VGM/gate-in/cargo), rollover/blank sailing/offload/port omission/substitution | 🟡 PARTIAL | **Have:** `DcsaCommercialSchedule` w/ `cutoffTime` (doc) + `cyCutoffTime` (CY gate-in) (schema:4814–4848, `dcsa/index.ts:369–406`); `ShippingSchedule` model (schema:8474–8490); vessel tracking (`ai/vessel-tracking.ts`, `ais-vessel-tracking.ts`, AIS stream). **Gaps:** no booking/SI/VGM/cargo cutoff *clocks* (cutoff fields stored, not monitored); **rollover / blank sailing / offload / port omission / substitution: 0 hits** (grep across `src/`); no failed-transshipment handling; no downstream commitment/cost reassessment. | P0 |
| §17.3 Demurrage/detention (party free time, empty-return deadline, no universal 48h) | 🟡 PARTIAL | **Have:** `src/lib/sgtx/demurrage/index.ts` (608 lines): per-port `PORT_FREE_TIME` table (51–77); `PortFreeTime` model (schema:7205) + lazy seeding (504–542); `CarrierDemurrageTariff` model (schema:4333) resolved caller-side (307–316); tiered `calculateDemurrage` pure fn (353–424); `DemurrageTracking/Alert/Dispute` models + `/api/sgtx/demurrage/{calculate,track,alerts,forecast,dispute,port-free-time}` routes; `governorDecisionId` persisted (592). **Gaps:** free time is **port-based, not party/contract-specific**; "Detention free time is assumed equal to demurrage free time" (`:283` — assumption the baseline forbids); hardcoded `WARNING_48H`/`WARNING_24H` statuses (`:14–15,276–277` — baseline: no generic 48-hour alert); **no empty-return deadline clock**; extensions stored (`extensionDays/extensionPolicy`) but **no extension workflow/recalculation**; no dispute→ledger/final-invoice reconciliation linkage. | P0 |
| §17.4 LCL (CFS/consolidation/deconsolidation) + bulk (draft survey, sampling) | ❌ MISSING | LCL/CFS/deconsolidation: incidental mentions only (workflow text, RFQ enums); bulk draft survey/sampling: **0 hits**. No CFS or bulk models. | P2 |

## §18 Air Freight — AIR_FREIGHT_EXECUTION_ENGINE

| Req | Status | Evidence / Gap | Priority |
|---|---|---|---|
| Lifecycle: booking, cargo acceptance, security screening, ground handling, transit/connection, customs, release, POD | 🟡 PARTIAL-STRONG | **Have:** `src/lib/sgtx/air-cargo/index.ts` (1,099 lines): `createAirBooking` (303), `recordStatusEvent` (487), `calculateChargeableWeight` (572), `assignUld` (772), `isValidAirStateTransition` (1059); MAWB/HAWB (`WAYBILL_TYPES` :97, IATA AWB serial+check digit :1091–1093); IATA ONE Record (`one-record.ts`, 686 lines); rich schema: `AirBooking/Waybill/CargoShipment/Uld/Piece/SecurityRecord/CustomsOperation/ReconciliationEvent/StatusEvent` (schema:3527–3976). **Gaps:** `checkCutoffs` is a **stub always returning `{passed:true}`** (`index.ts:1051–1052`); `recordSecurityScreening` stub returns `{recorded:true}` w/o persistence (`:1082–1084`); `optimizeUldBuildup` / `validateAirDocumentConsistency` stubs (`:1078,1086`). | P1 |
| Exceptions (offload, missed cutoff/connection, capacity refusal, damage, security rejection) | 🟡 PARTIAL | `AirIrregularity` model enumerates DELAY\|CANCELLATION\|**OFFLOAD**\|NO_SHOW\|**MISCONNECT**\|MISROUTE\|SHORTAGE\|DAMAGE\|SECURITY_HOLD\|DG_REJECTION\|CUSTOMS_HOLD\|ULD_SHORTAGE\|AIRPORT_CLOSURE\|WEATHER (schema:3809–3825) — but no engine logic that *raises* them from cutoff/flight state; capacity-refusal/substitution not modeled. | P1 |
| Provider taxonomy: airline vs forwarder vs ground handler | ✅ IMPLEMENTED | `air-cargo/adapters.ts`: `AirlineAdapterInterface` + `GhaAdapterInterface` + registry (`:42–664`, EgyptAir "MS" adapter); `providerType` enum incl. AIRLINE\|FREIGHT_FORWARDER\|GHA (schema:7423,8991); GHA cutoffs `cargoCutoffMins/customsCutoffMins/securityCutoffMins/airlineCutoffMins/buildupCutoffMins` (schema:3994–3998). | — |

## §19 Rail

| Req | Status | Evidence / Gap | Priority |
|---|---|---|---|
| Execution engine: wagon assignment, interchange, border processing, gauge change | 🟡 PARTIAL-STRONG | **Have:** `src/lib/sgtx/rail/index.ts` (784 lines): `createRailBooking` (109), `registerTrain` (337), `addWagon` (435), `assignWagonToBooking` (480 — sets LOADED + status event), consignment (CIM/SMGS), transit, terminals; models `RailBooking/Consignment/StatusEvent/Terminal/Train/Transit/Wagon` (schema:7578–7713); state set incl. `AT_BORDER` (`rail/index.ts:36,45`); `/api/sgtx/rail/{[id],terminal,train}` routes. **Gaps:** interchange/border = a status string, not a processing workflow (documents, customs, dwell); **gauge change referenced only in comments** ("1520mm gauge CIS" — `:29`) — no workflow; rail exceptions (wagon shortage, missed connection, detention) not modeled as engine logic. | P1 |

## §20 RoRo

| Req | Status | Evidence / Gap | Priority |
|---|---|---|---|
| Vehicle/rolling cargo ID, VIN, condition inspection, photos, keys custody, terminal receiving, stevedore handover, loading/discharge | ✅ PARTIAL-STRONG (best-of-modes) | **Have:** `src/lib/sgtx/roro/index.ts` (1,581 lines): VIN-level units with **VIN uniqueness validation** (`:713–720`); gate events w/ `vinScan` (`:1043–1082`); inspections PRE_LOAD etc. w/ `preExistingDamage/newDamage/photos/videos/aiDamageAssessment` (`:1115–1157`) + `keysPresent` (schema:8118, `:1168`); damage verdict comparison (`:189`); voyages/yard/manifests/B-L (`RoRoBillOfLading` schema:8027 + `/api/sgtx/roro/[id]/bl`); Egypt Art 59–62 VIN-level customs reconciliation (`:303–408`) + `EgyptRoRoAdapter` (schema:5327) + `/api/sgtx/roro/egypt-adapter`; 10 `RoRo*` models (schema:8027–8265); vessel schedules + capacity + booking (`tcn/vessel-schedule.ts:95–233`). **Gaps:** keys = single boolean, **no keys-custody chain**; stevedore handover not an explicit workflow; fuel/battery condition absent; connection to quotations/contracts only via TCN corridor seed. | P2 |

## §21 Multimodal / Ferry / Barge — MULTIMODAL_ORCHESTRATION_ENGINE

| Req | Status | Evidence / Gap | Priority |
|---|---|---|---|
| Per-leg provider/contract/price/payment/custody/liability/evidence; explicit provider-to-provider custody transfer (cargo+equipment, condition, seal, docs, time, location, acceptance) | 🟡 PARTIAL | **Have:** `transport-graph/index.ts` + `TransportLeg` model: per-leg `providerGtid/providerType/mode/handoffLocation/handoffType`, `modeEngineRef` links to mode engines (schema:8978–9018); continuity validation leg N end == leg N+1 origin (`transport-graph:240–296,612–655`); `assignProviderToLeg` (`:782`), `linkLegToModeEngine` (`:817`); FERRY_DOCUMENT type (`transport-documents:193`); multimodal metrics tower (`control-towers:105,568`); Incoterm engine w/ named-place obligations (`incoterms/responsibility-engine.ts`, `incoterm-engine/`). **Gaps:** **no custody-transfer object** (condition/seal/documents/acceptance at boundary); per-leg contract/price/payment/liability not linked on legs (only `estimatedCostUsd`); ferry booking/boarding/disembarkation lifecycle ❌; **barge ❌** (incidental mentions only). | P1 |

## §22 Warehouse — WAREHOUSE_EXECUTION_ENGINE

| Req | Status | Evidence / Gap | Priority |
|---|---|---|---|
| Appointment→arrival→gate-in→receiving→inspection→put-away→inventory→picking→packing→cross-dock→dispatch→release; ASN, dock scheduling, lot/batch, quarantine; every movement references cargo+custody | ❌ MISSING | No warehouse engine, no `Warehouse*` models (schema hits are enums/providerType lists: 6692,7423,8991; `warehouseArrivalTime` on Shipment:340; landed-cost fee:6357; `WAREHOUSE_MISMATCH` reconciliation enum:3871). No putaway/crossdock/dock-scheduling/ASN logic (grep 0 functional hits). Lot model exists (`Lot` schema:6968) but only for lab/QC agri flows. | **P0** |

## §23 Customs — GLOBAL_CUSTOMS_EXECUTION_ENGINE

| Req | Status | Evidence / Gap | Priority |
|---|---|---|---|
| Common lifecycle: prep→validation→authorization→submission→ack→ref→polling→amendment→exam notice→inspection→hold→doc request→assessment→payment verification→release→reconciliation | ✅ IMPLEMENTED (core) | `customs-gateway/declaration-lifecycle.ts`: 20-state machine DRAFT→VALIDATING→READY→BROKER_REVIEW→BROKER_CERTIFIED→GOVERNOR_APPROVED→SIGNED→SUBMITTED→ACKNOWLEDGED→PROCESSING→ACCEPTED + CUSTOMS_HOLD/PGA_HOLD/CORRECTION_REQUIRED/REJECTED/CANCELLED/EXPIRED (`:58–101,105–117`); "SGTX NEVER auto-advances past BROKER_REVIEW without broker certification" (`:54–56`); declaration-versioning, retry-engine, hold-management, reconciliation, webhook-security, status/error-normalization, adapter-health, broker-routing/onboarding/BOYC. **Gaps vs §23:** no explicit amendment-after-ack state (CORRECTION_REQUIRED→DRAFT only), polling is implicit in PROCESSING, examination-notice/assessment/**official payment verification** states not modeled. | P1 |
| Jurisdiction adapters (Egypt baseline; US ACE, EU UCC/ICS2/AES/NCTS, UAE, Saudi, UK roadmap) | 🟡 PARTIAL | **Registered adapters** (`customs-gateway/adapter-registry.ts:713–733`, `country-adapter-registration.ts:222–359`): **Egypt** (Nafeza `gov/nafeza.ts`, CargoX `gov/cargox*.ts`, ETA, CBE — real integration direction), **US ACE** (`adapters/us-ace-adapter.ts`), **EU gateway** (`adapters/eu-gateway/` + member-state registry, ICS2/ENS in `compliance/ics2-ens.ts`, `eu-ics2.ts`), Germany-import, India, Singapore, South Korea, Colombia, Chile, Australia, Brazil — 16 total, with health statuses SANDBOX_CONNECTED/PRODUCTION_CONNECTED/LEGAL_AUTHORIZATION_REQUIRED (`adapter-registry.ts:27–35`). **Gaps:** **UAE & Saudi NOT gateway adapters** — `compliance/gcc-customs.ts:2` "Logic module with **mock filings**. Real FASAH/Dubai Trade API integration deferred" (+ `gcc-fasah.ts` logic-only); **UK absent from registry** — `compliance/uk-cds.ts` is a SAD-box data-structure module, not an execution adapter. | P1 |
| Physical examination workflow (authority, location, appointment, seal removal/replacement, sampling, findings) | ❌ MISSING | No structured examination workflow found (grep "physical examination" → only incidental refs: `ria/`, `corridor/`, chile-adapter comments). | P2 |

## §24 Trade Compliance — GLOBAL_TRADE_COMPLIANCE_ENGINE

| Req | Status | Evidence / Gap | Priority |
|---|---|---|---|
| Restricted-party screening, sanctions, export controls, dual-use, licenses, DG | 🟡 PARTIAL-STRONG | **Have:** `compliance/sanctions-screening-engine.ts` (party/vessel screening, match scores, OpenSanctions mapping); sanctions sync: `ofac-sdn-sync.ts`, `un-sanctions-sync.ts`, `eu-sanctions-sync.ts`, `opensanctions-client.ts` + `OfacSdnEntry/UnSanctionsEntry/EuSanctionsEntry` models (schema:7072,9051,5379); `ComplianceScreening` model (1054); `engines/license-engine.ts` (dual-use EU Reg 2021/821, BAFA patterns :91–116, `checkLicenseRequired`/`validateLicense` :138,183) + `license/index.ts:452` `determineLicenseRequirement` + ExportLicense model (5430); DG: `execution/dangerous-goods.ts` + `DangerousGoodsDeclaration` (4775) + `AirDgRecord` (3719); AI advisory-not-approval posture (`ai/compliance-gate.ts`). **Gaps:** no unified GLOBAL_TRADE_COMPLIANCE_ENGINE; rule metadata (jurisdiction/source/effective-date/version/**owner/review**) only partially in `RegulatoryChangeLog/V2` (7836,7854); import restrictions/prohibited-commodities country coverage thin (`product-compliance.ts`). | P1 |

## §25 Insurance, Liability, Claims

| Req | Status | Evidence / Gap | Priority |
|---|---|---|---|
| CARGO_RISK_AND_INSURANCE_ENGINE / CARRIER_LIABILITY_ENGINE / CARGO_CLAIMS_ENGINE | 🟡 PARTIAL | **Have:** `insurance-lifecycle/index.ts` (1,373 lines: QUOTE→BIND steps, policy enrichment, `bindPolicy` :446); `cargo-insurance/index.ts` (providers/policies/coverage types); **`claim/index.ts` (1,103 lines)** — full claim lifecycle: file/review/accept/reject/resolve/escalate/withdraw/close + `addEvidence` + `linkToReturn` (:247–976), CLAIM_TYPES/STATUSES (:58–99); models `InsurancePolicy/Provider/Claim/Lifecycle` (schema:6088–6130, 3013). **Gaps:** **NO CARRIER_LIABILITY_ENGINE** (string hits only in contract clauses `contracts/generator.ts` + landing catalog); no statutory-vs-contractual-vs-purchased liability distinction; vehicle/equipment/warehouse policy classes absent; limits/deductibles/exclusions/territories not structured. | P1 |

## §26–27 Event / Evidence Architecture

| Req | Status | Evidence / Gap | Priority |
|---|---|---|---|
| Event envelope: event_id/type, source system, actor, evidence hash, append-only, no overwrite | ✅ IMPLEMENTED | `event-spine/index.ts` (871 lines) + `CanonicalEvent` model (schema:4259–4297): unique `eventId`, eventType+category (OBSERVATION/ASSERTION/CONFIRMATION/COMMAND), **three timestamps** (event/observation/effective), `sourceSystem`, `authority`, `evidenceReference`, `previousEventHash`+`eventHash` SHA-256 chain, `policyVersion`, `actor`, `authorizationContext`, status RECORDED/PROVISIONAL/**SUPERSEDED**/REJECTED (correction-not-overwrite); `appendEvent` idempotent on `idempotencyKey` incl. race handling (`:390–441,535`); `verifyEventChain`/`replayFromHistory` (:667,728); Loom Governor hash chain + `loom-verifier.ts` full replay w/ tamper detection; `recovery-vault/index.ts` content-addressed forensic vault (SHA-256 `entryHash`); `evidence-package/` + `evidence-quality.ts`; Stripe-style `idempotency-middleware.ts` (X-Idempotency-Key, in-flight duplicate rejection :150–160). | — |
| Evidence classified by source (gov/carrier/terminal/warehouse/…/AI advisory separately); AI not authoritative | 🟡 PARTIAL | `authority` field is a free string (SGTX/BANK/CUSTOMS/COURT), **no source-classification taxonomy** incl. separate AI-advisory class; no provenance/verification-status/limitations record per evidence item. `non-custody-attestation` covers funds custody, not evidence authority. | P1 |
| §27: repeated terminal message must NOT create repeated gate-out; NATS outbox consistency | ❌ MISSING (dedup) | `/api/sgtx/dcsa/gate/route.ts` POST → `recordGateMove` (`dcsa/index.ts:526–554`) — **no idempotency/dedup key check** (no findUnique/findFirst in dcsa lib) and route passes raw body; a repeated terminal message creates a duplicate physical gate-out row. No transactional-outbox/NATS durable delivery found (`feelock-nats` is a KV cache with Prisma source-of-truth; `integration-catalog`/`integration-alerts` track health, not outbox). events/emit route is a 4-type diagnostic allowlist only (`api/sgtx/events/emit/route.ts:22–33`). | **P0** |

## §31 Unified Exception & Recovery Engine

| Req | Status | Evidence / Gap | Priority |
|---|---|---|---|
| 9 states: DETECTED/ACKNOWLEDGED/UNDER_ASSESSMENT/PROTECTIVE_ACTION_REQUIRED/CORRECTIVE_ACTION_PENDING/WAITING_FOR_AUTHORIZATION/RESOLVED/CLOSED/REOPENED | 🟡 PARTIAL | `exception-engine/index.ts:161–168` — `EXCEPTION_STATUSES = [OPEN, ACKNOWLEDGED, IN_PROGRESS, RESOLVED, ESCALATED, CLOSED]`. **Missing 5 of 9 baseline states** (UNDER_ASSESSMENT, PROTECTIVE_ACTION_REQUIRED, CORRECTIVE_ACTION_PENDING, WAITING_FOR_AUTHORIZATION, REOPENED). | **P0** |
| Case captures shipment/container/leg, responsible party, accountable owner, immediate action, revised ETA, financial impact, authorization, evidence | 🟡 PARTIAL | `raiseException` captures ustn/category/type/severity/state-vector/affectedScope JSON (`:355–447`); `acknowledgedBy/resolvedBy` + notes. **No** responsible-party/accountable-owner/authorization/financial-impact/revised-ETA/notifications fields; no container/leg references (scope JSON only). | P0 |
| Mode-specific playbooks (road/ocean/air/rail/RoRo/ferry/barge/warehouse/customs/multimodal); generic 12/24/48h not a substitute | ❌ MISSING | Recovery paths are **trade-domain generic** (RECONCILIATION/FINANCIAL/EXECUTION/CLOSURE — `:88–156`), **no mode-specific playbooks** (grep "playbook" 0 hits in engine). Generic severity SLA table 1/4/8/24/48h (`:173–184`) is exactly the pattern the baseline says "cannot substitute for recovery workflows". | P0 |

## §32 SLA & Time Management — LOGISTICS_SLA_ENGINE

| Req | Status | Evidence / Gap | Priority |
|---|---|---|---|
| Clocks for quote response, booking, empty pickup, loading, gate-in, departure, border, handover, arrival, customs, delivery, empty return, payment; start/stop event, calendar, timezone, holidays, responsible party, escalation | ❌ MISSING (logistics) | `payment-sla/index.ts:30–75` — only 5 payment/settlement SLA types (MANIFEST_GENERATION/BANK_DISPATCH/BANK_ACK/EGP/USD_SETTLEMENT) w/ start/stop/credits (`recordSlaStart/End`, breaches, notify :176–502). `SlaMetric` model (schema:1763–1771) is **platform availability** (availabilityPct/p95Latency/errorRate) — not logistics clocks. Milestone overdue detection uses flat 12h window (`execution/index.ts:560–565`). **No** quote-response/booking/pickup/loading/gate-in/departure/border/handover/arrival/customs/delivery/empty-return clocks; no calendars/timezones/holiday rules; no responsible-party or escalation-threshold per clock. `/api/sgtx/sla` route = thin GET/POST over payment SLA. | **P0** |

## §33 Demurrage & Detention Engine

Same engine as §17.3 — see table above. Summary: 🟡 PARTIAL.
Calculation/tariff/alerts/dispute/tracking/forecast **implemented** (`demurrage/index.ts`, 7 API routes, 5 models). **Gaps:** party-specific free time ❌ (port-level); empty-return deadline ❌; extension workflow + recalculation ❌; dispute→ledger/obligation/invoice reconciliation ❌; violates "no assumption" rule once ("detention free time assumed equal to demurrage" `:283`) and retains generic WARNING_48H tier (`:276–277`).

## §35 Delivery, POD, Equipment Return

| Req | Status | Evidence / Gap | Priority |
|---|---|---|---|
| Formal POD: appointment, arrival, recipient authorization, delivered quantity, condition, time/location, receiver signature, driver identity, evidence; complete/partial/failed/refused/damaged/authorized-alternative | 🟡 PARTIAL-STRONG | **Have:** `delivery-acceptance/index.ts` (1,085 lines): DELIVERED→ACCEPTED/REJECTED/**PARTIAL_ACCEPTANCE** (:14–16,63–66); **goods-received tolerance verification** (:203–241); temperature compliance (:241); auto-claims on reject/partial (:33,821–839); `addEvidence` (:971); `DeliveryAcceptance` model (schema:5083); POD doc type in transport-documents. **Gaps:** delivery **appointment**, recipient authorization/**authorized-alternative recipient**, **receiver signature**, **driver identity**, damaged-delivery outcome distinct from rejection — all absent. **Critical:** legacy one-click buyer DELIVERED still live at `/api/sgtx/execution/delivery/confirm` → `execution/index.ts:471–557` (buyer-only check, milestone write) — the exact pattern §35 orders replaced; two competing delivery paths. | **P0** |
| Delivery and container return as **independent lifecycles**; empty return: instruction, depot, inspection, damage/cleaning, gate-in, empty EIR, receipt time, owner acknowledgement, financial reconciliation | ❌ MISSING | `returns/index.ts` is a **goods-returns** engine (9 types: REJECTION/REPAIR/RE-EXPORT…, child USTN) — not empty container return. Empty-return as equipment lifecycle: only carrier status-string mapping `EMPTY_RETURNED` (`logistics/carrier-apis.ts:73,387`). No EIR model, no depot inspection/reconciliation (grep "EIR" → 1 cosmetic hit). | **P0** |

## §36 Control Tower

| Req | Status | Evidence / Gap | Priority |
|---|---|---|---|
| **Role-specific** dashboards (executive, operations, financial, provider, buyer, governance, security); every alert has owner + object ref + next action | 🟡 PARTIAL | **Have:** `control-towers/index.ts` (800 lines) — mode towers: Global/RoRo/Air/Road/Ocean/Multimodal/Rail + `buildUnifiedControlTower` (:644–746); API `/api/sgtx/control-tower/{,air,ocean,rail,road,roro,multimodal,global}`; `seller/control-tower.ts`; dwell/congestion/trade-health bands (:142–178). **Gaps:** organized **by mode, not by role** — no executive/financial/provider/buyer/governance/security views; no overdue-debts/suspended-parties/credit-use/marketplace-provider views; alerts lack owner+object+next-action contract (integration-alerts/monitoring cover infra only). | P1 |

## §37 Capability Maturity Engine

| Req | Status | Evidence / Gap | Priority |
|---|---|---|---|
| 8 states DOCUMENTED/DESIGNED/IMPLEMENTED/TESTED/SANDBOX_INTEGRATED/PRODUCTION_INTEGRATED/OPERATIONALLY_VALIDATED/PRODUCTION_AUTHORIZED; per-capability owner, evidence, tests, limitations, authorization | ❌ MISSING (as specified) | `production-readiness/index.ts` (4,670 lines) ladder is **integration-catalog-level** (`IntegrationCatalog` statuses: NOT_DISCOVERED→DISCOVERED→DOCUMENTED→CONTACT/CREDENTIALS_REQUIRED→SANDBOX_AVAILABLE/CONNECTED→CERTIFICATION_*→PRODUCTION_READY/CONNECTED + DEGRADED/OUTAGE/MANUAL_ONLY, `:2558–2585`), with gap detection + `production-runbooks.ts`. No **capability-level** ladder (no DESIGNED/IMPLEMENTED/TESTED/OPERATIONALLY_VALIDATED/PRODUCTION_AUTHORIZED; grep hits only "DOCUMENTED"), no per-capability owner/evidence/tests/limitations/authorization record. | P1 |

---

## Top P0 Gaps (production-authorization blockers)

1. **§17.1 B/L surrender is not carrier-authoritative & TELEX RELEASE absent** — `surrenderDocument(id)` has no actor/authority param and its route never invokes `requireGovernor` (dead import, `api/.../surrender/route.ts:2`); telex release has zero codebase presence. Direct violation of "AI/customer click cannot complete surrender/telex release."
2. **§35 One-click DELIVERED still live** — `/api/sgtx/execution/delivery/confirm` + `execution/index.ts:471–557` bypasses the (good) `delivery-acceptance` engine; no receiver signature/recipient authorization/delivery appointment; **empty return has no lifecycle at all** (returns engine is goods-returns; no EIR).
3. **§31 Exception state machine non-conformant** — 6 states vs required 9 (missing UNDER_ASSESSMENT/PROTECTIVE_ACTION_REQUIRED/CORRECTIVE_ACTION_PENDING/WAITING_FOR_AUTHORIZATION/REOPENED); zero mode-specific playbooks; generic severity-hour tables remain the substitute the baseline forbids.
4. **§27 Duplicate gate-out risk** — `recordGateMove`/`dcsa/gate` route have no idempotency/dedup; a repeated terminal message creates repeated physical gate events; no NATS transactional outbox.
5. **§32 Logistics SLA clocks missing** — only payment settlement SLAs exist; no quote/booking/pickup/gate-in/border/customs/delivery/empty-return clocks with calendars/timezones/parties.
6. **§22 WAREHOUSE_EXECUTION_ENGINE entirely absent** — no models, engine, ASN/dock/putaway/crossdock logic.

## Strongest conformant areas (keep & extend)
Customs gateway (20-state declaration lifecycle, broker/governor gates, 16 adapters — Egypt live, US/EU/others sandbox) · Event spine + CanonicalEvent hash chain + recovery vault + Loom replay (append-only, idempotent, supersede-not-overwrite) · RoRo (VIN, inspections, gate events, Egypt adapter) · VGM/SOLAS compliance blockers · Delivery-acceptance state machine · Demurrage calculation core · Claims lifecycle · Fail-closed eBL (correctly refuses unverified signatures).
