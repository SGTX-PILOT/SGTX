# SGTX P0.6.1 — Controlled Security Remediation Readiness Report — Revision 1

**Status line (mandatory): Preparation and controlled proof of concept; not production-authorized.**

**Revision:** 1 (P0.6.1 — COO executive gate corrections), 2026-12-11.
**Supersedes:** `docs/security/P0-6/SGTX_P0-6_READINESS_REPORT.md` @ `e8719ce8` (preserved unmodified as historical evidence; no finding, test result, or evidence record was rewritten — see the Revision 1 change log below).
**Role:** Lead Platform Engineer, Application Security Architect and Remediation Delivery Lead
**Reporting to:** COO / Project Manager
**Repository:** `SGTX-PILOT/SGTX` — evidence at `remediation/p0-5-controlled-v1` @ `e8719ce8`; this revision on `remediation/p0-6-1-docs-v1` (documentation-only).
**Controlling specifications:** `SGTX_BLUEPRINT_v20.0_FULL_MASTER.md`, CCL-010 (no unratified v21.2.1 Part 33/34 behavior introduced)
**Pinned analysis commit:** `c3744b86bec594c3eb4fd94846db40350fc8d383`
**Analyzer:** Stage 0 v2.1.0 — deterministic; byte-identical reruns proven (`evidence/stage0/v2/DETERMINISM-PROOF.txt`)

---

## Revision 1 change log

| Section | Change vs P0.6 original |
|---|---|
| §2 | R-02 and R-05 wording corrected per COO review (detail: `SGTX_P0-6-1_STAGE0_RECONCILIATION_REV1.md`) |
| §5 | WI-1 order corrected to **WI-1b → WI-1a → WI-1c → WI-1d**; WI-1b header-REMOVAL semantics (empty string ≠ removal); WI-1d manual per-route review constraints |
| §6 | WI-3 corrections: six Inngest functions verified from source; duplicate scheduling checked across Inngest / Vercel Cron / in-process schedulers; no production-secret provisioning claims; no dashboard sync; PSP simulation-adapter truthfulness; Didit durable idempotency |
| §7 | WI-5 additions: transaction-reference validation; no external event dispatch changes outside D-3; fail-closed (no simulated settlement) when the bank-evidence contract is unavailable |
| §8 | WI-4 now governed by the recorded DP-8 and DP-9 decision records; ID-only deletion manifests are not rollback/recovery |
| §9 | CI gate exception model revised: no PR-body text-tag bypass; exceptions require trusted maintainer/reviewer approval recorded in CI evidence; unresolved records always visible |
| §10 | Expanded into the standalone test & acceptance matrix (revision includes per-batch gates) |
| §11/§17 | Dependency graph and sequence revised (WI-1b first) |
| §§1, 3, 4, 12–16 | Carried forward; updated only where noted |

Sections carried forward unchanged remain in force exactly as issued at `e8719ce8`.

---

## 1. Baseline verification — **VERIFIED**

P0.6 verification (carried forward) and the P0.6.1 re-verification (this phase):

| Reference | Expected | P0.6.1 observed | Match |
|---|---|---|---|
| `main` | `354439ed4289deff016e1d242daf533d7b818497` | same (GitHub API, twice this phase) | ✅ |
| PR #8 | open, draft, unmerged; head `phase1/ci-stabilization-p0-containment-v2` @ `c3744b86` | same; 21 commits / 209 files / +18,598 −6,677 | ✅ |
| `remediation/p0-5-controlled-v1` | `e8719ce8e9abc614765e1a4cc4f7a6de75f09829` | same — evidence-only commit over `c3744b86`; zero `src/` changes (verified per-file: 20 files, all docs/evidence/tools, +92,265) | ✅ |

Repository protection honored: main untouched; PR #8 untouched; no force-push / rebase / merge; `db/backups/integrity-manifest.json` untouched (the local working copy's modified state was left as-is); all source verification performed in an isolated clone (`/home/z/sgtx-p061-isolated`, shallow clone @ `e8719ce8`). No production credentials, databases, deployments, crons, or webhooks were accessed or modified. TinyFish remains disabled.

**Methodology note (verification integrity, carried forward):** during P0.6 evidence review, a tool-output sanitization artifact briefly displayed settlement-route code incorrectly; byte-level verification (`od -c` on the authoritative git blob) and two independent parsers (Bun.Transpiler, tsc 5.9.3) disproved it. All quoted line evidence was re-verified byte-exactly against the git blob. No finding rests on unverified display output. In P0.6.1, every additionally quoted fact (Inngest route, vercel.json, proxy.ts sections, sandbox route, scheduler files, package.json, .env.example) was read from the isolated clone at `e8719ce8` or via the GitHub API at the same ref.

