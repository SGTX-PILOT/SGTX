# SGTX Shipping-Mode Workflow Audit — Task 2 of 4

**Date:** 2026-11-05 (session-6)
**Auditor:** Explore sub-agent (Task ID 2)
**Scope:** SEA / AIR / LAND / MULTI_MODAL end-to-end across all portals
**Method:** code + DB inspection · no code changes made
**DB inspected:** `db/custom.db` (413 tables, 16984 rows) via `@libsql/client`

## Executive Summary

| Mode | Code | Portal UI | DB data | Verdict |
|------|:----:|:---------:|:-------:|---------|
| **SEA/OCEAN** | ✅ rich | ✅ SHIP+GOV | 1 shipment, 15 trades | Working; customs SAD hard-codes `"SEA"` |
| **AIR** | ✅ two trees | ⚠️ SHIP only (Tree A) | 0 bookings | Tree B (`/api/sgtx/air/*`) unreachable from any portal |
| **LAND (ROAD/RAIL/RORO)** | ✅ three engines | ⚠️ split-brain | 0 rail/roro | RORO on SHIP, ROAD+RAIL on LSP; no Rail tower |
| **MULTI_MODAL** | ✅ implemented | ⚠️ GOV test-runner only | 0 real trades | No portal chain-builder UI; wizard doesn't spawn legs |
| **CBR USTN** | ✅ | ✅ | 9 declarations | **RESOLVED** — `MC-20261019-001:UNLOCKED` works end-to-end |

## 0. Methodology & Key Caveats

- The codebase uses **two parallel mode-string vocabularies**:
  - **v18 canonical enum** (DB writes, wizard, v1 submit): `OCEAN | AIR | ROAD | RAIL | RORO | MULTIMODAL`
  - **Legacy payments-registry enum** (presentation only): `SEA | AIR | TRUCKING | RORO | MULTI_MODAL`
- DB state: 20 trades, 28 shipments, 11 customs declarations, 13 transport graphs, 7 transport legs.

## Portal Coverage Matrix

| Portal | id | SEA/OCEAN | AIR | ROAD/TRUCK | RAIL | RORO | MULTI_MODAL |
|---|---|:-:|:-:|:-:|:-:|:-:|:-:|
| Buyer | `trader-buyer` | ✅* | ✅* | ✅* | ✅* | ✅* | ✅* |
| Seller | `trader-seller` | ⚠️ | — | — | — | — | — |
| LSP | `lsp` | — | — | ✅ | ✅ | — | — |
| Carrier | `ship` | ✅ | ✅ | — | — | ✅ | — |
| Lab | `lab` | — | — | — | — | — | — |
| QC | `qc` | — | — | — | — | — | — |
| CBR | `cbr` | ⚠️† | ⚠️† | ⚠️† | ⚠️† | ⚠️† | ⚠️† |
| Bank | `bank` | read-only | read-only | read-only | read-only | read-only | read-only |
| PFI | `pfi` | read-only | read-only | read-only | read-only | read-only | read-only |
| Gov | `gov` | ✅‡ | ✅‡ | ✅‡ | ✅‡ | ✅‡ | ✅‡ |
| Admin | `admin` | — | — | — | — | — | — |
| Marketplace | `marketplace-partner` | — | — | — | — | — | — |

`*` Buyer exercises all six modes via the 13-section wizard but has no mode-specific tracking UI.
`†` CBR files declarations but the SAD generator hard-codes `transportMode:"SEA"` regardless of trade mode.
`‡` Gov portal `transport` tab → `TransportLogisticsScreen` exposes Transport Graphs for every mode.

## 1. SEA / OCEAN Mode

### Code paths
- Booking/vessel: `/api/sgtx/shipping-lines/{list,pricing,schedules,countries,route-check}`, `/api/sgtx/tcn/vessel-schedules/{,[id],book}`, `/api/sgtx/logistics/quote/[quoteId]/booking`
- DCSA eBL: `/api/sgtx/dcsa/{ebl,compliance,schedules,jit,iot,gate,loadlist,tracking}`
- Container tracking: `/api/sgtx/{container-tracking,vessel-tracking,demurrage}/*`
- Customs: `/api/sgtx/customs-declaration/generate` (⚠️ hard-codes `transportMode:"SEA"` at `route.ts:127`)
- Release: `/api/sgtx/release/{authorization,certificates,gate-out,override,signed-authorization,webhook,crl,auto-revoke}`
- Control tower: `/api/sgtx/control-tower/ocean` (filters `trade.transportMode IN ["OCEAN","SEA","MULTIMODAL"]`)

### DB tables
`Shipment`, `TradeContainer`, `BookingConfirmation`, `ShippingSchedule`, `DcsaElectronicBL` (+ 6 DCSA models), `Port`/`PortRealtimeStatus`/`PortCongestionPrediction`/`PortFreeTime`/`PortDigitalTwin`, `Demurrage*`, `VgmVerification`, `ContainerRelease*`.

