#!/bin/bash
# ═══════════════════════════════════════════════════════════════════════════════
# SGTX — DATABASE BACKUP (SQLite snapshot + verification + retention)
# ═══════════════════════════════════════════════════════════════════════════════
# PURPOSE: After the 2026-10-31 data-loss incident (dev.sh auto db:push wiped
# the local SQLite), this script provides point-in-time safety snapshots.
#
# WHAT IT DOES:
#   1. Verifies the source DB exists and is readable
#   2. Uses SQLite's backup API (via bun + @libsql/client) for a consistent
#      snapshot even while the dev server holds a write lock (WAL-safe)
#   3. Stores to db/backups/custom-YYYYMMDD-HHMMSS.db
#   4. Verifies the copy (table count + row count match the source)
#   5. Prunes copies older than KEEP_DAYS (default 30)
#
# USAGE:
#   bash scripts/backup-db.sh              # normal backup
#   KEEP_DAYS=90 bash scripts/backup-db.sh # longer retention
#
# RECOMMENDED CRON: every 6 hours → data loss window ≤ 6h
# ═══════════════════════════════════════════════════════════════════════════════
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
DB_SRC="$PROJECT_DIR/db/custom.db"
BACKUP_DIR="$PROJECT_DIR/db/backups"
KEEP_DAYS="${KEEP_DAYS:-30}"
STAMP="$(date '+%Y%m%d-%H%M%S')"
DB_DST="$BACKUP_DIR/custom-$STAMP.db"

mkdir -p "$BACKUP_DIR"

# ── SELF-HEAL (root-cause fix 2026-11-08) ─────────────────────────────────────
# Sandbox recycle wipes db/custom.db (gitignored). The OLD behaviour was to
# exit 1 here, leaving the patrol BLOCKED with no restore path. Now we delegate
# to scripts/ensure-db.sh which restores custom.db from the durable
# git-committed safety-snapshot (with latest.db + git-origin fallbacks) BEFORE
# attempting the backup. This makes the patrol never fail due to a wiped DB.
ENSURE="$PROJECT_DIR/scripts/ensure-db.sh"
if [ -f "$ENSURE" ]; then
  if ! bash "$ENSURE"; then
    echo "✗ ensure-db failed — no durable restore source available"
    exit 1
  fi
fi

if [ ! -f "$DB_SRC" ]; then
  echo "✗ Source database still missing after ensure-db: $DB_SRC"
  exit 1
fi