---

## 2. Stage 0 reconciliation corrections — **R-01 RESOLVED · R-02 TOTAL RECONCILED (partition membership UNKNOWN) · R-03 RESOLVED · R-04 UNKNOWN · R-05 PARTIALLY RECONCILED** (revised)

Full detail: `SGTX_P0-6-1_STAGE0_RECONCILIATION_REV1.md` (supersedes the P0.6 reconciliation report wording; originals preserved). Summary:

| ID | Question | Outcome (Revision 1) |
|---|---|---|
| R-01 | 1,968 vs 1,967 route files | **RESOLVED** — delta file `src/app/api/route.ts` (blob `0277710b…`); Rule A = 1,967, Rule B = 1,968. Framework-inferred methods: 1,146. `main` has 1,972 (Phase 1 deleted the 4 `sgtx/onboarding/*` routes). |
| R-02 | 596 vs 334+260+6=600 | **TOTAL RECONCILED** — 596 = 192 + 6 + 398 (disjoint) **at `main`**; at `c3744b86` the same population is 591 = 188 + 6 + 397. **The historical partition produces a net difference of four (600 − 596). Exact member-level duplication or misassignment cannot be established without the lost original membership lists.** Revision 1 does NOT claim exactly four identifiable members and does not identify any specific pair as part of the discrepancy. No reclassification performed. |
| R-03 | Seven historical populations | **RESOLVED (structural)** — no v1 membership lists were ever committed; four-way classification delivered per population. |
| R-04 | 739 = 614 + 125 financial pairs | **NOT REPRODUCIBLE → UNKNOWN** — 12 perimeter variants tested; none yields 739/614. Authoritative ledgers: CORE 394 (258 mutating / 21 resolved non-mutating / 115 unknown), BROAD 494 (315 mutating), IMPORT 508 (473 mutating), full membership machine-readable. |
| R-05 | 1,001/1,051; 542/548; 33/21 | **PARTIALLY RECONCILED** — reproducible definitions preserved for **1,001** (require-governor importers @2026-10-28→11-01), **1,051** (any-governor importers @`main`), **542** (gate-calling route files @`c3744b86`). **The original meaning of 548 remains UNKNOWN**; the numerical match between 548 and the distinct-file count of the 591-pair population is an observation only, NOT proof of the historical definition. **The historical 33/21 rule remains UNKNOWN**; v2 counts (13 route files / 1 financial) are authoritative current-state counts under the documented v2 rule, not a reproduction of the v1 rule. |

**New reconciliation finding (WI-1 input, carried):** **470 route files import `requireGovernor` without ever calling it** at `c3744b86` (1,005 importers − 535 callers) — "Governor-washing".

**Cron matrix (WI-4 input, exact reproduction of Stage 0 figures):** 15 vercel entries; **5 authentication mismatches** (`brain-os/learn`, `codex-pesticides/sync`, `eu-pesticides/sync`, `regional-pesticides/sync`, `nowlun/sync` — middleware class JWT_PROTECTED, so Vercel cron can never authenticate); **4 method mismatches** (`brain/cron`, `nowlun/sync`, `sandbox/reset`, `tri/cron` — no GET export → 405, job never runs). `nowlun/sync` is in both sets.

---

## 3. Confirmed vulnerabilities — all **VERIFIED** (byte-exact source evidence, pinned commit; carried forward unchanged)

