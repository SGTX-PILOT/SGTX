#!/bin/bash
# ═══════════════════════════════════════════════════════════════════════════
# SGTX — db-push guard (root-cause fix for destructive schema truncation)
# ═══════════════════════════════════════════════════════════════════════════
# PROBLEM: the schema-guard (scripts/schema-guard.mjs) runs at server STARTUP
# and in ensure-db.sh, but NOT before `prisma db push`. So the sequence
# "edit schema (truncate) → bun run db:push" bypasses the guard entirely —
# Prisma silently drops every table not in the (truncated) schema, destroying
# data BEFORE the next startup guard can catch it. This is exactly how the
# 2026-11-11 CargoX-remediation incident destroyed 242 tables / 16,300 rows
# from the live SQLite DB.
#
# FIX: this wrapper intercepts `bun run db:push`. It diffs the SET of model
# names in the working-tree schema vs HEAD. If any model present in HEAD is
# MISSING from the working tree, it REFUSES to push (exit 1) — because Prisma
# db push would DROP the corresponding table + all its data. Adding models is
# always allowed; removing/renaming models requires SGTX_DB_PUSH_FORCE=1.
#
# This makes the guard PREVENTIVE (before the destructive action) rather than
# merely DETECTIVE (after startup, when the data is already gone).
# ═══════════════════════════════════════════════════════════════════════════
set -euo pipefail
cd /home/z/my-project

# ── Extract model names from a schema source (stdin) ──
extract_models() {
  grep "^model " | awk '{print $2}' | sort -u
}

WT_MODELS=$(grep "^model " prisma/schema.prisma | awk '{print $2}' | sort -u)
HEAD_MODELS=$(git show HEAD:prisma/schema.prisma 2>/dev/null | grep "^model " | awk '{print $2}' | sort -u || echo "")

# Models in HEAD that are MISSING from the working tree (= would be dropped).
if [ -n "$HEAD_MODELS" ]; then
  REMOVED=$(comm -23 <(echo "$HEAD_MODELS") <(echo "$WT_MODELS"))
else
  REMOVED=""
fi

WT_COUNT=$(echo "$WT_MODELS" | grep -c . || echo 0)
HEAD_COUNT=$(echo "$HEAD_MODELS" | grep -c . || echo 0)

if [ -n "${SGTX_DB_PUSH_FORCE:-}" ] && [ "${SGTX_DB_PUSH_FORCE}" = "1" ]; then
  if [ -n "$REMOVED" ]; then
    echo "⚠⚠ SGTX DB-PUSH GUARD: SGTX_DB_PUSH_FORCE=1 set — PROCEEDING despite model removal(s):"
    echo "$REMOVED" | sed 's/^/    - /'
    echo "  (--accept-data-loss will be added to the push command)"
    exec npx prisma db push --accept-data-loss "$@"
  fi
fi

if [ -n "$REMOVED" ]; then
  echo ""
  echo "✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗"
  echo "✗ SGTX DB-PUSH GUARD: REFUSING to push — working-tree schema is MISSING model(s) vs HEAD:"
  echo "$REMOVED" | sed 's/^/✗    - /'
  echo "✗"
  echo "✗  HEAD models: $HEAD_COUNT | working-tree models: $WT_COUNT"
  echo "✗  prisma db push would DROP the corresponding table(s) + ALL their data."
  echo "✗"
  echo "✗  If this removal is INTENTIONAL (e.g. a deliberate schema reduction"
  echo "✗  with sign-off), set SGTX_DB_PUSH_FORCE=1 and re-run. Otherwise:"
  echo "✗    git checkout HEAD -- prisma/schema.prisma   # restore the schema"
  echo "✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗"
  exit 1
fi

echo "✓ SGTX db-push guard: no models removed vs HEAD (HEAD=$HEAD_COUNT, working-tree=$WT_COUNT)"
exec npx prisma db push "$@"
