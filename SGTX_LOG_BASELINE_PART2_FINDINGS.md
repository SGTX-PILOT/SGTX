# SGTX Master Logistics Baseline — Part II (§7–§9) + Part X (§43–§44) Gap Analysis

**Task:** LOG-B (read-only audit) · **Scope:** `SGTX_LOGISTICS_BASELINE_EXTRACTED.txt` lines 485–576 (Part II) + 1288–1463 (Part X) vs. codebase at `/home/z/my-project`
**Method:** every claim below is backed by file:line evidence found in `prisma/schema.prisma` (9,464 lines, ~330 models) and `src/` (~230 sgtx lib modules, ~15 mode lists).
**Classification legend:** ✅ ALREADY-IMPLEMENTED · 🟡 PARTIAL · ❌ MISSING

---

## 1. §7 — Universal shipment/cargo/transport data model: entity coverage

### 1.1 Entity coverage table

| # | Baseline entity | Model / implementation in repo | Status | Evidence |
|---|---|---|---|---|
| 1 | SHIPMENT | `Shipment` + mode-specific shipment tables (`RoadShipment`, `AirCargoShipment`, `AirBooking`, `RailBooking`, `RoRoShipment`, `LogisticsBooking`) | ✅ | prisma/schema.prisma:311; 9304; 3632; 3527; 7578; 8140; 6502. Multi-shipment: `Trade.multiShipment` (:109), `Shipment.sequence` (:318), `masterContractId` (:179) |
| 2 | CONSIGNMENT | No universal consignment. `RailConsignment` (rail-only), `RoRoCargoManifest` (RoRo-only); ocean cargo identity = `TradeContainer.commodities` JSON blob | 🟡 | schema:7602; 2494; 404 |
| 3 | CARGO_ITEM | `Lot` (food lots, SSCC/batch/expiry) + `CargoPiece` (air pieces only). No mode-neutral CARGO_ITEM; cargo identity is fragmented per mode | 🟡 | schema:6968 (Lot); 4299 (CargoPiece — FK to `AirCargoShipment` only) |
| 4 | PACKAGING_UNIT | `PalletDetail` (SSCC-18 pallets, layer position, load state), `PackingPlan`, `PackingList` | ✅ | schema:1671; 1897; 2733; `src/lib/sgtx/packaging/index.ts` (unitType BAG/BOX/CRATE/DRUM/BOTTLE/BULK/EACH, line 42) |
| 5 | CONTAINER | `TradeContainer` (per-container manifest, VGM/DG/seals); `UldAssignment` (air) | ✅ | schema:367; 9022 |
| 6 | TRANSPORT_CONTRACT | No dedicated entity. `TradeContract` is the trade contract; carrier agreements live inside per-mode bookings/quotes | 🟡 | schema:279; `LogisticsBooking` 6502 |
| 7 | SERVICE_QUOTATION | `ServiceQuotation`, `LogisticsQuote`(+`LogisticsQuoteVersion`), `LogisticsQuoteV2` (itemized, `pricingUnit` TOTAL/PER_CONTAINER/PER_UNIT) + `provider-quotations` lib | ✅ | schema:829; 6576; 6819; 6684; src/lib/sgtx/provider-quotations/index.ts |
| 8 | TRANSPORT_ORDER | **No model** ("accepted executable instruction"). Closest: advisory `DispatchConsolidationProposal` (PROPOSED→ACCEPTED/DISMISSED, explicitly non-executing) and per-mode bookings | ❌ | schema:6902; grep `transportOrder\|TRANSPORT_ORDER` → 0 hits |
| 9 | TRANSPORT_LEG | `TransportLeg` (graphId, legNumber, mode, provider per leg, handoff, per-leg cost) + `RoadCorridorLeg`, `AirFlightLeg`, `RoadLeg` | ✅ | schema:8978; 8307; 3778; 9284 |
| 10 | TRIP | **No model** (actual journey entity absent) | ❌ | grep `model Trip` → 0 hits |
| 11 | TRIP_STOP | **No model** (operational stops absent) | ❌ | grep `TripStop` → 0 hits |
| 12 | EQUIPMENT_ASSIGNMENT | Mode-specific only: `RoadVehicle`, `InternationalVehicle`, `RailWagon`, `UldAssignment`, `RoadCorridorLeg.vehicleId/trailerId`. No unified equipment-assignment entity with custody semantics | 🟡 | schema:9367; 6274; 7696; 9022; 8319 |
| 13 | DRIVER_ASSIGNMENT | Mode-specific: `RoadDriver`, `InternationalDriverProfile`, `DriverJurisdictionPermission`, `RoadCorridorLeg.driverId` | 🟡 | schema:9384; 6245; 5258; 8318 |
| 14 | CUSTODY_TRANSFER | **No model, no lib.** "custody" appears only in chain-of-custody text (lab samples, FSC CoC) and the non-custody attestation of funds | ❌ | grep `CustodyTransfer\|custodyTransfer` → 0 hits; schema has no custody model |
| 15 | EXECUTION_EVENT | `CanonicalEvent` (hash-chained, 3 timestamps), `TradeEvent`, `Milestone`, `TerminalEvent`, `DcsaTrackingEvent`, `AirStatusEvent`, `RailStatusEvent`; event-spine lib | ✅ | schema:4259; 8638; 2990; 8518; 5048; 3907; 7626; src/lib/sgtx/event-spine |
| 16 | EVIDENCE_RECORD | `EvidencePackage`, `FinalEvidencePackage`, `PaymentEvidence`; evidence-package lib + quality scoring | ✅ | schema:1040; 5468; 7109; src/lib/sgtx/evidence-package |
| 17 | DOCUMENT_RECORD | `Document` (trade docs) + `TransportDocument` (11 transport doc types, SHA-256 verification) | ✅ | schema:425; 8914; src/lib/sgtx/transport-documents |
| 18 | FINANCIAL_OBLIGATION | `TradeCostObligation` (+ `LandedCostBreakdown` components) | ✅ | schema:8616; 6338 |
| 19 | PAYMENT_RECORD | `PaymentAttempt`, `PaymentEvent`, `GlobalPayment`, `PaymentLeg`, PSP attempts | ✅ | schema:2012; 7087; 5786; 7156 |
| 20 | FINANCIAL_CLEARANCE | Split across `FeeLock` (fee clearance), `FinancingPreClearanceRequest` (financing pre-clearance), `ReleaseOverride`. No single release-assessment entity bound to shipment/custody | 🟡 | schema:1992; 5569; 2602 |
| 21 | EXCEPTION_CASE | `ExceptionEvent` (§70/§72 categories, severity 1–5, resolution actions, SLA deadlines) + exception-engine lib; `ShipmentHold`, `StuckTradeAlert` | ✅ | schema:5392; 3053; 3098; src/lib/sgtx/exception-engine |
| 22 | DELIVERY_RECORD | `DeliveryAcceptance` (PoD signature, accept/reject/partial, temperature compliance, auto-claims) | ✅ | schema:5083; src/lib/sgtx/delivery-acceptance; execution `confirmDelivery` (src/lib/sgtx/execution/index.ts:471) |
| 23 | RETURN_RECORD | `ReturnRecord` + returns lib (modes validated against `RETURN_TRANSPORT_MODES`) | ✅ | schema:7987; src/lib/sgtx/returns/index.ts:81 |
| 24 | SETTLEMENT_RECORD | `SettlementInstruction`, `SettlementConfirmation`, `ReconciliationRecord`, `MicroContract`, settlement-orchestration lib | ✅ | schema:2645; 2669; 7715; 2681; src/lib/sgtx/settlement-orchestration |

