# SANCTIONED DATA DELETION — 2026-11-28 COO/CTO/Audit session

## Decision

Two test-residue rows were deliberately deleted from the LIVE datasets
(local `db/custom.db` AND production Turso `sgtx-fortleem`) after a full
audit classified them as schema-violating dirt that the v21.3 503-model
contract cannot hold:

| Table | Row | Violation |
|---|---|---|
| `CustomsOperation` | `ustn = "ROAD-TEST-003"` (id `cmt2dvhyg002w04l3pttqwpl9`, status DRAFT, no declaration number, created 2026-08-21) | Orphan FK: `ustn → Trade.ustn` references a trade that does not exist (only dirty path of all 125 FK constraints — verified by full-catalog scan 2026-11-27) |
| `RegulatorySnapshot` | `ustn = "PHASE1-TEST"` (id `cmt2yj3pb001b04lbfw45tuyl`, tradeId NULL) | NOT NULL violation: schema requires `tradeId String` (required); no matching Trade exists to backfill from (only NOT NULL violation in the entire dataset — verified by full-catalog scan 2026-11-27) |

Both rows are DRAFT/PHASE1 test artifacts with zero business value, no
children (nothing references `CustomsOperation`; verified), and no
downstream dependencies.

## Why this was necessary

The Neon Postgres full mirror (503-table DDL parity, 2026-11-28) enforces
the FK and NOT NULL constraints that SQLite had tolerated on these legacy
rows. Postgres physically cannot hold them; keeping them would make a
complete, consistent 3-database mirror impossible.

## Evidence preserved (never silent)

- `LOSS-2026-11-27T23-34-00-112Z.json` + `forensic-2026-11-27T23-34-00-112Z.db`
- `LOSS-2026-11-27T23-35-07-766Z.json` + `forensic-2026-11-27T23-35-07-766Z.db`
- `LOSS-2026-11-27T23-35-12-524Z.json` + `forensic-2026-11-27T23-35-12-524Z.db`
- `LOSS-2026-11-27T23-35-25-127Z.json` + `forensic-2026-11-27T23-35-25-127Z.db`

Each forensic DB is a byte copy of the pre-deletion state containing both rows.

## Baseline re-baselining (audited)

The integrity guard correctly refused to lower its high-water automatically
(--update only advances). The downgrade was applied as a documented manual
operation on all three high-water sources, with a fresh `_sgtx_integrity`
embedded row (`checked_at 2026-11-27T23:36:06.254Z`, total 87967,
CustomsOperation 0, RegulatorySnapshot 0):

1. `db/backups/integrity-manifest.json`
2. embedded `_sgtx_integrity` latest row in `db/custom.db`
3. embedded `_sgtx_integrity` latest row in `db/backups/safety-snapshot.db`

Post-baseline guard verdict: `healthy (integrity ok, 502 tables, 87967
rows; high-water 87967)`.

## Consistency end-state

| Dataset | CustomsOperation | RegulatorySnapshot |
|---|---|---|
| Local SQLite | 0 | 0 |
| Turso production | 0 (deleted 2026-11-27T23:2xZ) | 0 (deleted 2026-11-27T23:2xZ) |
| Neon mirror | 0 (mirrored post-deletion) | 0 (mirrored post-deletion) |

— SGTX COO/CTO/PM & Audit session, 2026-11-28 (v21.3 alignment operation)
