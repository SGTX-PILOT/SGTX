# SGTX — As-Built Architecture (Forensic Audit)

**Document:** AS_BUILT.md
**Phase:** PHASE 0 — Full forensic audit and execution blueprint
**Audit date:** 5 December 2026
**Repository inspected:** `SGTX-PILOT/SGTX` (GitHub), local clone `/home/z/my-project`
**Commit inspected (local HEAD):** `8d4a3174560d1191f0ee9c81705479988b4ea452` (3 Dec 2026 17:00 UTC)
**GitHub `origin/main` HEAD:** `354439ed4289deff016e1d242daf533d7b818497` (3 Dec 2026)
**Delta:** local `main` is 2 commits ahead of `origin/main`; both extra commits (`743818c8`, `8d4a31745`) contain **only evidence artifacts** (screenshots/video of the Explore-Portals flash fix + `db/backups/integrity-manifest.json` timestamp). **No source-code delta.** The audit baseline is therefore source-identical to GitHub main `354439ed`.
**Working tree at audit start:** 1 pre-existing modification (`db/backups/integrity-manifest.json`, modified by the dev-server integrity guard before this session). No file in this phase modified application source.
**Project status (mandatory):** *Preparation and controlled proof of concept; not production-authorized.*

---

## 1. Measured inventory — actual vs previously reported

All counts re-measured from the live repository (per mandate §2 and blueprint §31.15: "re-measure; do not assume").

| Metric | Previously reported (§31.15 baseline) | **Measured 5 Dec 2026** | Measurement method |
|---|---|---|---|
| Portals | 12 | **12** | `PORTALS` array, `src/lib/sgtx/portal-config.ts` |
| Registered tabs | 247 | **246** | per-portal count (buyer 48, seller 38, gov 35, bank 21, ship 18, cbr 17, admin 17, lsp 15, pfi 13, lab 8, qc 8, mp 8) |
| Routes | 19 | **18 page routes + 1 root API handler = 19** | `find src/app -name page.tsx`; the 19th is `src/app/api/route.ts` ("Hello, world!") |
| API handlers | 1,957 | **1,968** (`/api/sgtx` 1,856 + `/api/v1` 109 + root 3) | `find src/app/api -name route.ts` |
| Prisma models | 503 | **507** per schema file; **3 parallel schema files** (`schema.prisma` SQLite, `schema-turso.prisma`, `schema-postgres.prisma`) | `grep -c "^model "` |
| Governor gates | 76 | **89** (P1=33, P2=16, P3=13, P5=18, P6=9; 74 CRITICAL / 15 WARNING) | `gates-registry.ts` gateId census |
| Locales | 4 | **3** (`en`, `ar`, `fr`) across 2 dictionaries (21 + 138 keys) | `src/lib/i18n/dictionary.ts`, `src/lib/cockpit/i18n.ts` |
| Tests | ~190 | **184 collected (145 pass / 39 skipped) in 17 files** | local `vitest run` |
| Source files (TS/TSX in `src/`) | ~1,200 (CI comment) | **2,944** | `find src` |
| Mini-services | n/a | **2** (`ais-stream` :3006, `tradetrust-verifier` :3005) | `mini-services/` |

Inventory drift is small in count but **large in kind**: several "counts" that appear healthy conceal non-functional wiring (see §4–§6).

---

## 2. Repository and runtime topology (as implemented)

```
Browser
  └─ Next.js 16.4.2 (App Router, Turbopack dev)  :3000   [the only externally exposed port]
       ├─ src/proxy.ts (2,255 L) — edge JWT verify (Web Crypto), CSRF, rate limits,
       │    PUBLIC_ROUTES allowlist, x-tenant-gtid header injection, demo-scope mutation block
       ├─ 18 page routes  (/ /home /trades/* /operations/* /money /trust /network /admin
       │                    /portal /join /login /verify/* /too-many-requests)
       ├─ 1,968 API route handlers (/api/sgtx 1,856, /api/v1 109, root 3)
       ├─ src/lib/sgtx/**  ≈290 domain modules (see §3)
       └─ Prisma 7.9.1 client → SQLite (dev) | Turso libsql | PostgreSQL (schema parity maintained ×3)
  mini-services (Bun):
       ├─ sgtx-ais-stream          :3006  (running; real wss://stream.aisstream.io, connected:false — no API key)
       └─ sgtx-tradetrust-verifier :3005  (down at audit; real @trustvc/trustvc 2.15.4 read-only verify)
  sgtx-brain-rs/ — Rust workspace, 13 crates (axum+tokio): **Brain OS (AI), NOT the Governor**
  Caddy gateway — single external port; XTransformPort query routing
```

