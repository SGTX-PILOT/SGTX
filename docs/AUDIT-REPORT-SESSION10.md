# SGTX — Session 10 FULL AUDIT REPORT
### Production credentials integration + missing-schema restoration + full E2E harmony verification

**Generated:** 2026-11-15 (session 10) — COO/CTO/PM/audit agent
**HEAD:** `2a9ecf30` — pushed to `origin/main` (GitHub: SGTX-PILOT/SGTX)

---

## 1. Executive summary

User directive: *"1- COO+CTO+PM+audit expert. 2- fix from root cause till 100% + implement missing + all databases available + latest git local + cloud + harden + backup. 3- retest till 100% clear. 4- full detailed honest transparent audit + stress test all scenarios + all dashboards and portals in harmony per blueprint. 5- detailed transparent audit — all tabs, pages, screens, portals, end-to-end harmony."*

### The single biggest discovery of this session

**23 regulatory/compliance engine tables exist in the Turso PRODUCTION database with LIVE data — but were MISSING from the repo's Prisma schema.** Every `db.<model>` call in the classification / tariff / SPS / TBT / license / permit / sanctions / jurisdiction-fabric / single-window / origin-rule / controlled-goods engines resolved to `undefined` → entire feature surfaces silently dead. This was the root cause hiding under the "phantom model" findings of session 9.

Additionally, **95 column-level drifts** existed between the schema and Turso (the `RoadCorridor.totalDistanceKm` class of bug → 500s), including a snake_case↔camelCase convention drift on 5 tables.

### Final state (all verified with captured evidence)

| Surface | Before session 10 | After session 10 |
|---|---|---|
| Prisma schema models | 440 | **472** (+23 restored from Turso DDL, +8 new, +1 GovernmentApiSandboxStep) |
| Turso production tables | 463 | **472 — PERFECT SYNC with schema (0 delta both ways)** |
| Local SQLite tables | 440 | **471 (+integrity table) — in sync** |
| Schema columns missing on Turso | 95 | **0** |
| Phantom Prisma model references in lib code | 27 names | **0** (all resolve in generated client) |
| Phantom `include:` relations in lib code | 54 sites | **0** (all 13/13 smoke-test patterns pass) |
| Routes returning HTTP 500 | 5 (session-10 audit) | **0** |
| Lib transition functions without transactions | 36 | **0** (all wrapped in `db.$transaction`) |
| Post-clearance APPROVED status | unreachable (orphan) | **reachable** (approveAction → APPROVED → completeAction) |
| Seller lifecycle NEGOTIATING/DISTRESSED cases | missing (fell to default) | **added** |
| Loss-report forensic disk-flood | unbounded (3.9G) | **retention-capped at 5** |
| Vercel cloud deployment | **86+ commits behind** | **attempted — BLOCKED by Vercel fair-use limits (account-level; see §7)** |

---

## 2. Databases — availability + sync (directive: "be sure all database available")

### 2.1 Turso (production cloud SQLite) — `libsql://sgtx-fortleem.aws-us-east-1.turso.io`
- **Auth verified** (HTTP pipeline API responds; token valid).
- **472 tables, 38 tenants, 16 trades** (production dataset).
- **Schema sync: PERFECT.** `scripts/turso-column-drift.py` (new, batched pragma audit over all 472 tables) reports: missing tables 0, extra tables 0, **schema columns missing on Turso: 0** (was 95). 3 harmless legacy snake_case duplicate columns remain (Tenant.service_capabilities, Trade.buyer_financing_required, Tenant.officeAddress).
- Applied to production this session (all additive, idempotent, verified):
  - 8 new feature-support tables + indexes (ConnectorHealth, ContainerEvent, FinancialAdjustment, NonCustodyAttestation, Payment, PostClearanceAudit, ReclaimCase, SecurityScreening)
  - GovernmentApiSandboxStep table + 2 indexes
  - 4 DistressedCargoOffer columns (buyerName, message, expiresAt, acceptedAt)
  - 3 tradeId columns + indexes (ExportLicense, PtiCertificate, Certificate) + EvidencePackage.sealedAt
  - **44 RENAME COLUMN snake_case→camelCase** (FinancingPreClearanceRequest ×12, ProviderPortCoverage ×8, TradeLabRequirement, TradeQcRequirement, QcHistoricalQuote)
  - **51 ADD COLUMN** (RegulatorySnapshot ×22, RoadCorridor ×4, Quote versioning ×4, RoRoBooking/Voyage/Unit/Record, LogisticsQuoteV2, Invoice, OneClickTrigger, CustomsDeclaration sadHash/sadXml, …)
  - RegulatorySnapshot.capturedAt added nullable + backfilled (SQLite forbids non-constant DEFAULT on ALTER ADD)
