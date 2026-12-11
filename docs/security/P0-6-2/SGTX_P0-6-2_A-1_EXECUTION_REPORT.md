# SGTX P0.6.2 — A-1 Execution Report — Public-Route Identity-Header Removal (WI-1b)

**Status line (mandatory): Preparation and controlled proof of concept; not production-authorized.**

**Authorization:** COO P0.6.2 — "A-1 Controlled Identity Perimeter Remediation", **A-1 only**.
This report covers ONLY item A-1 (WI-1b: public-route identity-header removal in `src/proxy.ts`).
A-2 through A-11 were NOT implemented. Work stopped at the A-1 stop condition.

**Branch:** `remediation/p0-6-implementation-v1`
**Base commit:** `56a9e3686fe335d3a44ee5d279eafe6e0666ce7f` (= `remediation/p0-6-1-docs-v1` head; retains the complete P0.6.1 authorization package)
**Implementation commit:** `94d3ecbb7e3a5891b08fb7405494458f5975305f` (isolated: `src/proxy.ts` + the A-1 test file only)
**Evidence commit:** this report + `evidence/stage0/v2/impl-a1-94d3ecbb/`
**Role:** Lead Platform Engineer, Application Security Architect and Remediation Delivery Lead
**Reporting to:** COO / Project Manager

---

## 1. Baseline verification (before any work — stop condition check)

All protected references verified read-only against the authorization pins BEFORE branch creation
(GitHub API + local clone), all MATCH:

| Reference | Pinned | Observed |
|---|---|---|
| `main` | `354439ed4289deff016e1d242daf533d7b818497` | `354439ed4289deff016e1d242daf533d7b818497` (protected) |
| `remediation/p0-5-controlled-v1` | `e8719ce8e9abc614765e1a4cc4f7a6de75f09829` | `e8719ce8e9abc614765e1a4cc4f7a6de75f09829` |
| `remediation/p0-6-1-docs-v1` | `56a9e3686fe335d3a44ee5d279eafe6e0666ce7f` | `56a9e3686fe335d3a44ee5d279eafe6e0666ce7f` |
| PR #8 | open, draft, unmerged, head unchanged | open, draft, `merged: false`, head `phase1/ci-stabilization-p0-containment-v2` @ `c3744b86bec594c3eb4fd94846db40350fc8d383` |

Note resolving the earlier pin-value concern from P0.6.1: `c3744b86` is the head of PR #8's head
BRANCH (`phase1/ci-stabilization-p0-containment-v2`), which is distinct from
`remediation/p0-5-controlled-v1` (`e8719ce8`) — both values are correct and coexist.

The implementation branch was created from exactly `56a9e368` (per the P0.6.2 authorization,
which supersedes the P0.6.1 table's `e8719ce8` base for this branch — `src/` is identical
between the two; only P0.6/P0.6.1 documentation differs). No force-push, rebase, or merge was
performed at any point. No protected reference was modified.

## 2. Scope discipline

Changed files (implementation commit `94d3ecbb`):

| File | Change |
|---|---|
| `src/proxy.ts` | +63 / −1 — the A-1 correction only |
| `tests/security/p0-6-2-a1-identity-header-removal.test.ts` | new — isolated A-1 tests (T-1B-01..05 + BR-1..BR-6) |

Not touched: any route file, `caller.ts`, `require-governor.ts`, schema, migrations, CI workflows,
provider configuration, `vercel.json`, `db/backups/integrity-manifest.json` (verified untouched by
clean `git status`), and all historical P0.6 / P0.6.1 evidence (new files only were added).

## 3. The correction implemented (full return-path inventory)

Every middleware return path in `src/proxy.ts` was inspected. The five untrusted identity headers
(`x-tenant-gtid`, `x-employee-id`, `x-role`, `x-mfa-verified`, `x-sgtx-payload`) are now **DELETED —
never blanked — before forwarding on every path that reaches a handler without a successfully
verified JWT**:

