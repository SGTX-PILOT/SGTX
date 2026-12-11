# SGTX P0.6.1 — Test and Acceptance Matrix — Revision 1

**Status line (mandatory): Preparation and controlled proof of concept; not production-authorized.**

**Revision:** 1 (P0.6.1 — COO executive gate corrections), 2026-12-11.
**Revises:** P0.6 readiness report §10, expanded into this standalone matrix (README document map, item 7). The P0.6 original at `e8719ce8` is preserved unmodified; no historical test result or evidence record was rewritten.
**Role:** Lead Platform Engineer, Application Security Architect and Remediation Delivery Lead
**Reporting to:** COO / Project Manager
**Controlling specifications:** `SGTX_BLUEPRINT_v20.0_FULL_MASTER.md`, CCL-010; DP-8 (APPROVED) and DP-9 (APPROVED IN PRINCIPLE) decision records in this directory.
**Pinned analysis commit:** `c3744b86bec594c3eb4fd94846db40350fc8d383` · analyzer Stage 0 v2.1.0 (deterministic; byte-identical reruns proven at `e8719ce8`).

**Execution gate (mandatory):** nothing in this matrix has been executed. Tests run only in the implementation phase, after the COO approves the narrower scope in `SGTX_P0-6-1_IMPLEMENTATION_AUTHORIZATION_TABLE.md` (items A-1..A-11). Tests marked **schema-gated** additionally require their schema decision (B-1..B-4); tests marked **provider-gated** cannot be satisfied locally and never fabricate a local pass.

---

## 1. Binding test principles

1. **Isolated environments only.** All tests run against local SQLite / dev fixtures. No production `.env` is loaded. No production database, deployment, cron, or webhook is contacted.
2. **Credentials by name only.** Where a test verifies a secret's presence (e.g. `INNGEST_SIGNING_KEY`), it performs an existence check only; the value is never read, printed, or embedded in any evidence artifact.
3. **No real external financial operations.** No PSP, bank, Inngest, Didit, CargoX/NAFEZA, or customs system is contacted. Provider interactions use test doubles; simulation constants are clearly labeled and are never promoted toward production secrets.
4. **Deterministic analyzer evidence.** Every acceptance delta is computed by Stage 0 v2.1.0 from `records.jsonl` per recordId and must be byte-reproducible across two runs (the `DETERMINISM-PROOF.txt` standard).
5. **Two-parser syntax gate.** Every changed route file passes both Bun.Transpiler and tsc 5.9.3 with zero new errors.
6. **Positive AND negative cases.** Every authorization test includes the authorized path and at least one attack path (spoofed, absent, expired, or forged identity/evidence).
7. **No suppressed findings.** Conditional skips require an explicit recorded reason (the TRUSTVC_* pattern); UNKNOWN analyzer records remain visible in output and are reconciled, never hidden.
8. **Fail-closed is demonstrated.** Where a control fails closed, the test demonstrates the closed behavior — the correct status code AND the absence of state change — not merely the absence of an error.

## 2. Baseline regression block (BR) — re-run after every work item and every batch

| ID | Test | Acceptance evidence |
|---|---|---|
| BR-1 | Verified callers unaffected: with a valid bearer/session token, the five identity headers are injected with verified claims; representative routes across JWT/public/cron classes behave as before | class-stratified snapshot tests green |
| BR-2 | Legitimate public reads preserved: reference/documentation/health surfaces remain PUBLIC and anonymously readable within the rate-limit budget | route-class assertions + sample checks |
| BR-3 | Webhook/provider routes preserved: Inngest, PSP, Didit, CargoX/NAFEZA surfaces are not JWT-converted; sender verification per WI-3 | route-class assertions |
| BR-4 | Non-public routes without valid JWT ⇒ 401 (unchanged) | negative tests |
| BR-5 | CRON_SECRET surfaces unchanged (31 pairs) | cron-matrix identical except intended entries |
| BR-6 | No unintended route files added/removed; syntax gate clean | analyzer G1/G2 + two-parser gate, 0 new errors |

## 3. WI-1b — public-route identity-header REMOVAL (sequence step 1)

**Target:** `src/proxy.ts` — on every path where no valid JWT was verified, the five untrusted identity headers (`x-tenant-gtid`, `x-employee-id`, `x-role`, `x-mfa-verified`, `x-sgtx-payload`) are **deleted** before `NextResponse.next()` (closes V-23 on 566 PUBLIC route files / 1,000 PUBLIC pairs).

