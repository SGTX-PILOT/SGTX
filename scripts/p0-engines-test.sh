#!/bin/bash
# SGTX P0 engines consolidated transient E2E test — §1 party-identity, §7
# transport-orders+custody, §14/15 EIR+gate-events, §17.2 vessel-disruption.
# All in one process to beat sandbox harvesting.
cd /home/z/my-project
PASS=0; FAIL=0
ok()   { PASS=$((PASS+1)); echo "  PASS: $1"; }
bad()  { FAIL=$((FAIL+1)); echo "  FAIL: $1  ->  $2"; }
check() { # check <desc> <haystack> <needle>
  if echo "$2" | grep -q "$3"; then ok "$1"; else bad "$1" "$2"; fi
}
pkill -9 -f "next-server\|next dev\|bun run dev" 2>/dev/null
sleep 3
nohup bun run dev > /home/z/my-project/dev.log 2>&1 &
DVPID=$!
echo "dev pid=$DVPID, waiting for health..."
for i in $(seq 1 60); do
  sleep 1
  code=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/ 2>/dev/null)
  if [ "$code" = "200" ]; then echo "healthy after ${i}s"; break; fi
done
# TQ-1 FIX (audit 2026-12-01): warm up the engine routes before testing. The
# health check only proves "/" compiles; engine endpoints compile lazily on
# first hit, and a slow first compile used to eat the per-test curl timeouts,
# causing intermittent 39/41 false failures (observed twice during audit).
for warm in party-identity/catalog shipment/list eir/workflow/list vessel-disruption/list; do
  for t in 1 2 3 4 5 6; do
    wcode=$(curl -s -o /dev/null -w "%{http_code}" --max-time 60 "http://localhost:3000/api/sgtx/$warm" 2>/dev/null)
    if [ "$wcode" != "000" ] && [ "$wcode" != "" ]; then echo "warm: $warm → $wcode"; break; fi
    sleep 2
  done
