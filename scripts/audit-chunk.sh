#!/usr/bin/env bash
# SGTX — audit chunk runner: guarantees the dev server is alive for the whole
# chunk by (re)launching the watchdog inside the same tool-call process group
# as the audit itself. The sandbox reaps background processes between tool
# calls, so anything that must survive a long audit chunk has to be started
# together with the chunk. The audit's own state file makes chunks resumable.
set -u
cd "$(dirname "$0")/.." || exit 1

HEALTH="http://127.0.0.1:3000/api/sgtx/health"

ensure_watchdog() {
  if ! pgrep -f 'dev-watchdog.sh' >/dev/null 2>&1; then
    echo "[chunk] watchdog absent → launching"
    setsid nohup bash scripts/dev-watchdog.sh > /tmp/sgtx-watchdog-stdout.log 2>&1 < /dev/null &
    sleep 3
  fi
}

wait_healthy() {
  local deadline=$((SECONDS + 90))
  while [ $SECONDS -lt $deadline ]; do
    local code
    code=$(curl -s -o /dev/null -w "%{http_code}" --max-time 5 "$HEALTH" 2>/dev/null || echo 000)
    if [ "$code" = "200" ]; then return 0; fi
    sleep 5
  done
  return 1
}

ensure_watchdog
if ! wait_healthy; then
  echo "[chunk] ✗ server not healthy after 90s — aborting chunk (state preserved)"
  exit 1
fi
echo "[chunk] server healthy — running audit chunk"
exec node scripts/api-audit.cjs --max-seconds "${1:-500}"
