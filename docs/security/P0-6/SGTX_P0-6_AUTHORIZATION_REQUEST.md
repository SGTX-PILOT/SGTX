# SGTX P0.6 — Implementation Authorization Request (Section 10 Gate)

**Status: Preparation and controlled proof of concept; not production-authorized.**
**Requesting:** authorization to implement the work items below on a NEW branch
`remediation/p0-6-implementation-v1` created from `remediation/p0-5-controlled-v1`
(at the evidence commit that follows `c3744b86`). No protected reference is
touched. Nothing herein is implemented yet.

---

## WI-1a — Fail-closed identity helpers

| Item | Detail |
|---|---|
| Files | `src/lib/sgtx/auth/caller.ts` |
| Root cause | V-1..V-4: `authorizeTenant`/`requireAdmin` return `authorized: true` for unauthenticated callers; role from spoofable header |
| Correction | Unauthenticated ⇒ `{ authorized: false, error: "Authentication required" }` in both helpers; role check reads only middleware-verified context; preserve public API shape |
| Dependencies | WI-1b (header stripping) for public routes |
| Security implication | Closes fail-open class; some PUBLIC demo flows that relied on anonymous access will start returning 401/403 — each such route is enumerated from population P2 and individually reviewed (accept-or-gate decision per route, recorded) |
| Regression risks | Demo portal anonymous reads (already rate-limited) — mitigated by per-route review before rollout |
| Test plan | §10 authentication block of the readiness report |
| Rollback | Single-commit revert |
| DB impact | none |
| External impact | none |

## WI-1b — Public-route identity-header stripping

| Item | Detail |
|---|---|
| Files | `src/proxy.ts` (public-route branch, ~lines 1455-1480) |
| Root cause | V-23: client-supplied `x-tenant-gtid`/`x-sgtx-payload`/`x-role`/`x-mfa-verified` pass through unstripped on public paths |
| Correction | On every path where no valid JWT was verified, overwrite identity headers with neutral values (empty) before `NextResponse.next()` |
| Dependencies | none; ships before WI-1d |
| Security implication | Eliminates identity spoofing on 566 public route files |
| Regression risks | Public routes that "self-check auth" via headers (documented F-1 fix population, ~64 v1 routes) — those routes' self-checks already 401 on missing identity; verified callers are unaffected (headers injected on the valid-token path) |
| Test plan | spoofed-tenant-header matrix rows |
| Rollback | Single-commit revert |
| DB impact | none |

## WI-1c — requireGovernor anonymous-identity hardening

| Item | Detail |
|---|---|
| Files | `src/lib/sgtx/governor/require-governor.ts` |
| Root cause | V-22: body-supplied `actorGtid` used when caller unauthenticated |
| Correction | Unauthenticated caller ⇒ DENY (401 response) rather than deciding on body identity |
| Dependencies | WI-1a |
| Security implication | Anonymous Governor decisions eliminated |
| Regression risks | Routes legitimately callable without JWT (cron surfaces are CRON_SECRET-gated separately; webhook surfaces use their own auth) — enumerated and reviewed |
| Rollback | Single-commit revert |
| DB impact | none |

## WI-1d — Route-gate rollout (P2 population)

| Item | Detail |
|---|---|
| Files | The 591 mutating pairs / 548 route files of population P2 at `c3744b86` (machine-readable list committed; roll out in batches: public-no-signal first) |
| Root cause | V-5/V-6: mutating handlers without verified authorization |
| Correction | Per-route: correct middleware class (PUBLIC→JWT where mutation), `authorizeTenant`/`requireAdmin`/`requireGovernor` as appropriate, DB-scoped `where` clauses |
| Dependencies | WI-1a/b/c |
| Security implication | Eliminates the unauthorized-mutation population |
| Regression risks | Largest item — batched with per-batch test evidence; analyzer P2 delta must reach zero (CI gate G4/G5) |
| Rollback | Per-batch reverts |
| DB impact | none |

## WI-3a — Inngest official-SDK migration

| Item | Detail |
|---|---|
| Files | `src/app/api/inngest/route.ts` (rewrite), `package.json` (no new dependency — `inngest@^4.21.1` already installed) |
| Root cause | V-8/V-9: hand-rolled presence-only signature check; unauthenticated job dispatch |
| Correction | `serve({ client, functions })` from `inngest/next`; the six cron jobs become registered Inngest functions with cron triggers; `INNGEST_SIGNING_KEY` from environment (production secret already provisioned out-of-band; never committed) |
| Security implication | Official HMAC verification, fail-closed, replay protection, retry-preserving |
| Regression risks | Job registration change requires an Inngest dashboard re-sync (external provider action — coordinated, not automatic) |
| Test plan | webhook block: missing/invalid signature, replay, retry, financial-job dispatch without auth |
| Rollback | Single-commit revert; old route restored |
| DB impact | none |
| External impact | Inngest function registration (requires the provisioned signing key; **executive sign-off requested for the dashboard sync step**) |

