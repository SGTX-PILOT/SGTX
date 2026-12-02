# SGTX — Sovereign Governed Trade Execution
# BLUEPRINT v20.0 — FULL MASTER (Single Source of Truth)

**Document:** SGTX_BLUEPRINT_v20.0_FULL_MASTER.md
**Status:** AUTHORITATIVE — supersedes v11.1 (implementation master), v14, v15, v16.1, v18, v19 as the consolidated single source of truth
**Date:** 2026-11-24
**Authorization scope:** `v1.1.1 — PREPARATION AND CONTROLLED PROOF OF CONCEPT — NOT PRODUCTION-AUTHORIZED`
**Change control:** `docs/blueprint/CHANGE-CONTROL-LEDGER.md` (CCL-001 … CCL-010; this document = CCL-010)
**Companion documents:** SGTX_BLUEPRINT_V19_GAP_MATRIX.md (28/28 acceptance), SGTX_E2E_WORKFLOW_GAP_MATRIX.md (73/73 Part-G rows), SGTX_PORTAL_CERTIFICATION_MATRIX.md, SGTX_LOG_BASELINE_FINDINGS (Parts 1–4, closed), worklog.md (38,400-line session ledger)

---

## PART 0 — DOCUMENT CONTROL & VERSION LINEAGE

| Version | Date | Nature | Status |
|---|---|---|---|
| v11.1 | 2026 (docx) | FULLY EXPANDED implementation master (Parts 0–13, 222 models) | Implemented — CCL-001/002 shipped |
| v14 | 2026 | Clean master consolidation (PDF) | Superseded |
| v15 | 2026 | Complete merged edition + strategic audit | Superseded |
| v16.1 | 2026 | Architecture patch (money-flow separation, trade-cost, payment evidence, multi-modal) | Superseded (CCL-009 consolidates) |
| v18 | 2026-11 | 13-section canonical wizard, navigation registry, workspaces | Absorbed into v20 |
| v19 | 2026-11-09 | "Single Source of Truth" (29 sections: §25 absolute E2E workflow, §26.5 packs, §27 global implementability, §29 acceptance AS-01…AS-22 — 28/28 automated) | Superseded by v20 |
| **v20.0** | **2026-11-24** | **FULL MASTER — every shipped modification and add-on consolidated: 12 portals × 247 tabs, 12-corridor EG↔EU network, 503-model data layer, 3-database stack, Vercel cloud, all engines** | **AUTHORITATIVE** |

**What v20.0 adds over v19:** the complete corridor extension (DE/PL/GR/FR/ES container + GR RoRo), the LOG-BASELINE P0 engine set (mode-feasibility, equipment-taxonomy, driver-qualification, stuffing, shipment-change-control, road exception playbooks), the 2026-11-18/21/22/23 hardening cycles (index restoration, credential vault, theme unification, CVE remediation), the cross-portal workflow chain with advance gates, and the current 3-database + cloud operating state — all verified live in this session.

---

## PART 1 — PLATFORM THESIS & CONSTITUTIONAL INVARIANTS

**Thesis (landing, verbatim):** "Trade without counterparties. Settle without custody. Govern without doubt."
SGTX is a sovereign-governed trade execution OS for the Egypt↔Europe (and Egypt↔GCC) trade lanes: a non-marketplace, non-custodial coordination layer where buyers, sellers, logistics providers, carriers, labs, QC inspectors, customs brokers, banks, private financiers, government and platform admin execute one canonical trade workflow under cryptographic certainty.

### 1.1 Five constitutional invariants (every change must honor them)
1. **Non-marketplace** — no counterparty recommendations, no provider ranking, no match score.
2. **Non-custodial** — SGTX never holds funds. Trade money moves bank↔bank; SGTX fee flows through PSP split + FeeLock escrow only.
3. **AI may block, never force** — Governor gatekeeper; no autonomous execution (A5).
4. **Sovereign jurisdiction supremacy** — jurisdictional rules are never overridden by AI (strictest-rule-wins, fail-closed on unrated country).
5. **Cryptographic certainty** — GTID + USTN + Governor + Loom SHA-256 hash-chained audit trail + Ed25519 signatures.

### 1.2 Four verified architectural principles (CCL-009)
1. **Money separation** — trade money moves between regulated banks; SGTX never touches it.
2. **SGTX execution fee gate** — no execution activation without settlement of the applicable SGTX service fee (fee_gate WASM module, 1.5%).
3. **USTN correlation** — every commercial, regulatory, logistics, payment and evidence event correlates to one USTN.
4. **Full transport neutrality** — sea (CTNR/RoRo), air, road, rail and multimodal are all first-class modes.

### 1.3 Landing identity layer (landing-catalog.ts)
- **3 Pillars:** Non-Custodial by Structure · AI May Block, Never Force · Sovereign Jurisdiction Supremacy.
- **9 Capabilities:** CFR · Data-Sovereign Financing Declarations · Unified Service Provider Capability Model · Geographically-Aware QC · Explicit Lab Test Requirements · Canonical Workflow Order · USTN Namespace · Earned Closure · Sealed Evidence.
- **Execution components:** Smart Inbox · Trade Command Center · Dual Trader-Mode Context · (platform-wide).

---

## PART 2 — CORE PRIMITIVES & IDENTITY

### 2.1 GTID (Global Tenant ID)
Format `SGTX-{CC}-{EEE}-{NNNNNN}-{XXXX}` (regex-validated): ISO-3166 country · entity type · zero-padded sequence (GtidSequence table, per type+country) · 4-hex checksum.
Entity types: **TRD, LSP, SHIP, LAB, QC, CBR, FIN, GOV, MP** (aliases BANK/BNK/PFI→FIN, ADM→GOV, MKT→MP). Revocation + resolution logs; `/api/v1/gtid/resolve` + `/api/sgtx/gtid/resolve`.

### 2.2 USTN (Universal Trade Number)
v17 canonical format: `SGTX-{BUYER6}-{SELLER6}-{YYYYMMDDHHMMSS}-{RAND8}` — last-6 GTID segments of each party, UTC timestamp, CSPRNG 8-char (biased-free alphabet, 5-attempt collision retry). v18 §5.1 forward format `SGTX-{COUNTRY}-{YY}-{TRADER}-{SEQ}` also validated.
**16-status lifecycle machine:** INITIATED → STAGE1_PENDING → STAGE1_SETTLED → CUSTOMS_SUBMITTED → BOOKED → LOADED → DEPARTED → IN_TRANSIT → ARRIVED → CUSTOMS_IMPORT → DELIVERED → SETTLED → COMPLETED (auto, 30d after SETTLED) / DISPUTED / DISTRESSED / CANCELLED. Adjacency enforced (`USTN_TRANSITIONS`); `whoCanAdvance` per state; distressed micro-USTN; QR; blockchain anchoring; archival; `/api/sgtx/ustn/generate` (CRON_SECRET), `resolve`, `autocomplete`.

### 2.3 The Governor (AI gatekeeper)
`src/lib/sgtx/governor/` — TS simulation of the production Rust+Axum Governor:
1. **OPA (Rego) policy evaluation** — RBAC, permissions, data scopes, dual-mode (8 policies: fee, financing, multiship, reserve, logistics, distressed, broker, permissions — `core/governor/policies/*.rego`, mirrored to TS + OpaPolicy DB with multisig hot-reload).
2. **7 constitutional WasmEdge modules** (hot-reload via NATS, Ed25519+SHA256 verify):
   - `constitutional_rules` v1.0.0-immutable — fee bounds, A5 prohibition, multisig
   - `jurisdiction_matrix` v2026.06.17-ria — strictest rule wins; fail-closed unrated country; 5-min TTL cache inside the 50 ms budget
   - `incoterms_engine` v2020-incoterms — logistics cost entries match Incoterm
   - `fee_gate` v1.0.0-immutable — 1.5% fee (gross-up/split)
   - `distressed_country_gate` v2026.06.17-ria — tiered fee factor (FULL 1.0 / STANDARD 1.2 / LIMITED 1.5 / RESTRICTED 2.0 / BLOCKED→DENY)
   - `dual_mode_gate` v1.0.0-immutable — seller-only vs buyer-only actions
   - `reserve_rules` v1.0.0-immutable — 50% USD / 25% EUR / ≥15% gold / ≤10% other; backing ≥110%
3. **AI Consult A1–A3** (advisory-only, 50 ms hard timeout; can never flip a deterministic DENY; AI-DENY + WASM-ALLOW ⇒ CONDITIONAL).
4. **Decision Merger** → ALLOW | DENY | CONDITIONAL + conditions + tenant message, sealed with Loom SHA-256 chain + Ed25519 signature.
**Enforcement:** `require-governor.ts` imported at the top of ~1,001 mutation route handlers; actor GTID from JWT `x-tenant-gtid` (body-supplied actors ignored — CERT-34).

