# SGTX P0.6 — Controlled Security Remediation Readiness Report

**Status line (mandatory): Preparation and controlled proof of concept; not production-authorized.**

**Role:** Lead Platform Engineer, Application Security Architect and Remediation Delivery Lead
**Reporting to:** COO / Project Manager
**Repository:** `SGTX-PILOT/SGTX` — branch `remediation/p0-5-controlled-v1` (evidence commits only)
**Controlling specifications:** `SGTX_BLUEPRINT_v20.0_FULL_MASTER.md`, CCL-010 (no unratified v21.2.1 Part 33/34 behavior introduced)
**Pinned analysis commit:** `c3744b86bec594c3eb4fd94846db40350fc8d383`
**Analyzer:** Stage 0 v2.1.0 — deterministic; byte-identical reruns proven (`evidence/stage0/v2/DETERMINISM-PROOF.txt`)

---

## 1. Baseline verification — **VERIFIED**

| Reference | Expected | Observed | Match |
|---|---|---|---|
| `main` | `354439ed4289deff016e1d242daf533d7b818497` | same (GitHub API + isolated clone fetch) | ✅ |
| PR #8 | open, draft, unmerged; head `phase1/ci-stabilization-p0-containment-v2` @ `c3744b86` | same; 21 commits / 209 files / +18,598 −6,677 | ✅ |
| `remediation/p0-5-controlled-v1` | at `c3744b86` | same — **no Stage 0 work had been pushed** (v1.x evidence lost to sandbox recycle; v2 rebuild performed in this phase) | ✅ |

Repository protection honored: main untouched; PR #8 untouched; no force-push /
rebase / merge; `db/backups/integrity-manifest.json` (local working copy)
untouched — all analysis performed in an isolated clone
(`/home/z/sgtx-p06-isolated`) against `git archive` materializations of the
pinned commits. No production credentials, databases, deployments, crons, or
webhooks were accessed or modified. GitHub Actions run 47683143299 was
confirmed during Stage 0 (prior session); PR #8's check state remains green per
its mergeable status.

**Methodology note (verification integrity):** during evidence review, a
tool-output sanitization artifact briefly displayed
`evidenceReference: [manifestId, confirmationHash],` as `anifestId, …]`,
suggesting a syntax error in the settlement route. Byte-level verification
(`od -c` on the authoritative git blob) and two independent parsers (Bun.Transpiler,
tsc 5.9.3) disproved it. **All quoted line evidence below was re-verified
byte-exactly against the git blob.** No finding in this report rests on
unverified display output.

---

## 2. Stage 0 reconciliation corrections — **RESOLVED (4 fully; 3 sub-items UNKNOWN by evidence)**

Full detail: `SGTX_P0-6_STAGE0_RECONCILIATION.md` (same directory). Summary:

| ID | Question | Outcome |
|---|---|---|
| R-01 | 1,968 vs 1,967 route files | **RESOLVED** — delta file `src/app/api/route.ts` (blob `0277710b…`); Rule A (≥1 dir segment) = 1,967, Rule B (incl. root `/api` handler) = 1,968. Framework-inferred methods: 1,146. `main` has 1,972 (Phase 1 deleted the 4 `sgtx/onboarding/*` routes). |
| R-02 | 596 vs 334+260+6=600 | **Total RESOLVED** — 596 = 192 + 6 + 398 (disjoint) **at `main`**; at `c3744b86` the same population is 591 = 188 + 6 + 397. The historical partition summed to 600, proving 4 double-counted/misassigned members; the v1 category definitions were never committed → exact 4 members **UNKNOWN**. No reclassification performed. |
| R-03 | Seven historical populations | **RESOLVED structurally** — no v1 membership lists were ever committed; four-way classification (historically evidenced / source-reconstructed / inferred / unresolved) delivered per population. |
| R-04 | 739 = 614 + 125 financial pairs | **NOT REPRODUCIBLE → UNKNOWN** — 12 perimeter variants tested; none yields 739/614. Authoritative ledgers delivered: CORE 394 (258 mutating / 21 resolved non-mutating / 115 unknown), BROAD 494 (315 mutating), IMPORT 508 (473 mutating), full membership machine-readable. |
| R-05 | 1,001/1,051; 542/548; 33/21 | **1,001** = require-governor **importers** at 2026-10-28→11-01 (CERT-34 comment era) — exact. **1,051** = any-governor-lib importers at `main` — exact. **542** = gate-**calling** route files at `c3744b86` — exact. **548** = no gate-caller count matches at any sampled commit; exact match exists as the distinct-file count (548) of the 591-pair unauthorized population at `c3744b86` → v1 unit/population confusion; definition **UNKNOWN**. **33/21** local-assertion: v1 rule unknown; v2 authoritative = **13 route files / 1 financial** (full list; includes `v1/settlement/confirm`). |