---

## 3. Layer-by-layer as-built status

Status legend: 🟢 REAL (functional, DB-backed) · 🟡 PARTIAL (works but incomplete/uneven) · 🔴 SIMULATED (labeled or unlabeled simulation) · ⚫ MISSING

### 3.1 Presentation / portal layer — 🟡 PARTIAL (functional core, triple duplication)
- **Canonical portal registry:** `src/lib/sgtx/portal-config.ts` (652 L) — 12 portals / 246 tabs, role codes, default demo GTIDs. 15 importers. Tab→screen dispatch in `src/components/portals/PortalContent.tsx` (**12,749 lines, one file**) — 142 unique tab ids handled; **245/246 tabs resolve** (the only unhandled tab is the withdrawn `bank/defi`, `disabled:true`, v21.3 MOD-48). Fallback is a loud `PortalTabResolutionError`, not a silent screen — good.
- **Route reality:** only `/portal?portal_id=…&tab=…` renders the registry. `/home /trades /operations /money /trust /network /admin` are **bespoke cockpit re-implementations** (7,457 L in `/operations` alone) that do **not** render the registered portals. `/` additionally ships a **third** portal surface set: 12 `portal-dashboard-*.tsx` + 12 `portal-workflow-*.tsx` landing demo files keyed by **numeric index 1–12** (`portal-bundle.tsx`) with a different portal ordering than the string-id registry.
- **Dual trader-mode toggle:** endpoint `POST /api/v1/employee/switch-context` is REAL (rate-limited, tenant-eligibility-checked, DB-persisted, audited). The **UI toggle never calls it** — two divergent client-only copies (`WorkspaceShell.tsx:437-459`, `PortalShell.tsx:805-829`) flip Zustand state + hardcoded demo GTIDs; absent from `CockpitShell`; `dualMode:true` set only on `trader-seller`.
- **Draft autosave:** 🟢 REAL — `TradeDraft` model (all 3 schemas), `POST/GET /api/sgtx/trade-request/draft` (14-day expiry, governor pre-check), two independent autosave callers (30 s interval).
- **Dispute filing:** 🟡 — `DisputesScreen` "File Dispute" is fully wired (modal → POST `/api/sgtx/disputes/file` → governor → `db.dispute.create`). **Five dead buttons remain in `FeeDisputeScreens.tsx`** (second "File Dispute" `:678`, "New Schedule" `:255`, "Submit for Trader Review" `:456`, "View Evidence" `:554`, "Respond" `:555`) plus SAMPLE_* static fallback datasets.
- **i18n/RTL:** 🔴 effectively absent in the portal layer — 0 `t()` calls in `PortalContent.tsx` and in 6/6 sampled screens; ~232 hardcoded strings in `/operations`, ~111 in `/money`, ~73 in `/admin`. RTL: document-level `dir` sync exists (`RtlDirectionSync`), but `/portal` shells have no `dir=` handling and use physical (`mr-`) utilities.
- **Dead UI:** ≈**10,900 lines in 12 never-imported files** (incl. `government-screens.tsx` 2,358 L, `compliance-screens.tsx` 2,013 L, `roro-screens.tsx` 1,609 L, `distressed-screens.tsx` which **shadows the live `DistressedCargoScreen` name**). No barrel file — definitively unreachable.