| # | ID | Finding | Evidence (file:line, verified against git blob) | Severity |
|---|---|---|---|---|
| V-1 | WI-1-A | `authorizeTenant` **fails open**: unauthenticated callers are authorized for any tenant | `src/lib/sgtx/auth/caller.ts:20` | Critical |
| V-2 | WI-1-B | `requireAdmin` **fails open**: anonymous callers pass the admin check | `caller.ts:27` | Critical |
| V-3 | WI-1-C | Identity derived from **spoofable headers** (`x-tenant-gtid`, `x-role`, `x-mfa-verified`) with no cryptographic verification in the helper itself | `caller.ts:11-16` | Critical on public routes |
| V-4 | WI-1-D | `OWNER`/`ADMIN` role from the spoofable header grants **cross-tenant** access | `caller.ts:22` | Critical |
| V-5 | WI-1-E | **188 PUBLIC mutating route/method pairs with no route-level auth signal** at `c3744b86` (192 at main); plus 6 public mutating pairs relying on header identity only | `populations.json → P2` (full membership) | Critical |
| V-6 | WI-1-F | **397 JWT-protected mutating pairs with no route-level authorization gate** | same | High |
| V-7 | WI-1-G | **470 dead `requireGovernor` imports** (Governor-washing) | reconciliation §R-05 | High |
| V-8 | WI-3-A | Inngest endpoint: signature check **presence-only, production-only, empty-string-only**; no HMAC verification; no replay protection; official SDK (`inngest@^4.21.1`, installed — verified `package.json:92`) unused | `inngest/route.ts:32-35`; hand-rolled dispatch at 38-143 | Critical |
| V-9 | WI-3-B | Unauthenticated callers can **trigger financial jobs** through V-8 | `inngest/route.ts:41-59` | Critical |
| V-10 | WI-3-C | All four PSP adapters are **simulation stubs with hardcoded, public-repository secrets** (`fawry-sim-secret-v1`, `paymob-sim-secret-v1`, `whsec_stripe_sim_v1`, `CBE_IPN_MTLS_SIM_FINGERPRINT`) — forgeable by anyone who reads the repo | `psp-adapters.ts:166,247,335,430` | Critical |
| V-11 | WI-3-D | PSP webhook route hardcodes `mode: "SIMULATION"`; dead `requireGovernor` import | `psp/[provider]/webhook/route.ts:2,60` | High |
| V-12 | WI-3-E | Didit webhook **fails open when `DIDIT_WEBHOOK_SECRET` is unset** | `onboarding/didit/webhook/route.ts:14-22`; lib `didit.ts:110-137` (verifier itself sound) | Critical |
| V-13 | WI-5-A | Settlement confirm: identity from **unverified `x-sgtx-payload` header**; any authenticated tenant qualifies as a "bank" | `v1/settlement/confirm/route.ts:13-17,32` | Critical |
| V-14 | WI-5-B | **Caller-supplied `bank_gtid`** overrides caller identity in Governor record, rate-limit key, activity log, response | `route.ts:39` | Critical |
| V-15 | WI-5-C | **Locally written Governor ALLOW** — decision record fabricated by the route; `governorDecide()` never invoked | `route.ts:54-67` (verdict literal :61) | Critical |
| V-16 | WI-5-D | **Caller assertion → SETTLED** with no bank-origin evidence verification (camt.054 / pain.002 / UETR accepted raw; manifest id never validated) | `route.ts:34-45,76` | Critical |
| V-17 | WI-5-E | **Misleading gate reporting**: response claims `governor_verdict: "ALLOW", governor_gate: "G1U39…"` — string literals, not an evaluated gate | `route.ts:111` | High |
| V-18 | WI-4-A | Sandbox reset: `document.deleteMany({ where: { uploaderGtid } })` — **no sandbox filter**; deletes the tenant's real/production documents (trade deletion *is* sandbox-scoped) | `sandbox/reset/route.ts:39-41` vs `:28-35` | Critical |
| V-19 | WI-4-B | Sandbox reset: tenant identity **body-supplied**; CRON_SECRET holder can target any tenant; no Governor gate (dead import :2); lifecycle check is not a sandbox-only restriction; no dry-run, audit, idempotency, concurrency guard | `route.ts:2,13-24` | Critical |
| V-20 | WI-4-C | Sandbox reset: weekly **GET** cron vs **POST-only** route → guaranteed 405; the scheduled reset never runs | vercel.json `0 3 * * 0` vs route exports | High |
| V-21 | WI-4-D | Scheduler: 5 cron auth mismatches + 4 method mismatches (§2) — 5 jobs can never authenticate, 4 can never execute | `cron-matrix.json` | High |
| V-22 | WI-1-H | `requireGovernor` uses **body-supplied `actorGtid` for anonymous callers** | `require-governor.ts:71-90` | High |
| V-23 | WI-1-I | Public routes pass client headers through **unstripped** — on 566 PUBLIC route files (1,000 PUBLIC pairs), `getCaller()`-style identity reads are attacker-controlled (verified precisely: `proxy.ts` public branch returns the original request when no valid token — pass-through at `proxy.ts:1468-1486`) | `proxy.ts` public branch | High |

**Nothing in this phase was fixed** — implementation is gated on the Section 16 authorization (narrower scope, per the granular table). All findings are **VERIFIED**; the designs are **DESIGN COMPLETE**; the corrections remain **NOT AUTHORIZED**.

---

## 4. Root-cause analysis — carried forward unchanged