**New reconciliation finding (WI-1 input):** **470 route files import
`requireGovernor` without ever calling it** at `c3744b86` — dead security
imports that create an appearance of Governor enforcement without its substance
("Governor-washing").

**Cron matrix (WI-4 input), exact reproduction of Stage 0 figures:** 15 vercel
entries; **5 authentication mismatches** (`brain-os/learn`, `codex-pesticides/sync`,
`eu-pesticides/sync`, `regional-pesticides/sync`, `nowlun/sync` — middleware
class JWT_PROTECTED, so Vercel cron can never authenticate); **4 method
mismatches** (`brain/cron`, `nowlun/sync`, `sandbox/reset`, `tri/cron` — no GET
export, Vercel cron GET → 405, job never runs).

---

## 3. Confirmed vulnerabilities — all **VERIFIED** (byte-exact source evidence, pinned commit)

| # | ID | Finding | Evidence (file:line, verified against git blob) | Severity |
|---|---|---|---|---|
| V-1 | WI-1-A | `authorizeTenant` **fails open**: unauthenticated callers are authorized for any tenant | `src/lib/sgtx/auth/caller.ts:20` `if (!caller.isAuthenticated) return { authorized: true };` | Critical |
| V-2 | WI-1-B | `requireAdmin` **fails open**: anonymous callers pass the admin check | `src/lib/sgtx/auth/caller.ts:27` same pattern | Critical |
| V-3 | WI-1-C | Identity is derived from **spoofable headers** (`x-tenant-gtid`, `x-role`, `x-mfa-verified`) with no cryptographic verification in the helper itself | `src/lib/sgtx/auth/caller.ts:11-16` | Critical on public routes (middleware overwrites them only for verified JWT bearers) |
| V-4 | WI-1-D | `OWNER`/`ADMIN` role from the same spoofable header grants **cross-tenant** access | `caller.ts:22` | Critical |
| V-5 | WI-1-E | **188 PUBLIC mutating route/method pairs with no route-level auth signal** at `c3744b86` (192 at main) — unauthenticated state changes; plus 6 public mutating pairs relying on header identity only | `populations.json → P2` (full membership) | Critical |
| V-6 | WI-1-F | **397 JWT-protected mutating pairs with no route-level authorization gate** (no tenant scoping evidence) | same | High |
| V-7 | WI-1-G | **470 dead `requireGovernor` imports** (Governor-washing) | reconciliation §R-05 | High |
| V-8 | WI-3-A | Inngest endpoint: signature check is **presence-only, production-only, empty-string-only**; any non-empty garbage header value is accepted; no HMAC verification; no replay protection; official SDK (`inngest@^4.21.1` is installed) unused | `src/app/api/inngest/route.ts:32-35`; hand-rolled dispatch switch at 38-143 | Critical |
| V-9 | WI-3-B | Unauthenticated callers can **trigger financial jobs** (`cron/late-fee-check`, `cron/deferred-expiry-check`) through V-8 | `inngest/route.ts:41-59` | Critical |
| V-10 | WI-3-C | All four PSP adapters are **simulation stubs with hardcoded, public-repository secrets**: `fawry-sim-secret-v1`, `paymob-sim-secret-v1`, `whsec_stripe_sim_v1`, `CBE_IPN_MTLS_SIM_FINGERPRINT` — signatures forgeable by anyone who reads the repo | `src/lib/sgtx/payment/psp-adapters.ts:166,247,335,430` | Critical |
| V-11 | WI-3-D | PSP webhook route hardcodes `mode: "SIMULATION"` in responses; `requireGovernor` imported but never called (dead) | `psp/[provider]/webhook/route.ts:2,60` | High |
| V-12 | WI-3-E | Didit webhook **fails open when `DIDIT_WEBHOOK_SECRET` is unset** (verification skipped entirely, all environments); KYB status then mutated from unverified input. (The lib verifier itself is sound: 5-min freshness, canonicalization, `timingSafeEqual`.) | `onboarding/didit/webhook/route.ts:14-22`; lib `didit.ts:110-137` | Critical |
| V-13 | WI-5-A | Settlement confirm: identity from **unverified `x-sgtx-payload` header** (only checks `caller?.gtid` present — any authenticated tenant qualifies as a "bank"; no ADM/GOV/BANK role check despite the comment) | `v1/settlement/confirm/route.ts:13-17,32` | Critical |
| V-14 | WI-5-B | **Caller-supplied `bank_gtid`** overrides the caller identity in the Governor record, rate-limit key, activity log and response | `route.ts:39` | Critical |
| V-15 | WI-5-C | **Locally written Governor ALLOW**: `freshDb.governorDecision.create({ verdict: "ALLOW", policyId: "settlement.confirm.v1", … })` — the decision record is fabricated by the route; `governorDecide()` is never invoked | `route.ts:54-67` (verdict literal at :61) | Critical |
| V-16 | WI-5-D | **Caller assertion → SETTLED**: `freshDb.trade.update({ where: { ustn }, data: { status: "SETTLED" } })` with **no bank-origin evidence verification** (camt.054 / pain.002 / UETR accepted raw from the body; manifest id never validated against the database) | `route.ts:34-45,76` | Critical |
| V-17 | WI-5-E | **Misleading gate reporting**: response claims `governor_verdict: "ALLOW", governor_gate: "G1U39 (settlement reconciliation verified)"` — a string literal, not an evaluated gate | `route.ts:111` | High |
| V-18 | WI-4-A | Sandbox reset: `document.deleteMany({ where: { uploaderGtid: tenantGtid } })` — **no sandbox filter**; deletes the tenant's real/production documents, not only sandbox ones (trade deletion *is* scoped by `isSandbox: true`) | `sgtx/sandbox/reset/route.ts:39-41` vs `:28-35` | Critical |
| V-19 | WI-4-B | Sandbox reset: tenant identity is **body-supplied**; CRON_SECRET holder (or any party that obtains it) can target **any tenant**; no Governor gate (dead `requireGovernor` import, line 2); lifecycle check (ONBOARDING/REGISTERED) is not a sandbox-only restriction; no dry-run, no audit trail, no idempotency/concurrency guard | `route.ts:2,13-24` | Critical |
| V-20 | WI-4-C | Sandbox reset: weekly **GET** cron vs **POST-only** route → guaranteed 405; the scheduled reset never runs (silent operational failure) | `vercel.json` entry `0 3 * * 0` vs route exports | High |
| V-21 | WI-4-D | Scheduler: 5 cron auth mismatches + 4 method mismatches (see §2) — 5 jobs can never authenticate, 4 can never execute | `cron-matrix.json` | High |
| V-22 | WI-1-H | `requireGovernor` uses **body-supplied `actorGtid` for anonymous callers** (JWT identity only wins when a verified header identity exists) | `require-governor.ts:71-90` | High |
| V-23 | WI-1-I | Public routes pass client headers through **unstripped** — on 566 PUBLIC route files (1,000 PUBLIC pairs), `getCaller()`-style identity reads are attacker-controlled | `src/proxy.ts:1455-1480` (public path returns original request when no valid token) | High |

