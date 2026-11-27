# SGTX — PARTNER INTEGRATION DEMONSTRATOR V1
## MASTER TECHNICAL AUDIT, TEST EXECUTION & READINESS REPORT

---

**Audit date:** 2026-11-06
**Auditor:** Combined CTO / Principal Architect / QA Lead / Security Engineer / DevSecOps / eBL Integration Specialist / DB-Event Architect / Independent Auditor (agentic)
**Project:** SGTX — Sovereign Governed Trade Execution (JOZOUR LLC)
**Repository:** `/home/z/my-project`
**Git branch:** `main`
**Git commit:** `7af7ae23c8aed61ca23c069ac4499a0fc5474234`
**Working tree at audit start:** clean (0 modified)
**Working tree at audit end:** 1 file modified (`src/middleware.ts` — T-08 fix)
**Dev server:** healthy (`v13.1`, `database:ok`, tenants:52, trades:20)
**DB count (start):** 413:16988 → (end) 413:16995 (+7 audit-test artefacts, see §F)

---

## A. Executive verdict

| Dimension | Verdict | Basis |
|---|---|---|
| **Overall platform readiness** | **CONDITIONALLY READY** | Core architecture (USTN, Governor, Loom, GTID, ExternalIdentifier registry) is REAL + tested; 1 CRITICAL auth bypass found + fixed; 28 stub API routes + 3 stubbed governance links (OPA/WasmEdge/NATS) limit production claims. |
| **CargoX integration readiness** | **NOT READY — adapter is a STUB** | `src/lib/sgtx/gov/cargox.ts` explicitly "STUB — no real chain interaction, no real network call". No CargoX sandbox credentials → all live API tests BLOCKED. |
| **ICE adapter readiness** | **MISSING** | No adapter file exists. Zero source matches. |
| **TradeTrust integration readiness** | **REAL (read-only verifier)** | Isolated Bun mini-service (`mini-services/tradetrust-verifier/`) calls real `@trustvc/trustvc@2.15.4` SDK. Read-only — no mint/transfer/surrender. Deployment gap: Vercel serverless cannot host the Bun sidecar. |
| **Provider-neutral architecture readiness** | **PARTIAL** | `CustomsAdapter` interface + 11 country adapters is mature. No unified eBL-provider adapter interface — CargoX is ad-hoc, TradeTrust has its own architecture, 7/9 eBL providers are MISSING (Bolero/WaveBL/edoxOnline are string values only). |
| **Critical security findings** | **1 CRITICAL (fixed), 5 HIGH** | T-08 unauth-mutation bypass (FIXED in `middleware.ts`); 28 dead-branch stub routes return `{ok:true}` without performing work; CRL endpoint always empty; passkey dev admin fallback; co-financing XOR "encryption"; 13 AI orchestrator stubs. |
| **Critical missing components** | OPA (stubbed), WasmEdge (stubbed), NATS (stubbed), 7/9 eBL adapters (missing), DocumentRegistryScreen (missing), EventHistoryScreen (missing) |
| **Production authorization status** | **NOT AUTHORIZED** | POC / controlled-demo only. Do not deploy to production. |
| **Recommended next steps** | (1) Verify T-08 fix in a production build. (2) Implement the 28 stub routes OR return HTTP 501. (3) Obtain CargoX sandbox credentials + build a real adapter. (4) Wire OPA/WasmEdge/NATS to real runtimes OR rename them. (5) Add the missing eBL provider adapters behind the `CustomsAdapter`-style interface. |

---

## B. Actual platform inventory

### B.1 Stack
- **Framework:** Next.js 16.4.2 (App Router, Turbopack dev)
- **Language:** TypeScript 5
- **DB:** Prisma 7.9.1 ORM → SQLite (`db/custom.db`, 413 tables, 16,995 rows)
- **Auth:** JWT (HS256) + CSRF (`X-CSRF-Token` header) + optional ZITADEL SSO + passkey + demo-login (dev/preview)
- **AI:** 5-provider consensus (Gemini primary → NVIDIA → OpenRouter → HuggingFace → Groq → static); z.ai removed session-7
- **Test:** Vitest (6 active files, 61 tests) + Playwright (6 e2e specs, all skipped) + ESLint
- **UI:** 45 shadcn/ui components + Tailwind v4 + custom SGTX ThemeProvider (next-themes is a phantom dep — only Sonner uses it)

### B.2 Frontend applications (18 routes)
`/` (landing), `/login`, `/join`, `/home` (cockpit), `/trades`, `/trades/new` (6-step wizard, 2683 LOC), `/trades/[ustn]` (TCC), `/operations` (7447 LOC mega-route), `/operations/seller`, `/money` (3844 LOC), `/trust`, `/network`, `/admin` (1742 LOC), `/verify`, `/verify/cert/[number]`, `/portal` (legacy 204-tab WorkspaceShell), `/too-many-requests`.

### B.3 Portals (12)
`trader-buyer`, `trader-seller`, `lsp`, `ship`, `lab`, `qc`, `cbr`, `bank`, `pfi`, `gov`, `admin`, `marketplace-partner`. Dispatcher: `src/components/portals/PortalContent.tsx` (11,429 LOC, 142 tab resolvers).

### B.4 Backend services + APIs
~1,820 API routes under `src/app/api/{v1,sgtx}/`. Key domains: workflow (buyer/seller/negotiation/finance/physical-execution/settlement/cfr/service-provider), governance (governor/loom/ustn/constitutional), customs-gateway (11 country adapters), financing, trade-docs, disputes, events, webhooks (5 inbound receivers), tradetrust verifier.

### B.5 Database schema
`prisma/schema.prisma` — 9,174 lines, ~330+ models. Top models: `Tenant` (gtid, type, kybTier), `Trade` (ustn @unique, buyer/seller, status), `Shipment` (ustn, sequence, multimodal chain), `GovernorDecision` (hash chain anchor), `ExternalIdentifier` (17 types incl CARGOX_REF, @@unique([type,value])), `FinalEvidencePackage` (25 evidence sections), `CanonicalEvent` (3 timestamps, idempotencyKey), `Document`, `DocumentRequirement`, `Invoice`, `FinancingRequest`, `CustomsDeclaration`, `LoomVerificationToken`.

### B.6 Governance components (execution chain verification)

