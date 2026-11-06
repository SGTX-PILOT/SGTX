# SGTX — Session-7 Re-Audit Report
### Data-loss root-cause fix + cross-portal scenario re-verification

*Generated 2026-11-06 by the SGTX COO/CTO agent. All fixes committed + pushed to `origin/main` (HEAD = `2638909c`).*

---

## 1. Executive summary

The 2026-11-06 safety patrol (Job 501207, 21:28 +08:00 cycle) surfaced a **recurring data-loss incident**: after a sandbox recycle, `db/custom.db` was found at `413:16984` (the session-5 baseline) — silently missing the +4 cross-portal seed rows committed in `df75e3a9` (session-6). The boot-time auto-hydrate was restoring from a **stale, git-committed `safety-snapshot.db`** and never re-running the committed idempotent seed scripts, so every recycle erased the cross-portal demo data (LSP drayage shipment, FinancingRequest `FR-20261019-001`, LabTest, QcInspection) and any future seed additions. `latest.db` was also a symlink → dangling post-recycle.

**Root cause fixed (3-layer, all durable via git)** + **cross-portal scenarios re-verified** (all 9 trade-facing portals return data; **PFI visibility confirmed** — the user's "I don't see the private financier" bug is resolved, `FR-20261019-001` visible to the PFI tenant).

| Metric | Before fix | After fix |
|---|---|---|
| DB state post-recycle | `413:16984` (stale snapshot, seed data lost) | `413:16988` (snapshot + idempotent seed top-up, self-healing) |
| `latest.db` post-recycle | dangling symlink (target wiped) | real `cp` copy (survives within session) |
| `safety-snapshot.db` | stale @ 16984 (session-5) | refreshed @ 16988 + committed (durable) |
| PFI `openFinancingRequests` | 0 (user-reported bug) | 3 (incl. `FR-20261019-001` for `MC-20261019-001`) |
| Portals returning data | 6 of 8 audited | **9 of 9 trade-facing** (buyer, seller, lsp, ship, lab, qc, cbr, bank, pfi) |

---

## 2. Root-cause analysis

### 2.1 The data-loss chain

1. **Sandbox recycle** resets `db/custom.db` to an empty schema-only baseline (413 tables, 0 rows). The `/home/z/my-project/db/backups/` directory partially persists (only the git-committed `safety-snapshot.db` survives; working-tree `latest.db` and `custom-*.db` copies are wiped).
2. **Boot-time auto-hydrate** (`src/lib/sgtx/db-hydrate.ts`, fired via `src/instrumentation.ts` `register()`) detects `Tenant` count = 0 → mirrors `safety-snapshot.db` into `custom.db`. ✓ This worked (restored 16984 rows).
3. **BUT `safety-snapshot.db` was stale** — git-committed at session-5 state (16984 rows), predating the session-6 cross-portal seed (`df75e3a9`, +4 rows). The committed idempotent seed scripts (`scripts/seed-cross-portal.ts`) were **never re-run after restore**, so the +4 rows stayed lost on every recycle.
4. **`latest.db` was a symlink** (`ln -sf` in `backup-db.sh`) → its target (`custom-*.db`) was wiped on recycle, leaving `latest.db` dangling and useless as a restore source.

### 2.2 Why working-tree refresh of `safety-snapshot.db` wasn't enough

`safety-snapshot.db` is git-tracked (force-included via `!db/backups/safety-snapshot.db` in `.gitignore`). Working-tree changes to it do **not** persist across sandbox recycles — only the git-committed version survives. So even if `backup-db.sh` refreshed the working-tree copy each patrol, the next recycle would restore the stale committed version. The durable fix had to be either (a) commit the refreshed snapshot, AND/OR (b) make the restore path independent of the snapshot's freshness by re-running committed seeds. **Both were implemented** (belt-and-braces).

---

## 3. The fix (commit `2638909c`)

### 3.1 Layer 1 — Seed top-up after restore (`src/lib/sgtx/db-hydrate.ts`)

After a successful mirror from `safety-snapshot`, the auto-hydrate now spawns the committed idempotent seed scripts (via `node:child_process.spawnSync`) so the DB reaches canonical state regardless of snapshot staleness. The seed list is a `SEED_SCRIPTS` array — future idempotent seeds are added there as they are committed. Non-fatal: any failure is logged + swallowed. Opt-out via `SGTX_DISABLE_SEED_TOPUP=1`.

```
[auto-hydrate] local DB wiped (Tenant=0) → restoring
[auto-hydrate] source 'safety-snapshot' reachable (52 tenants) → mirroring
[auto-hydrate] seed top-up ✓ scripts/seed-cross-portal.ts: …SEED COMPLETE…
[auto-hydrate] ✓ restored 16984 rows / 112 tables from 'safety-snapshot' in 1411ms (0 partial) + seed top-up
```

### 3.2 Layer 2 — Seed export for in-process callers (`scripts/seed-cross-portal.ts`)

Refactored to export `seedCrossPortal()` for in-process invocation while preserving direct-execution behavior (`bun scripts/seed-cross-portal.ts` still works standalone via an `import.meta.url` vs `process.argv[1]` guard). Idempotency unchanged — safe to re-run, never overwrites existing rows, only INSERTs.

### 3.3 Layer 3 — Backup script hardening (`scripts/backup-db.sh`)

- `latest.db` is now a real `cp` (not `ln -sf`) — no longer dangling post-recycle; usable as an ad-hoc restore source within a session.
- `safety-snapshot.db` auto-refreshes (working-tree `cp`) when the live DB row count exceeds the snapshot, with a printed `git add -f` reminder to make it durable. The patrol cron can commit the refresh periodically.

### 3.4 End-to-end verification (simulated recycle)

| Step | Command | Result |
|---|---|---|
| Stop server | `pkill -f 'bun run dev'` | 0 procs ✓ |
| Wipe DB | `rm -f db/custom.db db/custom.db-wal db/custom.db-shm` | file gone ✓ |
| Push empty schema (matches real-recycle condition) | `bun run db:push` | `413:0` ✓ |
| Restart dev server | `setsid nohup bun run dev` | booted, instrumentation fired ✓ |
| Auto-hydrate restore | (automatic) | `16984 rows from 'safety-snapshot'` ✓ |
| Seed top-up | (automatic) | `seed-cross-portal.ts` exit 0 ✓ |
| Final DB state | `bun scripts/count-db.cjs db/custom.db` | **`413:16988`** ✓ |
| Health | `GET /api/sgtx/health` | `healthy, tenants:52, trades:20` ✓ |

The DB now self-heals to canonical state on every boot, from git-committed assets alone — **no data loss across recycles**.

---

## 4. Cross-portal scenario re-verification

Sweep: `POST /api/v1/auth/demo-login {portal_id}` → `GET /api/sgtx/dashboard?tenant=<gtid>` → extract the portal's key slice. All via real demo JWTs (rate-limit ≤ 12/window respected).

| Portal | portal_id | Tenant GTID | Key slice | Count | HTTP | Status |
|---|---|---|---|---|---|---|
| Buyer (Rotterdam) | `trader-buyer` (+override) | `SGTX-EG-TRD-002140-B2C1` | `tradesAsBuyer` | 2 | 200 | ✓ |
| Seller (Strawberry) | `trader-seller` | `SGTX-EG-TRD-002139-7F3A` | `tradesAsSeller` | 18 | 200 | ✓ |
| LSP (Delta) | `lsp` | `SGTX-EG-LSP-000120-4C7D` | `shipmentsCarrier` | 2 | 200 | ✓ |
| Carrier (Maersk) | `ship` | `SGTX-EG-SHP-000031-9E8F` | `shipmentsCarrier` | 8 | 200 | ✓ |
| Lab (Cairo Analytical) | `lab` | `SGTX-EG-LAB-000014-6F4D` | `labTests` | 6 | 200 | ✓ |
| QC (Nile) | `qc` | `SGTX-EG-QC-000022-8A1C` | `qcInspections` | 3 | 200 | ✓ |
| Customs (Pyramid) | `cbr` | `SGTX-EG-CBR-000009-5E7B` | `customsDecls` | 6 | 200 | ✓ |
| Bank (CIB) | `bank` | `SGTX-EG-BNK-000007-1F8D` | `openFinancingRequests` | 3 | 200 | ✓ |
| **PFI (Sovereign Capital)** | `pfi` | `SGTX-EG-PFI-000011-3C2E` | `openFinancingRequests` | **3** | **200** | **✓ USER BUG FIXED** |
| Gov (ECA) | `gov` | `SGTX-EG-GOV-000001-9A0B` | `tradesAsBuyer` | 0 | 200 | expected (see §5.1) |

### 4.1 PFI targeted confirmation

The PFI dashboard's 3 `openFinancingRequests` include the canonical demo-trade request:

```json
{"requestId":"FR-20261019-001","borrowerGtid":"SGTX-EG-TRD-002139-7F3A","amountUsd":105100,"status":"RFQ_BROADCAST","ustn":"MC-20261019-001:UNLOCKED"}
{"requestId":"FR-DEMO-001","borrowerGtid":"SGTX-EG-TRD-002139-7F3A","amountUsd":50000,"status":"BIDDING_OPEN","ustn":"SGTX-EG-26-F3A-21"}
{"requestId":"FR-20260502-001","borrowerGtid":"SGTX-VN-TRD-005521-3D9E","amountUsd":100000,"status":"BIDDING_OPEN","ustn":"SGTX-8842A2B-5213D9E-…"}
```

The user's report ("I don't see the private financier") is resolved at two layers: (a) the session-6 sticky-session fix (`01da7287`) ensures the PFI portal actually opens its own workspace (not the buyer's), and (b) this session's data-loss fix ensures the seeded `FR-20261019-001` survives recycles so the PFI dashboard has data to show.

---

## 5. Remaining gaps (P3 — non-blocking)

### 5.1 GOV dashboard slice semantics (P3, design note — not a regression)

The GOV tenant's `tradesAsBuyer` slice returns 0 because GOV is not a buyer on any trade (the slice filters `buyerGtid = tenant`). The GOV IDOR allowlist (fixed in `f32f547c`) correctly grants GOV access to the dashboard endpoint, but the slice semantics are buyer-scoped. GOV oversight would surface via a dedicated gov-wide slice (e.g., `allTrades` or `regulatoryView`) — not currently implemented. **Not a bug; flagged as a P3 enhancement** for the regulator dashboard epic.

### 5.2 GitHub Dependabot alert (1 moderate, `main` branch)

`git push` output flagged: *"GitHub found 1 vulnerability on SGTX-PILOT/SGTX's default branch (1 moderate)"* → https://github.com/SGTX-PILOT/SGTX/security/dependabot/4. Not triaged this session. **Action**: review the advisory, bump the affected transitive dep (likely via `resolutions`/`overrides` in `package.json`), and push.

### 5.3 Demo buyer default GTID ≠ trade buyer (documentation)

`trader-buyer` defaults to `SGTX-DE-TRD-001234-5B6C` (European Importer GmbH, Germany), but the canonical demo trade `MC-20261019-001` has buyer = `SGTX-EG-TRD-002140-B2C1` (Rotterdam). Demo-login requires the `tenant_gtid` override to log in as the Rotterdam buyer. This is documented in the demo-login route and the seed script; not a bug. Consider seeding a trade for the DE buyer too, OR making the override the default for the `trader-buyer` portal in dev — **P3 polish**.

### 5.4 `safety-snapshot.db` durability cadence

The snapshot is refreshed in the working tree by `backup-db.sh` when the live DB grows, but making it durable requires a manual `git add -f db/backups/safety-snapshot.db && git commit`. This session committed it at 16988. Future seed additions (added to `SEED_SCRIPTS` in `db-hydrate.ts`) are themselves the durable guarantee, so the snapshot commit is belt-and-braces, not load-bearing. **Recommend**: commit the snapshot refresh quarterly or after major seed additions.

---

## 6. Audit trail

| Artifact | Location |
|---|---|
| Root-cause fix commit | `2638909c` (pushed to `origin/main`) |
| Data-loss fix code | `src/lib/sgtx/db-hydrate.ts`, `scripts/seed-cross-portal.ts`, `scripts/backup-db.sh` |
| Refreshed durable snapshot | `db/backups/safety-snapshot.db` (16984 → 16988, committed) |
| Cross-portal seed (unchanged, now auto-run) | `scripts/seed-cross-portal.ts` |
| This report | `docs/AUDIT-REPORT-SESSION7.md` |
| Prior session-6 PFI fix | `01da7287` (sticky-session + dead-button + P2 coverage) |
| Prior session-6 cross-portal audit | `docs/evidence/AUDIT-CROSS-PORTAL.md` |

---

## 7. Honesty note

Every claim in this report is either (a) verified by command output captured this session (the simulated-recycle test in §3.4, the dashboard sweep in §4, the PFI targeted check in §4.1) or (b) explicitly marked as a P3 roadmap item in §5. The root-cause fix was tested against a **real simulated recycle** (wipe + empty-schema push + boot), not just a code review. The dependabot alert (§5.2) is reported as-is from `git push` output — not triaged.

*Report generated by the SGTX COO/CTO agent — session 7. All fixes committed + pushed to `origin/main` (HEAD = `2638909c`).*
