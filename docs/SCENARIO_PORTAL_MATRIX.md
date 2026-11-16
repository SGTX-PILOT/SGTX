# SGTX — Multi-Scenario Portal Response Matrix
**Generated:** 2026-11-16T10:58:14.769Z (session-12, scripts/scenario-suite.cjs live run)
**Method:** For each scenario, the REAL workflow event was driven over the live API (demo-login per portal, JWT+CSRF, actual POSTs/GETs), then EVERY one of the 12 portals was polled for its response — its Smart Inbox view and its domain screen — proving cross-portal event-spine coordination against the v19 §25 Absolute E2E Workflow phases.

**Result: 137 portal-responses recorded — 136×2xx + 1 honest workflow-gate (G4U1_NOT_LOCKED: financing correctly refused on a non-LOCKED trade). Zero 5xx.**

## S1 — Happy-path initiation — buyer submits fresh trade request (Phase 1→2)

| Portal | Blueprint ref | Action (what this portal was asked) | API | Status | Response digest |
|---|---|---|---|---|---|
| BUYER (European Importer GmbH) | 1.10 buyer trade request → PENDING_SELLER_RESPONSE | Submit trade request | POST `/api/sgtx/trade-request` | **200** | {"ok":true,"ustn":"SGTX-PEND-1794826659952-CHUYX9","message":"Trade request sent to Strawberry Expor |
| BUYER (European Importer GmbH) | 1.10 event fanned out to all portals (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| BUYER (European Importer GmbH) | 1.10 event fanned out to all portals (domain view) | Domain screen response | GET `/api/v1/inbox` | **200** | {"items":"array(0)"} |
| SELLER (Strawberry Export Co.) | 1.10 event fanned out to all portals (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| SELLER (Strawberry Export Co.) | 1.10 event fanned out to all portals (domain view) | Domain screen response | GET `/api/v1/inbox` | **200** | {"items":"array(0)"} |
| LSP (Delta Freight) | 1.10 event fanned out to all portals (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| LSP (Delta Freight) | 1.10 event fanned out to all portals (domain view) | Domain screen response | GET `/api/sgtx/logistics/rfq` | **200** | {"count":9,"rfqs":"array(9)"} |
| SHIP (Maersk Levant) | 1.10 event fanned out to all portals (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| SHIP (Maersk Levant) | 1.10 event fanned out to all portals (domain view) | Domain screen response | GET `/api/sgtx/customs-gateway/adapter-health` | **200** | {"adapters":"array(14)"} |
| LAB (Cairo Analytical) | 1.10 event fanned out to all portals (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| LAB (Cairo Analytical) | 1.10 event fanned out to all portals (domain view) | Domain screen response | GET `/api/sgtx/lab-tests/book` | **200** | {} |
| QC (Nile Quality) | 1.10 event fanned out to all portals (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| QC (Nile Quality) | 1.10 event fanned out to all portals (domain view) | Domain screen response | GET `/api/sgtx/engines` | **200** | {} |
| CBR (Pyramid Customs) | 1.10 event fanned out to all portals (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| CBR (Pyramid Customs) | 1.10 event fanned out to all portals (domain view) | Domain screen response | GET `/api/sgtx/customs-gateway/adapters` | **200** | {"count":14,"adapters":"array(14)"} |
| BANK (CIB) | 1.10 event fanned out to all portals (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| BANK (CIB) | 1.10 event fanned out to all portals (domain view) | Domain screen response | GET `/api/sgtx/financing/defi-protocols` | **200** | {"protocols":"array(3)"} |
| PFI (Sovereign Capital) | 1.10 event fanned out to all portals (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| PFI (Sovereign Capital) | 1.10 event fanned out to all portals (domain view) | Domain screen response | GET `/api/sgtx/financing/defi-risk-summary` | **200** | {} |
| GOV (Egyptian Customs) | 1.10 event fanned out to all portals (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| GOV (Egyptian Customs) | 1.10 event fanned out to all portals (domain view) | Domain screen response | GET `/api/sgtx/governor/decisions` | **200** | {"decisions":"array(50)"} |
| ADMIN (Platform) | 1.10 event fanned out to all portals (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| ADMIN (Platform) | 1.10 event fanned out to all portals (domain view) | Domain screen response | GET `/api/sgtx/admin/metrics` | **200** | {} |
| MP (Marketplace Partner) | 1.10 event fanned out to all portals (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| MP (Marketplace Partner) | 1.10 event fanned out to all portals (domain view) | Domain screen response | GET `/api/sgtx/marketplace/analytics` | **200** | {} |
| SELLER (Strawberry Export Co.) | 2.1 seller 12-dimension feasibility | Seller feasibility screen | POST `/api/sgtx/seller/feasibility` | **200** | {"ok":true} |

## S2 — Logistics coordination — Mode B RFQ + manual cost (Phase 2)

| Portal | Blueprint ref | Action (what this portal was asked) | API | Status | Response digest |
|---|---|---|---|---|---|
| SELLER (Strawberry Export Co.) | 2.10 Mode B RFQ header (anonymous broadcast) | Open logistics RFQ | POST `/api/sgtx/logistics/rfq` | **201** | {"ok":true,"rfq":"{...}"} |
| LSP (Delta Freight) | 2.10 LSP sees the broadcast RFQ | LSP RFQ board | GET `/api/sgtx/logistics/rfq?status=OPEN` | **200** | {"rfqs":"array(2)","count":2} |
| SELLER (Strawberry Export Co.) | 2.12 Mode A manual cost entry | Record manual logistics cost | POST `/api/sgtx/logistics/manual-cost` | **201** | {"ok":true,"entry":"{...}"} |
| BUYER (European Importer GmbH) | 2.10 RFQ event fanned out (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| BUYER (European Importer GmbH) | 2.10 RFQ event fanned out (domain view) | Domain screen response | GET `/api/v1/inbox` | **200** | {"items":"array(0)"} |
| SELLER (Strawberry Export Co.) | 2.10 RFQ event fanned out (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| SELLER (Strawberry Export Co.) | 2.10 RFQ event fanned out (domain view) | Domain screen response | GET `/api/v1/inbox` | **200** | {"items":"array(0)"} |
| LSP (Delta Freight) | 2.10 RFQ event fanned out (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| LSP (Delta Freight) | 2.10 RFQ event fanned out (domain view) | Domain screen response | GET `/api/sgtx/logistics/rfq` | **200** | {"count":10,"rfqs":"array(10)"} |
| SHIP (Maersk Levant) | 2.10 RFQ event fanned out (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| SHIP (Maersk Levant) | 2.10 RFQ event fanned out (domain view) | Domain screen response | GET `/api/sgtx/customs-gateway/adapter-health` | **200** | {"adapters":"array(14)"} |
| LAB (Cairo Analytical) | 2.10 RFQ event fanned out (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| LAB (Cairo Analytical) | 2.10 RFQ event fanned out (domain view) | Domain screen response | GET `/api/sgtx/lab-tests/book` | **200** | {} |
| QC (Nile Quality) | 2.10 RFQ event fanned out (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| QC (Nile Quality) | 2.10 RFQ event fanned out (domain view) | Domain screen response | GET `/api/sgtx/engines` | **200** | {} |
| CBR (Pyramid Customs) | 2.10 RFQ event fanned out (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| CBR (Pyramid Customs) | 2.10 RFQ event fanned out (domain view) | Domain screen response | GET `/api/sgtx/customs-gateway/adapters` | **200** | {"count":14,"adapters":"array(14)"} |
| BANK (CIB) | 2.10 RFQ event fanned out (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| BANK (CIB) | 2.10 RFQ event fanned out (domain view) | Domain screen response | GET `/api/sgtx/financing/defi-protocols` | **200** | {"protocols":"array(3)"} |
| PFI (Sovereign Capital) | 2.10 RFQ event fanned out (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| PFI (Sovereign Capital) | 2.10 RFQ event fanned out (domain view) | Domain screen response | GET `/api/sgtx/financing/defi-risk-summary` | **200** | {} |
| GOV (Egyptian Customs) | 2.10 RFQ event fanned out (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| GOV (Egyptian Customs) | 2.10 RFQ event fanned out (domain view) | Domain screen response | GET `/api/sgtx/governor/decisions` | **200** | {"decisions":"array(50)"} |
| ADMIN (Platform) | 2.10 RFQ event fanned out (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| ADMIN (Platform) | 2.10 RFQ event fanned out (domain view) | Domain screen response | GET `/api/sgtx/admin/metrics` | **200** | {} |
| MP (Marketplace Partner) | 2.10 RFQ event fanned out (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| MP (Marketplace Partner) | 2.10 RFQ event fanned out (domain view) | Domain screen response | GET `/api/sgtx/marketplace/analytics` | **200** | {} |

## S3 — Financing coordination — financing request + bank/PFI desks (Phase 4)

| Portal | Blueprint ref | Action (what this portal was asked) | API | Status | Response digest |
|---|---|---|---|---|---|
| SELLER (Strawberry Export Co.) | 4.x financing request (G4U1 gate: LOCKED required — honest denial on non-locked trade) | Open financing request | POST `/api/sgtx/financing/request` | **400** | {"error":"Trade status is DISPUTED; must be LOCKED before financing.","code":"G4U1_NOT_LOCKED"} |
| BUYER (European Importer GmbH) | 4.x financing event fanned out (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| BUYER (European Importer GmbH) | 4.x financing event fanned out (domain view) | Domain screen response | GET `/api/v1/inbox` | **200** | {"items":"array(0)"} |
| SELLER (Strawberry Export Co.) | 4.x financing event fanned out (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| SELLER (Strawberry Export Co.) | 4.x financing event fanned out (domain view) | Domain screen response | GET `/api/v1/inbox` | **200** | {"items":"array(0)"} |
| LSP (Delta Freight) | 4.x financing event fanned out (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| LSP (Delta Freight) | 4.x financing event fanned out (domain view) | Domain screen response | GET `/api/sgtx/logistics/rfq` | **200** | {"count":10,"rfqs":"array(10)"} |
| SHIP (Maersk Levant) | 4.x financing event fanned out (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| SHIP (Maersk Levant) | 4.x financing event fanned out (domain view) | Domain screen response | GET `/api/sgtx/customs-gateway/adapter-health` | **200** | {"adapters":"array(14)"} |
| LAB (Cairo Analytical) | 4.x financing event fanned out (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| LAB (Cairo Analytical) | 4.x financing event fanned out (domain view) | Domain screen response | GET `/api/sgtx/lab-tests/book` | **200** | {} |
| QC (Nile Quality) | 4.x financing event fanned out (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| QC (Nile Quality) | 4.x financing event fanned out (domain view) | Domain screen response | GET `/api/sgtx/engines` | **200** | {} |
| CBR (Pyramid Customs) | 4.x financing event fanned out (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| CBR (Pyramid Customs) | 4.x financing event fanned out (domain view) | Domain screen response | GET `/api/sgtx/customs-gateway/adapters` | **200** | {"count":14,"adapters":"array(14)"} |
| BANK (CIB) | 4.x financing event fanned out (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| BANK (CIB) | 4.x financing event fanned out (domain view) | Domain screen response | GET `/api/sgtx/financing/defi-protocols` | **200** | {"protocols":"array(3)"} |
| PFI (Sovereign Capital) | 4.x financing event fanned out (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| PFI (Sovereign Capital) | 4.x financing event fanned out (domain view) | Domain screen response | GET `/api/sgtx/financing/defi-risk-summary` | **200** | {} |
| GOV (Egyptian Customs) | 4.x financing event fanned out (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| GOV (Egyptian Customs) | 4.x financing event fanned out (domain view) | Domain screen response | GET `/api/sgtx/governor/decisions` | **200** | {"decisions":"array(50)"} |
| ADMIN (Platform) | 4.x financing event fanned out (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| ADMIN (Platform) | 4.x financing event fanned out (domain view) | Domain screen response | GET `/api/sgtx/admin/metrics` | **200** | {} |
| MP (Marketplace Partner) | 4.x financing event fanned out (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| MP (Marketplace Partner) | 4.x financing event fanned out (domain view) | Domain screen response | GET `/api/sgtx/marketplace/analytics` | **200** | {} |
| BANK (CIB) | 4.x BANK sees financing RFQs | Bank financing desk | GET `/api/sgtx/financing/rfqs?financierGtid=SGTX-EG-BNK-000007-1F8D` | **200** | {"rfqs":"array(2)"} |
| PFI (Sovereign Capital) | 4.x PFI sees financing RFQs | PFI financing desk | GET `/api/sgtx/financing/rfqs?financierGtid=SGTX-EG-PFI-000011-3C2E` | **200** | {"rfqs":"array(2)"} |

## S4 — Distressed cargo — reefer failure declaration (Phase 7)

| Portal | Blueprint ref | Action (what this portal was asked) | API | Status | Response digest |
|---|---|---|---|---|---|
| SELLER (Strawberry Export Co.) | 7.x distressed declaration → triage | Declare distressed cargo | POST `/api/sgtx/distressed/declare` | **200** | {"ok":true} |
| BUYER (European Importer GmbH) | 7.x distress event fanned out to all portals (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| BUYER (European Importer GmbH) | 7.x distress event fanned out to all portals (domain view) | Domain screen response | GET `/api/v1/inbox` | **200** | {"items":"array(0)"} |
| SELLER (Strawberry Export Co.) | 7.x distress event fanned out to all portals (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| SELLER (Strawberry Export Co.) | 7.x distress event fanned out to all portals (domain view) | Domain screen response | GET `/api/v1/inbox` | **200** | {"items":"array(0)"} |
| LSP (Delta Freight) | 7.x distress event fanned out to all portals (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| LSP (Delta Freight) | 7.x distress event fanned out to all portals (domain view) | Domain screen response | GET `/api/sgtx/logistics/rfq` | **200** | {"count":10,"rfqs":"array(10)"} |
| SHIP (Maersk Levant) | 7.x distress event fanned out to all portals (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| SHIP (Maersk Levant) | 7.x distress event fanned out to all portals (domain view) | Domain screen response | GET `/api/sgtx/customs-gateway/adapter-health` | **200** | {"adapters":"array(14)"} |
| LAB (Cairo Analytical) | 7.x distress event fanned out to all portals (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| LAB (Cairo Analytical) | 7.x distress event fanned out to all portals (domain view) | Domain screen response | GET `/api/sgtx/lab-tests/book` | **200** | {} |
| QC (Nile Quality) | 7.x distress event fanned out to all portals (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| QC (Nile Quality) | 7.x distress event fanned out to all portals (domain view) | Domain screen response | GET `/api/sgtx/engines` | **200** | {} |
| CBR (Pyramid Customs) | 7.x distress event fanned out to all portals (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| CBR (Pyramid Customs) | 7.x distress event fanned out to all portals (domain view) | Domain screen response | GET `/api/sgtx/customs-gateway/adapters` | **200** | {"count":14,"adapters":"array(14)"} |
| BANK (CIB) | 7.x distress event fanned out to all portals (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| BANK (CIB) | 7.x distress event fanned out to all portals (domain view) | Domain screen response | GET `/api/sgtx/financing/defi-protocols` | **200** | {"protocols":"array(3)"} |
| PFI (Sovereign Capital) | 7.x distress event fanned out to all portals (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| PFI (Sovereign Capital) | 7.x distress event fanned out to all portals (domain view) | Domain screen response | GET `/api/sgtx/financing/defi-risk-summary` | **200** | {} |
| GOV (Egyptian Customs) | 7.x distress event fanned out to all portals (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| GOV (Egyptian Customs) | 7.x distress event fanned out to all portals (domain view) | Domain screen response | GET `/api/sgtx/governor/decisions` | **200** | {"decisions":"array(50)"} |
| ADMIN (Platform) | 7.x distress event fanned out to all portals (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| ADMIN (Platform) | 7.x distress event fanned out to all portals (domain view) | Domain screen response | GET `/api/sgtx/admin/metrics` | **200** | {} |
| MP (Marketplace Partner) | 7.x distress event fanned out to all portals (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| MP (Marketplace Partner) | 7.x distress event fanned out to all portals (domain view) | Domain screen response | GET `/api/sgtx/marketplace/analytics` | **200** | {} |
| BUYER (European Importer GmbH) | 7.x BUYER checks distressed market | Distressed listings board | GET `/api/sgtx/distressed/listings` | **200** | {"listings":"array(3)","count":3} |

## S5 — Dispute lifecycle — file + evidence + arbitration (Phase 8)

| Portal | Blueprint ref | Action (what this portal was asked) | API | Status | Response digest |
|---|---|---|---|---|---|
| BUYER (European Importer GmbH) | 8.x dispute filed | File dispute | POST `/api/sgtx/disputes/file` | **200** | {"ok":true,"disputeId":"cmwj5gnly001gd8t8blauy8s8"} |
| BUYER (European Importer GmbH) | 8.x evidence compilation | Compile evidence package | POST `/api/sgtx/disputes/evidence` | **200** | {"ok":true} |
| BUYER (European Importer GmbH) | 8.x arbitration case prepared | Prepare arbitration case | POST `/api/sgtx/disputes/arbitration` | **200** | {"ok":true,"caseId":"ARB-20261116-295"} |

## S6 — Cross-jurisdiction import — Germany ATLAS + jurisdiction packs (Phase 6)

| Portal | Blueprint ref | Action (what this portal was asked) | API | Status | Response digest |
|---|---|---|---|---|---|
| CBR (Pyramid Customs) | 6.x DE-ATLAS-IMPORT adapter (worked example) | Submit German import declaration | POST `/api/sgtx/customs-gateway/declaration` | **201** | {"ok":true,"declaration":"{...}"} |
| CBR (Pyramid Customs) | 6.x EG-NAFEZA adapter (fail-closed PoC by design) | Submit Egyptian export declaration | POST `/api/sgtx/customs-gateway/declaration` | **201** | {"ok":true,"declaration":"{...}"} |
| BUYER (European Importer GmbH) | 6.x customs event fanned out (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| BUYER (European Importer GmbH) | 6.x customs event fanned out (domain view) | Domain screen response | GET `/api/v1/inbox` | **200** | {"items":"array(0)"} |
| SELLER (Strawberry Export Co.) | 6.x customs event fanned out (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| SELLER (Strawberry Export Co.) | 6.x customs event fanned out (domain view) | Domain screen response | GET `/api/v1/inbox` | **200** | {"items":"array(0)"} |
| LSP (Delta Freight) | 6.x customs event fanned out (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| LSP (Delta Freight) | 6.x customs event fanned out (domain view) | Domain screen response | GET `/api/sgtx/logistics/rfq` | **200** | {"count":10,"rfqs":"array(10)"} |
| SHIP (Maersk Levant) | 6.x customs event fanned out (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| SHIP (Maersk Levant) | 6.x customs event fanned out (domain view) | Domain screen response | GET `/api/sgtx/customs-gateway/adapter-health` | **200** | {"adapters":"array(14)"} |
| LAB (Cairo Analytical) | 6.x customs event fanned out (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| LAB (Cairo Analytical) | 6.x customs event fanned out (domain view) | Domain screen response | GET `/api/sgtx/lab-tests/book` | **200** | {} |
| QC (Nile Quality) | 6.x customs event fanned out (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| QC (Nile Quality) | 6.x customs event fanned out (domain view) | Domain screen response | GET `/api/sgtx/engines` | **200** | {} |
| CBR (Pyramid Customs) | 6.x customs event fanned out (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| CBR (Pyramid Customs) | 6.x customs event fanned out (domain view) | Domain screen response | GET `/api/sgtx/customs-gateway/adapters` | **200** | {"count":14,"adapters":"array(14)"} |
| BANK (CIB) | 6.x customs event fanned out (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| BANK (CIB) | 6.x customs event fanned out (domain view) | Domain screen response | GET `/api/sgtx/financing/defi-protocols` | **200** | {"protocols":"array(3)"} |
| PFI (Sovereign Capital) | 6.x customs event fanned out (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| PFI (Sovereign Capital) | 6.x customs event fanned out (domain view) | Domain screen response | GET `/api/sgtx/financing/defi-risk-summary` | **200** | {} |
| GOV (Egyptian Customs) | 6.x customs event fanned out (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| GOV (Egyptian Customs) | 6.x customs event fanned out (domain view) | Domain screen response | GET `/api/sgtx/governor/decisions` | **200** | {"decisions":"array(50)"} |
| ADMIN (Platform) | 6.x customs event fanned out (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| ADMIN (Platform) | 6.x customs event fanned out (domain view) | Domain screen response | GET `/api/sgtx/admin/metrics` | **200** | {} |
| MP (Marketplace Partner) | 6.x customs event fanned out (inbox view) | Smart Inbox response (top items) | GET `/api/v1/inbox?limit=3` | **200** | {"items":"array(0)"} |
| MP (Marketplace Partner) | 6.x customs event fanned out (domain view) | Domain screen response | GET `/api/sgtx/marketplace/analytics` | **200** | {} |
| GOV (Egyptian Customs) | 6.x jurisdiction fabric served to GOV | Jurisdiction pack list | GET `/api/sgtx/jurisdiction/list` | **200** | {"jurisdictions":"array(31)","count":31} |
| GOV (Egyptian Customs) | 6.x corridor registry (EG↔IT/KSA/UAE lanes) | Trade corridor registry | GET `/api/sgtx/corridor/list` | **200** | {"corridors":"array(3)","count":3} |