**Score: 14 ✅ / 6 🟡 / 4 ❌ (24 entities).**

### 1.2 KEY CHECK — "one shipment, several consignments/containers/vehicles/providers/trips/legs; cargo custody and equipment custody may transfer separately"

| Requirement | Verdict | Evidence |
|---|---|---|
| Several **legs** per shipment | 🟡 Supported at **graph level**, not shipment level: `TransportGraph.totalLegs` → `TransportLeg[]` keyed by `graphId` with per-leg `providerGtid` (schema:8958, 8990). Legacy `Shipment` carries per-leg columns as flat fields (`transportMode`, `legSequence`, `parentShipmentId`, schema:351–353 — a chain is a linked list of Shipment rows, one mode each). The canonical `Shipment` row itself remains single-mode (`status`, single `carrierGtid`). |
| Several **containers** per trade/shipment | ✅ per **trade**: `Trade.containers → TradeContainer[]` (schema:189). 🟡 per single `Shipment`: only `containerNo String?` + `containerCount Int` (schema:321–322) — single-container legacy shape. |
| Several **providers** per shipment | 🟡 `TransportLeg.providerGtid` allows a different provider per leg (schema:8990) ✅; but `Shipment.carrierGtid` is a single carrier per row (schema:323–324). |
| Several **trips** | ❌ No TRIP entity — actual journeys not represented. |
| Cargo custody vs **equipment custody transfer separately** | ❌ No `CUSTODY_TRANSFER` entity at all. Custody is only implied indirectly via `DcsaGateMove` (container moves), `RoRoGateEvent`, `DeliveryAcceptance` — none distinguishes cargo custody from equipment (container/chassis/wagon/ULD) custody. |

**§7 verdict: PARTIAL.** The commercial/evidence/financial/exception back-half of the model is strong; the execution-organizational front-half (transport order → trips/stops → custody transfers) is missing, and the legacy `Shipment` still encodes "one vehicle/vessel, one linear status" assumptions (single `carrierGtid`, `vesselName`, single `containerNo`).

---

## 2. §8 — Canonical transport taxonomy audit

The baseline said: *"The original audit found four inconsistent mode lists. Do not create a fifth list."* The current repo contains **~15 distinct hard-coded physical-mode lists plus 3 divergent capability catalogues** — i.e. the problem has multiplied, and **no single versioned taxonomy/catalogue module exists** (no `taxonomy`, `mode-catalogue`, or `ServiceTypeDefinition` table; `ServiceCapabilityDefinition` covers only capabilities and is bypassed by most code constants).

### 2.1 Every mode list found (physical modes)

