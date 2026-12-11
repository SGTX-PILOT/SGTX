# SGTX P0.6.1 — Implementation Authorization Request — Revision 1

**Status: Preparation and controlled proof of concept; not production-authorized.**
**Requesting:** authorization to implement the work items below, **in the corrected order**, on a NEW branch `remediation/p0-6-implementation-v1` created from `remediation/p0-5-controlled-v1` @ `e8719ce8`. No protected reference is touched. Nothing herein is implemented yet. **This revision supersedes the P0.6 request** (`../P0-6/SGTX_P0-6_AUTHORIZATION_REQUEST.md`, preserved unmodified).

---

## Change log vs the P0.6 request

| Item | P0.6 request | Revision 1 |
|---|---|---|
| WI-1 order | WI-1a listed first | **WI-1b first**, then 1a, 1c, 1d (see `SGTX_P0-6-1_WI-1_DEPENDENCY_SEQUENCE.md`) |
| WI-1b semantics | "overwrite identity headers with neutral values (empty)" | **REMOVAL** — headers deleted, absent downstream; an empty string is NOT removal |
| WI-1b header set | four headers named | **five** headers enumerated: x-tenant-gtid, x-employee-id, x-role, x-mfa-verified, x-sgtx-payload |
| WI-1d | batched rollout | + manual per-route review mandatory; **no bulk conversion of public routes to JWT**; preserve legitimate public reads and independently authenticated webhook/provider routes; per-batch gates (tests + tenant-scoping evidence + analyzer delta) |
| WI-3a | "production secret already provisioned out-of-band"; dashboard re-sync sign-off requested | Provisioning **NOT claimed** (env var name verified only, value never read/printed; presence re-verified during implementation). **No Inngest dashboard sync is requested or to be performed.** Six function definitions + schedules verified; duplicate scheduling resolved (single owner per operation, recorded) before any activation |
| WI-3b | secrets to env, fail-closed | + simulation adapters **never described as real provider integrations**; production fails closed without genuine provider verification; **public simulation constants never promoted to production secrets**; provider-specific signing/timestamp/replay/event-idempotency evidence required before live traffic |
| WI-3c | event-UUID idempotency in processWebhookEvent | Idempotency must be **durable and concurrency-safe** — DB-backed event store (schema decision identified); in-memory dedup explicitly insufficient |
| WI-5 | evidence validation list | + **transaction reference** validation; + **no external event dispatch changes outside the D-3 authorization boundary**; + **fail-closed (no simulated settlement) when no verified bank-evidence contract is available** |
| WI-4 | D-8/D-9 as proposals | **DP-8 APPROVED and DP-9 APPROVED IN PRINCIPLE — recorded** as binding decision records; ID-only deletion manifests are NOT rollback/recovery; tested archival/soft-delete or backup-and-restore model required |
| CI gate | `stage0-approve:` tag in PR body | **No PR-body tag bypass.** Exceptions require trusted maintainer/reviewer approval recorded in CI evidence; all unresolved records remain visible and reconciled |

---

## WI-1b — Public-route identity-header REMOVAL — **SHIPS FIRST**

| Item | Detail |
|---|---|
| Files | `src/proxy.ts` (public-route branch, current pass-through at ~1468-1486) |
| Root cause | V-23: client-supplied identity headers pass through unstripped on every path where no valid JWT was verified (566 PUBLIC route files / 1,000 PUBLIC pairs) |
| Correction | On every such path, **delete** the untrusted identity headers before `NextResponse.next()` — minimum set: **`x-tenant-gtid`, `x-employee-id`, `x-role`, `x-mfa-verified`, `x-sgtx-payload`** (exactly the five the middleware injects for verified bearers). Removal = the header is **absent** downstream (`req.headers.get(...)` → null). **Setting an empty string is NOT removal and is a defect.** |
| Dependencies | none — must precede all gate tightening (WI-1a/1c would otherwise decide on attacker-controlled headers) |
| Security implication | Eliminates the identity-spoofing channel at the perimeter; downstream `getCaller()` reads become trustworthy-by-absence without a verified JWT |
| Regression risks | Public routes that "self-check auth" via headers (F-1 population, ~64 v1 routes) — those self-checks already 401 on missing identity; verified callers unaffected (injection preserved on the valid-token path) |
| Test plan | removal-semantics matrix (header ABSENT, not empty), spoofed-tenant rows in the test & acceptance matrix |
| Rollback | Single-commit revert |
| DB impact | none · External impact | none |

## WI-1a — Fail-closed identity helpers (after WI-1b)

| Item | Detail |
|---|---|
| Files | `src/lib/sgtx/auth/caller.ts` |
| Root cause | V-1..V-4: `authorizeTenant`/`requireAdmin` return `authorized: true` for unauthenticated callers; role from spoofable header |
| Correction | Unauthenticated ⇒ `{ authorized: false, error: "Authentication required" }` in both helpers; role check reads only middleware-verified context; public API shape preserved |
| Dependencies | **WI-1b** (untrusted headers must be removed first) |
| Regression risks | Demo flows relying on anonymous access — enumerated from population P2 and individually reviewed (accept-or-gate per route, recorded) |
| Test plan | authentication block of the test matrix |
| Rollback | Single-commit revert · DB impact | none · External impact | none |

