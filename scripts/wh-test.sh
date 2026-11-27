#!/bin/bash
# SGTX warehouse lifecycle transient test — all in one process to beat sandbox harvesting.
cd /home/z/my-project
pkill -9 -f "next-server\|next dev\|bun run dev" 2>/dev/null
sleep 3
nohup bun run dev > /home/z/my-project/dev.log 2>&1 &
DVPID=$!
echo "dev pid=$DVPID, waiting for health..."
for i in $(seq 1 45); do
  sleep 1
  code=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/ 2>/dev/null)
  if [ "$code" = "200" ]; then echo "healthy after ${i}s"; break; fi
done
curl -s -o /dev/null http://localhost:3000/api/v1/auth/demo-login 2>/dev/null
sleep 2
DL=$(curl -s --max-time 30 -X POST -H "Content-Type: application/json" -d '{"portal_id":"trader-seller"}' http://localhost:3000/api/v1/auth/demo-login)
TOK=$(echo "$DL" | grep -o '"session_token":"[^"]*"' | cut -d'"' -f4)
echo "token len: ${#TOK}"
if [ -z "$TOK" ]; then echo "FAILED: no token. DL=$DL"; kill -9 $DVPID 2>/dev/null; pkill -9 -f next-server 2>/dev/null; exit 1; fi
CSRF=$(echo "$TOK" | cut -d. -f2 | base64 -d 2>/dev/null | grep -o '"csrf":"[^"]*"' | cut -d'"' -f4)
A="Authorization: Bearer $TOK"; C="X-CSRF-Token: $CSRF"; J="Content-Type: application/json"
echo "--- 1. create warehouse ---"
WHID=$(curl -s --max-time 15 -X POST -H "$A" -H "$C" -H "$J" -d '{"gtid":"SGTX-EG-WHS-T01","name":"Cairo DC","countryCode":"EG","dockDoors":3}' http://localhost:3000/api/sgtx/warehouse/create | grep -o '"warehouseId":"[^"]*"' | cut -d'"' -f4)
echo "warehouseId=$WHID"
U1="SGTX-WH-$(date +%s)"
echo "--- 2. appointment ---"
R1=$(curl -s --max-time 15 -X POST -H "$A" -H "$C" -H "$J" -d "{\"warehouseId\":\"$WHID\",\"ustn\":\"$U1\",\"asnRef\":\"ASN1\",\"appointmentWindowStart\":\"2026-11-12T09:00:00Z\",\"appointmentWindowEnd\":\"2026-11-12T11:00:00Z\",\"dockDoor\":\"D1\",\"sku\":\"SKU-A\",\"lotBatch\":\"LOT1\",\"quantity\":100,\"uom\":\"CTN\"}" http://localhost:3000/api/sgtx/warehouse/appointment)
echo "$R1"
RCID=$(echo "$R1" | grep -o '"receiptId":"[^"]*"' | cut -d'"' -f4)
echo "--- 3. receive ---"; curl -s --max-time 15 -X POST -H "$A" -H "$C" -H "$J" -d "{\"receiptId\":\"$RCID\",\"asnRef\":\"ASN1\",\"actorGtid\":\"LSP\",\"condition\":\"GOOD\"}" http://localhost:3000/api/sgtx/warehouse/receive; echo ""
echo "--- 4. inspect+putaway ---"; curl -s --max-time 15 -X POST -H "$A" -H "$C" -H "$J" -d "{\"receiptId\":\"$RCID\",\"inspectorGtid\":\"LAB\",\"condition\":\"GOOD\",\"putAwayLocation\":\"A-1-3\"}" http://localhost:3000/api/sgtx/warehouse/inspect; echo ""
echo "--- 5. pick ---"; curl -s -w " [%{http_code}]" --max-time 15 -X POST -H "$A" -H "$C" -H "$J" -d "{\"receiptId\":\"$RCID\",\"movementType\":\"PICK\",\"actorGtid\":\"LSP\"}" http://localhost:3000/api/sgtx/warehouse/move; echo ""
echo "--- 6. pack ---"; curl -s -w " [%{http_code}]" --max-time 15 -X POST -H "$A" -H "$C" -H "$J" -d "{\"receiptId\":\"$RCID\",\"movementType\":\"PACK\",\"actorGtid\":\"LSP\"}" http://localhost:3000/api/sgtx/warehouse/move; echo ""
echo "--- 7. dispatch ---"; curl -s -w " [%{http_code}]" --max-time 15 -X POST -H "$A" -H "$C" -H "$J" -d "{\"receiptId\":\"$RCID\",\"movementType\":\"DISPATCH\",\"actorGtid\":\"LSP\"}" http://localhost:3000/api/sgtx/warehouse/move; echo ""
echo "--- 8. release ---"; curl -s -w " [%{http_code}]" --max-time 15 -X POST -H "$A" -H "$C" -H "$J" -d "{\"receiptId\":\"$RCID\",\"movementType\":\"RELEASE\",\"actorGtid\":\"LSP\"}" http://localhost:3000/api/sgtx/warehouse/move; echo ""
echo "--- 9. invalid transition (pick from RELEASED -> 409) ---"; curl -s -w " [%{http_code}]" --max-time 15 -X POST -H "$A" -H "$C" -H "$J" -d "{\"receiptId\":\"$RCID\",\"movementType\":\"PICK\",\"actorGtid\":\"X\"}" http://localhost:3000/api/sgtx/warehouse/move; echo ""
echo "--- 10. dock conflict (D1 same window -> 409) ---"; curl -s -w " [%{http_code}]" --max-time 15 -X POST -H "$A" -H "$C" -H "$J" -d "{\"warehouseId\":\"$WHID\",\"ustn\":\"CONFLICT\",\"appointmentWindowStart\":\"2026-11-12T09:30:00Z\",\"appointmentWindowEnd\":\"2026-11-12T10:30:00Z\",\"dockDoor\":\"D1\"}" http://localhost:3000/api/sgtx/warehouse/appointment; echo ""
echo "--- 11. dashboard ---"; curl -s --max-time 15 -H "$A" "http://localhost:3000/api/sgtx/warehouse/status?warehouseId=$WHID" | python3 -c "import sys,json; d=json.load(sys.stdin); print('ok:',d['ok'],'| summary:',d.get('summary'),'| receipts:',len(d.get('receipts',[])),'| inventory:',len(d.get('inventory',[])),'| movements:',len(d.get('movements',[])))" 2>/dev/null || echo "(parse skipped)"
kill -9 $DVPID 2>/dev/null; pkill -9 -f "next-server" 2>/dev/null
echo "=== done ==="