### Gaps
1. **`customs-declaration/generate/route.ts:127` hard-codes `transportMode:"SEA"`** — AIR/RAIL/RORO trades get mislabeled SAD.
2. **No SEA-specific tab on Buyer portal** — buyer sees only mode-agnostic shipments vault.
3. **0 DcsaElectronicBL rows** — SHIP portal DCSA tab empty unless manually issued.
4. **`portal-workflow-ship.tsx` only calls `/api/sgtx/dashboard`** (read-only) — submit is cosmetic.
5. **`control-tower/ocean` filters by `trade.transportMode`** not `shipment.transportMode` — 5 trades with NULL mode are invisible.

## 2. AIR Mode

### Two parallel API trees
- **Tree A** `/api/sgtx/air-cargo/*` — called by `AirCargoScreen.tsx` (list, booking, waybill, uld, chargeable-weight)
- **Tree B** `/api/sgtx/air/*` — richer (mawb/hawb, uld build/breakdown, security screen, reconciliation, cargo-xml, one-record, customs, dg, incident, cutoff, acceptance, pod) — **NO portal UI reaches these endpoints**

### Gaps
1. **Tree B unreachable from any portal** — `AirCargoScreen` only calls Tree A.
2. **LSP portal has no air-cargo tab** — forwarders must use SHIP portal (semantically wrong).
3. **CBR SAD hard-codes SEA** — AIR trades mislabeled.
4. **0 AirBooking, 0 AirCargoBooking** in DB — AIR tab renders empty.
5. **No AIR tab on Buyer portal** — no flight tracker UI post-trade-creation.

## 3. LAND Mode (ROAD + RAIL + RORO)

### Code paths
- **ROAD**: `/api/sgtx/road-corridor/{shipment,[id]/gps,[id]/border-crossing,driver,vehicle}` + lib (1381 LOC)
- **RAIL**: `/api/sgtx/rail/{[id]/status,consignment,transit,terminal,train/[id]/wagon}` + lib (784 LOC)
- **RORO**: `/api/sgtx/roro/{unit/[id]/{gate,status,yard,inspection},voyage,egypt-adapter}` + lib (1581 LOC, 19-state unit machine)

### Gaps
1. **Split-brain portals**: RORO on SHIP, ROAD+RAIL on LSP — a forwarder handling RoRo must switch portals.
2. **No ROAD tab on SHIP portal** — drayage (port→warehouse) is a SHIP responsibility but unreachable.
3. **No Rail control tower** — `/api/sgtx/control-tower/` has air/road/ocean/roro/multimodal/global but **no `rail`**.
4. **0 RailConsignment, 0 RoRoShipment, 0 RoRoVoyage** — both tabs empty.
5. **CBR SAD hard-codes SEA** — ROAD/RAIL/RORO trades mislabeled.

## 4. MULTI_MODAL Mode

### Implementation status: ✅ IMPLEMENTED (prior "PLANNED" audit was stale)

**Evidence:**
1. `Shipment` has multimodal chain columns (`transportMode`, `legSequence`, `parentShipmentId`, `awbNumber`, `flightNumber`, `cmrNumber`, `railConsignmentNote`) — `prisma/schema.prisma:345-363`
2. `POST /api/sgtx/execution/multimodal` — full chain creation, Governor-gated, validates `VALID_MODES = {SEA, AIR, ROAD, RAIL, INLAND_WATER, MULTIMODAL}`
3. `GET /api/sgtx/execution/multimodal/[ustn]` — chain retrieval ordered by sequence
4. `GET /api/sgtx/control-tower/multimodal` — aggregate metrics with bottleneck detection
5. `TransportGraph` + `TransportLeg` + `TransportDocument` models + `/api/sgtx/transport/{graphs,legs,documents,landed-cost,providers,quotes}/*` (11 routes)
6. `runMultimodalTests()` — 10 scenarios (ROAD-AIR-ROAD, ROAD-OCEAN-ROAD, ROAD-FERRY-ROAD, ROAD-RAIL-ROAD, AIR-ROAD, etc.)

### Gaps
1. **`transport-modes.ts:260 vs :292-293`** — contradictory: `status:"COMPLETE"` but `description:"PLANNED — not yet implemented"`. Stale metadata.
2. **No portal UI exposes the multimodal chain builder** — only Gov portal's Test Runner indirectly exercises it.
3. **Wizard creates a `MULTIMODAL` trade but never calls `/api/sgtx/execution/multimodal`** to spawn legs. No UI for defining legs.
4. **Cinematic `multimodal-surface.tsx` (2099 LOC) references real APIs in footer but never calls them** — pure mock data, misleading.
5. **0 real multimodal trades in DB** — the only multimodal TransportGraph (`tg_multimodal_ror`) has `tradeId=null` (synthetic test marker).
6. **`MULTI_MODAL` (underscore) lingers** in `transport-modes.ts:30` + `cinematic/transport-modes-section.tsx:203` — inconsistent with canonical `MULTIMODAL`.
7. **`MC-` prefix ambiguity**: master-contract (multi-shipment) vs multimodal chain are conflated. `getMultimodalMetrics` misclassifies any `parentShipmentId`-linked shipment as multimodal.