| # | Location | Values | Defect vs §8 |
|---|---|---|---|
| 1 | `src/lib/sgtx/transport-graph/index.ts:36` | ROAD, AIR, OCEAN, RAIL, FERRY, MULTIMODAL | OCEAN+FERRY spellings; **no RORO**; MULTIMODAL as mode |
| 2 | `src/lib/sgtx/impact-engine/index.ts:113` (`ALL_TRANSPORT_MODES`) | ROAD, AIR, OCEAN, RAIL, FERRY, MULTIMODAL | same as #1 |
| 3 | `src/lib/sgtx/returns/index.ts:81` (`RETURN_TRANSPORT_MODES`) | ROAD, AIR, OCEAN, RAIL, FERRY | **no MULTIMODAL, no RORO** |
| 4 | `src/lib/sgtx/trade-request/validation-gates.ts:245` (`VALID_MODES`, gate G1U7) | OCEAN, AIR, RAIL, TRUCK, ROAD, RORO, MULTIMODAL, SEA | **synonyms coexist** (OCEAN+SEA, TRUCK+ROAD); RORO present |
| 5 | `src/app/trades/new/page.tsx:276` (buyer wizard UI) | OCEAN, AIR, RAIL, TRUCK, RORO, MULTIMODAL | TRUCK spelling; no SEA/FERRY/INLAND_WATERWAY |
| 6 | `src/app/api/sgtx/execution/multimodal/route.ts:37` (`VALID_MODES`) | SEA, AIR, ROAD, RAIL, INLAND_WATER, MULTIMODAL | INLAND_WATER (baseline: INLAND_WATERWAY); MULTIMODAL accepted as a *leg* mode |
| 7 | `src/components/sgtx/transport-screens.tsx:85` (`TRANSPORT_MODES`) | ROAD, AIR, OCEAN, RAIL, FERRY, MULTIMODAL | no RORO |
| 8 | `src/components/sgtx/transport-screens.tsx:90` (`CHAIN_MODES`) | SEA, AIR, ROAD, RAIL, INLAND_WATER | comment says it "mirrors VALID_MODES" of #6 but **excludes MULTIMODAL** that #6 includes — stale cross-reference |
| 9 | `src/components/sgtx/compliance-screens.tsx:361` | SEA, AIR, ROAD, RAIL, RORO, MULTIMODAL | SEA spelling; no FERRY |
| 10 | `src/components/sgtx/government-screens.tsx:227` | SEA, AIR, ROAD, RAIL, RORO, MULTIMODAL | same as #9 |
| 11 | `src/components/sgtx/TradeCostCalculator.tsx:107` (`FREIGHT_MODES`) | OCEAN, AIR, TRUCK, RAIL, RO_RO, MULTIMODAL | TRUCK + **RO_RO** (underscore) spellings |
| 12 | `src/lib/sgtx/payments/transport-modes.ts:30` (`type TransportMode`) | SEA, AIR, **TRUCKING**, RORO, **MULTI_MODAL** | TRUCKING/MULTI_MODAL spellings; **no ROAD, RAIL, FERRY** — this is the §12 "payment-vs-transport" mode profile catalogue feeding the cinematic UI (transport-modes-section.tsx:6) |
| 13 | `src/app/_components/cinematic/multimodal-surface.tsx:127` (`ALL_MODES`) | SEA, AIR, ROAD, RAIL, INLAND_WATER, MULTIMODAL | matches #6 |
| 14 | `src/lib/sgtx/jurisdiction-pack/index.ts:106` (`CORRIDOR_MODES`) | OCEAN, ROAD, AIR, RORO, RAIL | no RAIL? — has RAIL; **no FERRY, no MULTIMODAL**; enforced by `/api/sgtx/corridor-readiness` (422 INVALID_MODE) |
| 15 | `src/lib/sgtx/logistics-quote-v2/index.ts:35` (`SERVICE_TYPES`) | ROAD, AIR, OCEAN, RAIL, MULTIMODAL, **WAREHOUSE, TERMINAL, CUSTOMS_BROKER, INSPECTION, LAB, QC, INSURANCE** | **concept conflation**: physical modes and service types in ONE list (mirrored in `LogisticsQuoteV2.serviceType` schema:6692) |
| 16 | `src/lib/sgtx/logistics/index.ts:32` (`LogisticsServiceType`) | TRUCKING, WAREHOUSING, CUSTOMS_BROKERAGE, OCEAN_FREIGHT, THC, INSURANCE, DESTINATION_HANDLING | capability-style codes used as service types |
| 17 | Prisma comments | `Shipment.transportMode` SEA\|AIR\|ROAD\|RAIL\|INLAND_WATER\|MULTIMODAL (schema:351); `TransportLeg.mode` ROAD\|AIR\|OCEAN\|RAIL\|FERRY\|MULTIMODAL (schema:8983); `RoadCorridorLeg.transportMode` ROAD\|FERRY\|RAIL (schema:8315) | three more DB-level vocabularies |
| 18 | `src/lib/sgtx/incoterm-engine/document-requirements.ts:667` | SEA, AIR, RAIL, TRUCK, RORO, MULTIMODAL | TRUCK spelling |
| 19 | `src/app/api/sgtx/compliance/eu-ics2/route.ts:38` | AIR, SEA, ROAD, RAIL | subset |

No Prisma `enum` exists for any mode (grep `^enum` in schema → only `TransportMode`-style enums absent; all modes are free `String` columns).

### 2.2 §8 four-concept separation check