| ID | Test | Acceptance evidence |
|---|---|---|
| T-1B-01 | **Removal-semantics matrix:** for each of the five headers, a public-route request WITHOUT a valid JWT that supplies attacker values ⇒ the downstream handler observes the header **ABSENT** (`req.headers.get(h) === null`) | automated matrix test green; per-header null assertions |
| T-1B-02 | **Empty-string defect canary:** the implementation deletes, never sets `""` — a downstream read of each header must return null; an empty-string result FAILS the test (empty ≠ removal: an empty value is still present, still observable, and can pass lenient truthiness/parsing checks) | canary test green |
| T-1B-03 | **Verified-token path preserved:** public route WITH a valid token ⇒ the five headers are injected with verified claims (current behavior unchanged; injection exists only on the verified path) | positive tests across route-class samples |
| T-1B-04 | **Spoofed-tenant regression rows:** requests carrying another tenant's `x-tenant-gtid`/`x-role` on public mutating routes — including the F-1 population (~64 v1 routes that self-check auth via headers; those self-checks already 401 on missing identity) — achieve nothing: 401 / no identity downstream, no cross-tenant effect | attack-path tests; F-1 sample green |
| T-1B-05 | **Fall-through coverage:** any path that reaches a handler without verified identity (not only enumerated PUBLIC routes) has the headers removed — proven by a middleware-level test, not per-route enumeration | middleware unit test |
| T-1B-06 | **Analyzer delta:** before/after `records.jsonl` diff per recordId — zero route-classification changes (proxy behavior only); G1–G10 show zero unexpected entries | committed delta evidence |
| T-1B-07 | **Rollback proof:** single-commit revert restores prior behavior; suite green before and after | revert exercised in isolation |

## 4. WI-1a — fail-closed authorizeTenant / requireAdmin (sequence step 2)

**Target:** `src/lib/sgtx/auth/caller.ts` (closes V-1..V-4).

| ID | Test | Acceptance evidence |
|---|---|---|
| T-1A-01 | `authorizeTenant` fail-closed: unauthenticated caller ⇒ `{ authorized: false, error: "Authentication required" }` for ANY tenant — with and without attempted header spoofing (post-1b there are no untrusted headers to exploit; the test proves the helper does not depend on their absence) | positive/negative unit tests |
| T-1A-02 | `requireAdmin` fail-closed: anonymous ⇒ `authorized: false` | unit test |
| T-1A-03 | Role from verified context only: verified non-admin role fails `requireAdmin`; OWNER/ADMIN from verified claims passes | unit tests |
| T-1A-04 | Cross-tenant escalation blocked: verified tenant A caller vs resource tenant B ⇒ `authorized: false` (V-4 closed) | unit test |
| T-1A-05 | Public API shape preserved: signatures/return shapes unchanged; full typecheck clean (tsc 0 errors) | build gate |
| T-1A-06 | Anonymous-access enumeration: every route newly returning 401/403 is enumerated from population P2 and carries an individual recorded accept-or-gate decision | per-route enumeration record committed |
| T-1A-07 | Analyzer delta: zero classification changes expected (helper internals only) | delta evidence |

## 5. WI-1c — fail-closed requireGovernor anonymous identity (sequence step 3)

**Target:** `src/lib/sgtx/governor/require-governor.ts` (closes V-22).

| ID | Test | Acceptance evidence |
|---|---|---|
| T-1C-01 | Anonymous caller ⇒ DENY (401); no Governor decision record written | unit tests |
| T-1C-02 | Body `actorGtid` never consulted for anonymous callers: anonymous + body `actorGtid` naming a Governor ⇒ still 401 | attack-path test |
| T-1C-03 | Verified JWT identity always wins over body-supplied identity | unit test |
| T-1C-04 | Legitimate non-JWT surfaces enumerated and reviewed: cron surfaces (CRON_SECRET-gated per DP-8) and webhook/provider surfaces (sender-authenticated per WI-3) each carry a recorded disposition | disposition record committed |
| T-1C-05 | Analyzer delta: zero unexpected changes (G6/G7 watch Governor enforcement) | delta evidence |

## 6. WI-1d — per-route remediation batches (sequence step 7; after 1b/1a/1c)

**Population:** the 591 mutating pairs / 548 route files of P2 at `c3744b86` (188 public-no-signal + 6 header-identity + 397 JWT-no-gate; membership machine-readable at `evidence/stage0/v2/c3744b86/populations.json`). **Batch order: public-no-signal first, then header-identity, then JWT-no-gate; financial-perimeter members prioritized within each batch.**

