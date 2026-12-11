# T-1B-06 — Stage 0 Analyzer Before/After Delta — A-1 (WI-1b, P0.6.2)

**Status line (mandatory): Preparation and controlled proof of concept; not production-authorized.**

**Work item:** A-1 / WI-1b — public-route identity-header removal (`src/proxy.ts` only).
**Analyzer:** Stage 0 v2.1.0 (deterministic; `tools/security/stage0-analyzer/analyzer.mjs`).
**Executed:** implementation phase, P0.6.2, on the `remediation/p0-6-implementation-v1` branch.

## 1. Runs

| | BEFORE (base) | AFTER (implementation) |
|---|---|---|
| Commit | `56a9e3686fe335d3a44ee5d279eafe6e0666ce7f` | `94d3ecbb7e3a5891b08fb7405494458f5975305f` |
| Tree SHA | `81ae7b7fcaac8d3d8fb0e423889407caf9e46af5` | `426dc31cea027b5ecf9b7929436f7f345c218831` |
| Label | `a1-before` | `a1-after` |
| Invocation | `bun tools/security/stage0-analyzer/analyzer.mjs --tree <materialized 56a9e368> --repo . --commit 56a9e368… --out <out> --label a1-before` | `… --commit 94d3ecbb… --label a1-after` |
| Outputs kept | run directory (not committed; superseded by this delta + the identical-to-pinned cross-check below) | committed at `evidence/stage0/v2/impl-a1-94d3ecbb/` |

Both runs: `routeFiles: 1968` · `pairs: 3551` · `mutating: 2060` · `unauth: 194` · `syntaxErrors: 0` · all six invariants `true`.

## 2. Output digests (from each run's `run-manifest.json`)

| Output | BEFORE sha256 | AFTER sha256 | Result |
|---|---|---|---|
| `records.jsonl` | `4c8862954bcb487cf221379985163ba23ef8e6f067ee1f0675268dad272ed9a8` | `1ff816211dccf812b6e964fca7152777167152e4edc0771653a2107a124c1daf` | differs **only** by the per-record `commitSha` run-identity field (see §3) |
| `summary.json` | `bf4ae09f12cde2e7c7c5e31c218ad4a684cbfe24500a93dd953b6ccdb2f19361` | `6e8a6fde33ee22822a87c11a66bbf8635b85798839f984a5c135c25e215a230b` | differs **only** in the embedded commit/treeSha metadata; zero numeric/invariant deltas |
| `inventories.json` | `edc584e687e1b97f263f66db274fdb4fb26ea2791282a7b195f50387cb1ed64d` | `edc584e687e1b97f263f66db274fdb4fb26ea2791282a7b195f50387cb1ed64d` | **byte-identical** |
| `populations.json` | `21c2c446227120dfc57dfe2e9641116e921cfad071d5f08bd60acf09c22d1a7a` | `21c2c446227120dfc57dfe2e9641116e921cfad071d5f08bd60acf09c22d1a7a` | **byte-identical** |
| `cron-matrix.json` | `7321ad4656b80fdb341cabf90171005a4918457f7ea199d4c35f2369215c7ebb` | `7321ad4656b80fdb341cabf90171005a4918457f7ea199d4c35f2369215c7ebb` | **byte-identical** |
| `syntax-errors.json` | `37517e5f3dc66819f61f5a7bb8ace1921282415f10551d2defa5c3eb0985b570` | `37517e5f3dc66819f61f5a7bb8ace1921282415f10551d2defa5c3eb0985b570` | **byte-identical** |

## 3. Per-recordId delta (the binding T-1B-06 evidence)

Method: both `records.jsonl` files loaded by `recordId`; every field compared; the per-record
`commitSha` field is run identity (it names the analyzed commit) and is excluded from the
comparison by design. All other fields — `routeTemplate`, `httpMethod`, `blobSha`,
`mutationClassification`, `identityAuth` (incl. `middlewareClass` and
`unauthorizedMutationCategory`), `implementationStatus`, `wiAssociation`, `confidence`,
`provenance` — compared field-by-field.

```
before records: 3551 | after records: 3551
recordId sets equal: True
classification-field diffs (commitSha excluded): 0
fields changed: NONE — zero route-classification changes
```

**Result: T-1B-06 PASS — zero route-classification changes (proxy forwarding behavior only).**

## 4. Gate-chain reading (G1–G10, readiness report §“Gates G1–G10 carried forward”)

| Gate | Watching for | A-1 delta |
|---|---|---|
| G1 | new route files | none (1,968 → 1,968; inventories byte-identical) |
| G2 | newly exported methods | none (pairs 3,551 → 3,551) |
| G3 | changed mutation classification | none (0 field diffs) |
| G4 | new PUBLIC state-changing handlers | none (populations byte-identical) |
| G5 | missing authentication | none (0 middlewareClass changes) |
| G6 | changed Governor enforcement | none |
| G7 | webhook auth regressions | none (cron-matrix + records identical; /api/inngest class unchanged) |
| G8 | financial settlement perimeter changes | none |
| G9 | newly unresolved records | none |
| G10 | route module parseability (two parsers) | 0 syntax errors before and after |

## 5. Determinism cross-check (BEFORE run vs the pinned P0.6 evidence)

The base commit `56a9e368` is docs-only relative to the pinned analysis commit `c3744b86`
(identical `src/` tree). The BEFORE run was therefore compared per-recordId against the
committed pinned evidence at `evidence/stage0/v2/c3744b86/records.jsonl`:

```
before records: 3551 | pinned records: 3551
recordId sets equal: True
classification-field diffs (commitSha excluded): 0
```

This reproduces the pinned P0.6 classification state byte-for-byte (modulo run identity) and
re-confirms analyzer determinism on this hardware/engine (`bun 1.3.14`).

## 6. Reproduction

```bash
git archive 56a9e3686fe335d3a44ee5d279eafe6e0666ce7f | tar -x -C analysis-before
git archive 94d3ecbb7e3a5891b08fb7405494458f5975305f | tar -x -C analysis-after
bun tools/security/stage0-analyzer/analyzer.mjs --tree analysis-before --repo . \
     --commit 56a9e3686fe335d3a44ee5d279eafe6e0666ce7f --out out-before --label a1-before
bun tools/security/stage0-analyzer/analyzer.mjs --tree analysis-after --repo . \
     --commit 94d3ecbb7e3a5891b08fb7405494458f5975305f --out out-after --label a1-after
# compare per recordId excluding the commitSha run-identity field — expect 0 diffs
```
