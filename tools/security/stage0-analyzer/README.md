# SGTX Stage 0 Route/Method Analyzer — v2.1.0

**Status: Preparation and controlled proof of concept; not production-authorized.**

Deterministic, dependency-free static analyzer implementing requirements R-1..R-12
of the SGTX P0.5/P0.6 controlled remediation program.

## Lineage

The Stage 0 v1.x analyzer and its evidence were **never committed** (sandbox
filesystem recycle; the remediation branch remained at `c3744b86`). This v2.1.0
rebuild re-derives all evidence from the pinned git tree. Every published number
is computed from the committed records; nothing is hand-entered.

## Usage

```bash
# materialize the exact tree of the commit under analysis
git archive <commit> | tar -x -C analysis/<commit>

# run (bun >= 1.x; node >= 20 for node:crypto/child_process)
bun analyzer.mjs --tree analysis/<commit> --repo <git-dir> \
                 --commit <sha> --out <out-dir> [--label <name>]
```

Outputs (all canonical/deterministic):

| File | Contents |
|---|---|
| `summary.json` | All counts, cross-tabs, invariants (derived from records) |
| `records.jsonl` | One 12-field record per route/method pair |
| `inventories.json` | A: route files (blob SHAs) · B: explicit methods · C: inferred methods · D: pair count |
| `populations.json` | Full membership lists for all risk populations |
| `cron-matrix.json` | vercel.json crons × route methods × middleware auth class |
| `syntax-errors.json` | Route files that fail the parse gate (Bun.Transpiler) |
| `run-manifest.json` | Commit, tree SHA, engine, sha256 of every other output |

## Determinism guarantees

- No `Date`/`Math.random` in canonical outputs; all lists sorted; fixed key order.
- Record IDs: `P` + sha256(`template|method`)[0:12].
- `run-manifest.json` digests every other output, so a byte-identical rerun
  yields an identical manifest (see `evidence/stage0/v2/DETERMINISM-PROOF.txt`).
- Syntax gate cross-validated: tsc 5.9.3 (`--noResolve --noEmit`, TS1xxx filter)
  agrees with the Bun.Transpiler gate (0 syntax errors across 1,968 route files
  at `c3744b86`).

## Discovery rules

- **Route files (Rule B, canonical):** every `src/app/api/**/route.{ts,tsx,js,jsx,mjs,cjs}`
  **including** the root `src/app/api/route.ts` (the `/api` handler).
- **Rule A (historical comparison):** same, but requiring ≥1 directory segment —
  excludes the root handler. Rule A = 1,967; Rule B = 1,968 at `c3744b86`.
- **Explicit methods:** `export [async] function <METHOD>` / `export const <METHOD> =`
  / named + star re-exports (resolved).
- **Framework-inferred methods:** HEAD inferred from GET (documented Next.js
  App Router behavior). OPTIONS is **never** inferred (App Router does not
  auto-answer preflight for route handlers).

## Classification model

- **Mutation:** direct-body signals first (CONFIRMED), then file-wide traced
  import signals (BFS depth ≤ 8, HEURISTIC). Unresolved imports ⇒ `UNKNOWN`
  (never silently read-only). Signals: Prisma writes (receiver allowlist +
  Prisma-shaped heuristic), raw SQL, fs/object storage writes, queues/event
  buses, external HTTP, email, webhook dispatch, evidence ops, Governor-state
  writes.
- **Middleware class (per path × method):** faithful port of `src/proxy.ts` —
  `PUBLIC_ROUTES` ∪ `isPublicPattern()` with the `METHOD_AWARE_PUBLIC_ROUTES`
  non-GET/HEAD fallthrough, `CRON_ROUTES` ∪ `/cron`-suffix rule, else
  JWT_PROTECTED. Template paths are matched by rewriting runtime `[^/]+`
  regexes to `[param]` placeholders.
- **Implementation status:** implemented / stub-501 / explicitly-not-implemented /
  empty-no-op / partial / unresolved (per handler body).
- **Unauthorized-mutation partition (disjoint):** PUBLIC_NO_AUTH_SIGNAL,
  PUBLIC_HEADER_IDENTITY_ONLY, PUBLIC_BODY_IDENTITY_ONLY,
  PUBLIC_HEADER_AND_BODY_IDENTITY (union = the unauthorized population);
  JWT_PROTECTED_NO_ROUTE_GATE is reported separately (authenticated but no
  tenant-scoping evidence).

## Documented limitations

1. Mutation attribution is body-direct then file-wide traced; a per-method
   call-graph is out of scope for static analysis at this scale.
2. `MUTATION_CATS` receiver allowlist can miss destructured Prisma model
   handles not matching the Prisma-shaped heuristic (counted via the heuristic
   rule where `where|data|AND|OR` follows).
3. Whole-tree pattern counts (`summary.governor.wholeTree`) use full-line
   regexes (equivalent to grep), while route-file counts use the analyzer's
   signal scanner; small deltas between the two are expected and documented.
4. Middleware port excludes rate-limiting/CSRF/demo-login logic (they do not
   change the PUBLIC/CRON/JWT classification).
5. The `run-manifest.json` `label` field is run identity (non-canonical);
   all six evidence files are byte-identical across runs.

## Verification lesson (methodology note)

During P0.6 verification, a tool-output sanitization artifact displayed
`evidenceReference: [manifestId, confirmationHash],` as
`evidenceReference: anifestId, confirmationHash],` (the `[m` sequence resembles
an ANSI SGR reset and was stripped from passthrough output), briefly suggesting
a syntax error in `src/app/api/v1/settlement/confirm/route.ts`. Byte-level
verification (`od -c` on the git blob, plus agreement of two independent
parsers) disproved this. **All quoted evidence in P0.6 deliverables was
re-verified byte-exactly against the authoritative git blob.**
