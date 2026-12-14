import { NextRequest, NextResponse } from "next/server";
import { verifyTokenEdge } from "@/lib/v1/auth-edge";

// ============ Edge-compatible JWT verification ============
// SGTX Final Acceptance Corrections §1: the edge-compatible verifier is
// defined ONCE in `src/lib/v1/auth-edge.ts` and imported by both the
// middleware AND any route handler that needs to re-verify the JWT
// (defense-in-depth). This ensures the middleware and route handler
// token-verification semantics cannot silently diverge.
//
// The shared verifier:
//   • Fails closed in production when SGTX_SESSION_SECRET or
//     SGTX_REFRESH_SECRET is unset or empty (no dev-secret fallback
//     in production).
//   • Uses the Web Crypto API (SubtleCrypto) — no Node `crypto` module,
//     so it runs on the Edge Runtime.
//   • Restricts the imported CryptoKey to "verify" usage only (defence-
//     in-depth: even if the key object were exfiltrated, it could not
//     be used to mint new tokens).
//   • Caches the imported key across requests (perf optimization).

const isProd = process.env.NODE_ENV === "production";

// ============ Public routes ============
const PUBLIC_ROUTES = new Set([
  "/api/sgtx/health",
  "/api/sgtx/health/ready",
  "/api/sgtx/openapi",
  "/api/sgtx/status",
  // Inngest webhook endpoint — MUST be public so Inngest can deliver jobs.
  // Signature verification happens inside the route handler
  // (src/app/api/inngest/route.ts checks x-inngest-signature).
  "/api/inngest",
  "/api/sgtx/ustn/verify",
  "/api/sgtx/ustn/lifecycle",
  "/api/sgtx/governor/verify-loom",
  "/api/sgtx/trust-passport/verify",
  "/api/sgtx/trust-passport/public-key",
  "/api/sgtx/release/authorization",
  "/api/sgtx/release/crl",
  "/api/sgtx/release/webhook",
  "/api/sgtx/shipping-lines",
  "/api/sgtx/tenants",
  "/api/sgtx/banks",
  "/api/sgtx/address/autocomplete",
  "/api/sgtx/gtid/resolve",
  "/api/sgtx/gtid/autocomplete",
  "/api/sgtx/gtid/sanctions-badge",
  "/api/sgtx/gtid/trust-explanation",
  "/api/sgtx/ustn/autocomplete",
  "/api/sgtx/ustn/resolve",
  "/api/sgtx/ustn/generate",
  "/api/sgtx/port",
  "/api/sgtx/corridor",
  "/api/sgtx/tcn/corridor/list",
  "/api/sgtx/tcn/corridor/[code]",
  "/api/sgtx/ai/hs-code",
  // Part 32 — Add-On 9: Demurrage & Detention Management (CCL-006)
  // Public read endpoints only. POST mutation routes (track, calculate,
  // dispute) were REMOVED from PUBLIC_ROUTES by Task 6-D (P0 SECURITY FIX):
  // they are tenant-scoped mutations (write demurrage tracking rows, compute
  // fee outcomes that may persist, file disputes) and must NOT be callable
  // unauthenticated. They are now JWT + CSRF-gated by the standard protected
  // path below. The dynamic [ustn] GET route is still matched by isPublicPattern
  // — but that regex now excludes the three literal mutation sub-route names.
  "/api/sgtx/demurrage",
  "/api/sgtx/demurrage/forecast",
  // "/api/sgtx/demurrage/track",      // removed — POST mutation (Task 6-D)
  // "/api/sgtx/demurrage/calculate",  // removed — POST mutation (Task 6-D)
  "/api/sgtx/demurrage/alerts",
  // "/api/sgtx/demurrage/dispute",    // removed — POST mutation (Task 6-D)
  "/api/sgtx/demurrage/port-free-time",
  // Add-Ons 14–18 (CCL-008) — tenant-scoped by query param / body. Same
  // pattern as demurrage: demo portal has no session cookie, so these must
  // be public. Rate-limited by the anonymous API bucket (50 req/min) above.
  // Add-On 14: Currency Risk Management
  "/api/sgtx/currency-risk/exposure",
  "/api/sgtx/currency-risk/recommendations",
  "/api/sgtx/currency-risk/hedge",
  // Add-On 15: Government API Sandbox
  "/api/sgtx/gov-sandbox/apis",
  "/api/sgtx/gov-sandbox/test",
  "/api/sgtx/gov-sandbox/results",
  // Add-On 16: FTA Preference Management
  "/api/sgtx/fta/preferences",
  "/api/sgtx/fta/claim",
  "/api/sgtx/fta/claims",
  // Add-On 17: Piracy & Security Risk Engine (maritime scope)
  "/api/sgtx/security/incidents",
  "/api/sgtx/security/corridor-score",
  "/api/sgtx/security/incident",
  // Add-On 18: Trade Compliance Calendar
  "/api/sgtx/compliance-calendar/events",
  "/api/sgtx/compliance-calendar/event",
  "/api/sgtx/compliance-calendar/complete",
  // CCL-008: Add-Ons 19-26 routes
  "/api/sgtx/cargo-insurance/providers",
  "/api/sgtx/cargo-insurance/policy",
  "/api/sgtx/cargo-insurance/policies",
  "/api/sgtx/trade-finance/document",
  "/api/sgtx/trade-finance/documents",
  "/api/sgtx/trade-finance/verify",
  "/api/sgtx/back-to-back-lc/list",
  "/api/sgtx/force-majeure/events",
  "/api/sgtx/force-majeure/claims",
  "/api/sgtx/shippers-declaration/list",
  "/api/sgtx/terminal/integrations",
  "/api/sgtx/terminal/event",
  "/api/sgtx/terminal/events",
  "/api/sgtx/payment-guarantee/status",
  "/api/sgtx/demurrage-dispute/list",
  "/api/sgtx/bonds/sufficiency-check",
  // Part 32 — Add-On 10: Broker Liability & Insurance
  "/api/sgtx/broker-liability/list",
  "/api/sgtx/broker-liability/verify",
  "/api/sgtx/broker-liability/performance",
  // Part 32 — Add-On 11: Customs Valuation Intelligence
  "/api/sgtx/valuation/calculate",
  "/api/sgtx/valuation/market-price",
  // "/api/sgtx/valuation/dispute",    // removed — POST mutation (Task 6-D)
  "/api/sgtx/valuation/disputes",
  // Part 32 — Add-On 12: Cold Chain Quality Management
  "/api/sgtx/cold-chain/pti",
  "/api/sgtx/cold-chain/reading",
  "/api/sgtx/cold-chain/anomalies",
  "/api/sgtx/cold-chain/compliance",
  // Part 32 — Add-On 13: Inspection Agency Accreditation
  "/api/sgtx/inspection/accreditations",
  "/api/sgtx/inspection/accredit",
  "/api/sgtx/inspection/performance",
  // §19 + §20 — Country Payment Profiles + Finance Approval Matrix
  // Public read endpoints: country payment rails, open banking, crypto legal
  // status, FX controls, + finance-approval checklist. Banks + PFIs query
  // these to verify what's needed before approving finance. Rate-limited by
  // the anonymous API bucket (50 req/min).
  "/api/sgtx/payments/summary",
  "/api/sgtx/payments/country",
  "/api/sgtx/payments/finance-checklist",
  "/api/sgtx/payments/route",
  // §17 + §18 — HS Code Database export (WCO HS 2022, 4,479 entries).
  // Public read endpoint: streams the full database as CSV or JSON with
  // optional filtering by chapter/section/category. Default scope = produce
  // subset (chapters 7,8,9,10,11,12 = fresh + frozen + fruits + vegetables
  // + grains + milling + oilseeds). Banks, customs brokers, and labs query
  // this to verify commodity codes; static copies also at /downloads/.
  "/api/sgtx/hs-codes/export",
  // §20 — Worldwide Ports Database export (UN/LOCODE + IATA + WCO).
  // Public read endpoint: streams the full ports/airports/land-ports database
  // as CSV or JSON with optional filtering by country/type/region.
  // 357 entries across 97 countries covering all continents.
  "/api/sgtx/ports/export",
  // §12 — Worldwide Shipping Lines + Vessels + Alliances + Services Database
  // export (40 lines + 88 vessels + 3 alliances + 34 services). Public read
  // endpoint: streams CSV or JSON by entity (lines|vessels|alliances|
  // services|all) with optional country filter (by HQ for lines, by flag for
  // vessels). Shipping Line portal + LSP + Logistics dashboards query this
  // to populate POL/POD dropdowns + vessel tracking URLs + B/L carrier
  // lookup; static copies also at /downloads/sgtx-shipping-*.csv + .json +
  // sgtx-vessels.csv + .json. IMO + MMSI are PUBLIC identifiers per IMO
  // Resolution A.600(15) + ITU-R M.585.
  "/api/sgtx/shipping/export",
  // §16.8.6.11 — Platform Admin Control Panel (read-only display data).
  // Admin MUTATIONS (suspend tenant, toggle flag, multisig ceremony) go
  // through the Governor + require 3-of-5 multisig — NOT this route.
  "/api/sgtx/admin/control-panel",
  // CCL-004: Portal rendering routes — needed for the demo portal to load.
  // (readiness, integrations, inbox are read-only tenant data scoped by
  // query param; the demo login has no session cookie so these must be
  // public for the portal shell to render)
  //
  // P0 SECURITY FIX (session-6, AUDIT-CROSS-PORTAL): /api/sgtx/dashboard
  // REMOVED from PUBLIC_ROUTES. When public, middleware skipped JWT
  // verification → never injected x-tenant-gtid → the route's IDOR check
  // (`if (callerGtid && callerGtid !== tenant)`) short-circuited on null →
  // any unauthenticated caller could read ANY tenant's full dashboard
  // incl. banking credentials (bankSwift, bankName, bankAccountNo, iban).
  // All callers are client-side ('use client' + fetchWithAuth or
  // cookie-bearing fetch); anonymous PortalShell already handles !r.ok →
  // empty data gracefully. Authenticated cookies still pass through.
  "/api/sgtx/readiness",
  "/api/sgtx/integrations",
  "/api/sgtx/inbox/summary",
  "/api/sgtx/trade-readiness",
  "/api/sgtx/trade-request/readiness",
  "/api/sgtx/trade-request/completeness-map",
  "/api/sgtx/trade-request/why-asking",
  "/api/sgtx/trade-request/priority-profile",
  "/api/sgtx/trade-request/express-parse",
  "/api/sgtx/trade-request/documentation-requirements",
  "/api/sgtx/trade-request/compliance-check",
  "/api/sgtx/trade-request/special-instructions",
  "/api/sgtx/seller/quote-viability",
  "/api/sgtx/seller/change-impact",
  "/api/sgtx/seller/contract-readiness",
  "/api/sgtx/seller/control-tower",
  // CCL-007: GRiRE routes
  "/api/sgtx/grire/country-profile",
  "/api/sgtx/grire/tariff",
  "/api/sgtx/grire/required-docs",
  "/api/sgtx/grire/cold-chain",
  "/api/sgtx/grire/fta-preference",
  "/api/sgtx/grire/full-report",
  "/api/sgtx/grire/discover",
  // CCL-006 / Part 31: Bond Management — READ-ONLY endpoints public for demo portal.
  // MUTATION endpoints (create, allocate, release, renew, [id]) are NO LONGER public —
  // they require authenticated sessions. P0 SECURITY FIX: removed mutation endpoints
  // from PUBLIC_ROUTES to prevent unauthenticated operations.
  "/api/sgtx/bonds/list",
  "/api/sgtx/bonds/verify",
  "/api/sgtx/bonds/calculate",
  "/api/sgtx/bonds/status",
  // CCL-009: Trade Cost Engine + Payment Evidence + Reefer Power + Trade Events
  // (Parts XI-XVI) — tenant-scoped by query param/body (same pattern as the
  // demurrage + bond routes above; demo portal has no session cookie so these
  // must be public). Rate-limited by the anonymous API bucket (50 req/min).
  "/api/sgtx/trade-cost/calculate",
  "/api/sgtx/trade-cost/obligations",
  "/api/sgtx/payment-evidence/submit",
  "/api/sgtx/payment-evidence/validate",
  "/api/sgtx/payment-evidence/match",
  "/api/sgtx/reefer-power/track",
  "/api/sgtx/reefer-power/calculate",
  "/api/sgtx/trade-events/record",
  "/api/sgtx/trade-events/list",
  // P0 SECURITY FIX (CERT-36): /api/sgtx/debug-env removed from PUBLIC_ROUTES.
  // It was a public config-status endpoint that disclosed which integrations
  // are configured (info disclosure). Now auth-gated by middleware + admin
  // role check in the route handler.
  "/api/v1/auth/login",
  "/api/v1/auth/refresh",
  "/api/v1/auth/mfa",
  "/api/v1/auth/logout",
  "/api/v1/auth/passkey",
  "/api/v1/auth/recovery",
  "/api/v1/auth/demo-login",
  "/api/v1/auth/sso/authorize",
  "/api/v1/auth/sso/callback",
  "/api/v1/auth/sso/status",
  "/api/v1/onboarding",
  "/api/v1/onboarding/start",
  "/api/v1/onboarding/step",
  "/api/v1/onboarding/complete",
  // ============ v17 §3.5 — Public Loom Verification (public, rate-limited 10 req/min/IP) ============
  "/api/v1/verify/loom",
  // ============ v17 §3.5 — Public GTID/USTN resolution (already public via /api/sgtx/* mirrors) ============
  "/api/v1/gtid/resolve",
  "/api/v1/ustn/track",
  // ============ v17 §11 — Service Capability Model (public read endpoints for buyer wizard) ============
  "/api/sgtx/service-capabilities",
  "/api/sgtx/service-capabilities/match",
  // ============ v17 §6 — Lab/QC enforcement (public read endpoints for buyer wizard) ============
  "/api/sgtx/lab-tests/mandatory",
  "/api/sgtx/lab-tests/providers",
  "/api/sgtx/lab-tests/price-range",
  "/api/sgtx/qc-inspections/providers",
  "/api/sgtx/qc-inspections/price-range",
  // ============ v17 §15 — Governor Gates registry ============
  // NOTE (Task 6-D, P0 SECURITY FIX): the route file exposes BOTH a GET
  // (registry list — public read for transparency) AND a POST (validate
  // gates against a trade/quote/contract context — a mutation that runs
  // the gate engine + records results). The path stays in PUBLIC_ROUTES so
  // the GET handler remains public, BUT the middleware's public-route
  // fast-path is skipped for non-GET methods via METHOD_AWARE_PUBLIC_ROUTES
  // (defined below) — POST/PUT/PATCH/DELETE on this path now require a
  // verified JWT + CSRF token.
  "/api/sgtx/governor/gates",
  // ============ v17 §26 — Incoterm Engine (public read for buyer wizard + seller workflow) ============
  // All 11 incoterms × 3 modes (A/B/C) × fee calc × document requirements ×
  // validation. Public so the demo portal can call without a session cookie.
  // Rate-limited by the anonymous API bucket (50 req/min) above.
  "/api/sgtx/incoterm-engine",
  "/api/sgtx/incoterm-engine/fees",
  "/api/sgtx/incoterm-engine/documents",
  "/api/sgtx/incoterm-engine/modes",
  "/api/sgtx/incoterm-engine/validate",
  // ============ v17 §20 — Unified Compliance Engines (Task P3b) ============
  // 12 new engines + 1 unified route — all public read so the demo portal
  // (which has no session cookie) can call them from the buyer wizard +
  // seller workflow + Trade Command Center. Tenant scoping is by query
  // param / body (ustn, hsCode, origin, dest). Rate-limited by the
  // anonymous API bucket (50 req/min).
  "/api/sgtx/engines",
  "/api/sgtx/engines/classification",
  "/api/sgtx/engines/origin",
  "/api/sgtx/engines/trade-agreement",
  "/api/sgtx/engines/license",
  "/api/sgtx/engines/permit",
  "/api/sgtx/engines/certificate",
  "/api/sgtx/engines/sps",
  "/api/sgtx/engines/tbt",
  "/api/sgtx/engines/controlled-goods",
  "/api/sgtx/engines/customs-valuation",
  "/api/sgtx/engines/true-landed-cost",
  "/api/sgtx/engines/document-consistency",
  // ============ v17 §20.6 — Jurisdiction Fabric (16 jurisdiction types) ============
  // Public read endpoints (list types, get detail/hierarchy, get applicable
  // rules filtered by HS code) + POST conflict resolution (Sovereign
  // Jurisdiction Supremacy — strictest rule wins). Tenant scoping not
  // required — the fabric is global reference data. Rate-limited by the
  // anonymous API bucket (50 req/min).
  "/api/sgtx/jurisdiction-fabric",
  "/api/sgtx/jurisdiction-fabric/resolve",
  // ============ v17 §23.1 — Trust Flywheel (7 moat layers) ============
  // Public read endpoints — aggregate platform metrics (trade memory event
  // count, trust passports issued, TRI avg, graph nodes/edges, government
  // integrations active, financing transparency score, non-custodial
  // attestations). No tenant scoping — the flywheel is the platform moat.
  "/api/sgtx/trust-flywheel",
  // ============ v17 §24 Phase 4 — Global Expansion (Task P4a) ============
  // Public read + write endpoints for All-World Country Adapter Architecture,
  // Sovereign Nodes + Mutual USTN Recognition. All public for the demo portal
  // (no session cookie). Tenant scoping via body/query (country_code, ustn,
  // node_id, region). Rate-limited by the anonymous API bucket (50 req/min).
  "/api/sgtx/all-world-adapters",
  "/api/sgtx/all-world-adapters/configure",
  "/api/sgtx/sovereign-nodes",
  "/api/sgtx/sovereign-nodes/deploy",
  "/api/sgtx/mutual-ustn",
  "/api/sgtx/mutual-ustn/verify",
  "/api/sgtx/mutual-ustn/resolve",
  // ============ v17 §18.26 — Public Verification & Health Endpoints (Task P4d) ============
  // Public, unauthenticated, rate-limited endpoints per §18.26 — OpenAPI
  // spec, platform status, public keys, public endpoint index. Plus the
  // /api/v1/* mirror surface (verify/loom, gtid/resolve, ustn/track,
  // evidence/package — already in PUBLIC_ROUTES above). Rate-limited
  // by each route's in-memory limiter (100 req/min/IP for status + keys,
  // 50 req/min/IP for openapi.json + public-endpoints, 10 req/min/IP for
  // verify/loom — see each route file for the specific limit).
  "/api/v1/openapi.json",
  "/api/v1/status",
  "/api/v1/keys",
  "/api/v1/public-endpoints",
  "/api/v1/blueprint",
  "/api/v1/constitution",
  "/api/sgtx/constitution",
  "/api/v1/kyb/tiers",
  "/api/sgtx/kyb/tiers",
  "/api/v1/onboarding/wizard",
  "/api/sgtx/onboarding/wizard",
  "/api/v1/ustn/format",
  "/api/sgtx/ustn/format",
  "/api/v1/workflow/buyer",
  "/api/sgtx/workflow/buyer",
  "/api/v1/workflow/cfr",
  "/api/sgtx/workflow/cfr",
  "/api/v1/workflow/seller",
  "/api/sgtx/workflow/seller",
  "/api/v1/workflow/negotiation",
  "/api/sgtx/workflow/negotiation",
  "/api/v1/workflow/finance",
  "/api/sgtx/workflow/finance",
  "/api/v1/workflow/service-provider",
  "/api/sgtx/workflow/service-provider",
  "/api/v1/workflow/physical-execution",
  "/api/sgtx/workflow/physical-execution",
  "/api/v1/workflow/settlement",
  "/api/sgtx/workflow/settlement",
  "/api/v1/reference/consolidated",
  "/api/sgtx/reference/consolidated",
  // World Trade Reference Hub — public read-only access to all 18 reference
  // databases (countries, ports, airports, FX, HS tariffs, sanctions, MRL, etc.)
  // Rate-limited 60 req/min per IP at the route level.
  "/api/sgtx/reference/hub",
  // 12-Portal Audit Matrix — public read-only access to the aggregate
  // audit results (per-portal health, fixes, gaps). Rate-limited 60 req/min/IP.
  "/api/sgtx/portal-audit/matrix",
  // TRADETRUST P0 REMEDIATION (SGTX mandate §1):
  // The previous blanket registration of `/api/sgtx/tradetrust/verify`
  // made the POST verification endpoint PUBLIC — i.e. it bypassed
  // authentication entirely. A request header supplied by the caller
  // is not proof of identity. We now expose ONLY the GET documentation
  // path; POST requires a verified SGTX access JWT (enforced inside
  // the route handler via verifyToken()). The route also rejects the
  // untrusted `x-tenant-gtid` header fallback.
  // The method-aware GET exception is implemented in `isPublicPattern`.
  // AI Consensus Voting endpoint — public read for GET (docs), POST is
  // Governor-enforced (mutation). Used to demonstrate the answer-based
  // voting upgrade over the existing A2/A3 heuristic-winner.
  "/api/sgtx/ai/consensus-vote",
  // Database Recommendations — public read-only access to the algorithmic
  // consensus analysis (COO + CTO + PM) of databases to download next.
  "/api/sgtx/reference/recommendations",
  "/api/v1/identity/access",
  "/api/sgtx/identity/access",
  // ============ v21.4 — Technology Provider Integration Framework (TPIF) ============
  // Public on purpose: these are the POC demonstration endpoints for
  // technology providers (TradeTrust, Enigio, CargoX, SGS, Eurofins, Trella,
  // …) evaluating integration. SECURITY REVIEW:
  //   • GET  /api/v1/tech-providers            — read-only registry (100/min/IP)
  //   • GET  /api/v1/tech-providers/poc/runs   — read-only evidence list (100/min/IP)
  //   • GET  /api/v1/audit/full                — read-only structural audit (30/min/IP)
  //   • POST /api/v1/tech-providers/orchestrate — PURE COMPUTATION (jurisdiction
  //     plan from the request body; no tenant data read, nothing persisted)
  //   • POST /api/v1/tech-providers/poc         — SIMULATED orchestration run
  //     (12/min/IP at the route). Writes ONLY a TechProviderPocRun evidence
  //     row with the caller-supplied scenario parameters — no tenant PII, no
  //     live trade data, every artifact explicitly marked simulated:true.
  //     When adapters go live, this endpoint will move behind auth.
  "/api/v1/tech-providers",
  "/api/v1/tech-providers/orchestrate",
  "/api/v1/tech-providers/poc",
  "/api/v1/tech-providers/poc/runs",
  "/api/v1/audit/full",
  // v18 §5.2.9 — Public USTN verification (no auth required; 60 req/min/IP)
  "/api/v1/verify/ustn",
  // v18 §8.3.1 — Public release authorization + CRL (terminal queries, no auth)
  "/api/v1/release/authorization",
  "/api/v1/release/crl",
  // ============ v18 §4.12.4 — Trust Passport endpoints ============
  // GET /v1/trust/passport/{gtid} requires auth (caller must be owner or
  // have consent). The route returns 401 for unauthenticated callers.
  // POST /v1/trust/share + POST /v1/trust/revoke also require auth.
  // GET /v1/trust/verify/{token} is PUBLIC (token = capability token).
  // The actual dynamic path matching is in isPublicPattern() below.
  // ============ v17 §3.5 — SAR FIU Filing (Task P4d) ============
  // Public read endpoints — the SAR id acts as a capability token (only
  // someone who has the SAR id can query its filing status / report).
  // POST /file is public for the demo portal compliance dashboard. Rate-
  // limited by the anonymous API bucket (50 req/min).
  "/api/sgtx/sar/file",
  "/api/sgtx/sar/filing-history",
  "/api/sgtx/sar/[id]/status",
  "/api/sgtx/sar/[id]/report",
  // ============ v17 §20.111 — Digital Signature Legality (Task P4d) ============
  // Public read endpoints — the legality registry is global reference data.
  // POST /validate accepts a signature descriptor + country and returns
  // whether the signature meets the legal standard. Rate-limited by the
  // anonymous API bucket (50 req/min).
  "/api/sgtx/signature-legality",
  "/api/sgtx/signature-legality/validate",
  "/api/sgtx/signature-legality/requirements",
  // ============ v17 §20.110 — Data Localization (Task P4d) ============
  // Public read endpoints — the data residency registry is global reference
  // data. POST /check accepts a country + data type + proposed region and
  // returns whether the data can be stored in the proposed region. Rate-
  // limited by the anonymous API bucket (50 req/min).
  "/api/sgtx/data-localization",
  "/api/sgtx/data-localization/check",
  // ============ v17 §16 Phase 4 — Mobile Companion Apps + Voice + Customer Care (Task P4c) ============
  // Public so the demo portal + the React Native / Expo companion apps can
  // call without a session cookie. Tenant scoping is by body / query param
  // (userGtid, driverGtid, inspectorGtid, brokerGtid, sessionId). Rate-limited
  // by the anonymous API bucket (50 req/min) above. Per v17 §16.6 / §16.7 /
  // §16.8.12 — Voice Command API, Customer Care Chatbot, LSP Driver App,
  // QC Inspector App, CBR Document Receipt App.
  // Voice Command API (5 routes)
  // V21.2.10 P0 CONTAINMENT (2026-12-14, audit 3-c/3-d): the voice family
  // stays public for transcribe/interpret/history, but the EXECUTION
  // endpoints are money/authority mutations (§8.2, §18.1) and must never be
  // public. Handled in isPublicPattern below with an explicit exclusion.
  "/api/sgtx/voice/transcribe",
  "/api/sgtx/voice/interpret",
  // "/api/sgtx/voice/execute",   // removed — AI auto-execution of settlement approvals (V21.2.10 §18.1)
  "/api/sgtx/voice/biometric/verify",
  "/api/sgtx/voice/history",
  // Customer Care Chatbot (5 routes — collection + [id] sub-resources)
  "/api/sgtx/customer-care/session",
  "/api/sgtx/customer-care/session/[id]",
  "/api/sgtx/customer-care/session/[id]/message",
  "/api/sgtx/customer-care/session/[id]/impersonate",
  "/api/sgtx/customer-care/session/[id]/voip",
  // LSP Driver App (4 routes)
  "/api/sgtx/mobile/driver/assignments",
  "/api/sgtx/mobile/driver/milestone",
  "/api/sgtx/mobile/driver/navigation",
  "/api/sgtx/mobile/driver/sync",
  // QC Inspector App (3 routes)
  "/api/sgtx/mobile/inspector/jobs",
  "/api/sgtx/mobile/inspector/submit",
  "/api/sgtx/mobile/inspector/sync",
  // CBR Document Receipt App (3 routes)
  "/api/sgtx/mobile/broker/documents",
  "/api/sgtx/mobile/broker/acknowledge",
  "/api/sgtx/mobile/broker/sync",
  // ============ International Road Corridor Engine (Task CREATE-ROAD-LIB-APIS) ============
  // Public so the demo portal can call without a session cookie. Tenant
  // scoping is by body / query param (`ustn`, `corridorId`). Rate-limited
  // by the anonymous API bucket (50 req/min) above.
  "/api/sgtx/road/corridors",
  "/api/sgtx/road/corridors/[id]",
  "/api/sgtx/road/corridors/[id]/validate",
  "/api/sgtx/road/corridors/[id]/lock",
  "/api/sgtx/road/vehicles/validate",
  "/api/sgtx/road/drivers/validate",
  "/api/sgtx/road/dispatch/authorize",
  "/api/sgtx/road/borders/[id]/arrive",
  "/api/sgtx/road/borders/[id]/gate-in",
  "/api/sgtx/road/borders/[id]/customs",
  "/api/sgtx/road/borders/[id]/release",
  "/api/sgtx/road/borders/[id]/gate-out",
  "/api/sgtx/road/seals",
  "/api/sgtx/road/seals/[id]/verify",
  "/api/sgtx/road/seals/[id]/broken",
  "/api/sgtx/road/incidents",
  "/api/sgtx/road/pod",
  "/api/sgtx/road/documents/validate",
  "/api/sgtx/road/reconciliation/run",
  "/api/sgtx/road/customs/operations",
  "/api/sgtx/road/customs/operations/[id]",
  "/api/sgtx/road/customs/operations/[id]/submit",
  "/api/sgtx/road/tir/apply",
  "/api/sgtx/road/tir/[id]",
  "/api/sgtx/road/tir/[id]/discharge",
  "/api/sgtx/road/adapters",

  // ===== Air Cargo (§13-§37) — 30 routes =====
  "/api/sgtx/air/shipments",
  "/api/sgtx/air/shipments/[ustn]",
  "/api/sgtx/air/bookings",
  "/api/sgtx/air/bookings/[id]",
  "/api/sgtx/air/bookings/[id]/confirm",
  "/api/sgtx/air/bookings/[id]/cancel",
  "/api/sgtx/air/mawb",
  "/api/sgtx/air/hawb",
  "/api/sgtx/air/awb/validate",
  "/api/sgtx/air/flights",
  "/api/sgtx/air/flights/[id]/status",
  "/api/sgtx/air/acceptance",
  "/api/sgtx/air/security/screen",
  "/api/sgtx/air/security/verify",
  "/api/sgtx/air/uld",
  "/api/sgtx/air/uld/build",
  "/api/sgtx/air/uld/breakdown",
  "/api/sgtx/air/dg/validate",
  "/api/sgtx/air/dg/declaration",
  "/api/sgtx/air/customs",
  "/api/sgtx/air/customs/[id]/submit",
  "/api/sgtx/air/customs/[id]/status",
  "/api/sgtx/air/cutoff/check",
  "/api/sgtx/air/incident",
  "/api/sgtx/air/pod",
  "/api/sgtx/air/reconciliation/run",
  "/api/sgtx/air/cargo-xml/send",
  "/api/sgtx/air/cargo-xml/receive",
  "/api/sgtx/air/one-record/share",
  "/api/sgtx/air/one-record/[ustn]",

  // ===== Phase 5 — Transport & Logistics Orchestration Fabric (Task 5-api) =====
  // Public so the demo portal + admin shells can call without a session cookie.
  // Tenant scoping is via body / query params (ustn, graphId, legId, providerGtid,
  // traderGtid). Rate-limited by the anonymous API bucket (50 req/min).
  //
  // §1 Transport Graphs
  "/api/sgtx/transport/graphs",
  "/api/sgtx/transport/graphs/[id]",
  "/api/sgtx/transport/graphs/[id]/legs",
  "/api/sgtx/transport/graphs/[id]/progress",
  "/api/sgtx/transport/graphs/[id]/continuity",
  "/api/sgtx/transport/graphs/[id]/totals",
  "/api/sgtx/transport/graphs/[id]/status",
  "/api/sgtx/transport/graphs/by-ustn/[ustn]",
  "/api/sgtx/transport/legs/[legId]/status",
  "/api/sgtx/transport/legs/[legId]/assign-provider",
  "/api/sgtx/transport/legs/[legId]/link-mode-engine",
  // §2 Provider Relationships (non-marketplace)
  "/api/sgtx/transport/providers/visible",
  "/api/sgtx/transport/providers/can-see",
  "/api/sgtx/transport/providers/relationships",
  "/api/sgtx/transport/providers/relationships/[id]",
  "/api/sgtx/transport/providers/relationships/[id]/status",
  "/api/sgtx/transport/providers/approve",
  "/api/sgtx/transport/providers/authorized-route",
  "/api/sgtx/transport/providers/authorized-commodity",
  "/api/sgtx/transport/providers/trust-score",
  // §3 Logistics Quotes V2 (non-marketplace explicit selection)
  "/api/sgtx/transport/quotes",
  "/api/sgtx/transport/quotes/[id]",
  "/api/sgtx/transport/quotes/by-quote-id/[quoteId]",
  "/api/sgtx/transport/quotes/request",
  "/api/sgtx/transport/quotes/[id]/submit",
  "/api/sgtx/transport/quotes/[id]/select",
  "/api/sgtx/transport/quotes/[id]/expire",
  "/api/sgtx/transport/quotes/[id]/cancel",
  "/api/sgtx/transport/quotes/[id]/link-validation",
  "/api/sgtx/transport/quotes/graph/[graphId]",
  "/api/sgtx/transport/quotes/leg/[legId]",
  // §4 Landed Cost Engine (20-component breakdown + SGTX fee)
  "/api/sgtx/transport/landed-cost/compute",
  "/api/sgtx/transport/landed-cost/[id]",
  "/api/sgtx/transport/landed-cost/[id]/component",
  "/api/sgtx/transport/landed-cost/graph/[graphId]",
  "/api/sgtx/transport/landed-cost/leg/[legId]",
  "/api/sgtx/transport/landed-cost/sgtx-fee",
  // §5 Transport Documents (DRAFT→ISSUED→SURRENDERED→RELEASED / AMENDED / CANCELLED)
  "/api/sgtx/transport/documents",
  "/api/sgtx/transport/documents/[id]",
  "/api/sgtx/transport/documents/by-number/[documentNumber]",
  "/api/sgtx/transport/documents/[id]/issue",
  "/api/sgtx/transport/documents/[id]/surrender",
  "/api/sgtx/transport/documents/[id]/release",
  "/api/sgtx/transport/documents/[id]/amend",
  "/api/sgtx/transport/documents/[id]/cancel",
  "/api/sgtx/transport/documents/[id]/verify",
  "/api/sgtx/transport/documents/graph/[graphId]",
  "/api/sgtx/transport/documents/leg/[legId]",
  "/api/sgtx/transport/documents/types-for-mode",
  // §6 Provider Validation (12-check battery + context-aware screening)
  "/api/sgtx/transport/provider-validation",
  "/api/sgtx/transport/provider-validation/validate",
  "/api/sgtx/transport/provider-validation/list",
  "/api/sgtx/transport/provider-validation/expired",
  "/api/sgtx/transport/provider-validation/fully-validated",
  "/api/sgtx/transport/provider-validation/route-auth",
  "/api/sgtx/transport/provider-validation/commodity-auth",

  // ===== Phase 6 — Financial & Commercial Execution Fabric (Task 6-api) =====
  // Public so the financier portals (BANK / PFI), trader portals, and admin
  // shells can call without a session cookie. Tenant scoping is via body /
  // query params (ustn, paymentId, caseId, traderGtid, financierGtid, lcNumber,
  // guaranteeId, etc.). Rate-limited by the anonymous API bucket (50 req/min).
  //
  // §1 Payments (PENDING → SUBMITTED → PROCESSING → SETTLED / FAILED / CANCELLED / REVERSED)
  "/api/sgtx/finance/payments",
  "/api/sgtx/finance/payments/[id]",
  "/api/sgtx/finance/payments/by-payment-id/[paymentId]",
  "/api/sgtx/finance/payments/by-ustn/[ustn]",
  "/api/sgtx/finance/payments/[id]/submit",
  "/api/sgtx/finance/payments/[id]/process",
  "/api/sgtx/finance/payments/[id]/settle",
  "/api/sgtx/finance/payments/[id]/fail",
  "/api/sgtx/finance/payments/[id]/cancel",
  "/api/sgtx/finance/payments/[id]/reverse",
  "/api/sgtx/finance/payments/split",
  "/api/sgtx/finance/payments/duplicate-check",
  // §2 Trade Finance (non-marketplace explicit financier selection)
  "/api/sgtx/finance/cases",
  "/api/sgtx/finance/cases/[id]",
  "/api/sgtx/finance/cases/[id]/accept",
  "/api/sgtx/finance/cases/[id]/disburse",
  "/api/sgtx/finance/cases/[id]/repay",
  "/api/sgtx/finance/cases/[id]/margin-call",
  "/api/sgtx/finance/cases/[id]/settle",
  "/api/sgtx/finance/cases/trader/[traderGtid]",
  "/api/sgtx/finance/cases/financier/[financierGtid]",
  // §2b Financier Relationships (non-marketplace — FLAT list, internal trust score)
  "/api/sgtx/finance/financiers",
  "/api/sgtx/finance/financiers/connected",
  "/api/sgtx/finance/financiers/can-use",
  "/api/sgtx/finance/financiers/[id]",
  "/api/sgtx/finance/financiers/[id]/status",
  "/api/sgtx/finance/financiers/by-gtids",
  "/api/sgtx/finance/financiers/credit-limit",
  "/api/sgtx/finance/financiers/approve",
  "/api/sgtx/finance/financiers/trust-score",
  // §3 LC Lifecycle (ISSUE → ADVISE → AMEND → PRESENTATION → DISCREPANCY → ACCEPTANCE → PAID → REIMBURSED)
  "/api/sgtx/finance/lc-lifecycles",
  "/api/sgtx/finance/lc-lifecycles/[id]",
  "/api/sgtx/finance/lc-lifecycles/by-lc-number/[lcNumber]",
  "/api/sgtx/finance/lc-lifecycles/[id]/advance",
  "/api/sgtx/finance/lc-lifecycles/[id]/discrepancies",
  "/api/sgtx/finance/lc-lifecycles/[id]/waive-discrepancy",
  "/api/sgtx/finance/lc-lifecycles/[id]/accept",
  "/api/sgtx/finance/lc-lifecycles/[id]/pay",
  "/api/sgtx/finance/lc-lifecycles/[id]/reimburse",
  "/api/sgtx/finance/lc-lifecycles/[id]/progress",
  // §4 Documentary Matching (field-level comparison + presentation readiness)
  "/api/sgtx/finance/documentary-match",
  "/api/sgtx/finance/documentary-match/run",
  "/api/sgtx/finance/documentary-match/[id]",
  "/api/sgtx/finance/documentary-match/by-ustn/[ustn]",
  "/api/sgtx/finance/documentary-match/[id]/review",
  "/api/sgtx/finance/documentary-match/[id]/waive-discrepancy",
  "/api/sgtx/finance/documentary-match/[id]/ready",
  // §5 Guarantees (DRAFT → ISSUED → ACTIVE → CALLED → RELEASED / CANCELLED / EXPIRED)
  "/api/sgtx/finance/guarantees",
  "/api/sgtx/finance/guarantees/[id]",
  "/api/sgtx/finance/guarantees/[id]/issue",
  "/api/sgtx/finance/guarantees/[id]/activate",
  "/api/sgtx/finance/guarantees/[id]/call",
  "/api/sgtx/finance/guarantees/[id]/release",
  "/api/sgtx/finance/guarantees/[id]/cancel",
  // §6 Insurance Lifecycle (QUOTE → BIND → CERTIFICATE → ... → INCIDENT → CLAIM → SETTLE → CLOSE)
  "/api/sgtx/finance/insurance",
  "/api/sgtx/finance/insurance/[id]",
  "/api/sgtx/finance/insurance/[id]/advance",
  "/api/sgtx/finance/insurance/[id]/bind",
  "/api/sgtx/finance/insurance/[id]/certificate",
  "/api/sgtx/finance/insurance/[id]/incident",
  "/api/sgtx/finance/insurance/[id]/claim",
  "/api/sgtx/finance/insurance/[id]/survey",
  "/api/sgtx/finance/insurance/[id]/settle",
  "/api/sgtx/finance/insurance/[id]/close",
  "/api/sgtx/finance/insurance/[id]/progress",
  // §7 Accounting (DRAFT → POSTED → REVERSED + Trial Balance + P&L)
  "/api/sgtx/finance/accounting/entries",
  "/api/sgtx/finance/accounting/entries/[id]",
  "/api/sgtx/finance/accounting/entries/[id]/post",
  "/api/sgtx/finance/accounting/entries/[id]/reverse",
  "/api/sgtx/finance/accounting/trial-balance",
  "/api/sgtx/finance/accounting/pnl",
  // §8 ERP Adapters (NOT_CONFIGURED → CONNECTED + sync to/from + test + health + delete)
  "/api/sgtx/finance/erp-adapters",
  "/api/sgtx/finance/erp-adapters/[id]",
  "/api/sgtx/finance/erp-adapters/[id]/connect",
  "/api/sgtx/finance/erp-adapters/[id]/sync-to",
  "/api/sgtx/finance/erp-adapters/[id]/sync-from",
  "/api/sgtx/finance/erp-adapters/[id]/test",
  "/api/sgtx/finance/erp-adapters/[id]/health",
  // §9 Reconciliation (PAYMENT × ACCOUNTING × BANK-STATEMENT, with manual match + resolve)
  "/api/sgtx/finance/reconciliation",
  "/api/sgtx/finance/reconciliation/run",
  "/api/sgtx/finance/reconciliation/[id]",
  "/api/sgtx/finance/reconciliation/[id]/match",
  "/api/sgtx/finance/reconciliation/[id]/resolve",
  "/api/sgtx/finance/reconciliation/summary",
  "/api/sgtx/finance/reconciliation/unreconciled-payments",

  // ===== Phase 7 — Post-Trade Completion Fabric (§1–§6) =====
  // §1 Delivery Acceptance — 8 endpoints (list + create + get-by-id +
  // accept/reject/partial-accept/evidence + by-ustn).
  "/api/sgtx/completion/deliveries",
  "/api/sgtx/completion/deliveries/[id]",
  "/api/sgtx/completion/deliveries/[id]/accept",
  "/api/sgtx/completion/deliveries/[id]/reject",
  "/api/sgtx/completion/deliveries/[id]/partial-accept",
  "/api/sgtx/completion/deliveries/[id]/evidence",
  "/api/sgtx/completion/deliveries/by-ustn/[ustn]",
  // §2 Claims — 13 endpoints (list + create + get-by-id + by-claim-id +
  // review/accept/reject/resolve/escalate/withdraw/close/evidence + by-ustn).
  "/api/sgtx/completion/claims",
  "/api/sgtx/completion/claims/[id]",
  "/api/sgtx/completion/claims/by-claim-id/[claimId]",
  "/api/sgtx/completion/claims/[id]/review",
  "/api/sgtx/completion/claims/[id]/accept",
  "/api/sgtx/completion/claims/[id]/reject",
  "/api/sgtx/completion/claims/[id]/resolve",
  "/api/sgtx/completion/claims/[id]/escalate",
  "/api/sgtx/completion/claims/[id]/withdraw",
  "/api/sgtx/completion/claims/[id]/close",
  "/api/sgtx/completion/claims/[id]/evidence",
  "/api/sgtx/completion/claims/by-ustn/[ustn]",
  // §3 Returns — 11 endpoints (list + create + get-by-id + by-return-id +
  // ship/receive/process/complete/cancel + parent + parent-child-map).
  "/api/sgtx/completion/returns",
  "/api/sgtx/completion/returns/[id]",
  "/api/sgtx/completion/returns/by-return-id/[returnId]",
  "/api/sgtx/completion/returns/[id]/ship",
  "/api/sgtx/completion/returns/[id]/receive",
  "/api/sgtx/completion/returns/[id]/process",
  "/api/sgtx/completion/returns/[id]/complete",
  "/api/sgtx/completion/returns/[id]/cancel",
  "/api/sgtx/completion/returns/parent/[parentUstn]",
  "/api/sgtx/completion/returns/parent-child-map/[parentUstn]",
  // §4 Post-Clearance — 10 endpoints (list + create + get-by-id +
  // review/approve/reject/complete/mark-paid/appeal + by-ustn).
  "/api/sgtx/completion/post-clearance",
  "/api/sgtx/completion/post-clearance/[id]",
  "/api/sgtx/completion/post-clearance/[id]/review",
  "/api/sgtx/completion/post-clearance/[id]/approve",
  "/api/sgtx/completion/post-clearance/[id]/reject",
  "/api/sgtx/completion/post-clearance/[id]/complete",
  "/api/sgtx/completion/post-clearance/[id]/mark-paid",
  "/api/sgtx/completion/post-clearance/[id]/appeal",
  "/api/sgtx/completion/post-clearance/by-ustn/[ustn]",
  // §5 Evidence Packages — 12 endpoints (list + create + get-by-id +
  // by-package-id + by-ustn + compile/seal/amend/archive +
  // completeness + section + verify).
  "/api/sgtx/completion/evidence-packages",
  "/api/sgtx/completion/evidence-packages/[id]",
  "/api/sgtx/completion/evidence-packages/by-package-id/[packageId]",
  "/api/sgtx/completion/evidence-packages/by-ustn/[ustn]",
  "/api/sgtx/completion/evidence-packages/[id]/compile",
  "/api/sgtx/completion/evidence-packages/[id]/seal",
  "/api/sgtx/completion/evidence-packages/[id]/amend",
  "/api/sgtx/completion/evidence-packages/[id]/archive",
  "/api/sgtx/completion/evidence-packages/[id]/completeness",
  "/api/sgtx/completion/evidence-packages/[id]/section",
  "/api/sgtx/completion/evidence-packages/[id]/verify",
  // §6 Trade Closure — 7 endpoints (get-or-create + evaluate + close +
  // reopen + checklist + is-closed + link-evidence).
  "/api/sgtx/completion/closure",
  "/api/sgtx/completion/closure/evaluate",
  "/api/sgtx/completion/closure/close",
  "/api/sgtx/completion/closure/reopen",
  "/api/sgtx/completion/closure/checklist",
  "/api/sgtx/completion/closure/is-closed",
  "/api/sgtx/completion/closure/link-evidence",

  // ===== Phase 8 — Worldwide Integration Catalog + Gap Control Center (§1–§11) =====
  // §1-3 Catalog — 8 endpoints (list + upsert + by-id + by-connector-id +
  // by-jurisdiction + connected-count + status + delete).
  "/api/sgtx/integrations/catalog",
  "/api/sgtx/integrations/catalog/[id]",
  "/api/sgtx/integrations/catalog/[id]/status",
  "/api/sgtx/integrations/catalog/by-connector-id/[connectorId]",
  "/api/sgtx/integrations/catalog/by-jurisdiction/[jurisdictionCode]",
  "/api/sgtx/integrations/catalog/connected-count",
  // §4 Gap Analysis — 10 endpoints (list + create + by-id + by-gap-id +
  // missing + summary + status + priority + assign + resolve).
  "/api/sgtx/integrations/gaps",
  "/api/sgtx/integrations/gaps/[id]",
  "/api/sgtx/integrations/gaps/[id]/status",
  "/api/sgtx/integrations/gaps/[id]/priority",
  "/api/sgtx/integrations/gaps/[id]/assign",
  "/api/sgtx/integrations/gaps/[id]/resolve",
  "/api/sgtx/integrations/gaps/by-gap-id/[gapId]",
  "/api/sgtx/integrations/gaps/missing",
  "/api/sgtx/integrations/gaps/summary",
  // §5 Discovery — 4 endpoints (discover + report + transit-countries + integration-families).
  "/api/sgtx/integrations/discover",
  "/api/sgtx/integrations/discover/report",
  "/api/sgtx/integrations/discover/transit-countries",
  "/api/sgtx/integrations/discover/integration-families",
  // §8 Country Readiness — 6 endpoints (get + summary + all + dimension + list + assess).
  "/api/sgtx/integrations/country-readiness",
  "/api/sgtx/integrations/country-readiness/assess",
  "/api/sgtx/integrations/country-readiness/summary",
  "/api/sgtx/integrations/country-readiness/all",
  "/api/sgtx/integrations/country-readiness/dimension",
  "/api/sgtx/integrations/country-readiness/list",
  // §9 Trade Lane Readiness — 6 endpoints (list + by-id + by-lane-id + non-ready + blockers + assess).
  "/api/sgtx/integrations/trade-lanes",
  "/api/sgtx/integrations/trade-lanes/assess",
  "/api/sgtx/integrations/trade-lanes/[id]",
  "/api/sgtx/integrations/trade-lanes/[id]/blockers",
  "/api/sgtx/integrations/trade-lanes/by-lane-id/[laneId]",
  "/api/sgtx/integrations/trade-lanes/non-ready",
  // §10 Alerts — 11 endpoints (list + create + by-id + by-alert-id + open +
  // critical + summary + acknowledge + resolve + dismiss + scan + expiring-certificates).
  "/api/sgtx/integrations/alerts",
  "/api/sgtx/integrations/alerts/[id]",
  "/api/sgtx/integrations/alerts/[id]/acknowledge",
  "/api/sgtx/integrations/alerts/[id]/resolve",
  "/api/sgtx/integrations/alerts/[id]/dismiss",
  "/api/sgtx/integrations/alerts/by-alert-id/[alertId]",
  "/api/sgtx/integrations/alerts/open",
  "/api/sgtx/integrations/alerts/critical",
  "/api/sgtx/integrations/alerts/summary",
  "/api/sgtx/integrations/alerts/scan",
  "/api/sgtx/integrations/alerts/expiring-certificates",

  // ===== Phase 9 — Worldwide Country Activation + Regulatory Change Management =====
  // §1 Country Activation (10 endpoints — list + create + by-id + by-country +
  // complete-step + suspend + resume + cancel + progress + checklist + activated-countries).
  "/api/sgtx/regulatory/activation",
  "/api/sgtx/regulatory/activation/[id]",
  "/api/sgtx/regulatory/activation/by-country/[countryCode]",
  "/api/sgtx/regulatory/activation/[id]/complete-step",
  "/api/sgtx/regulatory/activation/[id]/suspend",
  "/api/sgtx/regulatory/activation/[id]/resume",
  "/api/sgtx/regulatory/activation/[id]/cancel",
  "/api/sgtx/regulatory/activation/[id]/progress",
  "/api/sgtx/regulatory/activation/[id]/checklist",
  "/api/sgtx/regulatory/activation/activated-countries",
  // §2 Regulatory Changes (9 endpoints — list + detect + by-id + by-change-id +
  // verify + assign-governor + assign-multisig + pending + deployed).
  // NOTE (Task 6-D, P0 SECURITY FIX): the /assign-governor template entry was
  // REMOVED — it's a POST mutation that assigns a governor to a regulatory
  // change. The runtime form (/api/sgtx/regulatory/changes/<id>/assign-governor)
  // is also explicitly excluded from the public-route prefix match in
  // isPublicPattern() below. Now JWT + CSRF-gated.
  "/api/sgtx/regulatory/changes",
  "/api/sgtx/regulatory/changes/[id]",
  "/api/sgtx/regulatory/changes/by-change-id/[changeId]",
  "/api/sgtx/regulatory/changes/[id]/verify",
  // "/api/sgtx/regulatory/changes/[id]/assign-governor",  // removed — POST mutation (Task 6-D)
  "/api/sgtx/regulatory/changes/[id]/assign-multisig",
  "/api/sgtx/regulatory/changes/pending",
  "/api/sgtx/regulatory/changes/deployed",
  // §3 Impact Engine (3 endpoints — assess + simulate + get stored).
  "/api/sgtx/regulatory/impact/[changeId]",
  "/api/sgtx/regulatory/impact/[changeId]/assess",
  "/api/sgtx/regulatory/impact/[changeId]/simulate",
  // §4 Change Approval Pipeline (8 endpoints — advance + reject + rollback +
  // status + steps + can-advance + awaiting-approval + awaiting-deployment).
  "/api/sgtx/regulatory/pipeline/[changeId]/advance",
  "/api/sgtx/regulatory/pipeline/[changeId]/reject",
  "/api/sgtx/regulatory/pipeline/[changeId]/rollback",
  "/api/sgtx/regulatory/pipeline/[changeId]/status",
  "/api/sgtx/regulatory/pipeline/[changeId]/steps",
  "/api/sgtx/regulatory/pipeline/[changeId]/can-advance",
  "/api/sgtx/regulatory/pipeline/awaiting-approval",
  "/api/sgtx/regulatory/pipeline/awaiting-deployment",
  // §5 Snapshot Versions (8 endpoints — list + create + by-id + active +
  // for-trade + activate + archive + lock-trade). §5 critical: locked trades
  // retain their original snapshot; future trades use the new ACTIVE version.
  "/api/sgtx/regulatory/snapshots",
  "/api/sgtx/regulatory/snapshots/[id]",
  "/api/sgtx/regulatory/snapshots/active",
  "/api/sgtx/regulatory/snapshots/for-trade",
  "/api/sgtx/regulatory/snapshots/[id]/activate",
  "/api/sgtx/regulatory/snapshots/[id]/archive",
  "/api/sgtx/regulatory/snapshots/lock-trade",

  // ===== Phase 10 — Production Readiness Center (FINAL INTEGRATION PHASE) =====
  // §1 E2E Trade Graph Validation (4 endpoints — validate + list + by-id + by-ustn).
  // §2-§10 individual verification endpoints (each POST runs the corresponding
  // verification function from src/lib/sgtx/production-readiness/index.ts).
  // §11-§12 Production Readiness Report (3 endpoints — generate + list + by-id + latest).
  // §13 Final USTN Closure Test (1 endpoint — POST).
  // §14 Run All Tests (1 endpoint — POST sweep that runs every verification).
  "/api/sgtx/readiness/e2e/validate",
  "/api/sgtx/readiness/e2e",
  "/api/sgtx/readiness/e2e/[id]",
  "/api/sgtx/readiness/e2e/by-ustn/[ustn]",
  "/api/sgtx/readiness/multimodal-tests",
  "/api/sgtx/readiness/country-tests",
  "/api/sgtx/readiness/government-connectivity",
  "/api/sgtx/readiness/financial-reconciliation",
  "/api/sgtx/readiness/data-reconciliation",
  "/api/sgtx/readiness/gap-center",
  "/api/sgtx/readiness/security-audit",
  // "/api/sgtx/readiness/governor-coverage",  // removed — POST mutation runs verifyGovernorCoverage (Task 6-D)
  "/api/sgtx/readiness/loom-traceability",
  "/api/sgtx/readiness/report",
  "/api/sgtx/readiness/report/latest",
  "/api/sgtx/readiness/report/[id]",
  "/api/sgtx/readiness/ustn-closure-test",
  // "/api/sgtx/readiness/run-all-tests",  // removed — POST sweep runs every verification (Task 6-D)

  // ===== Constitutional Amendment Engines (Task amendment-gates-api) =====
  // Public so the demo portal + Government Portal admin shell can call
  // without a session cookie. Tenant scoping is via body / query params
  // (ustn, eventId, exceptionId, legId, instructionId, obligationId,
  // gatewayId, packetId, entryId, ustn). Rate-limited by the anonymous
  // API bucket (50 req/min). All 34 routes are also covered by the
  // catch-all in isPublicPattern() — these explicit entries are the
  // belt-and-braces (template form).
  //
  // §6-8 State Vector (3 routes)
  "/api/sgtx/constitutional/state-vector",
  "/api/sgtx/constitutional/state-vector/update",
  // §12-18 Event Spine (5 routes)
  "/api/sgtx/constitutional/events",
  "/api/sgtx/constitutional/events/[id]",
  "/api/sgtx/constitutional/events/verify-chain",
  "/api/sgtx/constitutional/events/replay",
  // §37-49 Settlement Orchestration (5 routes)
  // V21.2.10 P0 CONTAINMENT (2026-12-14): constitutional settlement instruction
  // submit/leg-state mutations are payment-order-shaped surfaces (§13.9.4 —
  // "do not expose any SGTX endpoint that can submit it as an order") and are
  // removed from PUBLIC_ROUTES. JWT + CSRF-gated on the standard protected path.
  // §68-73 Exception Engine (4 routes)
  "/api/sgtx/constitutional/exceptions",
  "/api/sgtx/constitutional/exceptions/[id]/evaluate",
  "/api/sgtx/constitutional/exceptions/causal-impact",
  // §89 Transaction Twin (3 routes)
  "/api/sgtx/constitutional/twin",
  "/api/sgtx/constitutional/twin/update",
  // §91 Recovery Vault (3 routes)
  "/api/sgtx/constitutional/recovery-vault",
  "/api/sgtx/constitutional/recovery-vault/[id]",
  // §57 External Identifiers — AUDIT-V1 FIX: removed from PUBLIC_ROUTES to
  // prevent unauthenticated mutations (T-08 FAIL: link/register endpoints
  // accepted no-auth POSTs, creating ExternalIdentifier rows without a JWT).
  // Both GET (list) + POST (register/link) now require JWT auth via middleware.
  // The route handlers still import requireGovernor but don't call it — that
  // remains a HIGH finding (mutations not governor-gated); the auth gate is the
  // minimum safe fix. See docs/audit-v1/evidence/T-08-unauth-link-bypass.txt.
  // "/api/sgtx/constitutional/identifiers",       // removed — now JWT-gated
  // "/api/sgtx/constitutional/identifiers/link",  // removed — now JWT-gated
  // §63-65 Financial Exposure (3 routes)
  "/api/sgtx/constitutional/exposure",
  "/api/sgtx/constitutional/exposure/update",
  "/api/sgtx/constitutional/exposure/reopen",
  // §66-68 Obligation Graph (4 routes)
  "/api/sgtx/constitutional/obligations",
  "/api/sgtx/constitutional/obligations/[id]/dependency",
  "/api/sgtx/constitutional/obligations/graph",
  // §90 Dispute Packet (2 routes)
  "/api/sgtx/constitutional/dispute-packets",
  "/api/sgtx/constitutional/dispute-packets/assemble",
  // §37 Bank Settlement Gateway (3 routes)
  "/api/sgtx/constitutional/bank-gateway",
  "/api/sgtx/constitutional/bank-gateway/[id]/process",
  // §11 Closure Policy (5 routes)
  "/api/sgtx/constitutional/closure-policy",
  "/api/sgtx/constitutional/closure/evaluate",
  "/api/sgtx/constitutional/closure/can-close",
  "/api/sgtx/constitutional/closure/blockers",
  // ============ v17 §20.121-20.126 — Control Towers (READ-ONLY aggregate observability) ============
  // 6 towers + 1 unified endpoint. All read-only aggregates — no mutations.
  // Public so the demo portal + admin/operations shells can render the global
  // trade estate without a session cookie. Tenant scoping is global (these are
  // platform-wide observability views, not tenant-specific data). Rate-limited
  // by the anonymous API bucket (50 req/min).
  "/api/sgtx/control-tower",
  "/api/sgtx/control-tower/global",
  "/api/sgtx/control-tower/roro",
  "/api/sgtx/control-tower/air",
  "/api/sgtx/control-tower/road",
  "/api/sgtx/control-tower/ocean",
  "/api/sgtx/control-tower/multimodal",
  "/api/sgtx/control-tower/rail",
  // ============ v17 §16 — Notification Center + Task Center (Task P4b) ============
  // All public so the demo portal + admin/gov shells can call without a
  // session cookie. Tenant scoping is by query param / body (tenantGtid).
  // Rate-limited by the anonymous API bucket (50 req/min).
  "/api/sgtx/notifications",
  "/api/sgtx/notifications/[id]/read",
  "/api/sgtx/notifications/quiet-hours",
  "/api/sgtx/notifications/category-rules",
  "/api/sgtx/notifications/digest",
  "/api/sgtx/task-center",
  "/api/sgtx/task-center/[id]",
  "/api/sgtx/task-center/[id]/escalate",
  "/api/sgtx/task-center/[id]/complete",
  // ============ v17 §16 — Anonymous Trade Management (Task P4b) ============
  // 5 routes — create / list / get / declassify-request / declassify-approve /
  // declassification-log. Public so the Government Portal can call without a
  // session cookie. Tenant scoping is by body / query param. Rate-limited by
  // the anonymous API bucket (50 req/min).
  "/api/sgtx/anonymous-trade",
  "/api/sgtx/anonymous-trade/[ustn]",
  "/api/sgtx/anonymous-trade/declassify",
  "/api/sgtx/anonymous-trade/declassify/[id]/approve",
  "/api/sgtx/anonymous-trade/declassification-log",
  // ============ v17 §16 — Special Rate Manager (Task P4b) ============
  // 4 routes — list/create / approve / revoke / active. Public so the
  // Admin Portal can call without a session cookie. Tenant scoping is by
  // body / query param (tenantGtid). Rate-limited by the anonymous API
  // bucket (50 req/min).
  "/api/sgtx/special-rate-manager",
  "/api/sgtx/special-rate-manager/[id]/approve",
  "/api/sgtx/special-rate-manager/[id]/revoke",
  "/api/sgtx/special-rate-manager/active",
  // ============ v17 §16 — Constitutional Policies Editor (Task P4b) ============
  // 6 routes — list / detail / impact-simulate / propose / approve / history.
  // Public so the Admin Portal can call without a session cookie. Tenant
  // scoping is by body / query param (policyId). Rate-limited by the
  // anonymous API bucket (50 req/min).
  "/api/sgtx/constitutional-policies",
  "/api/sgtx/constitutional-policies/[id]",
  "/api/sgtx/constitutional-policies/[id]/impact",
  "/api/sgtx/constitutional-policies/[id]/propose",
  "/api/sgtx/constitutional-policies/[id]/history",
  "/api/sgtx/constitutional-policies/proposal/[id]/approve",
  // ============ v17 §16 — Focus Mode + Help Center API backends (Task P4b) ============
  // Focus Mode: 3 routes — state / activate / deactivate. Persisted in
  // ConfigurationHistory so all tabs honour the same focus window.
  // Help Center: 5 routes — articles / article-detail / ticket-create /
  // ticket-detail / voip-callback. Tenant scoping is by body / query
  // param (tenantGtid). Rate-limited by the anonymous API bucket (50 req/min).
  "/api/sgtx/focus-mode",
  "/api/sgtx/focus-mode/activate",
  "/api/sgtx/focus-mode/deactivate",
  "/api/sgtx/help-center/articles",
  "/api/sgtx/help-center/articles/[id]",
  "/api/sgtx/help-center/ticket",
  "/api/sgtx/help-center/ticket/[id]",
  "/api/sgtx/help-center/callback",
  // ============ v18 §9.27 — Dynamic Fee Engine (Task V18-A) ============
  // 5 routes — estimate (advisory, public for transparency) / calculate
  // (full 7-layer) / decision (retrieve stored) / trace (calculation trace,
  // public for transparency) / validate (Fee Sanity Gate, 16 checks).
  // NOTE (Task 6-D, P0 SECURITY FIX): /api/sgtx/fees/calculate stays in
  // PUBLIC_ROUTES so its GET handler (docs) is public, BUT its POST handler
  // (full 7-layer fee calculation — a mutation that persists the decision
  // row) is now JWT + CSRF-gated via METHOD_AWARE_PUBLIC_ROUTES below.
  // Rate-limited by the anonymous API bucket (50 req/min).
  "/api/sgtx/fees/estimate",
  "/api/sgtx/fees/calculate",   // method-aware — POST auth-gated (Task 6-D)
  "/api/sgtx/fees/[ustn]/decision",
  "/api/sgtx/fees/[ustn]/trace",
  "/api/sgtx/fees/[ustn]/anomaly",
  "/api/sgtx/fees/validate",
  // ============ v18 §12.7-§12.9 + §13.4 — Payment Engine (Task V18-C) ============
  // 19 routes total — milestone-triggered payments (3) + direct bank
  // settlement (6) + FeeLock NATS KV (3) + deferred payments (4) + QC hold
  // on payments (3). All public so the demo portal + admin/gov shells can
  // call without a session cookie. Tenant scoping is by body / URL path
  // (ustn). Rate-limited by the anonymous API bucket (50 req/min).
  // Milestone-Triggered Payments (§12.7)
  // V21.2.10 P0 CONTAINMENT (2026-12-14): milestone-payment triggers are
  // auto-payment surfaces (§13.4 — no milestone-triggered release without
  // explicit payer mandate + bank acceptance). Removed from PUBLIC_ROUTES.
  // "/api/sgtx/milestone-payments/trigger",
  // "/api/sgtx/milestone-payments/[ustn]/mappings",
  // "/api/sgtx/milestone-payments/[ustn]/verify",
  // V21.2.10 P0 CONTAINMENT (2026-12-14, audit 3-a/3-c): settlement family
  // removed from PUBLIC_ROUTES — pain.001 generation (§14.2 — SGTX does not
  // generate payment-initiation messages), camt.054/gpi status ingestion
  // (§14.5 — provider-source-authenticated only), bank select/fallback
  // (§14.11 — no automatic route fallback). All now JWT + CSRF-gated; the
  // generation/fallback routes are additionally 410-disabled at the handler
  // (see route files).
  // "/api/sgtx/settlement/pain001",
  // "/api/sgtx/settlement/camt054",
  // "/api/sgtx/settlement/swift-gpi",
  // "/api/sgtx/settlement/bank/select",
  // "/api/sgtx/settlement/bank/fallback",
  // V21.2.10 P0 CONTAINMENT (2026-12-14, §20.2 — no FeeLock activity in the
  // synthetic MVP): feelock surfaces removed from PUBLIC_ROUTES.
  // "/api/sgtx/feelock/[ustn]",
  // "/api/sgtx/feelock/[ustn]/status",
  // "/api/sgtx/feelock/[ustn]/verify",
  // V21.2.10 P0 CONTAINMENT (2026-12-14, §13.4): deferred payment
  // registration/release/expiry/escalation are payment-scheduling mutations.
  // "/api/sgtx/deferred-payments",
  // "/api/sgtx/deferred-payments/[id]/release",
  // "/api/sgtx/deferred-payments/[id]/expiry",
  // "/api/sgtx/deferred-payments/[id]/escalate",
  // V21.2.10 P0 CONTAINMENT (2026-12-14, §6.3 — knowing USTN must not grant
  // authority; audit FB-6): QC-hold payment freeze/lift removed from PUBLIC_ROUTES.
  // "/api/sgtx/qc-hold-payments/freeze",
  // "/api/sgtx/qc-hold-payments/[ustn]/lift",
  // "/api/sgtx/qc-hold-payments/[ustn]/status",
  // Direct Bank Settlement (§13.4)
  // "/api/sgtx/settlement/dispatch",  // removed — POST mutation triggers bank settlement dispatch (Task 6-D)
  // "/api/sgtx/settlement/pain001",    // removed — V21.2.10 §14.2 P0 (SGTX generates no pain.001)
  // "/api/sgtx/settlement/camt054",   // removed — V21.2.10 §14.5 P0 (provider-source-authenticated only)
  // "/api/sgtx/settlement/swift-gpi", // removed — V21.2.10 §14.5 P0 (no unauthenticated status ingestion)
  // "/api/sgtx/settlement/bank/select",   // removed — V21.2.10 §14.9 P0 (route via capability registry)
  // "/api/sgtx/settlement/bank/fallback", // removed — V21.2.10 §14.11 P0 (no automatic fallback)
  // FeeLock NATS KV (§13.4.9)
  // "/api/sgtx/feelock/[ustn]",       // removed — V21.2.10 §20.2 P0 (no FeeLock activity in synthetic MVP)
  // "/api/sgtx/feelock/[ustn]/status",
  // "/api/sgtx/feelock/[ustn]/verify",
  // Deferred Payments (§12.8)
  // "/api/sgtx/deferred-payments",            // removed — V21.2.10 §13.4 P0
  // "/api/sgtx/deferred-payments/[id]/release",
  // "/api/sgtx/deferred-payments/[id]/expiry",
  // "/api/sgtx/deferred-payments/[id]/escalate",
  // QC Hold on Payments (§12.9)
  // "/api/sgtx/qc-hold-payments/freeze",     // removed — V21.2.10 §6.3 P0 (USTN is not authority)
  // "/api/sgtx/qc-hold-payments/[ustn]/lift",
  // "/api/sgtx/qc-hold-payments/[ustn]/status",
  // ============ v18 §13.8 — Payment Failure & Retry (Task V18-D) ============
  // 4 routes — failure report / retry / retry-history / escalate. All public
  // so the demo portal + admin/gov shells can call without a session cookie.
  // Tenant scoping is by body / URL path (id=legId). Rate-limited by the
  // anonymous API bucket (50 req/min).
  "/api/sgtx/payment/failure",
  // V21.2.10 P0 CONTAINMENT (2026-12-14, §14.11 / MVP-04/07 — no blind retry,
  // no route switch while an outcome may be ambiguous): payment retry surfaces
  // removed from PUBLIC_ROUTES.
  // "/api/sgtx/payment/[id]/retry",
  // "/api/sgtx/payment/[id]/retry-history",
  "/api/sgtx/payment/[id]/escalate",
  // ============ v18 §13.9 — Payment Health Score (Task V18-D) ============
  // 3 routes — score / breakdown / history. All public so the demo portal
  // + admin/gov shells can call without a session cookie. Tenant scoping is
  // by URL path (id=ustn). Rate-limited by the anonymous API bucket (50 req/min).
  "/api/sgtx/payment/[id]/health",
  "/api/sgtx/payment/[id]/health/breakdown",
  "/api/sgtx/payment/[id]/health/history",
  // ============ v18 §13.10 — Trade Memory Payment Events (Task V18-D) ============
  // 2 routes — record/list + by-ustn. All public so the demo portal +
  // admin/gov shells can call without a session cookie. Tenant scoping is by
  // body / URL path (ustn). Rate-limited by the anonymous API bucket (50 req/min).
  "/api/sgtx/trade-memory/payment-events",
  "/api/sgtx/trade-memory/payment-events/[ustn]",
  // ============ v18 §13.11 — Payment SLA Monitoring (Task V18-D) ============
  // 4 routes — start / end / status / breaches. All public so the demo
  // portal + admin/gov shells can call without a session cookie. Tenant
  // scoping is by body / URL path (ustn / legId). Rate-limited by the
  // anonymous API bucket (50 req/min).
  "/api/sgtx/payment/sla/start",
  "/api/sgtx/payment/sla/end",
  "/api/sgtx/payment/sla/[ustn]/status",
  "/api/sgtx/payment/sla/breaches",
  // ============ v18 §4.7 — Bank Mandate & Capability Registry (Task V18-D) ============
  // 6 routes — register/list + capability/test+gov-verify + buyer banking
  // + micro-deposit verify + provider banking + mandate create + mandate
  // sign. All public so the demo portal + admin/gov shells can call without
  // a session cookie. Tenant scoping is by body / URL path (bankGtid /
  // mandateId). Rate-limited by the anonymous API bucket (50 req/min).
  // V21.2.10 P0 CONTAINMENT (2026-12-14, audit 3-c FC-2 / §8.3 — beneficiary
  // and banking-detail capture requires authenticated actor + maker-checker;
  // SGTX records permitted references only, §13.9.2): the whole bank-mandate
  // family is removed from PUBLIC_ROUTES.
  // "/api/sgtx/bank-mandate/registry",
  // "/api/sgtx/bank-mandate/registry/[bankGtid]",
  // "/api/sgtx/bank-mandate/banking",
  // "/api/sgtx/bank-mandate/banking/verify",
  // "/api/sgtx/bank-mandate/provider-banking",
  // "/api/sgtx/bank-mandate/agreement",
  // "/api/sgtx/bank-mandate/agreement/[id]/sign",
  // ============ v18 §8.7-§8.9 — Provider Quotations + Payment Manifest (Task V18-B) ============
  // 10 routes — provider quotations (5) + payment manifest (5).
  // NOTE (Task 6-D, P0 SECURITY FIX): /api/sgtx/quotations stays in
  // PUBLIC_ROUTES so its GET handler (list quotations by ustn) is public,
  // BUT its POST handler (createQuotation — a mutation that persists a
  // quotation row + loom hash + governor decision) is now JWT + CSRF-gated
  // via METHOD_AWARE_PUBLIC_ROUTES below.
  // Rate-limited by the anonymous API bucket (50 req/min).
  // Provider Quotations (§8.7 + §8.8)
  "/api/sgtx/quotations",              // method-aware — POST auth-gated (Task 6-D)
  "/api/sgtx/quotations/compare",
  "/api/sgtx/quotations/[id]",
  "/api/sgtx/quotations/[id]/accept",
  "/api/sgtx/quotations/[id]/reject",
  // Payment Manifest (§8.9)
  // V21.2.10 P0 CONTAINMENT (2026-12-14, audit 3-c FC-1 / §8.2 — TradePayableGroup
  // creation/amendment is a sensitive SGTX action requiring authenticated actor
  // + Governor; the legacy manifest is also instruction-shaped with full IBANs,
  // §13.9.4/Annex D non-compliant): the whole payment-manifest family is
  // removed from PUBLIC_ROUTES. JWT + CSRF-gated on the protected path.
  // "/api/sgtx/payment-manifest",
  // "/api/sgtx/payment-manifest/[ustn]",
  // "/api/sgtx/payment-manifest/[ustn]/version",
  // "/api/sgtx/payment-manifest/[ustn]/amend",
  // "/api/sgtx/payment-manifest/[ustn]/validate",
]);