## WI-3b — PSP webhook verification

| Item | Detail |
|---|---|
| Files | `src/lib/sgtx/payment/psp-adapters.ts`, `src/app/api/sgtx/payment/psp/[provider]/webhook/route.ts`, `[provider]/confirm/route.ts`, `[provider]/intent/route.ts` |
| Root cause | V-10/V-11: hardcoded public secrets; verify-after-report; SIMULATION mode in production paths |
| Correction | secrets → env with fail-closed 503; verify-before-process (invalid ⇒ 4xx, no state change); constant-time compares; Stripe timestamp freshness; CBE mTLS → **BLOCKED pending provider decision** (HMAC alternative or mTLS proxy) |
| Dependencies | secret provisioning (environment, out-of-band) |
| Security implication | Forged PSP events rejected |
| Regression risks | Demo/simulation flows must be explicitly flagged (mode header only in non-production) |
| Rollback | Per-file revert |
| DB impact | optional evidence/event-id column for idempotency (additive; separate decision) |
| External impact | PSP production secrets must be obtained from providers (**executive/provider action**) |

## WI-3c — Didit fail-closed

| Item | Detail |
|---|---|
| Files | `src/app/api/sgtx/onboarding/didit/webhook/route.ts` |
| Root cause | V-12: verification skipped when `DIDIT_WEBHOOK_SECRET` unset |
| Correction | missing secret in production ⇒ 503; event-UUID idempotency in `processWebhookEvent` |
| Rollback | Single-commit revert |
| DB impact | none |

## WI-5 — Settlement integrity

| Item | Detail |
|---|---|
| Files | `src/app/api/v1/settlement/confirm/route.ts` (redesign per readiness report §7) |
| Root cause | V-13..V-17: unverified caller/bank identity, body bank_gtid, locally written Governor ALLOW, caller-assertion → SETTLED, misleading gate reporting |
| Correction | verified BANK/PFI/ADM role check; bank identity from verified claims; manifest-leg evidence validation; real `requireGovernor` gate; atomic transaction; idempotency key; honest response fields |
| Dependencies | WI-1a/b/c; Governor gate correctness |
| Security implication | Settlement authority returns to the bank; SGTX records verified evidence only |
| Regression risks | Existing callers of the endpoint (bank simulation harnesses) must present verified identities in tests — test fixtures updated in the same change |
| Test plan | §10 settlement block (9 cases) |
| Rollback | Single-commit revert; fabricated historical Governor records preserved read-only (no history rewrite) |
| DB impact | optional unique constraint for confirmation idempotency (additive; separate decision) |
| External impact | none (bank-facing contract unchanged in shape; verification semantics strengthened) |

## WI-4 — Sandbox/reset hardening + scheduler alignment (DP-8/DP-9)

| Item | Detail |
|---|---|
| Files | `src/app/api/sgtx/sandbox/reset/route.ts`; `src/proxy.ts` (CRON_ROUTES additions per DP-8); `vercel.json` (method alignment per DP-8 — **activation of any cron remains separately authorized**) |
| Root cause | V-18..V-21 |
| Correction | per readiness report §8 (verified identity, SANDBOX lifecycle/environment gate, `isSandbox` document scoping, live Governor gate + requireAdmin, dry-run, audit record, idempotency, transaction with deletion manifest) |
| Dependencies | WI-1; DP-9 decision (hardening vs decommission); additive schema if hardening |
| Rollback | Per-file revert; schema flag additive (drop = remove column, no data loss to non-sandbox rows) |
| DB impact | additive `Document.isSandbox` (+ index) and/or `SANDBOX` lifecycle state — **executive decision DP-9 required** |
| External impact | none |

## CI gate workflow (proposal §9)

New non-protected workflow file `.github/workflows/stage0-gate.yml` (analyzer +
record diff + 10 gates). No protected workflow is modified. Rollback: delete
the file. Cost: ~1 workflow minute/PR.

---

## Required executive decisions

1. **Authorize** implementation on `remediation/p0-6-implementation-v1` (all items above, batch order per readiness report §17).
2. **DP-8** — scheduler authority: standardize CRON_SECRET + method alignment (approve/modify/reject).
3. **DP-9** — sandbox/reset: harden (additive schema) or decommission.
4. **Provider actions** — PSP production secrets; CBE IPN mTLS path; Inngest dashboard re-sync.
5. **Schema decisions** — settlement idempotency constraint; sandbox document flag.

**Not authorized by this request and not performed:** production deployment,
cron activation, webhook re-enablement, external payment operations, PR #8
modification/merge/retarget, main modification, production database access,
migrations/pushes.