### 3.2 Identity, tenancy, permissions — 🟡 PARTIAL (real edge auth; ABAC depth unverified)
- 🟢 Edge JWT verification (`src/lib/v1/auth-edge.ts`, Web Crypto, verify-only key usage, fail-closed in production without secrets), CSRF, per-IP/tenant rate limits, demo-scope (`["demo"]`) mutation rejection, `x-tenant-gtid` header injection (`proxy.ts`).
- 🟢 ZITADEL OIDC SSO surface (`api/v1/auth/sso/{status,authorize,callback}`, `src/lib/v1/zitadel.ts`) + password login, MFA, passkey, recovery, refresh; dev-only `demo-login` (404 in production, audit-logged, rate-limited).
- 🟡 Employee `activeTraderMode` persisted; `allow_role_switching` overrides exist; data-scope models referenced. **Deep RBAC/ABAC matrix verification is deferred to PHASE 3** (mandate scope).
- 🟢 Tenant-isolation golden-flow test passes locally (see §7). Prior audit caveat (client-side portal selection) is mitigated at the API boundary by JWT + governor on protected routes, but coverage is uneven (§4).

### 3.3 Governor / policy enforcement — 🔴 SIMULATED core, 🟡 UNEVEN enforcement
- `governorDecide()` (`src/lib/sgtx/governor/index.ts`, 846 L) self-describes: *"Simulates the Rust+Axum Governor in TypeScript."* No Rust governor crate exists (the Rust workspace is Brain OS).
- **89-gate registry is decorative:** `GOVERNOR_GATES` has exactly 2 importers (a listing endpoint + one gates module). `governorDecide` **never consults it**. `getPhaseGateCounts()` omits Phase 6.
- **Route-level enforcement census (1,968 handlers):** 1,051 import a governor module; **548 actually call one (27.8%)**; **503 import-but-never-call** (dead imports, e.g. `addons/[addonId]/activate`, `ai/chat`); **917 have zero governor reference**; of 281 routes performing real DB writes, **55 have no governor reference at all** and 20 more have dead imports. Documentation drift: `require-governor.ts:24,31` claims "1,001 routes call requireGovernor()" — actual 535.
- 🔴 **OPA:** 8 real `.rego` files exist under `core/governor/policies/` but **zero evaluation** — no `opa` dependency, no binary invocation; runtime policy is 7 TS "simulation" policies; `monitoring/infrastructure.ts:245` falsely tells operators OPA "evaluates Rego for every API request".
- 🔴 **WasmEdge:** 0 `.wasm` binaries, 0 `WebAssembly.instantiate` call sites; self-declared `NOT_CONFIGURED` (`constitutional-foundation.ts:51`).
- 🟢 **Loom:** real SHA-256 hash chain (`index.ts:343,600,723,779`), hourly audit verifier, replay/export/stats, public verify endpoint (token-gated via `LoomVerificationToken`).
- 🔴 **Loom signing:** `signWithPlatformKeySync` = `sha256(data + ":" + key)` **mislabeled with an `ed25519:` prefix**; dev key hardcoded; the genuine `@noble/ed25519` path (`platform-key.ts:44-62`) exists but is never used by `governorDecide`.
- 🔴 **Chain-integrity defect (P0):** `fee-engine/index.ts:1836-1866` writes `GovernorDecision` rows **directly** with `verdict:"APPROVED"` (outside the ALLOW/DENY/CONDITIONAL enum), `previousHash:null`, fake `signature`/`pqcSignature` — **forking the chain** on every fee lock.
- 🔴 **NATS:** no `nats` dependency, no client connection anywhere; `feelock-nats` is Prisma + an in-memory `Map`; the real bus is a hand-rolled in-process `EventBusImpl` (`brain-os/core/event-bus.ts`, 10k-entry ring buffer).
- ⚫ **Transactional outbox:** 0 occurrences in `src/` and in all 507 models. Entirely absent. (`inngest` is used for background jobs, not an outbox.)

### 3.4 Trade domain / canonical workflow — 🟢 substantial, 🟡 conformance unproven
- Trade request (13-section wizard, `/trades/new` 2,684 L), quotes/negotiation, contract signing, shipments/milestones, container/commodity engine, multi-shipment, distressed/micro-USTN, closure policy, dispute packet — all present and DB-backed. USTN service + QR + verification endpoints present.
- **No end-to-end workflow-conformance test** proves the §25 canonical sequence ( Phases 0–9 ) — only unit/security slices. State-vector canClose semantics exist in code but the semantic E2E validator (§5.10.3) is not implemented as a test.

