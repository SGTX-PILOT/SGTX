# SGTX Portal Completeness & All-Shipping-Modes Workflow Certification

**Date:** 2026-11-30 · **Scope:** 12-portal completeness × Simple Mode 10-step workflow × every shipping mode · **Verdict: ALL GREEN — 200/200 E2E, 12/12 portals**

---

## 1. Portal completeness — 12/12 registered, authenticated, rendered

| # | Portal | Role code | Demo tenant | HTTP sweep | Browser render |
|---|--------|-----------|-------------|-----------|----------------|
| 1 | trader-buyer | TRADER_BUYER | SGTX-DE-TRD-001234-5B6C (European Importer GmbH) | 200 ×6 | RENDERED (Buyer workspace) |
| 2 | trader-seller | TRADER_SELLER | SGTX-EG-TRD-002139-7F3A (Strawberry Export Co.) | 200 ×6 | RENDERED (Seller workspace) |
| 3 | lsp | LSP | SGTX-EG-LSP-000120-4C7D (Delta Freight & Forwarding) | 200 ×6 | RENDERED (Trucking & Forwarding) |
| 4 | ship | CARRIER | SGTX-EG-SHP-000031-9E8F (Maersk Levant Line) | 200 ×6 | RENDERED (Ocean Carrier) |
| 5 | lab | LAB | SGTX-EG-LAB-000014-6F4D (Cairo Analytical Laboratory) | 200 ×6 | RENDERED (Food & Pesticide Testing) |
| 6 | qc | QC | SGTX-EG-QC-000022-8A1C (Nile Quality Inspectors) | 200 ×6 | RENDERED (Pre-shipment Inspection) |
| 7 | cbr | CUSTOMS_BROKER | SGTX-EG-CBR-000009-5E7B (Pyramid Customs Brokers) | 200 ×6 | RENDERED (Clearance & Certification) |
| 8 | bank | BANK | SGTX-EG-BNK-000007-1F8D (Commercial International Bank) | 200 ×6 | RENDERED (Trade Finance) |
| 9 | pfi | PRIVATE_FINANCIER | SGTX-EG-PFI-000011-3C2E (Sovereign Capital Partners) | 200 ×6 | RENDERED (Private Capital) |
| 10 | gov | REGULATOR | SGTX-EG-GOV-000001-9A0B (Egyptian Customs Authority) | 200 ×6 | RENDERED (Customs · CBE · NFSA) |
| 11 | admin | PLATFORM_ADMIN | SGTX-ZZ-ADM-000001-A1B2 (Platform Admin) | 200 ×6 | RENDERED (Platform Governance) |
| 12 | marketplace-partner | MARKETPLACE_PARTNER | SGTX-ZZ-MKT-000001-C3D4 (Marketplace Partner) | 200 ×6 | RENDERED (External Platform · API) |

**None missing.** HTTP sweep = `/home`, `/portal?portal_id=X`, `/trades`, `/operations`, smart-inbox API and simple-mode trades API, all with that portal's demo session. Browser sweep = full render verification via demo-login + `sgtx-session` cookie (screenshots in `docs/audit-screenshots/2026-11-30-all-modes-portal-sweep/`).

## 2. Root-cause gap found & fixed — Simple Mode was ocean-only

The MAIN_CARRIAGE step (6/10) hardcoded `requiredDocTypes: ["BILL_LADING"]` for **every** trade. Air, road, rail and multimodal trades could never pass step 6 (an AWB is optional, a B/L never arrives). Only OCEAN trades existed in the DB (16 OCEAN, 9 NULL) — the gap was invisible to prior ocean-only testing.

**Fix (mode-aware requirements, runtime-resolved):**

