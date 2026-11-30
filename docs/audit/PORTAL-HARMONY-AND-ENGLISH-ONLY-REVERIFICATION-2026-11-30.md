# SGTX 12-Portal Harmony Re-Verification & English-Only Language Policy

**Date:** 2026-11-30 · **Scope:** 12-portal harmony (fresh full sweep) · English-only policy enforcement · live re-probe of every CRITICAL/HIGH audit gap · all-shipping-modes Simple Mode regression · browser golden-path verification · **Verdict: ALL GREEN — 181/181 + 200/200 + 13/13, 0 open critical/high gaps, 0 CJK characters in source or rendered UI**

---

## 1. Executive summary

| Verification | Result | Evidence |
|---|---|---|
| 12-portal registry completeness | **12/12 — none missing** | `src/lib/sgtx/portal-config.ts` (single canonical registry; health API reports `portals: 12`) |
| 12-portal harmony sweep (login → pages → APIs → cross-portal trade visibility → IDOR controls) | **181/181 passed** | `scripts/portal-harmony-sweep.ts` (committed, repeatable) |
| All-shipping-modes Simple Mode E2E | **200/200 passed** | `scripts/simple-mode-e2e-modes.ts` (OCEAN, AIR, TRUCK, RAIL, RORO, MULTIMODAL × 10 steps + negative gates + fallbacks) |
| October audit CRITICAL/HIGH gaps live re-probe | **13/13 verified fixed** | `scripts/audit-gap-reprobe.ts` (committed, repeatable) |
| English-only policy (no Chinese anywhere) | **0 CJK characters** in `src/**` and in every rendered page/API payload | i18n zh locale removed; 11 mixed-language files fixed; regex sweep clean |
| TypeScript + ESLint | **0 errors** | `tsc --noEmit` exit 0; `bun run lint` clean |
| Browser golden path | **Verified live** | demo-login → workspace → Simple Mode start → invoice + packing list upload → auto-advance to step 3; zero page errors |

---

## 2. All 12 portals working in harmony — verified fresh

For every portal the sweep mints a real demo-session JWT (Bearer + CSRF + `sgtx-session` cookie) and verifies:

1. **demo-login** succeeds for the portal's demo tenant (12/12).
2. **JWT claims** match the registry exactly — claim `role` = registry `roleCode`, claim `tenantGtid` = registry tenant (12/12).
3. **Pages render** for the session: `/`, `/home`, `/portal?portal_id=X`, `/trades`, `/operations`, `/login` — all 200, all without CJK (72/72).
4. **Core APIs answer** scoped to the portal's own tenant: inbox, notifications, smart-inbox, dashboard, simple-mode list (60/60).
5. **API payloads contain no CJK** (12/12).
6. **Cross-portal harmony** — one trade read simultaneously by exporter (200), importer (200), regulator (200); broker and LSP receive **403 when not assigned** (the tenant-isolation IDOR control working as designed — Fix 1 holding).
7. **Public pages** (`/`, `/login`, `/join`, `/landing`) render without CJK.

| # | Portal | Role code | JWT↔Registry | Pages | APIs | CJK-free |
|---|--------|-----------|:---:|:---:|:---:|:---:|
| 1 | trader-buyer | TRADER_BUYER | ✓ | 6/6 | 5/5 | ✓ |
| 2 | trader-seller | TRADER_SELLER | ✓ | 6/6 | 5/5 | ✓ |
| 3 | lsp | LSP | ✓ | 6/6 | 5/5 | ✓ |
| 4 | ship | CARRIER | ✓ | 6/6 | 5/5 | ✓ |
| 5 | lab | LAB | ✓ | 6/6 | 5/5 | ✓ |
| 6 | qc | QC | ✓ | 6/6 | 5/5 | ✓ |
| 7 | cbr | CUSTOMS_BROKER | ✓ | 6/6 | 5/5 | ✓ |
| 8 | bank | BANK | ✓ | 6/6 | 5/5 | ✓ |
| 9 | pfi | PRIVATE_FINANCIER | ✓ | 6/6 | 5/5 | ✓ |
| 10 | gov | REGULATOR | ✓ | 6/6 | 5/5 | ✓ |
| 11 | admin | PLATFORM_ADMIN | ✓ | 6/6 | 5/5 | ✓ |
| 12 | marketplace-partner | MARKETPLACE_PARTNER | ✓ | 6/6 | 5/5 | ✓ |

Browser evidence: the login page lists all 12 demo-portal buttons; clicking *Trader · Seller* logs into the Strawberry Export Co. workspace (Smart Inbox 42 items, zero page errors).

---

## 3. English-only policy — root-cause sweep and fix

**Policy:** English is the platform's working language; no Chinese (CJK) text anywhere.

