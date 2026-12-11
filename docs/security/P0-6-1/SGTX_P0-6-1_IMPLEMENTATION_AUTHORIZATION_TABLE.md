# SGTX P0.6.1 — Granular Implementation Authorization Table

**Status line (mandatory): Preparation and controlled proof of concept; not production-authorized.**

**Revision:** 1 (P0.6.1 — COO executive gate corrections), 2026-12-11. New document (README document map, item 8).
**Purpose:** the fine-grained breakdown the COO is asked to authorize (readiness report §16; authorization request, required executive decision 1). Approving this table authorizes **only** its category-A rows, in the corrected order, behind their per-item and per-batch gates — nothing else.
**Role:** Lead Platform Engineer, Application Security Architect and Remediation Delivery Lead
**Reporting to:** COO / Project Manager
**Binding decisions:** DP-8 (APPROVED) — `SGTX_P0-6-1_DP-8_VERCEL_CRON_POLICY.md`; DP-9 (APPROVED IN PRINCIPLE) — `SGTX_P0-6-1_DP-9_SANDBOX_RESET_POLICY.md`.
**Pinned analysis commit:** `c3744b86bec594c3eb4fd94846db40350fc8d383` · analyzer Stage 0 v2.1.0.

---

## 1. How to read this table

- **Categories:** **A CODE-ONLY** (authorize now, in order) · **B SCHEMA-DEPENDENT** (additive; separate executive decisions) · **C PROVIDER-DEPENDENT** (external-party action or evidence) · **D EXTERNALLY GATED** (activation / deployment / governance gates beyond code) — plus a standing **NOT AUTHORIZED** register (§6).
- **One status per row** (vocabulary per README §4): VERIFIED · DESIGN COMPLETE · READY FOR IMPLEMENTATION (awaiting COO approval of the narrower scope) · BLOCKED BY PROVIDER · BLOCKED BY SCHEMA DECISION · BLOCKED BY GOVERNANCE · NOT AUTHORIZED.
- **Sequence numbers** follow readiness report §17 (corrected order). WI-3a/b/c are independent of WI-1 and may proceed in parallel after WI-1b per the dependency graph.
- **Every code row is a single-commit (or per-batch) revert; no schema step without its own revert path.**
- Implementation, once authorized, proceeds on a NEW branch `remediation/p0-6-implementation-v1` created from `remediation/p0-5-controlled-v1` @ `e8719ce8` (per the authorization request). No protected reference is touched.

## 2. Category A — CODE-ONLY — READY FOR IMPLEMENTATION (awaiting COO approval of the narrower scope)