| §8 concept | Baseline values | Implementation status | Evidence |
|---|---|---|---|
| (a) Physical transport mode | ROAD, SEA, AIR, RAIL, INLAND_WATERWAY | ❌ not canonicalized — 15+ divergent spellings (OCEAN vs SEA, TRUCK vs ROAD vs TRUCKING, RO_RO vs RORO, INLAND_WATER vs INLAND_WATERWAY, MULTI_MODAL vs MULTIMODAL); no enum, no versioned catalogue | table 2.1 |
| (b) Service/handling type | FCL, LCL, BULK, RORO, FERRY, PARCEL, COURIER… | 🟡 fragments only: `LogisticsQuoteV2.serviceSubtype` free-text "e.g. FCL, LCL, FTL, LTL, AIR_EXPRESS, AIR_STANDARD" (schema:6693); FCL/LCL seeded as **provider capabilities** (seed-service-capabilities.ts:135–136); BULK only a UI cargo option (PortalContent.tsx:1502) and equipment value; PARCEL/COURIER absent (only doc-courier brand names DHL/UPS/FEDEX, PortalContent.tsx:5677) | as listed |
| (c) Movement pattern | SINGLE_MODE, INTERMODAL, MULTIMODAL | ❌ absent — grep `SINGLE_MODE\|INTERMODAL` → 0 hits. Only `TransportGraph.isMultimodal Boolean` (schema:8960) and "MULTIMODAL" misused as a pseudo-mode in every list | schema:8960; lists #1–19 |
| (d) Provider capability | TRUCKING, OCEAN_FREIGHT, AIR_FREIGHT, RAIL_FREIGHT, RORO_HANDLING, TERMINAL, DEPOT, WAREHOUSE, CUSTOMS, LAST_MILE… | 🟡 three divergent catalogues: (i) `ServiceCapabilityDefinition` DB table + seed with **27 codes incl. LCL/FCL/MULTIMODAL wrongly as capabilities** (src/scripts/seed-service-capabilities.ts:125–163); (ii) `PROVIDER_SERVICE_TYPES` (provider-quotations/index.ts:56 — SHIP: OCEAN_FREIGHT/AIR_FREIGHT/RAIL_FREIGHT/RO_RO; LSP: TRUCKING/**FORWARDING**/WAREHOUSING); (iii) v18 §11.2 canonical 11 uses **FORWARDING** (openapi.json/route.ts:342) while seed uses **FORWARDER**; (iv) demo seed uses **FREIGHT_FORWARDING/CUSTOMS_CLEARANCE/LAST_MILE** — codes defined nowhere (scripts/seed-demo-tenants-v2.ts:306). No TERMINAL, DEPOT, RORO_HANDLING capability codes anywhere | as listed |

**§8 verdict: MISSING.** One versioned catalogue consuming §6.9/11.2/12.2.10/20/25 does **not** exist. The closest usable backbone is `ServiceCapabilityDefinition` + the `transport-graph` `TRANSPORT_MODES` constant, but neither is versioned nor enforced; every UI/API re-hardcodes its own list.

---

## 3. §9 — Mode recommendation + feasibility engine assessment

### 3.1 Does the engine exist? **❌ MISSING (no module, no route, no lib).**

Searches for `mode-recommend|recommendMode|mode selection|6.9.2.3` across `src/` return no mode-selection engine. What exists instead (all narrower):

| Nearby capability | What it actually does | Evidence |
|---|---|---|
| `LogisticsRouteFeasibility` | **Schedule** feasibility per quote: pickup/loading/cutoff/sailing/customs/inspection → buffer days → FEASIBLE / CONDITIONALLY_FEASIBLE / NOT_FEASIBLE. Time only — no geography, cargo, DG, Incoterm, corridor, cost inputs | prisma/schema.prisma:6925–6946; src/lib/sgtx/logistics/index.ts |
| Seller feasibility API | 12 **commercial** dimensions (product/quantity/timing/quality/…/contract) — explicitly "seller feasibility only", never transport-mode feasibility | src/app/api/sgtx/seller/feasibility/route.ts:1–80 |
| Governor transport gates G-T1..G-T6 | Advisory gates on an already-built graph: continuity, provider visibility/validation, landed-cost confidence ≥0.6, document status, explicit quote selection | src/lib/sgtx/governor/gates-transport.ts |
| Corridor readiness API | Lists corridors by `CORRIDOR_MODES` (OCEAN/ROAD/AIR/RORO/RAIL) — a readiness lookup, not a recommendation | src/app/api/sgtx/corridor-readiness/route.ts:22–63; jurisdiction-pack/index.ts:106 |
| AI freight pricing | Ocean rates/THC/reefer per port-pair + Incoterm allocation — pricing after a mode is chosen | src/lib/sgtx/ai/freight-pricing.ts |
| Buyer wizard | Mode is a **manual dropdown** (`TRANSPORT_MODES`, trades/new/page.tsx:276/1174) validated by gate G1U7 (validation-gates.ts:245–252) | as listed |

### 3.2 Key-defect checks demanded by §9

**(a) "Weight must not cause arbitrary Ocean fallback" — NOT REPRODUCED (because no selection code exists).**
No code branch anywhere maps weight → OCEAN. The only weight-conditioned branches found:
- `src/app/trades/new/page.tsx:1301` — overweight warning **within** OCEAN (`overweightPerUnit` vs 26t/13t container limits) — a validation, not a fallback;
- `src/lib/sgtx/trade-cost/index.ts:507` — crude *insurance-rate* fallback by mode (8% ocean / 12% air / 5% road) — post-selection costing;
- air `AirChargeableWeight` (volumetric, IATA /6000) — air-internal.
So the v18 §6.9.2.3 defect is not present in current code — **but only because the whole engine is absent**, not because it was corrected. ⚠️ risk: because mode choice is manual + `FREIGHT_RATE_BY_MODE` treats OCEAN as cheapest default framing (trade-cost/landed/route.ts:75–84), any future "auto-suggest" built on these tables will reintroduce the arbitrary-Ocean bias.