1. **Dual identity authorities with fail-open semantics** (V-1..V-4, V-13, V-22, V-23). Verified middleware is the only identity authority; the unverified `getCaller()` header-reads and the fail-open helpers are the residual second authority.
2. **Governor enforcement is optional and unverifiable** (V-7, V-15, V-17, V-22) — import surface (1,005) massively exceeds call surface (535).
3. **Webhook verification confused with signature-header presence** (V-8..V-12) — simulation stubs with public constants promoted into production paths.
4. **Settlement authority inverted** (V-13..V-17) — caller assertion became settlement proof; the platform (not the bank) writes the ALLOW.
5. **Scheduler/configuration drift** (V-18..V-21) — vercel.json, CRON_ROUTES, PUBLIC_ROUTES, and route implementations evolved independently; the analyzer now cross-checks them.

P0.6.1 addition: **multi-scheduler drift** — the same business operations are scheduled through up to three independent mechanisms (Inngest self-declared schedules, Vercel Cron, in-process `setInterval`), with no single owner per operation (§6.2).

---

## 5. WI-1 — Identity and authorization design — **DESIGN COMPLETE** (revised)

### 5.1 Canonical identity flow (target state; revised)

```
Request
  → proxy.ts (middleware, the ONLY identity authority)
      1. CRON_SECRET check (cron surface) — unchanged, fail-closed
      2. JWT verify (verifyTokenEdge) — fail-closed in production when secrets unset
      3. Verified claims → request headers (x-tenant-gtid, x-employee-id, x-role,
         x-mfa-verified, x-sgtx-payload)
      4. Non-public routes without a valid JWT → 401 (existing)
      5. **REVISED: on every path where NO valid JWT was verified, the five untrusted
         identity headers are REMOVED from the forwarded request (deleted — not set
         to empty strings).** Setting an empty string is NOT removal and is a defect.
         This closes V-23. (Current state: the public branch injects headers only
         when a valid token exists, then returns the ORIGINAL request otherwise —
         proxy.ts:1468-1486.)
  → route handler
      6. getCaller(req) — reads ONLY middleware-injected headers (now trustworthy)
      7. authorizeTenant(caller, resourceTenantGtid) — fail-closed rewrite
      8. requireAdmin(caller) — fail-closed rewrite
      9. requireGovernor(req, opts) — Governor decision; verified identity always wins
```

Rules: caller-supplied identity (body/query) may **enrich** but never **override** verified identity; unauthenticated = denied for every state-changing operation; one identity authority (the middleware); existing GTID values and identity semantics preserved.

### 5.2 Authorization decision model (carried forward)

The 8-row per-operation model (authenticated actor identity; verified tenant identity; role/permissions; resource ownership via `authorizeTenant` + DB-scoped queries; action-bound Governor decision; mandatory Governor decision for financial/customs/release mutations; human authorization on break-glass/dual-control; cryptographic evidence — Ed25519-signed decisions, verified not merely recorded) — unchanged.

### 5.3 Route-to-authorization matrix (carried forward)

3,551 pairs in `records.jsonl` (`identityAuth`): 2,520 JWT_PROTECTED · 1,000 PUBLIC · 31 CRON_SECRET; file classes: 1,382 JWT-protected · 569 public · 14 cron · 3 mixed. Unchanged.

### 5.4 Cross-tenant threat model (carried forward)

Top five scenarios (spoofed headers on public mutating routes; anonymous fail-open; forged settlement of any USTN; CRON_SECRET holder resetting an arbitrary tenant; forged PSP/Inngest webhooks) — all currently unmitigated; unchanged.

### 5.5 Fail-open inventory (carried forward)

`caller.ts:20`, `caller.ts:27`, `didit/webhook/route.ts:16-22`, `inngest/route.ts:32-35`, `require-governor.ts:75-90`, public-route header pass-through (`proxy.ts:1468-1486`). Unchanged.

### 5.6 Required code changes / test plan / rollback / dependencies

See `SGTX_P0-6-1_WI-1_DEPENDENCY_SEQUENCE.md` (corrected order **1b → 1a → 1c → 1d**, per-item specifications and batch gates). Rollback: every WI-1 change is a code-only, single-commit revert; no schema changes.

---

## 6. WI-3 — Webhook sender authentication design — **DESIGN COMPLETE** (revised)

### 6.1 Per-family inventory and verdicts (23 routes, 11 families — carried forward)

The family table (INNGEST fail-open; PSP forgeable; DIDIT fail-open on missing secret; RELEASE gated but identity-unverified — remove from PUBLIC_ROUTES; TERMINAL verify; PAYMENT_EVIDENCE verify with WI-5; MARKETPLACE apply WI-1 gates; CUSTOMS_GATEWAY per-adapter; TENANT_WEBHOOK apply WI-1 gates; SSO_CALLBACK standard flow; HELP_CENTER_CALLBACK low risk) — unchanged. No family is claimed secure without line-level verification.