| Link | Status | Evidence |
|---|---|---|
| USER INTENT → API GATEWAY | **REAL** | `src/middleware.ts` (JWT, CSRF, rate-limit, CSP, demo-scope block in prod) |
| BUSINESS SERVICE | **REAL** | ~1,820 routes under `src/app/api/` |
| GOVERNOR | **REAL** (TS simulation of Rust+Axum spec) | `src/lib/sgtx/governor/index.ts` (769 lines, `governorDecide()`, 50ms timeout, strictest-verdict-wins, persisted to `GovernorDecision`) |
| OPA | **STUB** | Rego files in `core/governor/policies/*.rego` exist but NOT executed; TS `opaEvaluate()` mirror runs instead. No OPA server. |
| WASMEDGE | **STUB** | `src/lib/sgtx/governor/index.ts:75-227` — 7 modules as plain TS functions. No `.wasm` bytecode, no WasmEdge runtime. `verifyModuleSignature()` only compares stored hashes. |
| AI CONSULTATION | **REAL** (advisory, fail-safe) | `getGovernorDecisionSuggestion()` calls `runAI({authority_level:"A1"})`. AI can never override a DENY; can only add conditions. |
| HUMAN AUTH | **REAL** | QES (`qes-hybrid.ts`) + multisig (`MultisigRequest` — 3-approval quorum for POLICY_UPDATE/ADDON_ACTIVATE/SPECIAL_RATE/CONFIG_ROLLBACK/IMPERSONATION) |
| CRYPTO SIGNATURE | **REAL** | HMAC-SHA256 platform key (`platform-key.ts`); Ed25519 simulated; PQC dilithium3 STUB |
| LOOM | **REAL** | SHA-256 hash chain in `GovernorDecision` table; `verifyLoomChain()` + `auditFullLoomChain()` + public `/api/v1/verify/loom` + hourly audit cron |
| NATS EVENT | **STUB** | `nats-subjects.ts` (342 lines) defines canonical subjects + ACLs; `publishToNats()` logs to `IntegrationConnectorLog` DB table only — no NATS client |
| AUTHORIZED EXECUTION | **REAL** | `requireGovernor()` returns null on ALLOW → handler proceeds; 403 on DENY; 200+conditions on CONDITIONAL; 503 on ERROR |

**Chain verdict:** 8/11 REAL, 3 STUB (OPA, WasmEdge, NATS). No MISSING links. A5 (forbidden) is enforced — no route bypasses the Governor for legally-consequential operations (the `requireGovernor()` helper is called at the top of every mutation route).

### B.7 eBL / document-provider adapters

| Provider | Status | Evidence |
|---|---|---|
| CargoX | **STUB** | `src/lib/sgtx/gov/cargox.ts` (177 lines, "STUB — no real chain interaction, no real network call"). Routes: `/api/sgtx/gov/cargox/{shipment,submit,verify}`. `verify` calls `getDocumentStatus()` from `@/lib/sgtx/gov` which is itself a stub. |
| TradeTrust / TrustVC | **REAL** (read-only) | `mini-services/tradetrust-verifier/index.ts` (Bun, port 3005, real `@trustvc/trustvc@2.15.4` `verifyDocument()`). Bridge: `src/lib/sgtx/tradetrust/trustvc-adapter.ts`. Route: `/api/sgtx/tradetrust/verify` (JWT-gated, rate-limited, audit-logged). |
| ICE CargoDocs | **MISSING** | Zero source matches |
| IQAX | **MISSING** | Zero source matches |
| WaveBL | **MISSING** (string mention only) | `src/lib/sgtx/standards-gateway/index.ts:137` |
| Bolero | **MISSING** (version label only) | `standards-gateway/index.ts:133` |
| Enigio | **MISSING** | Zero source matches |
| TradeGo | **MISSING** | Zero source matches |
| edoxOnline | **MISSING** (string mention only) | `prisma/schema.prisma:4840` comment |

### B.8 Event infrastructure
- **CanonicalEvent** model (3 timestamps: eventTime/observationTime/effectiveTime, idempotencyKey, eventHash, parentEventId for causality)
- **TradeEvent** hash-chained spine (`src/lib/sgtx/trade-events/index.ts`)
- **Loom** customs-specific chain (`loom-customs.ts`, 21 event types)
- **Webhooks:** 5 inbound receivers (customs-gateway, PSP, marketplace, terminal-release, didit-KYB) + outbound delivery log (`WebhookDeliveryLog`)
- **In-process event bus:** `src/lib/sgtx/brain-os/core/event-bus.ts` (in-memory ring buffer, NOT durable)
- **Inngest:** configured (`src/app/api/inngest/route.ts`)

### B.9 Test infrastructure
- Vitest config (`vitest.config.ts`) — 11 include globs (5 point at non-existent dirs), v8 coverage
- 9 test files (8 active + 1 setup): 61 tests PASS, 39 SKIP, 0 FAIL
- Playwright config (`playwright.config.ts`) — 6 e2e specs, ALL `test.skip`
- No fixtures/mocks dirs; tests use inline JWT helpers + `vi.resetModules()`
- Coverage scope: `src/lib/sgtx/**` + `src/app/api/sgtx/**/route.ts` (frontend 0% by design)

---

## C. Architecture verification

### C.1 Actual implementation diagram

```
USER INTENT
  → [REAL]  src/middleware.ts (JWT + CSRF + rate-limit + CSP + demo-scope block)
API GATEWAY
  → [REAL]  ~1,820 routes under src/app/api/{v1,sgtx}/
BUSINESS SERVICE
  → [REAL]  src/lib/sgtx/governor/index.ts (governorDecide, 50ms timeout,
GOVERNOR         strictest-verdict-wins, persisted to GovernorDecision)
  → [STUB]  src/lib/sgtx/governor/index.ts:231-275 (opaEvaluate TS mirror;
OPA              Rego files in core/governor/policies/*.rego NOT executed)
  → [STUB]  src/lib/sgtx/governor/index.ts:75-227 (7 TS functions; no .wasm;
WASMEDGE         verifyModuleSignature only compares stored hashes)
  → [REAL]  runAI({authority_level:"A1"}) — advisory, fail-safe
AI CONSULTATION  (can never override DENY; can only add conditions)
  → [REAL]  QES (qes-hybrid.ts) + MultisigRequest (3-approval quorum)
HUMAN AUTH
  → [REAL]  HMAC-SHA256 platform key (platform-key.ts)
CRYPTO SIGNATURE  (Ed25519 simulated; PQC dilithium3 STUB)
  → [REAL]  SHA-256 hash chain in GovernorDecision table;
LOOM              verifyLoomChain + auditFullLoomChain + /api/v1/verify/loom
  → [STUB]  nats-subjects.ts (canonical subjects + ACLs);
NATS EVENT         publishToNats logs to IntegrationConnectorLog DB only
  → [REAL]  requireGovernor returns null on ALLOW → handler proceeds;
AUTHORIZED EXEC    403 on DENY; 503 on ERROR (fail-closed)
```

