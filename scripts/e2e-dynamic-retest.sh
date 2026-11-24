#!/usr/bin/env bash
# SGTX E2E retest — DYNAMIC-2..9 workflows (single bash invocation).
set -u
B="http://localhost:3000"
PY="python3 -c"

echo "════════════════════════════════════════════════════════════"
echo " 0. Landing + health"
code=$(curl -s -o /dev/null -w "%{http_code}" $B/ --max-time 10)
echo " GET / -> $code"

echo "════════════════════════════════════════════════════════════"
echo " 1. Buyer session (trader-buyer)"
BUY=$(curl -s -X POST $B/api/v1/auth/demo-login -H 'Content-Type: application/json' -d '{"portal_id":"trader-buyer"}')
BTOK=$(echo "$BUY" | $PY "import sys,json;print(json.load(sys.stdin).get('session_token',''))")
BCSRF=$(echo "$BUY" | $PY "import sys,json;print(json.load(sys.stdin).get('csrf_token',''))")
BTEN=$(echo "$BUY" | $PY "import sys,json;d=json.load(sys.stdin);t=d.get('tenant') or {};print(t.get('gtid') if isinstance(t,dict) else t)")
echo " buyer tenant: $BTEN"

# Seller session created early for IDOR-correct inbox checks
SEL=$(curl -s -X POST $B/api/v1/auth/demo-login -H 'Content-Type: application/json' -d '{"portal_id":"trader-seller"}')
STOK=$(echo "$SEL" | $PY "import sys,json;print(json.load(sys.stdin).get('session_token',''))")
SCSRF=$(echo "$SEL" | $PY "import sys,json;print(json.load(sys.stdin).get('csrf_token',''))")
STEN=$(echo "$SEL" | $PY "import sys,json;d=json.load(sys.stdin);t=d.get('tenant') or {};print(t.get('gtid') if isinstance(t,dict) else t)")
echo " seller tenant: $STEN"

echo "════════════════════════════════════════════════════════════"
echo " 2. Dashboard (buyer)"
DASH=$(curl -s "$B/api/sgtx/dashboard?tenant=$BTEN" -H "Cookie:sgtx-session=$BTOK")
echo " dashboard keys: $(echo "$DASH" | $PY "import sys,json;d=json.load(sys.stdin);print(sorted([k for k in d.keys()])[:12])")"

echo "════════════════════════════════════════════════════════════"
echo " 3. DYNAMIC-4: compliance overview (NEW endpoint)"
OV=$(curl -s "$B/api/sgtx/compliance/overview?tenant=$BTEN" -H "Cookie:sgtx-session=$BTOK")
echo " overview: $(echo "$OV" | $PY "import sys,json;d=json.load(sys.stdin);print('ok',d.get('ok'),'counts',d.get('counts'),'sanctions',d.get('sanctions'),'consent#',len(d.get('consent',[])))")"

echo "════════════════════════════════════════════════════════════"
echo " 4. DYNAMIC-8: carbon calculator (NEW endpoint)"
CARB=$(curl -s -X POST "$B/api/sgtx/ai/carbon" -H "Cookie:sgtx-session=$BTOK" -H "x-csrf-token:$BCSRF" -H "Content-Type:application/json" -d '{"netWeightKg":20000,"originCountry":"EG","destCountry":"DE","transportMode":"SEA","containerCount":2,"coldChain":true}')
echo " carbon: $(echo "$CARB" | $PY "import sys,json;d=json.load(sys.stdin);print('total',d.get('total'),'kg | s1',d.get('scope1'),'s2',d.get('scope2'),'s3',d.get('scope3'),'| cbam',d.get('cbamApplicable'),'| dist',d.get('breakdown',{}).get('distanceKm'))")"

