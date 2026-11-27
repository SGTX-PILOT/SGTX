#!/bin/bash
# ═══════════════════════════════════════════════════════════════════════════════
# SGTX — GIT FORWARD-ONLY GUARD (anti-rollback)
# POLICY (owner directive 2026-11-03): the repo must NEVER roll back to an older
# commit. This guard runs at dev-server start and blocks any state where HEAD
# is behind origin/main (auto fast-forwards when safe) or diverged (hard stop).
# ═══════════════════════════════════════════════════════════════════════════════
set -uo pipefail
PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$PROJECT_DIR"

# Remote URL must embed auth (configured); fetch quietly, offline-tolerant.
git fetch origin main --quiet 2>/dev/null || true

LOCAL="$(git rev-parse HEAD 2>/dev/null)"
REMOTE="$(git rev-parse origin/main 2>/dev/null)"

if [ -z "$REMOTE" ]; then
  echo "[git-guard] WARN: cannot resolve origin/main (offline?) — continuing on $LOCAL"
  exit 0
fi

if [ "$LOCAL" = "$REMOTE" ]; then
  echo "[git-guard] OK: HEAD == origin/main ($LOCAL)"
  exit 0
fi

# HEAD strictly behind origin/main → auto fast-forward (forward-only, never reset)
if git merge-base --is-ancestor "$LOCAL" "$REMOTE"; then
  echo "[git-guard] HEAD is BEHIND origin/main — fast-forwarding (forward-only policy)"
  if git merge --ff-only origin/main >/dev/null 2>&1; then
    echo "[git-guard] OK: advanced to $(git rev-parse --short HEAD)"
    exit 0
  else
    echo "[git-guard] FAIL: fast-forward blocked by dirty tree — manual intervention required"
    exit 1
  fi
fi

# HEAD ahead (unpushed local commits) → allowed, but flag for push
if git merge-base --is-ancestor "$REMOTE" "$LOCAL"; then
  echo "[git-guard] INFO: HEAD is AHEAD of origin/main by $(git rev-list --count origin/main..HEAD) commit(s) — push soon"
  exit 0
fi

echo "[git-guard] FAIL: HEAD and origin/main have DIVERGED — rollback forbidden; resolve by merging origin/main forward"
exit 1
