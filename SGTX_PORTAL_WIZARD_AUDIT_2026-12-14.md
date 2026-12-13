# SGTX — Portal Wizard Audit & Exporter Wizard Delivery (2026-12-14)

**Scope (user directive):** check that each portal has its individual wizard, built with top-of-line technology and dependencies — start with the Exporter, then proceed to the other portals after Exporter is finished.

**Blueprint authorities:** v18 §4.3 (canonical 6-step onboarding wizard, per-entity-type branching, one-click guarantee, Verified Trade Profile, KYB doc sets, Trade Readiness Assessment) · v20 §5 (Portal #2 role Exporter · TRADER_SELLER · "Export · Outbound · Pricing" · dualMode).

---

## 1. Audit findings (wizard phase)

**Portal mapping:** Exporter = Seller portal (`trader-seller`, TRADER_SELLER, portal #2) — confirmed against v20 §5 and `portal-catalogue.ts`.

**Previous state: NOT COMPLIANT** — one shared generic 6-step `RegistrationGateway` (`/join`) for all nine entity types, with per-portal individualization absent:

| # | Gap | Blueprint ref |
|---|-----|---------------|
| W-1 | Single shared wizard; zero per-portal individualization | Directive; §4.3 per-type branching |
| W-2 | Trader Mode selector shown to every role | §4.3.5 "TRD only" |
| W-3 | Step 5 resources: generic commodity/port textareas for all roles | §4.3.6 per-tenant-type catalogues (TRD-Seller: packing options, EXW margins, shipping lines, lab contacts) |
| W-4 | Verified Trade Profile (LEI/DUNS/Customs/Chamber/VAT + one-click verify + DUNS 24h batch) missing | §4.3.2 |
| W-5 | KYB step simulated with checkboxes — no upload, no fingerprint, no statuses | §4.3.4 |
| W-6 | Export Licence (TRD-only mandatory field) missing | §4.3.2 |
| W-7 | Default incoterm + preferred currency missing from profile config | §4.3.5 |
| W-8 | Trade Readiness Assessment (8 categories, weights, ≥80 threshold, one-click remediation) not rendered | §4.3.9 |
| W-9 | Tech: plain useState forms, no zod validation, no draft autosave/resume; RHF 7.60 + zod 4 + @hookform/resolvers were in dependencies but unused by the wizard | top-of-line directive |

## 2. Delivered — the individual Exporter wizard (portal wizard 1 of 12)

### Architecture (extensible per-portal registry — remaining portals follow the same pattern)
- `src/lib/sgtx/identity/wizards/types.ts` — framework-free wizard definition contract (fields, context-aware zod schema builders, readiness categories, JSON serializer for canonical mirrors)
- `src/lib/sgtx/identity/wizards/exporter.ts` — the Exporter definition (6 steps, SELL-locked trader mode, exporter KYB doc set with jurisdiction merge/dedup, verified-ID patterns, readiness mapping, blueprint citations)
- `src/lib/sgtx/identity/wizards/registry.ts` — per-portal registry (`/join?portal={key}`; aliases; unknown keys fall back to the shared gateway)
- `src/components/sgtx/wizards/PortalWizard.tsx` — the shared engine
- `src/components/sgtx/wizards/{fields,special-fields,shared}.tsx` — descriptor-driven renderers

### Blueprint fidelity (all 6 steps, §4.3 order)
1. **Welcome & GTID** — country (A1 IP auto-detect) · trader-mode lock callout (SELL, dual-mode note) · jurisdiction entity types · legal name EN (+AR for Egypt) → **GTID issued via /api/v1/onboarding/start** (dual-shape union-schema create)
2. **Organization & Verified Trade Profile** — contact email/phone (dial code) · geocoded address autocomplete (Nominatim + detect) · jurisdiction registration numbers (superRefine enforced) · **Export Licence (TRD-only)** · **Verified Trade Profile**: LEI (20-char), DUNS (9-digit, batch ≤24h), Customs Reg, Chamber Reg, VAT — one-click format verify with per-§4.3.2 outcomes (Verified / Pending ≤24h / Invalid)
3. **KYB** — exporter document set = jurisdiction docs merged with exporter extras (dedupe by key: UBO, sanctions, bank letter aliases) · real PDF upload (PDF-only, ≤10 MB) · **SHA-256 fingerprint per file** · queued-for-review status chips (≤48h SLA)
4. **Profile** — Incoterms 2020 cards (EXW default, risk-transfer captions) · ISO 4217 currency (country currency first, deduped) · language · digest + quiet hours · §4.3.5 consents (voice stress off by default, offline sync, market panel, marketing, analytics)
5. **First Export Setup** — commodities with HS-6 validation + chapter lookup · packing options · default EXW margin · shipping-line registry chips (TEU/reefer/DG) · UN/LOCODE port suggestions + free tags · lab contacts (non-marketplace rule enforced)
6. **Sandbox & Go-Live** — **live Trade Readiness Assessment** (8 categories, weights 25/10/15/10/10/5/15/10, ≥80 verdict, one-click "Fix now" jumps to the owning step) · sandbox acknowledgement (zod-enforced) → **complete** → KYB_PENDING + OWNER employee + ADM compliance queue

### Top-of-line stack (first RHF consumer on the platform)
react-hook-form 7 + zod 4 (`zodResolver`, context-aware per-step schemas) · framer-motion step transitions · debounced draft autosave (localStorage + new `/api/v1/onboarding/draft` server-side resume) · resume banner with content-aware offering and clobber protection · stepper with completion states + overall progress · a11y (roles, aria-current, labels, 44px targets, sr-only live regions) · responsive (390 px verified, no overflow)

### Backend (additive, dual-shape defensive)
- `POST/GET /api/v1/onboarding/draft` — draft persistence to `Tenant.globalNotes` (token-gated, rate-limited, raw-SQL fallback)
- `/api/v1/onboarding/complete` — accepts `trader_mode` + `portal` + `snapshot` (sets `Tenant.traderMode`, persists the wizard snapshot; KYB_PENDING flow preserved per CERT-FIX BL-008)
- `/api/v1/onboarding/start` — accepts `trader_mode`; **union-schema fix**: dual-shape tenant create (production shape first, union `name/portalType/roleLabel` retry) — the shared gateway was 500ing on the dev DB before this fix
- `/api/sgtx/onboarding/wizard` — canonical mirror extended: `?portal=list` (registry index) and `?portal=exporter` (serialized individual definition)

### Entry points
- `/join?portal=exporter` (also `?portal=trader-seller|seller`)
- Login page: "Join as Exporter" (live-verified)
- Seller portal workflow (portal #2, launcher workflow tab): "Join as Exporter" CTA

## 3. Environment repairs found necessary this session
- **Dev DB wiped by sandbox recycle** (custom.db 0 bytes; Turso token dead → 401; snapshots absent): restored via union-schema push + canonical seed after fixing two latent seed bugs for the union schema (missing `type`/`traderMode` on tenant creates; case-graph gate rows still targeting the Loom `GovernorDecision` table instead of `CaseGovernorDecision` — R-3's containment rule). Seeded state: 13 tenants, 13 users, 2 cases, 14 documents, 5 obligations, 22 audit events. Health endpoint healthy.

## 4. Verification (browser, live)

| Check | Result |
|---|---|
| Golden path (all 6 steps) | LLC + legal name → GTID `SGTX-EG-TRD-794888-9621` → org details + LEI verified → 6 PDFs uploaded (SHA-256 chips) → profile (EXW/EGP) → resources (HS commodity, MSC, 2 ports) → readiness 95/100 "Ready" → **Onboarding Submitted** |
| Zod enforcement | Final submit blocked without the sandbox ack (inline message), then passed |
| Resume | Mid-flow reload → banner → restored to step 3 with values; mount-default clobber bug found and fixed (autosave gated while offer pending; content-aware offering) |
| Draft persistence | localStorage autosave + server draft API; draft cleared after completion |
| Backend writes | Tenant TRD/SELL/KYB_PENDING/portalType SELLER; full snapshot in `globalNotes`; OWNER employee; **"KYB Review Required — Nile Strawberry Export Co."** in the ADM compliance queue |
| Console | 0 errors after fixes (duplicate-key React errors from ubo_declaration + AED duplicates eliminated) |
| Mobile 390 px | No horizontal overflow; stepper/cards adapt |
| lint / tsc | clean / no new errors |
| Vitest | 165/165 (canonical registry 15, route coverage 5, unit+security 145) |

## 5. Residuals / next
<<<<<<< HEAD
- ~~Remaining 11 portals get their individual wizards next (importer/buyer, LSP, SHIP, LAB, QC, CBR, BANK, PFI, GOV, ADM, MP)~~ **Delivered 2026-12-13 — see §6.**
- The Seller-workflow launcher CTA is code-verified (same Link pattern as the live-verified login CTA); the launcher surface itself was browser-verified in the 2026-11-30/12-13 sweeps.
- Sandbox environment (§4.3.7 separate schema/stream) remains the platform-wide sandbox backlog item, not wizard-specific.

---

## 6. Delivered — the remaining ELEVEN portal wizards (2026-12-13, portals 2–12 of 12)

**Registry: 12/12 portals now have their individual wizard** (`/api/sgtx/onboarding/wizard?portal=list` → count 12). Each definition is pure data + zod 4 context-aware schemas + readiness predicates in `src/lib/sgtx/identity/wizards/`, rendered by the ONE shared RHF 7 + framer-motion engine (no engine forks). Shared scaffolding (doc merge, org base shape, profile base, sandbox step, readiness factories) lives in `portal-kit.ts`; each definition holds ONLY its individuality per blueprint.

| # | Portal · key | Blueprint basis (v18 §4.3 + v20 §5) | Individuality delivered |
|---|---|---|---|
| 1 | Importer (`importer` · trader-buyer · TRADER_BUYER) | §4.3.2 Import Licence (TRD-only) · §4.3.6 TRD-Buyer | BUY-locked trader-mode callout; import licence field; importer KYB set (import licence cert, UBO, bank letter opt, sanctions); FOB default incoterm; saved commodities (HS-6), import ports, preferred logistics providers |
| 3 | LSP (`lsp`) | §4.3.2 insurance (LSP) · §4.3.6 LSP | insurance cert field (RIA expiry-checked); LSP set (insurance, road transport licence, UBO, sanctions); serviceable routes, vehicle types, per-km + per-container fees (A1 anonymised corridor hint), fleet list paste |
| 4 | Ocean Carrier (`ship` · CARRIER) | §4.3.2 insurance (SHIP) · §4.3.6 SHIP | P&I insurance field; carrier set (carrier registration/NVOCC, insurance, UBO, sanctions); serviceable ports (UN/LOCODE), vessel schedule paste, base freight rates per container type (20'/40' dry, 40' reefer) |
| 5 | Laboratory (`lab`) | §4.3.2 ISO 17025 (LAB) · §4.3.6 LAB | ISO/IEC 17025 accreditation field (registry-checked); LAB set (accreditation cert, scope, UBO, sanctions); test panels, base test fee, sampling instructions, accreditation note block |
| 6 | QC Inspection (`qc`) | §4.3.2 ISO 17020 (QC) · §4.3.6 QC | ISO/IEC 17020 field; QC set (accreditation cert, inspector roster, UBO, sanctions); commodity inspection plans, AQL sampling defaults (ANSI/ASQ Z1.4 levels), fee schedule |
| 7 | Customs Broker (`cbr`) | §4.3.2 insurance (CBR) · v20 §5.7 Broker Credentials · §4.3.6 CBR | broker licence + insurance fields; CBR set (broker licence cert, Nafeza/ACID registration, insurance, UBO, sanctions); clearance coverage ports, certification/handling/storage fees |
| 8 | Bank (`bank` · BANK) | §4.3.6 FIN | SWIFT BIC field (ISO 20022); bank set (banking licence, BIC registration, UBO, sanctions); risk appetite, financing types, max exposure, settlement rails (ISO 20022 default) |
| 9 | Private Financier (`pfi` · PRIVATE_FINANCIER) | §4.3.6 FIN | bank letter MANDATORY (payout account); PFI set (entity registration, UBO, bank letter, sanctions, audited financials opt); risk appetite incl. Opportunistic (distressed/niche per §5.9), financing types, exposure, settlement |
| 10 | Government Regulator (`gov` · REGULATOR) | §4.3.2 Tax-ID exemption (GOV) · v20 §5.10 | agency select (Customs · CBE · NFSA · Port · Ministry); sovereign set (mandate decree, representative ID, gazette extract, treasury letter opt); integration surface (full gateway / assessment / doc-verification), reporting cadence, jurisdiction notes |
| 11 | Platform Admin (`admin` · PLATFORM_ADMIN) | v20 §5.11 multisig | ADM set (3-of-5 multisig appointment, operator credential, sanctions); duty areas (the 17-tab surface list), escalation chain; readiness maps Multisig Appointment category |
| 12 | Marketplace Partner (`marketplace-partner` · MARKETPLACE_PARTNER) | §4.3.2 Tax-ID exemption (MP) · v20 §5.12 | platform URL field (HTTPS-verified); MP set (entity registration, UBO, bank letter MANDATORY for revenue share, sanctions); webhook endpoint (HTTPS-enforced), lead channels, revenue share % |

**Readiness (§4.3.9):** every portal keeps the canonical 8 categories + weights (25/10/15/10/10/5/15/10, ≥80) with satisfaction predicates mapped to that portal's own resources (e.g. LAB "Test Panels", BANK "Risk Appetite Set", GOV "Agency Mandate Verified", MP "Webhook Endpoint").

**Engine generalizations (additive; exporter untouched):** `KybDocDef`/`VerifiedIdPatternDef` moved to `types.ts`; `PortalWizardDefinition` gained `kybDocs` (per-portal doc builder), `kybSetLabel`, `roleLockNote`; `WizardExtras` passes them to the documents block + new `role-lock`/`accreditation-note` static blocks; per-portal chips render (e.g. "LSP set", "government set").

**Entry points (all live-verified):** `/join?portal={key}` for all 12 (+ aliases importer/buyer/customs-broker/private-financier/platform-admin/carrier/mp/partner + portal-config ids) · login page 12-portal "Join your portal's wizard" picker (native select, navigates) · live landing portals grid: each of the 12 cards now has a "Join this portal →" link (the JOZOUR SPA landing at `/`, replacing the orphaned cinematic-stack-only CTA placement) · legacy cinematic portal-workflow components also carry per-portal Join CTAs (code-verified, same pattern).

### Fixes found necessary and delivered during verification
- **W-ENGINE-1 (silent validation dead-end):** RHF `handleSubmit` had no `onInvalid`, and zod superRefine issues on nested paths (e.g. `countryDocValues.commercial_register`) are not rendered by per-field FormMessage — a failing step silently did nothing. Added a never-silent `onInvalid` (error toast + first issue message + focus wizard top). **Root cause of the importer golden path stalling.**
- **W-ENGINE-2 (`verifiedIdsStatus` undefined):** the one-click verify block manages a companion `{name}Status` record only via `setValue` on click; a user who skips every optional identifier left it `undefined` → `z.record()` rejected the whole step (silently — see W-ENGINE-1; also affected the Exporter wizard, masked in its audit run because LEI verify was clicked). Fixed: engine seeds `{name}Status: {}` in step defaults + schemas make it `.optional()` (kit + exporter).
- **W-HERO-1:** `/join` hero hardcoded "Exporter" in the accent word — now derived from the definition (`heroTitle`), correct for all 12 portals.
- **W-SUCCESS-1:** success screen hardcoded "SELL mode" in the Go-Live conditions (§4.3.8) — now renders the portal's actual trader mode or the non-TRD profile wording.
- **Env:** dev SQLite wiped again by sandbox recycle (custom.db 0 bytes; no durable snapshots — ensure-db.sh unrecoverable) → restored from the freshly-pushed union schema (`db/sgtx.db`, 531 tables) + canonical seed (13 tenants, 13 users, 2 cases, 14 documents, 5 obligations, 3 findings, 5 exceptions, 22 audit events; health healthy).
- **Typecheck posture:** full-project `tsc` OOMs on this codebase — added scoped `tsconfig.wizards.json` (wizards lib + engine + join page) and fixed SIX latent wizard-surface type errors (zodResolver overload, inputMode literal, AddressAutocomplete className, HsChapter `.chapter/.chapterTitle`, ShieldCheck import, exporter doc-source literal). Wizard surface now typecheck-clean.

### Verification (browser, live — 2026-12-13)
| Check | Result |
|---|---|
| Importer golden path (full) | LLC + "Rhine Valley Imports GmbH" → GTID `SGTX-EG-TRD-950914-3F0F` → org + import licence + jurisdiction numbers → 8 PDFs (SHA-256 chips) → profile (FOB default pre-checked, EUR) → resources (HS 081110 frozen strawberries, DEHAM port chip, Delta Logistics LSP) → readiness **85/100 "Ready"** → ack → **Onboarding Submitted** |
| Backend writes | Tenant `SGTX-EG-TRD-950914-3F0F`: type TRD · traderMode **BUY** · portalType **BUYER** · roleLabel "Buyer" · lifecycleState KYB_PENDING; OWNER employee; 2,598-byte wizard snapshot in `globalNotes` |
| GOV deep pass | Agency select (Customs default) renders; jurisdiction numbers; **sovereign doc set** renders (Mandate/Authorisation Decree, Representative Official ID, Gazette Extract) |
| LSP deep pass | Insurance Certificate field; **LSP doc set** renders (Carrier Liability Insurance Certificate, Road Transport Licence) |
| Never-silent guard | Submit with a missing Tax Card → validation toast fires (previously silent) |
| Render sweep (all 12) | Every portal renders its individual hero + role/trader lock callout with its own note |
| Entry points | Login picker → navigates (`?portal=lsp` verified) · landing grid 12/12 Join links → verified `lab` end-to-end |
| Mobile 390 px | LSP wizard: no horizontal overflow |
| Console errors | 0 (importer golden path, GOV, LSP, landing, login) |
| lint / tsc (wizard scope) | clean / clean |
| Vitest | 173 passed (canonical-registry, route-coverage, unit/gov, security/gov-gates, cert-32 both, golden-flow-7, edge-auth) — no regressions |
| API mirror | `?portal=list` → 12 wizards; `?portal=importer|gov|mp` serialize 6 steps · 8 readiness categories each |

### Residuals / next (wizard phase)
- §4.3.7 platform-wide sandbox environment (separate schema/stream) remains the standing backlog item — not wizard-specific.
- Bank/PFI "maxExposureUsd" is advisory display data for the desk filter; enforcement lives in the financing RFQ preference engine (already shipped).
- Landing workflow CTAs for the cinematic stack are code-verified; the live "/" route (JOZOUR SPA landing) carries the 12 verified Join links.
=======
- Remaining 11 portals get their individual wizards next (importer/buyer, LSP, SHIP, LAB, QC, CBR, BANK, PFI, GOV, ADM, MP) using the same registry + engine; until each is registered, `/join` serves the shared canonical gateway.
- The Seller-workflow launcher CTA is code-verified (same Link pattern as the live-verified login CTA); the launcher surface itself was browser-verified in the 2026-11-30/12-13 sweeps.
- Sandbox environment (§4.3.7 separate schema/stream) remains the platform-wide sandbox backlog item, not wizard-specific.
>>>>>>> c6473bfd3b4ec3a979b1cee5cf20cfd9425ae86e

---

## 7. Reconciliation — parallel track merge + v21.2.10 re-baseline (2026-12-13, evening)

**Situation found on push:** remote `main` carried a parallel session's wizard track — Exporter (08ca264) + Importer (7ceeb05) with a **v21.2.10 blueprint discovery** (`audit/blueprint_full.txt`, 66,294 lines — the user's ATTACHED document, the only source of truth): §4.3.9 defines a REVISED readiness contract that supersedes the v18/v20 8-category model, plus a Neon case-graph adapter for freshDb and demo-login fixes.

**Resolution:** merged remote → local (7 add/add conflicts resolved to the 12/12 superset; 4 files with real hunks reconciled by hand):
- `onboarding/start` — three-tier dual-shape create (production → union dev → case-graph Neon clean payload); remote's "Importer (Buyer)" role label adopted
- `onboarding/complete` — remote's dual-shape KYB transition (AuditEvent fallback) + guarded activity log; duplicate snapshot block dropped (remote's persistence retained)
- `/join` hero — definition-derived accent word (both keys work via registry aliases)

**v21.2.10 §4.3.9 canonical model adopted platform-wide (all 12 wizards):**
- FIVE categories — Company 35 / Banking 25 / Trade 20 / Security 15 / Legal 5 (§4.3.9.2) with per-item checklists (id, mandatory, satisfiedBy, fixStep)
- Score = (Completed Mandatory Items / Total Mandatory Items) × 100 (§4.3.9.3); `computeReadinessResult` in types.ts is the sole authority
- Tiers: 100 Fully Ready / 85–99 Mostly Ready / 70–84 Partially Ready (pre-approved corridors or <$10,000 only) / <70 Not Ready (trade.create blocked)
- `readinessThreshold` = 70 everywhere (was 80)
- Step 6 gains the mandatory Legal acknowledgement fields: termsAccepted + privacyAccepted + feeScheduleAcknowledged (+ sandboxAck)
- Engine: canonical readiness panel (tier chip, ×100 score, 70/85 threshold markers, per-item checklist with Fix-now remediation per §4.3.9.5) + tier-based success screen + `PASSKEY_ENROLLED_FLAG` engine injection (Ed25519 keypair at GTID issuance)
- Importer per the blueprint: **CFR** default incoterm (the §4.3.9.4 example), `logisticsProviders` field, hs-commodities `withPackaging` (typical packaging), trade.customs_broker optional item
- `portal-kit.ts` gains `canonicalReadiness()` factory (Company/Banking/Trade/Security/Legal with per-portal trade items, banking items for BANK/PFI/MP, company extras for LSP/SHIP/CBR/LAB/QC/GOV/ADM); legacy v18-model helpers removed
- All 12 `blueprintRefs` re-cited to v21.2.10 §4.3.x + §16.1.2 (sole source of truth discipline)
- Remote's `tests/unit/portal-wizards.test.ts` extended: 12-portal registry assertion + canonical contract sweep on every portal (33/33 passing)

### Verification (browser, live — reconciled model)
| Check | Result |
|---|---|
| Importer golden path (full, 2nd run) | GTID `SGTX-EG-TRD-540446-EE0C` → step 6 readiness **79% · Partially Ready · 11/14** ("Only pre-approved corridors or low-value trades (<$10,000) allowed") → 4 acks ticked → **14/14 → Onboarding Submitted** with **"100% · 14/14 mandatory items"** on the success screen |
| Canonical panel | 5 category cards (Company 35% / Bank-PSP 25% / Trade 20% / Security 15% / Legal 5%) with per-item mandatory/optional chips + Fix-now buttons; 70/85 threshold markers on the score bar |
| Tests | portal-wizards 33/33 · unit+route+gov+security batch 172/172 |
| lint / tsc (wizard scope) | clean / clean |
| Console errors | 0 |
