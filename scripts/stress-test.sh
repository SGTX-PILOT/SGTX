#!/bin/bash
# SGTX — Full end-to-end HTTP stress test v2 (Task s4-5+s4-9)
#
# Pattern: start dev server, wait for /api/sgtx/health → 200, run ALL tests
# in this same bash call, capture results to TSVs, kill server.
# Sandbox reaps the server when this call returns; results persist.
#
# Key fixes vs v1:
#   * Single curl per demo-login (capture body+code via -w)
#   * Use real portal_id `cbr` (not the invalid `customs-broker`)
#   * 250ms sleep between every API call → stays under the 200/min authed +
#     50/min anon rate-limit budgets (FIX-12-FINAL)
#   * Fixed per-domain aggregation awk
#
# Usage: bash scripts/stress-test.sh
set -u
cd /home/z/my-project

OUT=/tmp/sgtx_stress_results.tsv
PORTAL_OUT=/tmp/sgtx_portals.tsv
MATRIX_OUT=/tmp/sgtx_matrix.tsv
RAW_OUT=/tmp/sgtx_raw.log
> "$OUT"
> "$PORTAL_OUT"
> "$MATRIX_OUT"
> "$RAW_OUT"

BASE="http://127.0.0.1:3000"
CURL_TIMEOUT=15
SLEEP_BETWEEN=0.25   # 4 calls/sec → 240/min, under 200 authed + 50 anon

# ---------- helpers ----------
# call METHOD PATH AUTH_TOKEN CSRF EXTRA_CURL_ARGS
# echoes "HTTP_CODE\tRESP_BODY_FIRST_200_CHARS"
call() {
  local method="$1"; shift
  local path="$1"; shift
  local token="${1:-}"
  local csrf="${2:-}"
  shift 2 || true
  local extra="$*"
  local hdrs=()
  hdrs+=("-H" "Accept: application/json")
  if [ -n "$token" ]; then hdrs+=("-H" "Authorization: Bearer $token"); fi
  if [ -n "$csrf" ]; then hdrs+=("-H" "X-CSRF-Token: $csrf"); fi
  hdrs+=("-H" "Content-Type: application/json")
  local combined
  combined=$(curl -s --max-time "$CURL_TIMEOUT" -X "$method" "${hdrs[@]}" $extra \
    -w "\n__HTTP_CODE__%{http_code}" "$BASE$path" 2>/dev/null)
  local code body
  code=$(printf '%s' "$combined" | grep -oE '__HTTP_CODE__[0-9]+$' | sed 's/__HTTP_CODE__//')
  body=$(printf '%s' "$combined" | sed 's/__HTTP_CODE__[0-9]*$//' | tr '\n\t' '  ' | head -c 200)
  [ -z "$code" ] && code="000"
  sleep "$SLEEP_BETWEEN"
  printf '%s\t%s' "$code" "$body"
}

# record PORTAL DOMAIN ROUTE METHOD TEST_KIND EXPECTED ACTUAL NOTE
record() {
  printf '%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\n' "$1" "$2" "$3" "$4" "$5" "$6" "$7" "${8:-}" >> "$OUT"
}

expect_match() {
  local expected="$1" actual="$2"
  case "$expected" in
    "2xx") [[ "$actual" =~ ^2[0-9][0-9]$ ]] && echo PASS || echo FAIL ;;
    "4xx") [[ "$actual" =~ ^4[0-9][0-9]$ ]] && echo PASS || echo FAIL ;;
    "5xx") [[ "$actual" =~ ^5[0-9][0-9]$ ]] && echo PASS || echo FAIL ;;
    "401")  [ "$actual" = "401" ] && echo PASS || echo FAIL ;;
    "403")  [ "$actual" = "403" ] && echo PASS || echo FAIL ;;
    "404")  [ "$actual" = "404" ] && echo PASS || echo FAIL ;;
    "405")  [ "$actual" = "405" ] && echo PASS || echo FAIL ;;
    "400|422") [[ "$actual" =~ ^(400|422)$ ]] && echo PASS || echo FAIL ;;
    *)      [ "$actual" = "$expected" ] && echo PASS || echo FAIL ;;
  esac
}

