#!/bin/bash
# ═══════════════════════════════════════════════════════════════════════════════
# SGTX — SUPERVISED DEV SERVER (tini-adopted, keep-alive, git forward-only)
# Anti-rollback policy (owner directive 2026-11-03): the dev server must NEVER
# boot on code older than origin/main. git-guard.sh blocks diverged/rolled-back
# states and fast-forwards automatically when safely behind.
#
# KEEP-ALIVE HARDENING (2026-11-03): the previous 5s/3s loop was killing the
# server DURING legitimate long compiles (Turbopack on-demand compilation of
# multi-MB chunks + heavy Prisma queries can block the event loop >3s). The
# kill-restart-recompile cycle amplified load (122% CPU thrash) and left every
# browser request hung mid-flight (ChunkLoadError + stuck skeletons).
# New policy: 10s health timeout × 3 consecutive failures before restart.
# ═══════════════════════════════════════════════════════════════════════════════
cd /home/z/my-project
export NEXT_TELEMETRY_DISABLED=1

HEALTH_URL="http://127.0.0.1:3000/api/sgtx/health"
FAIL_THRESHOLD=3
fail_count=0

start_server() {
  # ── FORWARD-ONLY GIT GUARD (runs on every (re)start) ──────────────────────
  if ! bash scripts/git-guard.sh >> .zscripts/git-guard.log 2>&1; then
    echo "[$(date '+%F %T')] git-guard BLOCKED server start — see .zscripts/git-guard.log" >> dev.log
    return 1
  fi
  nohup node node_modules/.bin/next dev -p 3000 > dev.log 2>&1 < /dev/null &
}

# Start server
start_server || exit 1

# Wait for health (generous initial warm-up: first compile is slow)
for i in $(seq 1 45); do
  sleep 2
  if curl -s -o /dev/null -w "%{http_code}" --max-time 12 "$HEALTH_URL" 2>/dev/null | grep -q "200"; then
    echo "Server healthy after $((i*2))s"
    break
  fi
done

# Keep-alive loop: only restart after 3 CONSECUTIVE failed checks (12s each)
# — single slow responses during compile no longer trigger a kill.
while true; do
  sleep 10
  H=$(curl -s -o /dev/null -w "%{http_code}" --max-time 12 "$HEALTH_URL" 2>/dev/null)
  if [ "$H" = "200" ]; then
    fail_count=0
  else
    fail_count=$((fail_count + 1))
    echo "[$(date '+%F %T')] health=$H ($fail_count/$FAIL_THRESHOLD)" >> .zscripts/supervisor-events.log
    if [ "$fail_count" -ge "$FAIL_THRESHOLD" ]; then
      echo "[$(date '+%F %T')] restarting dev server after $FAIL_THRESHOLD consecutive failures" >> .zscripts/supervisor-events.log
      pkill -9 -f "next dev" 2>/dev/null
      pkill -9 -f "next-server" 2>/dev/null
      sleep 2
      start_server || true
      fail_count=0
      sleep 25
    fi
  fi
done
