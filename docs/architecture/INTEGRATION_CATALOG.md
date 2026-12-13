# SGTX — Integration Catalog (Connector-by-Connector Inventory)

**Document:** INTEGRATION_CATALOG.md
**Phase:** PHASE 1 (D-2 integration-truthfulness deliverable)
**Date:** 5 December 2026
**Rule (mandate §7.E + Part 31.7/31.14):** a public API, sandbox URL, successful HTTP response or documentation page never proves integration approval. No connector may be represented as production-integrated without verifiable evidence.

## Access-class taxonomy (used below)

| Class | Meaning |
|---|---|
| **PUBLIC-REFERENCE** | Publicly documented standards/data with no SGTX-specific access. No account, credentials or agreement. Reading public documentation is not integration. |
| **READ-ONLY** | SGTX reads public or permitted reference data over the network (may still require no credentials). Read-only reference access only. |
| **CONFIGURED-ENDPOINT** | Endpoint/SDK present in code but NOT connected (no credentials/key or gated OFF). |
| **SIMULATED** | In-process synthetic behaviour. No external call. Labelled simulated. |
| **SANDBOX** | Authenticated test integration against an institutional test environment. **None exist.** |
| **AUTH-TEST** | Authenticated non-production test integration with evidence. **None exist.** |
| **PRODUCTION** | Authorized production integration with verifiable evidence (signed agreement, credentials, named owner, conformance record). **None exist.** |

## A. Government / customs / tax

| Connector | Class | Evidence / actual state |
|---|---|---|
| Nafeza (Egypt customs) | **CONFIGURED-ENDPOINT (fail-closed)** | `gov/nafeza.ts` self-declares: no API contract, authorization or credentials; performs NO direct calls; all operations BLOCKED. Catalog: `DOCUMENTED`. Prior `PRODUCTION_CONNECTED` seed claim removed (PHASE 1). |
| CargoX ACI (Egypt) | **CONFIGURED-ENDPOINT (gated OFF)** | `gov/cargox-client.ts` has real `fetch` code but `integration-mode.ts` default `DISABLED`, `PRODUCTION_AUTHORIZED = false`; no network activity. |
| ETA e-invoice (Egypt) | **SIMULATED** | `gov/eta.ts` stub: local UUID + QR, no API call; logs now `SIMULATED`; `government/index.ts submitEtaInvoice` returns `simulated:true` and the gateway surfaces `SIMULATION_ONLY` (PHASE 1). |
| CBE FX/settlement (Egypt) | **SIMULATED** | `gov/cbe.ts` static rate table; no API call; logs now `SIMULATED` (PHASE 1). |
| GOEIC broker portal / ETA portal / Dubai Customs | **PUBLIC-REFERENCE / MANUAL_ONLY** | Portal URLs recorded for manual fallback only. |
| FASAH (Saudi) | **PUBLIC-REFERENCE (DOCUMENTED)** | Documentation-only; no sandbox access (prior `SANDBOX_CONNECTED` seed claim removed). |
| NFSA / Plant Quarantine / AIG Egypt / Delta Freight | **PUBLIC-REFERENCE (DOCUMENTED)** | No interface access. Delta Freight is a synthetic demo tenant. |
| gov-gateway (generic submissions) | **SIMULATED** | **PHASE 1 correction:** the previous implementation manufactured customs outcomes with `Math.random()` (~88% ACCEPTED), fabricated release references (~70%) and recorded `SUCCESS` call logs. All submit/status/amend/cancel/inspect/release/document/permit/certificate/payment paths now return `SIMULATION_ONLY` / `NOT_YET_RELEASED` / `STATUS_UNKNOWN` with `authoritative:false` and log `SIMULATED`. Release authority remains with the customs authority. |
| gov-sandbox | **SIMULATED (self-declared)** | Deterministic mock responses; zero HTTP. |
| single-window | **SIMULATED** | No transmission; copy corrected to "prepared locally — NOT transmitted" (PHASE 1). |
| EU EORI / TARIC | **READ-ONLY (real attempts)** | Real fetch with 10s timeout to EC endpoints; synthetic fallback when unreachable. Public reference APIs — not SGTX-specific access. |
| US CBP ACE / Korea UNI-PASS / EU member states | **SIMULATED / registry-only** | Self-declared in-memory simulations; EU registry 7 ADAPTER_READY / 0 connected. |
| all-world-adapters (22 countries) | **SIMULATED (metadata only)** | Zero HTTP calls; decorative endpoint strings. |

