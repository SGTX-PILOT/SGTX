# SGTX External Integration Status — 2026-11-17

## Verification Method
Direct connectivity probes (curl, libsql SDK, pg Pool) + runtime endpoint checks
against the live dev server. All credentials stored in `.env` (git-ignored).

## Results

### 1. GitHub (repo sync) — OK
- **Repo:** `https://github.com/SGTX-PILOT/SGTX` (Organization: SGTX-PILOT)
- **PAT:** valid (HTTP 200 on `/repos/SGTX-PILOT/SGTX`)
- **Sync state:** local synced to remote HEAD `373fd993` (0 ahead / 0 behind)
- **Remote had 4 commits ahead of prior session HEAD** — fast-forward pulled:
  - `c4c875a2` chore(db): refresh safety-snapshot post-retest
  - `c6104126` feat(portals): make every portal request screen fully dynamic + fix 3 silent data-loss root causes
  - `94854614` (merge commit)
  - `373fd993` feat(portals): DYNAMIC-10 + regulator trade-flow root-cause fix + API verification

### 2. Turso (libSQL cloud DB) — ACTION REQUIRED
- **URL:** `libsql://sgtx-fortleem.aws-us-east-1.turso.io`
- **Token:** REJECTED (HTTP 401 — "invalid JWT token: can't be decoded with any of
  the existing keys")
- **Diagnosis:** Token format is valid EdDSA JWT, but Turso rejects it. Likely
  rotated on the Turso side, or scoped to a different database.
- **Remediation:** Operator must regenerate from Turso dashboard → sgtx-fortleem →
  Settings → Tokens, then update `TURSO_AUTH_TOKEN` in `.env`.
- **Local impact:** None — local SQLite (`db/custom.db`) is the runtime DB and is
  healthy (481 tables, 81,221+ rows, integrity ok). Turso is a cloud mirror only.

### 3. Vercel (deployment) — ACTION REQUIRED (billing)
- **Domain:** `https://sgtx.vercel.app`
- **Status:** HTTP 402 "DEPLOYMENT_DISABLED" — deployment paused (billing).
- **Diagnosis:** Not a code issue. The Vercel project is disabled at the platform
  level (payment required).
- **Remediation:** Operator must reactivate the Vercel project in the Vercel
  dashboard. The codebase is Vercel-ready (`vercel.json`, Next.js 16).

### 4. Neon Postgres (direct pg) — OK
- **Conn:** `postgresql://neondb_owner:***@ep-wild-pine-b8unlh9n-pooler.c-14...`
- **Direct pg connectivity:** VERIFIED via `pg` Pool — 405 public tables accessible.
- **REST API:** `https://ep-wild-pine-b8unlh9n.apirest.c-14.../neondb/rest/v1`
  requires a separate JWT (PostgREST auth), NOT the database password. The
  password works for direct pg protocol only. To use the REST API, generate a
  JWT via the Neon main API.
- **Usage:** `NEON_DATABASE_URL` set in `.env` for `bun run db:push-postgres` mirror.

### 5. Inngest (background jobs) — OK
- **Signkey:** set in `.env` as `INNGEST_SIGNING_KEY`.
- **Endpoint:** `/api/inngest` — VERIFIED live:
  - GET (discovery): HTTP 200, returns 5 cron jobs (late-fee-check,
    deferred-expiry-check, stuck-trade-alert, worldwide-routes-sync,
    governor-audit)
  - POST (webhook): HTTP 200, `{"ok":true,"handled":true,"name":"cron/late-fee-check"}`
- **Dev mode:** signature check skipped (NODE_ENV !== production). Production
  requires `INNGEST_SIGNING_KEY` to verify `x-inngest-signature` header.

### 6. AIS Stream (vessel tracking) — WIRED
- **Key:** set in `.env` as `AIS_STREAM_API_KEY`.
- **Integration:** `src/lib/sgtx/ai/ais-vessel-tracking.ts` — WebSocket-only
  (AISStream.io has no REST API). Key consumed at runtime from env, never
  hardcoded in source.
- **Consumers:** `/api/sgtx/ustn/[ustn]/tracking` and
  `/api/sgtx/vessel-tracking/[ustn]` routes.

## Security Notes (COO/CTO)
1. All credentials live in `.env` (git-ignored via `.env*` pattern). Verified
   `git check-ignore .env` returns the file.
2. NO credentials are hardcoded in source — all integrations read from
   `process.env.*`.
3. Recommend rotation of Turso token (rejected) and all shared keys after pilot
   verification completes, since they were transmitted in chat.

## Portal Audit Summary (12 portals)
All 12 demo portals verified: demo-login OK, page renders (HTTP 200, 148KB),
backing APIs return real data (no stubs/hardcoded values in active paths):

| Portal | Tenant GTID | Page | Key APIs |
|--------|-------------|------|----------|
| trader-buyer | SGTX-DE-TRD-001234-5B6C | 200 | trade/list 142KB, compliance/overview, distressed |
| trader-seller | SGTX-EG-TRD-002139-7F3A | 200 | trade/list 142KB, distressed/listings 2.1KB |
| lsp | SGTX-EG-LSP-000120-4C7D | 200 | trade/list, milestones |
| ship | SGTX-EG-SHP-000031-9E8F | 200 | trade/list, milestones |
| lab | SGTX-EG-LAB-000014-6F4D | 200 | providers/list?type=LAB 2.5KB |
| qc | SGTX-EG-QC-000022-8A1C | 200 | providers/list?type=QC 1.4KB |
| cbr | SGTX-EG-CBR-000009-5E7B | 200 | customs-declaration/list 73KB, food-safety |
| bank | SGTX-EG-BNK-000007-1F8D | 200 | finance/cases 3.2KB, liquidation-alerts |
| pfi | SGTX-EG-PFI-000011-3C2E | 200 | finance/cases 3.2KB, liquidation-alerts |
| gov | SGTX-EG-GOV-000001-9A0B | 200 | customs-declaration/list 73KB, compliance, food-safety |
| admin | SGTX-ZZ-ADM-000001-A1B2 | 200 | portal-registration/list-all 3.1KB, integrations |
| marketplace-partner | SGTX-ZZ-MKT-000001-C3D4 | 200 | integrations 1.5KB (403 on admin-only endpoint = correct authz) |

## E2E Dynamic Retest — 11/11 PASS
- Landing: 200
- Buyer + seller sessions: OK
- Dashboard: 12 real keys
- DYNAMIC-4 compliance overview: real counts (nafezaFilings:2, activeCerts:1)
- DYNAMIC-8 carbon calculator: 1812.4 kg total, CBAM applicable, 2900km
- DYNAMIC-6 Create PO: created PO-B2C3D4-20261117-8B3S
- DYNAMIC-3 distressed declare: listing created, suggested 23250, band MODERATE
- DYNAMIC-5 LSP milestone: ok=False — LEGITIMATE business-rule gate (requires
  CONTRACT_SIGNED state; demo trade is QUOTE_ACCEPTED)
- GAP-FIX ERP adapter test: OK
- inbox/notify: OK
- DYNAMIC-7 tenant directory: 52 tenants, 11 TRD