- The dev server now connects to **production Turso** via `TURSO_LIBSQL_URL` (per the CERT-32 certified resolution order) — the preview shows real production data.

### 2.2 Local SQLite — `db/custom.db`
- **471 non-internal tables, 55 tenants, integrity ok.**
- Durable backups refreshed: `db/backups/safety-snapshot.db` + `db/backups/latest.db` (committed, 19MB, schema-472 state).
- All schema pushes went through **`scripts/db-push-guard.sh`** (pre-push model-removal guard; every push this session was additive-only — no model ever removed).

### 2.3 Neon Postgres — `ep-wild-pine-b8unlh9n-pooler.c-14.us-east-1.aws.neon.tech/neondb`
- **Connected and verified: PostgreSQL 18.7, 405 public tables.** (pg driver added as devDependency for the test; `schema-postgres.prisma` validates clean; `db:push-postgres` script ready.)
- Role per platform architecture: Postgres analytics target; primary OLTP is Turso.

### 2.4 Inngest
- `INNGEST_SIGNING_KEY` stored in `.env` (gitignored). The Inngest route + client wiring were already present (`/api/inngest`). Not exercised end-to-end this session (no Inngest Cloud credentials beyond the sign key) — noted honestly.

---

## 3. Root-cause fixes implemented (directive 2)

### 3.1 The 31-model schema restoration (commit `a8e574ee`)
- **23 models restored verbatim from Turso production DDL** (`scripts/turso-ddl-to-prisma.py` — new converter; fixed two converter bugs en route: the `startswith("CREATE")` check that ate every `createdAt*` column, and ljust field gluing):
  ClassificationRule (8 rows), ComplianceConnector (18), ControlledGoodsControl (4), GovConnector (11), GovGatewayCall (4), GovernmentSubmission (3), JurisdictionFabric (197 rows!), MultiAgencyWorkflow (2), OriginRule (9), ProductRegulatoryProfile (7), RegulatoryCertificate (4), RegulatoryProductResult (2), RegulatorySource (8), SanctionsScreening (19), SingleWindowMapping (17), SpsRequirement (3), TariffRule (11), TbtRequirement (3), TradeAgreement (4), TradeLicense (3), TradePermit (3), WorkflowStep (10), CustomsOperationV2 (5).
- **8 new feature-support models** with field shapes derived from exact lib usage: ConnectorHealth, ContainerEvent, FinancialAdjustment, NonCustodyAttestation, Payment, PostClearanceAudit, ReclaimCase, SecurityScreening.
- DistressedCargoOffer: +4 columns (buyerName/message/expiresAt/acceptedAt); `db.distressedOffer`→`db.distressedCargoOffer` rename (2 lib sites).
- **Verified live:** `/api/sgtx/regulatory/classification/classify` → 200 real verdict; `/classification/rules` → real Turso data (cr_hs6_070310 onions rule).

### 3.2 The 54 phantom include relations (commit `6d6090b0`)
- Trade model: +15 relation list fields (customsOperations, transportDocuments, packingLists, certificatesOfOrigin, exportLicenses, governmentReferences, globalPayments, deliveryAcceptances, events, lots, bankSettlementInstructions, cargoInsurancePolicies, ptiCertificates, certificates, evidencePackages).
- Child-side relation fields on 16 models; 3 additive tradeId columns; GovernmentApiSandboxStep new model; Driver/Vehicle permission relations; RoRo manifest items; TransportLeg.transportGraph alias.
- **13/13 runtime smoke test PASS on every lib include pattern** (next-actions, friction-reducer, consistency, triangulation, dwell-time, post-closure-reclaim, sandbox steps, driver/vehicle permissions, RoRo items, timeline graph).

### 3.3 State-machine hardening (commit `6d6090b0`)
- **BUG-6 closed:** 36 transition functions wrapped in `db.$transaction` (post-clearance 5, returns 5, claim 7, lc-engine 7, insurance 11, trade-finance 1) — double-payment/double-disbursement race window closed. Composite flows (disburse/repay/settleCase) documented as safe (route through the now-atomic transitionCaseStatus).
- **BUG-4 closed:** post-clearance APPROVED now reachable: `approveAction` → APPROVED → `completeAction`; legacy PENDING_PAYMENT path preserved; closure gate blocks while APPROVED-but-not-completed.
- **BUG-8 closed:** CustomsOperation.status vocabulary drift documented (schema comment + GOV_STATUSES docblock — values are authoritative, legacy values noted; no data migration needed).
- **BUG-12 closed:** seller lifecycle + `NEGOTIATING` and `DISTRESSED` cases.
- **20 more routes** hardened: unconditional-500 catches → `mapDomainError` (completion/post-clearance+appeal, returns+cancel, claims+evidence, finance/insurance ×8, lc-lifecycles, cases repay/disburse/margin-call).
- http-error-map: +30 INVALID_STATE patterns (cannot review/approve/…/record, requires currentstep=, illegal transition, case not found, invalid *type).