| ID | Item (sequence) | Change | Files | Depends on | Mandatory acceptance evidence (test matrix) | Rollback |
|---|---|---|---|---|---|---|
| A-1 | WI-1b (1) | Public-route identity-header **REMOVAL** on every path with no verified JWT — the five headers deleted (`x-tenant-gtid`, `x-employee-id`, `x-role`, `x-mfa-verified`, `x-sgtx-payload`); an empty string is NOT removal | `src/proxy.ts` | none — FIRST | T-1B-01..07 | single commit |
| A-2 | WI-1a (2) | Fail-closed `authorizeTenant` / `requireAdmin`; role read from middleware-verified context only | `src/lib/sgtx/auth/caller.ts` | A-1 | T-1A-01..07 + P2 anonymous-route enumeration record | single commit |
| A-3 | WI-1c (3) | Fail-closed `requireGovernor` anonymous identity (body `actorGtid` never consulted for anonymous callers) | `src/lib/sgtx/governor/require-governor.ts` | A-2 | T-1C-01..05 + non-JWT surface disposition records | single commit |
| A-4 | WI-1d (7) | Per-route gate rollout in reviewed batches over P2 (591 mutating pairs / 548 route files @ `c3744b86`): correct middleware class + gate + DB-scoped queries; manual per-route review mandatory; **no bulk public→JWT conversion**; legitimate public reads and webhook/provider routes preserved | P2 route files (batches) | A-1..A-3 | per batch, ALL THREE: BG-1 route tests + BG-2 tenant-scoping evidence + BG-3 analyzer delta (P2 shrinks by exactly the batch; G4/G5 enforce) + T-1D-01..03 | per batch |
| A-5 | WI-3c code (4) | Didit fail-closed on missing production secret (existing verifier retained) | `onboarding/didit/webhook/route.ts` | none (independent) | T-3C-01..02 (durable store is B-1) | single commit |
| A-6 | WI-3b code (5) | PSP secrets → env with fail-closed 503; verify-before-process; constant-time compares; Stripe `t=` freshness; simulation labeling; `.env.example` env-var names added (placeholders only) | `psp-adapters.ts`, `psp/[provider]/{webhook,intent,confirm}`, `psp-health/select`, `gov/cbe/psp-*`, `settlement/psp-recommend`, `.env.example` | none (code part) | T-3B-01..07 (live acceptance is C-3; CBE is C-2) | single commit |
| A-7 | WI-3a (6) | Inngest official-SDK migration (`serve({ client, functions })` from `inngest/next`); exactly the six verified functions registered; hand-rolled dispatch removed | `src/app/api/inngest/route.ts` | none (code part); T-3A-06 single-owner records required before any activation | T-3A-01..05, 07 + T-3A-06 records | single commit |
| A-8 | WI-5 code (8) | Settlement confirm redesign: verified BANK/PFI/ADM role check; bank identity from verified claims (body `bank_gtid` rejected); manifest-leg validation incl. transaction reference; real `requireGovernor` gate; atomic transaction; durable idempotency `(ustn, manifestId, evidenceHash)`; honest response fields; fail-closed without a verified bank-evidence contract; D-3 boundary | `src/app/api/v1/settlement/confirm/route.ts` | A-1..A-3 | T-5-01..05, 07..13 (+ T-5-06 durable core; B-2 hardening) | single commit |
| A-9 | WI-4 code — DP-8 alignment (9) | Scheduled-surface alignment per DP-8: GET + Bearer `$CRON_SECRET` on scheduled surfaces (fail-closed); per-route business verification (all 15 entries); disposition decisions (`brain-os/learn`, `governor/audit-cron`, the 5 auth mismatches, the 4 method mismatches); sandbox reset removed from scheduled execution (`vercel.json` entry + `CRON_ROUTES` membership); `brain/cron` redundant fail-open route-level check removed | `vercel.json`, `src/proxy.ts`, cron route files | DP-8 (binding); A-1..A-3 for shared surfaces | T-8-01..09 + 15 verification records + disposition records | per item |
| A-10 | WI-4 code — DP-9 hardening (9) | Hardened **manual** sandbox reset: verified tenant identity; explicit SANDBOX identity; sandbox-scoped deletions for trades AND documents; real Governor gate (live call) + `requireAdmin`; dry-run; audit-before-deletion; idempotency/concurrency guard; protected retention boundaries; no production tenant access | `src/app/api/sgtx/sandbox/reset/route.ts` | DP-9 (binding); A-1..A-3; full document scoping needs B-3 | T-9-01..09 (B-3-gated parts noted); destructive execution is D-5 | single commit |
| A-11 | CI gate workflow (10) | New **non-protected** workflow: analyzer + 10 gates + review-gated exceptions file; **no PR-body tag bypass**; unresolved records always visible | `.github/workflows/stage0-gate.yml`, `evidence/stage0/exceptions.json` | evidence baseline (DONE at `e8719ce8`) | T-CI-01..05 | delete file |

## 3. Category B — SCHEMA-DEPENDENT — BLOCKED BY SCHEMA DECISION (additive; separate executive decisions; no migration or push until each is approved)

| ID | Item | Change (additive) | Unblocks | Revert path |
|---|---|---|---|---|
| B-1 | Didit durable event-identity store | DB-backed event store with a unique constraint (in-memory dedup explicitly insufficient) | T-3C-03..04 — WI-3c full acceptance | additive down-migration |
| B-2 | Settlement confirmation unique constraint | Unique key `(ustn, manifestId, evidenceHash)` | T-5-06 idempotency hardening | additive down-migration |
| B-3 | Sandbox identity model | `Document.isSandbox` (+ index) and/or `SANDBOX` lifecycle state | T-9-02..03 full behavior (A-10) | additive down-migration |
| B-4 | Recovery model (DP-9 §2) | Archival/soft-delete columns (`deletedAt` / `deletedBy` / `resetBatchId`) or a backup-and-restore store | T-9-10 — the BLOCKING gate for D-5 | additive down-migration |

## 4. Category C — PROVIDER-DEPENDENT — BLOCKED BY PROVIDER