## 5. Wizard Validation Audit

### `destCountry` — partially mitigated
- Wizard Section 3 now uses a `SelectBox` forcing pick from 10 hardcoded countries (`page.tsx:1229-1233`).
- **BUT server endpoints accept any string**: `POST /api/v1/trade/request/submit` uppercases and stores as-is (`submit/route.ts:115-116`); `POST /api/sgtx/trade-request` silently defaults to `"DE"` if missing (`route.ts:261,327`).
- No ISO 3166-1 alpha-2 format check server-side. Programmatic callers can bypass UI validation.

### Server-side validation summary
| Field | Validated? | Gap |
|---|:-:|---|
| `transportMode` | ✅ enum | — |
| `incoterm` | ✅ enum | — |
| `criticality` | ✅ enum | — |
| `dest_country` | ❌ | accepts any string; silent `"DE"` default |
| `destPort`/`originPort` | ❌ | no UN/LOCODE format validation |
| `equipmentType` | ⚠️ client-only | server doesn't validate equipment-vs-mode compatibility |

## 6. CBR USTN `MC-20261019-001:UNLOCKED` — ✅ RESOLVED

The prior audit's 404 is fixed. DB inspection confirms:
- Trade exists: status `QUOTE_ACCEPTED`, `transportMode=OCEAN`, `sellerCustomsBrokerGtid=SGTX-EG-CBR-000009-5E7B`
- CBR tenant exists with correct `CUSTOMS_BROKER` type (legacy `"CBR"` repaired by seed script)
- 9 customs declarations filed: 1 `GOVERNMENT_ACCEPTED`, 5 `SIGNED`, 3 `DRAFT`
- EG adapter registered (Nafeza, GOEIC, NFSA)
- Master-contract validator accepts both v17 and v18 MC- formats

**Remaining CBR-side gaps (not the original 404):**
- SAD XML hard-codes `transportMode:"SEA"` (breaks non-OCEAN trades)
- 3 declarations stuck in DRAFT (no brokerGtid)
- Demo JWT scope question worth verifying in auth-layer audit

## 7. Control Tower Coverage

| Tower | Route | Present? |
|---|---|:-:|
| Global | `control-tower/global` | ✅ |
| Ocean | `control-tower/ocean` | ✅ |
| Air | `control-tower/air` | ✅ |
| Road | `control-tower/road` | ✅ |
| RoRo | `control-tower/roro` | ✅ |
| Multimodal | `control-tower/multimodal` | ✅ |
| **Rail** | — | ❌ MISSING |
| **Inland Water** | — | ❌ MISSING |

## 8. Prioritized Fix List (for implementation phase)

### P0 — Data correctness
1. **Generalize `customs-declaration/generate/route.ts:127`** — read `transportMode` from Trade row, don't hard-code `"SEA"`.
2. **Add server-side `destCountry`/`originCountry` ISO 3166-1 alpha-2 validation** in `v1/trade/request/submit` + `sgtx/trade-request`.
3. **Remove silent `"DE"` default** for `destCountry` in `sgtx/trade-request/route.ts:261,327` — return 400 instead.

### P1 — Consistency
4. **Reconcile `MULTI_MODAL` vs `MULTIMODAL`** in `transport-modes.ts` + `cinematic/transport-modes-section.tsx`.
5. **Fix contradictory `transport-modes.ts:260,292-293`** — update description to match `COMPLETE` status.
6. **Disambiguate `MC-` master-contract vs multimodal chain** — fix `getMultimodalMetrics` misclassification.

### P2 — Portal coverage
7. **Add Rail control tower** (`/api/sgtx/control-tower/rail/route.ts`).
8. **Add RORO tab to LSP portal** + ROAD tab to SHIP portal (fix split-brain).
9. **Surface `/api/sgtx/air/*` (Tree B) endpoints** in `AirCargoScreen` or new screen.
10. **Add MULTIMODAL portal tab** on Buyer/LSP that calls `/api/sgtx/execution/multimodal` to define legs.
11. **Wire `portal-workflow-ship.tsx` + `portal-workflow-lsp.tsx`** to call real mode-specific APIs.

### P3 — Demo data
12. **Seed AIR/RAIL/RORO/MULTIMODAL demo trades** — currently 0 rows; run phase5-seed.ts.

---
*Generated by Explore sub-agent (Task ID 2). Full evidence with file paths + line numbers in conversation transcript.*
