# SGTX Innovation Roadmap — Consensus Research Cycle
**Date:** 2026-11-18 · **Author:** COO/CTO/PM office · **Status:** Cycle 1 executed (5 recommendations implemented + verified)

---

## 1. Executive Summary

This cycle ran an out-of-the-box **consensus research protocol**: four independent research
agents investigated the platform from different angles, their findings were cross-scored, and
the consensus-backed recommendations were implemented and browser-verified in the same cycle.

**Headline finding:** SGTX's biggest performance lever is NOT another backend engine — the
platform already has 200+ engine modules. The binding constraints are (a) **7+ "dark assets"**
(fully-built engines with zero UI consumers), (b) **no cross-portal agreement protocol** (every
milestone advanced unilaterally — exactly what a 12-portal consensus platform must not do), and
(c) **5 of 6 registered cron jobs were stub no-ops**.

**Implemented this cycle (all verified end-to-end):**
1. **Cross-Portal Consensus Quorum** — k-of-n milestone signoff protocol (R2's #1 recommendation)
2. **Trade Fraud Radar** — deterministic TBML graph analytics (R2's #4 + R1's hottest bank-side AI)
3. **Trust Network** — lights up three dark trust engines (flywheel + party-standing + TRI leaderboard)
4. **ESG Carbon Ledger** — persists + surfaces the SGTX-CARBON-2.0 model (dark asset)
5. **AIS Live Tracking** — SHIP-portal consumer for the idle :3006 mini-service + 5 real Inngest
   cron jobs + TRADE_CREATED spine genesis wiring

---

## 2. Methodology — the consensus algorithm

Four parallel research agents (Task IDs R1–R4):

| Agent | Mandate | Mode |
|---|---|---|
| R1 | Competitive landscape: komgo, ICE CargoDocs, Bolero, Mitigram, VAKT, Flexport, project44, C2FO, Taulia, Aon, CargoX/Nafeza + failure post-mortems (TradeLens, Contour, we.trade, Marco Polo) | 18 web searches |
| R2 | Consensus & multi-party mechanisms: quorum k-of-n, saga/event-sourcing, DVP/BPO finality, graph fraud detection, EigenTrust, mechanism design, threshold sigs, BFT, federated identity/learning | 14 web searches |
| R3 | AI boosts: IDP, LLM copilots, TBML detection, credit scoring, predictive ETA, price oracles, carbon accounting, GNNs | **CORRUPTED OUTPUT — honestly noted; substituted by principal synthesis + R1 AI-trend findings** |
| R4 | Codebase gap map: inventory of every engine/UI consumer pairing, dark assets, half-built wiring, Inngest stubs | Deep read-only exploration |

**Scoring:** each candidate was rated Impact × Feasibility × Moat × Portal-coverage ×
Consensus-across-agents (items independently recommended by multiple agents scored higher).
Recommendations that duplicate existing modules were eliminated (R4's inventory is the guard
against the platform's known failure mode: building engine #201 while engine #198 stays dark).

---

## 3. Research Findings (condensed)

### R1 — Competitive landscape
- **Top consensus features across leaders:** eBL under legal rulebooks (DSUA/MLETR); multi-bank
  financing connectivity; AI document checking (HSBC "Smart Checking" is going proprietary);
  real-time visibility; standards-body alignment (every dead platform lacked it); embedded
  finance at point of transaction; shared KYC; corridor customs gateways; ESG-in-trade.
- **Under-supplied gaps SGTX could own:** (1) per-shipment embedded credit insurance with
  cargo-state-aware underwriting (nobody prices insurance off live QC/customs state — SGTX has
  the data), (2) cargo-state-aware multi-bank financing auction (Mitigram = pricing RFQ only),
  (3) first-mile agri traceability as a service for MENA→EU corridors, (4) digital trade
  confirmations + benchmark price integration beyond oil, (5) SME open-account corridor product
  with dynamic discounting.
- **Failure lessons:** TradeLens died of governance (non-neutrality), Contour died of consortium
  economics + LC-only value, we.trade died of bank-channel distribution. SGTX implications:
  stay portal-neutral, per-transaction value pricing, direct-to-trader distribution,
  API-first/cheap-to-integrate, revenue diversification beyond the LC engine.
- **2025-26 trends:** eBL crossing the chasm (51% adoption; DCSA 100% by 2030; MLETR law in
  13 jurisdictions), agentic AI in trade ops, tokenized/local-currency settlement rails.

### R2 — Consensus mechanisms (ranked for SGTX)
1. **Quorum k-of-n approval — 9/10** (AWS/Snowflake MPA production patterns) → **IMPLEMENTED**
2. **Saga + event sourcing — 9/10** (SGTX already event-sources; compensating actions = roadmap)
3. **BPO/DVP conditional settlement finality — 8/10** (data-match → irrevocable payment; roadmap)
4. **Graph fraud detection — 8/10** (single-DB event graph is SGTX's unfair advantage) → **IMPLEMENTED**
5. **EigenTrust-lite reputation — 7/10** (feeds trust-weighted quorum; roadmap)
- **Rejected with reasoning:** BFT/PBFT (2/10 — one DB already provides total ordering; the
  entire Contour/TradeLens graveyard shows consortia died of governance, not cryptography),
  threshold signatures (4/10 — eBL platforms run on title registries + rulebooks, not multisig),
  federated learning (3/10 — single financier portal today; SGTX as future cross-bank host).
- **Novel modeling intersections:** trust-weighted quorum thresholds (high-trust dyads =
  1-of-2 fast lane, low-trust = full k-of-n + QC corroboration); reputation-adjusted credit
  limits + escrow splits; auction-based LSP matching with fraud-scored bidding eligibility.

### R4 — Codebase ground truth (the constraint map)
- **Dark assets (built, tested, zero UI consumers):** trust-flywheel (7-layer moat engine),
  party-standing (11-state machine), TRI calculator, connector-risk, ShipmentRiskAssessment
  (⚠️ Math.random-based scoring), carbon-footprint (response-only), SAR FIU filing history,
  AIS mini-service, `/api/sgtx/ais/*`.
- **Stub infrastructure:** 5 of 6 Inngest cron jobs returned `ok:true` with zero work;
  TRADE_CREATED never appended (spine started mid-trade).
- **Governance guardrail:** z-ai-web-dev-sdk was deliberately removed ("session-7"); the AI
  layer is a 5-provider consensus chain — this cycle respected that decision (no SDK re-add).

---

## 4. Implemented This Cycle (verification-backed)

### 4.1 Cross-Portal Consensus Quorum (the flagship)
- **Engine:** `src/lib/sgtx/quorum-consensus/` — QuorumSignoff ledger (Prisma), role buckets
  (LOGISTICS = LSP|SHIP|CBR, FINANCE = BANK|PFI), policies for DELIVERED/CUSTOMS_CLEARED/
  CONTAINER_LOADED/SETTLEMENT:STAGE1/STAGE2/FINAL. ADVISORY mode default; BINDING mode via
  PlatformFeatureToggle `quorum_consensus` `{binding:true}` (409-gate before state writes).
- **Wiring:** milestone/confirm + settlement/approve auto-record signoffs; every signoff
  appends `QUORUM_SIGNOFF_RECORDED` to the hash-chained CanonicalEvent spine (new event type).
  Historical Milestone rows count as *implied* signoffs (real history, zero seeding).
- **API:** `/api/sgtx/consensus` (GET network/trade state; POST manual counterparty signoff).
- **UI:** "Consensus Quorum" tab on buyer/LSP/bank portals (policies, 30d stats, per-trade
  drill-down, "Sign as counterparty" action).
- **Verified live:** full protocol exercise — LSP confirmed the 6-milestone chain on a real
  trade → DELIVERED showed `1/2 unilateral` → buyer signed from the panel → `2/2 met`,
  consensus strength 33% → 67%; 7 spine events recorded; VLM-verified on bank + LSP portals.

### 4.2 Trade Fraud Radar (deterministic TBML graph analytics)
- **Engine:** `src/lib/sgtx/fraud-graph/` — CIRCULAR_TRADE (2- and 3-cycles in buyer→seller
  graph), DUAL_INVOICE (≤2% near-duplicates between same payer/payee), VALUE_MISMATCH
  (≥50% invoice-vs-declared deviation), PHANTOM_CORROBORATION (departed shipments with zero
  customs+QC corroboration), VELOCITY_ANOMALY (buyer trade-creation velocity vs network mean).
  **Zero randomness** (replaces the Math.random ShipmentRiskAssessment defect flagged by R4).
  Scans persist to FraudRadarScan/FraudRadarFinding.
- **API/UI:** `/api/sgtx/fraud-radar`; "Fraud Radar" tab on gov/bank/admin portals.
- **Verified live:** scan over 22 trades / 52 tenants → risk score 10 with 1 MEDIUM finding —
  which correctly flagged the very trade advanced without customs corroboration during
  protocol testing (the detector caught the test action); VLM-verified on all three portals.

### 4.3 Trust Network (dark-asset light-up)
- **API:** `/api/sgtx/trust-network?gtid=` — aggregates getFlywheelStatus() +
  assessPartyStanding() (11-state machine) + TRI passport leaderboard.
- **UI:** "Trust Network" tab on buyer/seller portals.
- **Verified live:** 6 real TRI passports generated via the existing engine (scores 476–573);
  leaderboard renders ranked; the buyer tenant's real invoice history surfaced state
  `SUSPENDED` with service-hold TRUE — exactly the honest data the panel exists to show.

### 4.4 ESG Carbon Ledger (dark-asset light-up)
- **Engine:** `src/lib/sgtx/esg/` — persists per-trade results of the canonical SGTX-CARBON-2.0
  model (ISO 14083/GLEC-aligned transport factors + CBAM embedded emissions, EU Reg 2023/956
  Annex I) into CarbonLedgerEntry; network aggregates + mode breakdown.
- **API/UI:** `/api/sgtx/esg` (GET aggregates; POST compute one/all); "Carbon & ESG" tab on
  buyer/seller/ship portals.
- **Verified live:** 3 computable trades persisted (10,894 kg transport CO2e); VLM-verified on
  buyer/seller/ship.

### 4.5 AIS Live Tracking (idle asset → live surface)
- **UI:** "AIS Live Tracking" tab on SHIP portal — polls `/api/sgtx/ais/vessels` every 15s;
  honest offline state with restart instructions when the :3006 mini-service is unreachable.
- **Status:** mini-service process is alive; the `wss://stream.aisstream.io` connection
  requires an `AISSTREAM_API_KEY` (not in `.env` — **user decision needed**, see §6).
  VLM-verified rendering with stream-status card.

### 4.6 Infrastructure honesty fixes (audit-carryover)
- **Inngest:** all 5 stub crons now execute real work via direct lib imports (runLateFeeCron,
  runDeferredExpiryCron, detectStuckTrades, syncAllNowlunData, auditFullLoomChain).
- **Spine genesis:** trade-request now appends TRADE_CREATED (idempotent, pre-mint USTN +
  trade-id lineage; 2 pre-existing events predate this wiring).
- **Schema:** +4 models (QuorumSignoff, CarbonLedgerEntry, FraudRadarScan, FraudRadarFinding),
  481 → 486, mirrored to the Postgres DDL schema, guard-verified push.

**Verification evidence:** `bun run lint` clean; dev.log error-free; API batteries 200;
agent-browser tab-by-tab sweeps across 7 portals with VLM confirmation on 9 screenshots
(`/tmp/sgtx-audit/screenshots/` — ephemeral).

---

## 5. Consensus-Ranked Backlog (next cycles)

| # | Recommendation | Score | Why now / dependency |
|---|---|---|---|
| N1 | **Trust-weighted quorum thresholds** (R2 intersection idea) | 9.2 | Builds directly on today's quorum ledger + party-standing; high-trust dyads get a 1-of-2 fast lane, low-trust gets full k-of-n + QC corroboration |
| N2 | **Cargo-state-aware financing auction** (R1 gap #2) | 9.0 | Banks+PFIs bid on RFQs priced off verified QC/lab/customs state; FinancingBid/FinancingRfqLog models already exist; Mitigram-validated category |
| N3 | **BPO/DVP conditional settlement finality** (R2 #3) | 8.7 | Milestone-vector data-match → irrevocable payment obligation with finality cut-off; extends today's settlement quorum |
| N4 | **Saga compensating actions on the event spine** (R2 #2) | 8.5 | customs-rejected → auto rollback freight-ready + financier notify; spine + event-spine handlers already in place |
| N5 | **Embedded per-shipment credit insurance** (R1 gap #1) | 8.3 | No incumbent prices TCI off live cargo state; SGTX's QC/customs/trust data is the moat; insurer portal slot exists (12th portal type) |
| N6 | **AI document compliance checker** (R1 consensus feature #3) | 8.2 | HSBC is building proprietary — SGTX's 5-provider consensus chain + document generator can close the gap for SMEs |
| N7 | **Dynamic discounting / early-pay marketplace** (C2FO/Taulia gap) | 7.8 | Working-capital product on the existing invoice/settlement rails |
| N8 | **First-mile agri traceability** (R1 gap #3) | 7.5 | Farm-plot → eBL → LC → settlement chain for Egypt→EU agri; pairs with GtidChat/eBL custody |
| N9 | **MLETR/DSUA rulebook mapping for eBL custody** | 7.4 | Legal-layer certification as eBL adoption crosses the chasm (13 MLETR jurisdictions) |
| N10 | **EigenTrust-lite reputation propagation** | 7.2 | Post-trade portal ratings → trust vector parameterizing quorum/credit/auction eligibility |
| L1 | Digital trade confirmations + benchmark price feeds (VAKT-beyond-oil) | 6.9 | Needs price feed integration decision |
| L2 | Tokenized-deposit settlement simulation mode | 6.5 | Watch Standard Chartered/HSBC interbank rails; simulation only until legal review |
| L3 | Freight capacity sealed-bid auctions (Vickrey) with fraud-scored eligibility | 6.4 | After N2 + Fraud Radar maturity |
| L4 | Federated learning host for cross-bank fraud models | 5.5 | Only after multiple financier portals onboard |
| L5 | PortalContent.tsx modularization (8,300→12,400 LOC monolith) | 5.0 | Engineering health; per-tab code-splitting via lazy-portals pattern |
| L6 | Wire remaining event-spine domains (trade-request statuses, quote/submit, financing/sign, distressed/declare, lab/qc/customs-declaration, payments) | 4.8 | Continuation of REC-1 from the 2026-11-17 audit |

**Explicitly rejected (with reasoning):** blockchain/BFT infrastructure (governance killed
every consortium that tried it — SGTX's single-DB + legal accountability is the winning
pattern); threshold-signature multisig for eBL (registry + rulebook model is what Bolero/
komgo/ICE actually run); re-adding z-ai-web-dev-sdk (deliberate session-7 architecture
decision — the 5-provider consensus chain is the platform's AI layer).

---

## 6. Honest Limitations & User Decisions Needed

1. **AIS live feed:** mini-service is running but the WebSocket needs an
   `AISSTREAM_API_KEY` (free tier available at aisstream.io) to go LIVE. Without it the SHIP
   portal shows the honest reconnecting state. → *Provide the key to activate live vessel
   positions.*
2. **Vercel (HTTP 402):** billing suspension is the standing external blocker — pay the
   invoice OR migrate the prod domain to the Caddy-fronted bare-metal `bun .next/standalone`
   path. → *Business decision.*
3. **Neon Postgres REST analytics replica:** needs an API key generated from
   console.neon.tech (the PostgREST bearer JWT). → *Console action when ready.*
4. **Turso prod sync of the 4 new models:** local SQLite pushed (486 models); the Turso prod
   database needs the same schema push + backfill when the next prod sync cycle runs.
5. **TRI passport generation in this cycle was real-engine test data** (6 demo tenants) —
   production passports derive from live trade history via the existing TRI cron.
6. **R3's corrupted output** was not silently replaced: consensus ranking for AI features
   leans on R1's trend research + R4's inventory + principal synthesis, and AI-feature
   recommendations carry correspondingly lower confidence until a re-run.

---

## 7. Cycle 2 (2026-11-18, later) — "implement all recommended": EXECUTED

User directive: implement all consensus-ranked recommendations with the newly provided
credentials (AIS key, Turso token, Neon, Inngest, Vercel, GitHub PAT).

**Implemented this cycle (commit `16ba166a`):**

| # | Feature | Status | Evidence |
|---|---|---|---|
| N1 | Trust-weighted quorum lanes | ✅ engine+API+UI | 3 lanes verified on real dyads (FAST 62→1-of-2 pooling; LOW 38→+QC corroboration); buyer/LSP/bank tabs |
| N2 | Cargo-state-aware financing auction | ✅ | FQA-20261118-001: state-adjust −30bps from REAL QC+lab+customs state; 2 real financier bids; composite awarding; fraud-scored eligibility (403 on CRITICAL finding) |
| N3 | BPO/DVP settlement finality | ✅ | BPO-001: vector snapshot → evaluate (honest 0.2 MISMATCHED) → 5 real signoffs → MATCHED 1.0 → OBLIGATED → PAID; 409s on invalid transitions; SIMULATION-labeled |
| N4 | Saga compensating actions | ✅ | 3 sagas with REAL state mutations: shipments IN_TRANSIT→DEPARTED (rollback), PFI inbox notify, spine append; idempotent re-runs (SKIPPED) |
| N5 | Embedded per-shipment TCI | ✅ | 7 quotes across 4 bands from real cargo+trust state; UNINSURABLE on service-hold parties (correct — real signal) |
| N6 | AI doc compliance checker | ✅ | 13→22 persisted checks; REAL findings (0.50% INV deviation, overdue service invoices, UPLOADED-not-VERIFIED BL); consensus adjudication wired but skipped (no AI keys in sandbox — honest) |
| N7 | Early-pay marketplace | ✅ | EPD offers on REAL invoices; TRI-priced curve (+3%/+6% premiums); settle mutated paidAmountUsd 0→104542.97→PAID |
| N8 | First-mile agri traceability | ✅ | 2 chains on real agri trades (anchor=real shipment etd); evidence PLATFORM refs (SHIP:/DOC-BL:/DECL:); 21 MENA→EU trades mapped |
| N9 | MLETR/DSUA rulebook mapping | ✅ | 15 jurisdictions + 8-row provision map; custody SIMULATION chain OPEN→TRANSFER→SURRENDER with per-event citations; eBL gate stays BLOCKED (labeled) |
| N10 | EigenTrust-lite reputation | ✅ | 9 votes on 3 real settled trades → deterministic propagation (convergence 0.092@10 iters → 0.0003@50); negative-edge pair correctly drains to 0 |
| L6 | Event-spine domain wiring | ✅ | 9 v1 domains append canonical events; §18 idempotency bug FIXED (findUnique→findFirst); hash chain INDEPENDENTLY re-verified |

**AIS LIVE FEED (the §6.1 user decision — resolved):** operator-provided key verified;
**protocol bug root-caused** (old `Apikey`/`ShipMmsis` fields silently ignored — correct
schema is `APIKey`+`BoundingBoxes`+`FiltersShipMMSI`); mini-service rewritten as an
**always-on corridor radar** (4 DE↔EG boxes) — **~500–2000 live vessels cached, SHIP
portal shows real vessel names/positions, VLM-verified.**

**External integrations (this cycle):**
- **Turso prod:** schema 490→496 tables (additive, zero destructive); full data sync
  (3 passes + surgical backfill of FK-blocked legacy tables — tenants 55, quotations
  1164/1164, financing chain, documents 12/12, disputes+arbitration).
- **Neon Postgres analytics replica:** schema pushed (405→419 tables) + 219 feature
  rows + tenant/trade context via `scripts/neon-sync-analytics.ts` (additive).
- **Inngest:** signkey-prod configured; 5 real crons verified (`real:true`); cloud
  delivery requires a public URL (sandbox-local execution path remains).
- **GitHub:** pushed `16ba166a` to SGTX-PILOT/SGTX main (secrets-scan clean).
- **Vercel:** token verified working (project read access); deployment creation
  **BLOCKED at account level** — "Team exceeded our fair use limits" (the standing
  blocker; unchanged from §6.2 — business decision required).

**Incident + fix (root-caused):** `.env` Turso vars briefly flipped the dev server to
the production DB (split-brain). Fixed by moving Turso credentials out of `.env`
entirely (CLI-only usage) — the CERT-32 dev-isolation policy now holds by construction.

**Cycle 2 backlog (next):** N-level items still open — BPO disbursement rails, saga
registry expansion, MEDIUM/LOW insurance bands unexercised by demo data, doc-compliance
consensus adjudication (needs AI keys), agri Lot-registry integration, reputation
vector persistence (currently in-process), Vercel billing resolution.

Cycle 2 executed 2026-11-18. 10 parallel engine subagents + 2 wiring subagents + UI
sweep; lint clean; browser-verified across 8 portals (29 new tabs, zero console
errors); Turso/Neon/GitHub synced; Vercel honestly blocked.

---

*Cycle executed 2026-11-18. Research corpus: 32+ web searches across R1/R2, deep codebase
mapping across R4, implemented on commit chain following `cdf6194a`, lint-clean,
dev.log-clean, browser-verified.*