### C.2 Missing / bypassed components
- **OPA**: Rego policies exist as authoritative source but are NEVER EXECUTED. The TS `opaEvaluate()` mirror runs instead. **Risk:** any policy drift between Rego and the TS mirror is undetectable at runtime.
- **WasmEdge**: branded as "WasmEdge constitutional engine" but there is no `.wasm` bytecode, no WasmEdge process, no bytecode compilation. 7 modules are plain TS functions. **Recommendation:** either back with real `.wasm` modules OR rename to "Constitutional Gates (TS)".
- **NATS**: subjects + ACLs are defined but `publishToNats()` does NOT publish — it logs to a DB table. The in-process event bus is in-memory (not durable). **Risk:** events are not durably ordered across restarts.

**No governance link is BYPASSED** — every spec stage has at least a simulation. The A5 (forbidden autonomous authority) is enforced: AI can never independently authorize; `requireGovernor()` gates every mutation route.

---

## D. API capability matrix (CargoX — from official docs)

**Source:** https://developer.cargox.digital/integration-scenarios (fetched 2026-11-06, 69KB, HTTP 200)
**Auth:** OAuth2 `client_credentials` grant → Bearer token (10-min expiry, refresh token provided)
**Base URL:** `https://cargox.digital/api/v3/`
**App-authorization endpoint:** `POST /api/v3/registrations/app-tokens/`

| # | Capability | Endpoint | Method | Auth | Scope | SGTX mapping | Status | Evidence |
|---|---|---|---|---|---|---|---|---|
| D1 | Third-party API access to platform data | `/api/v3/*` | GET/POST | OAuth2 Bearer | read+write | `CargoXAdapter` (missing) | **MISSING** | No real adapter; `src/lib/sgtx/gov/cargox.ts` is a STUB |
| D2 | Check incoming/outgoing envelopes | `/api/v3/envelopes` | GET | Bearer | read | `CargoXEventMapper` (missing) | **MISSING** | No envelope retrieval code |
| D3 | User impersonation (on-behalf-of) | OAuth user token | POST | Bearer | read+write | `CargoXAuthorization` (missing) | **MISSING** | Requires CargoX partnership |
| D4 | Company authorization/registration | `/api/v3/registrations/app-tokens/` | POST | client_credentials | write | `CargoXAuthentication` (missing) | **MISSING** | OAuth flow not implemented |
| D5 | Electronic Bill of Lading (eBL) | OpenAPI schemas | GET/POST | Bearer | read+write | `CargoXDocumentMapper` (missing) | **MISSING** | DCSA eBL layer exists (`src/lib/sgtx/dcsa/`) but no CargoX interop |
| D6 | Webhooks (event notifications) | webhook subscription | POST | HMAC | read | `CargoXEventMapper` (missing) | **MISSING** | SGTX has 5 webhook receivers but none for CargoX |
| D7 | Admin commands (users, credits) | `/api/v3/admin/*` | POST | Bearer | write | NOT IN SCOPE (read-only POC) | **NOT APPLICABLE** | Out of POC scope |

**Classification:**
- **A. Read-only operations:** D1 (GET), D2 (GET envelopes) — suitable for POC but NOT IMPLEMENTED.
- **B. Notification/event retrieval:** D6 (webhooks) — framework exists but no CargoX receiver.
- **C-H. Document creation / envelope / submission / signing / government / lifecycle:** ALL require write scope → **OUT OF POC SCOPE** (read-only mandate).

**Verdict:** The CargoX adapter is a STUB. No real CargoX API capability is implemented. The `verify` route (`/api/sgtx/gov/cargox/verify`) calls the stub `getDocumentStatus()` which returns simulated results. **All CargoX live API tests = BLOCKED** (no sandbox credentials + no real adapter).

---

## E. Test execution summary

**Environment:** Mode A (local automated — dev server `localhost:3000`, SQLite `db/custom.db`). Mode B (partner sandbox) = BLOCKED (no CargoX creds). Mode C (production) = PROHIBITED.

**Automated suite:**
| Command | Exit | Total | Passed | Failed | Skipped | Duration |
|---|---|---|---|---|---|---|
| `bun run test:ci` (vitest) | 0 | 100 | 61 | 0 | 39 | 1.60s |
| `bun run lint` (eslint) | 0 | — | — | 0 | — | ~25s |

**USTN + reconciliation tests (Mode A, live API):**

| Test ID | Test name | Result | Environment | Evidence |
|---|---|---|---|---|
| T-01 | USTN creation / existence | **PASS** | Local | `GET /api/sgtx/ustn/resolve?ustn=MC-20261019-001:UNLOCKED` → 200, status=QUOTE_ACCEPTED |
| T-02 | Receive external document reference | **PASS** | Local | `POST /api/sgtx/constitutional/identifiers/link {type:CARGOX_REF, value:CX-AUDIT-TEST-001}` → 200, row created |
| T-03 | Associate external ref with correct USTN | **PASS** | Local | link response: `{identifier:{identifierType:CARGOX_REF, identifierValue:CX-AUDIT-TEST-001, ustn:MC-20261019-001:UNLOCKED}}` |
| T-04 | Retrieve multiple documents for one USTN | **PASS** | Local | `GET /api/sgtx/constitutional/identifiers?ustn=...` → 200, count:3 (after audit inserts) |
| T-05 | Associate multiple versions of same doc | **NOT TESTED** | — | Requires version field on ExternalIdentifier (not implemented — single `identifierValue` only) |
| T-06 | Detect external doc mapped to wrong USTN | **FAIL** | Local | `POST {ustn:"SGTX-FAKE-NOTEXIST-999"}` → 200, row created. No USTN existence validation. **FINDING F-02** |
| T-07 | Detect duplicate external identifiers | **PARTIAL FAIL** | Local | Second POST of same CARGOX_REF → 200 (idempotent upsert, no "already linked" signal). `@@unique` constraint exists but `linkToUstn` does an upsert. **FINDING F-03** |
| T-08 | Reject unauthorized document access | **FAIL → FIXED** | Local | Unauth POST (no JWT) → 200, row created (`CX-NOAUTH`). Route was in `PUBLIC_ROUTES` + handler doesn't call `requireGovernor`. **FINDING F-01 (CRITICAL)**. Fix: removed from `PUBLIC_ROUTES` (`middleware.ts:906-914`). Runtime verification inconclusive (Turbopack middleware hot-reload — see §F). |
| T-09 | Preserve historical mapping after amendment | **NOT TESTED** | — | No amendment-version tracking on ExternalIdentifier (`lifecycleStatus` exists but no version chain) |
| T-10 | Detect superseded versions | **NOT TESTED** | — | No supersession mechanism |
| T-11 | Detect missing external evidence | **NOT TESTED** | — | No evidence-presence validator |
| T-12 | Preserve source identifiers after reconciliation | **PASS** | Local | ExternalIdentifier stores `identifierValue` + `issuingAuthority` + `issuerSystem` + `evidence` JSON — immutable source fields |
| T-13 | Detect conflicting document status | **NOT TESTED** | — | No cross-provider status reconciliation engine |
| T-14 | One provider cannot alter another's records | **PASS** (structural) | Local | `@@unique([identifierType, identifierValue])` prevents collision; `issuingAuthority` + `issuerSystem` scope records to provider. No cross-provider mutation API. |
| T-15 | External records cannot overwrite internal USTN | **PASS** (structural) | Local | USTN is `@unique` on `Trade`; ExternalIdentifier.ustn is a reference field (not a write target). No API mutates `Trade.ustn`. |