// ============ Method-aware public routes (Task 6-D, P0 SECURITY FIX) ============
// These routes expose BOTH a public GET handler (docs/listing/registry read)
// AND a POST/PUT/PATCH/DELETE mutation handler on the SAME path. Keeping the
// path in PUBLIC_ROUTES would make the mutation handler unauthenticated
// (the middleware's PUBLIC_ROUTES check is method-agnostic). We keep the
// path in PUBLIC_ROUTES so the GET handler stays public, BUT the public-
// route fast-path is skipped for non-GET methods on these paths — they fall
// through to the standard JWT verification + CSRF check below. The pattern
// mirrors the existing /api/sgtx/tradetrust/verify special-case (which is
// handled separately above and is NOT in PUBLIC_ROUTES; it predates this set).
const METHOD_AWARE_PUBLIC_ROUTES = new Set([
  "/api/sgtx/quotations",      // GET list public; POST createQuotation auth-gated
  "/api/sgtx/fees/calculate",  // GET docs public; POST 7-layer fee calc auth-gated
  "/api/sgtx/governor/gates",  // GET registry public; POST validate auth-gated
]);

// ============ Cockpit rebuild (Phase 0) — public page routes ============
// These are PAGE routes (not API routes) that must be reachable without
// authentication. The cockpit rebuild (Phase 0) introduces real App
// Router routes alongside the legacy / page.
const PUBLIC_PAGE_ROUTES = new Set([
  "/login",
  "/join",
  // The marketing landing (/) is already public — it's the legacy SPA's
  // default view.
]);