| ID | Item | Requirement | Note |
|---|---|---|---|
| C-1 | PSP production secrets | Obtained out-of-band from Fawry / Paymob / Stripe into the env vars of A-6; **never sourced from the public simulation constants (burned)** | provisioning is provider-side |
| C-2 | CBE IPN verification path | mTLS-terminating proxy vs HMAC alternative — provider decision required | blocks CBE acceptance only (T-3B-09) |
| C-3 | PSP live-traffic acceptance | Per-provider signing, timestamp, replay, and event-idempotency evidence BEFORE accepting live provider traffic | T-3B-08; never assumed by local tests |
| C-4 | Inngest signing-key provisioning — verification | `INNGEST_SIGNING_KEY` presence check in the deployment environment (existence only; the value is never read or printed); provisioning itself is NOT claimed by this package | provider-side |

## 5. Category D — EXTERNALLY GATED — BLOCKED BY GOVERNANCE

| ID | Item | Preconditions |
|---|---|---|
| D-1 | Scheduler / cron activation | DP-8 dispositions recorded; T-3A-06 single-owner records committed; separate explicit authorization |
| D-2 | Production deployment | Separate authorization; outside this package |
| D-3 | Webhook re-enablement | Provider evidence (C-3) + separate authorization |
| D-4 | Inngest dashboard synchronization | **Explicitly NOT requested** (removed from the P0.6 external-impact item); any provider-side action remains externally gated |
| D-5 | Destructive sandbox execution | B-3 + B-4 approved; T-9-10 restore evidence committed; explicit separate authorization |

## 6. NOT AUTHORIZED — standing register (not gated; refused)

1. **Secret promotion:** the public simulation constants (`fawry-sim-secret-v1`, `paymob-sim-secret-v1`, `whsec_stripe_sim_v1`, `CBE_IPN_MTLS_SIM_FINGERPRINT`) are burned (public-repository knowledge) and NEVER become production secrets.
2. PR #8 modification, merge, or retarget; `main` modification; force-push / rebase / merge on protected references.
3. Production database access; migrations or pushes outside separately approved B-items.
4. Bulk conversion of public routes to JWT protection; empty-string header "removal" (a defect by definition).
5. PR-body text-tag gate bypass (mechanism withdrawn in Revision 1).
6. External event dispatch changes outside the existing D-3 authorization boundary.
7. Rewriting any historical result, hash, or evidence record (P0.6 originals preserved unmodified at `e8719ce8`).
8. Reading or printing any credential VALUE (existence checks only, by name).
9. AI- or timer-generated settlement proof; simulated settlement in production paths.
10. Scheduled sandbox reset of any cadence (DP-9: manual only).
11. Inngest dashboard synchronization (see D-4).
12. TinyFish enablement; `db/backups/integrity-manifest.json` modification.

## 7. Per-item status summary (one status per row)

| Row(s) | Status |
|---|---|
| Findings V-1..V-23 | **VERIFIED** |
| All work-item designs (WI-1, WI-3, WI-4, WI-5; DP-8 / DP-9 designs) | **DESIGN COMPLETE** |
| A-1..A-11 | **READY FOR IMPLEMENTATION** (awaiting COO approval of the narrower scope) |
| B-1..B-4 | **BLOCKED BY SCHEMA DECISION** |
| C-1..C-4 | **BLOCKED BY PROVIDER** |
| D-1..D-5 | **BLOCKED BY GOVERNANCE** |
| §6 register (all items) | **NOT AUTHORIZED** |

DP-8: **APPROVED** — binding on all scheduled-surface design; its implementation is A-9. DP-9: **APPROVED IN PRINCIPLE** — binding on the reset design; its implementation is A-10 + B-3/B-4; execution is D-5.

## 8. Authorization semantics

Approving this table authorizes **only** the A-rows, in the corrected sequence (1b → 1a → 1c → 1d batches; WI-3a/b/c independent; WI-5; WI-4 code parts; CI workflow), each behind its mandatory evidence (`SGTX_P0-6-1_TEST_ACCEPTANCE_MATRIX.md`) and per-batch gates (WI-1d), on the new implementation branch named in §1. It does **not** authorize any B / C / D item — each remains behind its own gate — and it lifts nothing in the §6 register. The package stop condition stands: **no application implementation begins until the COO's approval of this narrower scope is recorded.**