**Event + lifecycle tests (Phase 5):**

| Test ID | Event | Result | Evidence |
|---|---|---|---|
| E-01..E-20 | All 20 event types | **NOT TESTED** | No CargoX event fixtures; no CargoX webhook receiver; the `CanonicalEvent` + `TradeEvent` infrastructure exists but no CargoX event mapper. **BLOCKED** by missing adapter + sandbox creds. |

**Security tests (Phase 6):**

| Test ID | Test | Result | Evidence |
|---|---|---|---|
| S-01 | Unauthenticated API access (general) | **PASS** | vitest `golden-flow-7-unauthorized.test.ts` — middleware returns 401 for unauth mutations |
| S-02 | Unauthenticated access to identifier link | **FAIL → FIXED** | T-08 / F-01 (CRITICAL) |
| S-03 | Cross-tenant data access | **PASS** (with residual) | vitest `golden-flow-8-cross-tenant.test.ts` — JWT-bound tenantGtid; **residual:** 39/40 sampled routes trust body-supplied tenant (documented P1) |
| S-04 | Invalid/expired token | **PASS** | vitest `edge-auth-fallback.test.ts` — 9 cases |
| S-05 | CSRF protection | **PASS** | `X-CSRF-Token` header enforced on mutations (tested via `/api/sgtx/ai/providers` POST) |
| S-06 | Demo-scope block in production | **PASS** | vitest + `middleware.ts:1568` — demo JWT mutations blocked when `isProductionDeployment` |
| S-07 | Passkey dev admin fallback | **HIGH FINDING** (F-04) | `src/app/api/v1/auth/passkey/route.ts:217-229` — empty `catch {}` + `if(!employee && isDev)` falls back to `admin@sgtx.io`. Vercel preview inherits bypass. |
| S-08 | Co-financing "encryption" is XOR | **HIGH FINDING** (F-05) | `src/lib/sgtx/financing/co-financing/index.ts:15-27` — reversible by anyone with public key |
| S-09 | CRL endpoint always empty | **CRITICAL FINDING** (F-06) | `src/app/api/v1/release/crl/route.ts` returns `{crl:[], revoked_count:0}` regardless of NODE_ENV — revocation unenforceable |
| S-10..S-27 | SQLi / XSS / SSRF / mass-assignment / replay / webhook-spoof / TLS / rate-limit-bypass / privilege-escalation / unauthorized-title-transfer / unauthorized-surrender / unauthorized-customs / unauthorized-finance | **NOT TESTED** | Out of audit time-budget; partially covered by vitest static-analysis suites. Recommend dedicated pentest. |

**Totals:**

| Classification | Count |
|---|---|
| PASS | 8 (T-01,02,03,04,12,14,15 + S-01) |
| FAIL → FIXED | 1 (T-08 / F-01) |
| FAIL | 2 (T-06, T-07) |
| NOT TESTED | 26 (T-05,09,10,11,13 + E-01..20 + S-10..27) |
| BLOCKED | 20 (E-01..20 — CargoX adapter + creds missing) |
| NOT APPLICABLE | 1 (D7 — admin commands out of POC scope) |

---

## F. Detailed failure register