// ============ Cockpit rebuild — authenticated page routes ============
// These page routes require authentication AND, for /admin, require the
// ADM tenant type. The middleware enforces this so a non-admin user
// navigating directly to /admin gets a 403 (not a hidden link, an explicit
// forbidden response — Law #5: deterministic navigation).
const ADMIN_ONLY_PAGE_ROUTES = new Set([
  "/admin",
]);

// ============ Cron routes (require CRON_SECRET — fail-closed) ============
const CRON_ROUTES = new Set([
  "/api/sgtx/payment/late-fees/cron",
  "/api/sgtx/payment/deferred-expiry/cron",
  "/api/sgtx/payment/deferred/cron",
  "/api/sgtx/governor/audit-cron",
  "/api/sgtx/sandbox/reset",
  "/api/sgtx/tri/cron",
  "/api/sgtx/readiness/cron",
  "/api/sgtx/trade-memory/cron",
  "/api/sgtx/documents/expiry-check",
  "/api/sgtx/gov/certificates/expiry-check",
]);

// ============ Page-route rate limiter (IMPL-10a / M-022) ============
//
// The prior audit (M-022) flagged that only /api/ routes had rate limiting
// (per-route, in-route). Page requests (DDoS via page load) were unmitigated.
// This in-memory Map rate limiter is a defense-in-depth backstop for the
// Edge Runtime — it applies to non-API HTML route requests only.
//
// Limits (per client IP, 60-second sliding window):
//   - Authenticated (valid session JWT present):  600 req/min
//   - Anonymous:                                   200 req/min
//
// Production follow-up: replace the in-memory Map with Redis (UPSTASH_REDIS_REST_URL)
// so limits are shared across edge instances. The in-memory Map is per-instance
// and resets on cold start — fine for single-instance deploys and dev, not for
// horizontally-scaled production edge.