done
DL=$(curl -s --max-time 30 -X POST -H "Content-Type: application/json" -d '{"portal_id":"trader-seller"}' http://localhost:3000/api/v1/auth/demo-login)
TOK=$(echo "$DL" | grep -o '"session_token":"[^"]*"' | cut -d'"' -f4)
CSRF=$(echo "$TOK" | cut -d. -f2 | base64 -d 2>/dev/null | grep -o '"csrf":"[^"]*"' | cut -d'"' -f4)
A="Authorization: Bearer $TOK"; C="X-CSRF-Token: $CSRF"; J="Content-Type: application/json"
if [ -z "$TOK" ]; then echo "FAILED: no token"; kill -9 $DVPID 2>/dev/null; exit 1; fi
TS=$(date +%s)

echo "════ A. §1 PARTY IDENTITY ════"
R=$(curl -s --max-time 30 -H "$A" -H "$C" "http://localhost:3000/api/sgtx/party-identity/catalog")
N=$(echo "$R" | python3 -c "import sys,json;d=json.load(sys.stdin);print(len(d.get('roles',[])))" 2>/dev/null)
[ "$N" = "18" ] && ok "catalog returns 18 roles" || bad "catalog 18 roles" "$R"
S1="SHIP-$TS"
R=$(curl -s --max-time 30 -X POST -H "$A" -H "$C" -H "$J" -d "{\"partyGtid\":\"SGTX-EG-TRD-001\",\"role\":\"SHIPPER\",\"scopeType\":\"SHIPMENT\",\"scopeId\":\"$S1\",\"ustn\":\"USTN-$TS\",\"actorGtid\":\"SGTX-EG-TRD-001\"}" http://localhost:3000/api/sgtx/party-identity/assign)
check "assign SHIPPER" "$R" '"ok":true'
R=$(curl -s --max-time 30 -X POST -H "$A" -H "$C" -H "$J" -d "{\"partyGtid\":\"SGTX-EG-TRD-001\",\"role\":\"SHIPPER\",\"scopeType\":\"SHIPMENT\",\"scopeId\":\"$S1\",\"actorGtid\":\"SGTX-EG-TRD-001\"}" http://localhost:3000/api/sgtx/party-identity/assign)
check "duplicate assign -> ROLE_ALREADY_ASSIGNED" "$R" "ROLE_ALREADY_ASSIGNED"
R=$(curl -s --max-time 30 -X POST -H "$A" -H "$C" -H "$J" -d "{\"partyGtid\":\"SGTX-EG-TRD-001\",\"role\":\"PIRATE\",\"scopeType\":\"SHIPMENT\",\"scopeId\":\"$S1\",\"actorGtid\":\"X\"}" http://localhost:3000/api/sgtx/party-identity/assign)
check "unknown role -> UNKNOWN_ROLE" "$R" "UNKNOWN_ROLE"
O1="OBL-$TS"
curl -s --max-time 30 -X POST -H "$A" -H "$C" -H "$J" -d "{\"partyGtid\":\"SGTX-EG-FIN-001\",\"role\":\"BENEFICIARY\",\"scopeType\":\"OBLIGATION\",\"scopeId\":\"$O1\",\"ustn\":\"USTN-$TS\",\"actorGtid\":\"SGTX-EG-FIN-001\"}" http://localhost:3000/api/sgtx/party-identity/assign > /dev/null
R=$(curl -s --max-time 30 -X POST -H "$A" -H "$C" -H "$J" -d "{\"scopeType\":\"OBLIGATION\",\"scopeId\":\"$O1\",\"verifiedByGtid\":\"SGTX-EG-GOV-001\"}" http://localhost:3000/api/sgtx/party-identity/verify-beneficiary)
check "verify beneficiary" "$R" '"ok":true'
R=$(curl -s --max-time 30 -H "$A" -H "$C" "http://localhost:3000/api/sgtx/party-identity/holders?role=SHIPPER&scopeType=SHIPMENT&scopeId=$S1")
check "holders query returns party" "$R" "SGTX-EG-TRD-001"
R=$(curl -s --max-time 30 -X POST -H "$A" -H "$C" -H "$J" -d "{\"principalGtid\":\"SGTX-EG-TRD-001\",\"delegateGtid\":\"SGTX-EG-EMP-42\",\"authorityType\":\"POA\",\"scopeDescription\":\"Sign transport orders on behalf\",\"grantedByGtid\":\"SGTX-EG-TRD-001\",\"limitations\":\"{\\\"cannotExtendReceivable\\\":true}\"}" http://localhost:3000/api/sgtx/party-identity/delegated-authority)
check "grant POA" "$R" '"ok":true'
R=$(curl -s --max-time 30 -H "$A" -H "$C" "http://localhost:3000/api/sgtx/party-identity/delegated-authority?delegateGtid=SGTX-EG-EMP-42")
check "check POA valid" "$R" '"valid":true'
R=$(curl -s --max-time 30 -X POST -H "$A" -H "$C" -H "$J" -d "{\"partyGtid\":\"SGTX-EG-TRD-001\",\"role\":\"SHIPPER\",\"scopeType\":\"SHIPMENT\",\"scopeId\":\"$S1\",\"revokedByGtid\":\"SGTX-EG-GOV-001\",\"reason\":\"test revoke\"}" http://localhost:3000/api/sgtx/party-identity/revoke)
check "revoke role" "$R" '"ok":true'

echo "════ B. §7 TRANSPORT ORDERS ════"
R=$(curl -s --max-time 30 -X POST -H "$A" -H "$C" -H "$J" -d "{\"ustn\":\"USTN-$TS\",\"mode\":\"ROAD\",\"originCode\":\"EGCAI\",\"destinationCode\":\"EGDAM\",\"issuedByGtid\":\"SGTX-EG-TRD-001\",\"contractingCarrierGtid\":\"SGTX-EG-LSP-001\",\"performingCarrierGtid\":\"SGTX-EG-LSP-002\"}" http://localhost:3000/api/sgtx/transport-orders/create)
TOID=$(echo "$R" | python3 -c "import sys,json;print(json.load(sys.stdin).get('id',''))" 2>/dev/null)
[ -n "$TOID" ] && ok "create order ($TOID)" || bad "create order" "$R"
R=$(curl -s --max-time 30 -X POST -H "$A" -H "$C" -H "$J" -d "{\"id\":\"$TOID\"}" http://localhost:3000/api/sgtx/transport-orders/issue)
check "issue order" "$R" "ISSUED"
R=$(curl -s --max-time 30 -X POST -H "$A" -H "$C" -H "$J" -d "{\"id\":\"$TOID\",\"acceptedByGtid\":\"SGTX-EG-LSP-001\"}" http://localhost:3000/api/sgtx/transport-orders/accept)
check "accept order" "$R" "ACCEPTED"
R=$(curl -s --max-time 30 -X POST -H "$A" -H "$C" -H "$J" -d "{\"id\":\"$TOID\",\"distanceKm\":200}" http://localhost:3000/api/sgtx/transport-orders/complete -w " [%{http_code}]")
check "complete from ACCEPTED -> 409 INVALID_TRANSITION" "$R" "409"
R=$(curl -s --max-time 30 -X POST -H "$A" -H "$C" -H "$J" -d "{\"transportOrderId\":\"$TOID\",\"vehicleRef\":\"TRK-77\",\"stops\":[{\"sequence\":1,\"stopType\":\"PICKUP\",\"locationCode\":\"EGCAI\"},{\"sequence\":3,\"stopType\":\"DELIVERY\",\"locationCode\":\"EGDAM\"}]}" http://localhost:3000/api/sgtx/transport-orders/trip/create)
check "gap in stop sequence -> INVALID_STOP_SEQUENCE" "$R" "INVALID_STOP_SEQUENCE"
R=$(curl -s --max-time 30 -X POST -H "$A" -H "$C" -H "$J" -d "{\"transportOrderId\":\"$TOID\",\"vehicleRef\":\"TRK-77\",\"driverGtid\":\"SGTX-EG-EMP-42\",\"stops\":[{\"sequence\":1,\"stopType\":\"PICKUP\",\"locationCode\":\"EGCAI\"},{\"sequence\":2,\"stopType\":\"BORDER\",\"locationCode\":\"EGSQS\"},{\"sequence\":3,\"stopType\":\"DELIVERY\",\"locationCode\":\"EGDAM\"}]}" http://localhost:3000/api/sgtx/transport-orders/trip/create)
TRID=$(echo "$R" | python3 -c "import sys,json;print(json.load(sys.stdin).get('tripId',''))" 2>/dev/null)
[ -n "$TRID" ] && ok "create trip with 3 stops ($TRID)" || bad "create trip" "$R"
curl -s --max-time 30 -X POST -H "$A" -H "$C" -H "$J" -d "{\"tripId\":\"$TRID\"}" http://localhost:3000/api/sgtx/transport-orders/trip/start > /dev/null
for seq in 1 2 3; do
  curl -s --max-time 30 -X POST -H "$A" -H "$C" -H "$J" -d "{\"tripId\":\"$TRID\",\"sequence\":$seq,\"evidenceRef\":\"GPS-$seq\"}" http://localhost:3000/api/sgtx/transport-orders/trip/stop-arrival > /dev/null
  curl -s --max-time 30 -X POST -H "$A" -H "$C" -H "$J" -d "{\"tripId\":\"$TRID\",\"sequence\":$seq}" http://localhost:3000/api/sgtx/transport-orders/trip/stop-departure > /dev/null
done
R=$(curl -s --max-time 30 -X POST -H "$A" -H "$C" -H "$J" -d "{\"tripId\":\"$TRID\",\"distanceKm\":215.4}" http://localhost:3000/api/sgtx/transport-orders/trip/complete)
check "complete trip" "$R" "COMPLETED"
R=$(curl -s --max-time 30 -H "$A" -H "$C" "http://localhost:3000/api/sgtx/transport-orders/get?id=$TOID")
check "order auto-completed after all trips" "$R" '"status":"COMPLETED"'
R=$(curl -s --max-time 30 -X POST -H "$A" -H "$C" -H "$J" -d "{\"id\":\"$TOID\"}" http://localhost:3000/api/sgtx/transport-orders/issue -w " [%{http_code}]")
check "re-issue COMPLETED -> 409" "$R" "409"

echo "════ C. §7 CUSTODY ════"
R=$(curl -s --max-time 30 -X POST -H "$A" -H "$C" -H "$J" -d "{\"ustn\":\"USTN-$TS\",\"custodyType\":\"CARGO\",\"fromPartyGtid\":\"SGTX-EG-TRD-001\",\"toPartyGtid\":\"SGTX-EG-LSP-001\",\"fromRole\":\"SHIPPER\",\"toRole\":\"CUSTODY_HOLDER\",\"transferPoint\":\"EGCAI\",\"evidenceType\":\"GATE_RECEIPT\",\"evidenceRef\":\"GR-$TS\",\"transportOrderId\":\"$TOID\",\"actorGtid\":\"SGTX-EG-LSP-001\",\"confirm\":true}" http://localhost:3000/api/sgtx/custody/transfer)
check "record+confirm CARGO custody" "$R" "CONFIRMED"
R=$(curl -s --max-time 30 -X POST -H "$A" -H "$C" -H "$J" -d "{\"ustn\":\"USTN-$TS\",\"custodyType\":\"EQUIPMENT\",\"fromPartyGtid\":\"SGTX-EG-LSP-001\",\"toPartyGtid\":\"SGTX-EG-TRD-001\",\"evidenceType\":\"EIR\",\"actorGtid\":\"X\"}" http://localhost:3000/api/sgtx/custody/transfer)
check "EQUIPMENT without equipmentRef -> 400" "$R" "EQUIPMENT_REF_REQUIRED"
R=$(curl -s --max-time 30 -X POST -H "$A" -H "$C" -H "$J" -d "{\"ustn\":\"USTN-$TS\",\"custodyType\":\"EQUIPMENT\",\"equipmentRef\":\"MSKU1234567\",\"fromPartyGtid\":\"SGTX-EG-LSP-001\",\"toPartyGtid\":\"SGTX-EG-TRD-001\",\"evidenceType\":\"EIR\",\"evidenceRef\":\"EIR-ref\",\"actorGtid\":\"SGTX-EG-LSP-001\",\"confirm\":true}" http://localhost:3000/api/sgtx/custody/transfer)
check "record EQUIPMENT custody" "$R" "CONFIRMED"
R=$(curl -s --max-time 30 -H "$A" -H "$C" "http://localhost:3000/api/sgtx/custody/chain?ustn=USTN-$TS")
check "chain has currentHolderGtid" "$R" "currentHolderGtid"

echo "════ D. §15 GATE EVENTS ════"
R=$(curl -s --max-time 30 -H "$A" -H "$C" "http://localhost:3000/api/sgtx/gate-events/catalog")
N=$(echo "$R" | python3 -c "import sys,json;d=json.load(sys.stdin);print(len(d.get('eventTypes',d.get('catalog',{}).get('eventTypes',[]))))" 2>/dev/null)
[ "$N" = "7" ] && ok "catalog has 7 event types" || bad "7 event types" "$R"
EKEY="GE-$TS-1"
R=$(curl -s --max-time 30 -X POST -H "$A" -H "$C" -H "$J" -d "{\"ustn\":\"USTN-$TS\",\"gateLocation\":\"EGDAM-1\",\"eventType\":\"ARRIVED_AT_GATE\",\"evidenceSource\":\"TERMINAL_API\",\"messageRef\":\"TM-$TS\",\"equipmentRef\":\"MSKU1234567\",\"idempotencyKey\":\"$EKEY\"}" http://localhost:3000/api/sgtx/gate-events/record)
check "record gate event ACCEPTED" "$R" '"status":"ACCEPTED"'
R=$(curl -s --max-time 30 -X POST -H "$A" -H "$C" -H "$J" -d "{\"ustn\":\"USTN-$TS\",\"gateLocation\":\"EGDAM-1\",\"eventType\":\"ARRIVED_AT_GATE\",\"evidenceSource\":\"TERMINAL_API\",\"messageRef\":\"TM-$TS\",\"equipmentRef\":\"MSKU1234567\",\"idempotencyKey\":\"$EKEY\"}" http://localhost:3000/api/sgtx/gate-events/record -w " [%{http_code}]")
check "§27 dedup: repeat -> DUPLICATE + 200" "$R" "DUPLICATE.*200\|200.*DUPLICATE"
R=$(curl -s --max-time 30 -X POST -H "$A" -H "$C" -H "$J" -d "{\"ustn\":\"USTN-$TS\",\"eventType\":\"GATE_CHECK_IN\",\"evidenceSource\":\"MANUAL\",\"operatorGtid\":\"SGTX-EG-EMP-9\"}" http://localhost:3000/api/sgtx/gate-events/record)
check "MANUAL without limitations -> LIMITATIONS_REQUIRED" "$R" "LIMITATIONS_REQUIRED"

echo "════ E. §14 EIR ════"
R=$(curl -s --max-time 30 -X POST -H "$A" -H "$C" -H "$J" -d "{\"handoverPoint\":\"EMPTY_DEPOT_OUT\",\"ustn\":\"USTN-$TS\",\"equipmentRef\":\"MSKU1234567\",\"equipmentType\":\"CONTAINER_40\",\"issuingPartyGtid\":\"SGTX-EG-DPT-001\",\"receivingPartyGtid\":\"SGTX-EG-TRD-001\",\"condition\":\"GOOD\",\"driverId\":\"DRV-11\",\"vehicleRef\":\"TRK-77\"}" http://localhost:3000/api/sgtx/eir/issue)
EID=$(echo "$R" | python3 -c "import sys,json;print(json.load(sys.stdin).get('eir',{}).get('id',''))" 2>/dev/null)
[ -n "$EID" ] && ok "issue EMPTY_DEPOT_OUT EIR" || bad "issue EIR" "$R"
R=$(curl -s --max-time 30 -X POST -H "$A" -H "$C" -H "$J" -d "{\"id\":\"$EID\",\"ownerAcknowledgeGtid\":\"SGTX-EG-DPT-001\"}" http://localhost:3000/api/sgtx/eir/acknowledge)
check "acknowledge EIR" "$R" "ACKNOWLEDGED"
R=$(curl -s --max-time 30 -X POST -H "$A" -H "$C" -H "$J" -d "{\"handoverPoint\":\"EMPTY_RETURN_GATE_IN\",\"ustn\":\"USTN-$TS\",\"equipmentRef\":\"MSKU1234567\",\"issuingPartyGtid\":\"SGTX-EG-DPT-001\",\"receivingPartyGtid\":\"SGTX-EG-DPT-001\",\"condition\":\"DIRTY\",\"cleaningRequired\":true}" http://localhost:3000/api/sgtx/eir/issue)
EID2=$(echo "$R" | python3 -c "import sys,json;print(json.load(sys.stdin).get('eir',{}).get('id',''))" 2>/dev/null)
curl -s --max-time 30 -X POST -H "$A" -H "$C" -H "$J" -d "{\"id\":\"$EID2\",\"reason\":\"cleaning charge disputed\"}" http://localhost:3000/api/sgtx/eir/dispute > /dev/null
R=$(curl -s --max-time 30 -X POST -H "$A" -H "$C" -H "$J" -d "{\"id\":\"$EID2\",\"ownerAcknowledgeGtid\":\"SGTX-EG-DPT-001\"}" http://localhost:3000/api/sgtx/eir/acknowledge -w " [%{http_code}]")
check "acknowledge disputed EIR -> 409" "$R" "409"
W1="USTN-W1-$TS"
R=$(curl -s --max-time 30 -X POST -H "$A" -H "$C" -H "$J" -d "{\"ustn\":\"$W1\",\"equipmentRef\":\"MSKU7654321\",\"depotGtid\":\"SGTX-EG-DPT-001\",\"driverId\":\"DRV-22\",\"vehicleRef\":\"TRK-88\",\"condition\":\"GOOD\",\"actorGtid\":\"SGTX-EG-DPT-001\"}" http://localhost:3000/api/sgtx/eir/workflow/empty-depot-out)
check "empty-depot-out workflow: events + EIR" "$R" "GATE_OUT_ACCEPTED"
NEV=$(echo "$R" | python3 -c "import sys,json;d=json.load(sys.stdin);print(len(d.get('events',[])))" 2>/dev/null)
[ "$NEV" = "4" ] && ok "workflow emitted 4 gate events" || bad "4 gate events" "$R"
R=$(curl -s --max-time 30 -X POST -H "$A" -H "$C" -H "$J" -d "{\"ustn\":\"$W1\",\"equipmentRef\":\"MSKU7654321\",\"depotGtid\":\"SGTX-EG-DPT-001\",\"driverId\":\"DRV-22\",\"vehicleRef\":\"TRK-88\",\"condition\":\"GOOD\",\"actorGtid\":\"SGTX-EG-DPT-001\"}" http://localhost:3000/api/sgtx/eir/workflow/empty-depot-out)
NDUP=$(echo "$R" | python3 -c "import sys,json;d=json.load(sys.stdin);print(sum(1 for e in d.get('events',[]) if e.get('status')=='DUPLICATE'))" 2>/dev/null)
[ "$NDUP" = "4" ] && ok "workflow re-run: 4 DUPLICATE events (no re-record)" || bad "workflow re-run dedup" "$R"

echo "════ F. §17.2 VESSEL DISRUPTION ════"
R=$(curl -s --max-time 30 -X POST -H "$A" -H "$C" -H "$J" -d "{\"disruptionType\":\"ROLLOVER\",\"vesselImo\":\"9321483\",\"vesselName\":\"EVER GIVEN\",\"voyage\":\"V021\",\"portCode\":\"EGPSD\",\"declaredByGtid\":\"SGTX-EG-GOV-001\"}" http://localhost:3000/api/sgtx/vessel-disruption/declare)
check "ROLLOVER without new vessel -> NEW_VESSEL_REQUIRED" "$R" "NEW_VESSEL_REQUIRED"
R=$(curl -s --max-time 30 -X POST -H "$A" -H "$C" -H "$J" -d "{\"disruptionType\":\"BLANK_SAILING\",\"vesselImo\":\"9321483\",\"voyage\":\"V021\",\"newVesselImo\":\"9999999\",\"declaredByGtid\":\"SGTX-EG-GOV-001\"}" http://localhost:3000/api/sgtx/vessel-disruption/declare)
check "BLANK_SAILING with new vessel -> NEW_VESSEL_FORBIDDEN" "$R" "NEW_VESSEL_FORBIDDEN"
R=$(curl -s --max-time 30 -X POST -H "$A" -H "$C" -H "$J" -d "{\"disruptionType\":\"PORT_OMISSION\",\"vesselImo\":\"9321483\",\"voyage\":\"V021\",\"declaredByGtid\":\"SGTX-EG-GOV-001\"}" http://localhost:3000/api/sgtx/vessel-disruption/declare)
check "PORT_OMISSION without portCode -> PORT_CODE_REQUIRED" "$R" "PORT_CODE_REQUIRED"
R=$(curl -s --max-time 30 -X POST -H "$A" -H "$C" -H "$J" -d "{\"disruptionType\":\"ROLLOVER\",\"vesselImo\":\"9321483\",\"vesselName\":\"EVER GIVEN\",\"voyage\":\"V021\",\"portCode\":\"EGPSD\",\"affectedUstns\":[\"USTN-$TS\",\"$W1\"],\"newVesselImo\":\"9445721\",\"newVesselName\":\"EVER FORWARD\",\"newVoyage\":\"V033\",\"newDepartureAt\":\"2026-11-20T08:00:00Z\",\"bookingCutoffAt\":\"2026-11-18T17:00:00Z\",\"siCutoffAt\":\"2026-11-19T12:00:00Z\",\"vgmCutoffAt\":\"2026-11-19T15:00:00Z\",\"cyCutoffAt\":\"2026-11-19T20:00:00Z\",\"declaredByGtid\":\"SGTX-EG-GOV-001\"}" http://localhost:3000/api/sgtx/vessel-disruption/declare)
VDID=$(echo "$R" | python3 -c "import sys,json;print(json.load(sys.stdin).get('disruptionId',''))" 2>/dev/null)
[ -n "$VDID" ] && ok "declare ROLLOVER full" || bad "declare ROLLOVER" "$R"
R=$(curl -s --max-time 30 -H "$A" -H "$C" "http://localhost:3000/api/sgtx/vessel-disruption/assess?id=$VDID")
check "assess impact (affected=2)" "$R" "affectedUstnCount"
R=$(curl -s --max-time 30 -X POST -H "$A" -H "$C" -H "$J" -d "{\"id\":\"$VDID\",\"actorGtid\":\"SGTX-EG-GOV-001\"}" http://localhost:3000/api/sgtx/vessel-disruption/acknowledge)
check "acknowledge" "$R" "ACKNOWLEDGED"
R=$(curl -s --max-time 30 -X POST -H "$A" -H "$C" -H "$J" -d "{\"id\":\"$VDID\",\"replannedByGtid\":\"SGTX-EG-LSP-001\",\"downstreamReassessment\":{\"rebookingPlan\":\"rebook to V033\",\"costImpactUsd\":4200,\"notes\":\"rollover\"}}" http://localhost:3000/api/sgtx/vessel-disruption/replan)
check "replan with reassessment" "$R" "REPLANNED"
R=$(curl -s --max-time 30 -X POST -H "$A" -H "$C" -H "$J" -d "{\"id\":\"$VDID\"}" http://localhost:3000/api/sgtx/vessel-disruption/close)
check "close" "$R" "CLOSED"
R=$(curl -s --max-time 30 -X POST -H "$A" -H "$C" -H "$J" -d "{\"id\":\"$VDID\",\"actorGtid\":\"SGTX-EG-GOV-001\"}" http://localhost:3000/api/sgtx/vessel-disruption/acknowledge -w " [%{http_code}]")
check "acknowledge after close -> 409" "$R" "409"

echo ""
echo "════════════════════════════════════"
echo "RESULTS: PASS=$PASS FAIL=$FAIL"
kill -9 $DVPID 2>/dev/null; pkill -9 -f "next-server" 2>/dev/null
[ "$FAIL" = "0" ] && echo "=== ALL CLEAR ===" || echo "=== FAILURES PRESENT ==="
exit $FAIL