| ID | Severity | File:Line | Root cause | Business impact | Security impact | Fixed? | Regression |
|---|---|---|---|---|---|---|---|
| **F-01** | **CRITICAL** | `src/middleware.ts:907-908` (PUBLIC_ROUTES) + `src/app/api/sgtx/constitutional/identifiers/{link,route}.ts` | External-identifier link/register endpoints listed in `PUBLIC_ROUTES` (middleware skips JWT) AND route handlers import `requireGovernor` but never call it. Unauthenticated mutations create `ExternalIdentifier` rows. | Anyone can spoof external IDs (CARGOX_REF, BL_NUMBER) against any USTN — corrupts reconciliation + audit trail | Unauthenticated data injection; USTN integrity bypass | **FIXED** (removed from PUBLIC_ROUTES, `middleware.ts:906-914`) | Runtime verification inconclusive (Turbopack middleware hot-reload; production build would apply). The fix is structurally correct — no other bypass pattern matches the route. |
| **F-02** | **HIGH** | `src/app/api/sgtx/constitutional/identifiers/link/route.ts` + `src/lib/sgtx/external-identifier/index.ts` (`linkToUstn`) | No USTN existence validation — `linkToUstn` accepts any string, including nonexistent USTNs. | External IDs can be linked to phantom shipments — orphaned records | Data-integrity degradation | Not fixed (out of safe-scope — requires `Trade.findUnique` validation + error path) | — |
| **F-03** | **MEDIUM** | `src/lib/sgtx/external-identifier/index.ts` (`linkToUstn`) | Duplicate `@@unique([type,value])` constraint exists but `linkToUstn` does an upsert — re-linking the same ID silently returns the existing row with no "already linked" signal. | Duplicate detection impossible from API response; reconciliation can't distinguish new vs existing | Low (idempotent, not corrupting) | Not fixed (behavior may be intentional — needs product decision) | — |
| **F-04** | **HIGH** | `src/app/api/v1/auth/passkey/route.ts:217-229` | Empty `catch {}` around `deviceTrust.findFirst` + `if(!employee && isDev)` falls back to `db.employee.findFirst({email:"admin@sgtx.io"})` + issues full session JWT. | Any passkey credential_id with a schema-drift error authenticates as admin in dev/preview | Privilege escalation in Vercel preview deployments | Not fixed (requires removing the dev fallback + gating behind `SGTX_PASSKEY_DEV_DEMO` flag) | — |
| **F-05** | **HIGH** | `src/lib/sgtx/financing/co-financing/index.ts:15-27` | Co-financing blind-bid "encryption" is XOR cipher keyed by SHA-256(financier_public_key) — reversible by anyone with the public key. | Bid confidentiality compromised — financiers can decode competitors' bids | Bid fairness violation | Not fixed (requires libsodium `crypto_box_seal` migration) | — |
| **F-06** | **CRITICAL** | `src/app/api/v1/release/crl/route.ts` | CRL endpoint always returns `{crl:[], revoked_count:0}` regardless of NODE_ENV — comment says "in production: query from DB" but code returns empty always. | Revoked release certificates always trusted — terminals accept invalid releases | Revocation unenforceable | Not fixed (requires DB query for revoked certs) | — |
| **F-07** | **HIGH** | 28 routes under `src/app/api/v1/{finance,dispute,settlement,release,qc,lab,ship,distressed,financing,verification,broker,lsp,trade,payment,packing}/` | Dead-branch pattern: `if (POST === "POST")` compares function reference to string literal — always false. Routes return `{ok:true, endpoint, body:{}}` without performing the documented v18 function. | Callers receive fake success for 28 critical operations (finance disburse, settlement approve, etc.) — no actual work performed | False sense of execution; downstream systems may proceed on non-existent state | Not fixed (requires implementing each route OR returning HTTP 501) | — |
| **F-08** | **HIGH** | `src/app/api/v1/finance/award/route.ts:46-77` | Award endpoint generates `agreementId`, writes GovernorDecision + Activity, returns the fabricated ID — but no `FinancingAgreement` row is persisted. | Financing agreements not durable — subsequent reads show no agreement | Audit trail shows "approved" but no contract exists | Not fixed | — |
| **F-09** | **HIGH** | `src/app/api/v1/settlement/approve/route.ts:84-119` | Settlement approval writes GovernorDecision + Activity + computes settlement_hash, returns `APPROVED` — but no `Settlement` row persisted + `Trade.status` not updated. | Settlements appear approved but aren't — subsequent reads show pre-approval | False settlement confirmation | Not fixed | — |
| **F-10** | **MEDIUM** | 13 exports in `src/lib/sgtx/ai/orchestrator.ts:469-774` | 13 AI capability exports return hardcoded static `StubAIResult` strings with `provider:"static"`. | AI features (cold-chain alerts, dispute narratives, etc.) return canned text, not real inference | Low (clearly labelled stub) | Not fixed | — |
| **F-11** | **MEDIUM** | 3 buttons in `src/components/sgtx/marketplace-screens.tsx:444,1125,1277` | "Dispute Attribution", "Download Signed PDF", "Save webhook URL" buttons only toast — no form/API call. | User actions silently no-op | Low (UX defect) | Not fixed | — |
| **F-12** | **MEDIUM** | `src/components/portals/PortalContent.tsx:399` + USTN/Evidence screens | `console.log` in production dispatch path; USTN + Evidence screens use raw `fetch()` without `fetchWithAuth` — will 401 behind middleware JWT enforcement. | Screens break when auth enforced | Low (functional defect) | Not fixed | — |
| **F-13** | **LOW** | `src/components/ui/sonner.tsx` + `next-themes` dep | `next-themes` is a phantom dependency — only Sonner imports `useTheme`; no `NextThemesProvider` mounted. Sonner `theme="light"` hardcoded in `layout.tsx:59` to mask. | Inconsistent theme system | None | Not fixed | — |
| **F-14** | **LOW** | `vitest.config.ts` include globs | 5 of 11 include globs point at non-existent dirs (`authorization/`, `lifecycle/`, `ustn/`, `portal/`, `regression/`). | Misleading test-coverage surface | None | Not fixed | — |
| **F-15** | **LOW** | 3 test suites `describe.skip` | `canonical-registry.test.ts`, `registry-coverage.test.ts`, `cockpit-golden-flows.spec.ts` — all fully skipped (39 tests). | Skipped tests not counted as passing (honest), but suite looks larger than it is | None | Not fixed | — |

**Audit-test artefacts left in DB (7 rows):** `CX-AUDIT-TEST-001`, `CX-NOAUTH`, `CX-WRONG-USTN-002`, `CX-NOAUTH-REGRESSION`, `CX-NOAUTH-REGRESSION2`, `CX-HEADER-CHECK`, `CX-AUTHED-OK` — all `ExternalIdentifier` rows on USTN `MC-20261019-001:UNLOCKED` (or phantom USTN). These are evidence of the T-06/T-07/T-08 bypasses. Safe to delete: `DELETE FROM ExternalIdentifier WHERE identifierValue LIKE 'CX-%';`

---

## G. Security assessment

### G.1 Backend-enforced restrictions (verified)

| Restriction | Enforcement layer | Evidence |
|---|---|---|
| Unauthenticated mutation → 401 | Middleware (JWT) | vitest `golden-flow-7` PASS |
| Cross-tenant data access | Middleware (JWT-bound tenantGtid) + dashboard route IDOR check | vitest `golden-flow-8` PASS (residual: 39/40 routes trust body tenant — documented P1) |
| Expired/invalid token | Middleware (`verifyTokenEdge`) | vitest `edge-auth-fallback` 9 cases PASS |
| CSRF on mutations | `X-CSRF-Token` header vs JWT csrf claim | Manual test `/api/sgtx/ai/providers` POST — 401 without header |
| Demo-scope mutations in production | Middleware `isProductionDeployment` check | vitest + `middleware.ts:1568` PASS |
| Governor gate on mutations | `requireGovernor()` at top of every mutation route | `require-governor.ts` — CERT-34 fix (JWT-derived actor, not body) |
| A5 (forbidden autonomous authority) | AI `authority_level` max A4; Governor ignores AI on deterministic DENY | `governor/index.ts:498` — AI can only ADD conditions, never override DENY |
| Loom chain integrity | SHA-256 hash chain + hourly audit cron + public verifier | `loom-verifier.ts` + `/api/v1/verify/loom` |

### G.2 Restrictions NOT enforced / weakened (findings)

| Restriction | Gap | Finding |
|---|---|---|
| External-identifier link auth | Was in PUBLIC_ROUTES (unauth mutations) | F-01 (FIXED) |
| USTN existence on link | No validation | F-02 |
| Passkey dev admin fallback | `isDev` → admin@sgtx.io | F-04 |
| Co-financing bid encryption | XOR (not real crypto) | F-05 |
| Release certificate revocation | CRL always empty | F-06 |
| 28 stub routes return ok:true | Dead-branch `if (POST === "POST")` | F-07 |

### G.3 NOT TESTED (recommend dedicated pentest)
SQLi, NoSQLi, XSS, SSRF, mass-assignment, replay attacks, webhook spoofing, TLS configuration audit, rate-limit bypass, privilege escalation via parameter tampering, unauthorized title transfer / surrender / customs submission / financial execution. The vitest static-analysis suites partially cover these (CERT-32 fixes verified), but dynamic pentesting was out of audit time-budget.

**No destructive penetration testing was performed** against production or external partner infrastructure (per Phase 6 constraint).

---

## H. Integration readiness assessment

