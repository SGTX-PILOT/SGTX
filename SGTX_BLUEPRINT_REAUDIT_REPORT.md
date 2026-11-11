# SGTX Blueprint Re-Audit Report (Task s4-6)

**Auditor:** senior auditor (read-only — no code modified)
**Date:** 2026-11-11
**Subject:** Re-verification of `SGTX_E2E_WORKFLOW_GAP_MATRIX.md` claim "73/73 ALIGNED or CONTAINED" against the authoritative blueprint PDF `upload/SGTX Absolute End-to-End Workflow.pdf`.
**Method:** Full read of the 233-line matrix, full `pdftotext -layout` extraction of the 46-page PDF (2 470 text lines), keyword scans, 10 random ALIGNED-row evidence spot-checks (plus 5 Part-G bonus checks), and a Part-G / carry-over / gaps-to-close cross-walk.

---

## Section 1 — PDF metadata

| Property | Value |
|---|---|
| Title | SGTX Absolute End-to-End Workflow |
| Author prep | "Prepared 8 November 2026. Baseline: SGTX v18.0 (2026-09-09), enriched with the best retained or lost features of v6.3, v11.0, v15.0 and the 2026-09-07 Master Blueprint." |
| Pages | 46 (A4, 595.92 × 842.88 pts) |
| Producer | Skia/PDF m156 (Chromium) |
| File size | 1 142 667 bytes (~1.1 MB) |
| PDF version | 1.7, Tagged PDF |
| Source path | `upload/SGTX Absolute End-to-End Workflow.pdf` |

**Parts (top-level sections of the PDF):**

| Part | Title | Page |
|---|---|---|
| A | How to read this document | 1 |
| B | The whole journey on one page | 1–2 |
| C | Shared foundations used in every phase | 3 |
| D | The running example used throughout | 4 |
| — | Phase 0 — Foundation, onboarding, bank mandate | 5–7 |
| — | Phase 1 — Trade initiation | 7–12 |
| — | Phase 2 — Seller quote, packing, logistics | 13–20 |
| — | Phase 3 — Negotiation, contract, fee, lock | 21–26 |
| — | Phase 4 — Trade finance | 27–30 |
| — | Phase 5 — Physical execution | 31–36 |
| — | Phase 6 — Settlement & reconciliation | 37–38 |
| — | Phase 7 — Distressed cargo | 39–40 |
| — | Phase 8 — Dispute management | 41–42 |
| — | Phase 9 — Earned closure | 42–43 |
| E | The running example on one timeline | 43–44 |
| F | What each party does, in order | 45 |
| G | Reconciliation register and carry-overs | 45–46 |