interface RateBucket { count: number; resetAt: number; }
const pageRateMap = new Map<string, RateBucket>();

// Page-route limits (per minute). Authenticated users get a higher budget
// because the SPA performs several legitimate navigations per session.
const PAGE_RATE_LIMIT_ANON = 200;   // req / 60s
const PAGE_RATE_LIMIT_AUTH = 600;   // req / 60s
const PAGE_RATE_WINDOW_MS = 60_000; // 1 minute

// ============ API rate limiter (FIX-12-FINAL / Fix 3) ============
//
// Audit section S43 flagged that the existing page-rate limiter did NOT cover
// /api/sgtx/* routes — only HTML pages. An attacker could DDoS API endpoints
// unthrottled. This in-memory Map rate limiter applies a separate, tighter
// budget to /api/sgtx/* requests:
//   - Authenticated (valid session JWT):  200 req/min
//   - Anonymous:                            50 req/min
// Public routes (PUBLIC_ROUTES + isPublicPattern) are EXEMPT — they need to
// be reachable for unauthenticated clients (health checks, USTN verify,
// onboarding search, etc.).
//
// Production follow-up: same as page-rate limiter — replace with Redis
// (UPSTASH_REDIS_REST_URL) so limits are shared across edge instances.
const apiRateMap = new Map<string, RateBucket>();
const API_RATE_LIMIT_ANON = 50;    // req / 60s
const API_RATE_LIMIT_AUTH = 200;   // req / 60s
const API_RATE_WINDOW_MS = 60_000; // 1 minute