### 6.2 Inngest — revised

**Installed SDK:** `inngest@^4.21.1` (verified `package.json:92`) — the official SDK migration replaces the hand-rolled route:

```ts
import { Inngest } from "inngest";
import { serve } from "inngest/next";
const inngest = new Inngest({ id: "sgtx-inngest" });
// register the six jobs as real Inngest functions (createFunction with cron triggers)
export const { GET, POST, PUT } = serve({ client: inngest, functions });
```

The SDK verifies `x-inngest-signature` (HMAC-SHA256 over the raw body), fails closed on missing/invalid signatures, protects against replay (signature timestamps), and preserves legitimate provider retries. The custom signature-comment code and the body-name dispatch switch are removed; the six jobs become registered Inngest functions so unauthenticated dispatch is structurally impossible (closes V-8/V-9).

**The exactly six function definitions — verified from source this phase** (`src/app/api/inngest/route.ts`, POST dispatch + GET discovery):

| # | Function | Target | Self-declared schedule (GET discovery only — nothing in the repo registers these with Inngest; the values are metadata, not active cron triggers) |
|---|---|---|---|
| 1 | `cron/late-fee-check` | `runLateFeeCron()` | `0 * * * *` (hourly) |
| 2 | `cron/deferred-expiry-check` | `runDeferredExpiryCron()` | `0 */6 * * *` |
| 3 | `cron/stuck-trade-alert` | `detectStuckTrades()` | `0 */12 * * *` |
| 4 | `cron/worldwide-routes-sync` | `syncAllNowlunData()` | `0 0 * * 0` (weekly) |
| 5 | `cron/governor-audit` | `auditFullLoomChain()` | `0 0 * * 0` (weekly) |
| 6 | `cron/oneclick-health` | deep-link probes (trade-request draft, payment manifest, quote submit) | `*/15 * * * *` |

The migration must register exactly these six functions; the declared schedules require confirmation as the intended cadences (any change is an explicit, recorded decision).

**Duplicate-scheduling check (performed this phase; required before any scheduler activation):**

CONFIRMED functional duplicates (Inngest job ↔ Vercel Cron route invoking the same domain function):
1. `runLateFeeCron()` — Inngest `cron/late-fee-check` (declared hourly) ↔ Vercel `/api/sgtx/payment/late-fees/cron` (daily 02:00; GET and POST both run the job).
2. `runDeferredExpiryCron()` — Inngest `cron/deferred-expiry-check` (every 6h) ↔ Vercel `/api/sgtx/payment/deferred-expiry/cron` (every 6h).
3. `syncAllNowlunData()` — Inngest `cron/worldwide-routes-sync` (declared weekly) ↔ Vercel `/api/sgtx/nowlun/sync` (every 6h; POST-only → currently 405, never runs).
4. `auditFullLoomChain()` — Inngest `cron/governor-audit` (declared weekly) ↔ Vercel `/api/sgtx/governor/audit-cron` (hourly; POST = full audit + incident creation; GET = read-only preview).

In-process schedulers (`src/lib/sgtx/brain-os/scheduler/`, started via Brain orchestrator `initialize()`, not auto-started on import):
- `daily-routes-sync.ts` — `setInterval(24h)` → `brainOrchestrator.invoke("logistics.worldwide-routes-sync")` → `syncWorldwideRoutes()` (**worldwide-port-routes tables**).
- `shipping-schedules-sync.ts` — `setInterval(12h)` (shipping schedules sync).
- `free-integrations-sync.ts` — `setInterval(24h)` (OFAC/UN/EU sanctions, FX rates, WorldBank prices, countries, UN/LOCODE, port weather).

**Name-collision finding:** `logistics.worldwide-routes-sync` (orchestrator → `syncWorldwideRoutes()`, worldwide-port-routes data) is a DIFFERENT data sink from `syncAllNowlunData()` (nowlunFreightRate / nowlunPortStatus / nowlunTransitData tables) despite the matching "worldwide routes sync" name. Both are the freight-routes-data-freshness domain; during implementation, the scheduling-ownership decision must resolve the naming overlap explicitly and record which scheduler owns which operation. No `node-cron` / cron-library usage exists anywhere in `src/` or `mini-services/` (verified).

**Resolution requirement:** exactly ONE scheduling authority per business operation before any scheduler activation; duplicates resolved by explicit recorded decision (which scheduler owns which job) in the implementation evidence. No scheduler activation in this phase.