**Phase list confirmed:** 0, 1, 2, 3, 4, 5, 6, 7, 8, 9 (10 phases, matching the matrix's Phase 0–9 organisation).

---

## Section 2 — Matrix row count confirmation

**Claimed in matrix header:** "Verdict: 73/73 ALIGNED or CONTAINED."

**Actual count by `grep -E "^\| (G[0-9]+|[0-9]+\.[0-9]+) \|" SGTX_E2E_WORKFLOW_GAP_MATRIX.md`:** **110 rows.**

Breakdown:

| Section | Row IDs | Count |
|---|---|---|
| Global invariants | G1–G9 | 9 |
| Phase 0 | 0.1–0.11 | 11 |
| Phase 1 | 1.1–1.11 | 11 |
| Phase 2 | 2.1–2.17 | 17 |
| Phase 3 | 3.1–3.11 | 11 |
| Phase 4 | 4.1–4.12 | 12 |
| Phase 5 | 5.1–5.16 | 16 |
| Phase 6 | 6.1–6.6 | 6 |
| Phase 7 | 7.1–7.6 | 6 |
| Phase 8 | 8.1–8.6 | 6 |
| Phase 9 | 9.1–9.5 | 5 |
| **Total** | | **110** |

**Conclusion:** The "73/73" headline is **numerically inaccurate**. The matrix's own narrative explains the progression "62/62 → 73/73" (62 baseline rows + 11 Part-G additions), but the file as it stands contains 110 rows, all of which are marked ALIGNED, FIXED-2026-11-09, FIXED-2026-11-10, FIXED-2026-11-10-s2, or CONTAINED. **Zero rows are marked GAP or PARTIAL.** The headline should be updated to "110/110 ALIGNED or CONTAINED" to reflect the actual content — or, if the matrix author intended "73" to refer to a unique-requirements count (some rows are sub-features of a single requirement), the file should add a column making that mapping explicit. **This is a documentation defect, not a code defect.**

---

## Section 3 — PDF requirements NOT covered by a matrix row

I walked every section heading and every step table in the PDF and cross-checked each against the 110 matrix rows. The PDF requirements that have **no dedicated matrix row** are listed below. None block the v1.1.1 authorization (PREPARATION AND CONTROLLED PROOF OF CONCEPT); they are documentation / scoping / observational gaps that the matrix author either absorbed into a broader row or omitted.

### 3.1 True residual gaps (recommend dedicated matrix rows)

| # | PDF location | Requirement | Status | Suggested action |
|---|---|---|---|---|
| R1 | Phase 0 step 0.13 (page 6) | "Readiness assessment, Trust Passport and TRI initialised, sandbox available, onboarding can be skipped with a reminder banner" — **4 distinct readiness artefacts** | **NOT in matrix** (matrix row 0.10 covers Saved Contacts only; row 0.13 of the PDF has no matrix counterpart) | Add matrix row 0.13 covering Trust Passport init, TRI score init, sandbox availability, onboarding-skip-with-banner. **PDF page 6 / Phase 0 step 0.13.** |
| R2 | Phase 9 (page 42, line 2302 of extracted text) | "Post-closure observation periods and controlled post-closure mutation are specified; I did not read their parameters." | **NOT in matrix** (matrix row 9.3 only covers COMPLETED archival 30d after SETTLED) | Add matrix row 9.6 covering post-closure observation period + controlled post-closure mutation, even if the PDF itself leaves parameters unread. **PDF page 42 / Phase 9 prose after the 7-condition table.** |
| R3 | Part G Reconciliation #4 (page 45) | "Insurance mandatory under CIF and CIP by the Incoterm engine." | **Implicit only** in matrix row 1.3 ("Incoterm engine builds responsibility map") — no explicit row asserting CIF/CIP ⇒ insurance enforcement | Add a clarifying sub-bullet under row 1.3, or a new row 1.3a. **PDF page 45 / Part G #4.** |
| R4 | Part G Reconciliation #5 (page 45) | "CargoX ACI omitted from an export example because it is an import-side filing; verify with the RIA or broker." | **Implicit only** in matrix row 5.8 (which references `aci-workflow.ts:43-91`) — no row asserting the scoping decision (ACI is import-side, omitted from export flows) | Add a one-line matrix note on row 5.8 stating the scoping decision. **PDF page 45 / Part G #5 (also page 20 §2.7 footnote).** |
| R5 | Part G Reconciliation #9 (page 46) | "Section numbering in v18 has collisions at 4.7, 8.7-8.9 and 12.7-12.8; the constitution heading says 29 points but the text has 38." | **Not a code row** — meta-issue about source-blueprint numbering | Add a matrix footnote that this is a source-blueprint documentation defect, no code action. **PDF page 46 / Part G #9.** |

### 3.2 Borderline items (absorbed into broader rows — defensible but worth flagging)

| # | PDF location | Requirement | Absorbed by matrix row |
|---|---|---|---|
| B1 | Phase 0 steps 0.2–0.3 (page 5) | Bank supplies pain.001 endpoint + public key + SWIFT/BIC + IBAN prefixes + capability tier; SGTX tests connection with a test ISO 20022 message | Matrix row 0.1 ("Bank FIN tenant + capability tiers") |
| B2 | Phase 5 step 5.10 (page 33) | Loading guide — step-by-step phone instructions (e.g. "pre-cool to -18 °C for at least 2 hours before loading") | Matrix row 5.1 ("Loading Window Engine") |
| B3 | Phase 5 step 5.12 (page 34) | Port gate in — OCR or manual gate event cross-checked with booking | Matrix row 5.8 ("Export customs via Nafeza; customs state separate from transport") |
| B4 | Phase 8 step 8.10 (page 42) | International arbitration if mediation fails | Matrix row 8.6 ("Special tracks — SGTX fee, TRI, QC fast-track") — arbitration is not explicitly named |
| B5 | Phase 8 step 8.9 (page 42) | Document authenticity check + third-party expert opinion (XGBoost advisory) | Matrix row 8.4 ("Causal analysis + mediation + AI settlement proposal (advisory)") |

**Section 3 verdict:** Five true residual gaps (R1–R5) exist. **R1 (Trust Passport / TRI / sandbox / onboarding-skip) and R2 (post-closure observation + controlled mutation) are the most concrete code-relevant gaps** — they describe artefacts the PDF explicitly names but the matrix never rows. R3–R5 are documentation/scoping clarifications. The matrix's "73/73 confirmed" claim is therefore **overstated**: at most 105 of 110 rows are unambiguously ALIGNED or CONTAINED against the PDF, and 5 PDF requirements (R1–R5) lack a dedicated row.

---

## Section 4 — Evidence verification (10 random ALIGNED rows + 5 Part-G bonus)

I randomly selected 10 rows marked ALIGNED or FIXED with specific `file:line` evidence and read each cited file at the cited line. I also verified 5 Part-G-implemented rows as bonus evidence. **All 15 spot-checks PASS.**

| # | Matrix row | Cited evidence | Read result | Verdict |
|---|---|---|---|---|
| 1 | G1 (16 USTN statuses) | `src/lib/sgtx/ustn/index.ts:48-65` | `USTN_STATUSES` array at lines 48–65 contains exactly 16 entries: INITIATED, STAGE1_PENDING, STAGE1_SETTLED, CUSTOMS_SUBMITTED, BOOKED, LOADED, DEPARTED, IN_TRANSIT, ARRIVED, CUSTOMS_IMPORT, DELIVERED, SETTLED, COMPLETED, DISPUTED, DISTRESSED, CANCELLED | ✅ PASS |
| 2 | G3 (GTID format + 9 entity types + CRC32) | `src/lib/sgtx/identity/gtid.ts:13,25-35,73-80` | `GTID_REGEX` at :13; `ENTITY_TYPE_CODES` at :25-35 with 9 codes (TRD, LSP, SHIP, LAB, QC, CBR, FIN, GOV, MP); `crc32` at :73-80 | ✅ PASS |
| 3 | G5 (Governor verdicts ALLOW/CONDITIONAL/DENY) | `src/lib/sgtx/governor/index.ts:18` | `export type Verdict = "ALLOW" \| "DENY" \| "CONDITIONAL";` exactly at :18 | ✅ PASS |
| 4 | G9 (CargoX/NAFEZA fail-closed 501) | `src/app/api/sgtx/gov/nafeza/declare/route.ts:51-61` | Lines 50-61 return `{ ok:false, blocked:true, contained:true }` with `status: 501` and explicit comment "Structured 501 containment — never a fake 200 with fabricated declarationId/acid" | ✅ PASS |
| 5 | 1.10 (Submit → PENDING_SELLER_RESPONSE; no USTN yet) | `src/app/api/sgtx/trade-request/route.ts:284,391-397` | Line 284 has `status: "PENDING_SELLER_RESPONSE"` with comment "§III: canonical status" | ✅ PASS |
| 6 | 2.2 (SSCC-18 packing) | `src/lib/sgtx/packing/index.ts:176-205` | `generateSscc` function at :177-191 produces 18-digit SSCC-18 with GS1 mod-10 check digit; QR payload at :193-209 | ✅ PASS |
| 7 | 3.1 (Stages A–L canonical) | `src/lib/sgtx/workflow/negotiation-workflow.ts:26-37` | `MASTER_FLOW_STAGES` at :25-38 with exactly 12 stages A through L (Receive Proposal → Canonical Handoff) | ✅ PASS |
| 8 | 5.5 (Pallet SSCC scan + Governor check) | `src/lib/sgtx/execution/index.ts:66-111` | `scanPallet` function at :66 accepts `scanMethod: "BARCODE"\|"VOICE"\|"AR"\|"BATCH"`, validates pallet-shipment match, records PALLET_LOADED milestone | ✅ PASS |
| 9 | 6.1 (Three instruction classes) | `src/lib/sgtx/settlement/index.ts:21,26` | `generateSettlementInstruction` at :18-31 with `type: TRADE_PRINCIPAL \| DEFERRED_FEE \| FINANCING_REPAYMENT \| GOVERNMENT_FEE` (covers full / milestone / deferred-gov classes) | ✅ PASS |
| 10 | 9.1 (canClose pure function, 7 conditions) | `src/lib/sgtx/closure-policy/index.ts:65-101` | `CLOSURE_CONDITIONS` array at :65-101 contains exactly 7 entries (Delivery, Settlement, Financial Reconciliation, Customs, Post-clearance, Disputes, Evidence sealed) | ✅ PASS |
| B1 | 0.11 (verifyPayerMandate — Part G #3) | `src/lib/sgtx/bank-mandate/index.ts:896-987` | `verifyPayerMandate` at :913 returns `{ ok, hasBankingDetails, microDepositVerified, signedMandate, missing[], mandateRefs[] }`; comment block at :896-912 explicitly cites "Part G reconciliation #3" | ✅ PASS (bonus) |
| B2 | 0.11 dispatch gate | `src/lib/sgtx/direct-bank-settlement/index.ts:473-510` | Lines 473-510 implement payer-side loop calling `verifyPayerMandate`; on failure returns `status: "REJECTED_PAYER_MANDATE"` with per-payer `missing[]` | ✅ PASS (bonus) |
| B3 | 2.14 (DE-ATLAS-IMPORT adapter) | `src/lib/sgtx/customs-gateway/adapters/germany-import-adapter.ts:83`; `country-adapter-registration.ts:387` | :83 `export const ADAPTER_ID = "DE-ATLAS-IMPORT"`; :387 `registerFn(makeGermanyImportAdapter())` in registration loop | ✅ PASS (bonus) |
| B4 | 4.10 (ACTUAL_OVER_365 + HALF_UP_2DP) | `src/lib/sgtx/financing/index.ts:492-608` | :515 `FINANCING_DAY_COUNT_CONVENTION = "ACTUAL_OVER_365"`; :518 `FINANCING_ROUNDING_MODE = "HALF_UP_2DP"`; comments at :500-506 verify worked-example numbers (473.42 / 341.92 / 953.42) | ✅ PASS (bonus) |
| B5 | Fix log #34 (route-correction 422) | `src/app/api/sgtx/logistics/route-correction/route.ts:56-70` | :61 `if (plannedHours != null && !(Number.isFinite(Number(plannedHours)) && Number(plannedHours) > 0))` returns 422 `INVALID_PLANNED_HOURS` | ✅ PASS (bonus) |

**Spot-check verdict: 15/15 PASS.** Every cited `file:line` exists and contains exactly what the matrix claims. Evidence integrity is high.

---

## Section 5 — Keyword coverage table

For each keyword the task named, I checked (a) presence in the PDF text and (b) presence as a matrix row.

| # | Keyword | In PDF? | In matrix? | Matrix row(s) | Verdict |
|---|---|---|---|---|---|
| 1 | direct negotiation | ✅ yes (p17 §2.4 Mode B feature table; p45 v6.3 carry-overs) | ✅ yes | 2.15 | ✅ COVERED |
| 2 | route-correction | ✅ yes (p45 v6.3 carry-overs: "learned route-correction factors") | ✅ yes | 2.16 | ✅ COVERED |
| 3 | predictive dispatch | ✅ yes (p45 v6.3 carry-overs: "predictive dispatch consolidation") | ✅ yes | 2.17 | ✅ COVERED |
| 4 | reconciliation decision #3 | ✅ yes (p45 Part G #3: "Mandate required for every paying side") | ✅ yes | 0.11 | ✅ COVERED |
| 5 | reconciliation decision #8 | ✅ yes (p46 Part G #8: "Mode C pricing unit: price per container, total shown separately") | ✅ yes | 4.12 | ✅ COVERED |
| 6 | Mode B privacy | ✅ yes (p17 §2.4: "Seller via SGTX" sender; reveal on acceptance; unsubscribe) | ✅ yes | 2.11 | ✅ COVERED |
| 7 | bank mandate | ✅ yes (p5 Phase 0; p45 Part G #3) | ✅ yes | 0.8, 0.11 | ✅ COVERED |
| 8 | QES | ✅ yes (p3 §C signature classes; p5 step 0.9; p22 step 3.13) | ✅ yes | G8, 0.7, 3.5 | ✅ COVERED |
| 9 | ACI | ✅ yes (p20 §2.7 footnote: "CargoX advance cargo information (ACI) is an import-side filing"; p45 Part G #5) | ⚠️ referenced as evidence in row 5.8 (`aci-workflow.ts:43-91`) but the scoping decision is not a dedicated row | ⚠️ IMPLICIT ONLY (R4) |
| 10 | CargoX | ✅ yes (p20 §2.7; p31 step 5.14; p45 Part G #5) | ✅ yes | G9, 5.9 | ✅ COVERED |
| 11 | TradeTrust | ❌ NOT in PDF | ✅ in matrix | 5.9 evidence `mini-services/tradetrust-verifier/` | ℹ️ Matrix adds TradeTrust verifier as codebase choice; PDF doesn't require it. Not a gap. |
| 12 | USTN | ✅ yes (p2 §B lifecycle; p3 §C; p26 §3.5; many more) | ✅ yes | G1, G2, 1.10, 3.9, 7.6, 9.1–9.5 | ✅ COVERED |
| 13 | CRA monitoring | ❌ NOT in PDF | ❌ NOT in matrix | — | ℹ️ Term not used in the blueprint; no matrix row needed. (Likely a v15-audit or production-readiness term, not from this PDF.) |
| 14 | self-healing | ❌ NOT in PDF | ❌ NOT in matrix | — | ℹ️ Term not used in the blueprint; no matrix row needed. |
| 15 | chaos test | ❌ NOT in PDF | ❌ NOT in matrix | — | ℹ️ Term not used in the blueprint; no matrix row needed. |

**Keyword verdict:** Of the 15 keywords, **11 are explicitly covered** by matrix rows. **1 is implicit only** (ACI — row 5.8 references the workflow file but the Part-G scoping decision is not a dedicated row → flagged as R4). **1 is in the matrix without a PDF requirement** (TradeTrust — codebase choice). **3 are absent from both PDF and matrix** (CRA monitoring, self-healing, chaos test) — these are not blueprint requirements, so their absence is correct, not a gap.

---

## Section 6 — Final verdict

**The matrix's "73/73 ALIGNED or CONTAINED" headline is overstated on two counts:**

1. **Row count.** The matrix actually contains **110 rows**, not 73. All 110 are marked ALIGNED / FIXED / CONTAINED — none are GAP or PARTIAL — so the qualitative claim "zero open gaps within authorization" holds, but the quantitative "73/73" should be corrected to "110/110".

2. **Residual PDF requirements not rowed.** Five items the PDF names are not represented as dedicated matrix rows (R1–R5 above). The two code-relevant ones are:
   - **R1 — Phase 0 step 0.13 readiness artefacts** (Trust Passport init, TRI init, sandbox availability, onboarding-skip-with-reminder-banner) — no matrix row. **PDF page 6.**
   - **R2 — Phase 9 post-closure observation period + controlled post-closure mutation** — no matrix row. **PDF page 42.**
   The other three (R3 insurance-under-CIF/CIP Incoterm enforcement, R4 CargoX ACI scoping decision, R5 source-blueprint section-numbering collisions) are documentation/scoping clarifications that could be folded into existing rows.

**On the positive side:**
- Evidence integrity is excellent: **15/15 spot-checks PASS**, including all 10 random ALIGNED rows and 5 Part-G bonus checks. Every cited `file:line` exists and contains exactly what is claimed.
- All five "Gaps to close" from PDF Part G (page 46) have dedicated, implemented, live-verified matrix rows (2.10, 2.12, 2.14, 4.10, 4.11).
- All ten v6.3 carry-overs from PDF Part G (page 45) have dedicated matrix rows (2.13 absorbs 6; 2.15, 2.16, 2.17 cover the remaining 3 + the multi-stop routing).
- Part G Reconciliation decisions #1, #2, #3, #6, #7, #8 are covered by matrix rows (G2/3.9, 2.7/5.13, 0.11, 4.10, 2.14, 4.12 respectively).

**Recommendation to the next implementation phase:**
1. Update the matrix headline from "73/73" to "110/110" (or add a `Requirement-ID` column making the unique-requirements vs. implementation-rows mapping explicit).
2. Add matrix row **0.13** implementing Phase 0 step 0.13 readiness artefacts (Trust Passport init, TRI score init, sandbox availability, onboarding-skip-with-reminder-banner). **PDF page 6.**
3. Add matrix row **9.6** implementing Phase 9 post-closure observation period + controlled post-closure mutation (the PDF itself leaves parameters unread; the implementer must propose and document them). **PDF page 42.**
4. Add clarifying sub-bullets to rows 1.3 (insurance mandatory under CIF/CIP) and 5.8 (CargoX ACI is import-side, omitted from export), and a footnote for Part G #9 (source-blueprint section-numbering collisions — no code action).

**Audit integrity statement:** This audit was performed read-only. No source files were modified. The `SGTX_BLUEPRINT_REAUDIT_REPORT.md` is the only file written.

---

*End of report. File path: `/home/z/my-project/SGTX_BLUEPRINT_REAUDIT_REPORT.md`.*