### 3.1 zh locale removed from the i18n system

- `src/lib/i18n/dictionary.ts` — `Locale` type now `"en" | "ar" | "fr"`; the zh dictionary block (~22 keys) deleted; `LOCALE_LABELS`/`LOCALE_ORDER` updated.
- `src/lib/cockpit/i18n.ts` — `CockpitLocale` now `"en" | "ar" | "fr"`; the zh dictionary block (~130 lines) deleted.
- `src/components/sgtx/SgtxLanding.tsx` — language selector trimmed from 11 options (7 of which silently fell back to English — misleading) to the 3 actually-supported locales: English, العربية, Français.
- `src/lib/sgtx/voice/index.ts` + `transcribe/route.ts` — `"zh"` removed from `SupportedLanguage`.
- Safe migration: `useLocale()` validates stored locale against `LOCALE_ORDER` and falls back to English, so any user with a stored `zh` locale silently reverts to English.

### 3.2 Mixed-language bugs (Chinese embedded in English strings) — 11 files fixed

| File | Before → After |
|---|---|
| `src/app/_components/pro/pro-glossary.ts` | "The逆向 path" → "The reverse path" |
| `src/lib/sgtx/payments/finance-approval-matrix.ts` | "Customs Declaration (单一窗口)" → "(Single Window)" |
| `src/lib/sgtx/landing/pfi-workflow-data.ts` | "规模" → "scale" |
| `src/lib/sgtx/landing/portal-qc-data.ts` | "不影响内容" → "contents unaffected" |
| `src/lib/sgtx/landing/qc-workflow-data.ts` | "不影响 quality" → "quality unaffected" |
| `src/lib/sgtx/digital-signature-legality/index.ts` | "(电子认证证书)" → "(electronic certification)" |
| `src/lib/sgtx/onboarding/countries.ts` | China/Japan/Taiwan entity-type + document labels anglicized (e.g. "有限责任公司" → "Limited Liability Company"; "株式会社" → "Kabushiki Kaisha"; "登記簿謄本" → "To-kibo To-hon") — 15 rows |
| `src/lib/cockpit/use-locale.ts` | doc comment cleaned |
| `src/lib/i18n/index.ts`, `AuthGateway.tsx` | cycle-order comments updated |