**(b) Egypt–Jordan–Saudi road corridor selectable? ✅ YES — implemented and selectable.**
- UI: `RoadCorridorScreen.tsx:98` "Multi-country road shipment orchestration (Egypt → Jordan → Saudi → UAE) per Articles 43-46"; corridor definition at :288.
- Engine: `src/lib/sgtx/road-corridor/index.ts` full §15 state machine incl. ARRIVED_BORDER→BORDER_GATE_IN/OUT→TRANSIT_ACTIVE→NEXT_BORDER_APPROACH loop (multi-border capable); `mvp.ts` reusable-corridor model (Articles 43–46, border EXIT/ENTRY/TRANSIT).
- Jurisdiction adapters: `road-corridor/jurisdiction-adapter.ts:709` JordanRoadAdapter (ASE), `:716` SaudiRoadAdapter (FASAH / SAUDI ATC).
- Border crossing API: `src/app/api/sgtx/road-corridor/shipment/[id]/border-crossing/route.ts:6–7` — "Egypt→Jordan at Nuweiba/Aqaba, Jordan→Saudi at Haditha, Saudi→UAE at Al-Batha".
- Data: `RoadCorridor` / `RoadCorridorLeg` / `BorderCrossing` / `RoadBorderCrossing` / `TransitGuarantee` models (schema:8265, 8307, 4121, 9332, 8886).
What is missing vs §9: the corridor is **manually defined** — no engine *recommends/selects* it when cargo/geography/permits permit, and driver/vehicle/permit feasibility is validated at assignment time (DriverJurisdictionPermission, VehicleJurisdictionPermission), not at mode-selection time.

**(c) "No silent selection when no mode is feasible" — structurally satisfied today (nothing auto-selects), but no explicit no-feasible-mode verdict exists.**
The non-marketplace principle bans auto-selection everywhere (logistics/index.ts header: "No match-score, ranking, or recommendation anywhere"; quote selection is always explicit, gates-transport G-T6). Gate G1U7 forces a mode to be *entered* (validation-gates.ts:247). Because no feasibility engine runs, there is no `NO_FEASIBLE_MODE` verdict to return — the demanded §9 outcome ("silence is not an option; return an explicit infeasibility") is unimplemented.

**§9 verdict: MISSING.** Inputs exist piecemeal (corridors, borders, permits, DG declarations, temp/cold-chain, provider capabilities+port coverage, customs engines, Incoterm engine), but nothing evaluates them together to produce per-mode feasibility verdicts for a shipment.

---

## 4. §43 — Section-by-section correction register vs. current repo

*(Old v18 section → demanded correction → current status. "Current repo" evidence in last column.)*