**Gate registry (v17 §15):** 76 registered gates — Phase 1 buyer request G1U1–G1U33 (33) · Phase 2 seller quote (12) · Phase 3 quote/contract lock G3U1–G3U13 (13) · Phase 5 physical execution (18) · Constitutional amendment G-A1…G-A7 (7). Domain gate files: CFR, completion, compliance, financial, government, integration, jurisdiction, regulatory, regulatory-change, transport, multi-shipment, distressed-country. Landing page renders 42 gates across 7 groups (G1:8 G2:5 G3:7 G4:6 G5:8 G6:5 G7:3).
**Honest gaps:** 12 Phase-2 spec gates (G2U1–G2U16, G2U22–23) not yet implemented; no Phase-4 file; fee-bound references differ across surfaces (0.03–1.50% of CFB vs rego 0.1–2.5%, fixed 1.5% at runtime).

### 2.4 Loom (immutable audit trail)
SHA-256 hash-chained event records for every state change; `loom-verifier.ts`; Loom Chain Visualization in GOV/ADM portals; loom audit cron hourly. Jurisdiction activation records carry loomHash (`sha256_eg_corridor_activation_…`); corridor passports carry `computeCorridorLoomHash`.

### 2.5 Event Spine + State Vector (two views of one ledger)
- **CanonicalEvent hash chain** (`event-spine/index.ts`): eventId + parentEventId (causality), canonical event types (TRADE_CREATED … RECONCILED, 28 types), 3 timestamps (event/observation/effective — out-of-order preserved), previousEventHash/eventHash, idempotencyKey dedup, status RECORDED|PROVISIONAL|SUPERSEDED|REJECTED. Genesis `TRADE_CREATED` written at trade birth; every workflow step completion/skip appends to the same chain.
- **State Vector** (`state-vector/`): each USTN = 12-dimensional vector (execution, financial, legal, physicalOperational, documentary, compliance, regulatory, counterparty, reconciliation, dispute, exposure, closure), each an independent clock with finality classes F0–F5, divergence index, transaction health (GREEN…BLACK), `computeStateIntegrity` 0..1. 12 wired transitions (onShipmentDelivered → physicalOperational=COMPLETED, onCustomsCleared → regulatory=COMPLETED, … onUstnClosed → closure=CLOSED).

### 2.6 Trust & reputation
Tenant trustScore + confidence, KYB tiers (0–3, ENHANCED for DUAL), PEP status, sanctions screening (multi-source), Trust Passport, Trust Network, Trust Quorum lanes, Trust Flywheel (7 stages), reputation votes, party-standing, consensus quorum.

---

## PART 3 — TECHNOLOGY STACK (as running today)

| Layer | Technology |
|---|---|
| Framework | Next.js 16 (App Router, Turbopack dev), React 19, TypeScript 5 strict |
| Styling / UI | Tailwind CSS 4, shadcn/ui (New York) + Radix, Lucide icons, Framer Motion, GSAP, next-themes (unified navy/azure/cyan light+dark across all portals) |
| State | Zustand (client), TanStack Query (server), react-hook-form + zod |
| Data / ORM | Prisma 7.9 with driver adapters: `@prisma/adapter-libsql` (SQLite + Turso), `@neondatabase/serverless` + pg (Neon replica); 503 models |
| Auth | JWT (HMAC) access+refresh minted by `/api/v1/auth/*`; edge `verifyTokenEdge` (fail-closed, shared by middleware+routes); demo-scoped tokens (scope ["demo"], mutation-blocked); CSRF double-submit; passkey + Zitadel SSO stubs; rate limiting per route class |
| Realtime | AIS WebSocket→HTTP mini-service (corridor radar) |
| AI | z-ai-web-dev-sdk (zai-compat), HuggingFace, Gemini, Groq via provider-router with deterministic fallback chain |
| Documents | TrustVC (TradeTrust) verifier mini-service, QR (qrcode), PDF/A-3, EDIFACT, DCSA, CBAM XML |
| Charts / 3D | Recharts, react-three-fiber (container 3D viewer), WebGPU hero |
| Observability | Sentry (edge/client/server configs), structured logging, Prometheus-style metrics, health monitors |
| Testing | Vitest (145 passing), Playwright e2e (12 golden flows, desktop+mobile), smoke suites (v19 acceptance 28/28, Part-G carryovers 38/38) |
| Runtime | Bun (dev/scripts) + Node 20+ (standalone production server), Dockerfile, `bun run dev` on :3000 |