**Verification:** `rg "[\u4e00-\u9fff\u3040-\u30ff]" src/**/*.{ts,tsx,js,mjs}` → **0 matches**. Rendered-page CJK check via browser eval on landing, login, trades, portal workspace, Simple Mode screen → **NO-CJK** everywhere. (Note: the `zh` value inside `src/lib/sgtx/all-world-adapters/registry.ts` is China's ISO language code in country-adapter reference data, not UI text — retained.)

---

## 4. October audit gaps — live re-probe, all CRITICAL/HIGH healed

The 2026-10-19 12-portal audit matrix documented 32 gaps (3 CRITICAL, 8 HIGH). Every CRITICAL/HIGH item was re-probed live with a real demo-session JWT; **all are fixed**. The audit-matrix API (`/api/sgtx/portal-audit/matrix`) now carries `reverified_date: 2026-11-30`, per-gap `status: "VERIFIED_FIXED"`, and reports **0 open critical / 0 open high gaps, 12/12 healthy portals**.

| Gap | Severity | Live re-probe result |
|---|---|---|
| SELLER F-1 — `withIdempotency()` swallowed 4xx bodies into `{}` | CRITICAL | FIXED — `unwrapResult()` in `idempotency-middleware.ts` unwraps NextResponse (Governor short-circuits); probe: quote/submit returns `{"error":"ustn and sellerGtid required"}` with 400 |
| SHIP F-1 — Governor import inside JSDoc (vgm, seals) never executed | CRITICAL | FIXED — real `import { requireGovernor }` + invocation at route top; probes: vgm POST → 400 validation (no crash), seals POST → 200 |
| SHIP F-2 — BookingConfirmation schema mismatch (9 unknown fields, missing bookingId + carrierGtid) | CRITICAL | FIXED — route generates `BC-YYYYMMDD-XXXXXX` bookingId, derives carrierGtid, maps AI fields to schema columns; probe: booking extract → 200 |
| BUYER F-1 — handleSubmit used setTimeout, no real POST | HIGH | FIXED — real `POST /api/sgtx/trade-request` with full 13-step wizard mapping + demo-session bootstrap; probe → 400 validation on unknown seller (not 500) |
| BUYER F-2 — QuoteReceivedCard Counter button dead | HIGH | FIXED — inline counter form (price, incoterm, reason) POSTs to the quote API |
| SELLER F-2 — qc-inspections/book 500 FK violation | HIGH | FIXED — Tenant pre-flight; probe: unknown QC tenant → clean 400 with message |
| QC F-1 — action-plan blocked by Governor (NL+EG unrated) | HIGH | FIXED — Jurisdiction table seeded (37 countries; EG/NL = STANDARD), globalThis-cached with boot pre-warm; probe: no `jurisdiction_unrated` condition |
| CBR F-1 — "File Declaration" used setTimeout | HIGH | FIXED — real API POSTs (7 fetch call sites) |
| GOV F-1 — 5 engine-level schema mismatches → 500s | HIGH | FIXED — models exist and count rows (CustomsOperationV2: 5, GovernmentSubmission: 3, GovConnector: 11, IntegrationConnectorLog: 19); probes: government/submissions → 200, single-window → 200, zero 500s |
| SHIP F-3 — 5 SHIP POSTs Governor CONDITIONAL (unrated) | HIGH | FIXED — same jurisdiction seeding; probes carry no unrated conditions |
| SELLER F-3 / LAB F-3 / LSP F-2 (jurisdiction seed, LAB tenant, LSP handleSubmit) | MEDIUM | FIXED & VERIFIED — LAB demo tenant logs in and reads its API; LSP workflow uses real fetch |

The remaining 19 documented gaps are MEDIUM/LOW (visualizers, PDF generation, photo-upload design choices) — carried as `DOCUMENTED`, none blocking harmony.

---

## 5. All shipping modes — regression still green

`bun run scripts/simple-mode-e2e-modes.ts` — **200 passed / 0 failed (27s)**:

- **6 full 10-step workflows**: OCEAN, AIR, TRUCK, RAIL, RORO, MULTIMODAL — correct responsible party at every step (exporter → broker/LSP → trucking/LSP → logistics → broker/LSP → trucking/LSP → importer → platform cascade).
- **Mode-aware MAIN_CARRIAGE** (step 6): B/L (ocean/RoRo/ferry), AWB (air), CMR (road), rail consignment note (rail), any-one-of union slot (multimodal) — resolved at runtime from `trade.transportMode`, with wizard and taxonomy spellings both accepted.
- **Negative gates**: out-of-order 409 `STEP_NOT_CURRENT`, wrong-party 403 `NOT_RESPONSIBLE`, non-party 403, wrong doc type 400 `DOC_TYPE_NOT_ACCEPTED`, partial upload keeps step open, booking-confirmation ≠ union slot.
- **Fallback chains**: RORO ran with NO broker (LSP executed customs); trucking→LSP fallback in every mode; OCEAN with explicit trucking.
- **Trade sync, notifications, audit attribution, SHA-256 file hashing, legacy B/L-snapshot compat on AIR trade** — all asserted.

**Browser golden path (this session):** demo-login as Trader · Seller → opened trade `SGTX-PEND-1794827591019-BMVFKG` → started Simple Mode → uploaded Commercial Invoice (`BROWSER-E2E-INV-001`) and Packing List (`BROWSER-E2E-PL-001`) through the real UI → workflow auto-advanced to step 3 "Export Customs Clearance" (2/10 complete) → zero page errors. Test artifacts then removed; trade restored to its pre-test state.

---

## 6. Infrastructure health

- **Health API:** `{"status":"healthy","version":"v21.3-aligned","portals":12,"tables":506,"transportEngines":["ocean","road","air","roro","rail"],"addOns":{"total":28,"implemented":27},"checks":{"database":"ok"},"counts":{"tenants":55,"trades":25,"pendingInbox":96}}`
- **Dev server:** no 5xx and no runtime errors across the verification campaign (the only 3 transient 500s were a self-inflicted typo in the matrix route during this session, fixed immediately and re-verified 200).
- **Git:** clean tree before this session; all changes in this session committed and pushed to `github.com/SGTX-PILOT/SGTX` (local HEAD = `origin/main` before this commit; no drift).

## 7. Changes in this session

- **English-only policy (13 files)** — zh locale removed (legacy + cockpit dictionaries, landing selector, voice languages); 11 files' mixed-language content anglicized; comments updated.
- **Audit matrix API** — `VERIFIED_FIXED` status added, 13 gaps re-verified live and marked, SHIP/GOV health upgraded to HEALTHY (16/16 endpoints), summary now reports `reverified_date`, `gaps_verified_fixed`, `open_critical_gaps: 0`, `open_high_gaps: 0`.
- **New committed test assets:**
  - `scripts/portal-harmony-sweep.ts` — repeatable 181-assertion 12-portal harmony sweep (rate-limit aware).
  - `scripts/audit-gap-reprobe.ts` — repeatable live re-probe of every CRITICAL/HIGH audit gap.
- **Evidence:** `docs/audit-screenshots/2026-11-30-portal-harmony-reverification/` (landing English-only render; Simple Mode step-3 auto-advance after browser uploads).