**Per-batch gates — ALL THREE mandatory, every batch, no exceptions:**

| Gate | Requirement | Evidence |
|---|---|---|
| BG-1 Route-specific tests | every route in the batch: positive (authorized actor succeeds) and negative (unauthenticated / under-privileged / cross-tenant ⇒ 401/403 with NO state change); the exact authorization decision per route recorded | test file + per-route decision record |
| BG-2 Tenant-scoping evidence | DB-scoped `where` clauses demonstrated per route — tenant A cannot read or write tenant B rows through the route | scoping demonstration |
| BG-3 Analyzer delta | before/after `records.jsonl` per recordId: P2 shrinks by EXACTLY the batch's routes and grows nowhere else; G4/G5 enforce zero growth | committed delta |

**Batch-level additional tests:**

| ID | Test | Acceptance evidence |
|---|---|---|
| T-1D-01 | **No bulk conversion:** a per-route review record exists for every route in the batch; a mechanical class-flip without its review record fails the gate | review records committed |
| T-1D-02 | **Preserved surfaces:** legitimate public reads (reference/documentation/health under the anonymous rate-limit budget) remain PUBLIC and functional; webhook/provider routes (Inngest, PSP, Didit, CargoX/NAFEZA) remain independently authenticated, not JWT-converted | class assertions + samples |
| T-1D-03 | **Per-batch rollback:** batch revert leaves the suite green | revert exercised |

## 7. WI-3a — Inngest official-SDK migration (sequence step 6; independent)

**Target:** `src/app/api/inngest/route.ts` rewritten to `serve({ client, functions })` from `inngest/next` (`inngest@^4.21.1` verified installed); closes V-8/V-9.

| ID | Test | Acceptance evidence |
|---|---|---|
| T-3A-01 | Signature rejection: missing/invalid/malformed `x-inngest-signature` ⇒ rejected (4xx), zero job side effects — isolated test with a local signing-key fixture | isolated tests green |
| T-3A-02 | Replay/timestamp behavior: expired signatures rejected; legitimate provider retries preserved (SDK semantics verified, not assumed) | isolated tests green |
| T-3A-03 | Exactly six functions registered: `cron/late-fee-check`, `cron/deferred-expiry-check`, `cron/stuck-trade-alert`, `cron/worldwide-routes-sync`, `cron/governor-audit`, `cron/oneclick-health` — with the declared schedules confirmed as explicit recorded decisions (any cadence change is a decision, not a default) | registration test + schedule decision record |
| T-3A-04 | Dispatch-without-auth never executes: the hand-rolled body-name dispatch is gone; unauthenticated POST cannot trigger `runLateFeeCron()` / `runDeferredExpiryCron()` / `detectStuckTrades()` / `syncAllNowlunData()` / `auditFullLoomChain()` / the deep-link probes — no DB side effects | attack-path tests; DB state assertions |
| T-3A-05 | Signing-key handling: `INNGEST_SIGNING_KEY` presence verified by existence check ONLY; the value is never read or printed in any test or evidence artifact; absence in production ⇒ fail-closed | presence-check test; evidence audit (no value anywhere) |
| T-3A-06 | Duplicate-scheduling resolution recorded (pre-activation requirement): single-owner decision per duplicated operation (late-fee; deferred-expiry; nowlun/worldwide-routes incl. the `syncAllNowlunData()` vs `syncWorldwideRoutes()` name-collision / data-sink disambiguation; governor-audit) committed to implementation evidence BEFORE any scheduler activation (activation itself remains unauthorized — authorization-table item D-1) | single-owner records committed |
| T-3A-07 | SDK-only verification: no hand-rolled signature parsing remains | static check |

## 8. WI-3b — PSP webhook verification (sequence step 5; code part independent)

**Target:** `psp-adapters.ts`, `psp/[provider]/{webhook,intent,confirm}`, `psp-health/select`, `gov/cbe/psp-*`, `settlement/psp-recommend`; closes V-10/V-11.

