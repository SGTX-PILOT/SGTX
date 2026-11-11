#!/bin/bash
# ═══════════════════════════════════════════════════════════════════════════════
# SGTX — DB ENSURE (idempotent, self-healing, durable) — ROOT-CAUSE FIX 2026-11-08
# ═══════════════════════════════════════════════════════════════════════════════
# PROBLEM (recurring, root cause of 2026-11-07 + 2026-11-08 patrol BLOCKED):
#   The sandbox filesystem recycles working-tree files on every session boundary.
#   db/custom.db is gitignored → wiped on every recycle. The OLD backup-db.sh
#   exited 1 ("Source database not found") the moment custom.db was missing,
#   leaving the patrol with NO restore path. The auto-hydrate (db-hydrate.ts)
#   only fires on Next.js server boot, so when the dev server is NOT running
#   during a patrol, custom.db stays missing and data appears "lost".
#
# FIX: this script is the SINGLE durable restore entry-point. It guarantees
#   db/custom.db exists and is non-empty BEFORE any other script touches it.
#   Restore priority (durable-first):
#     1. db/backups/latest.db        — freshest rolling copy (working-tree)
#     2. db/backups/safety-snapshot.db — git-committed, survives recycle
#     3. `git show origin/main:...`    — recover snapshot from cloud if the
#                                        working-tree snapshot is itself wiped
#
#   It ALSO refreshes the durable safety-snapshot when the live DB has grown,
#   closing the data-loss window between backups. The git commit of the
#   refreshed snapshot is left to backup-db.sh (which prints the reminder) —
#   auto-committing from a library script would pollute history.
#
# USAGE (idempotent, safe to run any time):
#   bash scripts/ensure-db.sh                 # ensure + refresh-if-grown
#   bash scripts/ensure-db.sh --quiet         # suppress OK line
#   Called from: start-dev.sh (pre-boot), backup-db.sh (pre-backup), patrols.
# Exit codes: 0 = OK (restored or already-healthy); 1 = unrecoverable.
# ═══════════════════════════════════════════════════════════════════════════════
set -uo pipefail

PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
DB="$PROJECT_DIR/db/custom.db"
BACKUP_DIR="$PROJECT_DIR/db/backups"
SNAP="$BACKUP_DIR/safety-snapshot.db"   # durable, git-committed
LATEST="$BACKUP_DIR/latest.db"          # freshest rolling copy (working-tree)
QUIET="${1:-}"

mkdir -p "$BACKUP_DIR"

# ── 0. INTEGRITY GUARD (root-cause fix 2026-11-11) ────────────────────────────
# Runs BEFORE any restore decision. If the live DB exists and has lost tables
# or rows vs the durable high-water manifest, it archives forensic evidence and
# exits 2 — the loss is NEVER silent and the shrunken DB is preserved before a
# restore could overwrite it. ensure-db then refuses to proceed (fail-loud).
node "$PROJECT_DIR/scripts/db-integrity-guard.cjs" --update
GUARD_RC=$?
if [ "$GUARD_RC" = "2" ]; then
  echo "[ensure-db] ✗ INTEGRITY GUARD BLOCKED: data loss detected — see db/backups/loss-reports/. Restore skipped."
  exit 1
elif [ "$GUARD_RC" = "3" ]; then
  echo "[ensure-db] ⚠ integrity guard errored (non-fatal, continuing)"
fi