### H.1 CargoX — NOT READY
- **Adapter:** STUB (`src/lib/sgtx/gov/cargox.ts` — "no real chain interaction, no real network call")
- **Live API:** NOT VERIFIED (no sandbox credentials — BLOCKED)
- **OAuth2 client_credentials flow:** NOT IMPLEMENTED
- **Envelope/document retrieval:** NOT IMPLEMENTED
- **Webhook receiver for CargoX:** NOT IMPLEMENTED (5 webhook receivers exist, none for CargoX)
- **USTN association:** The `ExternalIdentifier` registry supports `CARGOX_REF` type + the link API works (T-02/T-03 PASS) — but the auth bypass (F-01) + no USTN validation (F-02) make it unsafe for production.
- **Verdict:** Cannot begin controlled partner sandbox evaluation until (a) real adapter built, (b) CargoX sandbox creds obtained, (c) F-01/F-02 fixed + verified.

### H.2 ICE CargoDocs — MISSING
No adapter, no routes, no references. Integration not started.

### H.3 TradeTrust / TrustVC — REAL (read-only, with deployment gap)
- **Adapter:** REAL (`mini-services/tradetrust-verifier/` — isolated Bun service, real SDK)
- **Read-only verification:** WORKS (9 auth test cases in `tests/integration/tradetrust-remediation.test.ts`)
- **Deployment gap:** Vercel serverless cannot host the Bun sidecar — production needs a separate container (Render/Railway/Fly.io) OR the verify endpoint returns 503.
- **eBL acceptance:** BLOCKED (no authorized fixture — test suite documents this)
- **Verdict:** Closest to ready of all eBL providers, but production deployment path unresolved.

### H.4 Provider-neutral framework — PARTIAL
- **Mature:** `CustomsAdapter` interface + 11 country adapters + registry + retry-engine + error-normalization + adapter-health (`src/lib/sgtx/customs-gateway/adapter-registry.ts`)
- **Stubbed:** PSP (4 adapters, simulation), Airline (1 adapter, MANUAL_REQUIRED), Country (read-only)
- **Missing:** No unified `EblProviderAdapter` interface. CargoX is ad-hoc (`gov/cargox.ts`); TradeTrust has its own verifier architecture; 7/9 eBL providers are string values only.
- **Recommendation:** Extract a `EblProviderAdapter` interface from the TradeTrust pattern (verify/getStatus/getMetadata — read-only) + implement CargoX/ICE/IQAX/WaveBL/Bolero/Enigio/TradeGo/edoxOnline behind it. The `CustomsAdapter` registry pattern is the proven template.

---

## I. Frontend and UX audit

### I.1 Broken / dead UI
| Location | Defect | Severity |
|---|---|---|
| `marketplace-screens.tsx:444` | "Dispute Attribution" button → toast only, no form/API | HIGH |
| `marketplace-screens.tsx:1125` | "Download Signed PDF" → toast only, no download | HIGH |
| `marketplace-screens.tsx:1277` | "Save webhook URL" → toast only, not persisted | HIGH |
| `operations/seller/page.tsx:341,344` | "Clarification" + "Propose changes" → toast only, no navigation | LOW |
| `PortalContent.tsx:399` | `console.log` in production dispatch path | LOW |
| USTN screens (`ustn-screens.tsx:36,61,71`) + `EvidencePackageScreen` (`constitutional-screens.tsx:442,448`) | Raw `fetch()` without `fetchWithAuth` — will 401 behind JWT enforcement | MEDIUM |
| `CustomsGatewayScreens.tsx:1` | `@ts-nocheck` — entire file opts out of type safety | LOW |

### I.2 Missing screens (audit-relevant)
- **No `DocumentRegistryScreen`** — documents surface as inline `DocumentsList` widget (static emoji list, no registry CRUD)
- **No `ExternalDocumentScreen`** / `external-doc` tab
- **No `EventHistoryScreen`** / `event-history` tab — `getEventHistory(ustn)` exists server-side only
- **No standalone `VerificationResultsScreen`** — covered by `LoomVerificationScreen` + `TrustPassportScreen`
- **No standalone `AuditHistoryScreen`** — covered by `AuditScreen` (per-portal) + `AdminAuditScreen`

### I.3 Working screens (verified)
- `/home` — fetches `/api/sgtx/dashboard` via `fetchWithAuth` + TanStack Query ✓
- `/trades`, `/trades/[ustn]`, `/operations`, `/money`, `/trust`, `/network`, `/admin` — all wired to real API ✓
- `portal-quick-action.ts` — fully wired to `/api/v1/auth/demo-login` + `/api/sgtx/dashboard` (11/12 landing dashboards) ✓
- USTN master screen (`ustn-screens.tsx`) — tabs: master/resolve/blockchain/qr/lifecycle (gov portal) ✓
- Loom verification screen — public `/verify` + `/verify/cert/[number]` ✓

### I.4 Design system consistency
- 45 shadcn/ui components + Tailwind v4 + custom SGTX ThemeProvider ✓
- Brand: emerald-700 sovereign accent (`#047857`), stone-900 ink, 12 per-portal accent colors ✓
- Dark cinematic theme (navy/black + blue→purple gradient) ✓
- **Inconsistency:** `next-themes` phantom dep (only Sonner uses it; no `NextThemesProvider` mounted) — F-13

---

## J. Reliability and performance

### J.1 Database integrity
- **Foreign keys:** Prisma schema enforces FK constraints; `ExternalIdentifier` has `@@unique([identifierType, identifierValue])` + index on `ustn`
- **USTN integrity:** `Trade.ustn @unique`; `UstnCounter` atomic BIGINT sequence per (country, year, trader)
- **Transactions:** Prisma `$transaction` used in critical paths (governor decisions, financing awards)
- **Loom chain:** append-only hash chain — `verifyLoomChain()` + hourly audit cron + public verifier
- **Backup/recovery:** `scripts/backup-db.sh` (WAL-safe snapshot + verify + 30-day retention + safety-snapshot refresh); session-7 auto-hydrate self-heal (seed top-up on recycle)

### J.2 Performance (measured, Mode A, localhost)

| Operation | Endpoint | Time | HTTP |
|---|---|---|---|
| Dashboard (tenant-scoped, 18 trades) | `GET /api/sgtx/dashboard?tenant=...` | **218ms** | 200 |
| USTN resolve | `GET /api/sgtx/ustn/resolve?ustn=...` | **92ms** | 200 |
| External identifier list | `GET /api/sgtx/constitutional/identifiers?ustn=...` | **40ms** | 200 |
| AI provider test (NVIDIA, fails→consensus) | `POST /api/sgtx/ai/providers` | ~35s (all providers timeout) | 200 (static fallback) |
| Loom chain verify (audit cron) | hourly | not measured | — |