### 3.5 Evidence & documents — 🟡 PARTIAL
- Document models, verification (HF Donut OCR + NLP extraction), fraud indicators, expiry monitoring, evidence-package generation, USTN-in-document validation (presence/match/duplicate) — present.
- ⚫ **AFER (Authority-First Evidence Resolution) as a named, versioned policy engine:** not implemented as such; fragments exist (authority-matrix, truth-triangulation, evidence-package) but no unified fact→authority→verdict pipeline. PHASE 7 scope.

### 3.6 Institutional integrations — 🔴 SIMULATED (honestly labeled in most places; 7 misleading-claim defects)
- `IntegrationCatalog`: DB-backed, 16-state lifecycle, **10 rows, 0 connected** (all DOCUMENTED/PORTAL_ONLY/MANUAL_ONLY/NOT_DISCOVERED; INT-3 remediation notes attached).
- 22 `all-world-adapters`: **0 HTTP calls**, decorative endpoints (several implausible: `api.cbp.gov/ace/v1`, `api.irs.gov/v1`).
- `customs-gateway`: 5 adapters + 11 country files; US-ACE self-labeled `SIMULATION`; NAFEZA/CargoX fail-closed `BLOCKED`; EU 27 registry 7 ADAPTER_READY / 0 connected.
- `gov-sandbox`, `single-window`, `bank-settlement-gateway`, `bank-mandate`: explicitly self-labeled simulated/synthetic.
- `tech-providers`: 16 providers, all `POC_READY`, every response `simulated:true` — honest.
- 🟢 **Real external calls (complete list):** EU EORI + TARIC (real attempt, synthetic fallback), CargoX ACI (real code, gated OFF; `PRODUCTION_AUTHORIZED=false`), TrustVC verifyDocument + eth RPC (mini-service down), AIS Stream WS (connected:false), FAO Codex pesticide DB, AI inference providers.
- 🔴 **Misleading claims requiring correction (PHASE 8/11):** admin panel 6× hardcoded `● Connected` (`src/app/admin/page.tsx:267-272`); `api/sgtx/government/connectors` auto-seeds a fabricated signed Nafeza partnership + `PRODUCTION_CONNECTED` (`:24-56`); `gov-gateway` manufactures customs outcomes with `Math.random()` and logs `SUCCESS` (`:1041-1071,1133-1147`); ETA/CBE stubs fabricate acceptance + success logs; `customs-engine` hardcodes `connectorStatus:"PRODUCTION_CONNECTED"`; seed scripts (`phase8-seed.ts`, `seed.ts`) restore false PRODUCTION_CONNECTED/OPERATIONAL rows; security register asserts mTLS government adapters that do not exist; FIN portal shows "6 mandated banks" with mandate IDs; Nowlun "live scraping" ships a static dataset with fabricated geopolitical advisories.

### 3.7 Financial / fee engine — 🟢 REAL with 🔴 policy conflict
- Fee engine real: bounds **0.03%–1.50%** (`fee-engine/constants.ts:42,45`), per-class caps, anomaly engine, estimates. Consistent with the mandate-approved **1.5% trader/exporter** commercial decision at the ceiling.
- 🔴 **Conflicting second policy layer:** `governor/policies.ts:64-83` + `distressed.rego.ts` + `wasm-modules.ts:95` + `modules/distressed-country-gate.ts:178` use **0.1%–2.5%**. A 2.0% rate passes the simulated OPA layer and fails the engine/constitution. Marketing surfaces still cite **0.144%** (7 files) — no engine logic uses it.
- ⚫ **CommissionLock:** 0 occurrences in repo — the internal fee-eligibility/obligation control does not exist under that name (FeeLock state machine exists: PENDING→ACTIVE→PARTIALLY_RELEASED/DISPUTED/CANCELLED).
- 🟢 Dispute states `NO_DISPUTE / PENDING_REVIEW / USER_DISPUTED` — implemented **only** for customs-fee disputes (`customs-gateway/fee-dispute/index.ts:98-130`), not for CommissionLock fee obligations.

