#!/bin/bash
# SGTX Turso (production cloud) db push. Guarded by db-push-guard.sh to
# prevent a truncated working-tree schema from dropping cloud tables.
cd /home/z/my-project

# ── Pre-push guard: refuse if working-tree schema drops models vs HEAD ──
# (Same root-cause fix as the local db:push wrapper — a truncated schema must
# never be pushed to ANY target, local SQLite OR production Turso cloud.)
WT_MODELS=$(grep "^model " prisma/schema.prisma | awk '{print $2}' | sort -u)
HEAD_MODELS=$(git show HEAD:prisma/schema.prisma 2>/dev/null | grep "^model " | awk '{print $2}' | sort -u || echo "")
REMOVED=$(comm -23 <(echo "$HEAD_MODELS") <(echo "$WT_MODELS") 2>/dev/null || echo "")
if [ -n "$REMOVED" ] && [ "${SGTX_DB_PUSH_FORCE:-}" != "1" ]; then
  echo "✗✗ SGTX Turso db-push GUARD: REFUSING — working-tree schema missing model(s) vs HEAD:"
  echo "$REMOVED" | sed 's/^/    - /'
  echo "  prisma db push would DROP the corresponding Turso cloud table(s)."
  echo "  If intentional, set SGTX_DB_PUSH_FORCE=1. Otherwise: git checkout HEAD -- prisma/schema.prisma"
  exit 1
fi

: "${TURSO_AUTH_TOKEN:?TURSO_AUTH_TOKEN env var required (hardcoded token was revoked — 401)}"
export DATABASE_URL="libsql://sgtx-fortleem.aws-us-east-1.turso.io?authToken=$TURSO_AUTH_TOKEN"
# Use prisma with the adapter via npx
npx prisma db push --schema prisma/schema.prisma --accept-data-loss 2>&1
