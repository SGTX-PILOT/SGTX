#!/bin/bash
# SGTX — Logistics Baseline implementation verification (transient server).
# Each call carries its auth headers exactly ONCE (duplicate headers get
# comma-joined by Node and break CSRF equality).
set -u
cd /home/z/my-project
pkill -9 -f "next dev" 2>/dev/null || true
pkill -9 -f "next-server" 2>/dev/null || true
sleep 2

> dev.log
./node_modules/.bin/next dev -p 3000 >> dev.log 2>&1 &
SRV=$!

READY=0
for i in $(seq 1 45); do
  sleep 1
  CODE=$(curl -s --max-time 3 -o /dev/null -w "%{http_code}" "http://127.0.0.1:3000/api/sgtx/health" 2>/dev/null)
  [ "$CODE" = "200" ] && READY=1 && break
done
if [ "$READY" != "1" ]; then echo "FAIL: server not ready in 45s"; tail -20 dev.log; kill -9 $SRV 2>/dev/null; exit 1; fi
sleep 2

echo "=== BOOT (schema-guard) ==="
grep -E "schema-guard" dev.log | head -2

TOKEN=$(curl -s --max-time 10 -X POST http://127.0.0.1:3000/api/v1/auth/demo-login -H "Content-Type: application/json" -d '{"portal_id":"trader-seller"}' | python3 -c "import sys,json; print(json.load(sys.stdin).get('session_token',''))" 2>/dev/null)
CSRF=$(echo "$TOKEN" | python3 -c "import sys,base64,json; t=sys.stdin.read().strip().split('.'); print(json.loads(base64.urlsafe_b64decode(t[1]+'==')).get('csrf',''))" 2>/dev/null)
echo "TOKEN_LEN=${#TOKEN} CSRF_LEN=${#CSRF}"

# t <label> <url> [method] [body-json] — auth headers exactly once.
t() {
  local label="$1"; local url="$2"; local method="${3:-GET}"; local body="${4:-}"
  local code
  if [ -n "$body" ]; then
    code=$(curl -s --max-time 12 -o /tmp/lb-resp.json -w "%{http_code}" -X "$method" -H "Authorization: Bearer $TOKEN" -H "X-CSRF-Token: $CSRF" -H "Content-Type: application/json" -d "$body" "http://127.0.0.1:3000${url}" 2>/dev/null)
  else
    code=$(curl -s --max-time 12 -o /tmp/lb-resp.json -w "%{http_code}" -H "Authorization: Bearer $TOKEN" "http://127.0.0.1:3000${url}" 2>/dev/null)
  fi
  printf "%-64s %s\n" "$label" "$code"
  if [ "$code" != "200" ] && [ -s /tmp/lb-resp.json ]; then echo "    → $(head -c 200 /tmp/lb-resp.json)"; fi
}

CLEAN="SGTX-EG-TRD-002140-B2C1"
OVERDUE="SGTX-EG-TRD-002139-7F3A"
USTN="MC-20261019-001:UNLOCKED"

echo ""
echo "=== §8 TAXONOMY ==="
t "GET taxonomy catalogue" "/api/sgtx/taxonomy"
t "GET taxonomy normalize=OCEAN → mode SEA" "/api/sgtx/taxonomy?normalize=OCEAN"
t "GET taxonomy normalize=MULTI_MODAL → movement" "/api/sgtx/taxonomy?normalize=MULTI_MODAL"
t "GET taxonomy normalize=RO_RO → service RORO/SEA" "/api/sgtx/taxonomy?normalize=RO_RO"

echo ""
echo "=== §4 PARTY STANDING ==="
t "GET standing clean party (ACTIVE)" "/api/sgtx/party-standing?gtid=$CLEAN"
t "GET standing overdue seller (SUSPENDED+hold)" "/api/sgtx/party-standing?gtid=$OVERDUE"
t "POST assert-not-on-hold clean (200)" "/api/sgtx/party-standing" POST "{\"action\":\"assert-not-on-hold\",\"gtid\":\"$CLEAN\",\"actionKind\":\"NEW_DISPATCH\"}"
t "POST assert-not-on-hold overdue (423)" "/api/sgtx/party-standing" POST "{\"action\":\"assert-not-on-hold\",\"gtid\":\"$OVERDUE\",\"actionKind\":\"NEW_DISPATCH\"}"
t "POST approve-extension invoice-x (400 not found)" "/api/sgtx/party-standing" POST '{"action":"approve-extension","invoiceId":"x","approverGtid":"SGTX-EG-TRD-002139-7F3A","newDueDate":"2026-12-01","reason":"operational adjustment per contract clause 7"}'

echo ""
echo "=== §3 CREDIT AGREEMENT LIFECYCLE ==="
CA_ID=$(curl -s --max-time 12 -X POST http://127.0.0.1:3000/api/sgtx/credit-agreement/register -H "Authorization: Bearer $TOKEN" -H "X-CSRF-Token: $CSRF" -H "Content-Type: application/json" -d "{\"debtorPartyGtid\":\"$CLEAN\",\"beneficiaryPartyGtid\":\"SGTX-EG-LSP-000120-4C7D\",\"agreementType\":\"CREDIT_ACCOUNT\",\"coveredServices\":[\"LOGISTICS\",\"TRUCKING\"],\"paymentTerms\":\"NET 30\",\"creditLimit\":20000}" | python3 -c "import sys,json; print(json.load(sys.stdin).get('agreementId',''))" 2>/dev/null)
echo "REGISTERED agreementId=$CA_ID (limit 20000, debtor=$CLEAN)"
t "GET availability (available=20000)" "/api/sgtx/credit-agreement?agreementId=$CA_ID"
RES_ID=$(curl -s --max-time 12 -X POST http://127.0.0.1:3000/api/sgtx/credit-agreement/reserve -H "Authorization: Bearer $TOKEN" -H "X-CSRF-Token: $CSRF" -H "Content-Type: application/json" -d "{\"agreementId\":\"$CA_ID\",\"debtorPartyGtid\":\"$CLEAN\",\"reference\":\"SHP-TEST-001\",\"amount\":4000}" | python3 -c "import sys,json; print(json.load(sys.stdin).get('reservationId',''))" 2>/dev/null)
echo "RESERVED reservationId=$RES_ID (4000)"
t "GET availability after reserve (available=16000)" "/api/sgtx/credit-agreement?agreementId=$CA_ID"
t "POST reserve over-limit 25000 (422 INSUFFICIENT)" "/api/sgtx/credit-agreement/reserve" POST "{\"agreementId\":\"$CA_ID\",\"debtorPartyGtid\":\"$CLEAN\",\"reference\":\"SHP-TEST-002\",\"amount\":25000}"
t "POST reserve wrong-entity (403)" "/api/sgtx/credit-agreement/reserve" POST "{\"agreementId\":\"$CA_ID\",\"debtorPartyGtid\":\"$OVERDUE\",\"reference\":\"SHP-TEST-003\",\"amount\":100}"
t "POST register w/ CUSTOMS service (422 SPOT_PAYMENT)" "/api/sgtx/credit-agreement/register" POST '{"debtorPartyGtid":"SGTX-EG-TRD-002140-B2C1","beneficiaryPartyGtid":"SGTX-EG-LSP-000120-4C7D","agreementType":"DEFERRED","coveredServices":["CUSTOMS","LOGISTICS"],"creditLimit":5000}'
if [ -n "$RES_ID" ]; then
  t "POST convert reservation→invoice (atomic)" "/api/sgtx/credit-agreement/convert" POST "{\"reservationId\":\"$RES_ID\",\"convertedInvoiceId\":\"INV-TEST-001\"}"
  t "GET availability after convert (out=4000 res=0 →16000)" "/api/sgtx/credit-agreement?agreementId=$CA_ID"
fi

echo ""
echo "=== §2 SPOT-PAYMENT GUARD ==="
t "POST deferred/create STAGE1 (422 SPOT_PAYMENT_REQUIRED)" "/api/sgtx/payment/deferred/create" POST "{\"ustn\":\"$USTN\",\"payerGtid\":\"$OVERDUE\",\"amount\":100}"
t "POST deferred/create feeType=CUSTOMS (422)" "/api/sgtx/payment/deferred/create" POST "{\"ustn\":\"$USTN\",\"payerGtid\":\"$OVERDUE\",\"amount\":100,\"feeType\":\"CUSTOMS\"}"

echo ""
echo "=== §35 FORMAL POD GATE ==="
t "POST delivery/confirm without pod (422 POD_REQUIRED)" "/api/sgtx/execution/delivery/confirm" POST "{\"shipmentId\":\"some-shipment\",\"buyerGtid\":\"$OVERDUE\"}"
t "POST delivery/confirm bad pod (422 POD_INVALID)" "/api/sgtx/execution/delivery/confirm" POST "{\"shipmentId\":\"some-shipment\",\"buyerGtid\":\"$OVERDUE\",\"pod\":{\"deliveryOutcome\":\"COMPLETE\"}}"

echo ""
echo "=== §17.1 B/L SURRENDER AUTHORITY ==="
t "POST surrender no actor (400)" "/api/sgtx/transport/documents/xxx/surrender" POST '{}'
t "POST surrender unknown id (404)" "/api/sgtx/transport/documents/xxx/surrender" POST "{\"surrenderedBy\":\"$OVERDUE\"}"
t "POST telex-release request (404)" "/api/sgtx/transport/documents/xxx/telex-release" POST "{\"action\":\"request\",\"actorGtid\":\"$OVERDUE\"}"

echo ""
echo "=== §10 NAMED-PLACE GATE ==="
t "POST trade-request DAP w/o place (422)" "/api/sgtx/trade-request" POST '{"buyerGtid":"SGTX-DE-TRD-001234-5B6C","sellerGtid":"SGTX-EG-TRD-002139-7F3A","commodity":"strawberries","incoterm":"DAP","containers":[{"size":"40ft"}],"destCountry":"DE"}'

echo ""
echo "=== §6 CLEARANCE STATES ==="
t "GET clearance-states bogus USTN (404)" "/api/sgtx/release/clearance-states?ustn=NONEXISTENT-USTN&containerNo=NONE"

echo ""
echo "=== HOME (regression) ==="
t "GET / (landing)" "/"

kill -9 $SRV 2>/dev/null
echo ""
echo "DONE"
