#!/bin/bash
cd /home/z/my-project
pkill -9 -f "next-server\|next dev\|bun run dev" 2>/dev/null; sleep 3
nohup bun run dev > /home/z/my-project/dev.log 2>&1 & DVPID=$!
for i in $(seq 1 45); do sleep 1; [ "$(curl -s -o /dev/null -w '%{http_code}' http://localhost:3000/ 2>/dev/null)" = "200" ] && break; done
curl -s -o /dev/null http://localhost:3000/api/v1/auth/demo-login 2>/dev/null; sleep 2
TOK=$(curl -s -X POST -H "Content-Type: application/json" -d '{"portal_id":"trader-seller"}' http://localhost:3000/api/v1/auth/demo-login | grep -o '"session_token":"[^"]*"' | cut -d'"' -f4)
CSRF=$(echo "$TOK" | cut -d. -f2 | base64 -d 2>/dev/null | grep -o '"csrf":"[^"]*"' | cut -d'"' -f4)
A="Authorization: Bearer $TOK"; C="X-CSRF-Token: $CSRF"; J="Content-Type: application/json"
WHID=$(curl -s -X POST -H "$A" -H "$C" -H "$J" -d '{"gtid":"SGTX-EG-WHS-CF1","name":"Conflict WH","countryCode":"EG","dockDoors":2}' http://localhost:3000/api/sgtx/warehouse/create | grep -o '"warehouseId":"[^"]*"' | cut -d'"' -f4)
echo "warehouseId=$WHID"
echo "--- book D1 09:00-11:00 (should 200) ---"
curl -s -w " [%{http_code}]" -X POST -H "$A" -H "$C" -H "$J" -d "{\"warehouseId\":\"$WHID\",\"ustn\":\"CF-A\",\"appointmentWindowStart\":\"2026-11-12T09:00:00Z\",\"appointmentWindowEnd\":\"2026-11-12T11:00:00Z\",\"dockDoor\":\"D1\"}" http://localhost:3000/api/sgtx/warehouse/appointment; echo ""
echo "--- book D1 09:30-10:30 overlapping (should 409 DOCK_CONFLICT) ---"
curl -s -w " [%{http_code}]" -X POST -H "$A" -H "$C" -H "$J" -d "{\"warehouseId\":\"$WHID\",\"ustn\":\"CF-B\",\"appointmentWindowStart\":\"2026-11-12T09:30:00Z\",\"appointmentWindowEnd\":\"2026-11-12T10:30:00Z\",\"dockDoor\":\"D1\"}" http://localhost:3000/api/sgtx/warehouse/appointment; echo ""
echo "--- book D2 09:30-10:30 different door (should 200) ---"
curl -s -w " [%{http_code}]" -X POST -H "$A" -H "$C" -H "$J" -d "{\"warehouseId\":\"$WHID\",\"ustn\":\"CF-C\",\"appointmentWindowStart\":\"2026-11-12T09:30:00Z\",\"appointmentWindowEnd\":\"2026-11-12T10:30:00Z\",\"dockDoor\":\"D2\"}" http://localhost:3000/api/sgtx/warehouse/appointment; echo ""
echo "--- book D1 11:00-12:00 non-overlapping (should 200) ---"
curl -s -w " [%{http_code}]" -X POST -H "$A" -H "$C" -H "$J" -d "{\"warehouseId\":\"$WHID\",\"ustn\":\"CF-D\",\"appointmentWindowStart\":\"2026-11-12T11:00:00Z\",\"appointmentWindowEnd\":\"2026-11-12T12:00:00Z\",\"dockDoor\":\"D1\"}" http://localhost:3000/api/sgtx/warehouse/appointment; echo ""
kill -9 $DVPID 2>/dev/null; pkill -9 -f next-server 2>/dev/null
echo "=== done ==="