# ---------- kill stale server ----------
pkill -9 -f "next dev" 2>/dev/null || true
pkill -9 -f "next-server" 2>/dev/null || true
sleep 1

# ---------- start dev server ----------
echo "[stress] starting dev server..."
> dev.log
./node_modules/.bin/next dev -p 3000 >> dev.log 2>&1 &
SERVER_PID=$!

# ---------- wait for /api/sgtx/health → 200 (up to 40s) ----------
READY=0
for i in $(seq 1 40); do
  sleep 1
  code=$(curl -s --max-time 5 -o /dev/null -w "%{http_code}" "$BASE/api/sgtx/health" 2>/dev/null || echo "000")
  if [ "$code" = "200" ]; then
    READY=1
    echo "[stress] health endpoint 200 after ${i}s"
    break
  fi
done
if [ "$READY" != "1" ]; then
  echo "[stress] FAIL: health endpoint never returned 200"
  tail -30 dev.log
  kill -9 $SERVER_PID 2>/dev/null || true
  exit 1
fi
sleep 2
echo "[stress] server ready, beginning stress test..."

# ---------- portal persona list ----------
# All 12 valid SGTX portal_ids + the invalid "customs-broker" (negative case)
PORTALS=(trader-seller trader-buyer ship lsp bank lab qc cbr gov admin pfi marketplace-partner customs-broker)