**Signing-key handling (revised):** `INNGEST_SIGNING_KEY` exists as a variable NAME in `.env.example` (placeholder `signkey-prod-…`; verified this phase without reading or printing any real value). **Production provisioning of the secret is NOT independently evidenced and is NOT claimed.** During implementation the env var's presence is verified in the deployment environment (existence check only; value never read or printed in evidence). **No Inngest dashboard synchronization is part of this work** — removed from the P0.6 external-impact item; any provider-side action remains externally gated and not requested.

### 6.3 PSP — revised

1. Secrets move from source constants to environment variables per provider (`PSP_FAWRY_WEBHOOK_SECRET`, `PSP_PAYMOB_WEBHOOK_SECRET`, `PSP_STRIPE_WEBHOOK_SECRET`, CBE per decision 5) — **fail-closed 503 when unset in production**. These env var names are currently ABSENT from `.env.example` (verified this phase) and must be added during implementation. **The existing public simulation constants are burned (public-repository knowledge) and are NEVER promoted to production secrets** — production secrets are obtained from providers out-of-band.
2. Verify **before** process: `verified: false` ⇒ 4xx rejection and no state change.
3. Constant-time comparison for Fawry/Paymob; Stripe `t=` freshness (±5 min) enforced.
4. The simulation adapters must be clearly labeled as simulation in non-production modes; they are **never described as real provider integrations**. **Production fails closed when genuine provider verification is unavailable** — no SIMULATION mode in production paths.
5. CBE IPN: mTLS cannot terminate on Vercel; **BLOCKED on provider decision** (HMAC alternative or mTLS-terminating proxy).
6. Idempotency: durable provider event identity + unique constraint; safe retries; evidence provenance (raw payload + signature preserved).
7. **Provider-specific signing, timestamp, replay, and event-idempotency evidence is required BEFORE accepting live provider traffic** — acceptance is provider-dependent, not assumed.

### 6.4 Didit — revised

Keep the existing verifier (it is correct: 5-min freshness, canonicalization, `timingSafeEqual`). Changes: missing secret in production ⇒ 503 fail-closed (never skip); event idempotency is **durable and concurrency-safe** — a DB-backed event-identity store with a unique constraint (schema decision identified, not assumed; in-memory duplicate checking is explicitly insufficient). Duplicate events return the original result.

### 6.5 Other families (carried forward)

Release webhook: remove `/api/sgtx/release/webhook` from `PUBLIC_ROUTES`. Marketplace/tenant webhook registration writes: apply WI-1 gates. Customs-gateway and terminal families: per-adapter verification design during implementation.

---

## 7. WI-5 — Settlement integrity design — **DESIGN COMPLETE** (revised)

### 7.1 Existing state machine (carried forward)

`Trade.status` transitions: `… → SETTLED` via `v1/settlement/confirm` (caller assertion, V-16) and via event-spine replay of `PAYMENT_SETTLED` (idempotent per `(ustn, manifest)`); "G1U39" referenced only as a string (V-17); the route writes an `activity` row and a locally-fabricated `governorDecision` row (V-15).

### 7.2 Target state-transition matrix (carried forward)

The 4-row matrix (authenticated `BANK_SETTLEMENT_CONFIRMED` → SETTLED with guards; duplicate confirmation → idempotent no-op; conflicting evidence → reconciliation incident, never overwrite; AI/timer "confirmation" → rejected by design) — unchanged.

### 7.3 Evidence authenticity model (revised)

Settlement requires independently verifiable evidence: (a) verified BANK/PFI tenant (role check — currently absent, V-13) or ADM/GOV operator with dual control; (b) the camt.054/pain.002/UETR payload is validated against the stored payment manifest legs — **EndToEndId ↔ USTN, amount, currency, beneficiary, AND transaction reference** (transaction-reference validation added in Revision 1); (c) confirmation hash computed over canonicalized evidence and stored with the trade; (d) optionally provider-signed evidence where the channel supports it.

### 7.4 Bank/provider identity model (carried forward)

`bank_gtid` is NEVER taken from the body (V-14 closed): verified caller identity, or a bank identity resolved from the manifest's mandated bank cross-checked against the caller's authorization. Bank role assignment lives in tenant records (`type: "BANK"`), enforced by the route.

### 7.5 Governor decision requirements (carried forward)

`requireGovernor(req, { action: "settlement.confirm", resourceUstn, payload })` must be called (real gate, real verdict, real signature). Locally written ALLOW records prohibited; the response reports the actual gate outcome only (V-15/V-17 closed).

### 7.6 Atomicity, idempotency, invalid transitions, migration, rollback — revised additions

