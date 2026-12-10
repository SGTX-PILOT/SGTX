# SGTX P0.6 — Stage 0 Reconciliation Closure (R-01 … R-05)

**Status: Preparation and controlled proof of concept; not production-authorized.**
**Analyzer:** Stage 0 v2.1.0 (rebuilt; v1.x evidence was never committed)
**Pinned commit:** `c3744b86bec594c3eb4fd94846db40350fc8d383` (PR #8 head / remediation starting commit)
**Comparison baseline:** `354439ed4289deff016e1d242daf533d7b818497` (`main`)
**Evidence:** `evidence/stage0/v2/c3744b86/` and `evidence/stage0/v2/main-354439ed/`
**Determinism:** two independent runs at the pinned commit produced byte-identical
canonical output (all six files; SHA-256 in `DETERMINISM-PROOF.txt` and in each
`run-manifest.json`).

---

## R-01 — Route-file count (1,968 vs 1,967) — **RESOLVED**

**Finding.** Both figures are correct at the same pinned commit; they use
different discovery rules.

| Rule | Definition | Count at `c3744b86` |
|---|---|---|
| A | `src/app/api/<one-or-more segments>/route.*` (root `/api` handler excluded) | **1,967** |
| B | `src/app/api/**/route.*` including the root handler (canonical) | **1,968** |

**The exact additional file:** `src/app/api/route.ts`
— git blob `0277710b3e8ce8861be944e9d69f62481dc57471` (mode `100755`).
Content: a single `GET` returning `{"message":"Hello, world!"}` — a static,
unauthenticated, non-mutating handler at `/api`.

**Reproduction (deterministic):**

```bash
git ls-tree -r c3744b86 --name-only | grep -cE '^src/app/api/.+/route\.ts$'   # 1967 (Rule A)
git ls-tree -r c3744b86 --name-only | grep -cE '^src/app/api/(.+/)?route\.ts$'# 1968 (Rule B)
```

- All 1,968 route files are `.ts` (no extension variance); none exist outside
  `src/app/api`; `src/proxy.ts` is the middleware (Next.js 16 proxy convention),
  counted separately, not as a route.
- Commit context: `main` (354439ed) has **1,972** route files; Phase 1 (PR #8)
  deleted the four `src/app/api/sgtx/onboarding/*` route files
  (`route.ts`, `search-registry`, `state`, `verify-registry`) → 1,972 − 4 = 1,968.
- **Framework-inferred method count:** 1,146 (HEAD inferred from GET; OPTIONS
  never inferred — App Router does not auto-answer preflight).
- Full file inventory with per-file blob SHAs: `evidence/stage0/v2/c3744b86/inventories.json`.

**Correction to the Stage 0 record:** the Stage 0 report should state its
discovery rule explicitly. Its 1,968 = Rule B. No file was added or lost; the
earlier 1,967 inspection used Rule A.

---

## R-02 — Unauthorized-mutation arithmetic (596 vs 334+260+6=600) — **TOTAL RESOLVED / PARTITION MEMBERSHIP UNKNOWN**

**Reproducing 596.** With the v2.1.0 faithful middleware port, the population
"mutating route/method pairs with no verified authorization evidence" —
PUBLIC pairs with no route-level auth gate **plus** JWT-protected pairs with no
route-level authorization gate — equals:

| Commit | PUBLIC no-signal | PUBLIC header-identity | JWT no-route-gate | **Total** |
|---|---|---|---|---|
| `main` (354439ed) | 192 | 6 | 398 | **596** |
| `c3744b86` | 188 | 6 | 397 | **591** |

**596 is reproduced exactly at `main`** as 192 + 6 + 398 (disjoint categories,
byte-identical across reruns; membership in
`evidence/stage0/v2/main-354439ed/populations.json` → `P2_unauthorizedMutationPairs`).

**The four-pair discrepancy.** The historical partition 334 + 260 + 6 sums to
**600 ≠ 596**. Arithmetic alone proves that the historical three-way partition
either (a) double-counted exactly 4 pairs that were members of two categories
simultaneously, or (b) included 4 pairs outside the 596 population. The v1.x
category definitions were never committed (see R-03), and no category
definition tested in the v2.1.0 variant sweep (signal profile: 544 no-signal /
42 header-only / 10 body-only at `main`; method split POST 139 / non-POST 457;
PUBLIC 198 / JWT 398) reproduces 334/260.

**Disposition.**
- The **total** (596) is now reconciled with exact membership (above).
- The **exact membership of the 4-pair discrepancy is UNKNOWN** — the v1
  category definitions do not survive. No reclassification was performed to
  make the historical arithmetic fit (per the mandate).
- The authoritative current partition (at the pinned remediation commit
  `c3744b86`) is **591 = 188 + 6 + 397**, full membership in
  `evidence/stage0/v2/c3744b86/populations.json`.

---

## R-03 — Historical population membership (seven populations) — **RESOLVED (structural)**

**Confirmed fact:** the remediation branch `remediation/p0-5-controlled-v1`
remained at exactly `c3744b86` — **no Stage 0 v1.x analyzer, records, or
membership lists were ever committed anywhere in the repository** (verified by
branch inspection and absence in the tree). Six of seven historical membership
lists are therefore unavailable as originally computed. The four-way
classification, per population:

| # | Historical figure | Historically evidenced membership | Source-reconstructed (v2.1.0) | Inferred | Unresolved |
|---|---|---|---|---|---|
| 1 | 1,968 / 1,967 route files | — | 1,968 (Rule B) / 1,967 (Rule A), full inventory w/ blob SHAs | none | none |
| 2 | 596 unauthorized mutation pairs | — | 596 @main = 192+6+398 (disjoint, full membership) | — | the 334/260/6 partition membership |
| 3 | 739 unique financial-risk pairs | — | CORE 394 / BROAD 494 / IMPORT 508 (full ledgers) | — | the v1 perimeter definition and its 739 members |
| 4 | 1,001 / 1,051 Governor claims | 1,001 (source comment, `require-governor.ts` "This affected 1,001 routes that call requireGovernor()") | 1,001 = require-governor **importers** at 2026-10-28→11-01 commits; 1,051 = any-governor-lib **importers** at `main`/first Phase 1 commit | — | none (both duals pinned) |
| 5 | 542 / 548 direct gate callers | — | 542 = gate-**calling** route files at `c3744b86` (exact); 548 = **no** gate-caller count exists at any sampled commit (532–546 across Oct–Dec history) | 548 exactly equals the distinct-file count of the 591-pair unauthorized population at `c3744b86` | which of the two 548 explanations is the v1 intent |
| 6 | 33 local-assertion routes | — | 13 under the v2 rule (verdict-literal + state-write, no gate call) — full list below | — | the v1 rule (variant sweep: 14/16/20/52/11 — none = 33) |
| 7 | 21 financial local-assertion routes | — | 1 (finCore) / 3 (finBroad) under the v2 rule | — | the v1 rule and its 21 members |

**Principle applied:** no historical reproduction is claimed where original
evidence is unavailable. All current figures are recomputed from committed,
deterministic records.

---

## R-04 — Unique union of 739 (614 mutating + 125 remaining) — **NOT REPRODUCIBLE → UNKNOWN; AUTHORITATIVE LEDGER DELIVERED**

The v1 financial-perimeter definition was never committed. A twelve-variant
sweep at both commits (template perimeters CORE and BROAD; import-graph
perimeter; unions with webhook/cron/trade/orders/quote families) yields no
population of 739 pairs with 614 mutating. Closest variants: 704/512
(CORE∪IMPORT∪trade), 692/507, 668/477, 623/473.

**Disposition:** the 739/614/125 membership is **UNKNOWN** and is not
reconstructed by guesswork. The authoritative financial ledger, computed from
actual detailed records (full membership in
`evidence/stage0/v2/c3744b86/populations.json` → `P3_financialPerimeter`):

| Perimeter (documented rule) | Pairs | Mutating | Non-mutating (resolved) | Mutation UNKNOWN |
|---|---|---|---|---|
| **CORE** — `/api/sgtx/{finance,financing,payment,payments,settlement,fees,feelock,bank}` ∪ `/api/v1/{finance,financing,payment,settlement}` | **394** | **258** (81 CONFIRMED / 177 HEURISTIC) | 21 | 115 |
| **BROAD** — CORE + banks, bank-mandate, credit-agreement/insurance, collateral, invoice, early-pay, deferred-payments, demurrage, milestone-payments, mutual-ustn, ustn, trade-finance, back-to-back-lc, bpo, lc-matching, qc-hold-payments, financial, financing-auction, payment-evidence/-manifest/-guarantee, gov/cbe, fee | **494** | **315** | 86 | 93 |
| **IMPORT** — pairs whose traced imports touch financial libraries (payment/settlement/fee/bank/financ/invoice/collateral/custody/escrow/ustn/… regex) | **508** | **473** | — | — |

Every total above is computed from `records.jsonl` at analysis time and
cross-checked by the summary invariants (`summary.json → invariants`, all true).
All unresolved (UNKNOWN-mutation) members are individually listed with their
unresolved-import reasons in `records.jsonl`.

---

## R-05 — Governor arithmetic — **RESOLVED (4 of 5) / 1 DEFINITION UNKNOWN**

### 1,001 vs 1,051 "Governor claims"

| Figure | Exact reproduction | Commit | Definition |
|---|---|---|---|
| **1,001** | **exact** | 2026-10-28 (`181d3112`, `01d10b28`) → 2026-11-01 (`4f41df28`) | route files **importing** `@/lib/sgtx/governor/require-governor` |
| **1,051** | **exact** | `main` (354439ed) = first Phase 1 commit `743818c8` | route files importing **any** governor library |

Both duals are **import-surface counts at different commits with different
scopes**. The `1,001` figure is the number quoted (as "routes that call
requireGovernor()") in the CERT-34 fix comment inside
`src/lib/sgtx/governor/require-governor.ts` — written in that era, conflating
import with call. Actual callers then and now are far fewer (see below). At the
pinned commit `c3744b86`: require-governor importers = **1,005**; any-governor
importers = **1,048** (the Phase 1 onboarding deletions removed 3).

### 542 vs 548 "direct gate callers"

| Figure | Exact reproduction | Definition |
|---|---|---|
| **542** | **exact** at `c3744b86` (and at every Phase 1 commit after the first) | route files **calling** `requireGovernor(` (535) or `governorDecide(` (7), disjoint union |
| **548** | **no gate-caller count equals 548 at any sampled commit** (sweeps: 532 on Oct 28 → 537/541/543/546 (Nov) → 545 (Dec 1–3) → 542 (PR head onward)) | **UNKNOWN as a gate-caller figure.** Exact match exists for a different population: 548 = **distinct route files** spanned by the 591-pair unauthorized-mutation population at `c3744b86` |

Most probable explanation: the v1 report mixed counting units (pairs vs files)
or populations when quoting 548. This is documented, not silently corrected.

### 33 local-assertion routes / 21 financial — **v1 rule UNKNOWN; v2 authoritative counts**

v2 rule (verdict-literal **and** a state-writing call, **and** no gate call in
the same file): **13 route files** at both commits, **1** in the financial CORE
perimeter (3 in BROAD). Full list (all 13):

```
src/app/api/sgtx/auth/legal-recovery/[id]/route.ts
src/app/api/sgtx/auth/legal-recovery/route.ts
src/app/api/sgtx/platform/break-glass/activate/route.ts
src/app/api/v1/contract/sign/route.ts
src/app/api/v1/dispute/file/route.ts
src/app/api/v1/distressed/declare/route.ts
src/app/api/v1/governor/decision/route.ts
src/app/api/v1/identity/gtid/generate/route.ts
src/app/api/v1/identity/ustn/generate/route.ts
src/app/api/v1/packing/[id]/lock/route.ts
src/app/api/v1/settlement/confirm/route.ts        ← the WI-5 primary finding
src/app/api/v1/shipment/milestone/route.ts
src/app/api/v1/trade/request/submit/route.ts
```

Variant sweep (none equals 33/21; all identical at both commits):
governorDecision-writers − gate callers = 14 (finCore 1); + verdict-literal = 16;
all local Governor evidence − gate callers = 20 (finCore 4 / finBroad 6);
Governor-claim-referencing route files = 54 (52 after removing gate callers);
response-claim strings (`governor_verdict`/`governor_gate`) = 11.

### New finding produced by this reconciliation (feeds WI-1)

**470 route files at `c3744b86` import `requireGovernor` but never call it**
(1,005 importers − 535 callers). These dead security imports create an
appearance of Governor enforcement ("Governor-washing") with none of its
substance. Full list derivable from
`evidence/stage0/v2/c3744b86/` (importers minus `P5_governor.routeFiles.requireGovernor`).

---

## Cron matrix reconciliation (WI-4 input) — **EXACT MATCH with Stage 0 figures**

15 vercel.json entries; per-entry classification (full matrix in
`evidence/stage0/v2/c3744b86/cron-matrix.json`):

- **5 authentication mismatches** (middleware class JWT_PROTECTED for the cron
  GET — Vercel cron sends no JWT, so the job can never authenticate):
  `/api/sgtx/brain-os/learn`, `/api/sgtx/codex-pesticides/sync`,
  `/api/sgtx/eu-pesticides/sync`, `/api/sgtx/regional-pesticides/sync`,
  `/api/sgtx/nowlun/sync`.
- **4 method mismatches** (route exports no GET; Vercel cron issues GET → 405,
  job never runs): `/api/sgtx/brain/cron`, `/api/sgtx/nowlun/sync`,
  `/api/sgtx/sandbox/reset`, `/api/sgtx/tri/cron`.
- `/api/sgtx/nowlun/sync` is in both sets (double mismatch).
- 10 entries are correctly CRON_SECRET-gated (7 via `CRON_ROUTES`, 3 via the
  `/cron` suffix rule); `CRON_ROUTES` additionally lists
  `/api/sgtx/payment/deferred/cron`, which has no vercel.json entry.

---

## Acceptance requirements — compliance statement

- Reconciliation report: this document (human-readable) + machine-readable
  evidence records updated under `evidence/stage0/v2/` (committed to
  `remediation/p0-5-controlled-v1`).
- Analyzer run twice, byte-identical canonical output: **PROVEN**
  (`DETERMINISM-PROOF.txt`; digests also embedded in each `run-manifest.json`).
- Discrepancies unresolvable from evidence are marked **UNKNOWN** with reasons
  (R-02 partition membership; R-04 perimeter membership; R-05 the 548
  definition and the 33/21 rule). No historical record was fabricated or
  silently "corrected".
