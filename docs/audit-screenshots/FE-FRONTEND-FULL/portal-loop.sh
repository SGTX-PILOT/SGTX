#!/usr/bin/env bash
# Cycles through portals 4-12, capturing screenshots + counting H3 sections
set -uo pipefail
cd /home/z/my-project/audit-screenshots/FE-FRONTEND-FULL

PORTALS=(
  "SHIP SHIP"
  "LAB LAB"
  "QC QC"
  "CBR CBR"
  "FIN Bank FIN · BANK"
  "PFI FIN · PRIVATE"
  "GOV GOV"
  "Admin ADM"
  "MP MP"
)
SLUGS=(SHIP LAB QC CBR FIN PFI GOV ADM MP)
i=0
for NAME in "${PORTALS[@]}"; do
  SLUG="${SLUGS[$i]}"
  echo "=== Portal: $NAME (slug=$SLUG) ==="
  agent-browser open http://localhost:3000/ --timeout 60000 > /dev/null 2>&1
  sleep 2
  agent-browser find role button click --name "Explore Portals" 2>&1 | tail -1
  sleep 1
  agent-browser find role button click --name "$NAME" 2>&1 | tail -1
  sleep 1
  agent-browser screenshot "${SLUG}-preview.png" 2>&1 | tail -1
  agent-browser find role button click --name "Open Interactive Dashboard" 2>&1 | tail -1
  sleep 3
  agent-browser screenshot --full "${SLUG}-dashboard-full.png" 2>&1 | tail -1
  H3_COUNT=$(agent-browser snapshot -i 2>/dev/null | grep -E "heading.*level=3" | grep -vE "Custodial|Opaque|Jurisdictional|Reconciliation|Non-custodial|Governor-g|Jurisdiction-aware|USTN canonical|Trade Intent|Governed Execution|Bank Settlement" | grep -E '^\s+- heading' | wc -l)
  ERRORS=$(agent-browser errors 2>&1 | wc -l)
  echo "PORTAL: $SLUG — H3 sections inside dashboard: $H3_COUNT — Errors: $ERRORS"
  i=$((i+1))
done