| Return path (base line refs) | Forwards? | Verified JWT? | A-1 disposition |
|---|---|---|---|
| OPTIONS preflight (1333) | no (direct 204) | n/a | unchanged |
| Cron: no secret → 503 (1351) / bad secret → 401 (1370) | no | n/a | unchanged |
| **Cron: valid CRON_SECRET → `return response` (1372)** | yes | **no** (CRON_SECRET auth) | **sanitized** |
| Public GET exceptions tradetrust/verify (1400), global-trade/* (1422) | yes | no | **sanitized** |
| **Public fast-path, no valid token → `return response` (1486)** — PRIMARY V-23 path | yes | **no** | **sanitized** |
| Public + valid token → explicit headers (1483) | yes | **yes** | verified injection preserved (set() replaces, never merges) |
| Public page routes /, /login, /join → `return response` (1503) | yes | no | **sanitized** |
| Cockpit page redirects/403s (1531–1562) | no | n/a | unchanged |
| Cockpit page + valid token → explicit headers (1583) | yes | **yes** | verified injection preserved |
| 429 HTML page response (1636) | no | n/a | unchanged |
| Other non-API pass-through → `return response` (1646) | yes | no | **sanitized** |
| Protected: no/invalid token → 401 (1673/1678), role/demoscope/CSRF 403s | no | n/a | unchanged |
| Protected + valid token → explicit headers (1808) | yes | **yes** | verified injection preserved |

Implementation mechanism (one change point covering all six unverified forward paths): the shared
default pass-through is now constructed as
`NextResponse.next({ request: { headers: stripUntrustedIdentityHeaders(req) } })` — a clone of the
request headers with the five headers deleted. Every `return response` path in the middleware is
an unverified-JWT forward, so all of them forward sanitized. The three verified-JWT paths build
their own `Headers` and inject VERIFIED claims via `Headers.set()` (which replaces — never merges —
client-supplied values); they are unchanged.

Inspected-and-not-applicable: the 429 rewrite to `/too-many-requests` (1500) targets an HTML page
render (not an API handler; no identity-header consumption) — unchanged; all direct JSON/redirect
responses forward nothing.

**Removal semantics proven:** downstream `req.headers.get(header) === null` for all five headers;
an empty string is a FAILED test (T-1B-02 canary). Verified-token identity injection preserved,
with client-supplied values replaced by verified JWT-derived values (T-1B-03), never merged.

## 4. Mandatory test results (T-1B-01..07) — all PASS

Test file: `tests/security/p0-6-2-a1-identity-header-removal.test.ts` (65 tests).
Command: `bunx vitest run tests/security/p0-6-2-a1-identity-header-removal.test.ts --reporter=verbose`
Result: **65 passed (65) / 0 failed / 0 skipped — exit 0.**

The tests inspect the **forwarded request headers** (not merely response headers) via Next.js's
middleware request-override serialization (`x-middleware-override-headers` +
`x-middleware-request-<name>` — the exact entries the platform uses to rebuild the forwarded
request; `node_modules/next/dist/server/web/spec-extension/response.js`, `handleMiddlewareField`).
A null override header (plain `NextResponse.next()`) means the original request — including
spoofed identity headers — is forwarded verbatim; the assertions treat that as failure.

| ID | Coverage | Tests | Result |
|---|---|---|---|
| T-1B-01 | Removal-semantics matrix: each of the five headers spoofed on a public route without a valid JWT ⇒ absent (`=== null`) downstream; all-five spoofed; no identity headers supplied; no Authorization header; isPublicPattern dynamic route; F-1 route; invalid bearer; expired/rejected JWT; invalid session cookie | 13 | PASS |
| T-1B-02 | Empty-string canary: empty-string supplied values ⇒ forwarded value null, never `""`; mixed spoof/empty matrix | 2 | PASS |
| T-1B-03 | Verified-token path preserved: public route + valid JWT ⇒ verified claims injected, spoofed values REPLACED (incl. x-sgtx-payload contents + gtid alias, mfaVerified:false fidelity); F-1 route; protected route (bearer + session cookie) | 5 | PASS |
| T-1B-04 | Spoofed-tenant attack rows (F-1 population: /api/v1/trade/drafts, /api/v1/finance/request, demurrage [ustn]) anonymous / invalid-bearer / expired-JWT + cross-tenant spoof ⇒ forwarded with NO identity (route self-checks see null; no cross-tenant effect) | 5 | PASS |
| T-1B-05 | Fall-through coverage at middleware level: cron valid-secret (set member + suffix rule), tradetrust GET, global-trade GET, METHOD_AWARE GET, public pages, landing page, other non-API, malformed Authorization ("Basic", "Bearer", garbage), OPTIONS 204 preserved | 12 | PASS |
| T-1B-06 | Analyzer before/after delta: per-recordId, zero route-classification changes; G1–G10 zero unexpected entries | evidence run | PASS — `evidence/stage0/v2/impl-a1-94d3ecbb/T-1B-06_DELTA.md` |
| T-1B-07 | Rollback proof: single-commit revert restores prior behavior; suite green before and after | evidence run | PASS — §7 below |

## 5. Baseline regression block (BR-1..BR-6) — all PASS

| ID | Evidence | Result |
|---|---|---|
| BR-1 | Verified callers unaffected, class-stratified (JWT / public-F-1 / cron / page classes): verified identity injection intact on all verified paths; cron valid-secret forward intact | 4 tests PASS |
| BR-2 | Legitimate public reads preserved: anonymous GETs across six representative public surfaces forwarded (not 401/403), sanitized; **anonymous rate-limit budget preserved** (50 req/min ⇒ 51st = 429 with Retry-After) | 7 tests PASS |
| BR-3 | Webhook/provider routes not JWT-converted: anonymous POST/GET `/api/inngest` forwarded (signature verification stays in-route per WI-3a scope); PSP/Didit/CargoX classification preservation proven by the T-1B-06 analyzer delta (zero classification changes) | 2 tests PASS + delta |
| BR-4 | Non-public routes without valid JWT ⇒ 401 (no token / invalid / expired / bad cookie); CSRF behavior preserved both ways (missing header ⇒ 403; matching header ⇒ forwarded) | 6 tests PASS |
| BR-5 | CRON_SECRET surfaces unchanged: missing secret ⇒ 503 (fail-closed, all environments), wrong secret ⇒ 401, correct secret ⇒ forwarded; cron-matrix byte-identical (T-1B-06) | 3 tests PASS + delta |
| BR-6 | No unintended route files added/removed (analyzer inventories byte-identical; git diff = proxy.ts + tests only); two-parser syntax gate clean (Bun.Transpiler OK; tsc scoped-strict 0 errors); response/security headers, redirects, admin-page enforcement, and non-identity headers preserved (no collateral stripping) | 6 tests PASS + gates |

## 6. Full-suite, lint and type-check results (with environment limitations recorded honestly)

| Check | Command | Base (56a9e368) | After A-1 (94d3ecbb) |
|---|---|---|---|
| Full vitest suite | `bun run test` | 17 files — **179 passed / 22 skipped / 0 failed** (exit 0) | 18 files — **244 passed / 22 skipped / 0 failed** (exit 0) |
| A-1 test file vs PRE-FIX proxy.ts (sensitivity) | `bunx vitest run tests/security/p0-6-2-a1-…test.ts` | **40 failed / 25 passed** — the tests DETECT V-23 | n/a |
| ESLint | `bun run lint` | 0 errors, 3 pre-existing warnings (exit 0) | 0 errors, same 3 warnings (exit 0); changed files clean |
| Bun.Transpiler (proxy.ts) | transformSync gate | PARSE OK | PARSE OK |
| tsc, full project | `npx tsc --noEmit -p tsconfig.json` | completed once: 80 pre-existing errors, **0 in src/proxy.ts** | **environment limitation:** rerun SIGABRT/SIGKILL (OOM) in the 4 GB container — the BASE tree rerun crashes identically, so this is an environment constraint, not a change effect. Compensating evidence below |
| tsc, scoped strict (changed-file closure: proxy.ts + auth-edge.ts + new test file, project compilerOptions) | `npx tsc --noEmit -p <scoped>` | n/a | **exit 0, 0 errors** |

Environment limitations recorded (none of them masks a failure):
1. The full-project `tsc` rerun cannot complete in the 4 GB sandbox container (kernel OOM-kill / V8 heap abort). The one completed full run (at base) reported 80 pre-existing errors — all in files unrelated to A-1, 0 in `src/proxy.ts` — and the scoped strict check of the entire A-1 changed-file closure is clean (0 errors). No test or gate is reported as passed that was not executed.
2. The 22 conditional skips are the pre-existing, documented TRUSTVC_* external-RPC skips (not silent, not new).
3. `prisma generate` had to be run locally after `bun install --ignore-scripts` before the suite would load `@prisma/client` (codegen only; no database contact).

## 7. Rollback procedure and verification (T-1B-07 — executed)

Revert procedure (single command; the implementation is ONE isolated commit):

```bash
git revert 94d3ecbb7e3a5891b08fb7405494458f5975305f
```

Verification executed (on temporary branch `temp/a1-rollback-proof`, never pushed, deleted after):
1. `git revert --no-edit 94d3ecbb` → revert commit `d3443d7f`.
2. Reverted tree is **content-identical to the base commit** (`git diff 56a9e368 d3443d7f` — empty).
3. Prior-behavior probe: the A-1 test file (extracted from the implementation commit, run uncommitted) at the reverted state → **40 failed / 25 passed** — exactly the pre-fix V-23 signature, proving the vulnerable behavior is what a revert restores.
4. Full suite at the reverted state: **17 files — 179 passed / 22 skipped / 0 failed (exit 0)** — identical to the base state.
5. Suite green both sides of the revert: implementation state 244/22/0; reverted state 179/22/0.

## 8. Analyzer before/after comparison (T-1B-06) — summary

Full detail: `evidence/stage0/v2/impl-a1-94d3ecbb/T-1B-06_DELTA.md`. Key result: 3,551 records
before and after; identical recordId sets; **zero classification-field diffs** (only the
run-identity `commitSha` differs); `inventories.json`, `populations.json`, `cron-matrix.json`,
`syntax-errors.json` **byte-identical**; no summary count/invariant deltas; G1–G10 zero unexpected
entries. The BEFORE run was additionally cross-checked per-recordId against the pinned P0.6
evidence (`c3744b86`, identical `src/` tree): zero classification diffs — determinism re-proven.
Counts both sides: 1,968 route files / 3,551 pairs / 2,060 mutating / 194 unauthorized-mutation
records / 0 syntax errors / all invariants true.

## 9. New unresolved findings

**None introduced by A-1.** For the record:
- During pre-implementation review, `src/lib/v1/auth-edge.ts` line 73 briefly appeared to contain a
  syntax defect (`const eader, payload, signature] = …`). Byte-level verification (`od -c` on the
  git blob, char-code dump, and agreement of Bun.Transpiler + tsc) proved the file is correct
  (`const [header, payload, signature] = …`) — a tool-output display artifact identical to the
  one documented in the Stage 0 analyzer README ("Verification lesson"). No finding; no change made.
- Pre-existing (base state, NOT introduced by A-1, out of A-1 scope): 80 project-wide tsc errors
  (0 in proxy.ts); 3 ESLint warnings; 22 TRUSTVC_* conditional test skips.

## 10. Non-authorizations respected (P0.6.2 §6 and the standing register)

No production credentials were used; no production database, deployment, cron activation, or
webhook re-enablement; no external provider calls; no secret promotion; no bulk public→JWT
conversion; no empty-string "removal"; no modification of PR #8, `main`, or any protected
reference; no schema or migration steps; no CI workflow changes; no historical evidence modified;
`db/backups/integrity-manifest.json` untouched. All secrets referenced in the authorization
message were left untouched (existence-only awareness; no value was read, printed, or used).

## 11. Acceptance and stop

**A-1 acceptance: every mandatory test passed (T-1B-01..07, BR-1..BR-6) and no unrelated regression
was introduced.** The implementation required no change to any other security helper or application
route (no dependency escalation). Per the P0.6.2 stop condition: the isolated change is committed,
this execution report is produced, protected references are re-verified (below), and work STOPS.
A-2 is NOT begun; the next tranche awaits explicit COO authorization after review of this evidence.

**Final protected-reference verification (post-implementation):** recorded in the delivery summary
accompanying the branch push — `main`, `remediation/p0-5-controlled-v1`,
`remediation/p0-6-1-docs-v1`, and PR #8 (open, draft, unmerged, head unchanged) all re-checked.

**Operating principle honored: Find → Fix → Verify → Retest → Report. No scope expansion. No production authorization.**