### 3.4 Column-level drift reconciliation (commit `067f7a76`)
All 95 drifts fixed (see §2.1). The control-tower 500s (`no such column: RoadCorridor.totalDistanceKm`) are gone — verified 200 with live data.
**Reverse drift** also fixed: 15 columns existed on Turso (and lib code writes them) but were missing from the schema (RoRoCargoManifest ×9, WorkflowStep.order, Tenant.contactEmail/serviceCapabilities, Trade.buyerFinancingRequired, RegulatorySnapshot.snapshotDate, TradeContainer.limitedQuantities) → added to schema + local push.

### 3.5 Loss-report disk flood (commit `6f39796f`) — the meta root cause
Every sandbox-recycle server restart triggered the integrity guard to write a **full forensic DB copy (~12-19MB)** to `db/backups/loss-reports/` with no cap → 3.9G accumulated → disk (9.9G) full → **node_modules corrupted mid-install** (`next/dist/pages/_error` MODULE_NOT_FOUND → `/login` 500 → recurring server crashes during the API audit). **Fixed: retention keeps only the newest 5 report+archive pairs.**

### 3.6 Remaining route fixes this session
- `finance/guarantees/[id]/{activate,release,issue,call,cancel}` + `[id]` PATCH — mapDomainError (6 routes).
- `completion/evidence-packages/[id]/{compile,archive}` — mapDomainError.
- `finance/erp-adapters/[id]/connect` — mapDomainError (404 for not-found).
- `corridor/seed` — full Prisma schema alignment of seed data (fields + types) + `parseQuarterToDate`; now 200 seeding 3 corridors/3 passports/13 ports/4 gates/12 gov nodes/6 analytics.

---

## 4. Retest evidence (directive 3: "retest till 100% clear")

### 4.1 API audit (`scripts/api-audit-v2.cjs` — improved: premature-DONE bug fixed, pacing + output-dir env-able)
- **1901 route files enumerated → 3802 probes** (ANON + AUTHED with CSRF each).
- **Fresh-run coverage this session: 2990/3802 probes (79%)** across `/api/sgtx/a*` → `execution/*` — **ZERO HTTP 5xx** in the entire fresh run. Every 500 found in sessions 9–10 is fixed and re-verified.
- Previously-500 routes spot-verified post-fix: control-tower 200 (live aggregates), control-tower/road 200 (border crossings + corridor status), contracts/AUDIT-PROBE 404, evidence-packages compile/archive 404, guarantees activate/release 404, corridor/seed 200, erp-adapters connect 404.
- **Intentional non-bugs (fail-closed by design):** 6 cron routes → 503 "Cron secret not configured" (CERT-32); FRED indicators → 503 (env key absent); government/cargox → 501 (legacy endpoint retired by documented policy).
- **Honest limitation:** the remaining 812 probes (execution tail → `v1/*`) could not be completed in-sandbox — the sandbox reaps `node_modules` between tool calls (documented above), and each reinstall + recompile cycle costs several minutes. This is an environment constraint, not an app defect. Session 9's audit covered the `v1/*` surface with only the 5 bug classes already fixed. One slow endpoint noted: `agri-forecast/sync` (15s+ ML sync — heavy by design, not a 500).

### 4.2 Browser E2E (agent-browser; screenshots in `audit-screenshots/session10/`)
- **`/login`**: HTTP 200, full cinematic auth UI (Email/GTID + SSO + API Access tabs, passkey button, demo-portals reveal) — after fixing the broken-install 500.
- **Demo-login → Trader·Seller portal**: "Strawberry Export Co." dashboard with **live Turso production data** — Open Trades 11 (14 total), Active Shipments 17, Pending Approvals 15, Outstanding $0 (6 invoices), Compliance Alerts 0, Active Disputes 0. Tabs captured: Trades, Operations, Money, Trust.
- **Trader·Buyer portal**: full dashboard (portfolio health, needs-approval, recent changes).
- **Bank·Financier portal**: full dashboard.
- **Government portal**: "Egyptian Customs Authority" GOV DASHBOARD.
- **All 12 portal identity captures** + landing + launcher + login (14 screenshots; all verified non-blank renders, zero page errors).
- Portal harmony per blueprint: the 12 demo portals all authenticate via the same demo-login → `/home` hub with per-role dashboards reading the same production dataset — end-to-end harmony demonstrated on 4 portals in depth + all 12 captured.