# ── Helper: count tables:rows in a SQLite file (prints "T:R" or "0:0") ─────────
count_stats() { # $1 = db file path
  [ -f "$1" ] || { echo "0:0"; return; }
  bun -e "
import { createClient } from '@libsql/client';
try {
  const c = createClient({ url: 'file:$1' });
  const t = await c.execute(\"SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_prisma_%' AND name != '_sgtx_integrity'\");
  let n = 0;
  for (const r of t.rows) { try { n += Number((await c.execute('SELECT COUNT(*) AS n FROM \"' + r.name + '\"')).rows[0].n); } catch {} }
  console.log(t.rows.length + ':' + n); c.close();
} catch { console.log('0:0'); }
" 2>/dev/null || echo "0:0"
}

# ── Helper: recover safety-snapshot.db from git origin if working-tree wiped ──
recover_snapshot_from_git() {
  if [ -f "$SNAP" ]; then return 0; fi
  echo "[ensure-db] safety-snapshot.db missing in working tree → recovering from origin/main"
  if git -C "$PROJECT_DIR" show "origin/main:db/backups/safety-snapshot.db" > "$SNAP" 2>/dev/null; then
    echo "[ensure-db] ✓ recovered safety-snapshot.db from origin/main"
    return 0
  fi
  # Last resort: recover from local HEAD (committed but not pushed)
  if git -C "$PROJECT_DIR" show "HEAD:db/backups/safety-snapshot.db" > "$SNAP" 2>/dev/null; then
    echo "[ensure-db] ✓ recovered safety-snapshot.db from local HEAD (origin unreachable)"
    return 0
  fi
  echo "[ensure-db] ✗ could not recover safety-snapshot.db from git"
  return 1
}

# ── 1. ENSURE custom.db exists & is non-empty; restore from durable sources ───
NEEDS_RESTORE=0
if [ ! -f "$DB" ]; then
  echo "[ensure-db] custom.db MISSING (sandbox recycle wiped it) → restore required"
  NEEDS_RESTORE=1
else
  LIVE_STATS=$(count_stats "$DB")
  LIVE_ROWS="${LIVE_STATS##*:}"
  if [ "$LIVE_ROWS" = "0" ] 2>/dev/null || [ -z "$LIVE_ROWS" ]; then
    echo "[ensure-db] custom.db present but EMPTY (0 rows) → restore required"
    NEEDS_RESTORE=1
  fi
fi

if [ "$NEEDS_RESTORE" = "1" ]; then
  # Make sure the durable snapshot itself exists (recover from git if wiped)
  recover_snapshot_from_git || true

  SNAP_STATS=$(count_stats "$SNAP"); SNAP_ROWS="${SNAP_STATS##*:}"

  # Pick the freshest available source: latest.db (if it has more rows) else snapshot
  SRC=""; SRC_LABEL=""; SRC_ROWS=0
  if [ -f "$LATEST" ]; then
    LAT_STATS=$(count_stats "$LATEST"); LAT_ROWS="${LAT_STATS##*:}"
    if [ "$LAT_ROWS" -gt "${SNAP_ROWS:-0}" ] 2>/dev/null && [ "$LAT_ROWS" -gt 0 ] 2>/dev/null; then
      SRC="$LATEST"; SRC_LABEL="latest.db"; SRC_ROWS="$LAT_ROWS"
    fi
  fi
  if [ -z "$SRC" ] && [ -f "$SNAP" ] && [ "${SNAP_ROWS:-0}" -gt 0 ] 2>/dev/null; then
    SRC="$SNAP"; SRC_LABEL="safety-snapshot.db (git-committed/durable)"; SRC_ROWS="$SNAP_ROWS"
  fi
  if [ -z "$SRC" ]; then
    echo "[ensure-db] ✗ NO durable restore source available — unrecoverable"
    exit 1
  fi

  cp -f "$SRC" "$DB"
  echo "[ensure-db] ✓ custom.db restored from $SRC_LABEL ($SRC_ROWS rows)"
fi

# ── 2. REFRESH durable snapshot when live DB has grown (closes data-loss window)
LIVE_STATS=$(count_stats "$DB"); LIVE_ROWS="${LIVE_STATS##*:}"
SNAP_STATS=$(count_stats "$SNAP"); SNAP_ROWS="${SNAP_STATS##*:}"
if [ "$LIVE_ROWS" -gt "${SNAP_ROWS:-0}" ] 2>/dev/null && [ "$LIVE_ROWS" -gt 0 ] 2>/dev/null; then
  cp -f "$DB" "$SNAP"
  # Advance the high-water manifest AFTER the snapshot copy so the snapshot
  # file itself carries the new embedded manifest row (belt and braces).
  node "$PROJECT_DIR/scripts/db-integrity-guard.cjs" --update >/dev/null 2>&1 || true
  echo "[ensure-db] ✓ safety-snapshot.db refreshed ($SNAP_ROWS → $LIVE_ROWS rows)"
  echo "[ensure-db]   ⚠ make durable: git add -f db/backups/safety-snapshot.db db/backups/integrity-manifest.json && git commit -m 'chore(db): refresh safety-snapshot' && git push origin main"
fi

# ── 3. SCHEMA GUARD (2026-11-11 root-cause: partial-deletion detection) ───────
# The row-count check above cannot catch PARTIAL deletion (a dropped table
# while other data survives). This guard diffs every Prisma model against
# actual SQLite tables and FAILS HARD on any missing table. This is the
# "never happen again" gate the owner mandated. See scripts/schema-guard.mjs.
if [ -f "$PROJECT_DIR/scripts/schema-guard.mjs" ]; then
  if ! bun run "$PROJECT_DIR/scripts/schema-guard.mjs" --quiet --db "$DB" >/tmp/sg-guard.out 2>&1; then
    cat /tmp/sg-guard.out
    echo "[ensure-db] ✗ SCHEMA GUARD FAILED — partial schema loss detected; restore incomplete"
    echo "[ensure-db] → the durable snapshot itself is corrupted; manual intervention required"
    exit 1
  fi
  GUARD_OUT="$(cat /tmp/sg-guard.out)"
  [ -n "$GUARD_OUT" ] && echo "[ensure-db] $GUARD_OUT"
fi

[ "$QUIET" = "--quiet" ] || echo "[ensure-db] OK: custom.db = ${LIVE_STATS}"
exit 0