- Atomicity: one `prisma.$transaction` (evidence row + Governor decision + trade update + spine event); failure rolls back all.
- Idempotency: unique key `(ustn, manifestId, evidenceHash)`; durable (DB-backed, not in-memory); duplicates return the original confirmation.
- **No external event dispatch changes outside the existing D-3 authorization boundary** — the settlement redesign does not alter external event dispatch semantics.
- **If a verified bank-evidence contract is unavailable, the route remains fail-closed rather than simulating settlement** — no fallback to simulation in production.
- Migration dependencies: none mandatory (additive columns only if evidence-hash uniqueness is schema-enforced — separate decision).
- Rollback/recovery: code-only revert; SETTLED trades wrongly created during any incident are identifiable by Governor decision provenance; the fabricated historical records remain preserved read-only, not rewritten.

**Non-custodial constraints preserved:** SGTX holds no funds, makes no payments, fabricates no bank confirmation; AI stays advisory; a timer or caller assertion is never settlement proof; the bank remains the settlement authority; only valid bank-authorized evidence can result in `Trade.status = SETTLED`.

---

## 8. WI-4 — Scheduler and sandbox integrity design — **DESIGN COMPLETE; DP-8/DP-9 RECORDED** (revised)

### 8.1 Scheduler — per the DP-8 decision record (APPROVED)

Full record: `SGTX_P0-6-1_DP-8_VERCEL_CRON_POLICY.md`. Policy: Vercel Cron endpoints use GET and authenticate `Authorization: Bearer $CRON_SECRET`; fail-closed on missing/incorrect secret (existing mechanism verified at `proxy.ts:1340-1373`: 503 when unset, 401 on invalid, SHA-256 timing-safe compare — fail-closed in ALL environments); each scheduled route's intended business operation verified individually; GET exported only where the operation is appropriate and protected; **vercel.json cannot change the Vercel Cron request method to POST** — treat as a platform constraint; sandbox reset is removed from scheduled execution; no cron activation, production deployment, or provider configuration; no unrelated scheduler semantic changes without route-level evidence.

### 8.2 Sandbox/reset — per the DP-9 decision record (APPROVED IN PRINCIPLE)

Full record: `SGTX_P0-6-1_DP-9_SANDBOX_RESET_POLICY.md`. The operation is treated as potentially destructive (V-18/V-19/V-20) and was not executed in this phase. Required design properties: verified tenant identity; explicit SANDBOX environment identity (ONBOARDING/REGISTERED no longer qualifies); sandbox-only scoping for trades AND documents; real Governor gate (the dead import becomes a live call) + `requireAdmin`; dry-run capability; durable audit evidence written before deletion; idempotent execution; protected retention boundaries (evidence rows, Governor decisions, compliance documents never deleted); no production tenant access.

**Revision 1 correction:** the P0.6 §8.2 item 10 wording ("rollback restores from that manifest") is WITHDRAWN — **a deletion manifest containing only IDs is not a rollback or recovery mechanism**. The design must propose a TESTED archival/soft-delete model or backup-and-restore model, with restore demonstrated by test (row counts + checksums), before any destructive execution is authorized. DP-9 authorizes no destructive execution, schema migration, or production operation by this documentation revision.

---

## 9. Analyzer as a CI control — **PROPOSAL REVISED** (no protected CI changes made)

Gates G1–G10 carried forward (new route files; newly exported methods; changed mutation classification; new PUBLIC state-changing handlers; missing authentication; changed Governor enforcement; webhook auth regressions; financial settlement perimeter changes; newly unresolved records; route module parseability — two independent parsers). Deterministic output makes the diff meaningful; raw route counts are reported but never gate alone.

**Revision 1 — exception model (replaces the P0.6 G1/G2 PR-body tag mechanism):**

- A PR author must NOT be able to bypass a security gate by adding a text label to the PR body. The `stage0-approve:` body-tag mechanism is withdrawn.
- Exceptions require approval by a trusted maintainer/reviewer and are recorded in CI evidence: a version-controlled, review-gated exceptions file (e.g. `evidence/stage0/exceptions.json`, CODEOWNERS-protected) whose changes require code review; each entry carries the approving reviewer, PR number, gate, and rationale; the CI job records which exceptions were applied in its run evidence.
- All unresolved analyzer records remain visible and accounted for — UNKNOWN records are listed in CI output; nothing is suppressed or hidden.

Cost ~6s analyzer + workflow minute; rollback: delete the workflow file. Still a proposal awaiting CI authorization; no protected workflow modified.

---

## 10. Security test matrix — **expanded; see standalone document**

Full matrix: `SGTX_P0-6-1_TEST_ACCEPTANCE_MATRIX.md` (per work item and per batch: tests, acceptance evidence, gates). All tests run against isolated local environments (SQLite/dev fixtures); no real external financial operations; no production data; no production `.env`. Execution is gated on implementation authorization.