echo "════════════════════════════════════════════════════════════"
echo " 5. QUOTED trade for negotiation (buyer side)"
QTRADES=$(echo "$DASH" | $PY "import sys,json;d=json.load(sys.stdin);ts=[t for t in (d.get('tradesAsBuyer') or []) if t.get('status')=='QUOTED'];print(json.dumps([{'id':t['id'],'ustn':t['ustn'],'buyer':t['buyerGtid'],'seller':t['sellerGtid']} for t in ts[:3]]))")
QN=$(echo "$QTRADES" | $PY "import sys,json;print(len(json.load(sys.stdin)))")
echo " quoted trades: $QN"
if [ "$QN" -gt 0 ]; then
  QT=$(echo "$QTRADES" | $PY "import sys,json;print(json.dumps(json.load(sys.stdin)[0]))")
  USTN=$(echo "$QT" | $PY "import sys,json;print(json.load(sys.stdin)['ustn'])")
  SELLER=$(echo "$QT" | $PY "import sys,json;print(json.load(sys.stdin)['seller'])")
  echo " negotiating on: $USTN"

  echo " 5a. DYNAMIC-2 + ROOT-CAUSE: quote/counter -> negotiation round + REAL inbox item"
  CTR=$(curl -s -X POST "$B/api/sgtx/quote/counter" -H "Cookie:sgtx-session=$BTOK" -H "x-csrf-token:$BCSRF" -H "Content-Type:application/json" -d "{\"ustn\":\"$USTN\",\"price\":98000,\"reason\":\"Market index shows a lower average for this commodity this week\",\"proposerGtid\":\"$BTEN\"}")
  echo "  counter: $(echo "$CTR" | $PY "import sys,json;d=json.load(sys.stdin);print('ok',d.get('ok'),'status',d.get('status'),'negId',(d.get('negotiationId') or '')[:12])")"
  INBOX=$(curl -s "$B/api/sgtx/inbox?tenantGtid=$SELLER" -H "Cookie:sgtx-session=$STOK")
  echo "  seller inbox has counter: $(echo "$INBOX" | $PY "import sys,json;d=json.load(sys.stdin);items=d if isinstance(d,list) else d.get('items',d.get('inbox',[]));print(any('Counter-offer received' in str(i.get('title','')) for i in items))")"

  echo " 5b. DYNAMIC-2: GET negotiation rounds"
  NEGS=$(curl -s "$B/api/sgtx/negotiation?ustn=$USTN" -H "Cookie:sgtx-session=$BTOK")
  echo "  rounds: $(echo "$NEGS" | $PY "import sys,json;d=json.load(sys.stdin);print(d.get('count'),'latest',((d.get('negotiations') or [{}])[0]).get('status'))")"
  NID=$(echo "$NEGS" | $PY "import sys,json;d=json.load(sys.stdin);ns=[n for n in d.get('negotiations',[]) if n.get('status')=='PENDING'];print(ns[0]['id'] if ns else '')")
  if [ -n "$NID" ]; then
    echo " 5c. DYNAMIC-6: PATCH respond REJECTED"
    R=$(curl -s -X PATCH "$B/api/sgtx/negotiation/$NID" -H "Cookie:sgtx-session=$BTOK" -H "x-csrf-token:$BCSRF" -H "Content-Type:application/json" -d '{"response":"REJECTED"}')
    echo "  respond: $(echo "$R" | $PY "import sys,json;d=json.load(sys.stdin);print('ok',d.get('ok'),'status',((d.get('negotiation') or {}).get('status')))")"
  fi

  echo " 5d. ROOT-CAUSE: quote/extension -> REAL inbox item"
  EXT=$(curl -s -X POST "$B/api/sgtx/quote/extension" -H "Cookie:sgtx-session=$BTOK" -H "x-csrf-token:$BCSRF" -H "Content-Type:application/json" -d "{\"ustn\":\"$USTN\",\"duration\":\"48h\",\"reason\":\"Need finance director approval\",\"requesterGtid\":\"$BTEN\"}")
  echo "  extension: $(echo "$EXT" | $PY "import sys,json;d=json.load(sys.stdin);print('ok',d.get('ok'),'deadline',d.get('proposedDeadline'))")"
  INBOX2=$(curl -s "$B/api/sgtx/inbox?tenantGtid=$SELLER" -H "Cookie:sgtx-session=$STOK")
  echo "  seller inbox has extension: $(echo "$INBOX2" | $PY "import sys,json;d=json.load(sys.stdin);items=d if isinstance(d,list) else d.get('items',d.get('inbox',[]));print(any('extension request' in str(i.get('title','')).lower() for i in items))")"
