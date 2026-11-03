#!/bin/bash
# ═══════════════════════════════════════════════════════════════════════════════
# SGTX — SUPERVISED DEV SERVER (tini-adopted, keep-alive, git forward-only)
# Anti-rollback policy (owner directive 2026-11-03): the dev server must NEVER
# boot on code older than origin/main. git-guard.sh blocks diverged/rolled-back
# states and fast-forwards automatically when safely behind.
# ═══════════════════════════════════════════════════════════════════════════════
cd /home/z/my-project
export NEXT_TELEMETRY_DISABLED=1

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

# Wait for health
for i in $(seq 1 30); do
  sleep 2
  if curl -s -o /dev/null -w "%{http_code}" --max-time 3 http://127.0.0.1:3000/api/sgtx/health 2>/dev/null | grep -q "200"; then
    echo "Server healthy after $((i*2))s"
    break
  fi
done

# Keep-alive loop: restart if dead (guard re-checked on every restart)
while true; do
  sleep 5
  H=$(curl -s -o /dev/null -w "%{http_code}" --max-time 3 http://127.0.0.1:3000/api/sgtx/health 2>/dev/null)
  if [ "$H" != "200" ]; then
    pkill -9 -f "next dev" 2>/dev/null
    pkill -9 -f "next-server" 2>/dev/null
    sleep 1
    start_server || true
    sleep 8
  fi
done