| transportMode | Step 6 requires | Step 6 title |
|---|---|---|
| OCEAN / SEA / RORO / FERRY | BILL_LADING | Main Carriage — B/L or AWB |
| AIR | AWB_AIR_WAYBILL | Main Carriage — Air Waybill |
| TRUCK / ROAD | CMR_ROAD_NOTE | Main Carriage — CMR Road Note |
| RAIL | RAIL_CONSIGNMENT_NOTE (new doc type) | Main Carriage — Rail Consignment Note |
| MULTIMODAL / other | any ONE of B/L, AWB, CMR, rail note (union slot) | Main Carriage — Through Transport Document |

Implementation: `src/lib/sgtx/simple-mode/definition.ts` (mode map + union-slot semantics + new Rail Consignment Note doc type), `engine.ts` (runtime requirement resolution — legacy workflows self-heal, mode-adapted step presentation, step-aware audit attribution), `SimpleModeScreen.tsx` (union-slot-aware checklist, labels and upload picker). Wizard spellings (OCEAN/AIR/TRUCK/RAIL/RORO/MULTIMODAL) and taxonomy spellings (SEA/ROAD/INLAND_WATERWAY/…) both accepted.

Also fixed: when an LSP is assigned as **both** trucking and logistics, audit events now attribute TRUCKING on road legs and LOGISTICS on the main carriage (step-aware attribution) instead of collapsing to the first tenant match.

## 3. E2E — all scenarios × all shipping modes (200/200)

`bun run scripts/simple-mode-e2e-modes.ts` (committed, repeatable) drives the real HTTP API exactly like the browser (demo-login JWT + CSRF):

- **6 full workflows** — OCEAN, AIR, TRUCK, RAIL, RORO, MULTIMODAL × all 10 steps in order with the correct responsible party each time (exporter → broker/LSP → trucking/LSP → logistics → broker/LSP → trucking/LSP → importer → platform cascade).
- **Mode-aware step 6** — the correct transport document per mode; MULTIMODAL union slot proven (booking confirmation alone does NOT complete the step; any one main-carriage doc does).
- **Fallback chains** — RORO ran with NO broker (LSP executed customs via fallback); every mode ran trucking via the LSP fallback; OCEAN ran with explicit trucking assignment.
- **Negative gates** — out-of-order upload (409 STEP_NOT_CURRENT), wrong party (403 NOT_RESPONSIBLE), non-party (403), wrong doc type (400 DOC_TYPE_NOT_ACCEPTED), partial upload keeps the step open, confirm on upload-step rejected, non-party cannot start.
- **Trade sync** — IN_EXECUTION at export customs, DELIVERED (phase ≥6) at POD, SETTLED phase 8 on completion; workflow COMPLETED with 10/10 steps, platform steps via AUTO.
- **Notifications** — hand-off items generated per party, all auto-dismissed on completion.
- **Audit trail** — step-aware actor attribution (TRUCKING on road legs, LOGISTICS on main carriage, CUSTOMS_BROKER on customs even under fallback).
- **File uploads** — SHA-256 hashing verified; legacy-snapshot compatibility (old B/L-snapshot workflow on an AIR trade completes with an AWB via runtime resolution).

## 4. Browser verification (agent-browser)

- Landing page renders (title: SGTX — Sovereign Governed Trade Execution).
- All 12 portals render their distinct workspaces post demo-login (table above).
- Simple Mode workspace for an AIR trade at step 6 shows **"Main Carriage — Air Waybill"** with the AWB requirement — mode-aware UI confirmed live, zero page errors.
- No 5xx responses and no runtime errors in `dev.log` across the entire test campaign.

## 5. Evidence

- Screenshots: `docs/audit-screenshots/2026-11-30-all-modes-portal-sweep/` (12 portal renders + simple-mode-air-step6.png)
- Test suite: `scripts/simple-mode-e2e-modes.ts` — **RESULT: 200 passed, 0 failed**
- Coverage: 6 modes × 10 steps × (happy path + mode matrix + fallbacks + 7 negative gates + sync + notifications + audit + file hashing + legacy compat)