fi

echo "════════════════════════════════════════════════════════════"
echo " 6. DYNAMIC-6: Create PO (buyer) from an eligible trade"
ELIG=$(echo "$DASH" | $PY "import sys,json;d=json.load(sys.stdin);ts=[t for t in (d.get('tradesAsBuyer') or []) if t.get('status') in ('QUOTE_ACCEPTED','BUYER_SUBMITTED','CONTRACT_SIGNED','IN_EXECUTION','DELIVERED')];print(json.dumps([{'id':t['id'],'ustn':t['ustn'],'buyer':t['buyerGtid'],'seller':t['sellerGtid'],'incoterm':t['incoterm']} for t in ts[:3]]))")
EN=$(echo "$ELIG" | $PY "import sys,json;print(len(json.load(sys.stdin)))")
echo " eligible trades: $EN"
if [ "$EN" -gt 0 ]; then
  PO=$(curl -s -X POST "$B/api/sgtx/orders/purchase-order" -H "Cookie:sgtx-session=$BTOK" -H "x-csrf-token:$BCSRF" -H "Content-Type:application/json" -d "$(echo "$ELIG" | $PY "import sys,json;t=json.load(sys.stdin)[0];print(json.dumps({'ustn':t['ustn'],'tradeId':t['id'],'buyerGtid':t['buyer'],'sellerGtid':t['seller'],'incoterm':t['incoterm'],'currency':'USD','items':[{'description':'E2E PO item','quantity':100,'unitPrice':10,'totalPrice':1000}]}))")")
  echo " create PO: $(echo "$PO" | $PY "import sys,json;d=json.load(sys.stdin);print('ok',d.get('ok'),'po',((d.get('purchaseOrder') or {}).get('poNumber') or '—'),'err',d.get('error'))")"
  POL=$(curl -s "$B/api/sgtx/orders/purchase-order?buyerGtid=$BTEN" -H "Cookie:sgtx-session=$BTOK")
  echo " PO list count: $(echo "$POL" | $PY "import sys,json;d=json.load(sys.stdin);rows=d.get('purchaseOrders') or d.get('orders') or d.get('rows') or [];print(len(rows))")"
fi

echo "════════════════════════════════════════════════════════════"
echo " 7. Seller session — DYNAMIC-3: distressed declare from REAL trade"
echo " (seller session established in section 1: $STEN)"
SDASH=$(curl -s "$B/api/sgtx/dashboard?tenant=$STEN" -H "Cookie:sgtx-session=$STOK")
STR=$(echo "$SDASH" | $PY "import sys,json;d=json.load(sys.stdin);ts=(d.get('tradesAsSeller') or []);print(json.dumps([{'id':t['id'],'ustn':t['ustn'],'commodity':t['commodity'],'kg':t.get('netWeightKg') or t.get('grossWeightKg'),'usd':t.get('tradeValueUsd')} for t in ts[:3]]))")
SN=$(echo "$STR" | $PY "import sys,json;print(len(json.load(sys.stdin)))")
echo " seller trades: $SN"
if [ "$SN" -gt 0 ]; then
  DEC=$(curl -s -X POST "$B/api/sgtx/distressed/declare" -H "Cookie:sgtx-session=$STOK" -H "x-csrf-token:$SCSRF" -H "Content-Type:application/json" -d "$(echo "$STR" | $PY "import sys,json;t=json.load(sys.stdin)[0];print(json.dumps({'tradeId':t['id'],'ustn':t['ustn'],'sellerGtid':'$STEN','commodity':t['commodity'],'quantityKg':int(t['kg'] or 1000),'conditionScore':72,'conditionNotes':'E2E: cold chain interrupted during transhipment, partial thaw on top pallets.','originalValueUsd':int(t['usd'] or 10000),'privacyLevel':'ANONYMOUS'}))")")
  echo " declare: $(echo "$DEC" | $PY "import sys,json;d=json.load(sys.stdin);print('ok',d.get('ok') or d.get('listingId') is not None,'listing',(d.get('listingId') or 'FAIL')[:10],'suggested',d.get('suggestedPrice'),'band',d.get('conditionBand'),'err',d.get('error'))")"
  LST=$(curl -s "$B/api/sgtx/distressed/listings?sellerGtid=$STEN" -H "Cookie:sgtx-session=$STOK")
  echo " listings under tenant: $(echo "$LST" | $PY "import sys,json;d=json.load(sys.stdin);print(d.get('count'))")"
