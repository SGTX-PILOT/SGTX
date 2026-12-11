# Decision Record DP-9 — Sandbox Reset Disposition

**Decision:** **APPROVED IN PRINCIPLE** (COO, P0.6.1 executive gate corrections, 2026-12-11)
**Status of this record:** the hardened MANUAL sandbox-reset design is approved in principle; **no destructive execution, schema migration, or production operation is authorized by this record.** Implementation is gated on (a) COO approval of the narrower implementation scope, (b) the required schema decisions, and (c) the tested recovery model below.

---

## 1. Decision

1. **Retain a hardened MANUAL sandbox-reset capability. There is NO scheduled reset.** (Scheduled execution is removed per DP-8 §1.5: the `vercel.json` entry `0 3 * * 0` and the route's `CRON_ROUTES` membership are removed in the authorized implementation — the CRON_SECRET path must no longer reach this route.)
2. The design MUST specify, at minimum:
   1. **Verified tenant identity** — `getCaller(req)` from middleware-verified headers only; body `tenantGtid` may never exceed the verified identity (admins excepted via fail-closed `requireAdmin`).
   2. **Explicit SANDBOX environment identity** — `tenant.lifecycleState === "SANDBOX"` (new state) or an explicit `tenant.environment === "SANDBOX"` flag. **ONBOARDING/REGISTERED no longer qualifies** — a registered production tenant's data must never be deletable through this route.
   3. **Sandbox-scoped definition for trades AND documents** — `document.deleteMany({ where: { uploaderGtid, isSandbox: true } })` (mirroring the existing trade scoping; requires the additive `Document.isSandbox` flag + index).
   4. **Real Governor authorization** — the dead `requireGovernor` import becomes a live call (real gate, real verdict, real signature); no locally fabricated ALLOW.
   5. **Administrative authorization** — `requireAdmin` (fail-closed) in addition to the Governor gate.
   6. **Durable audit evidence** — a sandbox-reset audit record (actor, tenant, counts, dry-run flag, plan) written BEFORE deletion, persisted transactionally.
   7. **Idempotency and concurrency guard** — repeat invocations return the prior result id; concurrent execution is single-writer.
   8. **Protected retention boundaries** — evidence rows, Governor decisions, and compliance-relevant documents are never deleted; retention rules preserved.
   9. **Dry-run capability** — `?dryRun=true` returns the deletion plan (counts + ids) without executing.
   10. **No production tenant access** — enforced by 1+2+3 jointly; non-SANDBOX environments are refused (403) with an audit record.

## 2. Recovery model — binding correction (supersedes P0.6 §8.2 item 10)

**A deletion manifest containing only IDs is NOT a rollback or recovery mechanism and must not be described as one.** (The P0.6 wording "rollback restores from that manifest" is withdrawn.)

The design MUST propose and TEST one of:

- **Option A — archival / soft-delete model:** additive soft-delete columns (e.g. `deletedAt` + `deletedBy` + `resetBatchId`) on affected models; the reset marks rows deleted within a retention window instead of hard-deleting; a restore procedure reverses a batch by `resetBatchId`; **restore is demonstrated by test** (row counts + content checksums) before any destructive execution is authorized; hard purge happens only after the retention window, by a separately authorized operation.
- **Option B — backup-and-restore model:** before deletion, the affected rows are exported transactionally to a durable backup store (encrypted, integrity-hashed); a documented, **tested** restore procedure (executed in an isolated environment, verified by row counts + checksums) recovers the pre-reset state.

Either way: **no destructive execution is authorized until the restore path is demonstrated by test**, and the tested evidence is committed to the implementation evidence package.

## 3. Current-state evidence (verified at `c3744b86`; V-18/V-19/V-20)

`src/app/api/sgtx/sandbox/reset/route.ts`:
- Tenant identity is **body-supplied** (`tenantGtid`, `confirm`); any CRON_SECRET holder can target any tenant (V-19).
- Lifecycle gate is ONBOARDING/REGISTERED — **not sandbox-only**; a registered tenant's data qualifies for deletion.
- Trade deletion IS sandbox-scoped (`isSandbox: true` + buyer/seller match, lines 28-35) but **document deletion is NOT** (`document.deleteMany({ where: { uploaderGtid } })`, lines 39-41 — deletes the tenant's real/production documents; V-18).
- All tenant inbox items are deleted; synthetic counterparties re-seeded.
- Dead `requireGovernor` import (line 2); no dry-run, no audit record, no idempotency/concurrency guard.
- Weekly GET cron vs POST-only route → guaranteed 405; the scheduled reset never runs (V-20) — consistent with this record's removal of scheduled execution.

## 4. Non-authorizations

Destructive execution of the reset against any environment; schema migration or push (the additive `Document.isSandbox` / `SANDBOX` lifecycle / archival-model decisions remain separate executive decisions); production access of any kind; scheduled reset of any cadence.