### 3.8 AI layer — 🟡 advisory in code, authority limits not centrally enforced
- Brain OS (TS + Rust crates), RIA, model registry, provider routing (Groq/OpenAI/HF/NVIDIA), orchestrator with fallback chains, inference logging — present.
- Authority ladder A1–A5 is documented and mostly respected in code comments; **no central mechanical block** prevents a future caller from using AI output as an authorization input. PHASE 10 must add the mechanical A5 block + evaluation harness.

### 3.9 Observability — 🟡
Sentry, structured logger, health/readiness endpoints, integration alerts, monitoring dashboards exist. No OpenTelemetry-compatible distributed tracing. `monitoring/infrastructure.ts:245` contains a false OPA claim (defect).

---

## 4. Security & tenancy map (summary; deep verification deferred to PHASE 3/13)

| Control | Status | Evidence |
|---|---|---|
| Edge JWT verify (fail-closed prod) | 🟢 | `src/lib/v1/auth-edge.ts`, `proxy.ts` |
| CSRF on mutations | 🟢 | `proxy.ts` standard protected path |
| Rate limiting (IP + tenant buckets) | 🟢 | `proxy.ts` |
| Demo-scope mutation block | 🟢 | demo-login design + middleware scope check |
| Tenant header injection (`x-tenant-gtid`) | 🟢 | `proxy.ts:1573-1805` |
| Governor on protected transitions | 🟡 27.8% call coverage; 55 ungoverned DB-write routes | §3.3 census |
| Secrets hygiene | 🟢 CI scan passes; dev-key hardcoding in `platform-key.ts:12` (P1) | local secrets-scan PASS |
| Tenant isolation test | 🟢 passes (5 tests) | `tests/tenant-isolation/golden-flow-8-cross-tenant.test.ts` |
| mTLS / HSM / KMS | ⚫ not present (blueprint target) | — |

---

## 5. Data layer

- **3 parallel Prisma schemas** (SQLite dev / Turso libsql / PostgreSQL) with 507 models each — parity is manually maintained; drift risk is structural. `schema-guard` verifies expected=507 at boot (dev log: `expected=507 actual=508 missing=0` — off-by-one note: the live SQLite file carries 508 tables vs 507 models; to be reconciled in PHASE 4).
- Integrity guard auto-restores from safety snapshot on data loss (observed in dev log; forensic copies preserved under `db/backups/loss-reports/`). Durable high-water ≈ 88.6k rows.
- ⚫ Outbox absent (§3.3). Idempotency middleware exists for selected flows.

---

## 6. Test & CI condition (re-verified this phase)

**Latest GitHub Actions evidence (per blueprint §31.15 + CRM Readiness Snapshot):** run `47146663019` on `354439ed` — **TypeScript check FAILED** (P0); ESLint, secrets scan, placeholder detector passed; **build, Prisma validate/generate (dedicated stage), registry validation, Vitest, and Playwright E2E were SKIPPED** (all `needs:` the failed chain). Not CI-green; no build/test/E2E pass may be claimed.

**Local gate reproduction at `8d4a317` (this audit):**