fi

echo "════════════════════════════════════════════════════════════"
echo " 8. DYNAMIC-5: LSP milestone confirm"
LSP=$(curl -s -X POST $B/api/v1/auth/demo-login -H 'Content-Type: application/json' -d '{"portal_id":"lsp"}')
LTOK=$(echo "$LSP" | $PY "import sys,json;print(json.load(sys.stdin).get('session_token',''))")
LCSRF=$(echo "$LSP" | $PY "import sys,json;print(json.load(sys.stdin).get('csrf_token',''))")
LTEN=$(echo "$LSP" | $PY "import sys,json;d=json.load(sys.stdin);t=d.get('tenant') or {};print(t.get('gtid') if isinstance(t,dict) else t)")
LDASH=$(curl -s "$B/api/sgtx/dashboard?tenant=$LTEN" -H "Cookie:sgtx-session=$LTOK")
LSHIP=$(echo "$LDASH" | $PY "import sys,json;d=json.load(sys.stdin);ss=[s for s in (d.get('shipmentsCarrier') or []) if (s.get('trade') or {}).get('ustn')];print(json.dumps([{'ustn':(s.get('trade') or {}).get('ustn'),'status':s.get('status')} for s in ss[:3]]))")
LN=$(echo "$LSHIP" | $PY "import sys,json;print(len(json.load(sys.stdin)))")
echo " LSP shipments: $LN"
if [ "$LN" -gt 0 ]; then
  MS=$(curl -s -X POST "$B/api/sgtx/milestone/confirm" -H "Cookie:sgtx-session=$LTOK" -H "x-csrf-token:$LCSRF" -H "Content-Type:application/json" -d "$(echo "$LSHIP" | $PY "import sys,json;s=json.load(sys.stdin)[0];n={'PLANNED':'CONTAINER_LOADED','LOADED':'DEPARTED','DEPARTED':'IN_TRANSIT','IN_TRANSIT':'ARRIVED','ARRIVED':'CUSTOMS_CLEARED','RELEASED':'DELIVERED'};print(json.dumps({'ustn':s['ustn'],'milestone':n.get(s['status'],'CONTAINER_LOADED'),'confirmedByGtid':'$LTEN','metadata':{'e2e':True}}))")")
  echo " milestone: $(echo "$MS" | $PY "import sys,json;d=json.load(sys.stdin);print('ok',bool(d.get('ok') or d.get('milestone')),'->',d.get('shipmentStatus') or d.get('error'))")"
fi