| ID | Test | Acceptance evidence |
|---|---|---|
| T-3B-01 | Fail-closed: production mode with any of `PSP_FAWRY_WEBHOOK_SECRET` / `PSP_PAYMOB_WEBHOOK_SECRET` / `PSP_STRIPE_WEBHOOK_SECRET` unset ⇒ 503, no state change | unit tests per provider |
| T-3B-02 | Verify-before-process: invalid signature ⇒ 4xx AND no state change — no trade/payment row mutated before the verification result | ordering assertions |
| T-3B-03 | Constant-time comparison for Fawry/Paymob (`timingSafeEqual`) | static + behavioral checks |
| T-3B-04 | Stripe `t=` freshness enforced (±5 min; frozen clock in test) | unit tests |
| T-3B-05 | Simulation truthfulness: adapters labeled SIMULATION in non-production; production NEVER reaches a SIMULATION branch; production without genuine provider verification fails closed; adapters are never described as real provider integrations | mode-matrix tests; documentation/copy audit |
| T-3B-06 | Burned constants never promoted: `fawry-sim-secret-v1`, `paymob-sim-secret-v1`, `whsec_stripe_sim_v1`, `CBE_IPN_MTLS_SIM_FINGERPRINT` appear nowhere as production secret values or env assignments | secret scan + code check, exit 0 |
| T-3B-07 | `.env.example` gains the new env-var NAMES with placeholders only (no real values) | diff check |
| T-3B-08 | **Provider-gated acceptance (not locally satisfiable):** per-provider signing, timestamp, replay, and event-idempotency evidence required BEFORE live provider traffic (authorization-table C-3) | provider evidence records (implementation phase) |
| T-3B-09 | CBE IPN remains **BLOCKED BY PROVIDER** (mTLS-on-Vercel vs HMAC decision, C-2); no local test claims CBE verification | blocked-status record |

## 9. WI-3c — Didit fail-closed + durable idempotency (sequence step 4; independent)

**Target:** `onboarding/didit/webhook/route.ts` (+ event store per schema decision B-1); closes V-12.

| ID | Test | Acceptance evidence |
|---|---|---|
| T-3C-01 | Missing `DIDIT_WEBHOOK_SECRET` in production ⇒ 503 — verification is never skipped | unit test |
| T-3C-02 | Existing verifier retained (5-min freshness, canonicalization, `timingSafeEqual`) — regression tests | regression tests green |
| T-3C-03 | **Schema-gated (B-1):** durable idempotency — duplicate event id returns the ORIGINAL result, no double side effect; DB-backed store with unique constraint | idempotency tests |
| T-3C-04 | **Schema-gated (B-1):** durability and concurrency — dedup survives process restart (in-memory dedup explicitly insufficient); two concurrent duplicates ⇒ exactly one execution | restart + concurrency tests |

## 10. WI-5 — settlement integrity (sequence step 8; after WI-1a/b/c)

**Target:** `v1/settlement/confirm/route.ts` redesign (readiness report §7, Revision 1); closes V-13..V-17.

| ID | Test | Acceptance evidence |
|---|---|---|
| T-5-01 | Role check: only verified BANK/PFI (tenant type `BANK`) or ADM/GOV dual-control callers pass; ordinary authenticated tenant ⇒ 403 | positive/negative tests |
| T-5-02 | Body `bank_gtid` never accepted: caller-supplied bank identity rejected/ignored per design; verified claims, or the manifest-mandated bank cross-checked against the caller's authorization, only | attack-path tests |
| T-5-03 | Manifest-leg validation: evidence validated against stored payment manifest legs on **EndToEndId↔USTN, amount, currency, beneficiary, AND transaction reference** — five mismatch negatives + one clean positive | validation matrix test |
| T-5-04 | Real Governor gate: `requireGovernor` invoked with a real verdict and signature; Governor DENY ⇒ no settlement; no locally written ALLOW (static: no fabricated `governorDecision` writes) | behavioral + static tests |
| T-5-05 | Atomicity: one `prisma.$transaction` (evidence row + Governor decision + trade update + spine event); injected mid-transaction failure ⇒ NO partial state | failure-injection test |
| T-5-06 | Durable idempotency: key `(ustn, manifestId, evidenceHash)`; duplicate ⇒ original confirmation; concurrent duplicates ⇒ exactly one settlement (the optional unique constraint is B-2, schema-gated hardening) | idempotency + concurrency tests |
| T-5-07 | Conflicting evidence ⇒ reconciliation incident created; existing settlement evidence NEVER overwritten (conflict is an incident, not an update) | conflict test |
| T-5-08 | AI/timer confirmation rejected by design — neither an AI verdict nor a timer event is settlement proof | negative tests |
| T-5-09 | Honest response fields: verdict/gate identifiers come from the actual decision record, never string literals | response assertions |
| T-5-10 | Fail-closed without contract: when no verified bank-evidence contract is available the route stays fail-closed — never simulated settlement | negative test |
| T-5-11 | D-3 boundary: no external event dispatch changes outside the existing D-3 authorization boundary | diff/static check |
| T-5-12 | Only valid bank-authorized evidence ⇒ `Trade.status = SETTLED`; every other path leaves status unchanged | state-machine tests |
| T-5-13 | Historical preservation: fabricated historical Governor records remain preserved read-only; no rewrite, no migration | preservation check |