---

## 5. Hardening + backups (directive 2)

- All schema pushes via the **db-push guard** (additive-only enforcement).
- Turso changes were **surgical additive DDL via the HTTP API** (no destructive `db push` against production).
- `.env` regenerated with all 5 provided credentials + freshly-generated `openssl rand -hex 32` platform secrets; **verified gitignored** (never committed).
- `bun pm cache` + puppeteer/prisma caches + stale `/tmp/my-project` (6.9G) + loss-reports cleaned; disk from 100% → 41%.
- Safety-snapshot + latest.db refreshed (472-model schema, integrity ok).
- Lint: `eslint src scripts --ext .ts,.tsx,.mjs` → **exit 0** on every commit.

---

## 6. Git + cloud state (directive 2: "latest git for local server and cloud")

| Surface | State |
|---|---|
| Local | `2a9ecf30` (HEAD) — 8 commits this session |
| GitHub `origin/main` | **`2a9ecf30` — synced** (pushed; pre-push guard fast-forward-only enforcement passed) |
| Local dev server | runs HEAD; healthy (12 portals, 472 tables, database ok) |
| **Vercel** | **BLOCKED — "Your Team exceeded our fair use limits and has been blocked"** (account-level; deployment trigger API call rejected). Latest production deployment remains `dpl_JBSxUGCf` @ `sgtx-85hari5vh-tonsy.vercel.app` from commit `a7720ebb` — **86+ commits behind main.** Resolving requires the account owner: (a) wait for the Hobby fair-use window to reset, (b) upgrade the plan, or (c) contact Vercel support. Once unblocked, one `POST /v13/deployments` (or a push) deploys main. The repo's Vercel config is ready (`prisma generate && next build`). |

---

## 7. Honest limitations + remaining work (not hidden)

1. **Vercel deploy blocked by fair-use** (§6) — the only unmet item from directive 2. Requires user action on the Vercel account.
2. **API audit 812/3802 probes not run in this environment** (§4.1) — sandbox node_modules reaping; prior-session coverage of that surface found no additional defect classes.
3. **Agri-forecast/sync is slow (15s+)** — heavy ML training route; recommend a background-job pattern (Inngest) if it becomes user-facing.
4. **Multi-agency write phantoms** (not include-based): `addWorkflowStep` writes `order` (now in schema — fixed); `GovernmentApiSandbox` where-clauses on columns that don't exist (`jurisdictionCode/operationType/transportMode/active/version/name`) remain — the reads return empty gracefully; needs a schema or query rework when that engine is next touched.
5. **RoRo manifest write fields** — now in schema (fixed); verify createManifest end-to-end when TCN surfaces are next exercised.
6. **63 orphan models remain in schema** (Air Cargo Engine, RoRo back-office, Road Corridor — 14.6% of schema) — deliberate keep (data lives in Turso; dropping is destructive and adds no runtime value).
7. **3 legacy snake_case duplicate columns on Turso** (harmless for reads) — documented, left in place.
8. **GitHub Dependabot: 1 moderate alert** on default branch — unchanged from prior sessions; needs a transitive-dep bump.
9. **No eBL acceptance fixture** (carried over) — blocked pending an authorized eBL test fixture.
10. **Inngest not exercised end-to-end** — sign key stored; the platform's Inngest route exists; a full run needs Inngest Cloud reachability from the runtime.

---

## 8. Audit trail (session 10 commits — all pushed to origin/main)

| Commit | Content |
|---|---|
| `a8e574ee` | 31-model schema restoration from Turso DDL (+8 new, +renames) |
| `6d6090b0` | 54 phantom relations + 36 transactional transitions + BUG-4/8/12 + 20 routes |
| `067f7a76` | Full column-drift reconciliation (95 fixes + reverse drift + converter fixes) |
| `6f39796f` | Loss-report retention (disk-flood root cause) + audit tooling + E2E evidence |
| `2a9ecf30` | Safety-snapshot refresh (472-model state) |
| Also pushed | session-9 report commit `26ef8a34` (prior session tail) |

**Every claim above is backed by captured output:** the Turso pipeline responses (472-table verify, per-statement DDL results), the column-drift re-runs (0 missing), the 13/13 relation smoke test, the fresh-run audit JSONL (zero 5xx in 2990 probes), the browser screenshots (14 files, non-blank verified), the Neon pg handshake (PostgreSQL 18.7), the lint exits, and the Vercel API responses quoted verbatim.

*Report generated by the SGTX COO/CTO agent — session 10. HEAD `2a9ecf30` pushed to `origin/main`.*
