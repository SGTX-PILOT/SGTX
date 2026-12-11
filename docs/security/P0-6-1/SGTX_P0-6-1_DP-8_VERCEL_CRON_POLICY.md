# Decision Record DP-8 — Vercel Cron Authentication and Scheduling Semantics

**Decision:** **APPROVED** (COO, P0.6.1 executive gate corrections, 2026-12-11)
**Status of this record:** binding on all scheduled-surface work; implementation remains gated on the narrower-scope authorization.
**Scope:** the 15 Vercel Cron entries in `vercel.json` at `c3744b86`, the middleware CRON_SECRET gate, and their route implementations.

---

## 1. Decision

1. **Vercel Cron endpoints use GET and authenticate with `Authorization: Bearer $CRON_SECRET`.**
2. **Fail closed if the secret is missing or incorrect** — no execution, no fallback. (Existing mechanism verified: `src/proxy.ts:1340-1373` — 503 when `CRON_SECRET` unset, fail-closed in ALL environments; 401 on an invalid bearer; SHA-256-digest timing-safe compare. This mechanism is retained and extended to all scheduled surfaces.)
3. **Each scheduled route's intended business operation is verified individually** before any change; **GET is exported only where the operation is appropriate and protected** by the CRON_SECRET gate.
4. **Do not assume `vercel.json` can change Vercel Cron requests to POST.** Vercel Cron issues GET requests; the method is a platform constraint. Any method change requires re-verification against platform documentation plus route-level evidence.
5. **Sandbox reset is removed from scheduled execution** (no scheduled reset — see DP-9).
6. **No cron activation, production deployment, or provider configuration** is authorized by this record.
7. **No changes to unrelated scheduler semantics without route-level evidence.**

## 2. Current-state evidence (verified this phase at `e8719ce8`/`c3744b86`)

- Middleware cron gate: `proxy.ts:1340-1373` (Bearer + timing-safe compare, fail-closed all environments).
- `CRON_ROUTES` explicit set (10 paths, `proxy.ts:1187-1198`): late-fees/cron, deferred-expiry/cron, **deferred/cron (no vercel.json entry)**, audit-cron, sandbox/reset, tri/cron, readiness/cron, trade-memory/cron, documents/expiry-check, gov/certificates/expiry-check.
- Suffix rule: `path.startsWith("/api/sgtx/") && path.endsWith("/cron")` — additionally gates brain/cron (and redundantly re-gates four CRON_ROUTES members that end in /cron).
- Gating attribution note: the P0.6 reconciliation described the 10 correctly-gated entries as "7 via CRON_ROUTES, 3 via the suffix rule"; direct verification shows **9 of the 15 vercel entries are explicit CRON_ROUTES members and 1 (brain/cron) is gated by the suffix rule only** (4 of the 9 also match the suffix rule). The total (10 correctly gated) and the 5 ungated mismatches are identical under both attributions; the 7/3 split is a wording variance, corrected here without altering any conclusion.
- Route-level findings verified by direct source read:
  - `/api/sgtx/brain-os/learn` exports **GET = read-only metrics**; the mutating learning operation is **POST + Governor-gated**. A scheduled GET cannot perform the intended operation — **GET export is inappropriate for the intended business operation; scheduled execution of this route requires an explicit disposition decision** (remove from schedule or redesign), not a mechanical GET export.
  - `/api/sgtx/brain/cron` (POST-only; in-route bearer check that fails open when `CRON_SECRET` unset at route level — defense-in-depth only; the middleware suffix-rule gate is authoritative and fail-closed). Method mismatch: never executes as scheduled.
  - `/api/sgtx/governor/audit-cron`: GET = **read-only preview**; POST = full audit + incident creation. A scheduled GET would preview without the incident path — the intended operation (hourly full audit) is POST; disposition decision required.

## 3. Per-route verification worksheet (15 entries)