**Nothing in this phase was fixed** — implementation is gated on the Section 10
authorization request (`SGTX_P0-6_AUTHORIZATION_REQUEST.md`). All findings are
**VERIFIED**; the designs below are **DESIGN COMPLETE**; the corrections
themselves are **NOT AUTHORIZED** yet.

---

## 4. Root-cause analysis

1. **Dual identity authorities with fail-open semantics (V-1..V-4, V-13, V-22,
   V-23).** The platform has a *verified* authority (middleware: `verifyTokenEdge`
   → header injection) and an *unverified* authority (`getCaller()` reading the
   same headers directly). Public routes and anonymous callers fall through to
   the unverified one, and both `authorizeTenant`/`requireAdmin` treat
   "no identity" as "authorized". Root cause: the helper was written for a
   world where middleware always runs first and never fails open — an
   assumption the PUBLIC_ROUTES path violates.
2. **Governor enforcement is optional and unverifiable (V-7, V-15, V-17,
   V-22).** Nothing structural distinguishes "a Governor decision record
   produced by `governorDecide()`" from "a `governorDecision.create()` call in
   route code". The import surface (1,005 files) massively exceeds the call
   surface (535), so code review and audits overestimate enforcement.
3. **Webhook verification confused with signature-header presence (V-8..V-12).**
   Each family re-implements (or half-implements) sender authentication instead
   of using the provider's official mechanism; simulation stubs with public
   constants were promoted into production paths.
4. **Settlement authority inverted (V-13..V-17).** The route was written as
   "the bank calls us and we record what it says", but it never verifies the
   caller is a bank nor the payload is bank-origin evidence — caller assertion
   became settlement proof, and the platform (not the bank) writes the ALLOW.
5. **Scheduler/configuration drift (V-18..V-21).** vercel.json, CRON_ROUTES,
   PUBLIC_ROUTES, and route implementations evolved independently; nothing
   cross-checks them (this is precisely what the analyzer now does).

---

## 5. WI-1 — Identity and authorization design — **DESIGN COMPLETE**

### 5.1 Canonical identity flow (target state)

