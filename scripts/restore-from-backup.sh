#!/bin/bash
# ═══════════════════════════════════════════════════════════════════════════════
# SGTX — RESTORE LOCAL DATABASE FROM BACKUP SNAPSHOT
# ═══════════════════════════════════════════════════════════════════════════════
# Restores db/custom.db from the newest backup in db/backups/ (or an explicit
# path). Stops nothing automatically — the dev server SHOULD be stopped first:
#
#   pkill -f "next dev"; bash scripts/restore-from-backup.sh
#   bash scripts/restore-from-backup.sh db/backups/custom-20261031-224611.db
#
# Priority order when the local backups are stale or missing:
#   1. This script (newest local snapshot)
#   2. bun run scripts/restore-from-turso.ts (authoritative remote mirror)
# ═══════════════════════════════════════════════════════════════════════════════
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
SRC="${1:-}"
DB_DST="$PROJECT_DIR/db/custom.db"

if [ -z "$SRC" ]; then
  if [ -f "$PROJECT_DIR/db/backups/latest.db" ]; then
    SRC="$PROJECT_DIR/db/backups/latest.db"
  else
    # newest custom-*.db
    SRC=$(ls -t "$PROJECT_DIR"/db/backups/custom-*.db 2>/dev/null | head -1 || true)
  fi
fi

if [ -z "$SRC" ] || [ ! -f "$SRC" ]; then
  echo "✗ No backup found in db/backups/. Falling back to remote restore:"
  exec bun run "$PROJECT_DIR/scripts/restore-from-turso.ts"
fi

# Resolve symlink if latest.db
SRC=$(readlink -f "$SRC" 2>/dev/null || echo "$SRC")

echo "Restoring: $SRC → $DB_DST"
cp "$SRC" "$DB_DST"
echo "✓ Restored $(basename "$SRC") to db/custom.db"
echo "  Restart the dev server when ready."