| Old § | Demanded correction (baseline 43) | Status | Current implementation & evidence |
|---|---|---|---|
| 6.4.2 | Named origin/destination, delivery address, Incoterm place | 🟡 PARTIAL | Trade has `originPort/destPort/originCountry/destCountry` (schema:102–105) and delivery dates, but **no structured Incoterm named-place or delivery-address field**; addresses live only in `BuyerSubmission.consigneeJson/notifyPartiesJson/documentDispatchAddressesJson` (schema:244–266) and "named place" exists only as prose in incoterm-engine (index.ts:98–239). |
| 6.9.2.1 | Normalize mode/service selection; include RoRo and supported types | ❌ NOT APPLIED | RoRo is included in some lists (validation-gates.ts:245; trades/new:276; compliance/government screens) but **absent from transport-graph/impact-engine/returns lists**; synonyms (OCEAN/SEA, TRUCK/ROAD, RO_RO/RORO) coexist — see §2 table. |
| 6.9.2.3 | Replace regional-only and defective weight/default logic | ❌ MISSING | No mode-selection logic to replace — engine absent (see §3.1). |
| 6.9.3.3 | Add chassis/equipment taxonomy; separate cargo packaging | 🟡 PARTIAL | Equipment taxonomy per mode exists (`Trade.equipmentType` comment schema:128; `CONTAINER_TYPES` freight-pricing.ts:73; ULD types; wagon types; trailers). **Chassis** appears only as a UI equipment option ("Container Chassis", trade-request/field-visibility.ts:34; payments/transport-modes.ts:175) — no chassis entity/taxonomy. Cargo packaging is well separated (packaging module, PalletDetail, PackingPlan) ✅; equipment side 🟡. |
| 11.2 | Rebuild provider capability catalogue | 🟡 PARTIAL | Rebuilt as DB catalogue: `ServiceCapabilityDefinition` (schema:8390) + `ProviderPortCoverage` + `Tenant.serviceCapabilities` + `/api/sgtx/service-capabilities` CRUD + seed (27 codes, src/scripts/seed-service-capabilities.ts). **But** it is not the single source: capability codes diverge across seed (FORWARDER), v18 §11.2 (FORWARDING), provider-quotations (FORWARDING), demo seed (FREIGHT_FORWARDING/LAST_MILE undefined); LCL/FCL/MULTIMODAL mis-seeded as capabilities; no TERMINAL/DEPOT/RORO_HANDLING. |
| 11.4.3 | Separate pallet/container trucking; resolve payment contradiction | 🟡 PARTIAL | Trucking separated into LSP Mode B with quote unit granularity: `LogisticsQuoteV2.serviceSubtype` (FCL/LCL/FTL/LTL) + `pricingUnit` TOTAL/PER_CONTAINER/PER_UNIT with `unitPrice` and Part G reconciliation #8 (schema:6693, 6713–6718; logistics-quote-v2/index.ts:70+). Pallet vs container pricing units in `ProviderServiceCatalogue.feeUnit` (flat/per_km/per_container/per_test/per_pallet, schema:1392). Payment contradiction resolved only for pricing unit, not for provider payment-stage semantics (`ServiceQuotation.paymentStage` STAGE1/STAGE2 remains). |
| 11.6.2 | Executable dispatch, orders, legs, trips and stops | ❌ PARTIAL→MISSING core | Legs ✅ (`TransportLeg`+graph, road corridor legs); dispatch 🟡 advisory-only (`DispatchConsolidationProposal` PROPOSED→ACCEPTED/DISMISSED, schema:6902; dispatch-consolidation lib header "nothing auto-executes"); **orders/trips/stops ❌ no entities** (see §7 table rows 8/10/11). |
| 11.6.3 | Scanning, loading, seal and custody evidence | 🟡 PARTIAL | Scanning ✅ `scanPallet/batchScanPallets` (execution/index.ts:66,162), `BarcodeScan` model (schema:1721), SSCC-18; loading ✅ loading-window engine, multisensor LOADED consensus (physical-execution §12.2 step 3); seals ✅ `ShipmentSeal` (schema:8402) + `/api/sgtx/execution/seals`; VGM ✅ (execution/vgm.ts). **Custody evidence ❌** — no custody-transfer records (only gate moves / PoD). |
| 12.2.3 | Warehouse loading and physical handover responsibility | 🟡 PARTIAL | Warehouse loading implemented (physical-execution step 3B barcode/voice SSCC scanning Governor-gated; `LOADING_SUPERVISION` capability; pre-loading engine for statutory filings); handover **responsibility** allocation exists only via Incoterm matrix (incoterm-engine) and gate-move records — no explicit handover-responsibility record per site/party. |
| 12.2.10 | Canonical taxonomy | ❌ NOT APPLIED | 15+ divergent mode lists + 3 capability catalogues (see §2). No versioned catalogue. |
| 12.3.4 | Multi-source milestone verification | ✅ APPLIED | Truth-triangulation engine: 5 sources (SGTX_INTERNAL/GOVERNMENT/COUNTERPARTY/PHYSICAL_SENSOR/BANK) → ALL_AGREE/PARTIAL/CONFLICT/UNKNOWN, never auto-picks a winner (src/lib/sgtx/truth-triangulation/index.ts:1–58); `Milestone.evidenceHash/confirmedByGtid` (schema:2990); DCSA tracking events; customs-milestones cross-check. |
| 12.6.11 | Separate empty depot out, export gate-in, import gate-out | ✅ APPLIED | `DcsaGateMove.moveType` GATE_IN_FULL/GATE_IN_EMPTY/GATE_OUT_FULL/GATE_OUT_EMPTY + `direction` IMPORT/EXPORT/TRANSSHIPMENT/EMPTY_REPOSITION + terminalCode/source TERMINAL_API/OCR/MANUAL (schema:4907–4936); plus `RoRoGateEvent` (8085), `ContainerReleasePreadvice` (3083), `ContainerReleaseAuthorisation.gateOutAt` (1230). |
| 12.7.3 | Formal ePOD rather than one-click delivery | ✅ APPLIED | `DeliveryAcceptance` engine: receiver-signed PoD, accept/reject/partial-accept states, quantity/condition/quality + temperature compliance, auto-claim linkage, `podReference` mandatory (schema:5083; delivery-acceptance/index.ts:1–60; execution confirmDelivery:471). OneClickTrigger (schema:2614) is customs-orchestration, not delivery. |
| 12 | Mode-specific exception and controlled continuity | ✅ APPLIED (broad) | exception-engine: 7 categories, severity 1–5, resolution actions CONTINUE…CLOSE_WITH_EXCEPTION, recovery paths, SLA (src/lib/sgtx/exception-engine/index.ts:1–80); mode-specific: `RoadIncident` (12 types, GPS, insurance, AI escalation A1–A3, schema:8340), `AirIrregularity`, RoRo exception states, `LogisticsDriftEvent`, `ColdChainAnomaly`, demurrage alerts. |
| 16.11 | Correct Saigon Port geography and impossible sequence | ✅ APPLIED | VNSGN consistently "Ho Chi Minh (Cat Lai)" with correct coords (worldwide-port-routes.ts:195 lat 10.780/lng 106.760; reference-data/worldwide-ports.ts:356), realistic transit times (VNSGN→DEHAM 26–30d, transit-time.ts:114–116), no impossible sequences found in route tables. |
| 17.11 | Itemized, unit-based, versioned quotations | ✅ APPLIED | `LogisticsQuoteV2` itemized (surcharges JSON, per-leg quotes, `pricingUnit`/`unitPrice`, maxExposure) + `LogisticsQuoteVersion` (version, actor, reason, before/after JSON, governorDecisionId) + SUPERSEDED status + quote-v2 module; legacy `LogisticsQuote` versioning in logistics/index.ts ("quote updates always create a new version row"). schema:6684; 6819. |
| 20.43–20.46 | International road and border workflow | ✅ APPLIED | road-corridor engine: full border state machine (ARRIVED_BORDER→BORDER_GATE_IN→CUSTOMS_PRESENTED→BORDER_RELEASED→BORDER_GATE_OUT→TRANSIT_ACTIVE→NEXT_BORDER_APPROACH), `BorderCrossing`/`RoadBorderCrossing` models, jurisdiction adapters EG/JO/SA/AE, border-crossing API. See §3.2(b). |
| 20.47–20.52 | Air freight execution | ✅ APPLIED | air-cargo module: 8 first-class entities (Booking/Flight/Airport/Waybill/Piece/ULD/StatusEvent/ChargeableWeight), IATA volumetric weight, RCS/DEP/ARR/RCF/NFD/DLV milestones, ONE Record, ICS2/ENS adapters (src/lib/sgtx/air-cargo/index.ts:1–45; one-record.ts; compliance/eu-ics2.ts). |
| 20.54 | Complete rail engine and capability | ✅ APPLIED | rail module: 7 entities (Booking/Train/Wagon/Terminal/Consignment CIM-SMGS/Transit+guarantee/StatusEvent), border states, TIR (src/lib/sgtx/rail/index.ts:1–45; schema:7578–7714). |
| 20.55–20.86 | Integrate RoRo into common architecture | 🟡 PARTIAL | RoRo engine is deep (19-state unit machine, vessel states, B/L, yard, inspection, Egypt adapter — src/lib/sgtx/roro/index.ts:1–60; 8 models schema:8027–8263; tcn/roro-manifest) **but not integrated into the common taxonomy**: `TransportLeg.modeEngineType` enum-comment lists ROAD_CORRIDOR/AIR_CARGO/OCEAN_SHIPMENT/RAIL_CONSIGNMENT/FERRY_DOCUMENT — **no RORO engine type** (schema:8994); `TransportLeg.mode` lists omit RORO (schema:8983); transport-graph `TRANSPORT_MODES` has no RORO (index.ts:36). |
| 20.79 | Road corridor and transit process | ✅ APPLIED | `RoadCorridor`+`TransitGuarantee` (customs guarantee), transit-deadline monitoring ("Transit deadline in Xh — prepare for border handover", road-corridor/index.ts:1178), TRANSIT_ACTIVE state, TIR-style workflow. schema:8265; 8886. |
| 20.80 | Normalize transport references | ✅ APPLIED (docs), 🟡 modes | transport-documents registry: 11 canonical doc types (ROAD_WAYBILL/E_CMR/MAWB/HAWB/E_AWB/BILL_OF_LADING/E_BL/RAIL_CONSIGNMENT/FERRY_DOCUMENT/DELIVERY_ORDER/POD), mode→doc mapping, SHA-256 verification, modeEngineRef link (src/lib/sgtx/transport-documents/index.ts:1–70; schema:8914). Transport **mode values** still divergent (§2). |
| 20.124 | Actionable road incident/recovery management | ✅ APPLIED | `RoadIncident` model (12 types incl. SEAL_TAMPERING/BORDER_CLOSURE/TEMPERATURE_EXCURSION; severity; OPEN→INVESTIGATING→RESOLVED/ESCALATED; photoHashes; IoT data; government refs; insurance info; aiEscalation A1–A3, schema:8340) + `ROAD_EXCEPTION_STATES` handling in road-corridor engine + `RoadGpsTracking` (9351). |
| 25 | Mode-neutral and mode-specific operating standard | 🟡 PARTIAL | Mode-neutral skeleton exists: physical-execution 12-stage workflow (preparation→…→physical completion) + pallet/container identity + multi-clock view (src/lib/sgtx/workflow/physical-execution.ts:1–80); mode engines exist (road/air/rail/roro). **But no §44 25.1–25.28 structure**: no subsectionized operating standard specifying preconditions/actors/data/documents/state transitions/authorization/financial conditions/custody responsibility/evidence/exceptions/recovery/exit/tests per mode; workflow data is ocean/container-centric (vessel, gates, eBL); no WAREHOUSE/CUSTOMS/fee-clearance workflow sections found as first-class modules. |
| 28.12 | Record resolved commercial and physical release decisions | 🟡 PARTIAL | Physical release recorded ✅: `ContainerReleaseAuthorisation` (AUTHORISED/HOLD/REVOKED/USED/EXPIRED + holdReason + gateOutAt, schema:1230) + `ReleaseOverride` (reason+issuer+expiry, schema:2602). Commercial: `FeeLock` + settlement records. **No unified record of the *resolved* commercial-vs-physical release decision** (e.g., "commercial cleared, physical held" as one governed decision with both verdicts + actor + timestamps); decisions are scattered across FeeLock, ExceptionEvent.resolvedBy/resolutionNotes, and Governor decisions. |
| 30 | Complete unified logistics architecture and controls | 🟡 PARTIAL | Strong pillars present: transport-graph+legs, transport-documents, quote-v2 versioning, provider validation + capability catalogue, governor gates G-T1..G-T6, exception engine, truth triangulation, event spine, per-mode engines. **Missing to be "complete"**: transport orders/trips/stops, custody transfers, canonical taxonomy, mode feasibility engine, §25 operating standard, unified release decision — i.e., the same P0 gaps listed below. |