```
Request
  → proxy.ts (middleware, the ONLY identity authority)
      1. CRON_SECRET check (cron surface) — unchanged, fail-closed
      2. JWT verify (verifyTokenEdge) — fail-closed in production when secrets unset
      3. Verified claims → request headers (x-tenant-gtid, x-employee-id, x-role, x-mfa-verified, x-sgtx-payload)
      4. **NEW: for requests without a valid JWT on non-public routes → 401 (existing)**
      5. **NEW: strip/overwrite ALL identity headers on every path where no valid
         JWT was verified (public routes included)** — closes V-23
  → route handler
      6. getCaller(req) — reads ONLY middleware-injected headers (now trustworthy)
      7. authorizeTenant(caller, resourceTenantGtid) — **fail-closed rewrite**
      8. requireAdmin(caller) — **fail-closed rewrite**
      9. requireGovernor(req, opts) — Governor decision; JWT identity always wins
```

Rules: caller-supplied identity (body/query) may **enrich** a request but never
**override** verified identity; unauthenticated = denied for every state-changing
operation; one identity authority (the middleware), no second competing one.
Existing GTID values and identity semantics are preserved.

### 5.2 Authorization decision model (per state-changing operation)

| # | Requirement | Mechanism |
|---|---|---|
| 1 | Authenticated actor identity | middleware-verified JWT claims (5.1) |
| 2 | Verified tenant identity | `caller.tenantGtid` from verified claims only |
| 3 | Role and permissions | `caller.role` + route-level `requireAdmin` (fail-closed) |
| 4 | Resource ownership | `authorizeTenant(caller, resource.tenantGtid)` (fail-closed) + DB-scoped queries (`where: { tenantGtid: caller.tenantGtid }`) |
| 5 | Transaction-specific authority | action-bound Governor decision (`requireGovernor` with `action`, `resourceUstn`, `payload`) |
| 6 | Required Governor decision | mandatory for financial/customs/release mutations (WI-5 §7) |
| 7 | Human authorization where required | break-glass / dual-control surfaces keep their Governor + admin gates (now enforced, V-19) |
| 8 | Cryptographic evidence | Ed25519-signed Governor decisions (Phase 1 foundation) — verified, not merely recorded |

### 5.3 Route-to-authorization matrix (machine-readable extract)

Per-pair middleware class and route signals are already recorded for all 3,551
pairs in `evidence/stage0/v2/c3744b86/records.jsonl` (`identityAuth` field).
Summary: 2,520 JWT_PROTECTED pairs · 1,000 PUBLIC pairs · 31 CRON_SECRET pairs;
file classes: 1,382 JWT-protected · 569 public · 14 cron · 3 mixed.

### 5.4 Cross-tenant threat model (top scenarios, all currently unmitigated)

1. Spoofed `x-tenant-gtid`/`x-role: ADMIN` on a PUBLIC mutating route →
   cross-tenant write (V-3/V-4/V-5/V-23).
2. Anonymous caller on `authorizeTenant` fail-open path → any-tenant access (V-1).
3. Any authenticated tenant calling settlement confirm as a "bank" with
   `bank_gtid` of a real bank → forged settlement of any USTN (V-13/V-14/V-16).
4. CRON_SECRET holder resetting an arbitrary tenant and destroying its
   production documents (V-18/V-19).
5. Forged PSP/Inngest webhooks driving financial jobs and payment states
   (V-8..V-12).

### 5.5 Fail-open inventory (complete, from this phase's analysis)

`caller.ts:20` (authorizeTenant), `caller.ts:27` (requireAdmin),
`didit/webhook/route.ts:16-22` (missing-secret skip), `inngest/route.ts:32-35`
(non-production no-check; empty-signature-only in production),
`require-governor.ts:75-90` (body identity for anonymous callers),
public-route header pass-through (`proxy.ts:1455-1480`).

### 5.6 Required code changes / test plan / rollback / dependencies

See `SGTX_P0-6_AUTHORIZATION_REQUEST.md` (exact files, order, and gates).
Rollback: every WI-1 change is a code-only revert (no schema changes); the
fail-closed rewrites ship behind the existing middleware, and the previous
behavior is one `git revert` away per commit.

---

## 6. WI-3 — Webhook sender authentication design — **DESIGN COMPLETE**

### 6.1 Per-family inventory and verdicts (23 routes, 11 families)

