#!/bin/bash
# ═══════════════════════════════════════════════════════════════════════════════
# SGTX — GIT OBSERVABILITY GUARD (v2 — READ-ONLY, 2026-12-01)
# ═══════════════════════════════════════════════════════════════════════════════
# HISTORY / ROOT CAUSE (audit finding: silent branch switching):
#   v1 of this guard implemented an "anti-rollback" policy that performed
#   `git merge --ff-only origin/main` whenever HEAD was an ancestor of
#   origin/main — ON ANY BRANCH. Combined with the dev supervisor invoking
#   this guard on every server (re)start, a feature branch whose tip was an
#   ancestor of origin/main was silently fast-forwarded onto a main commit.
#   This was one of two in-repo root causes of the "silently checked out
#   main" defect (the other: restore-env.sh §6 `git pull --ff-only`).
#
# POLICY (owner directive 2026-12-01 — independent acceptance audit §3):
#   NO server restart, test runner, or automation script may change
#   branches or move any git ref automatically. This guard is now strictly
#   READ-ONLY: it reports branch identity and drift status and exits.
#   It never merges, pulls, checks out, resets, or pushes.
#   Drift remediation is a HUMAN decision, performed manually.
# ═══════════════════════════════════════════════════════════════════════════════
set -uo pipefail
PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$PROJECT_DIR"

BRANCH="$(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo "detached")"
LOCAL="$(git rev-parse HEAD 2>/dev/null)"

echo "[git-guard] branch=$BRANCH head=${LOCAL:0:8}"

# Optional connectivity hint only — fetch is a network read, never a mutation
# of local refs beyond remote-tracking refs (which carry no working-tree state).
if [ "${SGTX_GIT_GUARD_FETCH:-0}" = "1" ]; then
  git fetch origin --quiet 2>/dev/null || true
fi

REMOTE="$(git rev-parse origin/main 2>/dev/null)"

if [ -z "$REMOTE" ]; then
  echo "[git-guard] INFO: cannot resolve origin/main (offline / not fetched) — reporting only"
  exit 0
fi

if [ "$LOCAL" = "$REMOTE" ]; then
  echo "[git-guard] INFO: HEAD == origin/main ($LOCAL)"
  exit 0
fi

if git merge-base --is-ancestor "$LOCAL" "$REMOTE" 2>/dev/null; then
  echo "[git-guard] INFO: HEAD is BEHIND origin/main by $(git rev-list --count HEAD..origin/main) commit(s)."
  echo "[git-guard] INFO: no automatic action taken (read-only policy)."
  echo "[git-guard] INFO: to update manually: git switch main && git pull --ff-only origin main"
  exit 0
fi

if git merge-base --is-ancestor "$REMOTE" "$LOCAL" 2>/dev/null; then
  echo "[git-guard] INFO: HEAD is AHEAD of origin/main by $(git rev-list --count origin/main..HEAD) commit(s) — normal for feature/audit branches"
  exit 0
fi

echo "[git-guard] WARN: HEAD and origin/main have DIVERGED — manual resolution required (no automatic action)"
exit 0