**§43 score: 12 ✅ applied · 10 🟡 partial · 5 ❌ not applied (6.9.2.1, 6.9.2.3, 12.2.10, 11.6.2-core, and §9-engine).**

---

## 5. Top P0 gaps (priority order)

1. **P0 — No canonical, versioned transport taxonomy (§8 / register 6.9.2.1 + 12.2.10).** 15+ hard-coded mode lists with incompatible spellings (OCEAN vs SEA, TRUCK vs ROAD vs TRUCKING, RO_RO vs RORO, INLAND_WATER vs INLAND_WATERWAY, MULTI_MODAL vs MULTIMODAL); MULTIMODAL (a movement pattern) is used as a physical mode in every list; FCL/LCL/BULK/PARCEL/COURIER service types and SINGLE_MODE/INTERMODAL movement patterns do not exist as concepts. Nothing consumes "one versioned catalogue". This is the single largest architectural blocker because §6.9/11.2/12.2.10/20/25 all sit on it.
2. **P0 — Mode recommendation & feasibility engine absent (§9 / register 6.9.2.3).** No code evaluates geography/corridors/border availability/cargo/weight/DG/temperature/time/capability/cost/customs/permits/Incoterm to produce per-mode feasibility. The old weight→Ocean defect is not reproduced (mode is manual), and Egypt–Jordan–Saudi road corridor is fully selectable when manually chosen — but nothing *recommends or rejects* modes, and there is no explicit NO_FEASIBLE_MODE verdict.
3. **P0 — CUSTODY_TRANSFER missing (§7 / register 11.6.3 tail).** Cargo custody and equipment custody cannot be recorded, and cannot transfer separately. Legacy `Shipment` also still encodes one-carrier/one-container linear assumptions (single `carrierGtid`, `vesselName`, `containerNo` + `containerCount`) — exactly what §7 forbids ("Do not force a shipment into one vehicle, one provider or one linear state").
4. **P0 — TRANSPORT_ORDER / TRIP / TRIP_STOP missing (§7 / register 11.6.2).** Dispatch is advisory-only (`DispatchConsolidationProposal`); accepted executable instructions and actual journeys with operational stops have no entities, so legs remain plans, not executions.
5. **P0 — Provider capability catalogue divergent (§8(d) / register 11.2).** `ServiceCapabilityDefinition` exists but three other hard-coded capability vocabulares disagree on codes (FORWARDER vs FORWARDING vs FREIGHT_FORWARDING; CUSTOMS_CLEARANCE vs CUSTOMS_BROKERAGE; LAST_MILE undefined); LCL/FCL/MULTIMODAL mis-seeded as capabilities; TERMINAL/DEPOT/RORO_HANDLING absent.
6. **P0/P1 — §44 Section 25 operating standard (25.1–25.28) not implemented** as a mode-neutral + mode-specific workflow specification with the 14 required attributes per workflow; current physical-execution is container/ocean-centric and RoRo is not wired into the common transport-graph taxonomy (no RORO in `TransportLeg.mode`/`modeEngineType`).
7. **P1 — 6.4.2 structured Incoterm named place / delivery address on the trade entity** (currently only buyer-submission JSON + prose strings).
8. **P1 — 28.12 unified resolved commercial+physical release-decision record** (scattered across FeeLock / ContainerReleaseAuthorisation / ExceptionEvent / Governor).