let apiRateInsertsSinceSweep = 0;
function sweepExpiredApiBuckets() {
  const now = Date.now();
  for (const [k, v] of apiRateMap) {
    if (now > v.resetAt) apiRateMap.delete(k);
  }
}

function checkApiRateLimit(ip: string, authenticated: boolean): { allowed: true } | { allowed: false; retryAfter: number } {
  const now = Date.now();
  const limit = authenticated ? API_RATE_LIMIT_AUTH : API_RATE_LIMIT_ANON;
  const key = `api:${authenticated ? "auth" : "anon"}:${ip}`;
  const entry = apiRateMap.get(key);
  if (!entry || now > entry.resetAt) {
    if (++apiRateInsertsSinceSweep >= 1000) {
      apiRateInsertsSinceSweep = 0;
      sweepExpiredApiBuckets();
    }
    apiRateMap.set(key, { count: 1, resetAt: now + API_RATE_WINDOW_MS });
    return { allowed: true };
  }
  if (entry.count >= limit) {
    const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
    return { allowed: false, retryAfter: retryAfterSec };
  }
  entry.count++;
  return { allowed: true };
}

// Opportunistic sweep — keep the Map from growing unbounded under attack.
// Triggered every ~1000 inserts (cheap counter check, expensive sweep rare).
let pageRateInsertsSinceSweep = 0;
function sweepExpiredPageBuckets() {
  const now = Date.now();
  for (const [k, v] of pageRateMap) {
    if (now > v.resetAt) pageRateMap.delete(k);
  }
}

/**
 * Returns the remaining-budget info or null if the request is allowed.
 * Side-effect: increments the bucket counter.
 */
function checkPageRateLimit(ip: string, authenticated: boolean): { allowed: true } | { allowed: false; retryAfter: number } {
  const now = Date.now();
  const limit = authenticated ? PAGE_RATE_LIMIT_AUTH : PAGE_RATE_LIMIT_ANON;
  const key = `page:${authenticated ? "auth" : "anon"}:${ip}`;
  const entry = pageRateMap.get(key);
  if (!entry || now > entry.resetAt) {
    // New window — opportunistic sweep before insert to bound growth.
    if (++pageRateInsertsSinceSweep >= 1000) {
      pageRateInsertsSinceSweep = 0;
      sweepExpiredPageBuckets();
    }
    pageRateMap.set(key, { count: 1, resetAt: now + PAGE_RATE_WINDOW_MS });
    return { allowed: true };
  }
  if (entry.count >= limit) {
    const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
    return { allowed: false, retryAfter: retryAfterSec };
  }
  entry.count++;
  return { allowed: true };
}

/** Extracts client IP from NextRequest (X-Forwarded-For first hop).
 *
 *  NOTE: `NextRequest.ip` was removed from the public type in Next 13+. The
 *  portable approach is to read `X-Forwarded-For` (set by Cloudflare / Vercel
 *  ingress / any reverse proxy in front of the runtime). When SGTX runs behind
 *  Vercel, the Vercel proxy already sets X-Forwarded-For to the client IP, so
 *  this is reliable in all production deployments. */
function getClientIp(req: NextRequest): string | null {
  const xf = req.headers.get("x-forwarded-for");
  if (xf) {
    const first = xf.split(",")[0]?.trim();
    if (first) return first;
  }
  // Fallback: true-client-ip (Cloudflare Enterprise) or x-real-ip (nginx).
  const real = req.headers.get("x-real-ip");
  if (real) return real.trim();
  return null;
}