echo "════════════════════════════════════════════════════════════"
echo " 9. GAP-FIX: ERP adapter test endpoint"
ERPS=$(curl -s "$B/api/sgtx/finance/erp-adapters" -H "Cookie:sgtx-session=$BTOK")
EID=$(echo "$ERPS" | $PY "import sys,json
try:
  d=json.load(sys.stdin)
  rows=d.get('adapters') or d.get('rows') or (d if isinstance(d,list) else [])
  print(rows[0]['id'] if rows else '')
except Exception:
  print('')")
if [ -n "$EID" ]; then
  ET2=$(curl -s -X POST "$B/api/sgtx/finance/erp-adapters/$EID/test" -H "Cookie:sgtx-session=$BTOK" -H "x-csrf-token:$BCSRF" -H "Content-Type:application/json" -d '{}')
  echo " erp test: $(echo "$ET2" | $PY "import sys,json;d=json.load(sys.stdin);print('ok',d.get('ok'),'adapter',bool(d.get('adapter')),'err',d.get('error'))")"
else
  echo " no ERP adapters in DB — verifying honest 404"
  ET3=$(curl -s -o /dev/null -w "%{http_code}" -X POST "$B/api/sgtx/finance/erp-adapters/nonexistent-id/test" -H "Cookie:sgtx-session=$BTOK" -H "x-csrf-token:$BCSRF" -H "Content-Type:application/json" -d '{}')
  echo " 404-honesty: HTTP $ET3"
fi

echo "════════════════════════════════════════════════════════════"
echo " 10. inbox/notify (NEW endpoint) + lab certificate"
SUSTN=$(echo "$STR" | $PY "import sys,json;t=json.load(sys.stdin);print(t[0]['ustn'] if t else '')")
if [ -n "$SUSTN" ]; then
  NOT=$(curl -s -X POST "$B/api/sgtx/inbox/notify" -H "Cookie:sgtx-session=$STOK" -H "x-csrf-token:$SCSRF" -H "Content-Type:application/json" -d "{\"tenantGtid\":\"$BTEN\",\"ustn\":\"$SUSTN\",\"category\":\"CONTRACT\",\"title\":\"E2E: addendum reminder\",\"description\":\"E2E reminder from seller $STEN to sign the logistics addendum.\",\"ctaLabel\":\"Sign Addendum\"}")
  echo " notify: $(echo "$NOT" | $PY "import sys,json;d=json.load(sys.stdin);print('ok',d.get('ok'),'itemId',(d.get('itemId') or 'FAIL')[:10])")"
  BIN=$(curl -s "$B/api/sgtx/inbox?tenantGtid=$BTEN" -H "Cookie:sgtx-session=$BTOK")
  echo " buyer inbox reminder present: $(echo "$BIN" | $PY "import sys,json;d=json.load(sys.stdin);items=d if isinstance(d,list) else d.get('items',d.get('inbox',[]));print(any('E2E: addendum reminder' in str(i.get('title','')) for i in items))")"
fi
# FIX (2026-11-19): /api/sgtx/lab-tests REQUIRES ?ustn= (400 without it) —
# querying bare returned an error object, so LID was always empty and the
# certificate sub-check was silently skipped. Query the buyer's IN_EXECUTION
# trade (the lab test is attached to the goods being bought).
BUYEXEC=$(echo "$DASH" | $PY "import sys,json;d=json.load(sys.stdin);ts=[t for t in (d.get('tradesAsBuyer') or []) if t.get('status')=='IN_EXECUTION'];print(ts[0]['ustn'] if ts else '')")
LAB=$(curl -s "$B/api/sgtx/lab-tests?ustn=${BUYEXEC}" -H "Cookie:sgtx-session=$BTOK")
LID=$(echo "$LAB" | $PY "import sys,json
try:
  d=json.load(sys.stdin)
  rows=d.get('labTests') or d.get('tests') or (d if isinstance(d,list) else [])
  done=[t for t in rows if t.get('status')=='COMPLETED']
  print(done[0]['id'] if done else '')
except Exception:
  print('')")
if [ -n "$LID" ]; then
  LP=$(curl -s -o /dev/null -w "%{http_code}" "$B/api/sgtx/lab-tests/$LID/certificate-pdf" -H "Cookie:sgtx-session=$BTOK")
  echo " lab certificate-pdf: HTTP $LP"
else
  echo " lab certificate: no COMPLETED lab tests visible to buyer (skipped)"
fi

echo "════════════════════════════════════════════════════════════"
echo " 11. DYNAMIC-7: wizard tenant directory"
TEN=$(curl -s "$B/api/sgtx/tenants")
echo " tenants: $(echo "$TEN" | $PY "import sys,json;d=json.load(sys.stdin);print(len(d),'total | TRD:',len([t for t in d if t.get('type')=='TRD']),'| sample:',(next((t.get('legalName') for t in d if t.get('type')=='TRD'),'—')))")"

echo "════════════════════════════════════════════════════════════"
echo " DONE"