### Quick wins already in place (no action needed)
✅ 12.3.4 multi-source milestone verification · 12.6.11 gate-move separation · 12.7.3 formal ePOD · 16.11 Saigon/VNSGN geography · 17.11 versioned unit-based quotes · 20.43–20.46 + 20.79 road/border/transit · 20.47–20.52 air · 20.54 rail · 20.124 road incidents · 20.80 transport-document registry.

---

*Audit performed read-only; no code modified. Report generated by task LOG-B.*


---

## CLOSURE 2026-11-23 (session fbc33391)
The Part 2 P0 queue is now FULLY IMPLEMENTED and live-verified:
- §8 canonical versioned transport taxonomy → `src/lib/sgtx/taxonomy/` (TAXONOMY_VERSION 1.0.0, PHYSICAL_MODES/SERVICE_TYPES/MOVEMENT_PATTERNS/PROVIDER_CAPABILITIES) — shipped earlier sessions, consumed by the new §9 engine.
- §9 mode recommendation & feasibility engine → `src/lib/sgtx/mode-feasibility/` + `POST /api/sgtx/mode-feasibility` — deterministic per-mode verdicts (geography/landlocked, weight bands, DG classes, temperature, time budget, cost-advisory, permits) + aggregate NO_FEASIBLE_MODE; persisted ModeFeasibilityAssessment rows; live-verified on production (MFA-20261123-00001, FEASIBLE Alexandria→Rotterdam through the production proxy + Turso write).
- §7 CUSTODY_TRANSFER (cargo and equipment separately) → `src/lib/sgtx/custody/` + CustodyTransfer model (sessions 9-12 wave).
- §7 TRANSPORT_ORDER / TRIP / TRIP_STOP → `src/lib/sgtx/transport-orders/` + models (sessions 9-12 wave).
- §8(d) provider capability catalogue unification → taxonomy PROVIDER_CAPABILITIES as the single versioned vocabulary.
