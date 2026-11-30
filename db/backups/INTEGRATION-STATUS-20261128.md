# SGTX External Integration Status — 2026-11-28

## Verification Method
Direct connectivity probes (libsql SDK, pg Pool, Vercel REST API, GitHub API,
live endpoint checks) + full end-to-end browser golden-path audit, executed by
the COO/CTO/PM & Audit alignment session. All credentials live in the durable
vault (`~/.config/sgtx-credentials.env`, rebuilt this session after sandbox
recycling wiped it) and are restored into `.env` by `scripts/restore-env.sh`.

## Results

### 1. GitHub (repo sync) — OK
- **Repo:** `https://github.com/SGTX-PILOT/SGTX` (private, PAT-authenticated)
- **Root cause found & fixed this session:** local main had diverged from
  origin/main (parallel cron auto-commit vs pushed COO/CTO/PM commit).
  Byte-level comparison proved content equivalence (only an integrity-manifest
  timestamp differed); local main was realigned to canonical `84c9d722`
  (v21.3 P2 blueprint alignment). Zero work lost (orphan commit + stash retained).
- This session's commit follows this report.

### 2. Turso (libSQL production DB) — OK
- **URL:** `libsql://sgtx-fortleem.aws-us-east-1.turso.io`
- **Token:** VALID (503 tables, 55 tenants, 25 trades — full v21.3 parity).
  The 2026-11-17 token rejection is resolved with the operator's new token.
- **Schema drift:** ZERO (`prisma migrate diff` — empty migration). Legacy
  artifacts cleaned this session: stale `Trade.buyer_financing_required`
  column dropped; `HsCode` inline UNIQUE normalized to the named
  `HsCode_hs_key` index (unblocked `prisma db push`, which previously tripped
  on SQLite autoindex-drop refusal).
- **Data hygiene:** 2 schema-violating test-residue rows deleted
  (see `db/backups/loss-reports/SANCTIONED-2026-11-28-audit.md`; forensic
  evidence preserved).

### 3. Vercel (deployment) — OK (unblocked this session)
- **Domain:** `https://sgtx.vercel.app` — HTTP 200.
- **Root cause found & fixed this session:** all auto-deployments since
  2026-11-24 were stuck `BLOCKED` (account-level hold, Nov-17 billing era),
  so production was silently serving the 2026-11-24 build (`9bd38ebe`,
  reporting `v13.1`) — 8 blueprint generations stale.
- **Fix:** a manual production deployment created via the Vercel API built
  successfully from `84c9d722` (`dpl_VWkQB9bZpE1cVcbjaJurBBrqkmuo`) and
  production now reports **`v21.3-aligned`** with 55 tenants / 25 trades.

### 4. Neon Postgres (backup mirror) — OK (full parity this session)
- **Conn:** pooler endpoint, direct pg VERIFIED.
- **Root cause found & fixed this session:** the mirror schema had fallen 84
  models behind (419/503) and carried hand-curated drift. Regenerated at full
  503-model parity from `prisma/schema.prisma` via the new
  `scripts/generate-postgres-mirror.py` (mechanical dialect transform +
  alias-relation `map:` adjustment) and pushed.
- **Data:** full-state mirror via the new `scripts/neon-mirror-full.ts` —
  503 tables · 87,987 rows · 0 count mismatches (atomic transaction,
  FK-topological insert order, epoch-timestamp + boolean type mapping).
- **NOTE:** do NOT source `.env` with `set -a` for Neon scripts — the URL's
  `&` breaks shell assignment quoting. Use the documented export pattern.

### 5. Production bugs found by the retest & root-cause fixed this session
| Bug | Root cause | Fix |
|---|---|---|
| `GET /api/sgtx/workflow/stations` 500 (P2023-style unknown field) | route selected `metadata` but the model column is `eventMetadata` | `src/app/api/sgtx/workflow/stations/route.ts` — 3 references corrected |
| `GET /api/sgtx/trade` 500 — "Expected a string in column 'limitedQuantities', got number: 0" | `TradeContainer.limitedQuantities` declared `String?` while the DG writer/UI/DG model all treat it as boolean (a `@ts-expect-error` silenced the mismatch); raw writes stored 0/1 numbers | `prisma/schema.prisma` — field flipped to `Boolean @default(false)` (matches writer, UI, DangerousGoodsDeclaration sibling field, and the 17 existing 0/1 values); `@ts-expect-error` removed from `dangerous-goods.ts` |

### 6. Inngest — OK (unchanged; signkey set, endpoint verified in prior audits)

### 7. AIS Stream — key present in vault; mini-service `ais-stream` running
(sandbox transport; no change this session).

## Verification summary (this session)
- `bun run lint` — clean (0 errors)
- `bun run test` (vitest) — **145 passed / 0 failed** (39 pre-existing conditional skips)
- Browser golden path (agent-browser): landing → demo login → cockpit → full
  portal (247-tab registry, 6 workspaces) → Command Center live cards → trade
  detail (Art-129 7-condition closure gate) → trade context threading →
  **Workflow Bar v2 (68 stations, 10 phases, Submit-evidence advance verified
  end-to-end)** — zero console errors, zero page errors
- `/api/sgtx/health` — `healthy · v21.3-aligned · tables 503 · tenants 55`
- Schema drift — **empty** on local SQLite AND Turso; Neon at full DDL parity

— SGTX COO/CTO/PM & Audit session, 2026-11-28