## B. Ports / carriers / logistics

| Connector | Class | Evidence / actual state |
|---|---|---|
| AIS Stream (`ais-stream` mini-service :3006) | **CONFIGURED-ENDPOINT** | Real `wss://stream.aisstream.io` client; `connected:false` (no `AIS_STREAM_API_KEY`). Public vessel data — read-only when keyed. |
| Tech providers (16: TradeTrust, Enigio, CargoX, Bolero, WaveBL, essDOCS, SGS, Bureau Veritas, Intertek, Cotecna, Eurofins, Mérieux, Trella, Trucknet, project44, Vizion) | **SIMULATED (self-declared)** | `tech-providers/registry.ts`: "NONE of these providers is live-integrated"; every response `simulated: true`. |
| Kheprix / Portchain | **ABSENT** | Zero occurrences in the repository (CRM tracks relationship approaches only). |
| Nowlun | **PUBLIC-REFERENCE (static dataset)** | **PHASE 1 correction:** "live scraping" claims removed; hardcoded reference dataset, no network calls. |

## C. Banks / payments / finance

| Connector | Class | Evidence / actual state |
|---|---|---|
| bank-settlement-gateway | **SIMULATED (self-declared)** | "No real bank calls are made"; six `simulate*()` validators. |
| bank-mandate | **SIMULATED (self-declared)** | Micro-deposit verification and connection test simulated (`Math.random()` latency). |
| PSP (Visa/Mastercard) | **SIMULATED** | Demo telemetry rows truthful in DB (`SIMULATED`) + seeds (PHASE 1). |
| FIN portal "bank reference" card | **PUBLIC-REFERENCE (illustrative)** | **PHASE 1 correction:** retitled from "mandated banks" to illustrative reference — no mandates or connections exist. |

## D. eBL / documents / trust

| Connector | Class | Evidence / actual state |
|---|---|---|
| TradeTrust / TrustVC | **READ-ONLY (real SDK, verifier down)** | Real `@trustvc/trustvc@2.15.4`; read-only verify in isolated mini-service (:3005); mode pinned `READ_ONLY_POC`; fail-closes to `UNRESOLVED` when the verifier is down (current state — requires `TRUSTVC_*` env configuration). No issuance/transfer/surrender authority. |
| Enigio trace:original | **SIMULATED (POC)** | Provider registry POC adapter; NDA execution unverified per CRM. |
| PKI (Egypt Trust) | **PUBLIC-REFERENCE** | Relationship approach only; no technical integration. |

## E. Reference data

| Connector | Class | Evidence |
|---|---|---|
| FAO/WHO Codex pesticide DB | **READ-ONLY** | Real public intergovernmental data source (not a trade-institution integration). |
| OFAC SDN | **NOT CONFIGURED** | No sync exists (admin panel corrected in PHASE 1; was hardcoded "Connected"). |
| EU Pesticides Portal | **PUBLIC-REFERENCE** | Public portal reference; no SGTX-specific access. |

## F. PHASE 1 truthfulness corrections applied (evidence map)

| # | Site | Correction |
|---|---|---|
| 1 | `src/app/admin/page.tsx` (6 hardcoded "● Connected") | Truthful status vocabulary (simulated / reference / configured / not configured); footnote "No production integration is connected or authorized." |
| 2 | `api/sgtx/government/connectors/route.ts` (auto-seeded fake signed Nafeza partnership + `PRODUCTION_CONNECTED`) | Seeds `DOCUMENTED`, no legalAgreement/certification, INT-3 remediation note. |
| 3 | `gov-gateway/index.ts` (Math.random() customs outcomes + SUCCESS logs + fabricated release refs) | All paths `SIMULATION_ONLY`/`NOT_YET_RELEASED`/`STATUS_UNKNOWN`, `authoritative:false`, logs `SIMULATED`; `makeGovRef` removed; release fabrication removed entirely. |
| 4 | `customs-engine/index.ts` (hardcoded `connectorStatus:"PRODUCTION_CONNECTED"`) | Derived from actual gateway outcome. |
| 5 | `scripts/phase8-seed.ts` + `scripts/seed.ts` (false PRODUCTION_CONNECTED/SANDBOX_CONNECTED/OPERATIONAL rows) | All statuses truthful (`DOCUMENTED` / `SIMULATED`); live dev DB IntegrationHealth rows verified truthful. |
| 6 | `security/index.ts` STRIDE GOVADAPTER-004 (fictional mTLS adapters, coverage 90) | Honest description, coverage 25, threats marked as modelled-against-future-design. |
| 7 | `portal-dashboard-fin.tsx` ("6 mandated banks" card) | Illustrative reference card, amber "not connected" badge. |
| 8 | `gov/eta.ts` + `gov/cbe.ts` + `government/index.ts` (fabricated ACCEPTED + SUCCESS logs) | `SIMULATED` logs; `simulated:true` responses; gateway ETA branch surfaces `SIMULATION_ONLY`. |
| 9 | `single-window/index.ts` ("queued… webhook or polling") | "prepared locally — NOT transmitted". |
| 10 | `compliance/nowlun-integration.ts` ("scrapes nowlun.com", "live status") | Static reference dataset labeling. |
| 11 | `integration-screens.tsx` test writer (`PRODUCTION_CONNECTED` for fictitious system) | Writes `SIMULATED` test entry. |
| 12 | `customs-operations/route.ts` demo seed | Marked synthetic/simulated. |
| 13 | `ustn/index.ts` (fabricated Ethereum txid + "Anchored on Ethereum" + fake Dilithium3 PQC + fabricated public key string) | `simulated:true`, honest network/pqc prefixes, Etherscan link removed, real Ed25519 QR signatures, fake key constant removed. |

