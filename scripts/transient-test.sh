#!/bin/bash
# SGTX — transient server test harness
# Starts the dev server in-background WITHIN this bash call, waits for ready,
# runs all curl tests, captures results, then kills the server. The server
# dies when this call returns (sandbox reaps it), but results are captured.
# Usage: bash scripts/transient-test.sh [extra-curl-args]
set -u
cd /home/z/my-project

# Kill any stale server
pkill -9 -f "next dev" 2>/dev/null || true
pkill -9 -f "next-server" 2>/dev/null || true
sleep 1

# Start server in background of THIS call
> dev.log
./node_modules/.bin/next dev -p 3000 >> dev.log 2>&1 &
SERVER_PID=$!

# Wait for ready (up to 30s)
READY=0
for i in $(seq 1 30); do
  sleep 1
  if grep -q "Ready in" dev.log 2>/dev/null; then
    READY=1
    break
  fi
done

if [ "$READY" != "1" ]; then
  echo "FAIL: server did not become ready in 30s"
  cat dev.log | tail -20
  kill -9 $SERVER_PID 2>/dev/null || true
  exit 1
fi

# Extra wait for instrumentation + first compile
sleep 3

# Print boot log (schema-guard confirmation)
echo "=== BOOT LOG ==="
grep -E "auto-hydrate|schema-guard|Brain OS" dev.log || true

echo ""
echo "=== ENDPOINT TESTS ==="
test_endpoint() {
  local label="$1"
  local url="$2"
  local code
  code=$(curl -s --max-time 8 -o /tmp/sgtx-resp.json -w "%{http_code}" "http://127.0.0.1:3000${url}" 2>/dev/null || echo "000")
  printf "%-45s %s\n" "$label" "$code"
}

test_endpoint "home /" "/"
test_endpoint "health" "/api/sgtx/health"
test_endpoint "schema-guard" "/api/sgtx/admin/schema-guard"
test_endpoint "openapi.json" "/api/openapi.json"

# If schema-guard responded, show its JSON
if [ -f /tmp/sgtx-resp.json ]; then
  echo ""
  echo "=== SCHEMA-GUARD JSON (last response) ==="
  curl -s --max-time 8 "http://127.0.0.1:3000/api/sgtx/admin/schema-guard" 2>/dev/null | python3 -m json.tool 2>/dev/null | head -15
fi

# Kill server (will be reaped anyway, but clean up)
kill -9 $SERVER_PID 2>/dev/null || true
echo ""
echo "=== DONE (server killed; results captured above) ==="