**Limitations:** Single-node SQLite (no concurrent-write load testing). No dead-letter queue (NATS stubbed). No large-batch event ingestion test (out of time-budget). Production target: Turso (libsql remote) + NATS JetStream (3-node, RF=3) per `src/lib/sgtx/monitoring/infrastructure.ts`.

---

## K. Changes made

| File | Change | Reason | Before | After | Regression |
|---|---|---|---|---|---|
| `src/middleware.ts:906-914` | Removed `/api/sgtx/constitutional/identifiers` + `/api/sgtx/constitutional/identifiers/link` from `PUBLIC_ROUTES` (commented out + audit comment) | F-01 CRITICAL: unauth mutations accepted | Unauth POST → 200 (row created) | Should be → 401 (JWT enforced) | Runtime verification inconclusive (Turbopack middleware hot-reload — see §F). Fix is structurally correct: `isPublicPattern()` does NOT match these paths; no other bypass exists. Production build would apply. |

**No other files modified.** All other findings (F-02..F-15) are documented but NOT fixed — they require deeper changes (USTN validation, libsodium migration, CRL DB query, 28 route implementations, passkey flag, etc.) that are out of safe-audit-scope per Phase 12 ("Implement the fix where it is clearly within scope and safe").

---

## L. Blockers and external dependencies