export async function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;

  // 1. CORS preflight
  if (req.method === "OPTIONS") {
    return new NextResponse(null, { status: 204, headers: corsHeaders(req) });
  }

  // 2. Security headers on all responses
  const response = NextResponse.next();
  applySecurityHeaders(response, req);

  // 3. Cron routes — fail-closed CRON_SECRET verification
  // CERT-32 P0 FIX: Cron endpoints now require a valid CRON_SECRET in ALL
  // environments. The previous code allowed unsigned cron requests in
  // non-prod (Vercel previews, staging, CI) — an attacker could trigger
  // cron-only mutations (e.g. governor audit cron, brain-os daily sync)
  // by hitting the URL directly.
  const isCron = CRON_ROUTES.has(path) || (path.startsWith("/api/sgtx/") && path.endsWith("/cron"));
  if (isCron) {
    const cronSecret = process.env.CRON_SECRET;
    if (!cronSecret) {
      // Fail-closed in ALL environments — no CRON_SECRET means no cron access.
      return NextResponse.json({ error: "Cron secret not configured" }, { status: 503 });
    }
    const authHeader = req.headers.get("authorization") || "";
    const providedSecret = authHeader.replace("Bearer ", "");
    // Timing-safe comparison (edge-compatible): hash both sides with SHA-256
    // via Web Crypto, then compare the fixed-length digests. Prevents leaking
    // secret-prefix information through early-exit string comparison.
    const [a, b] = await Promise.all([
      crypto.subtle.digest("SHA-256", new TextEncoder().encode(providedSecret)),
      crypto.subtle.digest("SHA-256", new TextEncoder().encode(cronSecret)),
    ]);
    const timingSafeEqual = (x: ArrayBuffer, y: ArrayBuffer) => {
      if (x.byteLength !== y.byteLength) return false;
      const vx = new Uint8Array(x), vy = new Uint8Array(y);
      let diff = 0;
      for (let i = 0; i < vx.length; i++) diff |= vx[i] ^ vy[i];
      return diff === 0;
    };
    if (!timingSafeEqual(a, b)) {
      return NextResponse.json({ error: "Unauthorized: invalid cron secret" }, { status: 401 });
    }
    return response;
  }

  // 4. Public routes — no auth required
  //
  // TRADETRUST P0 REMEDIATION (SGTX mandate §1):
  // Method-aware public-route exception for `/api/sgtx/tradetrust/verify`.
  // GET (documentation) is public; POST (verification) requires a
  // verified SGTX access JWT and is enforced inside the route handler
  // via verifyToken(). This replaces the prior blanket registration of
  // the path in PUBLIC_ROUTES, which made POST public and bypassed
  // authentication entirely.
  if (
    path === "/api/sgtx/tradetrust/verify" &&
    (req.method === "GET" || req.method === "HEAD")
  ) {
    // Public documentation path. Apply the anonymous rate-limit budget
    // so an unauthenticated client cannot DDoS it.
    const ip = getClientIp(req);
    if (ip) {
      const decision = checkApiRateLimit(ip, false);
      if (!decision.allowed) {
        return NextResponse.json(
          { error: "Too many requests", retryAfter: decision.retryAfter },
          { status: 429, headers: { "Retry-After": String(decision.retryAfter) } },
        );
      }
    }
    return response;
  }
  // Part 46 — Global Trade Registry: method-aware public access.
  // GET/HEAD on /api/sgtx/global-trade/* (jurisdictions, treaties, tariffs,
  // taxes, needs, corridor lookup, sources, overview) are PUBLIC reference
  // reads under the anonymous rate-limit budget. POST (source sync) is NOT
  // public — it falls through to JWT auth + OWNER/ADMIN role enforcement
  // inside the route handler.
  if (
    path.startsWith("/api/sgtx/global-trade/") &&
    (req.method === "GET" || req.method === "HEAD")
  ) {
    const ip = getClientIp(req);
    if (ip) {
      const decision = checkApiRateLimit(ip, false);
      if (!decision.allowed) {
        return NextResponse.json(
          { error: "Too many requests", retryAfter: decision.retryAfter },
          { status: 429, headers: { "Retry-After": String(decision.retryAfter) } },
        );
      }
    }
    return response;
  }
  if (path === "/api/sgtx/tradetrust/verify") {
    // POST/PUT/DELETE/etc. on this path — fall through to the
    // auth-required path below. Do NOT return the public-route
    // response.
  } else if (path.startsWith("/api/sgtx/global-trade/")) {
    // Part 46 — Global Trade Registry: same method-aware policy as
    // tradetrust above. GET/HEAD (jurisdictions, treaties, tariffs,
    // taxes, needs, corridor lookup, sources, overview) are public
    // reference reads — the world trade registry is a public-good
    // dataset. POST/PUT/DELETE (admin-triggered source sync) falls
    // through to the auth-required path below; the route handler
    // additionally enforces OWNER/ADMIN role.
  } else if (
    // P0 SECURITY FIX (Task 6-D): method-aware public routes have a public
    // GET handler but their POST/PUT/PATCH/DELETE mutations must be auth-
    // gated. The path stays in PUBLIC_ROUTES so GET remains public, BUT
    // the public-route fast-path is skipped for non-GET methods on these
    // paths — they fall through to the standard JWT verification + CSRF
    // check below. Mirrors the tradetrust/verify pattern above.
    !(METHOD_AWARE_PUBLIC_ROUTES.has(path) && req.method !== "GET" && req.method !== "HEAD") &&
    (PUBLIC_ROUTES.has(path) || isPublicPattern(path))
  ) {
    // FIX-12-FINAL / Fix 3 — even public /api/sgtx/* routes get the anonymous
    // API rate-limit budget so an unauthenticated client cannot DDoS them.
    if (path.startsWith("/api/sgtx/")) {
      const ip = getClientIp(req);
      if (ip) {
        const decision = checkApiRateLimit(ip, false);
        if (!decision.allowed) {
          return NextResponse.json(
            { error: "Too many requests", retryAfter: decision.retryAfter },
            { status: 429, headers: { "Retry-After": String(decision.retryAfter) } },
          );
        }
      }
    }
    // F-1 FIX (2026-11-11 stress test, root-cause): public routes that
    // "check auth themselves" (e.g. /api/v1/trade/drafts, /api/v1/gtid/resolve)
    // read x-sgtx-payload to enrich responses with caller-specific fields.
    // Previously the middleware returned early for public routes WITHOUT
    // injecting the header, so these routes always saw null → 401 even with
    // a valid token. Now: if a valid token is present, inject the same
    // identity headers as the authenticated path (non-blocking — the route
    // stays public, but caller identity is surfaced when available).
    const authHeaderPub = req.headers.get("authorization");
    const sessionCookiePub = req.cookies.get("sgtx-session")?.value;
    const tokenPub = authHeaderPub?.replace("Bearer ", "") || sessionCookiePub;
    if (tokenPub) {
      const payloadPub = await verifyTokenEdge(tokenPub);
      if (payloadPub) {
        const pubHeaders = new Headers(req.headers);
        const pubTenantGtid = payloadPub.tenantGtid || payloadPub.sub;
        pubHeaders.set("x-tenant-gtid", String(pubTenantGtid));
        pubHeaders.set("x-employee-id", String(payloadPub.sub));
        pubHeaders.set("x-role", String(payloadPub.role || "USER"));
        pubHeaders.set("x-mfa-verified", String(payloadPub.mfaVerified || false));
        // gtid alias for the 62 routes that read caller?.gtid (see F-1 fix above)
        const pubPayloadWithAlias = { ...payloadPub, gtid: (payloadPub as any).gtid || pubTenantGtid || payloadPub.sub };
        pubHeaders.set("x-sgtx-payload", JSON.stringify(pubPayloadWithAlias));
        return NextResponse.next({ request: { headers: pubHeaders } });
      }
    }
    // V21.2.10 P0 CONTAINMENT (2026-12-14, audit 3-c FC-4 / §8.1 "UI
    // visibility is not authorization" + P0.5 item #6): a request reaching
    // the public fast-path WITHOUT a valid token must never be able to
    // self-declare an identity. Untrusted inbound identity headers are
    // STRIPPED (technically, at the middleware — not merely ignored by
    // routes) so downstream getCaller()/requireGovernor() sees an
    // anonymous caller instead of a spoofed OWNER identity.
    const spoofable = [
      "x-tenant-gtid",
      "x-employee-id",
      "x-role",
      "x-mfa-verified",
      "x-sgtx-payload",
    ];
    if (spoofable.some((h) => req.headers.get(h) !== null)) {
      const sanitized = new Headers(req.headers);
      for (const h of spoofable) sanitized.delete(h);
      return NextResponse.next({ request: { headers: sanitized } });
    }
    return response;
  }

  // 5. Non-API routes (static assets, pages) — apply page-rate-limit then pass through
  if (!path.startsWith("/api/")) {
    // ── Cockpit rebuild (Phase 0) — public page routes ────────────────
    // /login and /join must be reachable without auth (so the user can
    // sign in / sign up). The legacy / page is also public (marketing
    // landing).
    if (PUBLIC_PAGE_ROUTES.has(path) || path === "/") {
      const ip = getClientIp(req);
      if (ip) {
        const decision = checkPageRateLimit(ip, false);
        if (!decision.allowed) {
          return NextResponse.rewrite(new URL("/too-many-requests", req.url), { status: 429 });
        }
      }
      return response;
    }

    // ── Cockpit rebuild — authenticated page routes ──────────────────
    // /home, /trades, /trades/[ustn], /trades/new, /operations, /money,
    // /trust, /network, /admin all require a verified session JWT.
    const isCockpitPage =
      path === "/home" ||
      path === "/trades" ||
      path.startsWith("/trades/") ||
      path === "/operations" ||
      path.startsWith("/operations/") ||
      path === "/money" ||
      path === "/trust" ||
      path === "/network" ||
      path === "/admin" ||
      path.startsWith("/admin/") ||
      path === "/portal";

    if (isCockpitPage) {
      const ip = getClientIp(req);
      const authHeader = req.headers.get("authorization");
      const sessionCookie = req.cookies.get("sgtx-session")?.value;
      const token = authHeader?.replace("Bearer ", "") || sessionCookie;

      if (!token) {
        // Redirect to /login with the intended destination preserved.
        const next = encodeURIComponent(path);
        return NextResponse.redirect(new URL(`/login?next=${next}`, req.url));
      }
      const payload = await verifyTokenEdge(token);
      if (!payload) {
        const next = encodeURIComponent(path);
        return NextResponse.redirect(new URL(`/login?next=${next}`, req.url));
      }

      // Admin-only enforcement: /admin requires ADM tenant type.
      if (ADMIN_ONLY_PAGE_ROUTES.has(path) || path.startsWith("/admin/")) {
        const tenantGtid = payload.tenantGtid || payload.sub;
        let tenantType: string | null = null;
        try {
          // We can't import `db` in middleware (edge runtime), so we can't
          // do a DB lookup. We rely on the JWT `role` claim instead —
          // PLATFORM_ADMIN or ADMIN is allowed. The defense-in-depth DB
          // check happens in the route handler (or the page-level
          // useSession hook + the dashboard API's IDOR check).
          const role = (payload as any).role || "";
          if (role !== "PLATFORM_ADMIN" && role !== "ADMIN") {
            return NextResponse.json(
              { error: "Forbidden: admin role required" },
              { status: 403 },
            );
          }
        } catch {
          // If the check throws, fail-closed.
          return NextResponse.json(
            { error: "Forbidden: admin verification failed" },
            { status: 403 },
          );
        }
      }

      // Inject verified identity headers for downstream page handlers.
      // R2 FIX (2026-11-11, stress-test F-1): also inject x-sgtx-payload as
      // JSON.stringify(payload) — 64 /api/v1/* route handlers read this header
      // to enrich responses with caller-specific fields. Without it they
      // returned null and the routes appeared unreachable. Root cause: the
      // middleware never set this header even though the route contract
      // required it. Now set in BOTH auth paths (here + line ~1624 below).
      const requestHeaders = new Headers(req.headers);
      requestHeaders.set("x-tenant-gtid", String(payload.tenantGtid || payload.sub));
      requestHeaders.set("x-employee-id", String(payload.sub));
      requestHeaders.set("x-role", String(payload.role || "USER"));
      requestHeaders.set("x-mfa-verified", String((payload as any).mfaVerified || false));
      // F-1 FIX (2026-11-11 stress test, root-cause): 62 /api/v1/* route handlers
      // read `caller?.gtid` from x-sgtx-payload but the JWT carries `tenantGtid`.
      // Add a `gtid` alias so both field-name conventions resolve. This unblocks
      // all 62 routes without touching each route file.
      const payloadWithAlias = { ...payload, gtid: (payload as any).gtid || payload.tenantGtid || payload.sub };
      requestHeaders.set("x-sgtx-payload", JSON.stringify(payloadWithAlias));
      return NextResponse.next({ request: { headers: requestHeaders } });
    }

    // Other non-API routes (static assets, /verify/*, etc.) — apply
    // page-rate-limit then pass through.
    const ip = getClientIp(req);
    if (ip) {
      // Determine if this page request carries a valid session — authenticated
      // sessions get a higher rate budget (they are real users navigating the SPA).
      const authHeader = req.headers.get("authorization");
      const sessionCookie = req.cookies.get("sgtx-session")?.value;
      const token = authHeader?.replace("Bearer ", "") || sessionCookie;
      let isAuthenticated = false;
      if (token) {
        // Soft check: a verified JWT grants the higher limit. An invalid token
        // falls back to the anonymous limit (don't reward token-forging actors).
        const payload = await verifyTokenEdge(token);
        isAuthenticated = !!payload;
      }
      const decision = checkPageRateLimit(ip, isAuthenticated);
      if (!decision.allowed) {
        // Branded 429 HTML response — the user is in a browser, give them
        // something readable rather than a JSON envelope.
        const body = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>SGTX — Too many requests</title>
<style>
  :root { color-scheme: dark; }
  body { margin:0; min-height:100vh; display:flex; align-items:center; justify-content:center;
         font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
         background: oklch(0.14 0.005 240); color: oklch(0.92 0.004 60); padding: 1rem; }
  .card { max-width: 28rem; text-align:center; }
  .wm { font-weight:700; letter-spacing:.22em; font-size:1.25rem;
        background: linear-gradient(135deg, oklch(0.92 0.10 90) 0%, oklch(0.80 0.15 80) 38%, oklch(0.66 0.13 70) 68%, oklch(0.88 0.09 92) 100%);
        -webkit-background-clip:text; background-clip:text; -webkit-text-fill-color:transparent; }
  h1 { font-size:1.875rem; margin:1.25rem 0 .5rem; }
  p { color: oklch(0.60 0.008 60); font-size:.875rem; line-height:1.6; margin:.5rem 0; }
  code { font-family: ui-monospace, "SF Mono", Menlo, monospace; color: oklch(0.75 0.13 75); }
</style>
</head>
<body>
  <div class="card">
    <div class="wm">SGTX</div>
    <h1>Too many requests</h1>
    <p>You have exceeded the rate limit. Please wait and try again.</p>
    <p>Retry in <code>${decision.retryAfter}</code> seconds.</p>
    <p style="margin-top:1.5rem; font-size:.75rem; opacity:.7;">Sovereign Governed Trade Execution</p>
  </div>
</body>
</html>`;
        return new NextResponse(body, {
          status: 429,
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Retry-After": String(decision.retryAfter),
            "Cache-Control": "no-store",
          },
        });
      }
    }
    return response;
  }

  // 6. Protected API routes — VERIFY JWT
  //
  // CERT-32 P0 FIX: Removed the dev-mode auth bypass.
  //
  // The previous code (lines 973-980 in the prior version) allowed ANY
  // non-production `NODE_ENV` (preview, staging, CI, misconfigured prod) to
  // pass through protected API routes with NO token at all, attaching only
  // an `X-Auth-Warning: no-auth-token-dev` header. This made every Vercel
  // preview deployment, every staging environment, and any misconfigured
  // production instance trivially vulnerable to:
  //   * unauthenticated data exfiltration (GET routes)
  //   * unauthenticated mutations (POST/PUT/DELETE routes) — including
  //     contract lock, payment, customs declarations, dispute filing,
  //     and admin impersonation.
  //
  // Replacement policy: authentication is enforced in ALL environments.
  // Demo logins are routed through a separate `/api/v1/auth/demo-login`
  // endpoint that mints demo-scoped JWTs and is restricted to
  // non-production environments. (See src/app/api/v1/auth/demo-login/route.ts.)
  const authHeader = req.headers.get("authorization");
  const sessionCookie = req.cookies.get("sgtx-session")?.value;
  const token = authHeader?.replace("Bearer ", "") || sessionCookie;

  if (!token) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const payload = await verifyTokenEdge(token);
  if (!payload) {
    return NextResponse.json({ error: "Invalid or expired token" }, { status: 401 });
  }

  // ── P1 SECURITY HARDENING (2026-11-21 audit): /api/sgtx/admin/* family ────
  // Admin monitoring/config endpoints (schema-guard, metrics, integration-
  // status, config-history, impersonation-log, cra-monitoring, policy, tenant,
  // config mutations) must require the ADMIN role SERVER-SIDE. Previously
  // only /admin/* PAGE routes were role-gated; any authenticated tenant
  // (e.g. a buyer demo session) could read admin health/config telemetry.
  // No tenant business data or credentials were exposed (telemetry only),
  // but the blueprint (§11/§16) requires role enforcement server-side, not
  // via client-side gating (home page only *fetches* admin metrics when
  // tenant.type === "ADM"). /api/sgtx/admin/control-panel remains in
  // PUBLIC_ROUTES by explicit design (read-only display data; admin
  // MUTATIONS go through the Governor + 3-of-5 multisig).
  if (
    path.startsWith("/api/sgtx/admin/") &&
    path !== "/api/sgtx/admin/control-panel"
  ) {
    const apiAdminRole = (payload as any).role || "";
    if (apiAdminRole !== "PLATFORM_ADMIN" && apiAdminRole !== "ADMIN") {
      return NextResponse.json(
        { error: "Forbidden: admin role required" },
        { status: 403 },
      );
    }
  }

  // FIX-12-FINAL / Fix 3 — API rate limit on /api/sgtx/* (authenticated bucket).
  // Applied AFTER JWT verification so a valid session gets the higher 200/min
  // budget; an invalid token has already returned 401 above (so it never
  // reaches here). A missing token in dev mode bypasses (above) without
  // consuming an authenticated bucket; in prod it returns 401 (also above).
  if (path.startsWith("/api/sgtx/")) {
    const ip = getClientIp(req);
    if (ip) {
      const decision = checkApiRateLimit(ip, true);
      if (!decision.allowed) {
        return NextResponse.json(
          { error: "Too many requests", retryAfter: decision.retryAfter },
          { status: 429, headers: { "Retry-After": String(decision.retryAfter) } },
        );
      }
    }
  }

  // Declared early (right after token verification) so both the demo-scope
  // guard below and the CSRF check further down can use it without
  // used-before-declaration TS errors.
  const MUTATION_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
  const isMutation = MUTATION_METHODS.has(req.method);

  // P1 FIX (SEC-006, revised 2026-11-03): Enforce demo JWT scope — demo-scoped
  // tokens cannot perform mutations (POST/PUT/PATCH/DELETE) in PRODUCTION.
  // They can only read (GET).
  //
  // REVISION RATIONALE (owner directive 2026-11-03 — "the new trade request
  // doesn't work in buyer"): the unconditional block made every demo workflow
  // dead-on-arrival — pilots could log in via demo-login but never submit a
  // trade request, quote, or document. The demo-login route itself is already
  // gated (404 in Vercel production unless SGTX_ENABLE_DEMO_LOGIN=true), so
  // the scope guard now mirrors that policy exactly:
  //   * dev / Vercel preview           → demo mutations ALLOWED (full workflow
  //     walkthrough is the entire point of a demo login)
  //   * Vercel production              → demo mutations BLOCKED (read-only
  //     showcase; full login required to touch real data)
  //
  // 2026-11-22 AMENDMENT: when SGTX_ENABLE_DEMO_LOGIN=true is explicitly set
  // on production, demo mutations are ALLOWED — the operator enabled demo
  // login specifically to walk through the full end-to-end workflow. Setting
  // SGTX_ENABLE_DEMO_LOGIN=false on go-live blocks both demo login AND demo
  // mutations (the original read-only showcase behavior).
  const isProductionDeployment =
    process.env.NODE_ENV === "production" && (process.env.VERCEL_ENV || "production") === "production";
  const demoLoginEnabled = process.env.SGTX_ENABLE_DEMO_LOGIN === "true";
  const demoScope = (payload as any).scope;
  if (isProductionDeployment && !demoLoginEnabled && Array.isArray(demoScope) && demoScope.includes('demo') && isMutation) {
    return NextResponse.json(
      { error: 'Demo-scoped tokens cannot perform mutations in production. Use a full login.', code: 'DEMO_SCOPE_BLOCKED' },
      { status: 403 },
    );
  }

  // 7. CSRF check (FIX-AUTH-COUNTRIES-KYC / Fix 1)
  //
  // For all state-changing methods on PROTECTED (non-public) API routes, the
  // client MUST echo the access JWT's `csrf` claim in the `X-CSRF-Token`
  // header. The token is issued on login (see /api/v1/auth/login) and embedded
  // in the JWT body — only a holder of the decoded JWT can produce it.
  //
  // Public + auth-bootstrap routes (login, refresh, mfa, logout, passkey,
  // recovery, sso) are EXEMPT — they issue tokens rather than consume them.
  // The middleware edge runtime cannot import the Node-side
  // `validateCsrfToken()` (which uses Buffer + timingSafeEqual); we inline an
  // equivalent comparison using Web Crypto primitives.
  const CSRF_EXEMPT_PREFIXES = [
    "/api/v1/auth/login",
    "/api/v1/auth/refresh",
    "/api/v1/auth/mfa",
    "/api/v1/auth/logout",
    "/api/v1/auth/passkey",
    "/api/v1/auth/recovery",
    "/api/v1/auth/sso/",
    "/api/v1/onboarding", // onboarding-start uses its own one-shot token
  ];
  const isCsrfExempt = CSRF_EXEMPT_PREFIXES.some((p) => path === p || path.startsWith(p));
  if (isMutation && !isCsrfExempt && payload.csrf) {
    const headerToken = req.headers.get("x-csrf-token");
    if (!headerToken || !(await safeEqualEdge(headerToken, payload.csrf))) {
      return NextResponse.json(
        { error: "CSRF token missing or invalid" },
        { status: 403, headers: { "Vary": "Origin" } },
      );
    }
  }

  // 8. Inject verified identity into request headers for downstream handlers
  const tenantGtid = payload.tenantGtid || payload.sub;
  const employeeId = payload.sub;
  const role = payload.role || "USER";
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-tenant-gtid", String(tenantGtid));
  requestHeaders.set("x-employee-id", String(employeeId));
  requestHeaders.set("x-role", String(role));
  requestHeaders.set("x-mfa-verified", String(payload.mfaVerified || false));
  // F-1 FIX (2026-11-11 stress test, root-cause): add `gtid` alias for the 62
  // /api/v1/* routes that read caller?.gtid. See matching fix above.
  const payloadWithAlias = { ...payload, gtid: (payload as any).gtid || tenantGtid || employeeId };
  requestHeaders.set("x-sgtx-payload", JSON.stringify(payloadWithAlias));

  return NextResponse.next({
    request: { headers: requestHeaders },
  });
}

/**
 * Timing-safe string comparison using Web Crypto (edge-compatible).
 * Returns false early if lengths differ — same behavior as Node's timingSafeEqual.
 *
 * @param a - client-supplied header value.
 * @param b - JWT `csrf` claim.
 * @returns true if equal (constant-time on equal-length inputs).
 */
async function safeEqualEdge(a: string, b: string): Promise<boolean> {
  if (a.length !== b.length) return false;
  const enc = new TextEncoder();
  const bufA = enc.encode(a);
  const bufB = enc.encode(b);
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode("sgtx-csrf-compare"),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
  // HMAC both inputs with the same key — if they're equal, the HMACs are equal.
  // Comparing the HMACs (not the inputs) leaks no byte-level timing info.
  const [macA, macB] = await Promise.all([
    crypto.subtle.sign("HMAC", key, bufA),
    crypto.subtle.sign("HMAC", key, bufB),
  ]);
  // Use the built-in constant-time compare from SubtleCrypto.verify (self-verify trick).
  const ok = await crypto.subtle.verify("HMAC", key, macA, bufB);
  // We only return true if both: HMACs equal AND the self-verify confirms byte equality.
  return ok && arraysEqual(new Uint8Array(macA), new Uint8Array(macB));
}

/**
 * Constant-time Uint8Array equality (no early-exit on first differing byte).
 */
function arraysEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

// ============ Helpers ============

function isPublicPattern(path: string): boolean {
  if (path.startsWith("/api/sgtx/corridor/") && !path.includes("/analytics")) return true;
  if (path.startsWith("/api/sgtx/port/")) return true;
  if (path.startsWith("/api/sgtx/jurisdictions")) return true;
  if (path.startsWith("/api/sgtx/tcn/corridor/")) return true;
  // Tier 2: public Certificate of Origin verification endpoint (no auth).
  if (path.startsWith("/api/sgtx/certificates/public/")) return true;
  // v18 §4.12.4 — Trust Passport public verification (token = capability).
  // The token in the URL acts as the capability token — anyone with the
  // token can verify the passport (no JWT required). The route returns
  // {valid: false, reason: "revoked" | "expired" | ...} for invalid tokens.
  if (/^\/api\/v1\/trust\/verify\/[^/]+$/.test(path)) return true;
  // v18 §5.5.2 — USTN master object resolution. The route checks auth
  // itself and returns 401 for unauthenticated callers. Keeping it out of
  // PUBLIC_ROUTES would have the middleware return 401 instead of the
  // route's structured error response.
  if (/^\/api\/v1\/ustn\/[^/]+$/.test(path)) return true;
  if (/^\/api\/v1\/ustn\/[^/]+\/[^/]+$/.test(path)) return true;
  // FIX-LAB-FEATURES — LAB Certificate of Analysis printable HTML.
  // GET /api/sgtx/lab-tests/[id]/certificate-pdf returns an A4 printable
  // HTML page. Public so anyone with the lab test ID (e.g. customs broker,
  // buyer, seller, financing bank) can verify + print the certificate
  // without a session cookie — same precedent as /api/sgtx/certificates/public/.
  // Mutation endpoints under /api/sgtx/lab-tests/[id]/* (start, upload-results)
  // remain auth-gated.
  if (/^\/api\/sgtx\/lab-tests\/[^/]+\/certificate-pdf$/.test(path)) return true;
  // v18 §6.16 + §8.13 — Trade draft + Packing lock/unlock dynamic routes
  // These routes check auth themselves (caller must be owner / locker)
  if (/^\/api\/v1\/trade\/draft\/[^/]+$/.test(path)) return true;
  if (/^\/api\/v1\/packing\/[^/]+\/(lock|unlock|reprint)$/.test(path)) return true;
  // v18 gap endpoints — dynamic routes that check auth themselves
  if (/^\/api\/v1\/trade\/[^/]+\/command-center$/.test(path)) return true;
  if (/^\/api\/v1\/financing\/pre-clearance\/[^/]+$/.test(path)) return true;
  if (/^\/api\/v1\/financing\/pre-clearance\/[^/]+\/(accept|respond)$/.test(path)) return true;
  if (/^\/api\/v1\/distressed\/listing\/[^/]+$/.test(path)) return true;
  if (/^\/api\/v1\/quote\/[^/]+\/accept$/.test(path)) return true;
  // v18 gap — trade/drafts (plural) + finance/request (alias)
  if (/^\/api\/v1\/trade\/drafts$/.test(path)) return true;
  if (/^\/api\/v1\/finance\/request$/.test(path)) return true;
  // Part 32 — Demurrage: dynamic [ustn] GET route. Pattern:
  //   /api/sgtx/demurrage/<ustn>  (single segment after demurrage/)
  // P0 SECURITY FIX (Task 6-D): the negative lookahead excludes the literal
  // mutation sub-route names (calculate, dispute, track) — they're POST
  // mutations that were previously matched by this regex (since they're
  // single-segment paths after /demurrage/) and thus unintentionally public.
  // Now they fall through to the standard JWT + CSRF-gated path below.
  // The legitimate GET sub-routes (forecast, alerts, port-free-time) are
  // still in PUBLIC_ROUTES as exact strings, so they remain public.
  if (/^\/api\/sgtx\/demurrage\/(?!calculate$|dispute$|track$)[^/]+$/.test(path)) return true;
  // Part 31 — Bond Management: dynamic [id] GET/PATCH route. Pattern:
  //   /api/sgtx/bonds/<bondId>  (single segment after bonds/, excluding
  //   the literal sub-route names create|list|verify|allocate|release|
  //   calculate|status|renew which are already in PUBLIC_ROUTES).
  if (/^\/api\/sgtx\/bonds\/[^/]+$/.test(path)) return true;
  // Phase 5 — Transport & Logistics Orchestration Fabric (Task 5-api).
  // All transport routes are also in PUBLIC_ROUTES (with [param] placeholders).
  // These regexes match the actual runtime paths where the [param] is a real value
  // (cuid / USTN / quoteId / etc.). Belt-and-braces — PUBLIC_ROUTES already covers
  // the template form; the regex covers the runtime form.
  if (path.startsWith("/api/sgtx/transport/")) {
    // Allow every /api/sgtx/transport/* path EXCEPT the ones that collide
    // with sub-resources that need their own (e.g. none currently — all transport
    // routes are public for the demo portal). If a future route needs auth, add
    // an explicit exclusion here.
    return true;
  }
  // Phase 6 — Financial & Commercial Execution Fabric (Task 6-api).
  // All finance routes are also listed in PUBLIC_ROUTES (with [param] placeholders).
  // These regexes match the actual runtime paths where the [param] is a real value
  // (cuid / USTN / paymentId / lcNumber / traderGtid / financierGtid / etc.).
  // Belt-and-braces — PUBLIC_ROUTES already covers the template form; the regex
  // covers the runtime form. Routes that need auth should be added as explicit
  // exclusions inside this branch.
  if (path.startsWith("/api/sgtx/finance/")) {
    // P0 FIX (SEC-008): Block financial MUTATION endpoints (reverse, call, claim, pay)
    // while allowing GET (read) endpoints through.
    const financeMutations = /\/(reverse|call|claim|pay|cancel|withdraw|liquidate)$/;
    if (financeMutations.test(path)) return false;
    // HARDEN (P0-4, session-4 audit): the "financier-private" read endpoints must
    // NOT be public. `financiers/[id]/financed-companies` is documented in its
    // own route comment as "This directory is private. Never shared with other
    // financiers" — yet this blanket allow made it anonymous-readable, along
    // with `cases/financier/[financierGtid]` (all borrower cases incl.
    // collateral values and margin-call state). Both now require a verified
    // JWT (the standard protected-route flow below scopes them to the caller).
    // Case-level mutations (disburse/accept/settle/repay) are also denied here
    // so they can never trust a body-supplied actorGtid from an anonymous call.
    const financePrivate = /\/(financed-companies|disburse|accept|settle|repay)$/;
    if (financePrivate.test(path)) return false;
    if (/\/cases\/financier\//.test(path)) return false;
    return true;
  }
  // Phase 7 — Post-Trade Completion Fabric (Task 7-api-admin).
  // All completion routes are also listed in PUBLIC_ROUTES (with [param] placeholders).
  // These regexes match the actual runtime paths where the [param] is a real value
  // (cuid / USTN / claimId / returnId / packageId / parentUstn / etc.). Belt-and-braces
  // — PUBLIC_ROUTES already covers the template form; the regex covers the runtime form.
  // Routes that need auth should be added as explicit exclusions inside this branch.
  if (path.startsWith("/api/sgtx/completion/")) {
    // P0 FIX (SEC-008): Block completion MUTATION endpoints (accept, reject, mark-paid)
    const completionMutations = /\/(accept|reject|mark-paid|complete|approve)$/;
    if (completionMutations.test(path)) return false;
    return true;
  }
  // Phase 8 — Worldwide Integration Catalog + Gap Control Center (Task 8-api-admin).
  // All integrations routes are also listed in PUBLIC_ROUTES (with [param] placeholders).
  // These regexes match the actual runtime paths where the [param] is a real value
  // (cuid / connectorId / jurisdictionCode / gapId / laneId / alertId / etc.).
  // Belt-and-braces — PUBLIC_ROUTES already covers the template form; the regex
  // covers the runtime form. Routes that need auth should be added as explicit
  // exclusions inside this branch.
  if (path.startsWith("/api/sgtx/integrations/")) {
    // Allow every /api/sgtx/integrations/* path EXCEPT the existing root
    // `/api/sgtx/integrations` endpoint (which is already in PUBLIC_ROUTES
    // for the legacy IntegrationsFull dashboard). All Phase 8 sub-paths are
    // public for the Government portal admin shell + trader portals.
    return true;
  }
  // Phase 9 — Worldwide Country Activation + Regulatory Change Management
  // (Task 9-api-admin). All regulatory routes are also listed in PUBLIC_ROUTES
  // (with [param] placeholders). These regexes match the actual runtime paths
  // where the [param] is a real value (cuid / changeId / workflowId /
  // versionId / countryCode / ustn / etc.). Belt-and-braces — PUBLIC_ROUTES
  // already covers the template form; the regex covers the runtime form.
  // Routes that need auth should be added as explicit exclusions inside this branch.
  if (path.startsWith("/api/sgtx/regulatory/")) {
    // P0 SECURITY FIX (Task 6-D): /changes/<id>/assign-governor is a POST
    // mutation that assigns a governor to a regulatory change. The runtime
    // form was previously public via this blanket prefix match — now auth-
    // gated. (Other regulatory mutations — assign-multisig, suspend, resume,
    // cancel, complete-step, advance, reject, rollback, activate, archive —
    // remain out-of-scope for this fix; only assign-governor was flagged.)
    if (path.endsWith("/assign-governor")) return false;
    // Allow every other /api/sgtx/regulatory/* path. All Phase 9 routes are
    // public for the Government portal admin shell (Regulatory Change Center)
    // + trader portals. Tenant scoping is via body / query params.
    return true;
  }
  // Phase 10 — Production Readiness Center (Task 10-api-admin).
  // All readiness routes are also listed in PUBLIC_ROUTES (with [param]
  // placeholders). These regexes match the actual runtime paths where the
  // [param] is a real value (cuid / ustn / reportId / etc.). Belt-and-braces
  // — PUBLIC_ROUTES already covers the template form; the regex covers the
  // runtime form. Routes that need auth should be added as explicit exclusions
  // inside this branch. The /api/sgtx/readiness/cron route is NOT covered
  // here — it requires CRON_SECRET (in CRON_ROUTES above).
  if (path.startsWith("/api/sgtx/readiness/")) {
    // Allow every /api/sgtx/readiness/* path EXCEPT /cron (in CRON_ROUTES
    // above) AND the two POST mutation routes flagged by Task 6-D:
    //   - /run-all-tests  (POST sweep that runs every verification)
    //   - /governor-coverage  (POST runs verifyGovernorCoverage)
    // Both were previously public via this blanket prefix match — now JWT +
    // CSRF-gated. The other readiness routes (GET + the e2e/country-tests/
    // multimodal-tests/etc. POST verifications) remain public for the
    // Government portal admin shell + trader portals.
    if (path === "/api/sgtx/readiness/run-all-tests") return false;
    if (path === "/api/sgtx/readiness/governor-coverage") return false;
    return true;
  }
  // Constitutional Amendment Engines (Task amendment-gates-api).
  // All constitutional routes are also listed in PUBLIC_ROUTES (with
  // [param] placeholders). This regex matches the actual runtime paths
  // where the [param] is a real value (cuid / USTN / eventId /
  // exceptionId / legId / instructionId / obligationId / gatewayId /
  // packetId / entryId / etc.). Belt-and-braces — PUBLIC_ROUTES already
  // covers the template form; the regex covers the runtime form. Routes
  // that need auth should be added as explicit exclusions inside this branch.
  if (path.startsWith("/api/sgtx/constitutional/")) {
    // P0 FIX (SEC-008): Block constitutional MUTATION endpoints (submit, process, reopen)
    const constMutations = /\/(submit|process|reopen)$/;
    if (constMutations.test(path)) return false;
    // REMEDIATION-SPRINT-1 F-01 FIX: the ExternalIdentifier registry routes
    // (identifiers + identifiers/link) accept MUTATIONS (register/link) that
    // create rows tying external refs to USTNs. They were blanket-public via
    // this prefix match, allowing unauthenticated spoofing of CARGOX_REF /
    // BL_NUMBER / etc. against any USTN. Both GET (list) + POST (register/link)
    // are now auth-gated (JWT required) — correct for tenant-scoped data.
    if (/\/identifiers(\/link)?$/.test(path)) return false;
    return true;
  }
  // v17 §20 — Unified Compliance Engines (Task P3b). All engines routes are
  // also listed in PUBLIC_ROUTES. This regex matches any runtime sub-path
  // (e.g. /api/sgtx/engines/classification/validate). Belt-and-braces —
  // PUBLIC_ROUTES already covers the template form.
  if (path.startsWith("/api/sgtx/engines/")) {
    return true;
  }
  // v17 §24 Phase 4 — Global Expansion (Task P4a). All all-world-adapters,
  // sovereign-nodes + mutual-ustn routes are also listed in PUBLIC_ROUTES.
  // Belt-and-braces — PUBLIC_ROUTES already covers the template form.
  if (
    path.startsWith("/api/sgtx/all-world-adapters/") ||
    path.startsWith("/api/sgtx/sovereign-nodes/") ||
    path.startsWith("/api/sgtx/mutual-ustn/")
  ) {
    return true;
  }
  // v17 §16 Phase 4 — Mobile Companion Apps + Voice + Customer Care (Task P4c).
  // All voice, customer-care, and mobile routes are also listed in PUBLIC_ROUTES.
  // Belt-and-braces — PUBLIC_ROUTES already covers the template form. This
  // regex covers the runtime [id] forms (e.g. /api/sgtx/customer-care/session/CCARE-xxx/message).
  // V21.2.10 P0 CONTAINMENT (2026-12-14, audit 3-c FC-5 / §18.1): the voice
  // EXECUTION endpoint is a sensitive mutation (AI intent must never
  // auto-approve/settle, §18.1) — excluded from the public pattern.
  if (
    (path.startsWith("/api/sgtx/voice/") && !path.startsWith("/api/sgtx/voice/execute")) ||
    path.startsWith("/api/sgtx/customer-care/") ||
    path.startsWith("/api/sgtx/mobile/")
  ) {
    return true;
  }
  // v17 §16 Phase 4 — Notification Center, Task Center, Anonymous Trade,
  // Special Rate Manager, Constitutional Policies Editor, Focus Mode, Help
  // Center (Task P4b). All routes are also listed in PUBLIC_ROUTES. These
  // regexes match the actual runtime paths where the [id]/[ustn] segment is
  // a real value (cuid / USTN / rateId / proposalId / articleId / ticketId).
  // Belt-and-braces — PUBLIC_ROUTES already covers the template form.
  if (
    path.startsWith("/api/sgtx/notifications/") ||
    path.startsWith("/api/sgtx/task-center/") ||
    path.startsWith("/api/sgtx/anonymous-trade/") ||
    path.startsWith("/api/sgtx/special-rate-manager/") ||
    path.startsWith("/api/sgtx/constitutional-policies/") ||
    path.startsWith("/api/sgtx/focus-mode/") ||
    path.startsWith("/api/sgtx/help-center/")
  ) {
    return true;
  }
  // v18 §9.27 — Dynamic Fee Engine (Task V18-A). All 5 fee routes are also
  // listed in PUBLIC_ROUTES. These regexes match the actual runtime paths
  // where the [ustn] segment is a real value (cuid / USTN). Belt-and-braces
  // — PUBLIC_ROUTES already covers the template form; this regex covers the
  // runtime form. estimate + trace are intentionally public for fee
  // transparency; calculate / decision / validate are public for the demo
  // portal + admin/gov shells. Rate-limited by the anonymous API bucket.
  if (path.startsWith("/api/sgtx/fees/")) {
    return true;
  }
  // v17 §18.26 + §3.5 + §20.110 + §20.111 (Task P4d). All routes are also
  // listed in PUBLIC_ROUTES. These regexes match the actual runtime paths
  // where the [param] is a real value (e.g. /api/sgtx/sar/<sarId>/status).
  // Belt-and-braces — PUBLIC_ROUTES already covers the template form.
  if (
    path === "/api/v1/openapi.json" ||
    path === "/api/v1/status" ||
    path === "/api/v1/keys" ||
    path === "/api/v1/public-endpoints"
  ) {
    return true;
  }
  // SAR filing status / report sub-paths use the [id] segment.
  if (
    path.startsWith("/api/sgtx/sar/") &&
    (path.endsWith("/status") || path.endsWith("/report"))
  ) {
    return true;
  }
  if (path.startsWith("/api/sgtx/signature-legality/")) return true;
  if (path.startsWith("/api/sgtx/data-localization/")) return true;
  // v18 §13.8 + §13.9 + §13.11 — Payment Failure & Retry + Payment Health
  // Score + Payment SLA Monitoring (Task V18-D). All routes are also listed
  // in PUBLIC_ROUTES. Belt-and-braces — covers the runtime [legId] / [ustn]
  // forms. Rate-limited by the anonymous API bucket.
  if (
    path === "/api/sgtx/payment/failure" ||
    (path.startsWith("/api/sgtx/payment/sla/") && (path.endsWith("/status") || path.endsWith("/breaches") || path.endsWith("/start") || path.endsWith("/end"))) ||
    // V21.2.10 P0 CONTAINMENT (2026-12-14, §14.11 — no blind retry/route
    // switch while an outcome may be ambiguous): the /retry sub-path is
    // removed from the public pattern; escalation stays authenticated too.
    (path.startsWith("/api/sgtx/payment/") && path.includes("/health"))
  ) {
    return true;
  }
  // v18 §13.10 — Trade Memory Payment Events (Task V18-D).
  if (path.startsWith("/api/sgtx/trade-memory/payment-events")) return true;
  // v18 §4.7 — Bank Mandate & Capability Registry (Task V18-D).
  // V21.2.10 P0 CONTAINMENT (2026-12-14): bank-mandate public branch removed —
  // beneficiary/banking-detail capture requires authenticated actor (§8.3).
  // if (path.startsWith("/api/sgtx/bank-mandate/")) return true;
  // v18 §8.7-§8.9 — Provider Quotations + Payment Manifest (Task V18-B).
  // All 10 routes are also listed in PUBLIC_ROUTES. Belt-and-braces —
  // covers the runtime [id] / [ustn] forms. Rate-limited by the
  // anonymous API bucket.
  if (
    path === "/api/sgtx/quotations" ||
    path === "/api/sgtx/quotations/compare" ||
    path.startsWith("/api/sgtx/quotations/")
    // V21.2.10 P0 CONTAINMENT (2026-12-14): payment-manifest branch removed —
    // TradePayableGroup-shaped mutations must be JWT + Governor-gated (§8.2).
    // path === "/api/sgtx/payment-manifest" ||
    // path.startsWith("/api/sgtx/payment-manifest/")
  ) {
    return true;
  }
  // v18 §12.7-§12.9 + §13.4 — Payment Engine (Task V18-C). All 19 routes
  // are also listed in PUBLIC_ROUTES. Belt-and-braces — covers the runtime
  // [ustn] / [id] forms (e.g. /api/sgtx/feelock/USTN-EG-EXP-.../verify).
  // Rate-limited by the anonymous API bucket.
  // P0 SECURITY FIX (Task 6-D): /api/sgtx/settlement/dispatch removed from
  // this list — it's a POST mutation that triggers bank settlement dispatch
  // and was previously public via this branch. Now JWT + CSRF-gated.
  // V21.2.10 P0 CONTAINMENT (2026-12-14, audits 3-a/3-c/3-d): this entire
  // payment-engine public branch is removed — milestone triggers (§13.4),
  // settlement generation/ingestion/fallback (§14.2/§14.5/§14.11), FeeLock
  // (§20.2), deferred payments (§13.4) and QC-hold freeze/lift (§6.3) are
  // no longer reachable unauthenticated. All fall through to the standard
  // JWT + CSRF path; generation/fallback handlers are 410-disabled per the
  // blueprint boundary.
  if (
    // path === "/api/sgtx/milestone-payments/trigger" ||
    // path.startsWith("/api/sgtx/milestone-payments/") ||
    // path === "/api/sgtx/settlement/pain001" ||
    // path === "/api/sgtx/settlement/camt054" ||
    // path === "/api/sgtx/settlement/swift-gpi" ||
    // path === "/api/sgtx/settlement/bank/select" ||
    // path === "/api/sgtx/settlement/bank/fallback" ||
    // path.startsWith("/api/sgtx/feelock/") ||
    // path === "/api/sgtx/deferred-payments" ||
    // path.startsWith("/api/sgtx/deferred-payments/") ||
    // path === "/api/sgtx/qc-hold-payments/freeze" ||
    // path.startsWith("/api/sgtx/qc-hold-payments/")
    false
  ) {
    return true;
  }
  // §19 + §20 — Country Payment Profiles + Finance Approval Matrix
  // Dynamic routes: /api/sgtx/payments/country/:cc + /api/sgtx/payments/finance-checklist/:cc
  // (also /all + /summary which are already in PUBLIC_ROUTES above)
  if (
    /^\/api\/sgtx\/payments\/country\/[^/]+$/.test(path) ||
    /^\/api\/sgtx\/payments\/finance-checklist\/[^/]+$/.test(path)
  ) {
    return true;
  }
  return false;
}

function corsHeaders(req: NextRequest): Record<string, string> {
  const origin = req.headers.get("origin") || "";
  const allowedOrigins = (process.env.SGTX_ALLOWED_ORIGINS || "").split(",").map(s => s.trim()).filter(Boolean);
  const isAllowedDevOrigin = !isProd && (
    origin.startsWith("http://localhost:") ||
    origin.startsWith("http://127.0.0.1:")
  );
  const allowOrigin = allowedOrigins.includes(origin)
    ? origin
    : isAllowedDevOrigin
      ? origin
      : "";
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type, X-tenant-gtid, X-CSRF-Token",
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Max-Age": "86400",
  };
}

function applySecurityHeaders(response: NextResponse, req: NextRequest) {
  const cors = corsHeaders(req);
  for (const [k, v] of Object.entries(cors)) {
    if (v) response.headers.set(k, v);
  }
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("X-XSS-Protection", "1; mode=block");

  // IMPL-10a (M-037): Cross-Origin isolation headers.
  //  - COOP same-origin:    prevents window.opener cross-origin access (tab-nabbing).
  //  - COEP require-corp:   blocks cross-origin resources without CORP/CORS opt-in
  //                         (defense-in-depth against Spectre-style data exfiltration).
  //  - CORP same-origin:    blocks this origin's responses from being embedded by
  //                         other sites (defense against cross-origin resource inclusion).
  // NOTE: COEP=require-corp is strict — third-party <img>/<script> without CORS will
  // fail to load. The existing CSP already restricts img/script/connect to 'self'+https,
  // and all first-party assets are same-origin, so this is safe for SGTX. If a future
  // integration needs to load an unauthenticated cross-origin resource, the resource
  // must send `Cross-Origin-Resource-Policy: cross-origin` or be loaded via <script crossorigin>.
  response.headers.set("Cross-Origin-Opener-Policy", "same-origin");
  response.headers.set("Cross-Origin-Embedder-Policy", "require-corp");
  response.headers.set("Cross-Origin-Resource-Policy", "same-origin");

  // IMPL-10a (M-023): Permissions-Policy — allow microphone + camera for the
  // SGTX Voice Command feature (execution/voice-command, settlement/voice-approve,
  // accessibility flows). All other powerful APIs remain locked down.
  // (self) restricts the API to same-origin contexts only — no third-party iframes
  // (and frame-ancestors 'none' in CSP already prevents framing anyway).
  response.headers.set(
    "Permissions-Policy",
    "camera=(self), microphone=(self), geolocation=(), accelerometer=(), gyroscope=(), usb=(), bluetooth=(), payment=()",
  );

  if (isProd) {
    response.headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
  }
  const csp = [
    "default-src 'self'",
    // Dev mode requires 'unsafe-eval' for React DevTools + Turbopack HMR hydration hooks.
    isProd ? "script-src 'self' 'unsafe-inline'" : "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    "connect-src 'self' https:",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
  response.headers.set("Content-Security-Policy", csp);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|sgtx-logos|.*\\.png$|.*\\.jpg$|.*\\.jpeg$|.*\\.gif$|.*\\.svg$|.*\\.ico$|.*\\.webp$).*)",
  ],
};