---

## 11. Implementation dependency graph — **REVISED**

```
WI-1b public-route identity-header REMOVAL (proxy.ts)  ← FIRST (closes the spoofing channel)
   → WI-1a fail-closed caller.ts (authorizeTenant/requireAdmin)
      → WI-1c fail-closed requireGovernor (anonymous identity)
         → WI-1d per-route remediation batches (manual review; per-batch gates)
WI-3c Didit fail-closed (independent, code-only)
WI-3b PSP secrets→env + verify-before-process (code part independent; production secrets provider-gated)
WI-3a Inngest SDK migration (independent, code-only; duplicate-scheduling resolution decision required)
WI-5  settlement redesign (depends on WI-1a/b/c + Governor gate correctness; schema decision separate)
WI-4  sandbox hardening per DP-9 (depends on WI-1; schema additive, separate decision)
      + DP-8 alignment (GET exports + CRON_ROUTES; sandbox reset removed from schedule)
CI gate workflow (depends on committed evidence baseline — DONE at e8719ce8)
```

---

## 12. Exact proposed file changes — updated

See `SGTX_P0-6-1_AUTHORIZATION_REQUEST.md` (revised per-item change lists) and `SGTX_P0-6-1_WI-1_DEPENDENCY_SEQUENCE.md` (WI-1 order and batch gates).

---

## 13. Database/schema dependencies — updated

**No schema change is required for WI-1.** WI-3c requires a durable event-idempotency store (additive schema decision). WI-5 optionally adds a unique constraint for confirmation idempotency (additive; separate decision). WI-4 requires additive `Document.isSandbox` (+ index) and/or a `SANDBOX` lifecycle state, plus the tested archival/soft-delete or backup-restore model (DP-9). All additive and separately decision-gated. No migration, reset, or push is performed in this phase.

---

## 14. Rollback strategy — carried forward

Evidence and documentation commits: revert by commit. Implementation commits (future, post-authorization): one-commit-per-work-item, code-only, each independently revertible; no schema step without its own revert path; deployments untouched.

---

## 15. Remaining unknowns — updated

1. The v1 Stage 0 partition membership (R-02's net-difference-of-four — member level UNKNOWN), the v1 financial perimeter (739/614), the original meaning of 548, and the v1 33/21 rule — **UNKNOWN by lost evidence**, each with the closest exact reproductions documented (numerical matches to other populations are observations, not proof).
2. Terminal/customs-gateway/marketplace webhook family internals — line-level verification scheduled in the implementation phase.
3. CBE IPN mTLS termination path on Vercel — provider decision required.
4. Intended cadences of the six Inngest schedules as registered functions — confirmation decision required during WI-3a.
5. PSP production secrets and CBE path — provider-dependent; never sourced from the public simulation constants.

---

## 16. Explicit authorization requirements — **REVISED (narrower)**

**Requested:** authorization to implement — in the corrected order, per-batch — the fine-grained items in `SGTX_P0-6-1_IMPLEMENTATION_AUTHORIZATION_TABLE.md` (code-only / schema-dependent / provider-dependent / externally gated). **Explicitly not requested:** production deployment, cron activation, webhook re-enablement, Inngest dashboard synchronization, secret promotion (simulation constants → production), PR #8 merge or modification, main modification, production database access, destructive sandbox operations.

---

## 17. Recommended implementation sequence — **REVISED**

1. **WI-1b** public-route identity-header removal (proxy.ts) — first, closes the spoofing channel at the perimeter
2. **WI-1a** fail-closed `caller.ts`
3. **WI-1c** fail-closed `requireGovernor` anonymous identity
4. **WI-3c** Didit fail-closed (one-line-class fix; independent)
5. **WI-3b** PSP secrets → env + verify-before-process (code part)
6. **WI-3a** Inngest SDK migration (six functions; duplicate-scheduling resolution recorded)
7. **WI-1d** route-gate rollout in reviewed batches (after 1–3; per-batch tests + tenant-scoping evidence + analyzer delta)
8. **WI-5** settlement redesign (after 1–3 + Governor gate correctness)
9. **WI-4** sandbox hardening (after WI-1; schema after DP-9 decisions) + DP-8 alignment
10. CI gate workflow + full test-matrix execution and re-verification

---

*Every finding in this report carries one status. Summary: findings — VERIFIED; designs — DESIGN COMPLETE; corrections — NOT AUTHORIZED (awaiting COO approval of the narrower implementation scope); historical figures beyond evidence — UNKNOWN. No fix is claimed without test evidence; no test was suppressed; no historical result was rewritten.*