| Gate | Local result | Notes |
|---|---|---|
| ESLint (`bun run lint`) | ✅ PASS (0 errors, 3 warnings) | Babel de-optimisation notes: `PortalContent.tsx` and `hs-code-database.ts` each >500 KB |
| Full-repo `tsc --noEmit` | ⚠️ **NOT EXECUTABLE in this sandbox** | OOM-killed at 4096 MB and 2600 MB heaps (4 GB RAM, no swap, 2 vCPU). CI evidence (FAIL) stands as authoritative; PHASE 1 must run on an adequate runner. **Recorded as environment blocker — not a pass, not re-confirmed fail.** |
| `tsc -p tsconfig.tradetrust.json` | ✅ PASS | mirrors CI remediation sub-check |
| Vitest (`bun run test`) | ✅ PASS — **14 files passed / 2 skipped; 145 tests passed / 39 skipped** | skipped suites include **both registry gates** (`canonical-registry`, `registry-coverage`) and `tradetrust-remediation` |
| Registry validation (`cert:registry-validate`) | ⚠️ **VACUOUS PASS** | reports `Portals: 8, Tabs: 0, OK: true` — it validates the 8 **landing marketing links**, finds **zero tabs**, and `validateRegistry()` returns hardcoded `ok:true`. The CI gate cannot fail. |
| Mock detector (`cert:mock-detector`) | 🔴 **FAIL locally (exit 1)** | `placeholder` matches are HTML `placeholder=` input attributes in `dispute-screens.tsx` / `ReeferTelemetryPanel.tsx` (false-positive class) — **conflicts with the CI-recorded pass**; see CONFLICT_REGISTER C-02 |
| Secrets scan (`cert:secrets-scan`) | ✅ PASS | consistent with CI |
| `bun run build` | NOT RUN | forbidden in this environment; CI skipped it upstream of failure |
| Playwright E2E | NOT RUN | CI skipped; 1 spec file present (`cockpit-golden-flows.spec.ts`) |

---

## 7. What is genuinely working (do not break)

1. Edge auth chain (JWT verify, CSRF, rate limits, demo-scope isolation) and the tenant-isolation test.
2. The `/portal` registry → dispatcher pipeline: 245/246 tabs resolve to real, mostly API-backed screens.
3. Trade request wizard with working draft autosave (model + endpoints + two callers).
4. USTN generation/validation/QR/verify surface; Loom SHA-256 chain + hourly audit; governor decision records with tenant messages.
5. Fee engine (0.03–1.50%) with per-class caps and anomaly detection.
6. Honest simulation labels across `tech-providers`, `bank-*`, `gov-sandbox`, `single-window`, `gov/nafeza.ts`, `integration-mode.ts` (`PRODUCTION_AUTHORIZED=false`).
7. Real read-only external touchpoints: TrustVC SDK (mini-service), AIS stream, EU EORI/TARIC attempts, CargoX gated client.
8. The CI pipeline definition itself is certification-grade (hard gates, no `continue-on-error`) — it is the enforcement skeleton the programme needs.

---

## 8. Top as-built risks (input to the gap register)

| # | Risk | Severity |
|---|---|---|
| R1 | CI red on TypeScript; all downstream gates skipped — no build/test/E2E evidence chain | P0 |
| R2 | Loom chain forked by fee-engine direct writes + fake `ed25519:` signatures on decisions | P0 |
| R3 | 7 locations assert live/production integrations that do not exist (admin panel, government connectors seed, gov-gateway random outcomes, seeds, STRIDE register, FIN bank card, Nowlun) | P0 |
| R4 | Governor enforcement coverage 27.8%; 503 dead imports create false assurance; 89-gate registry decorative | P0/P1 |
| R5 | Fee-bound contradiction (0.03–1.5% vs 0.1–2.5%) + 0.144% marketing + CommissionLock missing | P1 |
| R6 | Registry validation gate vacuous (0 tabs validated); both registry test suites skipped; stale 204/247 counts in comments/tests | P1 |
| R7 | Triple portal surface duplication (~42k lines) + 2 registries + numeric-vs-string id schemes + ~10.9k dead UI lines | P1 |
| R8 | Dual-mode toggle UI not wired to its real endpoint; 5 dead fee-dispute buttons | P1 |
| R9 | OPA/WasmEdge/NATS simulated, outbox missing — canonical decision path not mechanically real | P1 (phased) |
| R10 | i18n/RTL effectively absent in portal layer; hardcoded English throughout | P2 |
| R11 | 3 parallel Prisma schemas; live DB table count off-by-one vs models | P2 |
| R12 | Dev platform key hardcoded; `ed25519:` prefix on SHA-256 HMAC-like digest | P1 |

---

*This document describes the repository as found. Nothing in it authorizes production use. Project status remains: preparation and controlled proof of concept; not production-authorized.*