## WI-1c — requireGovernor anonymous-identity hardening (after WI-1a)

| Item | Detail |
|---|---|
| Files | `src/lib/sgtx/governor/require-governor.ts` |
| Root cause | V-22: body-supplied `actorGtid` used for anonymous callers |
| Correction | Unauthenticated caller ⇒ DENY (401); verified JWT identity always wins; body identity never consulted for anonymous callers |
| Dependencies | WI-1a |
| Regression risks | Routes legitimately callable without JWT (cron surfaces CRON_SECRET-gated separately; webhook surfaces use their own sender auth per WI-3) — enumerated and reviewed |
| Rollback | Single-commit revert · DB impact | none · External impact | none |

## WI-1d — Route-gate rollout (P2 population, reviewed batches; after 1b/1a/1c)

| Item | Detail |
|---|---|
| Files | The 591 mutating pairs / 548 route files of population P2 at `c3744b86` (machine-readable membership committed; public-no-signal batches first) |
| Root cause | V-5/V-6: mutating handlers without verified authorization |
| Correction | Per route: correct middleware class (PUBLIC→JWT where mutation), `authorizeTenant`/`requireAdmin`/`requireGovernor` as appropriate, DB-scoped `where` clauses |
| Constraints (Revision 1) | **Manual review of each route's real authorization mechanism — no bulk conversion of all public routes to JWT protection.** Legitimate public reads (reference/documentation/health under the anonymous rate-limit budget) and independently authenticated webhook/provider routes (Inngest, PSP, Didit, CargoX/NAFEZA) are preserved |
| Per-batch gates (all three, mandatory) | 1) route-specific tests for every route in the batch; 2) tenant-scoping evidence (DB-scoped queries demonstrated); 3) before/after analyzer delta (records.jsonl per recordId; P2 shrinks by exactly the batch's routes, grows nowhere else; G4/G5 enforce) |
| Rollback | Per-batch reverts · DB impact | none · External impact | none |

## WI-3a — Inngest official-SDK migration (independent, code-only)

| Item | Detail |
|---|---|
| Files | `src/app/api/inngest/route.ts` (rewrite); `package.json` unchanged — `inngest@^4.21.1` already installed (verified) |
| Root cause | V-8/V-9: presence-only signature check; unauthenticated job dispatch |
| Correction | `serve({ client, functions })` from `inngest/next`; the **exactly six** verified jobs (`cron/late-fee-check`, `cron/deferred-expiry-check`, `cron/stuck-trade-alert`, `cron/worldwide-routes-sync`, `cron/governor-audit`, `cron/oneclick-health`) become registered functions with cron triggers; schedules confirmed as explicit decisions (declared values verified from source this phase) |
| Duplicate scheduling | Four confirmed Inngest↔Vercel duplicates + in-process schedulers (detail in the DP-8 record). **Single-owner resolution per operation, recorded, before any scheduler activation** |
| Signing key | `INNGEST_SIGNING_KEY` name verified in `.env.example`; **value never read or printed**; **production provisioning NOT claimed** — presence re-verified during implementation (existence check only) |
| External impact | **No Inngest dashboard synchronization is requested or to be performed** (P0.6 dashboard re-sync item removed). Any provider-side action remains externally gated |
| Test plan | signature rejection, replay/timestamp behavior, six-function registration, dispatch-without-auth never executes (isolated tests) |
| Rollback | Single-commit revert · DB impact | none |

## WI-3b — PSP webhook verification (code part independent)

| Item | Detail |
|---|---|
| Files | `src/lib/sgtx/payment/psp-adapters.ts`, `psp/[provider]/{webhook,intent,confirm}/route.ts`, `psp-health/select`, `gov/cbe/psp-*`, `settlement/psp-recommend` |
| Root cause | V-10/V-11: hardcoded public-repository secrets; verify-after-report; SIMULATION mode in production paths |
| Correction | secrets → env with fail-closed 503 (env var names currently ABSENT from `.env.example` — added during implementation); verify-before-process (invalid ⇒ 4xx, no state change); constant-time compares; Stripe `t=` freshness; **simulation adapters clearly labeled and never described as real provider integrations; production fails closed when genuine provider verification is unavailable** |
| Prohibited | **Never promote the existing public simulation constants (`fawry-sim-secret-v1`, `paymob-sim-secret-v1`, `whsec_stripe_sim_v1`, `CBE_IPN_MTLS_SIM_FINGERPRINT`) to production secrets** — they are burned (public knowledge) |
| Provider evidence | Per-provider signing, timestamp, replay, and event-idempotency evidence **required before accepting live provider traffic** (acceptance is provider-dependent, not assumed) |
| Blocked | CBE IPN mTLS termination on Vercel — **provider decision required** (HMAC alternative or mTLS proxy) |
| DB impact | optional durable event-id column (additive; separate decision) |

## WI-3c — Didit fail-closed + durable idempotency

| Item | Detail |
|---|---|
| Files | `src/app/api/sgtx/onboarding/didit/webhook/route.ts` (+ event store per schema decision) |
| Root cause | V-12: verification skipped when `DIDIT_WEBHOOK_SECRET` unset |
| Correction | missing secret in production ⇒ 503; **event idempotency durable and concurrency-safe** — DB-backed event-identity store with unique constraint; duplicates return the original result. In-memory duplicate checking is explicitly insufficient |
| DB impact | additive event store (schema decision identified, not assumed) |

## WI-5 — Settlement integrity (after WI-1a/b/c)

| Item | Detail |
|---|---|
| Files | `src/app/api/v1/settlement/confirm/route.ts` (redesign per readiness report §7, Revision 1) |
| Root cause | V-13..V-17 |
| Correction | verified BANK/PFI/ADM role check; bank identity from verified claims (body `bank_gtid` never accepted); manifest-leg evidence validation — **EndToEndId↔USTN, amount, currency, beneficiary, AND transaction reference**; real `requireGovernor` gate (no locally fabricated ALLOW); atomic transaction; durable idempotency key `(ustn, manifestId, evidenceHash)`; honest response fields |
| Boundaries (Revision 1) | **No external event dispatch changes outside the existing D-3 authorization boundary.** **If no verified bank-evidence contract is available, the route remains fail-closed — never simulated settlement.** Only valid bank-authorized evidence may set `Trade.status = SETTLED`; no AI- or timer-generated settlement proof; conflicting evidence is an incident and never overwrites existing settlement evidence |
| Rollback | Single-commit revert; fabricated historical Governor records preserved read-only |
| DB impact | optional unique constraint for idempotency (additive; separate decision) |

## WI-4 — Sandbox/reset per DP-9 + scheduler alignment per DP-8 (after WI-1)

| Item | Detail |
|---|---|
| Files | `src/app/api/sgtx/sandbox/reset/route.ts`; `src/proxy.ts` (CRON_ROUTES); `vercel.json` (scheduled-entry removal — **activation changes remain separately authorized**) |
| Governance | **DP-8 (APPROVED)** and **DP-9 (APPROVED IN PRINCIPLE)** decision records are binding: GET + Bearer CRON_SECRET for scheduled surfaces with per-route business verification; sandbox reset **removed from scheduled execution**; hardened **manual-only** reset with verified identity, SANDBOX environment gate, sandbox-scoped deletions, real Governor + admin gates, dry-run, durable audit, idempotency, protected retention |
| Recovery model | **A deletion manifest containing only IDs is NOT a rollback/recovery mechanism.** A TESTED archival/soft-delete or backup-and-restore model is required (restore demonstrated by test) before any destructive execution is authorized |
| DB impact | additive `Document.isSandbox` (+ index) and/or `SANDBOX` lifecycle state + archival/soft-delete model — **schema decisions required** |

## CI gate workflow (revised exception model)

New non-protected workflow `.github/workflows/stage0-gate.yml` (analyzer + record diff + 10 gates). **Revision 1:** G1/G2 exceptions no longer accept a PR-body tag — a version-controlled, review-gated exceptions file (CODEOWNERS-protected, e.g. `evidence/stage0/exceptions.json`) records each exception with the approving trusted reviewer, PR number, gate, and rationale; the CI run evidence records which exceptions were applied; **all unresolved analyzer records remain visible and reconciled** (nothing suppressed). Rollback: delete the file. Cost: ~1 workflow minute/PR.

---

## Required executive decisions (updated)

1. **Authorize the narrower implementation scope** per `SGTX_P0-6-1_IMPLEMENTATION_AUTHORIZATION_TABLE.md` — code-only items in the corrected order (WI-1b → 1a → 1c → 1d batches; WI-3a/b/c; WI-5; WI-4 code parts; CI workflow), each behind its per-batch gates.
2. **Schema decisions (additive, separate):** Didit event store; settlement idempotency constraint; `Document.isSandbox` / `SANDBOX` lifecycle; archival/soft-delete (or backup-restore) model.
3. **Provider actions:** PSP production secrets (obtained from providers — never from the public simulation constants); CBE IPN path decision (mTLS proxy or HMAC); Inngest signing-key provisioning **verification** (presence check only, value never read/printed).
4. **Recorded (no longer pending):** DP-8 APPROVED; DP-9 APPROVED IN PRINCIPLE — their requirements are binding on the design; DP-9 execution remains separately gated on the tested recovery model.

## Not authorized by this request and not performed

Production deployment; cron activation; webhook re-enablement; **Inngest dashboard synchronization**; external payment operations; secret promotion (public simulation constants → production); PR #8 modification/merge/retarget; main modification; production database access; migrations/pushes; destructive sandbox operations; changes to external event dispatch outside the D-3 boundary.