## G. Bottom line (as of 5 December 2026; touchpoint inventory completed 6 Dec 2026 — see §H)

- **PRODUCTION integrations: 0. SANDBOX integrations: 0. AUTH-TEST integrations: 0.**
- Real network-capable touchpoints (complete inventory): AIS stream (unkeyed), EU EORI/TARIC (public read-only with synthetic fallback), TrustVC verifier (read-only SDK, currently down pending `TRUSTVC_*` config), FAO Codex reference, CargoX client (gated OFF), open.er-api.com FX (public, no key, static fallback), World Bank / restcountries reference sync (public, no key), ipapi.co client geolocation (public, no key), AI inference endpoints (Groq/OpenAI/HuggingFace/OpenRouter/NVIDIA — keyed, none configured: dormant).
- Everything else is simulated or public-reference, and the code now says so.

*Relationship approaches (CRM) are not integration evidence. Project status: preparation and controlled proof of concept; not production-authorized.*

## H. Evidence-review supplement (6 December 2026) — additional touchpoints inventoried + residual polish

A full `fetch()`-target scan of `src/` was performed during the Phase 1 final-acceptance evidence review. Four network-capable endpoint families not previously enumerated were found. None is an institutional integration, none claims production connection, and the §G bottom line is unchanged:

| Endpoint | Class | Evidence / actual state |
|---|---|---|
| open.er-api.com (FX rates) | **PUBLIC-REFERENCE (no key)** | `api/sgtx/fx/rates/route.ts` calls the free public FX API (8s timeout); static fallback table when unreachable (`source: "static"`). Money-portal wording corrected to "public reference rates" (was "live rates"). |
| api.worldbank.org / restcountries / flagcdn | **READ-ONLY (public reference sync)** | `onboarding/worldbank-indicators-sync.ts`, `onboarding/restcountries-sync.ts`; public no-key country/indicator data; flag images referenced by URL (no API call). |
| ipapi.co | **PUBLIC-REFERENCE (no key)** | `RegistrationGateway.tsx` client-side country hint on the registration form. |
| AI inference endpoints (Groq, OpenAI, HuggingFace, OpenRouter, NVIDIA) | **CONFIGURED-ENDPOINT (keyed, dormant)** | `ai/providers.ts`, `ai/multi-provider.ts`, `ai/fallback-chain.ts`; all fail closed without their `*_API_KEY` env vars (none configured) and fall back to local heuristics. Not institutional integrations. |

Residual truthfulness polish applied in the same review (comment/label/fixture text only, no behaviour change):

1. `compliance/nowlun-integration.ts` — two inner comments still said "scraped from nowlun.com" / "live rates"; now "static reference snapshot".
2. `money/page.tsx` — FX section said "live rates"; now "public reference rates + simulated CBE dispatch" (the settlement posts to the SIMULATED `gov/cbe` module).
3. `integration-screens.tsx` — the "Expired Certificate" readiness fixture wrote `status: "PRODUCTION_CONNECTED"` for a fictitious ZZ test system; `getExpiringCertificates()` filters by certification only, so the fixture now writes `SIMULATED` (test remains valid; no fictitious production-status rows are written).
4. `WorldwideRoutesDashboard.tsx` — header said "live prices" for the static reference route dataset; now "reference prices".