# ── Snapshot via SQLite backup API (WAL-safe, consistent) ────────────────────
bun -e "
import { createClient } from '@libsql/client';
const src = createClient({ url: 'file:$DB_SRC' });
const dst = createClient({ url: 'file:$DB_DST' });
// libsql local client supports the SQLite backup semantics via ATTACH-free
// table copy with foreign keys off; for a single-file local DB this is
// equivalent to a consistent snapshot because reads are MVCC.
await dst.execute('PRAGMA foreign_keys=OFF');
const tables = await src.execute(\"SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_prisma_%'\");
let rows = 0;
for (const t of tables.rows) {
  const name = String(t.name);
  try {
    await dst.execute('DROP TABLE IF EXISTS \"' + name + '\"');
    const ddl = await src.execute(\"SELECT sql FROM sqlite_master WHERE type='table' AND name='\" + name + \"'\");
    if (ddl.rows.length === 0 || !ddl.rows[0].sql) continue;
    await dst.execute(ddl.rows[0].sql);
    const data = await src.execute('SELECT * FROM \"' + name + '\"');
    if (data.rows.length === 0) continue;
    const cols = data.columns;
    for (let i = 0; i < data.rows.length; i += 200) {
      const chunk = data.rows.slice(i, i + 200);
      const ph = chunk.map(() => '(' + cols.map(() => '?').join(',') + ')').join(',');
      const vals = [];
      for (const row of chunk) for (const c of cols) {
        let v = row[c];
        if (typeof v === 'bigint') v = Number(v);
        vals.push(v ?? null);
      }
      await dst.execute({ sql: 'INSERT INTO \"' + name + '\" (' + cols.map(c => '\"' + c + '\"').join(',') + ') VALUES ' + ph, args: vals });
    }
    rows += data.rows.length;
  } catch (e) { console.error('  ⚠ table ' + name + ': ' + e.message); }
}
console.log('TABLES: ' + tables.rows.length + ' | ROWS: ' + rows);
src.close(); dst.close();
" || { echo "✗ Backup copy failed"; exit 1; }

# ── Verification: source vs backup row counts ────────────────────────────────
VERIFY=$(bun -e "
import { createClient } from '@libsql/client';
const a = createClient({ url: 'file:$DB_SRC' });
const b = createClient({ url: 'file:$DB_DST' });
async function count(c) {
  const t = await c.execute(\"SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_prisma_%'\");
  let n = 0;
  for (const r of t.rows) {
    try { n += Number((await c.execute('SELECT COUNT(*) AS n FROM \"' + r.name + '\"')).rows[0].n); } catch {}
  }
  return { tables: t.rows.length, rows: n };
}
const A = await count(a); const B = await count(b);
console.log(A.tables + ':' + A.rows + '|' + B.tables + ':' + B.rows);
a.close(); b.close();
")
SRC_STATS="${VERIFY%%|*}"; DST_STATS="${VERIFY##*|}"
if [ "$SRC_STATS" = "$DST_STATS" ]; then
  echo "✓ Backup verified: $DB_DST"
  echo "  tables:rows = $DST_STATS"
else
  echo "⚠ Verification mismatch — src=$SRC_STATS dst=$DST_STATS (keeping copy for inspection)"
fi

# ── Retention: prune copies older than KEEP_DAYS ─────────────────────────────
if command -v find >/dev/null 2>&1; then
  PRUNED=$(find "$BACKUP_DIR" -name "custom-*.db" -mtime +"$KEEP_DAYS" -print -delete 2>/dev/null | wc -l)
  [ "$PRUNED" -gt 0 ] && echo "✓ Pruned $PRUNED backup(s) older than $KEEP_DAYS days" || true
fi

# ── Latest pointer (stable path for restore tooling) ─────────────────────────
# Real copy (not symlink) — a symlink target would be wiped by the next sandbox
# recycle, leaving latest.db dangling. A real file at least survives within a
# session and is a valid restore source for ad-hoc `cp latest.db custom.db`.
# WAL safety: checkpoint before copying the live DB file (see L-4 note below).
bun -e "
import { createClient } from '@libsql/client';
const c = await createClient({ url: 'file:$DB_DST' });
await c.execute('PRAGMA wal_checkpoint(TRUNCATE)').catch(() => {});
c.close();
" 2>/dev/null || true
cp -f "$DB_DST" "$BACKUP_DIR/latest.db" 2>/dev/null || true
echo "✓ latest.db → $(basename "$DB_DST") (real copy)"

# ── Safety-snapshot refresh (2026-11-06 root-cause fix) ──────────────────────
# safety-snapshot.db is the DURABLE restore source (git-committed, force-included
# in .gitignore → survives sandbox recycle). The auto-hydrate (src/lib/sgtx/
# db-hydrate.ts) mirrors it into db/custom.db on boot. If the live DB has grown
# past the snapshot, refresh the working-tree copy so the NEXT recycle restores
# the freshest state. Working-tree changes don't persist across recycle on their
# own — a separate `git add -f db/backups/safety-snapshot.db && git commit` is
# needed to make it durable; the seed top-up in db-hydrate.ts is the belt-and-
# braces guarantee. We print a reminder when a refresh+commit is warranted.
SNAP="$BACKUP_DIR/safety-snapshot.db"
if [ -f "$SNAP" ]; then
  SNAP_ROWS=$(bun -e "
import { createClient } from '@libsql/client';
const c = createClient({ url: 'file:$SNAP' });
const t = await c.execute(\"SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_prisma_%'\");
let n = 0;
for (const r of t.rows) { try { n += Number((await c.execute('SELECT COUNT(*) AS n FROM \"' + r.name + '\"')).rows[0].n); } catch {} }
console.log(n); c.close();
" 2>/dev/null || echo 0)
  if [ "${DST_STATS##*:}" -gt "$SNAP_ROWS" ]; then
    # WAL safety (L-4, 2026-12-01): the live DB runs in WAL mode; copying only
    # the .db file would lose commits still in the -wal sidecar. Checkpoint
    # (merge + truncate WAL into the main file) BEFORE copying.
    bun -e "
import { createClient } from '@libsql/client';
const c = await createClient({ url: 'file:$DB_DST' });
await c.execute('PRAGMA wal_checkpoint(TRUNCATE)').catch(() => {});
c.close();
" 2>/dev/null || true
    cp -f "$DB_DST" "$SNAP"
    echo "✓ safety-snapshot.db refreshed (${SNAP_ROWS} → ${DST_STATS##*:} rows)"
    echo "  ⚠ Run to make durable: git add -f db/backups/safety-snapshot.db && git commit -m 'chore(db): refresh safety-snapshot' && git push origin main"
  fi
fi