| Family | Routes | Sender-auth today | Verdict |
|---|---|---|---|
| INNGEST | `/api/inngest` | presence-only header check, prod-only (V-8) | **FAIL-OPEN — replace with official SDK** |
| PSP | `payment/psp/[provider]/{webhook,intent,confirm}`, `psp-health/select`, `gov/cbe/psp-*`, `settlement/psp-recommend` (10) | simulation adapters, hardcoded public secrets (V-10/V-11) | **FORGEABLE — secrets to env, fail-closed, verify-before-process** |
| DIDIT | `onboarding/didit/{webhook,session}` | good lib verifier, skipped when secret unset (V-12) | **FAIL-OPEN on missing secret** |
| RELEASE | `release/webhook` (×2: sgtx + v1) | Governor gate called; route is PUBLIC → anonymous callers use body identity (V-22 context) | Gated but identity-unverified — remove from PUBLIC_ROUTES |
| TERMINAL | `terminal/event` (+`terminal/events`) | PUBLIC; per proxy comments the route self-checks | Verify in implementation phase; classify PUBLIC+claimed-self-check |
| PAYMENT_EVIDENCE | `payment-evidence/*` (3) | JWT-protected per analyzer | Verify evidence-authenticity model with WI-5 |
| MARKETPLACE | `marketplace/webhooks*` (4) | outbound registration/test surfaces | Registration write surfaces — apply WI-1 gates |
| CUSTOMS_GATEWAY | `customs-gateway/webhook/[adapterId]` | adapter-dependent (CargoX/NAFEZA mTLS per remediation docs) | Verify per-adapter in implementation phase |
| TENANT_WEBHOOK | `tenant/webhook/register` | JWT-protected | Outbound registration — apply WI-1 gates |
| SSO_CALLBACK | `v1/auth/sso/callback` | OAuth code exchange (next-auth) | Standard flow; verify state/nonce in tests |
| HELP_CENTER_CALLBACK | `help-center/callback` | JWT-protected | Low risk; include in test matrix |

**Acceptance rule applied:** no family is described as secure based on the
existence of a signature header or secret variable. Families not yet
source-read line-by-line carry an explicit "verify in implementation phase"
flag in the matrix above — they are **NOT** claimed secure.

### 6.2 Inngest — official procedure (installed SDK `inngest@^4.21.1`)

Replace the hand-rolled route with the SDK's Next.js handler:

```ts
import { Inngest } from "inngest";
import { serve } from "inngest/next";
const inngest = new Inngest({ id: "sgtx-inngest" });
// register the six jobs as real Inngest functions (createFunction with cron triggers)
export const { GET, POST, PUT } = serve({ client: inngest, functions });
```

The SDK verifies `x-inngest-signature` (HMAC-SHA256 over the raw body with the
signing key), enforces key-level env (`INNGEST_SIGNING_KEY` — the existing
`signkey-prod-…` value, injected as an environment secret, never in code),
fails closed on missing/invalid signatures, supports replay protection
(signature timestamps), and preserves legitimate provider retries by design.
The custom signature-comment code and the body-name dispatch switch are
removed; the six cron jobs become registered Inngest functions so unauthenticated
dispatch is structurally impossible (closes V-8/V-9). Environment behavior is
verified in both dev (sky-key) and production (prod key) modes during testing.

### 6.3 PSP — per-provider requirements

1. Secrets move from source constants to environment variables per provider
   (`PSP_FAWRY_WEBHOOK_SECRET`, …) — fail-closed 503 when unset in production.
2. Verification **before** processing: `verified: false` ⇒ 4xx rejection and no
   state change; today's route merely reports `ok: result.verified` — an
   invalid signature must never be reportable as an authenticated event.
3. Constant-time comparison for Fawry/Paymob (Stripe path already computes an
   HMAC; CBE placeholder comparison replaced — see 5).
4. Stripe: enforce `t=` freshness (±5 min) — parsed today but never checked.
5. CBE IPN: mTLS cannot terminate on Vercel; provider decision required
   (mutual HMAC alternative or mTLS-terminating proxy) — **BLOCKED on provider
   decision**, documented in the authorization request.
6. Idempotency: durable provider event identity (event id column on the
   payment-event table) + unique constraint; safe retries; evidence provenance
   (raw payload + signature preserved with the payment evidence record).

### 6.4 Didit

Keep the existing verifier (it is correct). Changes: missing secret in
production ⇒ 503 fail-closed (never skip); event UUID idempotency inside
`processWebhookEvent`; duplicate events return the original result; replay
outside the 5-minute window already rejected by the lib.

### 6.5 Other families

Release webhook: remove `/api/sgtx/release/webhook` from `PUBLIC_ROUTES`
(requires JWT; Governor gate already called). Marketplace/tenant webhook
registration writes: apply WI-1 gates. Customs-gateway and terminal families:
per-adapter verification design during implementation (adapter contracts
already documented under `docs/remediation-cargox/`).

---

## 7. WI-5 — Settlement integrity design — **DESIGN COMPLETE**

### 7.1 Existing state machine (as implemented today)

`Trade.status` transitions touched by settlement code: `… → SETTLED` via
`v1/settlement/confirm` (caller assertion, V-16) and via event-spine replay of
`PAYMENT_SETTLED` (idempotent per `(ustn, manifest)`). Governor "G1U39" is
referenced only as a string (V-17). The route also writes an `activity` row and
a locally-fabricated `governorDecision` row (V-15).

### 7.2 Target state-transition matrix (proposed)