## 11. WI-4 / DP-8 — scheduled surfaces (sequence step 9; DP-8 APPROVED, binding)

**Scope:** the 15 Vercel Cron entries at `c3744b86` per the DP-8 worksheet.

| ID | Test | Acceptance evidence |
|---|---|---|
| T-8-01 | Cron auth semantics on every scheduled surface: GET + `Authorization: Bearer $CRON_SECRET`; missing secret ⇒ 503 in ALL environments; incorrect bearer ⇒ 401; correct ⇒ executes (isolated) | auth-matrix tests |
| T-8-02 | Per-route business verification: each of the 15 worksheet entries carries a verified business-operation record (worksheet ○ items verified during implementation; ● items already verified this phase) | 15 records committed |
| T-8-03 | GET exported only where appropriate — NO mechanical GET export; the Vercel Cron method is a platform constraint (vercel.json cannot switch it to POST); `brain-os/learn` and `governor/audit-cron` carry explicit disposition decisions (remove from schedule or redesign) per DP-8 §3 | disposition records |
| T-8-04 | Sandbox reset removed from scheduled execution: `vercel.json` entry `0 3 * * 0` removed AND `CRON_ROUTES` membership removed — the CRON_SECRET path can no longer reach the reset route | config assertions + middleware test |
| T-8-05 | The 5 authentication mismatches (`brain-os/learn`, `codex-pesticides/sync`, `eu-pesticides/sync`, `regional-pesticides/sync`, `nowlun/sync`) each carry a recorded disposition: CRON_SECRET gating after business verification, or removal from the schedule | disposition records; cron-matrix delta |
| T-8-06 | The 4 method mismatches (`brain/cron`, `nowlun/sync`, `sandbox/reset`, `tri/cron`) resolved per disposition: GET exported only after business verification where appropriate, or removed | disposition records |
| T-8-07 | Duplicate scheduling: the four confirmed Inngest↔Vercel duplicates resolved by the single-owner records (T-3A-06) before ANY activation; activation remains authorization-table item D-1 | cross-reference record |
| T-8-08 | `brain/cron` redundant fail-open route-level check removed (the middleware suffix-rule gate is authoritative and fail-closed) | static check |
| T-8-09 | No unrelated scheduler semantic changes: analyzer delta shows only the intended cron-matrix entries changed | delta evidence |

## 12. WI-4 / DP-9 — sandbox reset hardening (sequence step 9; DP-9 APPROVED IN PRINCIPLE, binding)

**Target:** `sgtx/sandbox/reset/route.ts` + schema items B-3/B-4; closes V-18/V-19/V-20. Manual-only (T-8-04 removes the scheduled path).

| ID | Test | Acceptance evidence |
|---|---|---|
| T-9-01 | Verified identity: `getCaller(req)` from middleware-verified headers only; body `tenantGtid` never exceeds it (admins via fail-closed `requireAdmin` excepted) | unit tests |
| T-9-02 | SANDBOX-only: ONBOARDING/REGISTERED ⇒ 403 + audit record; only explicit SANDBOX identity qualifies (**schema-gated B-3**) | unit tests |
| T-9-03 | Sandbox-scoped deletions for trades AND documents (`isSandbox: true` + uploaderGtid); production documents never deleted (V-18 closed; **schema-gated B-3** `Document.isSandbox`) | scoping tests |
| T-9-04 | Real Governor gate (live call, real verdict, real signature — the dead import becomes live) + `requireAdmin` in addition; locally fabricated ALLOW prohibited | behavioral + static tests |
| T-9-05 | Dry-run: `?dryRun=true` returns the plan (counts + ids), zero deletions | dry-run test |
| T-9-06 | Audit-before-deletion: audit record (actor, tenant, counts, dry-run flag, plan) written transactionally BEFORE any deletion | ordering assertions |
| T-9-07 | Idempotency/concurrency: repeat invocation returns the prior result id; concurrent execution single-writer | concurrency tests |
| T-9-08 | Retention boundaries: evidence rows, Governor decisions, and compliance-relevant documents are never deleted | boundary tests |
| T-9-09 | No production tenant access: enforced by T-9-01 + T-9-02 + T-9-03 jointly; non-SANDBOX ⇒ 403 + audit record | negative tests |
| T-9-10 | **BLOCKING recovery-model test (B-4):** Option A archival/soft-delete (restore by `resetBatchId` demonstrated — row counts + content checksums) or Option B backup-and-restore (restore executed in an isolated environment, verified by row counts + checksums) — **no destructive execution is authorized until this test passes and its evidence is committed** | restore evidence committed |