**Mini-services (independent processes):**
- **ais-stream** — :3006 — subscribes wss://aisstream.io, serves authenticated vessel positions; auto-spawned by instrumentation on dev boot (idempotent /health probe; `SGTX_DISABLE_AIS_SERVICE=1` opt-out). Currently live: 4 corridor radar boxes, 400–2,000 cached vessels.
- **tradetrust-verifier** — :3005 — read-only TrustVC verification (isolates the SDK's native deps); invoked by `POST /api/sgtx/tradetrust/verify`.
- **sgtx-brain-rs** — Rust brain scaffold (13 crates: core, kernel, loader, knowledge, managers, registries, agents, runtime, eventbus, cortex, infra, memory, server) — `cargo check` 0 errors, `cargo test` 72/72; Dockerfile + k8s manifest; NOT yet deployed (production workstream).

---

## PART 4 — ARCHITECTURE & REQUEST FLOW

```
Browser (landing / / cockpit)
  └─ src/proxy.ts  (route-class auth matrix, rate limiting, admin/* role gating, CSRF)
      └─ src/middleware.ts (verifyTokenEdge — shared fail-closed edge auth)
          └─ /api/sgtx/* | /api/v1/*  (1,958 route files)
              └─ require-governor (mutation routes, ~1,001 handlers)
                  └─ domain engines (src/lib/sgtx/* — ~250 module dirs / 265 files)
                      └─ Prisma 7 (driver adapter)
                          ├─ local SQLite  file:db/custom.db   (PoC source of truth)
                          ├─ Turso prod     libsql://sgtx-fortleem.aws-us-east-1.turso.io
                          └─ Neon replica   (PostgreSQL 18.7 analytics mirror)
                              └─ Loom hash chain + event spine (every mutation audited)
```

**Instrumentation boot sequence (src/instrumentation.ts):**
1. DB auto-hydrate (if sandbox wiped local DB → mirror authoritative Turso before serving traffic)
2. Schema guard (~50 ms in-process diff of all 503 models vs SQLite tables AND unique indexes)
3. (production runtime exits — lazy init)
4. Governor jurisdiction-cache pre-warm (so the 50 ms constitutional window never hits cold DB)
5. AIS mini-service auto-spawn (:3006, dev/preview only)
6. Brain OS full init (dev: registerAllCapabilities + orchestrator.initialize)

**Frontend surfaces:** `/` cinematic landing (12-portal launcher, command palette, Pro film, add-ons hub, roadmap) · `/login` (auth + 12 demo portal buttons) · `/home` cockpit shell · `/trades` (+ `/trades/new` 13-section wizard, `/trades/[ustn]` trade desk) · `/operations` (+ `/operations/seller`) · `/money` · `/trust` · `/network` · `/admin` · `/join` (registration) · `/verify` (+ `/verify/cert/[number]`) · error/too-many-requests/loading/not-found states.

---

## PART 5 — THE TWELVE PORTALS (master registry)

Registry: `src/lib/sgtx/portal-config.ts` — single source (PORTALS + PORTAL_MAP + ROLE_TO_PORTAL + PORTAL_BY_ROLE_CODE). Canonical shell nav: `canonical-navigation-registry.ts` (landing nav 8 items; cockpit nav 7 role-gated surfaces: Home/Trades/Operations/Money/Trust/Network/Admin; header controls; role-keyed quick actions). Workspace layer: `workspace-config.ts` — 6 canonical workspaces per portal (home/trades/ops/money/trust/admin, role-relabeled e.g. SHIP trades→"Cargo", LSP trades→"Jobs", CBR trades→"Clearance", FIN trades→"Portfolio", GOV trades→"Trade Monitor") + Expert Mode restoring the flat sidebar.

**Total: 12 portals · 247 tab surfaces** (buyer 48 · seller 38 · LSP 15 · SHIP 18 · LAB 8 · QC 8 · CBR 17 · Bank 21 · PFI 13 · GOV 36 · Admin 17 · MP 8).

### 5.1 Trader Portal — Buyer (`trader-buyer`) — 48 tabs
Role Importer · roleCode `TRADER_BUYER` · tenant TRD · demo GTID `SGTX-DE-TRD-001234-5B6C` · "Import · Inbound · Settlement" · Hybrid device, React Native companion.
**Overview:** Command Center.
**Trade:** New Trade Request · Active Trades · Drafts · History · Quote Review & Negotiation · Contract Signing · Shipments · Container Compliance · Milestone Tracking · Delivery Acceptance (POD) · Reefer Monitoring · Documents · Distressed Cargo · Routes Reference · Demurrage · Cold Chain · Negotiations · Purchase Orders · Proforma Invoices · Doc Compliance · Agri Traceability · eBL Rulebook.
**Finance:** Financing (Borrower) · Invoices & Payments · FX & Settlement · Customs Fees · Financing Auction · BPO Finality · Credit Insurance · Early Pay Market.
**Governance:** Disputes · Compliance · Audit Trail · Network (Contacts) · Trust Passport · Trust Network · Consensus Quorum · Carbon & ESG · Trade Readiness · Compliance Calendar · Fee Disputes · Tenant Lifecycle · Trust Quorum Lanes · Reputation.
**Admin:** Org Graph · GTID Chat · Company Admin.

### 5.2 Trader Portal — Seller (`trader-seller`) — 38 tabs
Role Exporter · `TRADER_SELLER` · TRD · `SGTX-EG-TRD-002139-7F3A` · "Export · Outbound · Pricing" · **dualMode: true** (only dual portal).
**Overview:** Command Center. **Trade:** Pending Requests · Quote & Packing · Contract & Addenda · Outbound Shipments · Container Compliance · Milestone Tracking · Documents · Distressed Cargo · Routes Reference · Lot Management · Packaging Plan · Demurrage · Cold Chain · Negotiations · Sales Orders · Proforma Invoices · Doc Compliance · Agri Traceability · eBL Rulebook. **Finance:** Financing (Borrower) · Invoices & SGTX Fee · FX & Settlement · Credit Insurance · Early Pay Market. **Governance:** Disputes · Compliance & KYB · Audit Trail · Network · Trade Readiness · Tenant Lifecycle · Trust Passport · Trust Network · Carbon & ESG · Reputation. **Admin:** Org Graph · GTID Chat · Company Admin.

### 5.3 LSP (`lsp`) — 15 tabs
Trucking & Forwarding · `LSP` · tenant LSP · `SGTX-EG-LSP-000120-4C7D` · "Pickup · Trucking · Milestones".
Command Center · Assignments · Dispatch Planner · Warehouse · Milestone Confirmation · Consensus Quorum · Logistics Addenda · **Rail** · Worldwide Routes · Fleet & Drivers · Road Corridor · Provider Performance · Invoices · Audit Trail · Trust Quorum Lanes. (No LAB/QC dashboards in LSP — role separation preserved.)

### 5.4 SHIP (`ship`) — 18 tabs
Ocean Carrier · `CARRIER` · SHIP · `SGTX-EG-SHP-000031-9E8F` · "Vessels · Containers · Release".
Command Center · Vessel Fleet · Container Release (CRA) · Booking Requests · Bill of Lading · Schedules & AIS · **AIS Live Tracking** · Carbon & ESG · Reefer Monitoring · DCSA Compliance · **Air Cargo** · **RoRo Cargo** · Worldwide Routes · Contract Rates · Carrier Performance · Invoices · Audit Trail · Agri Traceability.

### 5.5 LAB (`lab`) — 8 tabs
Food & Pesticide Testing · `LAB` · LAB · `SGTX-EG-LAB-000014-6F4D` · "Sampling · Analysis · Reports".
Command Center · Test Requests · Sampling Queue · Reports & Results · Certificates · Lab Performance · Invoices · Audit Trail.

### 5.6 QC (`qc`) — 8 tabs
Pre-shipment Inspection · `QC` · QC · `SGTX-EG-QC-000022-8A1C` · "Inspection · Defects · Pass/Fail".
Command Center · Inspection Schedule · Field Inspections · QC Reports · Re-inspections · QC Performance · Invoices · Audit Trail.

### 5.7 CBR — Customs Broker (`cbr`) — 17 tabs
Clearance & Certification · `CUSTOMS_BROKER` · CBR · `SGTX-EG-CBR-000009-5E7B` · "Nafeza · EUR.1 · SAD".
Command Center · **Declarations (Nafeza)** · **Certificates of Origin** · Trade Certificates · Clearance Status · Physical Document Jobs · **Customs Gateway** · Broker Credentials · Submission Monitoring · Broker Onboarding · Broker Performance · Fee Schedule · Fee Commitments · Additional Charges · Fee Disputes · Invoices · Audit Trail.

### 5.8 FIN — Bank (`bank`) — 21 tabs
Trade Finance · `BANK` · BANK · `SGTX-EG-BNK-000007-1F8D` · "Bids · Loans · DeFi · Settlement".
Command Center · Financing Opportunities · My Bids & Active Loans · Letters of Credit · DeFi Pools · RFQ Preferences · Financed Trades · Collateral Tracking · Milestone Monitor · Trade Documents · Collateral & Margin Calls · Fraud Radar · Consensus Quorum · FX & Settlement · Portfolio Compliance · Audit Trail · Financing Auction · BPO Finality · Early Pay Market · Doc Compliance · eBL Rulebook.

### 5.9 FIN — Private (`pfi`) — 13 tabs
Private Capital · `PRIVATE_FINANCIER` · PFI · `SGTX-EG-PFI-000011-3C2E` · "Bids · Loans · Portfolio".
Command Center · Financing Opportunities · My Bids & Active Loans · Financed Trades · Collateral Tracking · Milestone Monitor · Trade Documents · Financed Companies (borrowers directory) · RFQ Preferences · Portfolio Compliance · Audit Trail · Financing Auction · Early Pay Market.

### 5.10 GOV (`gov`) — 36 tabs
Customs · CBE · NFSA · `REGULATOR` · GOV · `SGTX-EG-GOV-000001-9A0B` · "Visibility · Revenue · Compliance". Document-like layout (TOC nav, serif headings) on the unified palette.
Command Center · National Trade Flow · Live Trade Monitor · Shipment Milestones · Document Verification · Dispute Oversight · Customs Assessment · FX & Settlement (CBE) · Food Safety (NFSA) · Integrations Health · Governor Decision · OPA Policies · Loom Verification · Jurisdiction Matrix · QES Layer (Egypt Trust) · Device Trust & Auth · Court Evidence · Compliance Screening · Suspicious Activity Reports (SAR/FIU) · Fraud Radar · USTN Master Object · Role Journey Maps · Audit Trail · Transport & Logistics · Financial Execution · Post-Trade Completion · Integration Control Center · Regulatory Change Center · Regulatory Snapshots · Production Readiness · GRiRE Engine · Force Majeure · Compliance Calendar · Saga Compensations · Agri Traceability · Reputation.

### 5.11 ADM — Platform Admin (`admin`) — 17 tabs
Platform Governance Authority · `PLATFORM_ADMIN` · ADM · `SGTX-ZZ-ADM-000001-A1B2` · "Sovereign · Governance · Audit".
Command Center · Metrics & Health · Incidents · Threat Findings · Fraud Radar · Multisig Approvals · Registration Queue · Add-on Library · Add-Ons Hub (9–28) · Competitor Benchmark · Customs Gateway Admin · Fee Dispute Admin · Integrations · SLA & Status · Governor Audit · Saga Compensations · Reputation. (The `/api/sgtx/admin/*` family is server-side role-gated to PLATFORM_ADMIN/ADMIN — verified 401/403/200 matrix.)

### 5.12 MP — Marketplace Partner (`marketplace-partner`) — 8 tabs
External Platform · API Integration · `MARKETPLACE_PARTNER` · MKT · `SGTX-ZZ-MKT-000001-C3D4` · "Leads · Webhooks · Revenue Share".
Command Center · Leads Management (attribution) · Webhook Management · Revenue Attribution · API Key Management · Sandbox · Agreement (Revenue Share) · Company Admin.

---

## PART 6 — THE CANONICAL END-TO-END WORKFLOW (workflow harmony)

### 6.1 The G0→G7 chain (`src/lib/sgtx/cross-portal-workflow.ts`)
11 chain steps (9 canonical gates + 2 optional inserts); `StepStatus = PENDING | ACTIVE | DONE | BLOCKED | SKIPPED`:

| # | Step | Gate | Owner portal | Completion event | Hands off to |
|---|---|---|---|---|---|
| 1 | Trade Request | G0 | trader-buyer | `TRADE_REQUESTED` | Seller |
| 2 | Seller Response | G1 | trader-seller | `TRADE_AGREED` | Buyer |
| 3 | Contract Lock | G2 | trader-buyer | `CONTRACT_LOCKED` | (G2B or) LSP |
| 4 | Financing Request *(optional)* | G2B | bank | `FINANCING_APPROVED` | LSP |
| 5 | Logistics & Booking | G3 | lsp (+ship booking/B-L) | `BOOKING_CONFIRMED` | Lab |
| 6 | Lab Testing *(optional)* | G4 | lab | `COMPLIANCE_APPROVED` | (QC or) CBR |
| 7 | Third-party QC Inspection *(optional)* | G4B | qc | `QC_INSPECTION_PASSED` | CBR |
| 8 | Customs Declaration | G4 | cbr (+gov review) | `CUSTOMS_FILED` | Ship |
| 9 | Physical Execution | G5 | ship | `VESSEL_DEPARTED` | CBR |
| 10 | Customs Clearance & Finance | G6 | cbr (+bank settlement) | `CUSTOMS_RELEASED` | Buyer |
| 11 | Delivery & Closure | G7 | trader-buyer (POD) | `TRADE_COMPLETED` | — COMPLETE |

Optional steps not applicable are **SKIPPED** via a hash-chained `${event}_SKIPPED` marker (DONE-equivalent). GOV owns no step (oversight of all).

### 6.2 Harmony mechanics (how the portals stay in step)
- **CrossPortalWorkflowBar** renders in WorkspaceShell on every portal below the Active Trade Context Bar: full chain G0→G7, status indicators (done/active/pending), responsible portal labeled per step, `X/9` progress badge.
- **"Your turn" badge** + specific action + Complete Step button when the portal holds the ball; **"Waiting: [Portal] · Next up: [action]"** otherwise.
- **Complete Step → handoff:** POST `/api/sgtx/workflow/advance` (action complete|skip) appends the TradeEvent to the event-spine chain and notifies the next portal ("Your step is ready") via Smart Inbox + notification center.
- **Advance gates** (domain pre-flight; errors→422, warnings→advisory, strictOnly honored in STRICT mode; fail-open so a gate bug never bricks the chain): G2B refuses if buyerFinancingRequired=false ("use skip") · G3 requires a SELECTED/ACCEPTED logistics quote, logistics footprint, broker assignment per Incoterm rules · G4 requires ≥1 CustomsDeclaration · G5 requires a confirmed DEPARTED-equivalent milestone.
- **Smart Inbox** (priority-queued work items), RealtimeNotifications, stuck-trade monitor (PENDING milestone >12h ladder 12/24/48h + HUMAN_MEDIATOR), saga compensations, next-actions engine, task center.
- **Only the ACTIVE step may run** (mandatory turn-taking); every mutation Governor-sealed; every step Loom-recorded.
- **Employee RBAC:** `useEmployeeAccess` + EmployeePortalAccess model filter which tabs each employee sees per portal.

### 6.3 Verified E2E (production Turso data)
9/9 canonical steps walked live with zero errors (see docs/CROSS_PORTAL_WORKFLOW.md + workflow-screenshots): TRADE_REQUESTED → TRADE_AGREED → CONTRACT_LOCKED → BOOKING_CONFIRMED → COMPLIANCE_APPROVED → CUSTOMS_FILED → VESSEL_DEPARTED → CUSTOMS_RELEASED → TRADE_COMPLETED.

---

## PART 7 — THE BUYER'S 13-SECTION TRADE WIZARD (v17 canonical order)

`src/app/trades/new/page.tsx` — "13-Section Canonical Order + 33 Validation Gates" (DO NOT REORDER). Draft auto-save 30s debounce (G1U30).

| # | Section | Captures |
|---|---|---|
| 1 | **Seller Selection** (GNN A2 sanctions pre-screen) | counterparty GTID (resolve → sanctions/kyb/trust/capacity), verified flags |
| 2 | **Incoterm + Commercial Foundation** | incoterm, currency, paymentTerms, paymentTiming, creditPeriod, settlementStructure (L/C, DC, bank transfer, open account), tolerance + **Buyer Financing Toggle** (data-sovereign: never shared with counterparties — G1U29) |
| 3 | **Transport Mode & Equipment** | mode (OCEAN/AIR/RAIL/TRUCK/RORO/MULTIMODAL) BEFORE containers; equipmentType; transitTimeDays; SEA-only incoterm warnings |
| 4 | **Container/Unit & Commodity Config** | 1–50 units, commodity + HS (4,479-code catalog), gradeSpec, quantity/weights, packaging, partialShipment, transshipment, cold chain (temp range, shelf life), **Acceptance Criteria Matrix** (temperature/humidity/weightTolerance/qualityGrade) |
| 5 | **Lab Test Requirements** | mandatory/recommended/optional sets (10-test catalog, priced); mandatory locked for perishables |
| 6 | **QC Inspection Request** | type (PRE_SHIPMENT/DURING_LOADING/DESTINATION/INDEPENDENT/NONE), geography-aware provider coverage + fee range |
| 7 | **AI Container/Unit Advisor** | advisory-only container optimization (never blocks) |
| 8 | **Documentation Requirements** | trigger-driven doc set (Shipment/Settlement/Customs/Financing triggers per HS/destination/mode) |
| 9 | **Insurance Requirements** | required/type (ALL_RISK/FPA/WA/TLO)/coverage% (110 default) + CIF/CIP obligation flags |
| 10 | **Delivery Window & Special Instructions** | earliest/preferred/latest/required dates; special handling; instructions ≤2000 chars |
| 11 | **Trade Criticality** | Routine/Priority/Critical with deterministic AI suggestion + override reason ≥20 chars |
| 12 | **Feasibility Check** | runs the 33-gate validation (client + mirrored server-side); v18 fee-estimate card (advisory) |
| 13 | **Trade Brief & Submit** | origin/destination country+port, target price, marketplace attribution (72h dispute window ack) → submit |

**The 33 Phase-1 gates (G1U1–G1U33):** seller sanctions/KYB tier, incoterm validity, settlement/payment/FX/mode/equipment checks, container bounds, HS validity, weights, acceptance matrix, lab locking/pricing, QC coverage, AI advisory run, documentation triggers, insurance-if-CIF/CIP, window ordering vs transit, value within seller capacity, financing data-sovereignty, draft freshness, field completeness, readiness ≥70, attribution ack. CRITICAL gates block submit; WARNING gates surface only.
**Completeness map (CCL-004):** 12 categories (commercial, seller, product, quantity, acceptanceCriteria, transport, destination, documentation, insurance, settlement, specialInstructions, shipmentSchedule) → READY | READY_WITH_OPTIONAL | INCOMPLETE | CONDITIONALLY_READY | BLOCKED. Buyer Priority Profile: 6 axes × 3 weights (explanation-only).
**Birth of a trade:** Governor `trade.initiate` pre-decision → synchronous compliance screening → `PENDING_SELLER_RESPONSE` status + temporary USTN → genesis `TRADE_CREATED` event → Smart Inbox item to seller (priority 75) → GOV fan-out (REGULATORY_OVERSIGHT) → auto-created QC/Lab requests if opted in. USTN minted canonical at contract lock.

---

## PART 8 — THE SELLER'S RESPONSE WORKFLOW (8 steps)

1. **Receive & Review** (Smart Inbox pending requests) → 2. **Loading Origin** → 3. **EXW Price Lock** → 4. **Packing & Containerisation** (Lot Management, Multi-Pack Calculator, Packaging Plan; non-uniform stacking) → 5. **Logistics Orchestration — Modes A/B/C** (A seller-entered known cost; B directed/anonymous RFQ to LSPs; C direct SHIP request; combinable per trade; bundle view) → 6. **Alternative Ports** → 7. **Multi-Shipment Response** (per-shipment lock + per-shipment 1.5% fee; mod rules ≥20 chars on unlocked shipments) → 8. **SGTX Fee Calculation** (fee card; FeeLock escrow pending).
Seller deltas (CCL-005): lifecycle stage derivation (QUOTE_BUILDING → … → SETTLED), quote viability (VIABLE/CONDITIONAL/BLOCKED across 7 categories), buyer-change impact (RECALCULATED/INVALIDATED/REQUOTE_REQUIRED/…), contract readiness (12-item checklist with deep links), Seller Control Tower (prioritized cards + actions, execution mode panel).

---

## PART 9 — LOGISTICS & TRANSPORT (mode-complete)

- **Mode A/B/C normalized quote system** (CCL-001): 11 Prisma models (LogisticsQuote + versions + surcharges + assumptions + capacity + bookings + service commitments + drift events + fallback plans + route feasibility + provider eligibility); 12-state quote lifecycle with expiry cron; capacity distinct from price (PENDING→AVAILABLE→HELD→CONFIRMED→LOST); drift detection (6 types, never auto-rewrites); fallback plans (PRIMARY→BACKUP→EMERGENCY, seller+Governor activation only); hidden-cost engine (15 surcharge types: known/conditional/excluded + maxExposure); route feasibility (pickup→loading→cutoff→sailing→transit→customs→inspection→arrival→delivery→deadline→buffer → FEASIBLE/CONDITIONALLY_FEASIBLE/NOT_FEASIBLE); cost certainty + margin-at-risk (seller-only advisory); logistics truth layer (WHO/WHAT/WHEN/PRICE/VALIDITY/ASSUMPTIONS/…/FINAL_INVOICE).
- **Mode feasibility engine** (§9): 10 modes (ROAD, OCEAN_FCL, OCEAN_LCL, AIR, RAIL, RORO, FERRY, BARGE, MULTIMODAL_COMBINATION + PARCEL_COURIER); verdicts FEASIBLE/CONDITIONAL/NOT_FEASIBLE per mode + overall NO_FEASIBLE_MODE; 9 rule families (geography/landlocked, weight bands & DG classes, temperature, time budget, capability, cost-advisory, customs permits, incoterm); persisted ModeFeasibilityAssessment rows.
- **Equipment taxonomy** (§13): 38 canonical equipment types (containers, chassis 20/40/45, curtainsider/box-trailer, rail wagons, ULDs, vessel classes) + cargo→equipment matcher.
- **Driver/vehicle qualification** (§12): licence expiry/visa/DG cert/medical/rest-hours (EU 561/2006-style)/PTI reefer gates + payment-assurance; additive pre-gates inside dispatch authorization.
- **Stuffing operations** (§14): FACTORY/WAREHOUSE/CFS/CY/DIRECT/DESTINATION_TERMINAL; pallet-vs-container trucking separation; empty-pickup depot workflow linked to EIR engine; lifecycle PLANNED→…→GATED_IN with seal enforcement.
- **Shipment change control** (§11): 9 triggers × 8 reassessment domains (authority/pricing/credit/insurance/customs/permits/ETA/provider-acceptance) REQUIRED/ADVISORY matrix, MATERIAL/MINOR severity + requote rules, chain COMPLETE→auto APPROVED_EXECUTABLE.
- **Road exception playbooks** (§16): 17 scenarios (ROAD_BREAKDOWN … ROAD_DRIVER_UNREACHABLE with welfare ladder 30m/2h/6h), each with protective action/owner/authority/ETA guidance/cost/authorization/resolution evidence.
- **RoRo engine**: vessel schedules + bookings + capacity checks (see Part 10); **Rail** (CIM/SMGS; Article 54 tab); **Air cargo** (IATA ONE Record adapters, chargeable weight; Articles 47–52 tabs); **Road corridor** (jurisdiction adapter, fleet, dispatch authorization, corridor legs); **Multimodal chain builder** (through-quote); **Worldwide routes** (13,448 lanes with daily ±3% drift learning); **EIR** (equipment interchange receipts), **VGM**, **loading windows**, **dangerous goods** (IMDG aggregation), **demurrage**, **cold chain + reefer telemetry/power tracking**, **dwell time**, **transport orders/transport graph**, **warehouse**, **dispatch consolidation**, **logistics SLA**, **carrier APIs + EDIFACT**.

---

## PART 10 — THE EGYPT↔EU CORRIDOR NETWORK (v2 — this session's completed extension)

### 10.1 The 12 corridors (TradeCorridor registry — all GOVERNMENT_VERIFIED / OPERATIONAL)

| # | Code | Mode | Route | Transit |
|---|---|---|---|---|
| 1 | EGY-ITA-RORO-001 | RoRo | Damietta → Trieste | 6 d |
| 2 | EGY-KSA-RORO-001 | RoRo | Safaga → Jeddah | 3 d |
| 3 | EGY-UAE-RORO-001 | RoRo | Damietta → Jebel Ali | 5 d |
| 4 | EGY-NLD-CTNR-001 | CTNR | Alexandria/Damietta/Port Said → Rotterdam/Amsterdam | 12 d |
| 5 | EGY-GBR-CTNR-001 | CTNR | → Felixstowe/Southampton/London Gateway | 11 d |
| 6 | EGY-ITA-CTNR-001 | CTNR | → Genoa/Livorno/Trieste | 5 d |
| 7 | EGY-DEU-CTNR-001 | CTNR | → Hamburg/Bremerhaven | 14 d |
| 8 | EGY-POL-CTNR-001 | CTNR | → Gdańsk | 15 d |
| 9 | EGY-GRC-CTNR-001 | CTNR | → Piraeus (shortest EU lane) | 3 d |
| 10 | EGY-GRC-RORO-001 | RoRo | Alexandria → Piraeus | 3 d |
| 11 | EGY-FRA-CTNR-001 | CTNR | → Marseille Fos/Le Havre | 6 d |
| 12 | EGY-ESP-CTNR-001 | CTNR | → Valencia/Algeciras/Barcelona | 5 d |

**Per-corridor trade-lane passports** (TradeLanePassport): common incoterms (FOB…DDP), typical cargo (fresh produce, reefer, vehicles, textiles, industrial, frozen fruit), capabilities, required certificates (COO, EUR.1, HEALTH_CERT, PACKING_LIST, INVOICE, PHYTOSANITARY + ENS_ICS2 for EU lanes, GVMS_GMR for GB, SFDA_FOOD_CERT/HALAL for KSA, CBAM_REPORT for DE/PL/FR/ES), finance eligibility + insurance availability, passport confidence 0.90–0.95, loomHash.
**Port digital twins:** 27 ports (EG×5, IT×3, SA×3, AE×2, NL×2, GB×3, DE×2, PL×1, GR×1, FR×2, ES×3) with capacities, congestion levels, operating hours, customs/phyto facilities, corridor mappings. **Compliance gates:** 30 rows (ENS_ICS2 / PHYTOSANITARY / EUR.1 / GVMS_GMR / SFDA / HALAL / UAE declaration — per corridor × authority). **Government nodes:** 29 (customs authorities, port authorities, SFDA, NVWA, APHA, JKI, PIORiN, Benaki, DGAL, SGSAN, GOEIC…). **Corridor analytics:** 24 rows (12 corridors × 2026-Q1/Q2: volume, GMV, OTP, document delay rate, clearance hours, congestion hours, financing demand — e.g. GRC-CTNR 2,420 units / $52.0M GMV / OTP 0.95).
**RoRo vessel schedules (9, live-seeded):** MV Alexandria Star, MV Damietta Express, MV Levante (ITA); MV Safaga Trader, MV Jeddah Bridge (KSA); MV Gulf Clipper, MV Khalifa Cruiser (UAE); MV Aegean Star, MV Piraeus Voyager (GRC) — with IMO, operator, trailer/vehicle/reefer capacity, LOA/beam/ramp limits, ETD/ETA, booking status.
**Runtime engines:** getCorridorPassport · getCorridorEligibility (A1+A2 scoring 0–100, advisory note, never a ranking) · getCorridorComplianceGates. **Seeding:** `POST /api/sgtx/corridor/seed` (idempotent upsert — 12/12/27/30/29/24 verified this session).

### 10.2 Jurisdiction fabric (10 sovereign rows — ACTIVE)
EG (anchor: Nafeza/CAPQ/PPA/EOS/GOEIC, ports EGALX/EGDAM/EGPSD/EGSAF/EGTWF, ACI + SCZone + CBE circular 485/2022) · **EU customs territory** (DG TAXUD, EFSA, CEN, ICS2/CBAM/EUR.1 special regimes, UCC 952/2013) · NL (Douane AGS, NVWA, Art. 23 VAT) · GB (post-Brexit standalone — HMRC CDS+GVMS, APHA, UKCA, UK-Egypt AA) · IT (AdM AIDA/AES, USMAF SANESCO, D.Lgs. 174/2004) · **DE** (Bundeszollverwaltung ATLAS, BZSt 19% VAT, BMEL/JKI, BAFA, EUDR) · **PL** (KAS Celina/e-Cło, PIORiN, 23% VAT deferral) · **GR** (AADE ICIS NET, Benaki Institute, 24% VAT) · **FR** (DGDDI DELTA, DGAL, AFNOR, 20% ATVA) · **ES** (AEAT SIA/AES, SGSAN, UNE, 21% IVA).

### 10.3 Country activations (CountryActivationWorkflow — 20-step lifecycle)
**ACTIVATED 20/20:** SA + **NL, GB, IT, DE, PL, GR, FR, ES** (workflowIds CAW-20260101-00010…00017; each with full 20-step history, Loom hash, honest BYOC note: per-broker production credentials remain Bring-Your-Own-Credential per tenant via the Governor — ADAPTER_READY, not fake-connected). **EG anchor: IN_PROGRESS 9/20.**

### 10.4 Corridor readiness & jurisdiction packs (v19)
- **Jurisdiction packs:** versioned, signed pack registry; lifecycle JP-0…JP-5; effective-dated; 10 pack modules (§27.2: legal/identity/customs/e-invoicing/banking/sanctions/data-protection/regulatory/localisation/disputes); Class A gate 2-of-3 multisig (`SIMULATED_CLASS_A`); pack-factory versioning.
- **Corridor readiness gate:** 14 verbatim evidence items; activation refused until 14/14 evidenced (CR-GATE 1–3 smoke-verified).
- **Trade pack pinning (AS-21):** TradePackPin immutable per USTN — pack v2 activation never re-resolves a trade pinned to v1.
- **Adapter classes A/B/C (AS-20):** unavailable adapter fails closed with plain language; `verifyCustomsPathForCorridor("ZZ","YY")` → fail-closed no-customs-path.

### 10.5 GRiRE + duty & doc intelligence
- **GRiRE engine:** 20 country regulatory profiles (bond factors, AEO, free time, language, currency, conformity confidence), HS tariff rates with 6→4-digit degradation, cold-chain requirements, FTA preferences, required documents, full regulatory report + discovery pipeline (Brain cron hook). Product-corridor matrix: EG→{DE, FR, NL, IT, PL, GR, ES, SA, AE, GB} frozen-fruit lanes + 15 worldwide reference lanes (VN→DE/US, CN→DE/US, TR→DE/AE, BR→US, IN→AE, TH→US, ZA/KE/MA→DE, AR/AU→CN) with fallback chain family→generic→GRiRE→baseline.
- **Tariff engine:** EG→EU (Association Agreement) 0%, EG→GB (UK-Egypt AA) 0%, EG→SA/AE (GAFTA) 0%; MFN fallback EU 4.2% / GB 4.0 / EG 5.5 / SA-AE 5.0 / US 3.4; VAT DE 19 / NL 21 / IT 22 / PL 23 / GR 24 / FR 20 / ES 21 / GB 20 / EG 14 / SA 15 / AE 5; anti-dumping reference table; live MFN via WITS.
- **Country doc rules:** EU template for DE/FR/NL/IT/PL/GR/ES (invoice, packing list, B/L, **ENS ICS2**; conditional EUR.1, **CBAM** (definitive 2026), **EUDR DDS** (Dec 2025), CE/DoC, REACH SVHC; sanctioned-goods prohibitions) · GB standalone (SS_GB_ENS, GVMS_GMR, CDS, EUR1_UK, UKCA, postponed VAT) · EG export (Arabic invoice, COO, **ACID pre-loading**, GOEIC, e-invoice ETA, FX repatriation ≤180d CBE 194/2020) · US (ISF 10+2, ACE, FDA) · CN (GACC, CCC) · GCC (FASAH/Dubai Trade, Halal, AR.1, CET 5%) · JP/AU/TR/BR/IN/KE/GH/MA.
- **Logistics intelligence country steps (15 jurisdictions):** EG export (5 steps: ACID → CargoX filing → SAD export → inspection → VGM gate-in) + import (3); per-country import chains DE (ENS→ATLAS MRN 19%→release), NL (AGS 21% Art.23), IT (ENS→AIDA 22% spedizioniere→USMAF→EUR.1), PL (Celina 23%→PIORiN→Baltic), GR (ICIS 24%→Benaki), FR (DELTA 20%→DGAL), ES (SIA 21%→SGSAN), SA (SABER→FASAH 15%), AE (MERSAE 5%+5%), TR (BİLESİM 20%), US (ISF→ACE 7501), GB (ENS→GVMS→CDS UKGT), CN (Single Window 13%). Plus mode-compatibility-per-incoterm, broker selection rules (chooser+payer+separation), 16-field LSP booking package builder, quote gating per incoterm.

---

## PART 11 — CUSTOMS GATEWAY & GOVERNMENT INTEGRATION

- **14-country adapter registry** (`customs-gateway/adapters/`): Egypt (ACI/Nafeza + CargoX docs + ETA e-invoice + CBE FX + GOEIC + one-click close + Egypt Trust QES), EU gateway with **member-state registry** (NL AGS, IT AIDA/AES, FR DELTA, GR ICIS NET, PL Celina/e-Cło, ES SIA/AES, DE ATLAS + germany-import-adapter CORE_READY), UK CDS/GVMS, US ACE/ISF, Brazil, India, Singapore, Australia, Chile, Colombia, South Korea. Adapter classes A/B/C with honest readiness labels; status normalization; declaration versioning + lifecycle; hold management; broker routing + BYOC credentials + onboarding; webhook security; retry engine; NATS subjects; reconciliation.
- **Fee engine:** customs fee integrity/visibility/loom + fee-dispute subsystem (evidence, risk-controls, AI assist) + fee observability + demo environment.
- **Egypt government stack (PoC, fail-closed by design):** Nafeza single window simulation, CargoX document transfer contract, ACID workflow, idempotency journal, adapter auth, ACID validation, integration-mode (SIMULATED/LIVE), oneclick USTN closure, operation journal, SAR/FIU filing, gov sandbox.
- **QES layer:** hybrid QES (Egypt Trust/Misr simulated + Ed25519 fallback) — signature assurance matrix per pack; below-minimum rejected with plain language (GI-06).
- **Jurisdiction packs + corridor readiness** (see 10.4). **Regulatory change center** + snapshots + simulation. **Single window** + multi-agency. **Gov gateway + government-gateway + standards-gateway.**

---

## PART 12 — TRADE FINANCE & MONEY FLOW (non-custodial)

- **Settlement router** — country payment profiles, transport-modes, finance approval matrix; PSP split (SGTX fee leg vs bank legs); **FeeLock** escrow (SGTX never holds trade funds); payment responsibility matrix per Incoterm; retry/fallback/reconciliation; deferred payments + escalation + late fees + expiry crons; payment SLA/health; multiship payments; milestone payments; trade-memory payment; BPO finality; direct-bank-settlement gateway; bank-settlement gateway; payment orchestration + manifest; **payment evidence engine** (5-level confidence, MATCH/PARTIAL/OVER/UNDER/WRONG_PAYER matching); **trade cost engine** (SGTX fee + customs duty via GRiRE + logistics + reefer power + THC + port charges — each obligation with recipientClass + Incoterm-driven payer + calculation method); obligations graph; financial exposure engine.
- **Financing:** directed + anonymous RFQ broadcast (tenant opt-out honored), financier preference filtering, co-financing (sum ≤ requested), financing auction + bids, early-pay market, credit insurance, credit agreements, LC engine + back-to-back LC + LC matching + documentary matching, trade-finance instruments + documents, financing preclearance workflow, distressed cargo financing, payment guarantee, **bank mandates (GI-04 tiers 1–5 — tier 4 local real-time/open-banking API, tier 5 licensed payment partner; REJECTED_PAYER_MANDATE dispatch gate AS-22)**, currency risk + FX controls, DeFi pools (only where jurisdiction allows).
- **Bank portal oversight:** collateral & margin calls, fraud radar, portfolio compliance, milestone monitor, financed-trades directory, borrowers directory.

---

## PART 13 — DOCUMENTS, TRUST & ESG

- **Document generators:** commercial invoice, packing list, SAD, certificate of origin (+ EUR.1 panel), proforma, shipper's declaration, transport documents, PDF/A-3, QR verification (verify/cert/[number]), documentary matching, document consistency engine, doc-compliance (LC/customs doc types), document friction reducer, evidence packages (+ quality) — 26 sealed evidence categories.
- **eBL / TradeTrust:** read-only TrustVC verifier mini-service (:3005), transferable-record envelope policy, eBL rulebook portal tabs, EBL custody records.
- **DCSA compliance** screen; EDIFACT (CUSDEC/CUSCAR); carrier APIs; ONE Record (air).
- **Carbon footprint (SGTX-CARBON-2.0, ISO 14067):** transport factors per mode (OCEAN 0.026 / RAIL 0.030 / TRUCK 0.078 / AIR 0.752 kgCO₂e/t-km across s1+s2+s3; scope2 ×1.15 cold-chain uplift), **lane distance map** (EG→GR 900 km shortest … EG→PL 2900, EG→GB 3500, EG→NL/FR 3200, EG→DE 2900, EG→ES 3000, EG→IT 2500, EG→SA 1800, EG→AE 2800, EG→US 8500, EG→JP 9500), ±15% confidence, **separate CBAM production emissions** (EU Reg 2023/956 Annex I defaults; 27-country EU list; CBAM XML generator). ESG portal tabs on buyer/seller/ship. EUDR handled in doc-rules (explicitly out of carbon scope).
- **Agri traceability** (lot registry, trace events), halal, organic (eco), permits/licences, controlled goods, SPS/TBT engines, certificates engine, valuation, classification (HS), origin engine, FTA rules, legal references.

---

## PART 14 — BRAIN OS & THE AI LADDER

- **Brain OS orchestrator** (auto-init on cold boot via instrumentation): module registry, event bus, constitutional gate, rate limiter, schemas. **Capabilities:** trade-readiness, workflow-orchestration, market-intelligence, compliance, dispute-risk, dynamic-pricing, distressed-cargo, worldwide-routes orchestrator, web-fallback. **Learning:** learning loop (feedback records persisted — survives cold starts), RL layer, federated learning, GNN, causal inference, knowledge base, dataset collector, shadow pipeline, validation gate, fine-tuning exporter + job manager, worldwide-routes learner (13,448 routes ±3% daily drift, observations persisted). **Self-healing:** circuit breaker, retry policy, health monitor. **Observability:** tracing, structured logging, metrics (Prometheus), health. **Daily cron** (`/api/sgtx/brain-os/daily`): 8 sequential steps — brain-init → free-integrations-sync → worldwide-routes-drift → shipping-schedules → UN/LOCODE round-robin (5 countries/day) → worldwide macro indicators → quote expiry → Loom chain audit → BrainDailyRun row.
- **AI ladder (authority classes):** A1 explain/extract · A2 analyze/summarize · A3 identify/flag · A4 operational automation (infra only) · A5 autonomous execution — **permanently prohibited**. AI providers: z-ai-web-dev-sdk (zai-compat) + HuggingFace + Gemini + Groq via provider-router with deterministic web-fallback chain; consensus vote; brain prescreen; portal intelligence; RECOMMENDATIONS.ts explicitly bounded (no recommendations anywhere).
- **AI features in production surfaces:** HS-code detector (+ 4,479-code DB), container advisor (advisory-only), criticality suggestion (deterministic, override requires ≥20-char reason), fee-dispute AI assist, defi-risk summary (governor-gated), freight/customs pricing estimation, transit-time estimation, vessel tracking (AIS), perishable-requirements, workflow validation, trade-readiness capability.

---

## PART 15 — ADD-ON CATALOG (28 — hub in Admin "Add-Ons Hub 9–28")

**Foundation, built-in (1–7):** GNN Risk Engine (A2/A3) · Federated Learning (A2) · Causal Inference (A1) · Self-Healing Infrastructure (A4) · Automated Penetration Testing (A4) · Post-Quantum Cryptography (A4) · Expanded ZK Proofs (A4).
**Specified (8–24, 26, 28):** Customs Bond & Guarantee (P0) · Demurrage & Detention (P0) · Broker Liability & Insurance (P0) · Customs Valuation Intelligence (P1) · Cold Chain Quality Management (P1) · Inspection Agency Accreditation (P1) · Currency Risk Management (P1) · Government API Sandbox (P1) · FTA Preference Management (P1) · Piracy & Security Risk Engine (P1) · Trade Compliance Calendar (P1) · Cargo Insurance Integration (P2) · Trade Finance Documentation (P2) · Back-to-Back LC Management (P2) · Force Majeure Handling (P2) · Shipper's Declaration & Export Docs (P2) · Port & Terminal Integration (P2) · Demurrage Dispute Resolution (P3) · **GRiRE Engine (28, Foundation)**.
**Optional (25):** Payment Guarantee Confirmation. **Reserved (27).** Each add-on carries AI-authority class, icon, purpose — no add-on may rank/recommend.

---

## PART 16 — DATA MODEL & DATABASES (currently in use)

### 16.1 Prisma schema (503 models) — `prisma/schema.prisma` (SQLite dialect)
Domains covered: identity (Tenant, Employee, EmployeePortalAccess, GtidSequence…), trade (Trade, TradeEvent, TradeStageLog, drafts, negotiations, contracts/addenda), logistics (11 quote models + transport orders + shipments + EIR + stuffing + change control…), customs (declarations, gateway, fee engine), compliance, finance/payments (evidence, obligations, settlement…), corridors (TradeCorridor, TradeLanePassport, PortDigitalTwin, CorridorComplianceGate, GovernmentNode, CorridorAnalytics, CorridorActivation, RoRoVesselSchedule, RoadCorridor/Leg), jurisdiction (fabric, packs, readiness, activations), brain (LearningFeedbackRecord, WorldwideRouteObservation, BrainDailyRun), reference (HsCode ×4,479, PackConfiguration…), governance (Loom, OpaPolicy, multisig, saga), marketplace, analytics. Guard table `_sgtx_integrity` (schema-declared so db push never drops it).

### 16.2 The three databases (all live and consistent)

| Database | Engine | Role | Current verified state |
|---|---|---|---|
| **Local SQLite** `db/custom.db` | SQLite via libsql adapter | **PoC source of truth** (dev writes) | 504 tables (503 models + guard), 52 tenants, 4,479 HS codes, 12 corridors, 10 fabric, 10 activations, integrity OK (this session re-aligned: db:push additive 496→503 + corridor/fabric/activation/RoRo/HS seeds) |
| **Turso production** `libsql://sgtx-fortleem.aws-us-east-1.turso.io` | libsql (AWS us-east-1) | Production canonical (read-verified; additive writes only under release discipline) | 503 tables / 55 tenants (synced 2026-11-23); auth enforced (401 unauthenticated); `SGTX_SEED_TARGET=turso` mode ready for the v2 corridor seed |
| **Neon replica** | PostgreSQL 18.7 serverless (`@neondatabase/serverless` + pg) | Analytics mirror (direct SQL) | 419 tables / 55 tenants; neon-sync-analytics.ts (idempotent, pre-filtered inserts); PostgREST needs console-issued JWT (direct-SQL delivered instead) |

### 16.3 Data protection system
- **db-push-guard** — refuses destructive pushes (model-set diff vs HEAD; the 2026-11-11 incident root-cause fix).
- **schema-guard** — boot-time + ensure-time diff of all models vs tables AND unique indexes (loud warnings; 503/503 OK).
- **db-integrity-guard** — high-water row-count manifest stored inside the DB + `db/backups/integrity-manifest.json`; missing tables / below-high-water counts ⇒ forensic loss report + archived shrunken DB + exit 2 (blocks silent restores). Drill-verified.
- **ensure-db.sh + dev-watchdog.sh** — restore chain runs the guard before any restore; watchdog restarts run the full ensure chain; periodic refresh bounds silent-loss windows.
- **restore-indexes-from-turso.ts** — read-only Turso → local CREATE INDEX (1,511/1,1 verified after the index-stripping incident; schema-guard now also watches unique indexes).
- **Backups:** git-committed `db/backups/safety-snapshot.db` + `backup-db.sh` patrol + `turso-backup.ts` (remote full dump with FK-deferred load) + durable copies at `~/.config/sgtx-backups/`.
- **Credential persistence:** durable vault outside the repo (`~/.sgtx-credentials.env` / `~/.config/sgtx-credentials.env`, chmod 600) + git-tracked `scripts/restore-env.sh` (auto-bootstrap on every `bun run dev` via `predev`: 7 third-party credentials + 9 SGTX secrets; `git fetch` ff-only). `.env` gitignored; CERT-32 secrets scan clean.

---

## PART 17 — CLOUD & DEPLOYMENT (currently in use)

| Asset | Value |
|---|---|
| **Production host** | Vercel — project `sgtx` → **https://sgtx.vercel.app** (HTTP 200; `/api/sgtx/health` → healthy / 496+ tables / 55 tenants / 12 portals; auto-deploy on every push to main; Deployment Protection active with operator bypass token) |
| **Source control** | GitHub — canonical repo **`SGTX-PILOT/SGTX`** (public; Dependabot 0 open alerts after CVE-2025-53605 fix; pre-push guard) |
| **Vercel crons (15)** | payment/late-fees (02:00) · payment/deferred-expiry (6h) · governor/audit-cron (hourly) · sandbox/reset (Sun 03:00) · tri/cron (01:00) · readiness/cron (04:00) · trade-memory/cron (06:00) · documents/expiry-check (05:30) · gov/certificates/expiry-check (05:00) · brain/cron (3h) · eu-pesticides/sync (07:00) · codex-pesticides/sync (08:00) · regional-pesticides/sync (09:00) · nowlun/sync (6h) · brain-os/learn (4h) |
| **Sandbox/dev** | `bun run dev` :3000 (Turbopack; dev log → /tmp/sgtx-dev.log via root-cause fix for the Fast-Refresh reload loop; project-root dev.log symlinked) |
| **Containerization** | Dockerfile (standalone output) for the app; Dockerfile + k8s manifest for sgtx-brain-rs |
| **Background services** | mini-services/ais-stream (:3006, live) · mini-services/tradetrust-verifier (:3005) · sgtx-brain-rs (Rust, cargo-tested, deploy pending) |
| **Event jobs** | Inngest (signkey configured; cloud delivery needs public URL — local path preserved) |
| **Error tracking** | Sentry (edge + client + server configs) |

**Integration inventory (live-capable, free/open sources):** AISStream.io (vessels) · WTO Tariff Download Facility · IMF SDMX · World Bank indicators (249 countries) · UN/LOCODE round-robin · Searates port congestion · UN sanctions + OFAC SDN + EU sanctions syncs · EU/Codex/regional pesticide MRLs · ePhyto · UN COMTRADE · WITS · GDELT · FRED · Nowlun · AgMarket · epiPHYTO · GCC FASAH · UK CDS reference · US ACE reference · China customs reference · restcountries · postal/bank data · open registry · Didit KYB (stub) · Mapbox geo · vessel-finder. All with 24h caches + heuristic fallbacks; licensed-source register is the production workstream (CAR-01).

---

## PART 18 — SECURITY POSTURE (verified)

- **Edge auth fail-closed:** production secrets unset ⇒ reject (no dev fallback); middleware + routes share one verifyTokenEdge (no divergence); refresh-token path hardened; CryptoKey verify-only usage.
- **Demo login discipline:** dev/preview only (404 in production unless SGTX_ENABLE_DEMO_LOGIN); demo-scope JWTs mutation-blocked; rate-limited 5/min/IP; DEMO_LOGIN audit events.
- **Tenant isolation:** assert-tenant-access on queries; cross-tenant golden-flow tests; honest CERT-8 design note (body-supplied tenantGtid) documented.
- **Admin family:** `/api/sgtx/admin/*` gated server-side to PLATFORM_ADMIN/ADMIN (unauth 401 / buyer 403 / admin 200 verified).
- **CSRF double-submit on mutations; per-route-class rate limiting; idempotency middleware; webhook signature verification.**
- **Secrets:** vault outside repo, .env gitignored, secrets-scan clean, CERT-32 fixed (no embedded Turso JWT), no hardcoded backdoor passwords.
- **CVE hygiene:** Dependabot cleared (rust-protobuf 2.28→3.7.2 via prometheus 0.14 + 10 latent scaffold defects fixed; cargo test 72/72).
- **Accessibility:** WCAG 2.2 AA partial (screen-reader heading concatenation fixed across landing; further passes scoped).

---

## PART 19 — WHAT WE MODIFIED (consolidated modification log)

**CCL ledger (docs/blueprint/CHANGE-CONTROL-LEDGER.md):** CCL-001 logistics Mode A/B/C (11 models, 18 routes, 5 governor actions) · CCL-002 secrets & deployment · CCL-003 Brain activation + worldwide integrations (3 models, AIS URL fix, cron consolidation, WTO/IMF/WorldBank/Searates/UN-LOCODE) · CCL-005 seller deltas (viability/change-impact/readiness/lifecycle/control tower + ranking-cosmetics removed) · CCL-009 money-flow separation + trade cost + payment evidence + multi-modal (283 models era).

**Major cycles since v19 (worklog-verified):**
1. **v19 delta implementation** — jurisdiction packs, corridor readiness 14-evidence gate, adapter classes, bank tiers 4/5, signature assurance, AS-20/21/22, 28/28 acceptance suite, fixture repair.
2. **Session 9–12 + LOG-BASELINE P0/P1/P2** — party identity, custody, EIR, gate events + dedup, transport orders, warehouse, logistics SLA, 9-state exceptions, telex, POD, spot fees, credit agreements, party standing, release states, taxonomy, named-place + the final 6 engines (mode-feasibility §9, equipment-taxonomy §13, driver-qualification §12, stuffing §14, shipment-change-control §11, road playbooks §16) — 503 models.
3. **2026-11-18 innovation cycles** — N1–N10 engine tabs (trust-quorum lanes, BPO finality, saga, doc compliance, early pay, agri traceability, reputation, financing auction, credit insurance, eBL rulebook).
4. **2026-11-21 cycles** — index restoration root-cause fix (1,511/1,511) + schema-guard index watching; e2e reactivation (12/12 golden flows rewritten to the 13-section wizard, mobile-aware); admin-family role gating; Neon replica revival; AIS auto-spawn; Turso/Neon/AIS/Vercel certification.
5. **2026-11-22 sessions** — credentials vault + restore-env predev (permanent); theme unification (regulator-mode palette stripped — gov portal same unified palette); 10-table db sync + 371 index restore.
6. **2026-11-23 session** — LOG-BASELINE residuals implemented; Turso prod 503 tables; production verification (MFA-20261123-00001 persisted to Turso); turso-backup; 3 commits pushed; Vercel cb3cf181 READY.
7. **EG↔EU corridor extension (v2, this continuation):** 12-corridor registry (8 EU container + GR dual CTNR+RoRo + 3 legacy RoRo), DE/PL/GR/FR/ES sovereign fabric rows + EU customs-territory parent, 8 country activations (20/20 BYOC-honest), member-state adapter activations (DE/FR/GR/PL/ES), GRiRE EG→XX lanes + doc rules + carbon lane map, wizard origin/dest country lists, logistics-intelligence import steps for all 8 + TR/US/CN references. **This session: local DB re-aligned (504 tables) + all seeds re-applied + browser-verified golden path.**

**Current runtime verification (2026-11-24, this session):** dev server :3000 HTTP 200 · landing renders with 0 console/page errors · demo-login → LSP dashboard ("Delta Freight & Forwarding", live data) · `/api/sgtx/corridor/list` → 12 corridors · corridor registry 12/12 passports, 27 ports, 30 gates, 29 gov nodes, 24 analytics, 9 vessel schedules, 4,479 HS codes, 10 fabric rows, 10 activations · schema 503/503 + guard table.

---

## PART 20 — KNOWN RESIDUALS & HONEST LABELS

1. **Git/cloud sync of the corridor v2 + P0-engine wave:** the working tree (139 modified/untracked files incl. seed-eg-eu-corridors.ts and the new engine routes) is **not yet committed/pushed** in this session; Vercel auto-deploys on next push. **Turso prod v2 seed** (fabric + activations + 12-corridor registry, `SGTX_SEED_TARGET=turso`) and the snapshot refresh remain the closing release actions (carry-over from the interrupted corridor session; credentials are vault-restored on next `bun run dev`).
2. **12 Phase-2 Governor gates** (G2U1–G2U16, G2U22–23) specified but not implemented; no Phase-4 gate file; fee-bound references differ across surfaces (runtime fixed 1.5%).
3. **Workspace coverage:** ~42 of the 247 portal tabs (the N1–N10 innovation tabs) not yet mapped into the 6-workspace consolidation (fall back to home workspace; `assertFullCoverage` gap).
4. **Data nits:** RoRo vessel-schedule port codes (EGDMT/EGSGF) vs corridor seeds (EGDAM/EGSAF) mismatch; `/api/sgtx/corridor/seed` response message still lists only the 3 legacy corridors (seeded counts are correct).
5. **Platform-level:** Vercel Deployment Protection (operator bypass token — not an outage) · Inngest cloud needs public URL · Neon PostgREST needs console-issued JWT (direct-SQL replica delivered) · CERT-8 tenant-isolation design note documented · C4/C5 conformance (ISO 27001/SOC 2, legal opinions) are production/organizational items outside v1.1.1 · licensed data sources (CAR-01) pending.
6. **Authorization scope:** all real government/bank integrations stay **fail-closed** under v1.1.1 (PREPARATION AND CONTROLLED PROOF OF CONCEPT — NOT PRODUCTION-AUTHORIZED). Simulated adapters are honestly labelled (SIMULATED/ADAPTER_READY/BYOC) — never faked as live.

---

## PART 21 — APPENDICES

### A. API surface (1,958 route files)
`/api/sgtx/*` 1,851 + `/api/v1/*` 104 + root 3. Largest domains: finance 86 · compliance 67 · transport 57 · regulatory 56 · completion 56 · government 53 · customs-gateway 51 · payment 50 · integrations 43 · ai 38 · constitutional 34 · financing 30 · air 30 · logistics 28 · execution 28 · road 27 · tcn 25 · gov 23 · readiness 22 · packing 20 · disputes 20 · settlement 19 · marketplace 19 · distressed 15 · transport-orders 14 · governor 14 · trade-request 13 · engines 13 · ustn 12 · onboarding 12 · global-trade 12 · admin 12 · roro 11 · release 11 · platform 11 · mobile 11 · contract 11 · brain-os 11 · workflow 10 · trade-memory 10. `/api/v1` singles: workflow/{settlement,service-provider,seller,physical-execution,negotiation,finance,cfr,buyer} · auth/{sso,passkey,demo-login,login} · verify/{ustn,loom,token} · ustn/{track,format,[ustn]} · financing/pre-clearance · packing/[id] · trade/draft · dispute/expert · gtid/resolve · contract/sign · signature/qes/request · governor/decision · reference/consolidated.

### B. Engine inventory (~250 domain modules under src/lib/sgtx)
Governor (gates ×18 files + rego ×8) · customs-gateway (adapters ×14 + fee/dispute/hold/broker/reconciliation ×20) · compliance (~45 incl. sanctions/pesticides/ICS2/EUDR/CBAM/UCP600/WTO/IMF/COMTRADE/WITS/GDELT/FRED) · logistics (quotes, RFQ, direct negotiation, manual cost, SLA, warehouse, EIR, VGM, DG, loading, reefer, demurrage, dwell, stuffing, equipment, driver, change control, mode feasibility, exceptions ×17 playbooks) · finance/payments (~30: LC, BPO, evidence, obligations, FeeLock, PSP, deferred, late fees, milestones, auctions, early pay, credit insurance, FX) · corridors (corridor, fabric, packs, readiness, activations, road-corridor, RoRo, tcn, worldwide routes) · documents (generators, carbon, consistency, matching, friction, evidence packages, TradeTrust) · brain-os (orchestrator, capabilities ×10, learning ×12, self-healing, observability, adapters, PQC) · identity/ustn (GTID, KYB, onboarding, passkey/SSO) · workflow (buyer/seller/finance/negotiation/physical/pre-loading/customs-milestones/advance-gates) · state-vector + event-spine · jurisdiction · trade-cost · analytics · monitoring · security · mobile · voice · i18n/RTL.

### C. Glossary (short)
**GTID** tenant ID · **USTN** universal trade number · **Governor** AI gatekeeper (OPA+WASM) · **Loom** hash-chained audit trail · **CFR** Critical Financing Request · **FeeLock** fee escrow · **GRiRE** General Regulatory Intelligence & Rules Engine · **TCN** Trade Corridor Network · **CRA** Container Release Authorisation · **EIR** Equipment Interchange Receipt · **VGM** Verified Gross Mass · **ENS/ICS2** EU entry summary declaration · **ACID** Egypt advance cargo info · **BYOC** Bring Your Own Credential · **PoC source of truth** = local SQLite under v1.1.1.

### D. Reproduction commands
```bash
bun run dev                                   # boot (predev auto-restores env + DB)
bun run scripts/seed-eg-eu-corridors.ts       # fabric + activations (local)
SGTX_SEED_TARGET=turso bun run scripts/seed-eg-eu-corridors.ts   # → Turso prod
curl -X POST localhost:3000/api/sgtx/corridor/seed       # 12-corridor registry
curl "localhost:3000/api/sgtx/tcn/vessel-schedules?seed=true" -H auth # RoRo schedules
bun run scripts/seed-hs-codes.ts              # 4,479 HS codes
bun run lint && bun run test && bun run test:e2e
```

---

*End of SGTX Blueprint v20.0 — FULL MASTER. Change requests against this document must be recorded as CCL-011+ in docs/blueprint/CHANGE-CONTROL-LEDGER.md and bump the version.*
