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
- Remaining 11 portals get their individual wizards next (importer/buyer, LSP, SHIP, LAB, QC, CBR, BANK, PFI, GOV, ADM, MP) using the same registry + engine; until each is registered, `/join` serves the shared canonical gateway.
- The Seller-workflow launcher CTA is code-verified (same Link pattern as the live-verified login CTA); the launcher surface itself was browser-verified in the 2026-11-30/12-13 sweeps.
- Sandbox environment (§4.3.7 separate schema/stream) remains the platform-wide sandbox backlog item, not wizard-specific.
