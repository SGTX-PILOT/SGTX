# SGTX P0.6.1 — Stage 0 Reconciliation Closure (R-01 … R-05) — Revision 1

**Status: Preparation and controlled proof of concept; not production-authorized.**
**Revision:** 1 (P0.6.1 — COO executive gate corrections), 2026-12-11.
**Supersedes:** `docs/security/P0-6/SGTX_P0-6_STAGE0_RECONCILIATION.md` @ `e8719ce8`
(preserved unmodified as historical evidence; no historical result, hash, or
record was rewritten).

## Change log (Revision 1)

| Item | P0.6 wording | Revision 1 correction |
|---|---|---|
| R-02 disposition | "either (a) double-counted exactly 4 pairs … or (b) included 4 pairs outside the 596 population" | Withdrawn. The historical partition produces a **net difference of four**; exact member-level duplication or misassignment **cannot be established** without the lost original membership lists. No claim of exactly four identifiable members. |
| R-02 header | "TOTAL RESOLVED / PARTITION MEMBERSHIP UNKNOWN" | "TOTAL RECONCILED; HISTORICAL PARTITION NET DIFFERENCE = 4; PARTITION MEMBERSHIP UNKNOWN" |
| R-05 header | "RESOLVED (4 of 5) / 1 DEFINITION UNKNOWN" | "PARTIALLY RECONCILED" |
| R-05 / 548 | "Most probable explanation: the v1 report mixed counting units (pairs vs files) or populations" | Withdrawn as a claimed explanation. The 548 ↔ distinct-file-count numerical match is an **observation only**, NOT proof of the historical definition. The original meaning of 548 remains UNKNOWN. |
| R-05 / 33-21 | "v1 rule UNKNOWN; v2 authoritative counts" | Retained with clarified semantics: v2 counts (13/1) are authoritative **current-state** counts under the documented v2 rule; they are NOT a reproduction of the v1 rule. |
| R-01, R-03, R-04 | — | Carried forward unchanged. |

---