# ---------- Step 1: per-portal demo-login (SINGLE curl each) ----------
declare -A TOK CSRF GTID
for p in "${PORTALS[@]}"; do
  combined=$(curl -s --max-time 15 -X POST -H "Content-Type: application/json" \
    -d "{\"portal_id\":\"$p\"}" -w "\n__HTTP_CODE__%{http_code}" "$BASE/api/v1/auth/demo-login" 2>/dev/null)
  code=$(printf '%s' "$combined" | grep -oE '__HTTP_CODE__[0-9]+$' | sed 's/__HTTP_CODE__//')
  body=$(printf '%s' "$combined" | sed 's/__HTTP_CODE__[0-9]*$//')
  [ -z "$code" ] && code="000"
  token=$(printf '%s' "$body" | python3 -c "import sys,json
try:
  d=json.load(sys.stdin)
  print(d.get('session_token',''))
except: print('')" 2>/dev/null)
  csrf=$(printf '%s' "$body" | python3 -c "import sys,json
try:
  d=json.load(sys.stdin)
  print(d.get('csrf_token',''))
except: print('')" 2>/dev/null)
  gtid=$(printf '%s' "$body" | python3 -c "import sys,json
try:
  d=json.load(sys.stdin)
  print((d.get('tenant') or {}).get('gtid',''))
except: print('')" 2>/dev/null)
  if [ -n "$token" ] && [ "$code" = "200" ]; then
    TOK[$p]=$token
    CSRF[$p]=$csrf
    GTID[$p]=$gtid
    printf '%s\t%s\tY\t%s\n' "$p" "$code" "$gtid" >> "$PORTAL_OUT"
    printf '[stress] portal %-22s demo-login=%s token=YES gtid=%s\n' "$p" "$code" "$gtid"
  else
    TOK[$p]=""
    CSRF[$p]=""
    GTID[$p]=""
    printf '%s\t%s\tN\t-\n' "$p" "$code" >> "$PORTAL_OUT"
    printf '[stress] portal %-22s demo-login=%s token=NO\n' "$p" "$code"
  fi
  sleep 1   # stay under demo-login 5/min limit
done

# ---------- Step 2: route inventory ----------
# Format: DOMAIN|METHOD|PATH|PORTAL|EXP_AUTHED|EXP_NOAUTH|EXP_BADCSRF|BODY
INVENTORY=(
  # sgtx/ai
  "ai|GET|/api/sgtx/ai/inference-log|trader-seller|2xx|401|-|"
  "ai|POST|/api/sgtx/ai/validate|trader-seller|4xx|401|403|{\"query\":\"\"}"
  "ai|POST|/api/sgtx/ai/perishable-requirements|trader-seller|4xx|401|403|{}"
  "ai|POST|/api/sgtx/ai/multi-test|trader-seller|4xx|401|403|{}"
  # sgtx/addons
  "addons|GET|/api/sgtx/addons|trader-seller|2xx|401|-|"
  "addons|GET|/api/sgtx/addons/pentest|trader-seller|2xx|401|-|"
  "addons|POST|/api/sgtx/addons/pentest/scan|trader-seller|4xx|401|403|{}"
  "addons|POST|/api/sgtx/addons/self-healing/heal|trader-seller|4xx|401|403|{}"
  # sgtx/admin (control-panel + schema-guard are public reads)
  "admin|GET|/api/sgtx/admin/schema-guard|admin|2xx|2xx|-|"
  "admin|GET|/api/sgtx/admin/control-panel|admin|2xx|2xx|-|"
  "admin|GET|/api/sgtx/admin/metrics|admin|2xx|401|-|"
  "admin|GET|/api/sgtx/admin/cra-monitoring|admin|2xx|401|-|"
  "admin|GET|/api/sgtx/admin/config-history|admin|2xx|401|-|"
  # sgtx/agmarket
  "agmarket|GET|/api/sgtx/agmarket/status|trader-buyer|2xx|401|-|"
  "agmarket|GET|/api/sgtx/agmarket/commodities|trader-buyer|2xx|401|-|"
  "agmarket|GET|/api/sgtx/agmarket/price|trader-buyer|2xx|401|-|"
  "agmarket|POST|/api/sgtx/agmarket/sync|trader-buyer|2xx|401|403|{}"
  # sgtx/bonds (list/status/calculate/verify public)
  "bonds|GET|/api/sgtx/bonds/list|trader-seller|2xx|2xx|-|"
  "bonds|GET|/api/sgtx/bonds/status|trader-seller|2xx|2xx|-|"
  "bonds|GET|/api/sgtx/bonds/calculate|trader-seller|2xx|2xx|-|"
  "bonds|POST|/api/sgtx/bonds/create|trader-seller|4xx|401|403|{}"
  "bonds|GET|/api/sgtx/bonds/999999|trader-seller|4xx|401|-|"
  # sgtx/compliance
  "compliance|GET|/api/sgtx/compliance/certificates|trader-seller|2xx|401|-|"
  "compliance|GET|/api/sgtx/compliance/permits|trader-seller|2xx|401|-|"
  "compliance|POST|/api/sgtx/compliance/ofac/screen|trader-seller|4xx|401|403|{}"
  "compliance|POST|/api/sgtx/compliance/legal-authorisation|trader-seller|4xx|401|403|{}"
  "compliance|GET|/api/sgtx/compliance/certificates/nonexistent-id-12345|trader-seller|4xx|401|-|"
  # sgtx/customs-gateway (cbr is the customs-broker portal)
  "customs-gateway|GET|/api/sgtx/customs-gateway/singapore|cbr|2xx|401|-|"
  "customs-gateway|GET|/api/sgtx/customs-gateway/loom|cbr|2xx|401|-|"
  "customs-gateway|GET|/api/sgtx/customs-gateway/events|cbr|2xx|401|-|"
  "customs-gateway|POST|/api/sgtx/customs-gateway/events/process|cbr|4xx|401|403|{}"
  "customs-gateway|GET|/api/sgtx/customs-gateway/feasibility|cbr|2xx|401|-|"
  # sgtx/finance (bank)
  "finance|GET|/api/sgtx/finance/payments|bank|2xx|401|-|"
  "finance|POST|/api/sgtx/finance/payments/duplicate-check|bank|4xx|401|403|{}"
  "finance|GET|/api/sgtx/finance/payments/999999|bank|4xx|401|-|"
  "finance|POST|/api/sgtx/finance/payments/999999/settle|bank|4xx|401|403|{}"
  "finance|POST|/api/sgtx/finance/payments/999999/reverse|bank|4xx|401|403|{}"
  # sgtx/government (gov)
  "government|GET|/api/sgtx/government/nodes|gov|2xx|401|-|"
  "government|GET|/api/sgtx/government/eta|gov|2xx|401|-|"
  "government|GET|/api/sgtx/government/cargox|gov|2xx|401|-|"
  "government|GET|/api/sgtx/government/submissions|gov|2xx|401|-|"
  "government|POST|/api/sgtx/government/gateway/inspect|gov|4xx|401|403|{}"
  # sgtx/logistics (lsp)
  "logistics|GET|/api/sgtx/logistics/rfq|lsp|2xx|401|-|"
  "logistics|POST|/api/sgtx/logistics/rfq|lsp|4xx|401|403|{}"
  "logistics|POST|/api/sgtx/logistics/assign|lsp|4xx|401|403|{}"
  "logistics|GET|/api/sgtx/logistics/dispatch-consolidation|lsp|2xx|401|-|"
  # sgtx/payment (bank)
  "payment|GET|/api/sgtx/payment/responsibility-matrix|bank|2xx|401|-|"
  "payment|POST|/api/sgtx/payment/deferred/create|bank|4xx|401|403|{}"
  "payment|POST|/api/sgtx/payment/deferred/convert|bank|4xx|401|403|{}"
  "payment|POST|/api/sgtx/payment/deferred-expiry/cron|bank|2xx|401|403|{}"
  # sgtx/transport (ship)
  "transport|GET|/api/sgtx/transport/graphs|ship|2xx|401|-|"
  "transport|POST|/api/sgtx/transport/graphs|ship|4xx|401|403|{}"
  "transport|GET|/api/sgtx/transport/graphs/999999|ship|4xx|401|-|"
  "transport|GET|/api/sgtx/transport/providers/list|ship|2xx|401|-|"
  "transport|GET|/api/sgtx/transport/landed-cost/compute|ship|4xx|401|-|"
  # sgtx/readiness (readiness root is public)
  "readiness|GET|/api/sgtx/readiness|trader-seller|2xx|2xx|-|"
  "readiness|GET|/api/sgtx/readiness/gap-center|trader-seller|2xx|401|-|"
  "readiness|GET|/api/sgtx/readiness/run-all-tests|trader-seller|2xx|401|-|"
  "readiness|GET|/api/sgtx/readiness/report|trader-seller|2xx|401|-|"
  # sgtx/closure
  "closure|GET|/api/sgtx/closure/post-closure-status|trader-seller|2xx|401|-|"
  "closure|POST|/api/sgtx/closure/post-closure-status|trader-seller|4xx|401|403|{}"
  # sgtx/trade
  "trade|GET|/api/sgtx/trade|trader-seller|2xx|401|-|"
  "trade|GET|/api/sgtx/trade/list|trader-seller|2xx|401|-|"
  "trade|POST|/api/sgtx/trade/modify-schedule|trader-seller|4xx|401|403|{}"
  # sgtx/ustn (lifecycle+verify public)
  "ustn|GET|/api/sgtx/ustn/lifecycle|trader-seller|2xx|2xx|-|"
  "ustn|POST|/api/sgtx/ustn/verify|trader-seller|4xx|4xx|-|{}"
  "ustn|GET|/api/sgtx/ustn/format|trader-seller|2xx|401|-|"
  "ustn|GET|/api/sgtx/ustn/qr|trader-seller|4xx|401|-|"
  # v1/trade
  "v1-trade|GET|/api/v1/trade/drafts|trader-seller|2xx|401|-|"
  "v1-trade|POST|/api/v1/trade/draft|trader-seller|4xx|401|403|{}"
  "v1-trade|POST|/api/v1/trade/request/submit|trader-seller|4xx|401|403|{}"
  # v1/workflow (note: these returned 200 NOAUTH in v1 — flag for analysis)
  "v1-workflow|GET|/api/v1/workflow/seller|trader-seller|2xx|401|-|"
  "v1-workflow|GET|/api/v1/workflow/buyer|trader-buyer|2xx|401|-|"
  "v1-workflow|GET|/api/v1/workflow/finance|bank|2xx|401|-|"
  "v1-workflow|GET|/api/v1/workflow/settlement|bank|2xx|401|-|"
  # v1/trust
  "v1-trust|POST|/api/v1/trust/share|trader-seller|4xx|401|403|{}"
  "v1-trust|GET|/api/v1/trust/passport/SGTX-DE-TRD-001234-5B6C|trader-seller|2xx|401|-|"
  "v1-trust|GET|/api/v1/trust/passport/INVALID-NONEXISTENT-GTID|trader-seller|4xx|401|-|"
  # v1/settlement
  "v1-settlement|GET|/api/v1/settlement/instructions|bank|2xx|401|-|"
  "v1-settlement|POST|/api/v1/settlement/approve|bank|4xx|401|403|{}"
  "v1-settlement|POST|/api/v1/settlement/confirm|bank|4xx|401|403|{}"
  # v1/release (authorization+crl+webhook public)
  "v1-release|GET|/api/v1/release/authorization|ship|2xx|2xx|-|"
  "v1-release|GET|/api/v1/release/crl|ship|2xx|2xx|-|"
  "v1-release|POST|/api/v1/release/gate-out|ship|4xx|401|403|{}"
  # v1/ustn
  "v1-ustn|GET|/api/v1/ustn/track|trader-seller|4xx|401|-|"
  "v1-ustn|GET|/api/v1/ustn/format|trader-seller|2xx|401|-|"
  "v1-ustn|GET|/api/v1/ustn/nonexistent-ustn-id-12345|trader-seller|4xx|401|-|"
  # v1/quote
  "v1-quote|POST|/api/v1/quote/submit|trader-seller|4xx|401|403|{}"
  "v1-quote|POST|/api/v1/quote/nonexistent-quote-id/accept|trader-seller|4xx|401|403|{}"
  # v1/status
  "v1-status|GET|/api/v1/status|trader-seller|2xx|401|-|"
  # v1/search
  "v1-search|GET|/api/v1/search?q=trade|trader-seller|2xx|401|-|"
  # v1/auth
  "v1-auth|POST|/api/v1/auth/login|n/a|4xx|4xx|-|{\"email\":\"\",\"password\":\"\"}"
  "v1-auth|POST|/api/v1/auth/refresh|n/a|401|401|-|{}"
)

# ---------- Step 3: per-domain edge case matrix ----------
total=0
authed_pass=0; authed_fail=0
noauth_pass=0; noauth_fail=0
badcsrf_pass=0; badcsrf_fail=0
badjson_pass=0; badjson_fail=0
method_pass=0; method_fail=0

for row in "${INVENTORY[@]}"; do
  IFS='|' read -r dom method path portal exp_authed exp_noauth exp_badcsrf body <<< "$row"
  token="${TOK[$portal]:-}"
  csrf="${CSRF[$portal]:-}"
  total=$((total+1))

  # (a) AUTHED
  if [ -n "$token" ]; then
    if [ -n "$body" ]; then
      out=$(call "$method" "$path" "$token" "$csrf" -d "$body")
    else
      out=$(call "$method" "$path" "$token" "$csrf")
    fi
  else
    out=$(call "$method" "$path" "" "")
  fi
  code="${out%%$'\t'*}"
  verdict=$(expect_match "$exp_authed" "$code")
  [ "$verdict" = "PASS" ] && authed_pass=$((authed_pass+1)) || authed_fail=$((authed_fail+1))
  record "$portal" "$dom" "$path" "$method" "AUTHED" "$exp_authed" "$code" "$verdict"
  echo "[stress] $(printf '%-22s %-4s %-55s AUTHED exp=%-6s got=%-4s [%s]' "$dom" "$method" "$path" "$exp_authed" "$code" "$verdict")"

  # (b) NOAUTH
  if [ -n "$body" ]; then
    out=$(call "$method" "$path" "" "" -d "$body")
  else
    out=$(call "$method" "$path" "" "")
  fi
  code="${out%%$'\t'*}"
  verdict=$(expect_match "$exp_noauth" "$code")
  [ "$verdict" = "PASS" ] && noauth_pass=$((noauth_pass+1)) || noauth_fail=$((noauth_fail+1))
  record "anonymous" "$dom" "$path" "$method" "NOAUTH" "$exp_noauth" "$code" "$verdict"
  echo "[stress] $(printf '%-22s %-4s %-55s NOAUTH exp=%-6s got=%-4s [%s]' "$dom" "$method" "$path" "$exp_noauth" "$code" "$verdict")"

  # (c) BADCSRF (mutation + token + expected 403)
  if [ "$method" != "GET" ] && [ -n "$token" ] && [ -n "$exp_badcsrf" ] && [ "$exp_badcsrf" != "-" ]; then
    out=$(call "$method" "$path" "$token" "WRONG-CSRF-TOKEN-XXXXX" -d "$body")
    code="${out%%$'\t'*}"
    verdict=$(expect_match "$exp_badcsrf" "$code")
    [ "$verdict" = "PASS" ] && badcsrf_pass=$((badcsrf_pass+1)) || badcsrf_fail=$((badcsrf_fail+1))
    record "$portal" "$dom" "$path" "$method" "BADCSRF" "$exp_badcsrf" "$code" "$verdict"
    echo "[stress] $(printf '%-22s %-4s %-55s BADCSRF exp=%-6s got=%-4s [%s]' "$dom" "$method" "$path" "$exp_badcsrf" "$code" "$verdict")"
  fi

  # (d) BADJSON (POST with malformed body)
  if [ "$method" = "POST" ]; then
    out=$(call "$method" "$path" "$token" "$csrf" --data-binary '{not-valid-json')
    code="${out%%$'\t'*}"
    if [[ "$code" =~ ^(400|422)$ ]]; then
      verdict=PASS; badjson_pass=$((badjson_pass+1))
    else
      verdict=FAIL; badjson_fail=$((badjson_fail+1))
    fi
    record "$portal" "$dom" "$path" "$method" "BADJSON" "400|422" "$code" "$verdict"
    echo "[stress] $(printf '%-22s %-4s %-55s BADJSON exp=400|422 got=%-4s [%s]' "$dom" "$method" "$path" "$code" "$verdict")"
  fi

  # (e) WRONGMETHOD (PUT to GET route)
  if [ "$method" = "GET" ]; then
    out=$(call "PUT" "$path" "$token" "$csrf" -d '{}')
    code="${out%%$'\t'*}"
    if [ "$code" = "405" ]; then
      verdict=PASS; method_pass=$((method_pass+1))
    else
      verdict=FAIL; method_fail=$((method_fail+1))
    fi
    record "$portal" "$dom" "$path" "PUT" "WRONGMETHOD" "405" "$code" "$verdict"
    echo "[stress] $(printf '%-22s %-4s %-55s WRONGMETHOD exp=405 got=%-4s [%s]' "$dom" "PUT" "$path" "$code" "$verdict")"
  fi
done

# ---------- Step 4: cross-portal reaction matrix ----------
echo ""
echo "[stress] running cross-portal reaction matrix..."

MATRIX=(
  "ai|GET|/api/sgtx/ai/inference-log"
  "addons|GET|/api/sgtx/addons"
  "admin|GET|/api/sgtx/admin/metrics"
  "agmarket|GET|/api/sgtx/agmarket/status"
  "bonds|GET|/api/sgtx/bonds/list"
  "compliance|GET|/api/sgtx/compliance/certificates"
  "customs-gateway|GET|/api/sgtx/customs-gateway/singapore"
  "finance|GET|/api/sgtx/finance/payments"
  "government|GET|/api/sgtx/government/nodes"
  "logistics|GET|/api/sgtx/logistics/rfq"
  "payment|GET|/api/sgtx/payment/responsibility-matrix"
  "transport|GET|/api/sgtx/transport/graphs"
  "readiness|GET|/api/sgtx/readiness/gap-center"
  "closure|GET|/api/sgtx/closure/post-closure-status"
  "trade|GET|/api/sgtx/trade/list"
  "ustn|GET|/api/sgtx/ustn/format"
  "v1-trade|GET|/api/v1/trade/drafts"
  "v1-workflow|GET|/api/v1/workflow/seller"
  "v1-trust|GET|/api/v1/trust/passport/SGTX-DE-TRD-001234-5B6C"
  "v1-settlement|GET|/api/v1/settlement/instructions"
  "v1-release|GET|/api/v1/release/authorization"
  "v1-ustn|GET|/api/v1/ustn/format"
  "v1-status|GET|/api/v1/status"
  "v1-search|GET|/api/v1/search?q=trade"
)

for m in "${MATRIX[@]}"; do
  IFS='|' read -r dom method path <<< "$m"
  for p in "${PORTALS[@]}"; do
    token="${TOK[$p]:-}"
    csrf="${CSRF[$p]:-}"
    if [ -n "$token" ]; then
      out=$(call "$method" "$path" "$token" "$csrf")
    else
      out=$(call "$method" "$path" "" "")
    fi
    code="${out%%$'\t'*}"
    printf '%s\t%s\t%s\n' "$dom" "$p" "$code" >> "$MATRIX_OUT"
  done
  printf '[matrix] %-22s done\n' "$dom"
done

# ---------- Step 5: kill server, summarize ----------
kill -9 $SERVER_PID 2>/dev/null || true

total_tests=$(wc -l < "$OUT")
total_pass=$(awk -F'\t' '$8=="PASS"' "$OUT" | wc -l)
total_fail=$(awk -F'\t' '$8=="FAIL"' "$OUT" | wc -l)
matrix_total=$(wc -l < "$MATRIX_OUT")
matrix_2xx=$(awk -F'\t' '$3 ~ /^2[0-9][0-9]$/' "$MATRIX_OUT" | wc -l)
matrix_401=$(awk -F'\t' '$3=="401"' "$MATRIX_OUT" | wc -l)
matrix_429=$(awk -F'\t' '$3=="429"' "$MATRIX_OUT" | wc -l)

echo ""
echo "================ STRESS TEST SUMMARY ================"
echo "Portals tested:        ${#PORTALS[@]}"
echo "Demo-login successes:  $(awk -F'\t' '$3=="Y"' "$PORTAL_OUT" | wc -l)"
echo "Domains tested:        $(awk -F'\t' '{print $2}' "$OUT" | sort -u | wc -l)"
echo "Routes tested:         $total"
echo "Total edge-case tests: $total_tests  (PASS=$total_pass FAIL=$total_fail)"
echo "Cross-portal matrix:   $matrix_total requests (2xx=$matrix_2xx 401=$matrix_401 429=$matrix_429)"
echo ""
echo "Edge case breakdown:"
printf '  AUTHED:      PASS=%d FAIL=%d\n' "$authed_pass" "$authed_fail"
printf '  NOAUTH:      PASS=%d FAIL=%d\n' "$noauth_pass" "$noauth_fail"
printf '  BADCSRF:     PASS=%d FAIL=%d\n' "$badcsrf_pass" "$badcsrf_fail"
printf '  BADJSON:     PASS=%d FAIL=%d\n' "$badjson_pass" "$badjson_fail"
printf '  WRONGMETHOD: PASS=%d FAIL=%d\n' "$method_pass" "$method_fail"
echo ""
echo "Per-domain summary:"
printf '  %-18s %6s %6s %6s %6s %6s\n' "DOMAIN" "ROUTES" "PASS" "FAIL" "4xx" "5xx"
awk -F'\t' '{
  dom[$2]=1
  total[$2]++
  if ($8=="PASS") pass[$2]++
  else fail[$2]++
  if ($7 ~ /^4[0-9][0-9]$/) c4xx[$2]++
  if ($7 ~ /^5[0-9][0-9]$/) c5xx[$2]++
}
END {
  for (d in dom) printf "  %-18s %6d %6d %6d %6d %6d\n", d, total[d], pass[d], fail[d], c4xx[d], c5xx[d]
}' "$OUT" | sort
echo ""
echo "Results files:"
echo "  $OUT          (per-test TSV)"
echo "  $PORTAL_OUT   (per-portal auth)"
echo "  $MATRIX_OUT   (cross-portal matrix)"
echo "  $RAW_OUT      (raw log)"
echo ""
echo "[stress] DONE (server killed; results captured)"