## 13. CI gate workflow (sequence step 10; new non-protected workflow)

| ID | Test | Acceptance evidence |
|---|---|---|
| T-CI-01 | No PR-body bypass: a PR carrying the old `stage0-approve:` body tag does NOT bypass G1/G2 (mechanism withdrawn) | workflow logic test |
| T-CI-02 | Review-gated exceptions only: exceptions via the version-controlled exceptions file (e.g. `evidence/stage0/exceptions.json`, CODEOWNERS-protected), each entry with the approving trusted reviewer, PR number, gate, and rationale; the CI run evidence records which exceptions were applied | seeded-exception run |
| T-CI-03 | Unresolved records visible: UNKNOWN/unresolved analyzer records are listed in CI output; nothing is suppressed or hidden | output inspection |
| T-CI-04 | Gates functional: each of G1–G10 fires on a seeded violation and passes on the clean baseline; analyzer determinism (two runs, byte-identical) | seeded runs |
| T-CI-05 | Non-protected only: the new workflow file only; no protected workflow modified; rollback = delete the file; ~1 workflow minute/PR | config check |

## 14. Acceptance summary

| Item | Accepted when | Status |
|---|---|---|
| WI-1b | T-1B-01..07 + BR green; analyzer delta clean; single-commit revert proven | READY FOR IMPLEMENTATION (awaiting COO approval) |
| WI-1a | T-1A-01..07 + BR green; P2 anonymous-route enumeration record committed | READY FOR IMPLEMENTATION (awaiting COO approval) |
| WI-1c | T-1C-01..05 + BR green; non-JWT surface disposition record committed | READY FOR IMPLEMENTATION (awaiting COO approval) |
| WI-1d (per batch) | BG-1 + BG-2 + BG-3 all green + T-1D-01..03 | READY FOR IMPLEMENTATION (awaiting COO approval) |
| WI-3a | T-3A-01..05, 07 green; T-3A-06 single-owner records committed (pre-activation requirement) | READY FOR IMPLEMENTATION (awaiting COO approval) |
| WI-3b (code) | T-3B-01..07 green; T-3B-08 provider-gated (C-3); T-3B-09 blocked (C-2) | code READY FOR IMPLEMENTATION; live acceptance BLOCKED BY PROVIDER |
| WI-3c (code) | T-3C-01..02 green; T-3C-03..04 schema-gated (B-1) | code READY FOR IMPLEMENTATION; durable store BLOCKED BY SCHEMA DECISION |
| WI-5 (code) | T-5-01..05, 07..13 green; T-5-06 durable core green (B-2 constraint separately gated) | READY FOR IMPLEMENTATION (awaiting COO approval) |
| WI-4 / DP-8 | T-8-01..09 green; 15 verification records + dispositions committed | READY FOR IMPLEMENTATION (awaiting COO approval) |
| WI-4 / DP-9 | T-9-01..09 green as code tests (B-3/B-4-gated parts noted); T-9-10 is the blocking gate for ANY destructive execution | design tests READY FOR IMPLEMENTATION; destructive execution BLOCKED (schema decision + recovery evidence + separate authorization) |
| CI workflow | T-CI-01..05 green | READY FOR IMPLEMENTATION (awaiting COO approval) |

**Standing results:** all findings VERIFIED (byte-exact evidence at the pinned commit); all designs DESIGN COMPLETE; **no test in this matrix has been executed**; no test result is claimed.

## 15. Non-authorizations

No test in this matrix authorizes: production access of any kind; real provider contact; cron/scheduler activation; production deployment; webhook re-enablement; Inngest dashboard synchronization; destructive sandbox execution; secret promotion (public simulation constants → production); schema migration or push (B-items remain separate decisions); reading or printing any credential value. Provider-gated tests never fabricate local passes for provider-dependent acceptance. Work stops at the COO gate per the package stop condition (README §5).