**Analyzer:** Stage 0 v2.1.0 (rebuilt; v1.x evidence was never committed)
**Pinned commit:** `c3744b86bec594c3eb4fd94846db40350fc8d383` (PR #8 head / remediation base)
**Comparison baseline:** `354439ed4289deff016e1d242daf533d7b818497` (`main`)
**Evidence:** `evidence/stage0/v2/c3744b86/` and `evidence/stage0/v2/main-354439ed/`
**Determinism:** two independent runs at the pinned commit produced byte-identical canonical output (all six files; SHA-256 in `DETERMINISM-PROOF.txt` and in each `run-manifest.json`).

---

## R-01 — Route-file count (1,968 vs 1,967) — **RESOLVED** *(unchanged in this revision)*

**Finding.** Both figures are correct at the same pinned commit; they use different discovery rules.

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

- All 1,968 route files are `.ts` (no extension variance); none exist outside `src/app/api`; `src/proxy.ts` is the middleware (Next.js 16 proxy convention), counted separately, not as a route.
- Commit context: `main` (354439ed) has **1,972** route files; Phase 1 (PR #8) deleted the four `src/app/api/sgtx/onboarding/*` route files → 1,972 − 4 = 1,968.
- **Framework-inferred method count:** 1,146 (HEAD inferred from GET; OPTIONS never inferred).
- Full file inventory with per-file blob SHAs: `evidence/stage0/v2/c3744b86/inventories.json`.

---

## R-02 — Unauthorized-mutation arithmetic (596 vs 334+260+6=600) — **TOTAL RECONCILED; HISTORICAL PARTITION NET DIFFERENCE = 4; PARTITION MEMBERSHIP UNKNOWN** *(revised)*

**Reproducing 596.** With the v2.1.0 faithful middleware port, the population
"mutating route/method pairs with no verified authorization evidence" — PUBLIC
pairs with no route-level auth gate **plus** JWT-protected pairs with no
route-level authorization gate — equals:

| Commit | PUBLIC no-signal | PUBLIC header-identity | JWT no-route-gate | **Total** |
|---|---|---|---|---|
| `main` (354439ed) | 192 | 6 | 398 | **596** |
| `c3744b86` | 188 | 6 | 397 | **591** |

**596 is reproduced exactly at `main`** as 192 + 6 + 398 (disjoint categories,
byte-identical across reruns; membership in
`evidence/stage0/v2/main-354439ed/populations.json` → `P2_unauthorizedMutationPairs`).

**The four-pair discrepancy — revised disposition (P0.6.1).** The historical
partition 334 + 260 + 6 sums to **600** against a reproduced total of **596**.
The historical partition therefore produces a **net difference of four**
(600 − 596 = 4). **Exact member-level duplication or misassignment cannot be
established** in the absence of the original membership lists (the v1 category
definitions were never committed — see R-03).

This revision explicitly does **not** claim:
- that exactly four identifiable members exist;
- that any specific pair was double-counted or misassigned;
- any reclassification performed to make the historical arithmetic fit (per the mandate, none was).

The P0.6 wording — "arithmetic alone proves that the historical three-way partition
either (a) double-counted exactly 4 pairs that were members of two categories
simultaneously, or (b) included 4 pairs outside the 596 population" — is **withdrawn**:
it asserted a member-level determination that the surviving evidence does not
support. The v2.1.0 variant sweep (signal profile 544/42/10 at `main`; method split
POST 139 / non-POST 457; PUBLIC 198 / JWT 398 — none reproduces 334/260) remains
documented; it establishes only that the historical partition is not reproducible
under any tested v2 rule, **not** which members were misassigned.

**Disposition.**
- The **total** (596) is reconciled with exact membership (above).
- The historical partition's **net difference of four** is recorded as **UNRECONCILED at member level**;
  closing it would require the original v1 membership lists or an authorized
  re-audit under the v1 definitions — neither exists.
- The authoritative current partition (at the pinned remediation commit `c3744b86`)
  is **591 = 188 + 6 + 397**, full membership in `evidence/stage0/v2/c3744b86/populations.json`.

---

## R-03 — Historical population membership (seven populations) — **RESOLVED (structural)** *(unchanged in this revision)*

**Confirmed fact:** the remediation branch `remediation/p0-5-controlled-v1`
remained based on `c3744b86` — **no Stage 0 v1.x analyzer, records, or membership
lists were ever committed anywhere in the repository** (verified by branch
inspection and absence in the tree). Six of seven historical membership lists are
therefore unavailable as originally computed. The four-way classification, per population:

| # | Historical figure | Historically evidenced membership | Source-reconstructed (v2.1.0) | Inferred | Unresolved |
|---|---|---|---|---|---|
| 1 | 1,968 / 1,967 route files | — | 1,968 (Rule B) / 1,967 (Rule A), full inventory w/ blob SHAs | none | none |
| 2 | 596 unauthorized mutation pairs | — | 596 @main = 192+6+398 (disjoint, full membership) | — | the 334/260/6 partition membership |
| 3 | 739 unique financial-risk pairs | — | CORE 394 / BROAD 494 / IMPORT 508 (full ledgers) | — | the v1 perimeter definition and its 739 members |
| 4 | 1,001 / 1,051 Governor claims | 1,001 (source comment, `require-governor.ts` "This affected 1,001 routes that call requireGovernor()") | 1,001 = require-governor **importers** at 2026-10-28→11-01 commits; 1,051 = any-governor-lib **importers** at `main` | — | none (both duals pinned) |
| 5 | 542 / 548 direct gate callers | — | 542 = gate-**calling** route files at `c3744b86` (exact); **548 = no gate-caller count exists at any sampled commit** (532–546 across Oct–Dec history) | 548 exactly equals the distinct-file count of the 591-pair unauthorized population at `c3744b86` — **recorded as an observation only; not proof of the v1 definition (see R-05)** | the original meaning of 548 (UNKNOWN) |
| 6 | 33 local-assertion routes | — | 13 under the v2 rule (verdict-literal + state-write, no gate call) — full list in R-05 | — | the v1 rule (variant sweep: 14/16/20/52/11 — none = 33) |
| 7 | 21 financial local-assertion routes | — | 1 (finCore) / 3 (finBroad) under the v2 rule | — | the v1 rule and its 21 members |

**Principle applied:** no historical reproduction is claimed where original
evidence is unavailable. All current figures are recomputed from committed,
deterministic records.

---

## R-04 — Unique union of 739 (614 mutating + 125 remaining) — **NOT REPRODUCIBLE → UNKNOWN; AUTHORITATIVE LEDGER DELIVERED** *(unchanged in this revision)*

The v1 financial-perimeter definition was never committed. A twelve-variant sweep
at both commits (template perimeters CORE and BROAD; import-graph perimeter;
unions with webhook/cron/trade/orders/quote families) yields no population of 739
pairs with 614 mutating. Closest variants: 704/512 (CORE∪IMPORT∪trade), 692/507,
668/477, 623/473.

**Disposition:** the 739/614/125 membership is **UNKNOWN** and is not reconstructed
by guesswork. The authoritative financial ledger, computed from actual detailed
records (full membership in `evidence/stage0/v2/c3744b86/populations.json` → `P3_financialPerimeter`):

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

## R-05 — Governor arithmetic — **PARTIALLY RECONCILED** *(revised)*

### 1,001 vs 1,051 "Governor claims" — RECONCILED (reproducible definitions preserved)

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

### 542 vs 548 "direct gate callers" — PARTIALLY RECONCILED

| Figure | Exact reproduction | Definition |
|---|---|---|
| **542** | **exact** at `c3744b86` (and at every Phase 1 commit after the first) | route files **calling** `requireGovernor(` (535) or `governorDecide(` (7), disjoint union — reproducible definition preserved |
| **548** | **no gate-caller count equals 548 at any sampled commit** (sweeps: 532 on Oct 28 → 537/541/543/546 (Nov) → 545 (Dec 1–3) → 542 (PR head onward)) | **UNKNOWN as a gate-caller figure.** The original meaning of 548 remains UNKNOWN. |

**Observation, not proof (P0.6.1 correction):** an exact numerical match exists
between 548 and the **distinct route files** spanned by the 591-pair
unauthorized-mutation population at `c3744b86`. This numerical match is recorded
as an **observation only**. It is **not** treated as proof of the historical
definition of 548, and no claim is made that the v1 report mixed counting units
or populations. The P0.6 "most probable explanation" inference is withdrawn;
any explanation of the v1 548 remains an unverified hypothesis until original
evidence surfaces. This correction does not retroactively alter any committed
figure; all evidence and hashes are retained.

### 33 local-assertion routes / 21 financial — NOT RECONCILED (historical rule UNKNOWN)

The v1 rule and its membership remain **UNKNOWN**; the variant sweep (none equals
33/21; all identical at both commits: 14 / 16 / 20 / 52 / 11; response-claim
strings 11) stands. Under the documented **v2 rule** (verdict-literal **and** a
state-writing call, **and** no gate call in the same file): **13 route files** at
both commits, **1** in the financial CORE perimeter (3 in BROAD). These v2 counts
are authoritative **current-state** counts under the v2 rule; they are **not** a
reproduction of the v1 rule and must not be presented as such. Full list (all 13):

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

### R-05 overall status

**PARTIALLY RECONCILED.** Reproducible definitions are preserved for 1,001,
1,051 and 542 (all exact). The original meaning of 548 and the historical 33/21
rule remain explicitly UNKNOWN. Numerical matches between a figure and a
different population are observations only and are never treated as proof of a
historical definition. No closure claim is made.

### New finding produced by this reconciliation (feeds WI-1) — unchanged

**470 route files at `c3744b86` import `requireGovernor` but never call it**
(1,005 importers − 535 callers). These dead security imports create an appearance
of Governor enforcement ("Governor-washing") with none of its substance. Full list
derivable from `evidence/stage0/v2/c3744b86/` (importers minus `P5_governor.routeFiles.requireGovernor`).

---

## Cron matrix reconciliation (WI-4 input) — **EXACT MATCH with Stage 0 figures** *(unchanged; DP-8 record adds per-route detail)*

15 vercel.json entries; per-entry classification (full matrix in
`evidence/stage0/v2/c3744b86/cron-matrix.json`):

- **5 authentication mismatches** (middleware class JWT_PROTECTED for the cron GET — Vercel cron sends no JWT, so the job can never authenticate):
  `/api/sgtx/brain-os/learn`, `/api/sgtx/codex-pesticides/sync`, `/api/sgtx/eu-pesticides/sync`, `/api/sgtx/regional-pesticides/sync`, `/api/sgtx/nowlun/sync`.
- **4 method mismatches** (route exports no GET; Vercel cron issues GET → 405, job never runs): `/api/sgtx/brain/cron`, `/api/sgtx/nowlun/sync`, `/api/sgtx/sandbox/reset`, `/api/sgtx/tri/cron`.
- `/api/sgtx/nowlun/sync` is in both sets (double mismatch).
- 10 entries are correctly CRON_SECRET-gated (7 via `CRON_ROUTES`, 3 via the `/cron` suffix rule); `CRON_ROUTES` additionally lists `/api/sgtx/payment/deferred/cron`, which has no vercel.json entry.

---

## Acceptance requirements — compliance statement (Revision 1)

- Reconciliation report: this document (human-readable, Revision 1) + machine-readable evidence records under `evidence/stage0/v2/` (committed at `e8719ce8`; preserved unmodified).
- Analyzer run twice, byte-identical canonical output: **PROVEN** (`DETERMINISM-PROOF.txt`; digests embedded in each `run-manifest.json`).
- Discrepancies unresolvable from evidence are marked **UNKNOWN** with reasons (R-02 partition membership; R-04 perimeter membership; R-05 the original meaning of 548 and the 33/21 rule).
- **No historical record was fabricated or silently "corrected".** Revision 1 changes
  wording and status classification only; every P0.6 figure, hash, and evidence
  record is retained. Withdrawn inferences are explicitly listed above rather than
  rewritten in place.
