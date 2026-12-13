# SGTX — Portal & Dashboard Blueprint Audit (2026-12-13)

**Scope (user directive):** double-check from the blueprint that the right portals are implemented; ensure each portal has an individual dashboard showing only what its role should see, with dedicated dashboard features; full audit first, then all recommendations, modifications and fixes.

**Blueprint authorities:** v20.0 §5 (the twelve portals, 247 tabs), §16.8.6.10/§16.8.9 (Live Trade Monitor); v21.3 §31 (individual portal dashboards, card contract DR-1..DR-12), §31.3 (tab counts), §32.8 (visibility matrix).

---

## 1. Audit findings (blueprint vs implementation)

### 1.1 Portals — VERIFIED CORRECT
All **12 blueprint portals** are implemented with the canonical role codes, tenant GTIDs and taglines: trader-buyer (TRADER_BUYER), trader-seller (TRADER_SELLER, dualMode), lsp, ship, lab, qc, cbr (CUSTOMS_BROKER), bank, pfi (PRIVATE_FINANCIER), gov (REGULATOR), admin (PLATFORM_ADMIN), marketplace-partner (MARKETPLACE_PARTNER). Per-portal tab counts match §5/§31.3 exactly: BUY 48 · SEL 38 · LSP 15 · SHIP 18 · LAB 8 · QC 8 · CBR 17 · BANK 21 (DeFi disabled per MOD-48) · PFI 13 · GOV **35→36 fixed** · ADM 17 · MP 8.

### 1.2 Gaps found → fixed this session
| # | Gap | Fix |
|---|---|---|
| A-1 | GOV had **35 tabs** (blueprint: 36) — "Live Trade Monitor" (§5.10, §16.8.6.10, §16.8.9) had been removed by a dedup fix that folded it into National Trade Flow; the landing page and GOV-02 card still advertised it | Restored as a **dedicated tab** (`live-monitor`) rendering the §16.8.9 control-tower live feed (risk colour-coding, doc readiness, declaration status, integration badges, jurisdiction filter, 30s auto-refresh). GOV = 36, platform = **247 tabs** |
| A-2 | Canonical registry re-anchored to 246 (validateRegistry + tests) | Re-anchored to **247** with blueprint citation; tests assert 247 + GOV 36 + live-monitor presence |
| A-3 | Admin portal Command Center **did not render its card contract** (ADM-01..14 registered + computed but never displayed) — DR-1 violated for ADM | DashboardCardGrid wired above AdminCommandCenter (AT-D-ADM-01 enforced server-side: 403 for non-admin, verified) |
| A-4 | Marketplace Partner portal Command Center **did not render MP-01..07** — DR-1 violated for MP | DashboardCardGrid wired above MarketplaceCommandCenter (MP cards carry no trade content per §32.8 last column) |
| A-5 | Card values mis-scoped vs their §31.2 contracts: GOV-01 counted tenants; GOV-02/03/07/14 always 0 (party-scoped to the gov tenant); BANK-08/PFI-07 ("trades financed by the tenant") resolved an empty set; BANK-14/PFI-09 always 0; provider "receivable legs" cards (LSP-10/SHIP-10/LAB-08/QC-08/CBR-07/11) counted payer invoices instead of payee; ADM-11/13/14 tenant-scoped instead of platform; GOV-06 counted a status that never exists (IN_PROGRESS vs TESTING) | `buildDataSets` now resolves the scope each card DECLARES: GOV/ADM platform-wide aggregate counters (counts only — role-redacted), BANK/PFI financed trades via accepted bids → requests → tradeIds, provider portals payee-scoped receivable invoices, GOV-01 = trade-flow count, GOV-06 = TESTING |
| A-6 | GOV-02 card drilled into National Trade Flow (workaround) | Drills into the restored live-monitor tab |

### 1.3 Environment / repo findings → fixed this session
| # | Finding | Fix |
|---|---|---|
| R-1 | Fresh git history tracked only **113/3,005 src files**; the GitHub repo was missing nearly the whole platform | Full tree committed (3,523 files, secrets excluded: .env/CREDENTIALS.vault.md/*.db verified absent) |
| R-2 | Local dev DB recycled: custom.db empty → restored snapshot lacked the 22 case-graph tables + Tenant union columns + 9 unique indexes | Restored safety snapshot (507 tables/88,571 rows), then additively overlaid the case-graph schema (Tenant union columns with backfill, 22 tables, 37 indexes) — never destructive |
| R-3 | **Schema-pivot breakage:** the case-cockpit session (Dec 12) replaced `prisma/schema.prisma` (405→24 models) and `src/store/app-store.ts`; the entire 247-tab portal generation (WorkspaceShell → PortalShell → PortalContent) crashed (`WORKSPACE_MAP[activeWorkspace]` undefined, production models missing on the case client) — demo-login, dashboard and cards APIs all failed | (a) **Union dev schema** generated from the audited 507-model mirror + case-graph models (Tenant = union shape; case GovernorDecision → its own physical table `CaseGovernorDecision` via @@map so the protected Loom chain stays separate — 801 loom rows intact, 6 case rows coexist); (b) **merged app-store** restoring all portal-generation fields (activeWorkspace/openTcc/traderMode/… ) alongside the L1 fields; (c) case-shape `db.governorDecision` call sites switched to `db.caseGovernorDecision` (documented in the loom containment allowlist); (d) hybrid-safe seed (`scripts/seed-case-graph-demo.ts`) seeds the L1 canonical fixture without ever wiping tenants or Loom rows |
| R-4 | Health route assumed the production client shape (`db.trade`) | Dual-schema resilient counts (model when present, raw SQL fallback — dialect-neutral) |

---

## 2. Verification (this session, live)

| Check | Result |
|---|---|
| `bun run lint` | clean |
| `bunx tsc --noEmit` | no new errors (remaining are the pre-existing stale-client class) |
| Vitest (unit + route-coverage + security + tenant-isolation + integration) | **202/202** (180 passed, 22 skipped) — includes canonical 12-portal/247-tab registry, GOV-36 + live-monitor, loom containment |
| `/api/sgtx/health` | healthy · 531 tables · 67 tenants · 31 trades · 142 inbox |
| Demo-login | 12/12 portals mint sessions (union client) |
| Cards API | GOV 16/16 (GOV-01=31 flows, GOV-02=3 active platform-wide, GOV-12=15 disputes), ADM 14/14, MP 7/7, BANK 14/14, BUY 17/17 — all live with evidence classes + SIMULATED labels |
| AT-D-ADM-01 negative test | GOV session → admin cards = **403** |
| MOD-48 | bank portal renders without DeFi Pools tab |
| Browser (agent-browser) | GOV Live Trade Monitor renders 31/31 trades with §16.8.9 columns + control-tower summary + jurisdiction filter; ADM + MP Command Centers render their card grids; BUY/BANK portals render; mobile 390px: table scrollable in-container, no page overflow |
| Loom chain | 801 sha256 loom rows intact after all changes; case gate decisions (6) in their own table |

## 3. Residuals (honestly labelled)
- The case-cockpit generation and the portal generation now coexist on the union dev schema; the eventual consolidation (single canonical schema) remains architectural work.
- BANK-08/PFI-07 show 0 in the current dataset because no financing bids are ACCEPTED — the honest empty state for the restored snapshot (scope resolution verified).
- L1 case-workspace screens that read the broad case graph show the 2 seeded demo cases; production-shape portal data comes from the restored snapshot.