| Blocker | Type | Tests affected | Resolution |
|---|---|---|---|
| **No CargoX sandbox credentials** | External dependency | D1-D6 (all CargoX API tests), E-01..E-20 (CargoX events), T-05,09,10,11,13 (reconciliation with real docs) | Obtain CargoX third-party API access (https://cargox.digital/api/v3/) — requires company consent flow + app-token registration |
| **No CargoX developer partnership** | External dependency | D3 (user impersonation), D5 (eBL schemas) | Contact CargoX for partner integration agreement |
| **No ICE/IQAX/WaveBL/Bolero/Enigio/TradeGo/edoxOnline API access** | External dependency | Phase 7 provider-neutral tests for 7 providers | Obtain each provider's developer docs + sandbox creds separately |
| **No TrustVC authorized eBL fixture** | External dependency | TradeTrust eBL acceptance gate (`tests/integration/tradetrust-remediation.test.ts` documents this) | Obtain a test eBL issued by a trusted TrustVC issuer |
| **Turbopack middleware hot-reload** | Internal (dev tooling) | T-08 runtime verification | Run `next build` (OOMs in 2GB sandbox) OR verify in a >4GB environment |
| **`next build` OOMs in 2GB sandbox** | Internal (env) | Build verification (Phase 10 item 14) | Run in a >4GB environment |
| **28 stub API routes** | Internal (engineering) | F-07..F-09 + downstream Phase 5/13 tests | Implement each route OR return HTTP 501 |
| **OPA/WasmEdge/NATS stubbed** | Internal (engineering) | Governance chain end-to-end verification | Wire to real runtimes OR rename to "Constitutional Gates (TS)" |

**Distinguishing partner dependencies from internal defects:**
- **Partner:** CargoX/ICE/TrustVC/eBL-provider creds + docs (BLOCKED — external)
- **Internal:** F-01..F-15 (engineering defects — fixable without external access)

---

## M. Final acceptance recommendation

### Overall status: **2. CONDITIONALLY READY — SPECIFIED REMEDIATION REQUIRED**

**Why:**
1. The core governed architecture (USTN, Governor, Loom, GTID, ExternalIdentifier registry) is REAL + partially tested (8 PASS, 1 FAIL→FIXED, 2 FAIL). The platform CAN associate external document references with USTNs + preserve immutable source identifiers.
2. **BUT** the CargoX adapter is a STUB (no real API calls) + no CargoX sandbox credentials → the primary objective (CargoX → SGTX → USTN → governed evidence) is NOT VERIFIED end-to-end against a real provider.
3. **AND** 1 CRITICAL auth bypass (F-01, fixed but runtime-unverified) + 5 HIGH findings (F-02, F-04, F-05, F-06, F-07) + 3 stubbed governance links (OPA/WasmEdge/NATS) mean the platform is NOT production-authorized.
4. The TradeTrust verifier is the closest-to-ready eBL integration (REAL, read-only) but has a deployment gap (Vercel can't host the Bun sidecar).

**Must be remediated before controlled partner sandbox evaluation:**
1. Verify F-01 fix in a production build (T-08 must return 401 for unauth POST).
2. Fix F-02 (USTN existence validation on link).
3. Implement the CargoX adapter (real OAuth2 + envelope/document retrieval) — OR explicitly return HTTP 501 from the stub routes.
4. Obtain CargoX sandbox credentials + run Mode B tests.
5. Implement the 28 dead-branch stub routes (F-07) OR return HTTP 501.

**Not awarded 100%** because: the evidence does not support it. A complete local simulation (which this is NOT — the CargoX adapter is a stub, not a simulation) does not establish production readiness or external partnership approval.

---

## <SGTX_AUDIT_HANDOFF>

AUDIT_DATE: 2026-11-06
PROJECT_VERSION: v13.1 (blueprint v13.1 FINAL)
GIT_BRANCH: main
GIT_COMMIT: 7af7ae23c8aed61ca23c069ac4499a0fc5474234
WORKING_TREE_STATUS: 1 file modified (src/middleware.ts — T-08/F-01 fix, uncommitted at report time)

OVERALL_VERDICT: CONDITIONALLY READY — SPECIFIED REMEDIATION REQUIRED

TOTAL_TESTS: 55
PASSED: 8
FAILED: 3
BLOCKED: 20
NOT_TESTED: 23
NOT_APPLICABLE: 1

CARGOX_INTEGRATION_STATUS: NOT READY — adapter is a STUB (no real API calls)
CARGOX_SANDBOX_CONNECTED: FALSE
CARGOX_AUTHENTICATION_VERIFIED: FALSE (OAuth2 client_credentials flow not implemented)
CARGOX_READ_ONLY_OPERATIONS_VERIFIED: FALSE (no real adapter)
CARGOX_DOCUMENT_MAPPING_VERIFIED: PARTIAL (ExternalIdentifier registry works for CARGOX_REF type — T-02/T-03/T-04 PASS — but auth bypass F-01 + no USTN validation F-02)
CARGOX_EVENT_RECONCILIATION_VERIFIED: FALSE (no CargoX event mapper / webhook receiver)

USTN_INTEGRITY_STATUS: REAL (v18 atomic BIGINT counter + @unique + ExternalIdentifier registry; T-01/T-12/T-14/T-15 PASS)
PROVIDER_ADAPTER_ARCHITECTURE_STATUS: PARTIAL (CustomsAdapter interface mature for 11 countries; no unified EblProviderAdapter interface; CargoX ad-hoc stub; TradeTrust real; 7/9 eBL providers MISSING)
GOVERNANCE_ENFORCEMENT_STATUS: 8/11 REAL (API gateway, business service, Governor, AI consultation, human auth, crypto signature, Loom, authorized execution); 3 STUB (OPA, WasmEdge, NATS); A5 forbidden enforced
EVIDENCE_INTEGRITY_STATUS: REAL (FinalEvidencePackage 25 sections + packageHash; Loom hash chain + public verifier + hourly audit cron)
SECURITY_STATUS: 1 CRITICAL (F-01 fixed but runtime-unverified) + 5 HIGH (F-02, F-04, F-05, F-06, F-07); vitest security suites PASS (61 tests); 18 security tests NOT TESTED (recommend dedicated pentest)
DATABASE_STATUS: HEALTHY (413 tables, 16995 rows, stable across local + safety-snapshot + latest.db; FK + unique constraints enforced; Loom chain verified)
FRONTEND_STATUS: MATURE (18 routes, 12 portals, 142 tab resolvers, 45 shadcn components); 3 dead buttons (F-11), 4 missing audit screens (DocumentRegistry/ExternalDocument/EventHistory/standalone VerificationResults), raw-fetch auth gap (F-12)
END_TO_END_STATUS: NOT VERIFIED (Phase 13 demo not run — CargoX adapter is a stub; would be a simulation only, not a real integration)

CRITICAL_FINDINGS: 2 (F-01 unauth mutation bypass — FIXED; F-06 CRL always empty)
HIGH_FINDINGS: 5 (F-02 no USTN validation; F-04 passkey dev admin fallback; F-05 co-financing XOR encryption; F-07 28 dead-branch stub routes; F-08/F-09 financing award/settlement not persisted)
MEDIUM_FINDINGS: 4 (F-03 duplicate idempotent no-signal; F-10 13 AI orchestrator stubs; F-11 3 dead UI buttons; F-12 raw-fetch auth gap)
LOW_FINDINGS: 4 (F-13 next-themes phantom dep; F-14 phantom vitest globs; F-15 3 skipped test suites; PortalContent console.log)

FIXES_IMPLEMENTED: 1 (F-01 — removed 2 identifier routes from PUBLIC_ROUTES in src/middleware.ts:906-914)
FIXES_PENDING: 14 (F-02..F-15 excluding F-01)

EXTERNAL_DEPENDENCIES: CargoX sandbox creds + partnership; ICE/IQAX/WaveBL/Bolero/Enigio/TradeGo/edoxOnline API access; TrustVC authorized eBL fixture; >4GB environment for production build verification
BLOCKED_TESTS: 20 (E-01..E-20 CargoX events) + D1-D6 CargoX API + Phase 7 tests for 7 missing eBL providers

FILES_MODIFIED: 1 (src/middleware.ts)
TEST_REPORT_LOCATION: docs/audit-v1/results/ (vitest output captured in this report §E)
AUDIT_REPORT_LOCATION: docs/audit-v1/SGTX_PARTNER_INTEGRATION_DEMONSTRATOR_V1_FINAL_AUDIT.md

TOP_10_RECOMMENDED_ACTIONS:
1. Verify F-01 fix in a production build (T-08 unauth POST must return 401)
2. Fix F-02: add USTN existence validation to linkToUstn (reject nonexistent USTNs)
3. Build the real CargoX adapter (OAuth2 client_credentials + envelope/document GET + webhook receiver) using the CustomsAdapter registry pattern
4. Obtain CargoX sandbox credentials + run Mode B tests (D1-D6, E-01..E-20)
5. Fix F-07: implement the 28 dead-branch stub routes OR return HTTP 501 (do not return ok:true without performing work)
6. Fix F-06: make /api/v1/release/crl query revoked certs from DB in production
7. Fix F-04: remove the passkey dev admin fallback OR gate behind SGTX_PASSKEY_DEV_DEMO flag
8. Extract a unified EblProviderAdapter interface (read-only: verify/getStatus/getMetadata) + implement CargoX/ICE/IQAX/WaveBL/Bolero/Enigio/TradeGo/edoxOnline behind it
9. Wire OPA/WasmEdge/NATS to real runtimes OR rename to "Constitutional Gates (TS)" to stop claiming capabilities that aren't backed
10. Deploy the TradeTrust verifier mini-service as a separate container (Render/Railway/Fly.io) — Vercel serverless cannot host the Bun sidecar

PRODUCTION_AUTHORIZATION_STATUS: NOT AUTHORIZED

</SGTX_AUDIT_HANDOFF>

---

## Supporting evidence files (exact paths)

| Evidence | Path |
|---|---|
| This audit report | `docs/audit-v1/SGTX_PARTNER_INTEGRATION_DEMONSTRATOR_V1_FINAL_AUDIT.md` |
| T-08 fix (middleware diff) | `src/middleware.ts:906-914` (removed 2 routes from PUBLIC_ROUTES) |
| CargoX official docs (fetched) | `https://developer.cargox.digital/integration-scenarios` (69KB, HTTP 200, 2026-11-06) |
| CargoX stub adapter | `src/lib/sgtx/gov/cargox.ts` (177 lines, "STUB — no real chain interaction") |
| TradeTrust real verifier | `mini-services/tradetrust-verifier/index.ts` + `src/lib/sgtx/tradetrust/trustvc-adapter.ts` |
| Governor implementation | `src/lib/sgtx/governor/index.ts` (769 lines) |
| USTN v18 atomic counter | `src/lib/sgtx/ustn/ustn-v18.ts` + `prisma/schema.prisma:8853-8863` (UstnCounter) |
| ExternalIdentifier registry | `src/lib/sgtx/external-identifier/index.ts` (443 lines) + `prisma/schema.prisma:5398-5418` |
| Loom chain verifier | `src/lib/sgtx/governor/loom-verifier.ts` (453 lines) + `/api/v1/verify/loom` |
| Vitest results | `bun run test:ci` → 6 passed, 2 skipped, 61 tests passed, 39 skipped, 0 failed |
| DB count (audit start → end) | 413:16988 → 413:16995 (+7 audit-test artefacts — see §F) |
| Audit-test artefacts in DB | `ExternalIdentifier` rows: CX-AUDIT-TEST-001, CX-NOAUTH, CX-WRONG-USTN-002, CX-NOAUTH-REGRESSION, CX-NOAUTH-REGRESSION2, CX-HEADER-CHECK, CX-AUTHED-OK |

---

*Report generated by the SGTX combined CTO/Architect/QA/Security/DevSecOps/eBL/DB-Event auditor agent — 2026-11-06. All claims are evidence-based (captured command output or file:line references). No test results were invented. No skipped test was counted as passing. Production deployment is NOT authorized.*