| From | Event (authenticated, evidence-backed) | To | Guard |
|---|---|---|---|
| any pre-settlement state | `BANK_SETTLEMENT_CONFIRMED` | `SETTLEMENT` | verified bank identity + valid camt.054/pain.002 evidence + manifest leg match + Governor ALLOW (real gate) |
| SETTLED | duplicate confirmation (same manifest/evidence hash) | SETTLED (no-op) | idempotency key `payment-settled:{ustn}:{manifestId}:{evidenceHash}` |
| SETTLED | conflicting evidence (different amount/reference) | SETTLED + reconciliation incident | never overwrite; raise incident |
| any | AI-generated or timer-based "confirmation" | (rejected) | no path — AI stays advisory; timers never settle |

### 7.3 Evidence authenticity model

Settlement requires **independently verifiable evidence**: (a) caller is a
verified BANK/PFI tenant (role check — currently absent, V-13) or an
ADM/GOV operator with dual control; (b) the camt.054/pain.002/UETR payload is
validated against the stored payment manifest legs (EndToEndId ↔ USTN,
amount/currency/beneficiary match) — currently not done at all; (c) the
confirmation hash is computed over canonicalized evidence and stored with the
trade; (d) optionally provider-signed evidence (PSP/bank API re-verification)
where the channel supports it.

### 7.4 Bank/provider identity model

`bank_gtid` is **never** taken from the body (V-14 closed): it is the verified
caller identity, or — for platform-initiated flows — a bank identity resolved
from the manifest's mandated bank, cross-checked against the caller's
authorization. Bank role assignment lives in tenant records (existing
`type: "BANK"`), enforced by the route.

### 7.5 Governor decision requirements

`requireGovernor(req, { action: "settlement.confirm", resourceUstn, payload })`
**must** be called (real gate, real verdict, real signature — Phase 1's
Ed25519 chain). Locally written ALLOW records are prohibited; the response
reports the actual gate outcome only (V-15/V-17 closed).

### 7.6 Atomicity, idempotency, invalid transitions, migration, rollback

- Atomicity: confirmation (evidence row + Governor decision + trade update +
  spine event) inside one `prisma.$transaction`; failure rolls back all.
- Idempotency: unique key `(ustn, manifestId, evidenceHash)`; duplicates
  return the original confirmation.
- Invalid-transition test cases enumerated in §10 (settlement block).
- Migration dependencies: **none mandatory** (additive columns only if
  evidence-hash uniqueness is enforced at the schema level — proposal in the
  authorization request; requires a schema decision).
- Rollback/recovery: code-only revert; SETTLED trades wrongly created during
  any incident are identifiable by Governor decision provenance (the fabricated
  records are already distinguishable: `policyId: "settlement.confirm.v1"`
  written without a gate call — read-only audit preserved, not rewritten).

**Non-custodial constraints preserved:** SGTX holds no funds, makes no
payments, fabricates no bank confirmation; AI stays advisory; a timer or caller
assertion is never settlement proof; the bank remains the settlement authority.

---

## 8. WI-4 — Scheduler and sandbox integrity design — **DESIGN COMPLETE (D-8/D-9 proposals attached)**

### 8.1 Scheduler (D-8 decision proposal — *scheduler authority*)

Finding set V-21: 5 auth mismatches, 4 method mismatches (§2). Proposal:
**DP-8:** standardize all scheduled surfaces on the middleware CRON_SECRET
gate (add the 4 sync paths + `brain-os/learn` to `CRON_ROUTES`) and align
route methods with vercel.json (export GET or change the cron entry — per-route
decision listed in the authorization request). Vercel cron activation itself
remains **NOT AUTHORIZED** in this phase; the proposal prepares it.

### 8.2 Sandbox/reset (D-9 decision proposal — *sandbox/reset disposition*)

The operation is treated as **potentially destructive** (V-18/V-19/V-20) and was
**not executed** during this phase. Target design:

1. **Verified tenant identity** — `getCaller(req)` from middleware-verified
   headers only; body `tenantGtid` may not exceed the verified identity
   (admins excepted, via `requireAdmin` fail-closed).