| # | Path | Schedule | Gated today | GET exported | Operation (●=verified this phase; ○=verification required in implementation) | DP-8 disposition |
|---|---|---|---|---|---|---|
| 1 | `/api/sgtx/payment/late-fees/cron` | `0 2 * * *` | CRON_ROUTES | yes (GET runs the job) | ● late-fee accrual (`runLateFeeCron`) — **duplicate with Inngest `cron/late-fee-check`** | keep GET+Bearer; **single-owner decision vs Inngest before activation** |
| 2 | `/api/sgtx/payment/deferred-expiry/cron` | `0 */6 * * *` | CRON_ROUTES | yes (GET runs the job) | ● deferred-guarantee escalation (`runDeferredExpiryCron`) — **duplicate with Inngest `cron/deferred-expiry-check`** | keep GET+Bearer; single-owner decision |
| 3 | `/api/sgtx/governor/audit-cron` | `0 * * * *` | CRON_ROUTES | yes — **read-only preview only** | ● full audit + P0-incident is POST; **duplicate with Inngest `cron/governor-audit`** | disposition decision: scheduled GET previews but does not audit — either accept preview semantics explicitly, re-scope, or resolve to Inngest ownership |
| 4 | `/api/sgtx/sandbox/reset` | `0 3 * * 0` | CRON_ROUTES | **no** (POST-only) | ● destructive reset (V-18/V-19) | **REMOVED from scheduled execution** (DP-9: manual only); vercel entry + CRON_ROUTES membership removed in the authorized implementation |
| 5 | `/api/sgtx/tri/cron` | `0 1 * * *` | CRON_ROUTES | **no** (method mismatch) | ○ TRI recalculation | export GET **only after** route-level business verification |
| 6 | `/api/sgtx/readiness/cron` | `0 4 * * *` | CRON_ROUTES | ○ | ○ readiness sweep | verify; GET only if appropriate |
| 7 | `/api/sgtx/trade-memory/cron` | `0 6 * * *` | CRON_ROUTES | ○ | ○ trade-memory job | verify; GET only if appropriate |
| 8 | `/api/sgtx/documents/expiry-check` | `30 5 * * *` | CRON_ROUTES | ○ | ○ document expiry | verify; GET only if appropriate |
| 9 | `/api/sgtx/gov/certificates/expiry-check` | `0 5 * * *` | CRON_ROUTES | ○ | ○ certificate expiry | verify; GET only if appropriate |
| 10 | `/api/sgtx/brain/cron` | `0 */3 * * *` | suffix rule | **no** (method mismatch) | ● commodity price monitoring (`monitorPortPrices`) | export GET only after business verification; remove the redundant fail-open route-level check (middleware is authoritative) |
| 11 | `/api/sgtx/eu-pesticides/sync` | `0 7 * * *` | **no — auth mismatch (JWT_PROTECTED)** | ○ | ○ EU pesticides sync | add to CRON_SECRET gate + business verification |
| 12 | `/api/sgtx/codex-pesticides/sync` | `0 8 * * *` | **no — auth mismatch** | ○ | ○ codex pesticides sync | add to CRON_SECRET gate + business verification |
| 13 | `/api/sgtx/regional-pesticides/sync` | `0 9 * * *` | **no — auth mismatch** | ○ | ○ regional pesticides sync | add to CRON_SECRET gate + business verification |
| 14 | `/api/sgtx/nowlun/sync` | `0 */6 * * *` | **no — auth mismatch + method mismatch (no GET)** | POST only | ● nowlun sync (`syncAllNowlunData`) — **duplicate with Inngest `cron/worldwide-routes-sync`** | double mismatch; single-owner decision vs Inngest; add gate + GET only where verified appropriate |
| 15 | `/api/sgtx/brain-os/learn` | `0 */4 * * *` | **no — auth mismatch (JWT_PROTECTED)** | yes — **read-only metrics** | ● learning-loop mutation is POST + Governor | **scheduled GET is inappropriate for the intended operation** — explicit disposition decision required (remove from schedule or redesign); do not mechanically export GET |

## 4. Duplicate-scheduling findings (feeds WI-3a; verified this phase)

Confirmed functional duplicates (same domain function scheduled via two mechanisms):

| Domain function | Inngest (self-declared) | Vercel Cron |
|---|---|---|
| `runLateFeeCron()` | `cron/late-fee-check` (hourly, declared) | entry #1 (daily 02:00) |
| `runDeferredExpiryCron()` | `cron/deferred-expiry-check` (every 6h, declared) | entry #2 (every 6h) |
| `syncAllNowlunData()` | `cron/worldwide-routes-sync` (weekly, declared) | entry #14 (every 6h; currently never runs — 405) |
| `auditFullLoomChain()` | `cron/governor-audit` (weekly, declared) | entry #3 (hourly) |

In-process schedulers (`src/lib/sgtx/brain-os/scheduler/`, via orchestrator `initialize()`): `daily-routes-sync` (24h → `logistics.worldwide-routes-sync` → `syncWorldwideRoutes()` — **worldwide-port-routes tables; a different data sink than `syncAllNowlunData()` despite the matching name**), `shipping-schedules-sync` (12h), `free-integrations-sync` (24h: sanctions/FX/WorldBank/countries/UNLOCODE/weather). No cron libraries in use anywhere (verified).

**Binding rule:** exactly ONE scheduling authority per business operation before any scheduler activation; the owner decision is recorded in implementation evidence. The Inngest schedules in the GET discovery response are self-declared metadata only — nothing in the repository registers them.

## 5. Non-authorizations

Cron activation; production deployment; provider configuration; changes to unrelated scheduler semantics without route-level evidence; any assumption that vercel.json can alter the Vercel Cron HTTP method.