2. **Explicit sandbox environment identity** — `tenant.lifecycleState ===
   "SANDBOX"` (new state) or an explicit `tenant.environment === "SANDBOX"`
   flag; ONBOARDING/REGISTERED no longer qualifies (a registered production
   tenant's data must never be deletable through this route).
3. **Sandbox-only scoping** — `document.deleteMany({ where: { uploaderGtid,
   isSandbox: true } })` (mirror of the trade scoping; requires the Document
   model to carry the sandbox flag — schema decision, additive, in the
   authorization request).
4. **Explicit administrative authorization** — real Governor gate (the dead
   import becomes a live `requireGovernor` call) + `requireAdmin`.
5. **Dry-run capability** — `?dryRun=true` returns the deletion plan (counts
   + ids) without executing.
6. **Audit evidence** — a sandbox-reset audit record (actor, tenant, counts,
   dry-run flag) written before deletion.
7. **Idempotent execution** — re-running returns the prior result id.
8. **Protected retention boundaries** — evidence rows, Governor decisions, and
   compliance-relevant documents are never deleted (retention rules preserved).
9. **No production tenant access** — enforced by 1+2+3 jointly.
10. **Safe cancellation/rollback** — deletions occur inside a transaction with
    a pre-written manifest of affected ids; rollback restores from that
    manifest; cancellation = dry-run first, explicit confirm second.

**DP-9:** authorize the hardening above (code + additive schema), or
alternatively decommission the route (remove cron entry + route). Both options
are documented for executive decision; neither is implemented in this phase.

---

## 9. Analyzer as a CI control — **PROPOSAL (no protected CI changes made)**

**Objective:** gate on evidence records and source-level changes, not raw counts.

**Proposed job (new, non-protected workflow file — requires CI authorization):**
run Stage 0 v2.1.0 on the PR head and diff against the committed baseline
evidence:

| Gate | Detection | False-positive handling |
|---|---|---|
| G1 | new route files (Rule B) | requires labeled `stage0-approve:` tag in PR body — auditable exception list |
| G2 | new explicitly exported methods on existing routes | same |
| G3 | changed mutation classification (any record NON_MUTATING/UNKNOWN → MUTATING or category change) | diff of records.jsonl per recordId |
| G4 | new PUBLIC state-changing handlers (P2 population growth) | blocks by default |
| G5 | missing authentication: new mutating pair with no middleware class + no route gate | blocks by default |
| G6 | changed Governor enforcement (gate-call removed; governorDecision write added without gate) | blocks by default |
| G7 | webhook authentication regressions (webhook-family record auth signals weakened) | blocks by default |
| G8 | financial settlement perimeter changes (P3 CORE membership delta) | blocks by default |
| G9 | newly unresolved records (UNKNOWN growth) | blocks by default |
| G10 | **route module parseability** (syntax gate — two independent parsers) | blocks by default |

Cost: ~6 s analyzer runtime (measured) + workflow minute; zero dependencies
beyond bun. Deterministic output makes the diff meaningful (no flake).
Rollback: delete the workflow file; the gate never modifies code. Raw route
counts are reported but never gate alone. **No protected CI workflows were
modified** — this is a proposal awaiting authorization.

---

## 10. Security test matrix — **DESIGN COMPLETE (execution gated on implementation authorization)**

All tests run against an isolated local environment (SQLite/dev fixtures); no
real external financial operations, no production data, no production `.env`.

**Authentication (WI-1):** missing credentials → 401; invalid JWT → 401;
expired JWT → 401; wrong tenant → 403; spoofed `x-tenant-gtid` on public route
→ identity ignored/stripped; body-supplied identity mismatch → verified
identity wins + security log; unauthorized "admin" (`x-role` spoof) → 403;
unauthenticated `requireAdmin` → 401 (fail-closed); anonymous
`requireGovernor` actor → 401.

**Webhooks (WI-3):** per family — missing signature → 401/403; invalid
signature → 401/403; valid signature → processed; missing secret (prod) →
503 fail-closed; incorrect secret → 401; replayed event (outside window /
duplicate id) → rejected or idempotent no-op; cross-tenant event → 403;
malformed payload → 400; legitimate retry (same event, same signature) →
idempotent success. Inngest: unsigned POST in production → 401 (SDK);
financial job dispatch without valid signature → never executed. PSP: forged
signature using the old public constants → rejected (proves secret rotation).

**Settlement (WI-5):** caller assertion without bank evidence → 403/422; fake
bank GTID (body override) → ignored, verified identity used, incident logged;
invalid payment evidence (amount/EndToEndId mismatch vs manifest) → 422;
duplicate confirmation → idempotent 200 with original confirmation;
unauthorized state transition (non-bank tenant) → 403; conflicting evidence →
no overwrite + incident; AI-generated confirmation attempt → no path (rejected
by design); correct independently authenticated confirmation → SETTLED +
Governor ALLOW (real, signed) + spine event, all atomic.

**Scheduler (WI-4):** unauthorized invocation (no CRON_SECRET) → 401; wrong
HTTP method (GET on POST-only after fix or vice versa per DP-8) → 405;
duplicate invocation → idempotent; concurrent execution → single-writer
(advisory lock / unique claim); missing secret → 503 (all environments);
invalid secret → 401; retry after partial completion → transactional
all-or-nothing; cross-tenant execution → 403.

**Sandbox:** production environment tenant → 403; sandbox tenant → allowed
with audit; wrong tenant (body ≠ verified) → 403; missing tenant → 400;
unauthorized caller → 401/403; dry run → plan only, zero deletions; empty
sandbox → clean no-op; concurrent reset attempt → single execution; documents
of non-sandbox trades → never deleted (regression for V-18).

---

## 11. Implementation dependency graph

```
WI-1a fail-closed caller.ts rewrites ──────────────┐
WI-1b public-route header stripping (proxy.ts) ────┤
WI-1c requireGovernor anonymous-identity hardening ┼→ WI-3 (webhooks need trusted identity)
WI-1d route-gate rollout for P2 population ────────┤→ WI-5 (settlement needs WI-1 + WI-3)
                                                   └→ WI-4 (sandbox needs WI-1; scheduler is independent)
WI-3a Inngest SDK migration (independent)
WI-3b PSP secrets/env + verify-before-process (independent)
WI-3c Didit fail-closed (independent)
WI-5 settlement redesign (depends on WI-1a/b/c + Governor gate correctness)
WI-4 sandbox hardening (depends on WI-1; schema flag additive)
CI gate (depends on evidence baseline committed — DONE in this phase)
```

## 12. Exact proposed file changes

See `SGTX_P0-6_AUTHORIZATION_REQUEST.md` for the complete per-file change list
(WI-1: `src/lib/sgtx/auth/caller.ts`, `src/proxy.ts`,
`src/lib/sgtx/governor/require-governor.ts` + P2-population route files;
WI-3: `src/app/api/inngest/route.ts`, `src/lib/sgtx/payment/psp-adapters.ts`,
`src/app/api/sgtx/onboarding/didit/webhook/route.ts`, PSP routes,
`PUBLIC_ROUTES` delta; WI-5: `src/app/api/v1/settlement/confirm/route.ts`;
WI-4: `src/app/api/sgtx/sandbox/reset/route.ts`, `vercel.json`/`CRON_ROUTES`
alignment per DP-8).

## 13. Database/schema dependencies

**No schema change is required for WI-1/WI-3.** WI-5 optionally adds a unique
constraint for confirmation idempotency; WI-4 optionally adds a sandbox flag
to `Document` and a `SANDBOX` lifecycle state. All are **additive** and
separately decision-gated (DP-9 / settlement schema decision). No migration,
reset, or push is performed in this phase.

## 14. Rollback strategy

Evidence commits on the remediation branch: revert by commit. Implementation
commits (future, post-authorization): one-commit-per-work-item, code-only,
each independently revertible; no schema steps without their own revert path;
deployments remain untouched.

## 15. Remaining unknowns

1. The v1 Stage 0 partition membership (R-02's 4 pairs), the v1 financial
   perimeter (739/614), the v1 "548" definition, and the v1 33/21 rule —
   **UNKNOWN by lost evidence**, each with the closest exact reproductions
   documented.
2. Terminal/customs-gateway/marketplace webhook family internals — classified
   by analyzer evidence; line-level verification scheduled in the
   implementation phase.
3. CBE IPN mTLS termination path on Vercel — provider decision required.
4. GitHub Actions run 47683143299 details — confirmed during Stage 0 (prior
   session record); not re-fetched in this phase (no Actions read tool in the
   current plugin set).

## 16. Explicit authorization requirements (Section 10 gate)

**Requested:** authorization to implement WI-1a-d, WI-3a-c, WI-5, WI-4
(code-only) on a new remediation branch off `c3744b86`, plus the additive
schema decisions, plus the new CI workflow file. **Explicitly not requested:**
production deployment, cron activation, webhook re-enablement, PR #8 merge or
modification, main modification, production database access. Detailed request:
`SGTX_P0-6_AUTHORIZATION_REQUEST.md`.

## 17. Recommended implementation sequence

1. **WI-1a** fail-closed `caller.ts` (smallest safe change, highest leverage)
2. **WI-1b** public-route header stripping (proxy.ts)
3. **WI-3c** Didit fail-closed (one-line-class fix)
4. **WI-3b** PSP secrets → env + verify-before-process
5. **WI-3a** Inngest SDK migration (structurally removes V-8/V-9)
6. **WI-1c/d** requireGovernor hardening + P2 route-gate rollout (batched)
7. **WI-5** settlement redesign (after 1–6)
8. **WI-4** sandbox hardening + DP-8 scheduler alignment (after 1; schema after DP-9)
9. CI gate workflow (after evidence baseline — already committed)
10. Full test-matrix execution and re-verification pass

---

*Every finding in this report carries one status. Summary: findings — VERIFIED;
designs — DESIGN COMPLETE; corrections — NOT AUTHORIZED (awaiting the
implementation authorization request); historical figures beyond evidence —
UNKNOWN. No fix is claimed without test evidence; no test was suppressed.*
