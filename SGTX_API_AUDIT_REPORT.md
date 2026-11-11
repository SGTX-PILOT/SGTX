# SGTX API Audit Report

> Static audit of Next.js route files vs. frontend/lib callers.
> Scope: `/home/z/my-project` — read-only, no code modified.
> Method: ripgrep all `/api/` references in `src/` (excluding `**/route.ts`);
extract path tokens; match against derived route paths; classify.
> Tokenizer strips query strings (`?...`) and dangling template fragments;
template dispatches (`/api/.../${x}/...`) are matched both directions
(route regex matches token AND template regex matches route path).

## Section 1 — Summary

| Metric | Count |
|---|---|
| Total route files | 1830 |
| WIRED (≥1 caller outside route folder) | 974 |
| ORPHAN (zero references) | 856 |
| DYNAMIC-ONLY (only `${...}` constructed callers) | 145 |
| Unique /api/ tokens referenced in source | 1217 |
| BROKEN-CALL (raw, no matching route) | 311 |
| BROKEN-CALL (fetch-context, high-confidence) | 0 |
| BROKEN-CALL (doc/comment/external only, low-confidence) | 295 |
| Prefix-guard refs to non-existent parent route | 16 |

## Section 2 — ORPHAN routes (no caller)

Total: **856**

| # | Public API path | Route file |
|---|---|---|
| 1 | `/api` | `src/app/api/route.ts` |
| 2 | `/api/sgtx/addons/:addonId/activate` | `src/app/api/sgtx/addons/[addonId]/activate/route.ts` |
| 3 | `/api/sgtx/addons/:addonId/config` | `src/app/api/sgtx/addons/[addonId]/config/route.ts` |
| 4 | `/api/sgtx/addons/:addonId/deactivate` | `src/app/api/sgtx/addons/[addonId]/deactivate/route.ts` |
| 5 | `/api/sgtx/addons/pentest/:findingId/remediate` | `src/app/api/sgtx/addons/pentest/[findingId]/remediate/route.ts` |
| 6 | `/api/sgtx/addons/pentest` | `src/app/api/sgtx/addons/pentest/route.ts` |
| 7 | `/api/sgtx/addons/pentest/scan` | `src/app/api/sgtx/addons/pentest/scan/route.ts` |
| 8 | `/api/sgtx/addons` | `src/app/api/sgtx/addons/route.ts` |
| 9 | `/api/sgtx/addons/self-healing/chaos-test` | `src/app/api/sgtx/addons/self-healing/chaos-test/route.ts` |
| 10 | `/api/sgtx/addons/self-healing/heal` | `src/app/api/sgtx/addons/self-healing/heal/route.ts` |
| 11 | `/api/sgtx/addons/self-healing` | `src/app/api/sgtx/addons/self-healing/route.ts` |
| 12 | `/api/sgtx/admin/cra-monitoring` | `src/app/api/sgtx/admin/cra-monitoring/route.ts` |
| 13 | `/api/sgtx/admin/policy/simulate` | `src/app/api/sgtx/admin/policy/simulate/route.ts` |
| 14 | `/api/sgtx/agmarket/commodities` | `src/app/api/sgtx/agmarket/commodities/route.ts` |
| 15 | `/api/sgtx/agmarket/price` | `src/app/api/sgtx/agmarket/price/route.ts` |
| 16 | `/api/sgtx/agmarket/recommendation` | `src/app/api/sgtx/agmarket/recommendation/route.ts` |
| 17 | `/api/sgtx/agmarket/status` | `src/app/api/sgtx/agmarket/status/route.ts` |
| 18 | `/api/sgtx/agmarket/sync` | `src/app/api/sgtx/agmarket/sync/route.ts` |
| 19 | `/api/sgtx/agri-forecast/commodities` | `src/app/api/sgtx/agri-forecast/commodities/route.ts` |
| 20 | `/api/sgtx/agri-forecast/forecast` | `src/app/api/sgtx/agri-forecast/forecast/route.ts` |
| 21 | `/api/sgtx/agri-forecast/geopolitical` | `src/app/api/sgtx/agri-forecast/geopolitical/route.ts` |
| 22 | `/api/sgtx/agri-forecast/sync` | `src/app/api/sgtx/agri-forecast/sync/route.ts` |
| 23 | `/api/sgtx/agri-forecast/train` | `src/app/api/sgtx/agri-forecast/train/route.ts` |
| 24 | `/api/sgtx/ai/clause-forge-consensus` | `src/app/api/sgtx/ai/clause-forge-consensus/route.ts` |
| 25 | `/api/sgtx/ai/consensus-status` | `src/app/api/sgtx/ai/consensus-status/route.ts` |
| 26 | `/api/sgtx/ai/credit-intelligence-consensus` | `src/app/api/sgtx/ai/credit-intelligence-consensus/route.ts` |
| 27 | `/api/sgtx/ai/credit-intelligence-risk-summary` | `src/app/api/sgtx/ai/credit-intelligence-risk-summary/route.ts` |
| 28 | `/api/sgtx/ai/customs-pricing` | `src/app/api/sgtx/ai/customs-pricing/route.ts` |
| 29 | `/api/sgtx/ai/defi-risk-summary` | `src/app/api/sgtx/ai/defi-risk-summary/route.ts` |
| 30 | `/api/sgtx/ai/dispute-root-cause-consensus` | `src/app/api/sgtx/ai/dispute-root-cause-consensus/route.ts` |
| 31 | `/api/sgtx/ai/document-requirements` | `src/app/api/sgtx/ai/document-requirements/route.ts` |
| 32 | `/api/sgtx/ai/freight-pricing` | `src/app/api/sgtx/ai/freight-pricing/route.ts` |
| 33 | `/api/sgtx/ai/governor-prescreen-consensus` | `src/app/api/sgtx/ai/governor-prescreen-consensus/route.ts` |
| 34 | `/api/sgtx/ai/hs-code/search` | `src/app/api/sgtx/ai/hs-code/search/route.ts` |
| 35 | `/api/sgtx/ai/multi-test` | `src/app/api/sgtx/ai/multi-test/route.ts` |
| 36 | `/api/sgtx/ai/perishable-requirements` | `src/app/api/sgtx/ai/perishable-requirements/route.ts` |
| 37 | `/api/sgtx/ai/transit-time` | `src/app/api/sgtx/ai/transit-time/route.ts` |
| 38 | `/api/sgtx/ai/validate` | `src/app/api/sgtx/ai/validate/route.ts` |
| 39 | `/api/sgtx/ai/vessel-tracking` | `src/app/api/sgtx/ai/vessel-tracking/route.ts` |
| 40 | `/api/sgtx/air/bookings/:id/cancel` | `src/app/api/sgtx/air/bookings/[id]/cancel/route.ts` |
| 41 | `/api/sgtx/air/bookings/:id/confirm` | `src/app/api/sgtx/air/bookings/[id]/confirm/route.ts` |
| 42 | `/api/sgtx/air/bookings/:id` | `src/app/api/sgtx/air/bookings/[id]/route.ts` |
| 43 | `/api/sgtx/air/customs/:id/status` | `src/app/api/sgtx/air/customs/[id]/status/route.ts` |
| 44 | `/api/sgtx/air/customs/:id/submit` | `src/app/api/sgtx/air/customs/[id]/submit/route.ts` |
| 45 | `/api/sgtx/air/flights/:id/status` | `src/app/api/sgtx/air/flights/[id]/status/route.ts` |
| 46 | `/api/sgtx/air/shipments/:ustn` | `src/app/api/sgtx/air/shipments/[ustn]/route.ts` |
| 47 | `/api/sgtx/analytics` | `src/app/api/sgtx/analytics/route.ts` |
| 48 | `/api/sgtx/anonymous-trade/declassify/:id/approve` | `src/app/api/sgtx/anonymous-trade/declassify/[id]/approve/route.ts` |
| 49 | `/api/sgtx/auth/legal-recovery/:id` | `src/app/api/sgtx/auth/legal-recovery/[id]/route.ts` |
| 50 | `/api/sgtx/auth/legal-recovery` | `src/app/api/sgtx/auth/legal-recovery/route.ts` |
| 51 | `/api/sgtx/back-to-back-lc/confirm` | `src/app/api/sgtx/back-to-back-lc/confirm/route.ts` |
| 52 | `/api/sgtx/back-to-back-lc/create` | `src/app/api/sgtx/back-to-back-lc/create/route.ts` |
| 53 | `/api/sgtx/bank-mandate/agreement/:id/sign` | `src/app/api/sgtx/bank-mandate/agreement/[id]/sign/route.ts` |
| 54 | `/api/sgtx/bank-mandate/registry/:bankGtid` | `src/app/api/sgtx/bank-mandate/registry/[bankGtid]/route.ts` |
| 55 | `/api/sgtx/barcodes/pallets` | `src/app/api/sgtx/barcodes/pallets/route.ts` |
| 56 | `/api/sgtx/barcodes/print` | `src/app/api/sgtx/barcodes/print/route.ts` |
| 57 | `/api/sgtx/barcodes/scan` | `src/app/api/sgtx/barcodes/scan/route.ts` |
| 58 | `/api/sgtx/barcodes/verify` | `src/app/api/sgtx/barcodes/verify/route.ts` |
| 59 | `/api/sgtx/bonds/allocate` | `src/app/api/sgtx/bonds/allocate/route.ts` |
| 60 | `/api/sgtx/bonds/create` | `src/app/api/sgtx/bonds/create/route.ts` |
| 61 | `/api/sgtx/bonds/release` | `src/app/api/sgtx/bonds/release/route.ts` |
| 62 | `/api/sgtx/bonds/renew` | `src/app/api/sgtx/bonds/renew/route.ts` |
| 63 | `/api/sgtx/brain-os/daily` | `src/app/api/sgtx/brain-os/daily/route.ts` |
| 64 | `/api/sgtx/brain-os/events/replay` | `src/app/api/sgtx/brain-os/events/replay/route.ts` |
| 65 | `/api/sgtx/brain-os/feedback` | `src/app/api/sgtx/brain-os/feedback/route.ts` |
| 66 | `/api/sgtx/brain-os/health` | `src/app/api/sgtx/brain-os/health/route.ts` |
| 67 | `/api/sgtx/brain-os/infer` | `src/app/api/sgtx/brain-os/infer/route.ts` |
| 68 | `/api/sgtx/brain-os/invoke` | `src/app/api/sgtx/brain-os/invoke/route.ts` |
| 69 | `/api/sgtx/brain-os/learn` | `src/app/api/sgtx/brain-os/learn/route.ts` |
| 70 | `/api/sgtx/brain-os/metrics` | `src/app/api/sgtx/brain-os/metrics/route.ts` |
| 71 | `/api/sgtx/brain-os/models` | `src/app/api/sgtx/brain-os/models/route.ts` |
| 72 | `/api/sgtx/brain-os/modules` | `src/app/api/sgtx/brain-os/modules/route.ts` |
| 73 | `/api/sgtx/brain-os/status` | `src/app/api/sgtx/brain-os/status/route.ts` |
| 74 | `/api/sgtx/brain/cron` | `src/app/api/sgtx/brain/cron/route.ts` |
| 75 | `/api/sgtx/brain/monitor` | `src/app/api/sgtx/brain/monitor/route.ts` |
| 76 | `/api/sgtx/brain` | `src/app/api/sgtx/brain/route.ts` |
| 77 | `/api/sgtx/brain/search` | `src/app/api/sgtx/brain/search/route.ts` |
| 78 | `/api/sgtx/brain/web-fallback` | `src/app/api/sgtx/brain/web-fallback/route.ts` |
| 79 | `/api/sgtx/broker-liability/create` | `src/app/api/sgtx/broker-liability/create/route.ts` |
| 80 | `/api/sgtx/carbon-footprint` | `src/app/api/sgtx/carbon-footprint/route.ts` |
| 81 | `/api/sgtx/codex-pesticides/sync` | `src/app/api/sgtx/codex-pesticides/sync/route.ts` |
| 82 | `/api/sgtx/completeness-matrix` | `src/app/api/sgtx/completeness-matrix/route.ts` |
| 83 | `/api/sgtx/completion/claims/:id/accept` | `src/app/api/sgtx/completion/claims/[id]/accept/route.ts` |
| 84 | `/api/sgtx/completion/claims/:id/close` | `src/app/api/sgtx/completion/claims/[id]/close/route.ts` |
| 85 | `/api/sgtx/completion/claims/:id/evidence` | `src/app/api/sgtx/completion/claims/[id]/evidence/route.ts` |
| 86 | `/api/sgtx/completion/claims/:id/reject` | `src/app/api/sgtx/completion/claims/[id]/reject/route.ts` |
| 87 | `/api/sgtx/completion/claims/:id/resolve` | `src/app/api/sgtx/completion/claims/[id]/resolve/route.ts` |
| 88 | `/api/sgtx/completion/claims/:id` | `src/app/api/sgtx/completion/claims/[id]/route.ts` |
| 89 | `/api/sgtx/completion/claims/:id/withdraw` | `src/app/api/sgtx/completion/claims/[id]/withdraw/route.ts` |
| 90 | `/api/sgtx/completion/claims/by-claim-id/:claimId` | `src/app/api/sgtx/completion/claims/by-claim-id/[claimId]/route.ts` |
| 91 | `/api/sgtx/completion/claims/by-ustn/:ustn` | `src/app/api/sgtx/completion/claims/by-ustn/[ustn]/route.ts` |
| 92 | `/api/sgtx/completion/deliveries/:id/evidence` | `src/app/api/sgtx/completion/deliveries/[id]/evidence/route.ts` |
| 93 | `/api/sgtx/completion/deliveries/:id` | `src/app/api/sgtx/completion/deliveries/[id]/route.ts` |
| 94 | `/api/sgtx/completion/deliveries/by-ustn/:ustn` | `src/app/api/sgtx/completion/deliveries/by-ustn/[ustn]/route.ts` |
| 95 | `/api/sgtx/completion/evidence-packages/:id/amend` | `src/app/api/sgtx/completion/evidence-packages/[id]/amend/route.ts` |
| 96 | `/api/sgtx/completion/evidence-packages/:id/archive` | `src/app/api/sgtx/completion/evidence-packages/[id]/archive/route.ts` |
| 97 | `/api/sgtx/completion/evidence-packages/:id/completeness` | `src/app/api/sgtx/completion/evidence-packages/[id]/completeness/route.ts` |
| 98 | `/api/sgtx/completion/evidence-packages/:id` | `src/app/api/sgtx/completion/evidence-packages/[id]/route.ts` |
| 99 | `/api/sgtx/completion/evidence-packages/:id/section` | `src/app/api/sgtx/completion/evidence-packages/[id]/section/route.ts` |
| 100 | `/api/sgtx/completion/evidence-packages/by-package-id/:packageId` | `src/app/api/sgtx/completion/evidence-packages/by-package-id/[packageId]/route.ts` |
| 101 | `/api/sgtx/completion/evidence-packages/by-ustn/:ustn` | `src/app/api/sgtx/completion/evidence-packages/by-ustn/[ustn]/route.ts` |
| 102 | `/api/sgtx/completion/post-clearance/:id/appeal` | `src/app/api/sgtx/completion/post-clearance/[id]/appeal/route.ts` |
| 103 | `/api/sgtx/completion/post-clearance/:id/complete` | `src/app/api/sgtx/completion/post-clearance/[id]/complete/route.ts` |
| 104 | `/api/sgtx/completion/post-clearance/:id/reject` | `src/app/api/sgtx/completion/post-clearance/[id]/reject/route.ts` |
| 105 | `/api/sgtx/completion/post-clearance/:id` | `src/app/api/sgtx/completion/post-clearance/[id]/route.ts` |
| 106 | `/api/sgtx/completion/post-clearance/by-ustn/:ustn` | `src/app/api/sgtx/completion/post-clearance/by-ustn/[ustn]/route.ts` |
| 107 | `/api/sgtx/completion/returns/:id/cancel` | `src/app/api/sgtx/completion/returns/[id]/cancel/route.ts` |
| 108 | `/api/sgtx/completion/returns/:id` | `src/app/api/sgtx/completion/returns/[id]/route.ts` |
| 109 | `/api/sgtx/completion/returns/by-return-id/:returnId` | `src/app/api/sgtx/completion/returns/by-return-id/[returnId]/route.ts` |
| 110 | `/api/sgtx/completion/returns/parent-child-map/:parentUstn` | `src/app/api/sgtx/completion/returns/parent-child-map/[parentUstn]/route.ts` |
| 111 | `/api/sgtx/completion/returns/parent/:parentUstn` | `src/app/api/sgtx/completion/returns/parent/[parentUstn]/route.ts` |
| 112 | `/api/sgtx/compliance/certificates/:id` | `src/app/api/sgtx/compliance/certificates/[id]/route.ts` |
| 113 | `/api/sgtx/compliance/certificates/:id/transition` | `src/app/api/sgtx/compliance/certificates/[id]/transition/route.ts` |
| 114 | `/api/sgtx/compliance/certificates/determine` | `src/app/api/sgtx/compliance/certificates/determine/route.ts` |
| 115 | `/api/sgtx/compliance/comtrade` | `src/app/api/sgtx/compliance/comtrade/route.ts` |
| 116 | `/api/sgtx/compliance/connectors/by-jurisdiction` | `src/app/api/sgtx/compliance/connectors/by-jurisdiction/route.ts` |
| 117 | `/api/sgtx/compliance/controlled-goods/:id` | `src/app/api/sgtx/compliance/controlled-goods/[id]/route.ts` |
| 118 | `/api/sgtx/compliance/controlled-goods/determine` | `src/app/api/sgtx/compliance/controlled-goods/determine/route.ts` |
| 119 | `/api/sgtx/compliance/data-localisation` | `src/app/api/sgtx/compliance/data-localisation/route.ts` |
| 120 | `/api/sgtx/compliance/duty-calculate` | `src/app/api/sgtx/compliance/duty-calculate/route.ts` |
| 121 | `/api/sgtx/compliance/eco` | `src/app/api/sgtx/compliance/eco/route.ts` |
| 122 | `/api/sgtx/compliance/ephyto` | `src/app/api/sgtx/compliance/ephyto/route.ts` |
| 123 | `/api/sgtx/compliance/eu-ics2` | `src/app/api/sgtx/compliance/eu-ics2/route.ts` |
| 124 | `/api/sgtx/compliance/eu-sanctions/screen` | `src/app/api/sgtx/compliance/eu-sanctions/screen/route.ts` |
| 125 | `/api/sgtx/compliance/eu-sanctions/sync` | `src/app/api/sgtx/compliance/eu-sanctions/sync/route.ts` |
| 126 | `/api/sgtx/compliance/fx-rates/latest` | `src/app/api/sgtx/compliance/fx-rates/latest/route.ts` |
| 127 | `/api/sgtx/compliance/fx-rates/sync` | `src/app/api/sgtx/compliance/fx-rates/sync/route.ts` |
| 128 | `/api/sgtx/compliance/gcc-fasah` | `src/app/api/sgtx/compliance/gcc-fasah/route.ts` |
| 129 | `/api/sgtx/compliance/gdelt` | `src/app/api/sgtx/compliance/gdelt/route.ts` |
| 130 | `/api/sgtx/compliance/halal` | `src/app/api/sgtx/compliance/halal/route.ts` |
| 131 | `/api/sgtx/compliance/imf-indicators` | `src/app/api/sgtx/compliance/imf-indicators/route.ts` |
| 132 | `/api/sgtx/compliance/imf-indicators/sync` | `src/app/api/sgtx/compliance/imf-indicators/sync/route.ts` |
| 133 | `/api/sgtx/compliance/legal-authorisation` | `src/app/api/sgtx/compliance/legal-authorisation/route.ts` |
| 134 | `/api/sgtx/compliance/licenses/:id` | `src/app/api/sgtx/compliance/licenses/[id]/route.ts` |
| 135 | `/api/sgtx/compliance/licenses/:id/transition` | `src/app/api/sgtx/compliance/licenses/[id]/transition/route.ts` |
| 136 | `/api/sgtx/compliance/licenses/determine` | `src/app/api/sgtx/compliance/licenses/determine/route.ts` |
| 137 | `/api/sgtx/compliance/ofac/screen` | `src/app/api/sgtx/compliance/ofac/screen/route.ts` |
| 138 | `/api/sgtx/compliance/ofac/sync` | `src/app/api/sgtx/compliance/ofac/sync/route.ts` |
| 139 | `/api/sgtx/compliance/opensanctions/screen` | `src/app/api/sgtx/compliance/opensanctions/screen/route.ts` |
| 140 | `/api/sgtx/compliance/override` | `src/app/api/sgtx/compliance/override/route.ts` |
| 141 | `/api/sgtx/compliance/permits/:id` | `src/app/api/sgtx/compliance/permits/[id]/route.ts` |
| 142 | `/api/sgtx/compliance/permits/:id/transition` | `src/app/api/sgtx/compliance/permits/[id]/transition/route.ts` |
| 143 | `/api/sgtx/compliance/permits/determine` | `src/app/api/sgtx/compliance/permits/determine/route.ts` |
| 144 | `/api/sgtx/compliance/sanctions-screen` | `src/app/api/sgtx/compliance/sanctions-screen/route.ts` |
| 145 | `/api/sgtx/compliance/sanctions/screen-batch` | `src/app/api/sgtx/compliance/sanctions/screen-batch/route.ts` |
| 146 | `/api/sgtx/compliance/sanctions/screen` | `src/app/api/sgtx/compliance/sanctions/screen/route.ts` |
| 147 | `/api/sgtx/compliance/sanctions/screenings/:id` | `src/app/api/sgtx/compliance/sanctions/screenings/[id]/route.ts` |
| 148 | `/api/sgtx/compliance/screen/:subsystem` | `src/app/api/sgtx/compliance/screen/[subsystem]/route.ts` |
| 149 | `/api/sgtx/compliance/sps/determine` | `src/app/api/sgtx/compliance/sps/determine/route.ts` |
| 150 | `/api/sgtx/compliance/sps/rules/:id` | `src/app/api/sgtx/compliance/sps/rules/[id]/route.ts` |
| 151 | `/api/sgtx/compliance/tax-calculate` | `src/app/api/sgtx/compliance/tax-calculate/route.ts` |
| 152 | `/api/sgtx/compliance/tbt/determine` | `src/app/api/sgtx/compliance/tbt/determine/route.ts` |
| 153 | `/api/sgtx/compliance/tbt/rules/:id` | `src/app/api/sgtx/compliance/tbt/rules/[id]/route.ts` |
| 154 | `/api/sgtx/compliance/uk-cds` | `src/app/api/sgtx/compliance/uk-cds/route.ts` |
| 155 | `/api/sgtx/compliance/un-sanctions/screen` | `src/app/api/sgtx/compliance/un-sanctions/screen/route.ts` |
| 156 | `/api/sgtx/compliance/un-sanctions/sync` | `src/app/api/sgtx/compliance/un-sanctions/sync/route.ts` |
| 157 | `/api/sgtx/compliance/us-ace` | `src/app/api/sgtx/compliance/us-ace/route.ts` |
| 158 | `/api/sgtx/compliance/weather` | `src/app/api/sgtx/compliance/weather/route.ts` |
| 159 | `/api/sgtx/compliance/wits` | `src/app/api/sgtx/compliance/wits/route.ts` |
| 160 | `/api/sgtx/compliance/worldbank-prices/latest` | `src/app/api/sgtx/compliance/worldbank-prices/latest/route.ts` |
| 161 | `/api/sgtx/compliance/worldbank-prices/sync` | `src/app/api/sgtx/compliance/worldbank-prices/sync/route.ts` |
| 162 | `/api/sgtx/compliance/wto-tariff` | `src/app/api/sgtx/compliance/wto-tariff/route.ts` |
| 163 | `/api/sgtx/connector-risk` | `src/app/api/sgtx/connector-risk/route.ts` |
| 164 | `/api/sgtx/consolidated/:path*` | `src/app/api/sgtx/consolidated/[...path]/route.ts` |
| 165 | `/api/sgtx/constitutional-policies/:id/history` | `src/app/api/sgtx/constitutional-policies/[id]/history/route.ts` |
| 166 | `/api/sgtx/constitutional-policies/:id` | `src/app/api/sgtx/constitutional-policies/[id]/route.ts` |
| 167 | `/api/sgtx/constitutional-policies/proposal/:id/approve` | `src/app/api/sgtx/constitutional-policies/proposal/[id]/approve/route.ts` |
| 168 | `/api/sgtx/constitutional/bank-gateway/:id/process` | `src/app/api/sgtx/constitutional/bank-gateway/[id]/process/route.ts` |
| 169 | `/api/sgtx/constitutional/exceptions/:id/evaluate` | `src/app/api/sgtx/constitutional/exceptions/[id]/evaluate/route.ts` |
| 170 | `/api/sgtx/constitutional/obligations/:id/dependency` | `src/app/api/sgtx/constitutional/obligations/[id]/dependency/route.ts` |
| 171 | `/api/sgtx/constitutional/recovery-vault/:id` | `src/app/api/sgtx/constitutional/recovery-vault/[id]/route.ts` |
| 172 | `/api/sgtx/constitutional/settlement/legs/:legId/state` | `src/app/api/sgtx/constitutional/settlement/legs/[legId]/state/route.ts` |
| 173 | `/api/sgtx/constitutional/settlement/submit/:instructionId` | `src/app/api/sgtx/constitutional/settlement/submit/[instructionId]/route.ts` |
| 174 | `/api/sgtx/contacts/auto-saved` | `src/app/api/sgtx/contacts/auto-saved/route.ts` |
| 175 | `/api/sgtx/container-tracking/:ustn` | `src/app/api/sgtx/container-tracking/[ustn]/route.ts` |
| 176 | `/api/sgtx/container-tracking` | `src/app/api/sgtx/container-tracking/route.ts` |
| 177 | `/api/sgtx/contract/logistics-addendum/sign` | `src/app/api/sgtx/contract/logistics-addendum/sign/route.ts` |
| 178 | `/api/sgtx/contract/multi-shipment/:shipmentId/lock` | `src/app/api/sgtx/contract/multi-shipment/[shipmentId]/lock/route.ts` |
| 179 | `/api/sgtx/contract/multi-shipment/:shipmentId/modify` | `src/app/api/sgtx/contract/multi-shipment/[shipmentId]/modify/route.ts` |
| 180 | `/api/sgtx/contract/multi-shipment/:shipmentId/status` | `src/app/api/sgtx/contract/multi-shipment/[shipmentId]/status/route.ts` |
| 181 | `/api/sgtx/contract/multi-shipment/activate` | `src/app/api/sgtx/contract/multi-shipment/activate/route.ts` |
| 182 | `/api/sgtx/contract/multi-shipment/confirm` | `src/app/api/sgtx/contract/multi-shipment/confirm/route.ts` |
| 183 | `/api/sgtx/contract/multi-shipment/create` | `src/app/api/sgtx/contract/multi-shipment/create/route.ts` |
| 184 | `/api/sgtx/contract/upload-own` | `src/app/api/sgtx/contract/upload-own/route.ts` |
| 185 | `/api/sgtx/contracts/:contractId/amend` | `src/app/api/sgtx/contracts/[contractId]/amend/route.ts` |
| 186 | `/api/sgtx/contracts/:contractId` | `src/app/api/sgtx/contracts/[contractId]/route.ts` |
| 187 | `/api/sgtx/contracts/generate` | `src/app/api/sgtx/contracts/generate/route.ts` |
| 188 | `/api/sgtx/contracts` | `src/app/api/sgtx/contracts/route.ts` |
| 189 | `/api/sgtx/corridor/:code/analytics` | `src/app/api/sgtx/corridor/[code]/analytics/route.ts` |
| 190 | `/api/sgtx/corridor/:code/eligibility` | `src/app/api/sgtx/corridor/[code]/eligibility/route.ts` |
| 191 | `/api/sgtx/corridor/:code/ports` | `src/app/api/sgtx/corridor/[code]/ports/route.ts` |
| 192 | `/api/sgtx/corridor/:code` | `src/app/api/sgtx/corridor/[code]/route.ts` |
| 193 | `/api/sgtx/corridor/list` | `src/app/api/sgtx/corridor/list/route.ts` |
| 194 | `/api/sgtx/corridor/seed` | `src/app/api/sgtx/corridor/seed/route.ts` |
| 195 | `/api/sgtx/countries` | `src/app/api/sgtx/countries/route.ts` |
| 196 | `/api/sgtx/courier/:id` | `src/app/api/sgtx/courier/[id]/route.ts` |
| 197 | `/api/sgtx/courier/:id/update-status` | `src/app/api/sgtx/courier/[id]/update-status/route.ts` |
| 198 | `/api/sgtx/courier/create` | `src/app/api/sgtx/courier/create/route.ts` |
| 199 | `/api/sgtx/courier` | `src/app/api/sgtx/courier/route.ts` |
| 200 | `/api/sgtx/customer-care/session/:id/impersonate` | `src/app/api/sgtx/customer-care/session/[id]/impersonate/route.ts` |
| 201 | `/api/sgtx/customer-care/session/:id` | `src/app/api/sgtx/customer-care/session/[id]/route.ts` |
| 202 | `/api/sgtx/customer-care/session/:id/voip` | `src/app/api/sgtx/customer-care/session/[id]/voip/route.ts` |
| 203 | `/api/sgtx/customs-gateway/adapter-health` | `src/app/api/sgtx/customs-gateway/adapter-health/route.ts` |
| 204 | `/api/sgtx/customs-gateway/australia` | `src/app/api/sgtx/customs-gateway/australia/route.ts` |
| 205 | `/api/sgtx/customs-gateway/authorize` | `src/app/api/sgtx/customs-gateway/authorize/route.ts` |
| 206 | `/api/sgtx/customs-gateway/brazil` | `src/app/api/sgtx/customs-gateway/brazil/route.ts` |
| 207 | `/api/sgtx/customs-gateway/chile` | `src/app/api/sgtx/customs-gateway/chile/route.ts` |
| 208 | `/api/sgtx/customs-gateway/colombia` | `src/app/api/sgtx/customs-gateway/colombia/route.ts` |
| 209 | `/api/sgtx/customs-gateway/commodity` | `src/app/api/sgtx/customs-gateway/commodity/route.ts` |
| 210 | `/api/sgtx/customs-gateway/compliance-check` | `src/app/api/sgtx/customs-gateway/compliance-check/route.ts` |
| 211 | `/api/sgtx/customs-gateway/country-matrix` | `src/app/api/sgtx/customs-gateway/country-matrix/route.ts` |
| 212 | `/api/sgtx/customs-gateway/credentials` | `src/app/api/sgtx/customs-gateway/credentials/route.ts` |
| 213 | `/api/sgtx/customs-gateway/declaration/:id/submit` | `src/app/api/sgtx/customs-gateway/declaration/[id]/submit/route.ts` |
| 214 | `/api/sgtx/customs-gateway/declaration` | `src/app/api/sgtx/customs-gateway/declaration/route.ts` |
| 215 | `/api/sgtx/customs-gateway/demo-seed` | `src/app/api/sgtx/customs-gateway/demo-seed/route.ts` |
| 216 | `/api/sgtx/customs-gateway/egypt` | `src/app/api/sgtx/customs-gateway/egypt/route.ts` |
| 217 | `/api/sgtx/customs-gateway/errors` | `src/app/api/sgtx/customs-gateway/errors/route.ts` |
| 218 | `/api/sgtx/customs-gateway/eu/eori` | `src/app/api/sgtx/customs-gateway/eu/eori/route.ts` |
| 219 | `/api/sgtx/customs-gateway/eu/member-states` | `src/app/api/sgtx/customs-gateway/eu/member-states/route.ts` |
| 220 | `/api/sgtx/customs-gateway/eu` | `src/app/api/sgtx/customs-gateway/eu/route.ts` |
| 221 | `/api/sgtx/customs-gateway/events/process` | `src/app/api/sgtx/customs-gateway/events/process/route.ts` |
| 222 | `/api/sgtx/customs-gateway/events` | `src/app/api/sgtx/customs-gateway/events/route.ts` |
| 223 | `/api/sgtx/customs-gateway/feasibility` | `src/app/api/sgtx/customs-gateway/feasibility/route.ts` |
| 224 | `/api/sgtx/customs-gateway/fee-dispute/:id/evidence` | `src/app/api/sgtx/customs-gateway/fee-dispute/[id]/evidence/route.ts` |
| 225 | `/api/sgtx/customs-gateway/fee-dispute/:id` | `src/app/api/sgtx/customs-gateway/fee-dispute/[id]/route.ts` |
| 226 | `/api/sgtx/customs-gateway/fee-dispute/risk` | `src/app/api/sgtx/customs-gateway/fee-dispute/risk/route.ts` |
| 227 | `/api/sgtx/customs-gateway/fee-dispute` | `src/app/api/sgtx/customs-gateway/fee-dispute/route.ts` |
| 228 | `/api/sgtx/customs-gateway/fee-engine/additional-charge` | `src/app/api/sgtx/customs-gateway/fee-engine/additional-charge/route.ts` |
| 229 | `/api/sgtx/customs-gateway/fee-engine/commitment` | `src/app/api/sgtx/customs-gateway/fee-engine/commitment/route.ts` |
| 230 | `/api/sgtx/customs-gateway/fee-engine/schedule` | `src/app/api/sgtx/customs-gateway/fee-engine/schedule/route.ts` |
| 231 | `/api/sgtx/customs-gateway/government-refs` | `src/app/api/sgtx/customs-gateway/government-refs/route.ts` |
| 232 | `/api/sgtx/customs-gateway/india` | `src/app/api/sgtx/customs-gateway/india/route.ts` |
| 233 | `/api/sgtx/customs-gateway/loom` | `src/app/api/sgtx/customs-gateway/loom/route.ts` |
| 234 | `/api/sgtx/customs-gateway/mock` | `src/app/api/sgtx/customs-gateway/mock/route.ts` |
| 235 | `/api/sgtx/customs-gateway/onboarding` | `src/app/api/sgtx/customs-gateway/onboarding/route.ts` |
| 236 | `/api/sgtx/customs-gateway/reconciliation` | `src/app/api/sgtx/customs-gateway/reconciliation/route.ts` |
| 237 | `/api/sgtx/customs-gateway/regional` | `src/app/api/sgtx/customs-gateway/regional/route.ts` |
| 238 | `/api/sgtx/customs-gateway/runbooks` | `src/app/api/sgtx/customs-gateway/runbooks/route.ts` |
| 239 | `/api/sgtx/customs-gateway/singapore` | `src/app/api/sgtx/customs-gateway/singapore/route.ts` |
| 240 | `/api/sgtx/customs-gateway/south-korea` | `src/app/api/sgtx/customs-gateway/south-korea/route.ts` |
| 241 | `/api/sgtx/customs-gateway/status/normalize` | `src/app/api/sgtx/customs-gateway/status/normalize/route.ts` |
| 242 | `/api/sgtx/customs-gateway/us-ace` | `src/app/api/sgtx/customs-gateway/us-ace/route.ts` |
| 243 | `/api/sgtx/customs-gateway/versions/:declarationId` | `src/app/api/sgtx/customs-gateway/versions/[declarationId]/route.ts` |
| 244 | `/api/sgtx/customs-gateway/webhook/:adapterId` | `src/app/api/sgtx/customs-gateway/webhook/[adapterId]/route.ts` |
| 245 | `/api/sgtx/customs-procedures` | `src/app/api/sgtx/customs-procedures/route.ts` |
| 246 | `/api/sgtx/customs/duty-calculator` | `src/app/api/sgtx/customs/duty-calculator/route.ts` |
| 247 | `/api/sgtx/data-residency-engine` | `src/app/api/sgtx/data-residency-engine/route.ts` |
| 248 | `/api/sgtx/deferred-payments/:id/escalate` | `src/app/api/sgtx/deferred-payments/[id]/escalate/route.ts` |
| 249 | `/api/sgtx/deferred-payments/:id/expiry` | `src/app/api/sgtx/deferred-payments/[id]/expiry/route.ts` |
| 250 | `/api/sgtx/deferred-payments/:id/release` | `src/app/api/sgtx/deferred-payments/[id]/release/route.ts` |
| 251 | `/api/sgtx/demurrage-dispute/create` | `src/app/api/sgtx/demurrage-dispute/create/route.ts` |
| 252 | `/api/sgtx/device/step-up` | `src/app/api/sgtx/device/step-up/route.ts` |
| 253 | `/api/sgtx/digital-twin/apply` | `src/app/api/sgtx/digital-twin/apply/route.ts` |
| 254 | `/api/sgtx/digital-twin/scenarios` | `src/app/api/sgtx/digital-twin/scenarios/route.ts` |
| 255 | `/api/sgtx/digital-twin/simulate` | `src/app/api/sgtx/digital-twin/simulate/route.ts` |
| 256 | `/api/sgtx/disputes/causal` | `src/app/api/sgtx/disputes/causal/route.ts` |
| 257 | `/api/sgtx/disputes/expert/list` | `src/app/api/sgtx/disputes/expert/list/route.ts` |
| 258 | `/api/sgtx/disputes/expert` | `src/app/api/sgtx/disputes/expert/route.ts` |
| 259 | `/api/sgtx/disputes/fee-dispute/decision` | `src/app/api/sgtx/disputes/fee-dispute/decision/route.ts` |
| 260 | `/api/sgtx/disputes/fee-dispute` | `src/app/api/sgtx/disputes/fee-dispute/route.ts` |
| 261 | `/api/sgtx/disputes/partial-release/approve` | `src/app/api/sgtx/disputes/partial-release/approve/route.ts` |
| 262 | `/api/sgtx/disputes/partial-release` | `src/app/api/sgtx/disputes/partial-release/route.ts` |
| 263 | `/api/sgtx/disputes/prediction` | `src/app/api/sgtx/disputes/prediction/route.ts` |
| 264 | `/api/sgtx/disputes/risk` | `src/app/api/sgtx/disputes/risk/route.ts` |
| 265 | `/api/sgtx/disputes/triage` | `src/app/api/sgtx/disputes/triage/route.ts` |
| 266 | `/api/sgtx/disputes/trigger` | `src/app/api/sgtx/disputes/trigger/route.ts` |
| 267 | `/api/sgtx/distressed/assess-condition` | `src/app/api/sgtx/distressed/assess-condition/route.ts` |
| 268 | `/api/sgtx/distressed/check-buyers` | `src/app/api/sgtx/distressed/check-buyers/route.ts` |
| 269 | `/api/sgtx/distressed/demurrage-check` | `src/app/api/sgtx/distressed/demurrage-check/route.ts` |
| 270 | `/api/sgtx/distressed/dynamic-price` | `src/app/api/sgtx/distressed/dynamic-price/route.ts` |
| 271 | `/api/sgtx/distressed/micro-ustn/generate` | `src/app/api/sgtx/distressed/micro-ustn/generate/route.ts` |
| 272 | `/api/sgtx/document-consistency` | `src/app/api/sgtx/document-consistency/route.ts` |
| 273 | `/api/sgtx/document-friction-reducer` | `src/app/api/sgtx/document-friction-reducer/route.ts` |
| 274 | `/api/sgtx/documents/:id/verify` | `src/app/api/sgtx/documents/[id]/verify/route.ts` |
| 275 | `/api/sgtx/documents/customs-declaration` | `src/app/api/sgtx/documents/customs-declaration/route.ts` |
| 276 | `/api/sgtx/documents/generate` | `src/app/api/sgtx/documents/generate/route.ts` |
| 277 | `/api/sgtx/documents/invoice` | `src/app/api/sgtx/documents/invoice/route.ts` |
| 278 | `/api/sgtx/documents/packing-list` | `src/app/api/sgtx/documents/packing-list/route.ts` |
| 279 | `/api/sgtx/dpia` | `src/app/api/sgtx/dpia/route.ts` |
| 280 | `/api/sgtx/dwell-time` | `src/app/api/sgtx/dwell-time/route.ts` |
| 281 | `/api/sgtx/eco-packaging` | `src/app/api/sgtx/eco-packaging/route.ts` |
| 282 | `/api/sgtx/employee/switch-context` | `src/app/api/sgtx/employee/switch-context/route.ts` |
| 283 | `/api/sgtx/eu-pesticides/lookup` | `src/app/api/sgtx/eu-pesticides/lookup/route.ts` |
| 284 | `/api/sgtx/eu-pesticides/mrl-check` | `src/app/api/sgtx/eu-pesticides/mrl-check/route.ts` |
| 285 | `/api/sgtx/eu-pesticides/status` | `src/app/api/sgtx/eu-pesticides/status/route.ts` |
| 286 | `/api/sgtx/eu-pesticides/sync` | `src/app/api/sgtx/eu-pesticides/sync/route.ts` |
| 287 | `/api/sgtx/evidence/generate-and-download` | `src/app/api/sgtx/evidence/generate-and-download/route.ts` |
| 288 | `/api/sgtx/execution/booking/extract` | `src/app/api/sgtx/execution/booking/extract/route.ts` |
| 289 | `/api/sgtx/execution/container-loaded` | `src/app/api/sgtx/execution/container-loaded/route.ts` |
| 290 | `/api/sgtx/execution/qc/action-complete` | `src/app/api/sgtx/execution/qc/action-complete/route.ts` |
| 291 | `/api/sgtx/execution/qc/reinspection-accept` | `src/app/api/sgtx/execution/qc/reinspection-accept/route.ts` |
| 292 | `/api/sgtx/execution/seals/:containerId` | `src/app/api/sgtx/execution/seals/[containerId]/route.ts` |
| 293 | `/api/sgtx/execution/vgm/:containerId` | `src/app/api/sgtx/execution/vgm/[containerId]/route.ts` |
| 294 | `/api/sgtx/federated/contribute` | `src/app/api/sgtx/federated/contribute/route.ts` |
| 295 | `/api/sgtx/feelock/:ustn/status` | `src/app/api/sgtx/feelock/[ustn]/status/route.ts` |
| 296 | `/api/sgtx/fees/:ustn/anomaly` | `src/app/api/sgtx/fees/[ustn]/anomaly/route.ts` |
| 297 | `/api/sgtx/fees/:ustn/trace` | `src/app/api/sgtx/fees/[ustn]/trace/route.ts` |
| 298 | `/api/sgtx/fees/estimate/versions` | `src/app/api/sgtx/fees/estimate/versions/route.ts` |
| 299 | `/api/sgtx/finance/accounting/entries/:id` | `src/app/api/sgtx/finance/accounting/entries/[id]/route.ts` |
| 300 | `/api/sgtx/finance/cases/:id` | `src/app/api/sgtx/finance/cases/[id]/route.ts` |
| 301 | `/api/sgtx/finance/erp-adapters/:id` | `src/app/api/sgtx/finance/erp-adapters/[id]/route.ts` |
| 302 | `/api/sgtx/finance/financiers/:id/status` | `src/app/api/sgtx/finance/financiers/[id]/status/route.ts` |
| 303 | `/api/sgtx/finance/guarantees/:id` | `src/app/api/sgtx/finance/guarantees/[id]/route.ts` |
| 304 | `/api/sgtx/finance/insurance/:id` | `src/app/api/sgtx/finance/insurance/[id]/route.ts` |
| 305 | `/api/sgtx/finance/lc-lifecycles/:id` | `src/app/api/sgtx/finance/lc-lifecycles/[id]/route.ts` |
| 306 | `/api/sgtx/financial/iso20022` | `src/app/api/sgtx/financial/iso20022/route.ts` |
| 307 | `/api/sgtx/financial/swift-mt700` | `src/app/api/sgtx/financial/swift-mt700/route.ts` |
| 308 | `/api/sgtx/financing/bids/decrypt` | `src/app/api/sgtx/financing/bids/decrypt/route.ts` |
| 309 | `/api/sgtx/financing/co-financing/accept` | `src/app/api/sgtx/financing/co-financing/accept/route.ts` |
| 310 | `/api/sgtx/financing/co-financing/disburse` | `src/app/api/sgtx/financing/co-financing/disburse/route.ts` |
| 311 | `/api/sgtx/financing/letter-of-credit/:id` | `src/app/api/sgtx/financing/letter-of-credit/[id]/route.ts` |
| 312 | `/api/sgtx/financing/pre-clearance/execute` | `src/app/api/sgtx/financing/pre-clearance/execute/route.ts` |
| 313 | `/api/sgtx/financing/pre-clearance/issue` | `src/app/api/sgtx/financing/pre-clearance/issue/route.ts` |
| 314 | `/api/sgtx/financing/pre-clearance/reject` | `src/app/api/sgtx/financing/pre-clearance/reject/route.ts` |
| 315 | `/api/sgtx/financing/pre-clearance/request` | `src/app/api/sgtx/financing/pre-clearance/request/route.ts` |
| 316 | `/api/sgtx/financing/pre-clearance/respond` | `src/app/api/sgtx/financing/pre-clearance/respond/route.ts` |
| 317 | `/api/sgtx/financing/pre-clearance/review` | `src/app/api/sgtx/financing/pre-clearance/review/route.ts` |
| 318 | `/api/sgtx/financing/pre-clearance/valid` | `src/app/api/sgtx/financing/pre-clearance/valid/route.ts` |
| 319 | `/api/sgtx/fine-tuning/dataset/export` | `src/app/api/sgtx/fine-tuning/dataset/export/route.ts` |
| 320 | `/api/sgtx/fine-tuning/dataset` | `src/app/api/sgtx/fine-tuning/dataset/route.ts` |
| 321 | `/api/sgtx/fine-tuning/jobs/:id` | `src/app/api/sgtx/fine-tuning/jobs/[id]/route.ts` |
| 322 | `/api/sgtx/fine-tuning/jobs` | `src/app/api/sgtx/fine-tuning/jobs/route.ts` |
| 323 | `/api/sgtx/fine-tuning/status` | `src/app/api/sgtx/fine-tuning/status/route.ts` |
| 324 | `/api/sgtx/global-market/price` | `src/app/api/sgtx/global-market/price/route.ts` |
| 325 | `/api/sgtx/global-market/recommendation` | `src/app/api/sgtx/global-market/recommendation/route.ts` |
| 326 | `/api/sgtx/global-market/status` | `src/app/api/sgtx/global-market/status/route.ts` |
| 327 | `/api/sgtx/global-market/sync` | `src/app/api/sgtx/global-market/sync/route.ts` |
| 328 | `/api/sgtx/gnn/trade-graph` | `src/app/api/sgtx/gnn/trade-graph/route.ts` |
| 329 | `/api/sgtx/gov/adapters/:name/queue` | `src/app/api/sgtx/gov/adapters/[name]/queue/route.ts` |
| 330 | `/api/sgtx/gov/adapters/:name/status/:requestId` | `src/app/api/sgtx/gov/adapters/[name]/status/[requestId]/route.ts` |
| 331 | `/api/sgtx/gov/adapters/:name/submit` | `src/app/api/sgtx/gov/adapters/[name]/submit/route.ts` |
| 332 | `/api/sgtx/gov/bank/confirm` | `src/app/api/sgtx/gov/bank/confirm/route.ts` |
| 333 | `/api/sgtx/gov/bank/instructions` | `src/app/api/sgtx/gov/bank/instructions/route.ts` |
| 334 | `/api/sgtx/gov/bank/reconciliation` | `src/app/api/sgtx/gov/bank/reconciliation/route.ts` |
| 335 | `/api/sgtx/gov/cargox/shipment` | `src/app/api/sgtx/gov/cargox/shipment/route.ts` |
| 336 | `/api/sgtx/gov/cargox/verify` | `src/app/api/sgtx/gov/cargox/verify/route.ts` |
| 337 | `/api/sgtx/gov/cbe/psp-health` | `src/app/api/sgtx/gov/cbe/psp-health/route.ts` |
| 338 | `/api/sgtx/gov/cbe/psp-select` | `src/app/api/sgtx/gov/cbe/psp-select/route.ts` |
| 339 | `/api/sgtx/gov/certificates` | `src/app/api/sgtx/gov/certificates/route.ts` |
| 340 | `/api/sgtx/gov/eta/pdf-a3` | `src/app/api/sgtx/gov/eta/pdf-a3/route.ts` |
| 341 | `/api/sgtx/gov/nafeza/certificate/:id` | `src/app/api/sgtx/gov/nafeza/certificate/[id]/route.ts` |
| 342 | `/api/sgtx/gov/nafeza/certificate` | `src/app/api/sgtx/gov/nafeza/certificate/route.ts` |
| 343 | `/api/sgtx/gov/nafeza/declaration/:id/status` | `src/app/api/sgtx/gov/nafeza/declaration/[id]/status/route.ts` |
| 344 | `/api/sgtx/gov/oneclick-trigger` | `src/app/api/sgtx/gov/oneclick-trigger/route.ts` |
| 345 | `/api/sgtx/government-gateway` | `src/app/api/sgtx/government-gateway/route.ts` |
| 346 | `/api/sgtx/government/bank-settlement` | `src/app/api/sgtx/government/bank-settlement/route.ts` |
| 347 | `/api/sgtx/government/cargox` | `src/app/api/sgtx/government/cargox/route.ts` |
| 348 | `/api/sgtx/government/connector-logs` | `src/app/api/sgtx/government/connector-logs/route.ts` |
| 349 | `/api/sgtx/government/connectors/:id/health` | `src/app/api/sgtx/government/connectors/[id]/health/route.ts` |
| 350 | `/api/sgtx/government/connectors/:id` | `src/app/api/sgtx/government/connectors/[id]/route.ts` |
| 351 | `/api/sgtx/government/customs-operations/:id/amend` | `src/app/api/sgtx/government/customs-operations/[id]/amend/route.ts` |
| 352 | `/api/sgtx/government/customs-operations/:id/cancel` | `src/app/api/sgtx/government/customs-operations/[id]/cancel/route.ts` |
| 353 | `/api/sgtx/government/customs-operations/:id/fees` | `src/app/api/sgtx/government/customs-operations/[id]/fees/route.ts` |
| 354 | `/api/sgtx/government/customs-operations/:id/inspect` | `src/app/api/sgtx/government/customs-operations/[id]/inspect/route.ts` |
| 355 | `/api/sgtx/government/customs-operations/:id` | `src/app/api/sgtx/government/customs-operations/[id]/route.ts` |
| 356 | `/api/sgtx/government/customs-operations/:id/status` | `src/app/api/sgtx/government/customs-operations/[id]/status/route.ts` |
| 357 | `/api/sgtx/government/customs-operations/:id/submit` | `src/app/api/sgtx/government/customs-operations/[id]/submit/route.ts` |
| 358 | `/api/sgtx/government/customs-operations/by-ustn/:ustn` | `src/app/api/sgtx/government/customs-operations/by-ustn/[ustn]/route.ts` |
| 359 | `/api/sgtx/government/eta` | `src/app/api/sgtx/government/eta/route.ts` |
| 360 | `/api/sgtx/government/gateway/authenticate` | `src/app/api/sgtx/government/gateway/authenticate/route.ts` |
| 361 | `/api/sgtx/government/gateway/cancel` | `src/app/api/sgtx/government/gateway/cancel/route.ts` |
| 362 | `/api/sgtx/government/gateway/certificate` | `src/app/api/sgtx/government/gateway/certificate/route.ts` |
| 363 | `/api/sgtx/government/gateway/discover` | `src/app/api/sgtx/government/gateway/discover/route.ts` |
| 364 | `/api/sgtx/government/gateway/document` | `src/app/api/sgtx/government/gateway/document/route.ts` |
| 365 | `/api/sgtx/government/gateway/duplicate-check` | `src/app/api/sgtx/government/gateway/duplicate-check/route.ts` |
| 366 | `/api/sgtx/government/gateway/inspect` | `src/app/api/sgtx/government/gateway/inspect/route.ts` |
| 367 | `/api/sgtx/government/gateway/payment` | `src/app/api/sgtx/government/gateway/payment/route.ts` |
| 368 | `/api/sgtx/government/gateway/permit` | `src/app/api/sgtx/government/gateway/permit/route.ts` |
| 369 | `/api/sgtx/government/gateway/prepare` | `src/app/api/sgtx/government/gateway/prepare/route.ts` |
| 370 | `/api/sgtx/government/gateway/reconcile` | `src/app/api/sgtx/government/gateway/reconcile/route.ts` |
| 371 | `/api/sgtx/government/gateway/release` | `src/app/api/sgtx/government/gateway/release/route.ts` |
| 372 | `/api/sgtx/government/gateway/status` | `src/app/api/sgtx/government/gateway/status/route.ts` |
| 373 | `/api/sgtx/government/gateway/validate` | `src/app/api/sgtx/government/gateway/validate/route.ts` |
| 374 | `/api/sgtx/government/health` | `src/app/api/sgtx/government/health/route.ts` |
| 375 | `/api/sgtx/government/mappings/:id` | `src/app/api/sgtx/government/mappings/[id]/route.ts` |
| 376 | `/api/sgtx/government/mappings/field-map` | `src/app/api/sgtx/government/mappings/field-map/route.ts` |
| 377 | `/api/sgtx/government/mappings/translate-reverse` | `src/app/api/sgtx/government/mappings/translate-reverse/route.ts` |
| 378 | `/api/sgtx/government/mappings/translate` | `src/app/api/sgtx/government/mappings/translate/route.ts` |
| 379 | `/api/sgtx/government/mappings/validate-wco` | `src/app/api/sgtx/government/mappings/validate-wco/route.ts` |
| 380 | `/api/sgtx/government/nafeza` | `src/app/api/sgtx/government/nafeza/route.ts` |
| 381 | `/api/sgtx/government/nodes` | `src/app/api/sgtx/government/nodes/route.ts` |
| 382 | `/api/sgtx/government/reconciliation` | `src/app/api/sgtx/government/reconciliation/route.ts` |
| 383 | `/api/sgtx/government/submissions/:id` | `src/app/api/sgtx/government/submissions/[id]/route.ts` |
| 384 | `/api/sgtx/government/workflows/:id/complete` | `src/app/api/sgtx/government/workflows/[id]/complete/route.ts` |
| 385 | `/api/sgtx/government/workflows/:id/execute` | `src/app/api/sgtx/government/workflows/[id]/execute/route.ts` |
| 386 | `/api/sgtx/government/workflows/:id/progress` | `src/app/api/sgtx/government/workflows/[id]/progress/route.ts` |
| 387 | `/api/sgtx/government/workflows/:id/steps` | `src/app/api/sgtx/government/workflows/[id]/steps/route.ts` |
| 388 | `/api/sgtx/governor/loom/stats` | `src/app/api/sgtx/governor/loom/stats/route.ts` |
| 389 | `/api/sgtx/governor/loom/verify/:decisionId` | `src/app/api/sgtx/governor/loom/verify/[decisionId]/route.ts` |
| 390 | `/api/sgtx/governor/modules/:name/reload` | `src/app/api/sgtx/governor/modules/[name]/reload/route.ts` |
| 391 | `/api/sgtx/governor/modules/audit` | `src/app/api/sgtx/governor/modules/audit/route.ts` |
| 392 | `/api/sgtx/governor/modules` | `src/app/api/sgtx/governor/modules/route.ts` |
| 393 | `/api/sgtx/governor/policy-author` | `src/app/api/sgtx/governor/policy-author/route.ts` |
| 394 | `/api/sgtx/grire/product-corridor-docs` | `src/app/api/sgtx/grire/product-corridor-docs/route.ts` |
| 395 | `/api/sgtx/gtid/revoke` | `src/app/api/sgtx/gtid/revoke/route.ts` |
| 396 | `/api/sgtx/gtid/verify-id` | `src/app/api/sgtx/gtid/verify-id/route.ts` |
| 397 | `/api/sgtx/gulf-asia-market/recommendation` | `src/app/api/sgtx/gulf-asia-market/recommendation/route.ts` |
| 398 | `/api/sgtx/gulf-asia-market/status` | `src/app/api/sgtx/gulf-asia-market/status/route.ts` |
| 399 | `/api/sgtx/gulf-asia-market/sync` | `src/app/api/sgtx/gulf-asia-market/sync/route.ts` |
| 400 | `/api/sgtx/help-center/articles/:id` | `src/app/api/sgtx/help-center/articles/[id]/route.ts` |
| 401 | `/api/sgtx/help-center/ticket/:id` | `src/app/api/sgtx/help-center/ticket/[id]/route.ts` |
| 402 | `/api/sgtx/imports/charges/calculate` | `src/app/api/sgtx/imports/charges/calculate/route.ts` |
| 403 | `/api/sgtx/imports/declaration/:id` | `src/app/api/sgtx/imports/declaration/[id]/route.ts` |
| 404 | `/api/sgtx/imports/declaration` | `src/app/api/sgtx/imports/declaration/route.ts` |
| 405 | `/api/sgtx/imports/form4/validate` | `src/app/api/sgtx/imports/form4/validate/route.ts` |
| 406 | `/api/sgtx/imports/payments/batch/:id/submit` | `src/app/api/sgtx/imports/payments/batch/[id]/submit/route.ts` |
| 407 | `/api/sgtx/imports/payments/batch` | `src/app/api/sgtx/imports/payments/batch/route.ts` |
| 408 | `/api/sgtx/imports/status` | `src/app/api/sgtx/imports/status/route.ts` |
| 409 | `/api/sgtx/imports/submit` | `src/app/api/sgtx/imports/submit/route.ts` |
| 410 | `/api/sgtx/insurance/quote` | `src/app/api/sgtx/insurance/quote/route.ts` |
| 411 | `/api/sgtx/integrations/alerts/:id/acknowledge` | `src/app/api/sgtx/integrations/alerts/[id]/acknowledge/route.ts` |
| 412 | `/api/sgtx/integrations/alerts/:id/dismiss` | `src/app/api/sgtx/integrations/alerts/[id]/dismiss/route.ts` |
| 413 | `/api/sgtx/integrations/alerts/:id/resolve` | `src/app/api/sgtx/integrations/alerts/[id]/resolve/route.ts` |
| 414 | `/api/sgtx/integrations/alerts/by-alert-id/:alertId` | `src/app/api/sgtx/integrations/alerts/by-alert-id/[alertId]/route.ts` |
| 415 | `/api/sgtx/integrations/catalog/:id/status` | `src/app/api/sgtx/integrations/catalog/[id]/status/route.ts` |
| 416 | `/api/sgtx/integrations/catalog/by-jurisdiction/:jurisdictionCode` | `src/app/api/sgtx/integrations/catalog/by-jurisdiction/[jurisdictionCode]/route.ts` |
| 417 | `/api/sgtx/integrations/gaps/:id/assign` | `src/app/api/sgtx/integrations/gaps/[id]/assign/route.ts` |
| 418 | `/api/sgtx/integrations/gaps/:id/priority` | `src/app/api/sgtx/integrations/gaps/[id]/priority/route.ts` |
| 419 | `/api/sgtx/integrations/gaps/:id/resolve` | `src/app/api/sgtx/integrations/gaps/[id]/resolve/route.ts` |
| 420 | `/api/sgtx/integrations/gaps/by-gap-id/:gapId` | `src/app/api/sgtx/integrations/gaps/by-gap-id/[gapId]/route.ts` |
| 421 | `/api/sgtx/integrations/trade-lanes/:id/blockers` | `src/app/api/sgtx/integrations/trade-lanes/[id]/blockers/route.ts` |
| 422 | `/api/sgtx/integrations/trade-lanes/by-lane-id/:laneId` | `src/app/api/sgtx/integrations/trade-lanes/by-lane-id/[laneId]/route.ts` |
| 423 | `/api/sgtx/invoice/generate` | `src/app/api/sgtx/invoice/generate/route.ts` |
| 424 | `/api/sgtx/jurisdiction/:code/children` | `src/app/api/sgtx/jurisdiction/[code]/children/route.ts` |
| 425 | `/api/sgtx/jurisdiction/:code/hierarchy` | `src/app/api/sgtx/jurisdiction/[code]/hierarchy/route.ts` |
| 426 | `/api/sgtx/jurisdiction/:code` | `src/app/api/sgtx/jurisdiction/[code]/route.ts` |
| 427 | `/api/sgtx/jurisdiction/:code/sources` | `src/app/api/sgtx/jurisdiction/[code]/sources/route.ts` |
| 428 | `/api/sgtx/jurisdiction/list` | `src/app/api/sgtx/jurisdiction/list/route.ts` |
| 429 | `/api/sgtx/jurisdiction/snapshot/:ustn` | `src/app/api/sgtx/jurisdiction/snapshot/[ustn]/route.ts` |
| 430 | `/api/sgtx/jurisdiction/snapshot/:ustn/validate` | `src/app/api/sgtx/jurisdiction/snapshot/[ustn]/validate/route.ts` |
| 431 | `/api/sgtx/jurisdiction/snapshot` | `src/app/api/sgtx/jurisdiction/snapshot/route.ts` |
| 432 | `/api/sgtx/jurisdiction/sources/:id` | `src/app/api/sgtx/jurisdiction/sources/[id]/route.ts` |
| 433 | `/api/sgtx/jurisdiction/sources` | `src/app/api/sgtx/jurisdiction/sources/route.ts` |
| 434 | `/api/sgtx/kyc/onboard` | `src/app/api/sgtx/kyc/onboard/route.ts` |
| 435 | `/api/sgtx/kyc/reverify` | `src/app/api/sgtx/kyc/reverify/route.ts` |
| 436 | `/api/sgtx/kyc/status/:tenantId` | `src/app/api/sgtx/kyc/status/[tenantId]/route.ts` |
| 437 | `/api/sgtx/lab-tests/:id/certificate-pdf` | `src/app/api/sgtx/lab-tests/[id]/certificate-pdf/route.ts` |
| 438 | `/api/sgtx/lab-tests/book` | `src/app/api/sgtx/lab-tests/book/route.ts` |
| 439 | `/api/sgtx/lab-tests/validate` | `src/app/api/sgtx/lab-tests/validate/route.ts` |
| 440 | `/api/sgtx/lc-matching` | `src/app/api/sgtx/lc-matching/route.ts` |
| 441 | `/api/sgtx/logistics/bundle` | `src/app/api/sgtx/logistics/bundle/route.ts` |
| 442 | `/api/sgtx/logistics/carrier` | `src/app/api/sgtx/logistics/carrier/route.ts` |
| 443 | `/api/sgtx/logistics/cost-certainty` | `src/app/api/sgtx/logistics/cost-certainty/route.ts` |
| 444 | `/api/sgtx/logistics/direct-negotiation` | `src/app/api/sgtx/logistics/direct-negotiation/route.ts` |
| 445 | `/api/sgtx/logistics/dispatch-consolidation` | `src/app/api/sgtx/logistics/dispatch-consolidation/route.ts` |
| 446 | `/api/sgtx/logistics/edifact` | `src/app/api/sgtx/logistics/edifact/route.ts` |
| 447 | `/api/sgtx/logistics/fallback/activate` | `src/app/api/sgtx/logistics/fallback/activate/route.ts` |
| 448 | `/api/sgtx/logistics/fallback/create` | `src/app/api/sgtx/logistics/fallback/create/route.ts` |
| 449 | `/api/sgtx/logistics/history` | `src/app/api/sgtx/logistics/history/route.ts` |
| 450 | `/api/sgtx/logistics/manual-cost` | `src/app/api/sgtx/logistics/manual-cost/route.ts` |
| 451 | `/api/sgtx/logistics/margin-at-risk` | `src/app/api/sgtx/logistics/margin-at-risk/route.ts` |
| 452 | `/api/sgtx/logistics/quote/:quoteId/assumption` | `src/app/api/sgtx/logistics/quote/[quoteId]/assumption/route.ts` |
| 453 | `/api/sgtx/logistics/quote/:quoteId/booking` | `src/app/api/sgtx/logistics/quote/[quoteId]/booking/route.ts` |
| 454 | `/api/sgtx/logistics/quote/:quoteId/capacity` | `src/app/api/sgtx/logistics/quote/[quoteId]/capacity/route.ts` |
| 455 | `/api/sgtx/logistics/quote/:quoteId/drift` | `src/app/api/sgtx/logistics/quote/[quoteId]/drift/route.ts` |
| 456 | `/api/sgtx/logistics/quote/:quoteId/eligibility` | `src/app/api/sgtx/logistics/quote/[quoteId]/eligibility/route.ts` |
| 457 | `/api/sgtx/logistics/quote/:quoteId/feasibility` | `src/app/api/sgtx/logistics/quote/[quoteId]/feasibility/route.ts` |
| 458 | `/api/sgtx/logistics/quote/:quoteId` | `src/app/api/sgtx/logistics/quote/[quoteId]/route.ts` |
| 459 | `/api/sgtx/logistics/quote/:quoteId/select` | `src/app/api/sgtx/logistics/quote/[quoteId]/select/route.ts` |
| 460 | `/api/sgtx/logistics/quote/:quoteId/surcharge` | `src/app/api/sgtx/logistics/quote/[quoteId]/surcharge/route.ts` |
| 461 | `/api/sgtx/logistics/quote/create` | `src/app/api/sgtx/logistics/quote/create/route.ts` |
| 462 | `/api/sgtx/logistics/quote/expire` | `src/app/api/sgtx/logistics/quote/expire/route.ts` |
| 463 | `/api/sgtx/logistics/rfq/close-expired` | `src/app/api/sgtx/logistics/rfq/close-expired/route.ts` |
| 464 | `/api/sgtx/logistics/rfq/opt-out` | `src/app/api/sgtx/logistics/rfq/opt-out/route.ts` |
| 465 | `/api/sgtx/logistics/rfq/reveal-seller` | `src/app/api/sgtx/logistics/rfq/reveal-seller/route.ts` |
| 466 | `/api/sgtx/logistics/rfq` | `src/app/api/sgtx/logistics/rfq/route.ts` |
| 467 | `/api/sgtx/logistics/route-correction` | `src/app/api/sgtx/logistics/route-correction/route.ts` |
| 468 | `/api/sgtx/market/fred/indicators` | `src/app/api/sgtx/market/fred/indicators/route.ts` |
| 469 | `/api/sgtx/marketplace/agreement/propose` | `src/app/api/sgtx/marketplace/agreement/propose/route.ts` |
| 470 | `/api/sgtx/marketplace/analytics` | `src/app/api/sgtx/marketplace/analytics/route.ts` |
| 471 | `/api/sgtx/marketplace/ratelimits` | `src/app/api/sgtx/marketplace/ratelimits/route.ts` |
| 472 | `/api/sgtx/marketplace/suppliers/match` | `src/app/api/sgtx/marketplace/suppliers/match/route.ts` |
| 473 | `/api/sgtx/micro-contract/lock` | `src/app/api/sgtx/micro-contract/lock/route.ts` |
| 474 | `/api/sgtx/micro-contract` | `src/app/api/sgtx/micro-contract/route.ts` |
| 475 | `/api/sgtx/milestone-payments/:ustn/verify` | `src/app/api/sgtx/milestone-payments/[ustn]/verify/route.ts` |
| 476 | `/api/sgtx/monitoring/alerts` | `src/app/api/sgtx/monitoring/alerts/route.ts` |
| 477 | `/api/sgtx/monitoring/dashboard` | `src/app/api/sgtx/monitoring/dashboard/route.ts` |
| 478 | `/api/sgtx/monitoring/infrastructure` | `src/app/api/sgtx/monitoring/infrastructure/route.ts` |
| 479 | `/api/sgtx/monitoring/metrics` | `src/app/api/sgtx/monitoring/metrics/route.ts` |
| 480 | `/api/sgtx/monitoring/sla` | `src/app/api/sgtx/monitoring/sla/route.ts` |
| 481 | `/api/sgtx/monitoring/status` | `src/app/api/sgtx/monitoring/status/route.ts` |
| 482 | `/api/sgtx/monitoring/uptime` | `src/app/api/sgtx/monitoring/uptime/route.ts` |
| 483 | `/api/sgtx/negotiation/:id` | `src/app/api/sgtx/negotiation/[id]/route.ts` |
| 484 | `/api/sgtx/negotiation/active/:ustn` | `src/app/api/sgtx/negotiation/active/[ustn]/route.ts` |
| 485 | `/api/sgtx/next-actions` | `src/app/api/sgtx/next-actions/route.ts` |
| 486 | `/api/sgtx/non-custody-attestation` | `src/app/api/sgtx/non-custody-attestation/route.ts` |
| 487 | `/api/sgtx/notifications/:id/read` | `src/app/api/sgtx/notifications/[id]/read/route.ts` |
| 488 | `/api/sgtx/notifications/send` | `src/app/api/sgtx/notifications/send/route.ts` |
| 489 | `/api/sgtx/nowlun/ports` | `src/app/api/sgtx/nowlun/ports/route.ts` |
| 490 | `/api/sgtx/nowlun/rates` | `src/app/api/sgtx/nowlun/rates/route.ts` |
| 491 | `/api/sgtx/nowlun/status` | `src/app/api/sgtx/nowlun/status/route.ts` |
| 492 | `/api/sgtx/nowlun/sync` | `src/app/api/sgtx/nowlun/sync/route.ts` |
| 493 | `/api/sgtx/nowlun/transit` | `src/app/api/sgtx/nowlun/transit/route.ts` |
| 494 | `/api/sgtx/onboarding/countries/lookup` | `src/app/api/sgtx/onboarding/countries/lookup/route.ts` |
| 495 | `/api/sgtx/onboarding/countries/sync` | `src/app/api/sgtx/onboarding/countries/sync/route.ts` |
| 496 | `/api/sgtx/onboarding/didit/session` | `src/app/api/sgtx/onboarding/didit/session/route.ts` |
| 497 | `/api/sgtx/onboarding/didit/webhook` | `src/app/api/sgtx/onboarding/didit/webhook/route.ts` |
| 498 | `/api/sgtx/onboarding/restcountries` | `src/app/api/sgtx/onboarding/restcountries/route.ts` |
| 499 | `/api/sgtx/onboarding/state` | `src/app/api/sgtx/onboarding/state/route.ts` |
| 500 | `/api/sgtx/opa/policies/:name` | `src/app/api/sgtx/opa/policies/[name]/route.ts` |
| 501 | `/api/sgtx/orders/purchase-order/:id` | `src/app/api/sgtx/orders/purchase-order/[id]/route.ts` |
| 502 | `/api/sgtx/orders/sales-order/:id` | `src/app/api/sgtx/orders/sales-order/[id]/route.ts` |
| 503 | `/api/sgtx/org-graph/approval-policy` | `src/app/api/sgtx/org-graph/approval-policy/route.ts` |
| 504 | `/api/sgtx/packing-plan/lock` | `src/app/api/sgtx/packing-plan/lock/route.ts` |
| 505 | `/api/sgtx/packing/calculate` | `src/app/api/sgtx/packing/calculate/route.ts` |
| 506 | `/api/sgtx/packing/carbon-footprint` | `src/app/api/sgtx/packing/carbon-footprint/route.ts` |
| 507 | `/api/sgtx/packing/collaborative` | `src/app/api/sgtx/packing/collaborative/route.ts` |
| 508 | `/api/sgtx/packing/download-invoice/:id` | `src/app/api/sgtx/packing/download-invoice/[id]/route.ts` |
| 509 | `/api/sgtx/packing/download-list/:id` | `src/app/api/sgtx/packing/download-list/[id]/route.ts` |
| 510 | `/api/sgtx/packing/generate-invoice` | `src/app/api/sgtx/packing/generate-invoice/route.ts` |
| 511 | `/api/sgtx/packing/generate-list` | `src/app/api/sgtx/packing/generate-list/route.ts` |
| 512 | `/api/sgtx/packing/generate-sad-v2` | `src/app/api/sgtx/packing/generate-sad-v2/route.ts` |
| 513 | `/api/sgtx/packing/generate-sad` | `src/app/api/sgtx/packing/generate-sad/route.ts` |
| 514 | `/api/sgtx/packing/label-zpl` | `src/app/api/sgtx/packing/label-zpl/route.ts` |
| 515 | `/api/sgtx/packing/list` | `src/app/api/sgtx/packing/list/route.ts` |
| 516 | `/api/sgtx/packing/lock-validate` | `src/app/api/sgtx/packing/lock-validate/route.ts` |
| 517 | `/api/sgtx/packing/lock` | `src/app/api/sgtx/packing/lock/route.ts` |
| 518 | `/api/sgtx/packing/non-uniform/optimise` | `src/app/api/sgtx/packing/non-uniform/optimise/route.ts` |
| 519 | `/api/sgtx/packing/non-uniform/validate` | `src/app/api/sgtx/packing/non-uniform/validate/route.ts` |
| 520 | `/api/sgtx/packing/optimise` | `src/app/api/sgtx/packing/optimise/route.ts` |
| 521 | `/api/sgtx/packing/pdfa-3` | `src/app/api/sgtx/packing/pdfa-3/route.ts` |
| 522 | `/api/sgtx/packing/validate` | `src/app/api/sgtx/packing/validate/route.ts` |
| 523 | `/api/sgtx/packing/verify-pallet` | `src/app/api/sgtx/packing/verify-pallet/route.ts` |
| 524 | `/api/sgtx/payment-guarantee/confirm` | `src/app/api/sgtx/payment-guarantee/confirm/route.ts` |
| 525 | `/api/sgtx/payment-guarantee/create` | `src/app/api/sgtx/payment-guarantee/create/route.ts` |
| 526 | `/api/sgtx/payment-manifest/:ustn/amend` | `src/app/api/sgtx/payment-manifest/[ustn]/amend/route.ts` |
| 527 | `/api/sgtx/payment-manifest/:ustn/validate` | `src/app/api/sgtx/payment-manifest/[ustn]/validate/route.ts` |
| 528 | `/api/sgtx/payment-manifest/:ustn/version` | `src/app/api/sgtx/payment-manifest/[ustn]/version/route.ts` |
| 529 | `/api/sgtx/payment/:id/escalate` | `src/app/api/sgtx/payment/[id]/escalate/route.ts` |
| 530 | `/api/sgtx/payment/:id/health/breakdown` | `src/app/api/sgtx/payment/[id]/health/breakdown/route.ts` |
| 531 | `/api/sgtx/payment/:id/health/history` | `src/app/api/sgtx/payment/[id]/health/history/route.ts` |
| 532 | `/api/sgtx/payment/:id/retry-history` | `src/app/api/sgtx/payment/[id]/retry-history/route.ts` |
| 533 | `/api/sgtx/payment/:id/retry` | `src/app/api/sgtx/payment/[id]/retry/route.ts` |
| 534 | `/api/sgtx/payment/breakdown` | `src/app/api/sgtx/payment/breakdown/route.ts` |
| 535 | `/api/sgtx/payment/calculate` | `src/app/api/sgtx/payment/calculate/route.ts` |
| 536 | `/api/sgtx/payment/convert-immediate` | `src/app/api/sgtx/payment/convert-immediate/route.ts` |
| 537 | `/api/sgtx/payment/deferred/:id/escalate` | `src/app/api/sgtx/payment/deferred/[id]/escalate/route.ts` |
| 538 | `/api/sgtx/payment/deferred/:id/process-expiry` | `src/app/api/sgtx/payment/deferred/[id]/process-expiry/route.ts` |
| 539 | `/api/sgtx/payment/deferred/convert` | `src/app/api/sgtx/payment/deferred/convert/route.ts` |
| 540 | `/api/sgtx/payment/deferred/create` | `src/app/api/sgtx/payment/deferred/create/route.ts` |
| 541 | `/api/sgtx/payment/fallback` | `src/app/api/sgtx/payment/fallback/route.ts` |
| 542 | `/api/sgtx/payment/fealock/release` | `src/app/api/sgtx/payment/fealock/release/route.ts` |
| 543 | `/api/sgtx/payment/idempotency-key` | `src/app/api/sgtx/payment/idempotency-key/route.ts` |
| 544 | `/api/sgtx/payment/late-fee-cron` | `src/app/api/sgtx/payment/late-fee-cron/route.ts` |
| 545 | `/api/sgtx/payment/late-fee/cron` | `src/app/api/sgtx/payment/late-fee/cron/route.ts` |
| 546 | `/api/sgtx/payment/late-fees` | `src/app/api/sgtx/payment/late-fees/route.ts` |
| 547 | `/api/sgtx/payment/manifest/dispatch` | `src/app/api/sgtx/payment/manifest/dispatch/route.ts` |
| 548 | `/api/sgtx/payment/multishipment/stage1` | `src/app/api/sgtx/payment/multishipment/stage1/route.ts` |
| 549 | `/api/sgtx/payment/multishipment/stage2` | `src/app/api/sgtx/payment/multishipment/stage2/route.ts` |
| 550 | `/api/sgtx/payment/multishipment/status` | `src/app/api/sgtx/payment/multishipment/status/route.ts` |
| 551 | `/api/sgtx/payment/psp-health` | `src/app/api/sgtx/payment/psp-health/route.ts` |
| 552 | `/api/sgtx/payment/psp/:provider/confirm` | `src/app/api/sgtx/payment/psp/[provider]/confirm/route.ts` |
| 553 | `/api/sgtx/payment/psp/:provider/intent` | `src/app/api/sgtx/payment/psp/[provider]/intent/route.ts` |
| 554 | `/api/sgtx/payment/psp/:provider/webhook` | `src/app/api/sgtx/payment/psp/[provider]/webhook/route.ts` |
| 555 | `/api/sgtx/payment/psp/select` | `src/app/api/sgtx/payment/psp/select/route.ts` |
| 556 | `/api/sgtx/payment/reconcile` | `src/app/api/sgtx/payment/reconcile/route.ts` |
| 557 | `/api/sgtx/payment/responsibility-matrix` | `src/app/api/sgtx/payment/responsibility-matrix/route.ts` |
| 558 | `/api/sgtx/payment/retry` | `src/app/api/sgtx/payment/retry/route.ts` |
| 559 | `/api/sgtx/payment/stage2` | `src/app/api/sgtx/payment/stage2/route.ts` |
| 560 | `/api/sgtx/payment/status` | `src/app/api/sgtx/payment/status/route.ts` |
| 561 | `/api/sgtx/payments/country/:country` | `src/app/api/sgtx/payments/country/[country]/route.ts` |
| 562 | `/api/sgtx/payments/finance-checklist/:country` | `src/app/api/sgtx/payments/finance-checklist/[country]/route.ts` |
| 563 | `/api/sgtx/pdpl/breach` | `src/app/api/sgtx/pdpl/breach/route.ts` |
| 564 | `/api/sgtx/pdpl/breaches` | `src/app/api/sgtx/pdpl/breaches/route.ts` |
| 565 | `/api/sgtx/pdpl/dashboard` | `src/app/api/sgtx/pdpl/dashboard/route.ts` |
| 566 | `/api/sgtx/pdpl/dsr/fulfill` | `src/app/api/sgtx/pdpl/dsr/fulfill/route.ts` |
| 567 | `/api/sgtx/pdpl/dsr` | `src/app/api/sgtx/pdpl/dsr/route.ts` |
| 568 | `/api/sgtx/pentest/:id/remediate` | `src/app/api/sgtx/pentest/[id]/remediate/route.ts` |
| 569 | `/api/sgtx/pentest/findings` | `src/app/api/sgtx/pentest/findings/route.ts` |
| 570 | `/api/sgtx/pentest/run` | `src/app/api/sgtx/pentest/run/route.ts` |
| 571 | `/api/sgtx/pesticides/dual-source` | `src/app/api/sgtx/pesticides/dual-source/route.ts` |
| 572 | `/api/sgtx/pesticides/lookup` | `src/app/api/sgtx/pesticides/lookup/route.ts` |
| 573 | `/api/sgtx/pesticides/mrl-check` | `src/app/api/sgtx/pesticides/mrl-check/route.ts` |
| 574 | `/api/sgtx/platform/break-glass/:eventId/extend` | `src/app/api/sgtx/platform/break-glass/[eventId]/extend/route.ts` |
| 575 | `/api/sgtx/platform/break-glass/:eventId/resolve` | `src/app/api/sgtx/platform/break-glass/[eventId]/resolve/route.ts` |
| 576 | `/api/sgtx/platform/break-glass/:eventId` | `src/app/api/sgtx/platform/break-glass/[eventId]/route.ts` |
| 577 | `/api/sgtx/platform/break-glass/activate` | `src/app/api/sgtx/platform/break-glass/activate/route.ts` |
| 578 | `/api/sgtx/platform/break-glass` | `src/app/api/sgtx/platform/break-glass/route.ts` |
| 579 | `/api/sgtx/platform/features/:featureKey` | `src/app/api/sgtx/platform/features/[featureKey]/route.ts` |
| 580 | `/api/sgtx/platform/features/:featureKey/toggle` | `src/app/api/sgtx/platform/features/[featureKey]/toggle/route.ts` |
| 581 | `/api/sgtx/platform/features` | `src/app/api/sgtx/platform/features/route.ts` |
| 582 | `/api/sgtx/platform/features/seed` | `src/app/api/sgtx/platform/features/seed/route.ts` |
| 583 | `/api/sgtx/platform/special-rates/:rateId` | `src/app/api/sgtx/platform/special-rates/[rateId]/route.ts` |
| 584 | `/api/sgtx/platform/special-rates` | `src/app/api/sgtx/platform/special-rates/route.ts` |
| 585 | `/api/sgtx/port/:unlocode` | `src/app/api/sgtx/port/[unlocode]/route.ts` |
| 586 | `/api/sgtx/portal-registration/:id/approve` | `src/app/api/sgtx/portal-registration/[id]/approve/route.ts` |
| 587 | `/api/sgtx/portal-registration/:id/reject` | `src/app/api/sgtx/portal-registration/[id]/reject/route.ts` |
| 588 | `/api/sgtx/portal-registration/list` | `src/app/api/sgtx/portal-registration/list/route.ts` |
| 589 | `/api/sgtx/portal-registration/register` | `src/app/api/sgtx/portal-registration/register/route.ts` |
| 590 | `/api/sgtx/portal-registration/shipping-line-docs` | `src/app/api/sgtx/portal-registration/shipping-line-docs/route.ts` |
| 591 | `/api/sgtx/ports/search` | `src/app/api/sgtx/ports/search/route.ts` |
| 592 | `/api/sgtx/post-closure-reclaim` | `src/app/api/sgtx/post-closure-reclaim/route.ts` |
| 593 | `/api/sgtx/pqc/sign` | `src/app/api/sgtx/pqc/sign/route.ts` |
| 594 | `/api/sgtx/pqc/verify` | `src/app/api/sgtx/pqc/verify/route.ts` |
| 595 | `/api/sgtx/product-profile` | `src/app/api/sgtx/product-profile/route.ts` |
| 596 | `/api/sgtx/proforma/:id` | `src/app/api/sgtx/proforma/[id]/route.ts` |
| 597 | `/api/sgtx/providers/accept` | `src/app/api/sgtx/providers/accept/route.ts` |
| 598 | `/api/sgtx/providers/catalogue` | `src/app/api/sgtx/providers/catalogue/route.ts` |
| 599 | `/api/sgtx/providers/incoterm-services` | `src/app/api/sgtx/providers/incoterm-services/route.ts` |
| 600 | `/api/sgtx/qc-hold-payments/:ustn/lift` | `src/app/api/sgtx/qc-hold-payments/[ustn]/lift/route.ts` |
| 601 | `/api/sgtx/qc-hold-payments/:ustn/status` | `src/app/api/sgtx/qc-hold-payments/[ustn]/status/route.ts` |
| 602 | `/api/sgtx/qc-inspections/:id/override` | `src/app/api/sgtx/qc-inspections/[id]/override/route.ts` |
| 603 | `/api/sgtx/qc-inspections/book` | `src/app/api/sgtx/qc-inspections/book/route.ts` |
| 604 | `/api/sgtx/qc-inspections/validate` | `src/app/api/sgtx/qc-inspections/validate/route.ts` |
| 605 | `/api/sgtx/qes/certificate` | `src/app/api/sgtx/qes/certificate/route.ts` |
| 606 | `/api/sgtx/qes/request` | `src/app/api/sgtx/qes/request/route.ts` |
| 607 | `/api/sgtx/qes/status` | `src/app/api/sgtx/qes/status/route.ts` |
| 608 | `/api/sgtx/qes/verify` | `src/app/api/sgtx/qes/verify/route.ts` |
| 609 | `/api/sgtx/quotations/:id/reject` | `src/app/api/sgtx/quotations/[id]/reject/route.ts` |
| 610 | `/api/sgtx/quote-v2/:id` | `src/app/api/sgtx/quote-v2/[id]/route.ts` |
| 611 | `/api/sgtx/quote-v2/migrate` | `src/app/api/sgtx/quote-v2/migrate/route.ts` |
| 612 | `/api/sgtx/rail/train/:id/wagon` | `src/app/api/sgtx/rail/train/[id]/wagon/route.ts` |
| 613 | `/api/sgtx/readiness/e2e/by-ustn/:ustn` | `src/app/api/sgtx/readiness/e2e/by-ustn/[ustn]/route.ts` |
| 614 | `/api/sgtx/readiness/remediate` | `src/app/api/sgtx/readiness/remediate/route.ts` |
| 615 | `/api/sgtx/reference-data` | `src/app/api/sgtx/reference-data/route.ts` |
| 616 | `/api/sgtx/regional-pesticides/lookup` | `src/app/api/sgtx/regional-pesticides/lookup/route.ts` |
| 617 | `/api/sgtx/regional-pesticides/mrl-check` | `src/app/api/sgtx/regional-pesticides/mrl-check/route.ts` |
| 618 | `/api/sgtx/regional-pesticides/status` | `src/app/api/sgtx/regional-pesticides/status/route.ts` |
| 619 | `/api/sgtx/regional-pesticides/sync` | `src/app/api/sgtx/regional-pesticides/sync/route.ts` |
| 620 | `/api/sgtx/regulatory-simulation` | `src/app/api/sgtx/regulatory-simulation/route.ts` |
| 621 | `/api/sgtx/regulatory-snapshot/:ustn` | `src/app/api/sgtx/regulatory-snapshot/[ustn]/route.ts` |
| 622 | `/api/sgtx/regulatory/agreements/:id` | `src/app/api/sgtx/regulatory/agreements/[id]/route.ts` |
| 623 | `/api/sgtx/regulatory/changes/:id/assign-governor` | `src/app/api/sgtx/regulatory/changes/[id]/assign-governor/route.ts` |
| 624 | `/api/sgtx/regulatory/changes/:id/assign-multisig` | `src/app/api/sgtx/regulatory/changes/[id]/assign-multisig/route.ts` |
| 625 | `/api/sgtx/regulatory/changes/:id/verify` | `src/app/api/sgtx/regulatory/changes/[id]/verify/route.ts` |
| 626 | `/api/sgtx/regulatory/classification/a2-assist` | `src/app/api/sgtx/regulatory/classification/a2-assist/route.ts` |
| 627 | `/api/sgtx/regulatory/classification/classify` | `src/app/api/sgtx/regulatory/classification/classify/route.ts` |
| 628 | `/api/sgtx/regulatory/classification/rules/:id` | `src/app/api/sgtx/regulatory/classification/rules/[id]/route.ts` |
| 629 | `/api/sgtx/regulatory/classification/rules` | `src/app/api/sgtx/regulatory/classification/rules/route.ts` |
| 630 | `/api/sgtx/regulatory/origin/determine` | `src/app/api/sgtx/regulatory/origin/determine/route.ts` |
| 631 | `/api/sgtx/regulatory/origin/rules/:id` | `src/app/api/sgtx/regulatory/origin/rules/[id]/route.ts` |
| 632 | `/api/sgtx/regulatory/origin/rules` | `src/app/api/sgtx/regulatory/origin/rules/route.ts` |
| 633 | `/api/sgtx/regulatory/products/:id` | `src/app/api/sgtx/regulatory/products/[id]/route.ts` |
| 634 | `/api/sgtx/regulatory/result/:ustn` | `src/app/api/sgtx/regulatory/result/[ustn]/route.ts` |
| 635 | `/api/sgtx/regulatory/snapshots/:id/activate` | `src/app/api/sgtx/regulatory/snapshots/[id]/activate/route.ts` |
| 636 | `/api/sgtx/regulatory/snapshots/:id/archive` | `src/app/api/sgtx/regulatory/snapshots/[id]/archive/route.ts` |
| 637 | `/api/sgtx/regulatory/sources/lookup` | `src/app/api/sgtx/regulatory/sources/lookup/route.ts` |
| 638 | `/api/sgtx/regulatory/tariff/compute` | `src/app/api/sgtx/regulatory/tariff/compute/route.ts` |
| 639 | `/api/sgtx/regulatory/tariff/preferential` | `src/app/api/sgtx/regulatory/tariff/preferential/route.ts` |
| 640 | `/api/sgtx/regulatory/tariff/quota/:id/consume` | `src/app/api/sgtx/regulatory/tariff/quota/[id]/consume/route.ts` |
| 641 | `/api/sgtx/regulatory/tariff/quota/:id` | `src/app/api/sgtx/regulatory/tariff/quota/[id]/route.ts` |
| 642 | `/api/sgtx/regulatory/tariff/rules/:id` | `src/app/api/sgtx/regulatory/tariff/rules/[id]/route.ts` |
| 643 | `/api/sgtx/regulatory/tariff/rules` | `src/app/api/sgtx/regulatory/tariff/rules/route.ts` |
| 644 | `/api/sgtx/reinspection` | `src/app/api/sgtx/reinspection/route.ts` |
| 645 | `/api/sgtx/release/auto-revoke` | `src/app/api/sgtx/release/auto-revoke/route.ts` |
| 646 | `/api/sgtx/release/certificates/:clientId/rotate` | `src/app/api/sgtx/release/certificates/[clientId]/rotate/route.ts` |
| 647 | `/api/sgtx/release/certificates/:clientId` | `src/app/api/sgtx/release/certificates/[clientId]/route.ts` |
| 648 | `/api/sgtx/release/certificates` | `src/app/api/sgtx/release/certificates/route.ts` |
| 649 | `/api/sgtx/release/gate-out` | `src/app/api/sgtx/release/gate-out/route.ts` |
| 650 | `/api/sgtx/release/override` | `src/app/api/sgtx/release/override/route.ts` |
| 651 | `/api/sgtx/reverse-trade/lineage/:ustn` | `src/app/api/sgtx/reverse-trade/lineage/[ustn]/route.ts` |
| 652 | `/api/sgtx/ria/check-special-procedures` | `src/app/api/sgtx/ria/check-special-procedures/route.ts` |
| 653 | `/api/sgtx/ria/doc-requirements` | `src/app/api/sgtx/ria/doc-requirements/route.ts` |
| 654 | `/api/sgtx/ria/mrl` | `src/app/api/sgtx/ria/mrl/route.ts` |
| 655 | `/api/sgtx/ria/mrls` | `src/app/api/sgtx/ria/mrls/route.ts` |
| 656 | `/api/sgtx/ria/packing-defaults` | `src/app/api/sgtx/ria/packing-defaults/route.ts` |
| 657 | `/api/sgtx/ria/port-rules` | `src/app/api/sgtx/ria/port-rules/route.ts` |
| 658 | `/api/sgtx/ria/seed` | `src/app/api/sgtx/ria/seed/route.ts` |
| 659 | `/api/sgtx/ria/treatment-requirements` | `src/app/api/sgtx/ria/treatment-requirements/route.ts` |
| 660 | `/api/sgtx/road/borders/:id/arrive` | `src/app/api/sgtx/road/borders/[id]/arrive/route.ts` |
| 661 | `/api/sgtx/road/borders/:id/customs` | `src/app/api/sgtx/road/borders/[id]/customs/route.ts` |
| 662 | `/api/sgtx/road/borders/:id/gate-in` | `src/app/api/sgtx/road/borders/[id]/gate-in/route.ts` |
| 663 | `/api/sgtx/road/borders/:id/gate-out` | `src/app/api/sgtx/road/borders/[id]/gate-out/route.ts` |
| 664 | `/api/sgtx/road/borders/:id/release` | `src/app/api/sgtx/road/borders/[id]/release/route.ts` |
| 665 | `/api/sgtx/road/corridors/:id/lock` | `src/app/api/sgtx/road/corridors/[id]/lock/route.ts` |
| 666 | `/api/sgtx/road/corridors/:id` | `src/app/api/sgtx/road/corridors/[id]/route.ts` |
| 667 | `/api/sgtx/road/corridors/:id/validate` | `src/app/api/sgtx/road/corridors/[id]/validate/route.ts` |
| 668 | `/api/sgtx/road/customs/operations/:id` | `src/app/api/sgtx/road/customs/operations/[id]/route.ts` |
| 669 | `/api/sgtx/road/customs/operations/:id/submit` | `src/app/api/sgtx/road/customs/operations/[id]/submit/route.ts` |
| 670 | `/api/sgtx/road/seals/:id/broken` | `src/app/api/sgtx/road/seals/[id]/broken/route.ts` |
| 671 | `/api/sgtx/road/seals/:id/verify` | `src/app/api/sgtx/road/seals/[id]/verify/route.ts` |
| 672 | `/api/sgtx/road/tir/:id/discharge` | `src/app/api/sgtx/road/tir/[id]/discharge/route.ts` |
| 673 | `/api/sgtx/role-journey` | `src/app/api/sgtx/role-journey/route.ts` |
| 674 | `/api/sgtx/roro/:id/bl` | `src/app/api/sgtx/roro/[id]/bl/route.ts` |
| 675 | `/api/sgtx/roro/:id/unit` | `src/app/api/sgtx/roro/[id]/unit/route.ts` |
| 676 | `/api/sgtx/roro/unit/:id/gate` | `src/app/api/sgtx/roro/unit/[id]/gate/route.ts` |
| 677 | `/api/sgtx/roro/unit/:id/inspection` | `src/app/api/sgtx/roro/unit/[id]/inspection/route.ts` |
| 678 | `/api/sgtx/roro/unit/:id/status` | `src/app/api/sgtx/roro/unit/[id]/status/route.ts` |
| 679 | `/api/sgtx/roro/unit/:id/yard` | `src/app/api/sgtx/roro/unit/[id]/yard/route.ts` |
| 680 | `/api/sgtx/sandbox/exit` | `src/app/api/sgtx/sandbox/exit/route.ts` |
| 681 | `/api/sgtx/sar/:id/report` | `src/app/api/sgtx/sar/[id]/report/route.ts` |
| 682 | `/api/sgtx/sar/:id/status` | `src/app/api/sgtx/sar/[id]/status/route.ts` |
| 683 | `/api/sgtx/sar/list` | `src/app/api/sgtx/sar/list/route.ts` |
| 684 | `/api/sgtx/sar/review` | `src/app/api/sgtx/sar/review/route.ts` |
| 685 | `/api/sgtx/search` | `src/app/api/sgtx/search/route.ts` |
| 686 | `/api/sgtx/security/certificates` | `src/app/api/sgtx/security/certificates/route.ts` |
| 687 | `/api/sgtx/security/hsm/:keyId/rotate` | `src/app/api/sgtx/security/hsm/[keyId]/rotate/route.ts` |
| 688 | `/api/sgtx/security/hsm` | `src/app/api/sgtx/security/hsm/route.ts` |
| 689 | `/api/sgtx/security/key-rotation` | `src/app/api/sgtx/security/key-rotation/route.ts` |
| 690 | `/api/sgtx/security/threat-model` | `src/app/api/sgtx/security/threat-model/route.ts` |
| 691 | `/api/sgtx/security/threat-model/scan` | `src/app/api/sgtx/security/threat-model/scan/route.ts` |
| 692 | `/api/sgtx/self-healing/anomalies` | `src/app/api/sgtx/self-healing/anomalies/route.ts` |
| 693 | `/api/sgtx/self-healing/chaos` | `src/app/api/sgtx/self-healing/chaos/route.ts` |
| 694 | `/api/sgtx/self-healing/remediate` | `src/app/api/sgtx/self-healing/remediate/route.ts` |
| 695 | `/api/sgtx/seller/quote` | `src/app/api/sgtx/seller/quote/route.ts` |
| 696 | `/api/sgtx/service-capabilities/coverage` | `src/app/api/sgtx/service-capabilities/coverage/route.ts` |
| 697 | `/api/sgtx/service-capabilities/tenant/:gtid` | `src/app/api/sgtx/service-capabilities/tenant/[gtid]/route.ts` |
| 698 | `/api/sgtx/settlement/confirm` | `src/app/api/sgtx/settlement/confirm/route.ts` |
| 699 | `/api/sgtx/settlement/generate` | `src/app/api/sgtx/settlement/generate/route.ts` |
| 700 | `/api/sgtx/shippers-declaration/create` | `src/app/api/sgtx/shippers-declaration/create/route.ts` |
| 701 | `/api/sgtx/shippers-declaration/sign` | `src/app/api/sgtx/shippers-declaration/sign/route.ts` |
| 702 | `/api/sgtx/shipping-lines/countries` | `src/app/api/sgtx/shipping-lines/countries/route.ts` |
| 703 | `/api/sgtx/shipping-lines/list` | `src/app/api/sgtx/shipping-lines/list/route.ts` |
| 704 | `/api/sgtx/shipping-lines/pricing` | `src/app/api/sgtx/shipping-lines/pricing/route.ts` |
| 705 | `/api/sgtx/shipping-lines/route-check` | `src/app/api/sgtx/shipping-lines/route-check/route.ts` |
| 706 | `/api/sgtx/shipping-lines/schedules` | `src/app/api/sgtx/shipping-lines/schedules/route.ts` |
| 707 | `/api/sgtx/shipping-schedules/lines` | `src/app/api/sgtx/shipping-schedules/lines/route.ts` |
| 708 | `/api/sgtx/shipping-schedules/routes` | `src/app/api/sgtx/shipping-schedules/routes/route.ts` |
| 709 | `/api/sgtx/shipping-schedules/status` | `src/app/api/sgtx/shipping-schedules/status/route.ts` |
| 710 | `/api/sgtx/shipping-schedules/sync` | `src/app/api/sgtx/shipping-schedules/sync/route.ts` |
| 711 | `/api/sgtx/shipping/port-congestion` | `src/app/api/sgtx/shipping/port-congestion/route.ts` |
| 712 | `/api/sgtx/shipping/port-congestion/sync` | `src/app/api/sgtx/shipping/port-congestion/sync/route.ts` |
| 713 | `/api/sgtx/shipping/unlocode-full-sync/batch` | `src/app/api/sgtx/shipping/unlocode-full-sync/batch/route.ts` |
| 714 | `/api/sgtx/shipping/unlocode-full-sync` | `src/app/api/sgtx/shipping/unlocode-full-sync/route.ts` |
| 715 | `/api/sgtx/shipping/unlocode/search` | `src/app/api/sgtx/shipping/unlocode/search/route.ts` |
| 716 | `/api/sgtx/shipping/unlocode/sync` | `src/app/api/sgtx/shipping/unlocode/sync/route.ts` |
| 717 | `/api/sgtx/shipping/vessel-finder` | `src/app/api/sgtx/shipping/vessel-finder/route.ts` |
| 718 | `/api/sgtx/single-window` | `src/app/api/sgtx/single-window/route.ts` |
| 719 | `/api/sgtx/smart-timeline` | `src/app/api/sgtx/smart-timeline/route.ts` |
| 720 | `/api/sgtx/standards-gateway` | `src/app/api/sgtx/standards-gateway/route.ts` |
| 721 | `/api/sgtx/stuck-trade/extend` | `src/app/api/sgtx/stuck-trade/extend/route.ts` |
| 722 | `/api/sgtx/stuck-trade/list` | `src/app/api/sgtx/stuck-trade/list/route.ts` |
| 723 | `/api/sgtx/stuck-trade/recover` | `src/app/api/sgtx/stuck-trade/recover/route.ts` |
| 724 | `/api/sgtx/task-center/:id/complete` | `src/app/api/sgtx/task-center/[id]/complete/route.ts` |
| 725 | `/api/sgtx/task-center/:id/escalate` | `src/app/api/sgtx/task-center/[id]/escalate/route.ts` |
| 726 | `/api/sgtx/task-center/:id` | `src/app/api/sgtx/task-center/[id]/route.ts` |
| 727 | `/api/sgtx/tcn/compliance/customs` | `src/app/api/sgtx/tcn/compliance/customs/route.ts` |
| 728 | `/api/sgtx/tcn/compliance/documents` | `src/app/api/sgtx/tcn/compliance/documents/route.ts` |
| 729 | `/api/sgtx/tcn/contract-clauses` | `src/app/api/sgtx/tcn/contract-clauses/route.ts` |
| 730 | `/api/sgtx/tcn/corridor/:code/analytics` | `src/app/api/sgtx/tcn/corridor/[code]/analytics/route.ts` |
| 731 | `/api/sgtx/tcn/corridor/:code/ports` | `src/app/api/sgtx/tcn/corridor/[code]/ports/route.ts` |
| 732 | `/api/sgtx/tcn/government/dashboard/customs` | `src/app/api/sgtx/tcn/government/dashboard/customs/route.ts` |
| 733 | `/api/sgtx/tcn/government/dashboard/port` | `src/app/api/sgtx/tcn/government/dashboard/port/route.ts` |
| 734 | `/api/sgtx/tcn/government/dashboard/trade` | `src/app/api/sgtx/tcn/government/dashboard/trade/route.ts` |
| 735 | `/api/sgtx/tcn/government/nodes` | `src/app/api/sgtx/tcn/government/nodes/route.ts` |
| 736 | `/api/sgtx/tcn/port/:unlocode` | `src/app/api/sgtx/tcn/port/[unlocode]/route.ts` |
| 737 | `/api/sgtx/tcn/seed` | `src/app/api/sgtx/tcn/seed/route.ts` |
| 738 | `/api/sgtx/tcn/ustn-with-corridor` | `src/app/api/sgtx/tcn/ustn-with-corridor/route.ts` |
| 739 | `/api/sgtx/tenant/export` | `src/app/api/sgtx/tenant/export/route.ts` |
| 740 | `/api/sgtx/tenant/statement` | `src/app/api/sgtx/tenant/statement/route.ts` |
| 741 | `/api/sgtx/tenant/webhook/register` | `src/app/api/sgtx/tenant/webhook/register/route.ts` |
| 742 | `/api/sgtx/trade-lane-passport` | `src/app/api/sgtx/trade-lane-passport/route.ts` |
| 743 | `/api/sgtx/trade-memory/anomalies/resolve` | `src/app/api/sgtx/trade-memory/anomalies/resolve/route.ts` |
| 744 | `/api/sgtx/trade-memory/anomalies` | `src/app/api/sgtx/trade-memory/anomalies/route.ts` |
| 745 | `/api/sgtx/trade-memory/anomaly` | `src/app/api/sgtx/trade-memory/anomaly/route.ts` |
| 746 | `/api/sgtx/trade-memory/event` | `src/app/api/sgtx/trade-memory/event/route.ts` |
| 747 | `/api/sgtx/trade-memory/events` | `src/app/api/sgtx/trade-memory/events/route.ts` |
| 748 | `/api/sgtx/trade-memory/insight` | `src/app/api/sgtx/trade-memory/insight/route.ts` |
| 749 | `/api/sgtx/trade-memory/insights` | `src/app/api/sgtx/trade-memory/insights/route.ts` |
| 750 | `/api/sgtx/trade-memory/payment-events/:ustn` | `src/app/api/sgtx/trade-memory/payment-events/[ustn]/route.ts` |
| 751 | `/api/sgtx/trade-readiness/missing` | `src/app/api/sgtx/trade-readiness/missing/route.ts` |
| 752 | `/api/sgtx/trade-request/bl-type` | `src/app/api/sgtx/trade-request/bl-type/route.ts` |
| 753 | `/api/sgtx/trade-request/drafts/:id` | `src/app/api/sgtx/trade-request/drafts/[id]/route.ts` |
| 754 | `/api/sgtx/transport/documents/:id/amend` | `src/app/api/sgtx/transport/documents/[id]/amend/route.ts` |
| 755 | `/api/sgtx/transport/documents/:id/cancel` | `src/app/api/sgtx/transport/documents/[id]/cancel/route.ts` |
| 756 | `/api/sgtx/transport/documents/:id/issue` | `src/app/api/sgtx/transport/documents/[id]/issue/route.ts` |
| 757 | `/api/sgtx/transport/documents/:id/release` | `src/app/api/sgtx/transport/documents/[id]/release/route.ts` |
| 758 | `/api/sgtx/transport/documents/:id/surrender` | `src/app/api/sgtx/transport/documents/[id]/surrender/route.ts` |
| 759 | `/api/sgtx/transport/documents/:id/verify` | `src/app/api/sgtx/transport/documents/[id]/verify/route.ts` |
| 760 | `/api/sgtx/transport/documents/by-number/:documentNumber` | `src/app/api/sgtx/transport/documents/by-number/[documentNumber]/route.ts` |
| 761 | `/api/sgtx/transport/documents/graph/:graphId` | `src/app/api/sgtx/transport/documents/graph/[graphId]/route.ts` |
| 762 | `/api/sgtx/transport/documents/leg/:legId` | `src/app/api/sgtx/transport/documents/leg/[legId]/route.ts` |
| 763 | `/api/sgtx/transport/graphs/:id/continuity` | `src/app/api/sgtx/transport/graphs/[id]/continuity/route.ts` |
| 764 | `/api/sgtx/transport/graphs/:id/legs` | `src/app/api/sgtx/transport/graphs/[id]/legs/route.ts` |
| 765 | `/api/sgtx/transport/graphs/:id/progress` | `src/app/api/sgtx/transport/graphs/[id]/progress/route.ts` |
| 766 | `/api/sgtx/transport/graphs/:id/status` | `src/app/api/sgtx/transport/graphs/[id]/status/route.ts` |
| 767 | `/api/sgtx/transport/graphs/:id/totals` | `src/app/api/sgtx/transport/graphs/[id]/totals/route.ts` |
| 768 | `/api/sgtx/transport/graphs/by-ustn/:ustn` | `src/app/api/sgtx/transport/graphs/by-ustn/[ustn]/route.ts` |
| 769 | `/api/sgtx/transport/landed-cost/:id/component` | `src/app/api/sgtx/transport/landed-cost/[id]/component/route.ts` |
| 770 | `/api/sgtx/transport/landed-cost/graph/:graphId` | `src/app/api/sgtx/transport/landed-cost/graph/[graphId]/route.ts` |
| 771 | `/api/sgtx/transport/landed-cost/leg/:legId` | `src/app/api/sgtx/transport/landed-cost/leg/[legId]/route.ts` |
| 772 | `/api/sgtx/transport/legs/:legId/assign-provider` | `src/app/api/sgtx/transport/legs/[legId]/assign-provider/route.ts` |
| 773 | `/api/sgtx/transport/legs/:legId/link-mode-engine` | `src/app/api/sgtx/transport/legs/[legId]/link-mode-engine/route.ts` |
| 774 | `/api/sgtx/transport/legs/:legId/status` | `src/app/api/sgtx/transport/legs/[legId]/status/route.ts` |
| 775 | `/api/sgtx/transport/providers/relationships/:id` | `src/app/api/sgtx/transport/providers/relationships/[id]/route.ts` |
| 776 | `/api/sgtx/transport/providers/relationships/:id/status` | `src/app/api/sgtx/transport/providers/relationships/[id]/status/route.ts` |
| 777 | `/api/sgtx/transport/quotes/:id/cancel` | `src/app/api/sgtx/transport/quotes/[id]/cancel/route.ts` |
| 778 | `/api/sgtx/transport/quotes/:id/expire` | `src/app/api/sgtx/transport/quotes/[id]/expire/route.ts` |
| 779 | `/api/sgtx/transport/quotes/:id/link-validation` | `src/app/api/sgtx/transport/quotes/[id]/link-validation/route.ts` |
| 780 | `/api/sgtx/transport/quotes/:id/select` | `src/app/api/sgtx/transport/quotes/[id]/select/route.ts` |
| 781 | `/api/sgtx/transport/quotes/:id/submit` | `src/app/api/sgtx/transport/quotes/[id]/submit/route.ts` |
| 782 | `/api/sgtx/transport/quotes/by-quote-id/:quoteId` | `src/app/api/sgtx/transport/quotes/by-quote-id/[quoteId]/route.ts` |
| 783 | `/api/sgtx/transport/quotes/graph/:graphId` | `src/app/api/sgtx/transport/quotes/graph/[graphId]/route.ts` |
| 784 | `/api/sgtx/transport/quotes/leg/:legId` | `src/app/api/sgtx/transport/quotes/leg/[legId]/route.ts` |
| 785 | `/api/sgtx/tri/breakdown` | `src/app/api/sgtx/tri/breakdown/route.ts` |
| 786 | `/api/sgtx/tri/dispute/resolve` | `src/app/api/sgtx/tri/dispute/resolve/route.ts` |
| 787 | `/api/sgtx/tri/dispute` | `src/app/api/sgtx/tri/dispute/route.ts` |
| 788 | `/api/sgtx/tri/privileges` | `src/app/api/sgtx/tri/privileges/route.ts` |
| 789 | `/api/sgtx/tri/share` | `src/app/api/sgtx/tri/share/route.ts` |
| 790 | `/api/sgtx/truth-triangulation` | `src/app/api/sgtx/truth-triangulation/route.ts` |
| 791 | `/api/sgtx/ustn/:ustn/tracking` | `src/app/api/sgtx/ustn/[ustn]/tracking/route.ts` |
| 792 | `/api/sgtx/ustn/master-contract` | `src/app/api/sgtx/ustn/master-contract/route.ts` |
| 793 | `/api/sgtx/vessel-tracking/:ustn` | `src/app/api/sgtx/vessel-tracking/[ustn]/route.ts` |
| 794 | `/api/sgtx/vessel-tracking` | `src/app/api/sgtx/vessel-tracking/route.ts` |
| 795 | `/api/v1/broker/services/quote` | `src/app/api/v1/broker/services/quote/route.ts` |
| 796 | `/api/v1/compliance/screen` | `src/app/api/v1/compliance/screen/route.ts` |
| 797 | `/api/v1/contract/sign` | `src/app/api/v1/contract/sign/route.ts` |
| 798 | `/api/v1/customs/declaration` | `src/app/api/v1/customs/declaration/route.ts` |
| 799 | `/api/v1/dispute/expert/invite` | `src/app/api/v1/dispute/expert/invite/route.ts` |
| 800 | `/api/v1/dispute/expert/opinion` | `src/app/api/v1/dispute/expert/opinion/route.ts` |
| 801 | `/api/v1/dispute/fee` | `src/app/api/v1/dispute/fee/route.ts` |
| 802 | `/api/v1/dispute/file` | `src/app/api/v1/dispute/file/route.ts` |
| 803 | `/api/v1/dispute/tri` | `src/app/api/v1/dispute/tri/route.ts` |
| 804 | `/api/v1/distressed/declare` | `src/app/api/v1/distressed/declare/route.ts` |
| 805 | `/api/v1/distressed/insurance/package` | `src/app/api/v1/distressed/insurance/package/route.ts` |
| 806 | `/api/v1/distressed/listing/:id` | `src/app/api/v1/distressed/listing/[id]/route.ts` |
| 807 | `/api/v1/distressed/offer` | `src/app/api/v1/distressed/offer/route.ts` |
| 808 | `/api/v1/distressed/outreach/standard` | `src/app/api/v1/distressed/outreach/standard/route.ts` |
| 809 | `/api/v1/evidence/package` | `src/app/api/v1/evidence/package/route.ts` |
| 810 | `/api/v1/finance/award` | `src/app/api/v1/finance/award/route.ts` |
| 811 | `/api/v1/finance/disburse` | `src/app/api/v1/finance/disburse/route.ts` |
| 812 | `/api/v1/finance/request` | `src/app/api/v1/finance/request/route.ts` |
| 813 | `/api/v1/financing/pre-clearance/:id/accept` | `src/app/api/v1/financing/pre-clearance/[id]/accept/route.ts` |
| 814 | `/api/v1/financing/pre-clearance/:id/respond` | `src/app/api/v1/financing/pre-clearance/[id]/respond/route.ts` |
| 815 | `/api/v1/financing/pre-clearance/:id` | `src/app/api/v1/financing/pre-clearance/[id]/route.ts` |
| 816 | `/api/v1/financing/pre-clearance` | `src/app/api/v1/financing/pre-clearance/route.ts` |
| 817 | `/api/v1/financing/request` | `src/app/api/v1/financing/request/route.ts` |
| 818 | `/api/v1/gnn/trust` | `src/app/api/v1/gnn/trust/route.ts` |
| 819 | `/api/v1/governor/decision` | `src/app/api/v1/governor/decision/route.ts` |
| 820 | `/api/v1/identity/gtid/generate` | `src/app/api/v1/identity/gtid/generate/route.ts` |
| 821 | `/api/v1/identity/ustn/generate` | `src/app/api/v1/identity/ustn/generate/route.ts` |
| 822 | `/api/v1/inbox` | `src/app/api/v1/inbox/route.ts` |
| 823 | `/api/v1/lab/quote` | `src/app/api/v1/lab/quote/route.ts` |
| 824 | `/api/v1/lab/requirements` | `src/app/api/v1/lab/requirements/route.ts` |
| 825 | `/api/v1/lab/results` | `src/app/api/v1/lab/results/route.ts` |
| 826 | `/api/v1/lsp/quote` | `src/app/api/v1/lsp/quote/route.ts` |
| 827 | `/api/v1/packing/:id/lock` | `src/app/api/v1/packing/[id]/lock/route.ts` |
| 828 | `/api/v1/packing/:id/reprint` | `src/app/api/v1/packing/[id]/reprint/route.ts` |
| 829 | `/api/v1/packing/:id/unlock` | `src/app/api/v1/packing/[id]/unlock/route.ts` |
| 830 | `/api/v1/payment/manifest/dispatch` | `src/app/api/v1/payment/manifest/dispatch/route.ts` |
| 831 | `/api/v1/qc/coverage` | `src/app/api/v1/qc/coverage/route.ts` |
| 832 | `/api/v1/qc/quote` | `src/app/api/v1/qc/quote/route.ts` |
| 833 | `/api/v1/qc/requirements` | `src/app/api/v1/qc/requirements/route.ts` |
| 834 | `/api/v1/quote/:id/accept` | `src/app/api/v1/quote/[id]/accept/route.ts` |
| 835 | `/api/v1/quote/submit` | `src/app/api/v1/quote/submit/route.ts` |
| 836 | `/api/v1/release/gate-out` | `src/app/api/v1/release/gate-out/route.ts` |
| 837 | `/api/v1/release/webhook` | `src/app/api/v1/release/webhook/route.ts` |
| 838 | `/api/v1/settlement/approve` | `src/app/api/v1/settlement/approve/route.ts` |
| 839 | `/api/v1/settlement/confirm` | `src/app/api/v1/settlement/confirm/route.ts` |
| 840 | `/api/v1/settlement/instructions` | `src/app/api/v1/settlement/instructions/route.ts` |
| 841 | `/api/v1/settlement/private-proof` | `src/app/api/v1/settlement/private-proof/route.ts` |
| 842 | `/api/v1/settlement/reconciliation` | `src/app/api/v1/settlement/reconciliation/route.ts` |
| 843 | `/api/v1/ship/quote` | `src/app/api/v1/ship/quote/route.ts` |
| 844 | `/api/v1/shipment/milestone` | `src/app/api/v1/shipment/milestone/route.ts` |
| 845 | `/api/v1/signature/qes/request` | `src/app/api/v1/signature/qes/request/route.ts` |
| 846 | `/api/v1/trade/:ustn/command-center` | `src/app/api/v1/trade/[ustn]/command-center/route.ts` |
| 847 | `/api/v1/trade/bulk-edit` | `src/app/api/v1/trade/bulk-edit/route.ts` |
| 848 | `/api/v1/trade/draft/:id` | `src/app/api/v1/trade/draft/[id]/route.ts` |
| 849 | `/api/v1/trade/draft` | `src/app/api/v1/trade/draft/route.ts` |
| 850 | `/api/v1/trade/drafts` | `src/app/api/v1/trade/drafts/route.ts` |
| 851 | `/api/v1/trade/request/submit` | `src/app/api/v1/trade/request/submit/route.ts` |
| 852 | `/api/v1/trust/passport/:gtid` | `src/app/api/v1/trust/passport/[gtid]/route.ts` |
| 853 | `/api/v1/trust/revoke` | `src/app/api/v1/trust/revoke/route.ts` |
| 854 | `/api/v1/trust/share` | `src/app/api/v1/trust/share/route.ts` |
| 855 | `/api/v1/trust/verify/:token` | `src/app/api/v1/trust/verify/[token]/route.ts` |
| 856 | `/api/v1/verification/token` | `src/app/api/v1/verification/token/route.ts` |

## Section 3 — BROKEN-CALL (fetch-context, high-confidence)

These tokens appear in a `fetch(...)`, `axios(...)`, `useSWR(...)`, `apiGet/Post(...)` or similar call context AND have no matching route file. Sorted by called path.

Total: **0**

| # | Called path | Caller file:line (first 3) |
|---|---|---|

### Section 3b — BROKEN-CALL (low-confidence: doc/comment/external/filepath/other)

These tokens appear ONLY in comments, documentation strings, external URLs, file-path references, or unclassified contexts — not in actual fetch call sites. Listed for completeness; most are not real broken calls.

Total: **295**

| # | Called path | Caller file:line (first 1) | Context categories |
|---|---|---|---|
| 1 | `/api/2/search` | src/lib/sgtx/compliance/opensanctions-client.ts:5 | external |
| 2 | `/api/acceptance/iframes/` | src/lib/sgtx/payment/psp-adapters.ts:275 | external |
| 3 | `/api/auth/password-reset` | src/lib/sgtx/addons/pentest.ts:415 | other |
| 4 | `/api/auth/password-reset/route.ts` | src/lib/sgtx/addons/pentest.ts:421 | filepath |
| 5 | `/api/auth/refresh` | src/lib/sgtx/addons/pentest.ts:368 | other |
| 6 | `/api/booking` | src/lib/sgtx/logistics/carrier-apis.ts:8 | external |
| 7 | `/api/generate` | src/lib/sgtx/ai/fallback-chain.ts:114 | external |
| 8 | `/api/get` | src/lib/sgtx/compliance/comtrade-client.ts:14 | external |
| 9 | `/api/inngest/route.ts` | src/middleware.ts:32 | filepath |
| 10 | `/api/pub/clickmap/shiplist` | src/lib/sgtx/shipping/vessel-finder-client.ts:5 | external |
| 11 | `/api/sgtx` | src/lib/sgtx/production-readiness/index.ts:2634 | external,other |
| 12 | `/api/sgtx/` | src/middleware.ts:243 | doc,external,other,prefix-guard |
| 13 | `/api/sgtx/${apiPath}/route.ts` | src/lib/sgtx/completeness-matrix/index.ts:149 | filepath |
| 14 | `/api/sgtx/accounting` | src/lib/sgtx/production-readiness/index.ts:4330 | other |
| 15 | `/api/sgtx/activation` | src/lib/sgtx/production-readiness/index.ts:4340 | other |
| 16 | `/api/sgtx/admin` | src/lib/sgtx/completeness-matrix/index.ts:236 | external |
| 17 | `/api/sgtx/admin/` | src/lib/sgtx/reference/consolidated-reference.ts:140 | external,other |
| 18 | `/api/sgtx/admin/config/` | src/lib/sgtx/landing/developer-reference.ts:49 | other |
| 19 | `/api/sgtx/admin/tenant/` | src/lib/sgtx/landing/developer-reference.ts:49 | doc |
| 20 | `/api/sgtx/agmarket/` | src/lib/sgtx/landing/developer-reference.ts:50 | doc |
| 21 | `/api/sgtx/agri-forecast/` | src/lib/sgtx/landing/developer-reference.ts:50 | other |
| 22 | `/api/sgtx/ai/hs-code` | src/middleware.ts:59 | other |
| 23 | `/api/sgtx/air-cargo/` | src/components/sgtx/AirCargoScreen.tsx:24 | doc |
| 24 | `/api/sgtx/air/` | src/components/sgtx/AirCargoScreen.tsx:15 | doc,other |
| 25 | `/api/sgtx/air/bookings/` | src/middleware.ts:477 | other |
| 26 | `/api/sgtx/air/customs/` | src/middleware.ts:494 | other |
| 27 | `/api/sgtx/air/flights/` | src/middleware.ts:484 | other |
| 28 | `/api/sgtx/air/hawb.` | src/components/sgtx/AirCargoScreen.tsx:1054 | doc |
| 29 | `/api/sgtx/air/one-record/` | src/middleware.ts:503 | other |
| 30 | `/api/sgtx/air/shipments/` | src/middleware.ts:475 | other |
| 31 | `/api/sgtx/alerts` | src/lib/sgtx/production-readiness/index.ts:4339 | other |
| 32 | `/api/sgtx/anonymous-trade/` | src/middleware.ts:967 | other,prefix-guard |
| 33 | `/api/sgtx/anonymous-trade/declassify/` | src/middleware.ts:969 | other |
| 34 | `/api/sgtx/back-to-back-lc/` | src/lib/sgtx/landing/developer-reference.ts:45 | doc |
| 35 | `/api/sgtx/bank-mandate/agreement/` | src/middleware.ts:1091 | other |
| 36 | `/api/sgtx/bank-mandate/registry.` | src/app/money/page.tsx:1191 | other |
| 37 | `/api/sgtx/bank-mandate/registry/` | src/middleware.ts:1086 | other |
| 38 | `/api/sgtx/bonds/` | src/middleware.ts:1718 | doc |
| 39 | `/api/sgtx/brain/portal-intelligence/route.ts` | src/lib/sgtx/ai/portal-intelligence.ts:38 | filepath |
| 40 | `/api/sgtx/broker-liability/` | src/lib/sgtx/broker-liability/index.ts:8 | doc |
| 41 | `/api/sgtx/cargo-insurance/` | src/lib/sgtx/landing/developer-reference.ts:45 | doc |
| 42 | `/api/sgtx/catalog` | src/lib/sgtx/production-readiness/index.ts:4336 | other |
| 43 | `/api/sgtx/certificates/public/` | src/middleware.ts:1681 | doc,prefix-guard |
| 44 | `/api/sgtx/claims` | src/lib/sgtx/production-readiness/index.ts:4335 | other |
| 45 | `/api/sgtx/classification` | src/lib/sgtx/production-readiness/index.ts:4319 | other |
| 46 | `/api/sgtx/clearance` | src/app/operations/page.tsx:4905 | doc |
| 47 | `/api/sgtx/clearance/` | src/components/portals/PortalContent.tsx:8924 | doc |
| 48 | `/api/sgtx/closure` | src/lib/sgtx/production-readiness/index.ts:4334 | other |
| 49 | `/api/sgtx/cold-chain/` | src/lib/sgtx/landing/developer-reference.ts:46 | doc |
| 50 | `/api/sgtx/completion/claims/` | src/middleware.ts:688 | other |
| 51 | `/api/sgtx/completion/claims/by-claim-id/` | src/middleware.ts:689 | other |
| 52 | `/api/sgtx/completion/claims/by-ustn/` | src/middleware.ts:698 | other |
| 53 | `/api/sgtx/completion/deliveries/` | src/middleware.ts:679 | other |
| 54 | `/api/sgtx/completion/deliveries/by-ustn/` | src/middleware.ts:684 | other |
| 55 | `/api/sgtx/completion/evidence-packages/` | src/middleware.ts:726 | other |
| 56 | `/api/sgtx/completion/evidence-packages/by-package-id/` | src/middleware.ts:727 | other |
| 57 | `/api/sgtx/completion/evidence-packages/by-ustn/` | src/middleware.ts:728 | other |
| 58 | `/api/sgtx/completion/post-clearance/` | src/middleware.ts:714 | other |
| 59 | `/api/sgtx/completion/post-clearance/by-ustn/` | src/middleware.ts:721 | other |
| 60 | `/api/sgtx/completion/returns/` | src/middleware.ts:702 | other |
| 61 | `/api/sgtx/completion/returns/by-return-id/` | src/middleware.ts:703 | other |
| 62 | `/api/sgtx/completion/returns/parent-child-map/` | src/middleware.ts:710 | other |
| 63 | `/api/sgtx/completion/returns/parent/` | src/middleware.ts:709 | other |
| 64 | `/api/sgtx/compliance-calendar/` | src/lib/sgtx/landing/developer-reference.ts:46 | other |
| 65 | `/api/sgtx/constitutional-policies/` | src/middleware.ts:986 | doc,other,prefix-guard |
| 66 | `/api/sgtx/constitutional-policies/proposal/` | src/middleware.ts:990 | other |
| 67 | `/api/sgtx/constitutional/bank-gateway/` | src/middleware.ts:928 | other |
| 68 | `/api/sgtx/constitutional/events/` | src/middleware.ts:887 | other |
| 69 | `/api/sgtx/constitutional/exceptions/` | src/middleware.ts:898 | other |
| 70 | `/api/sgtx/constitutional/obligations/` | src/middleware.ts:921 | other |
| 71 | `/api/sgtx/constitutional/recovery-vault/` | src/middleware.ts:905 | other |
| 72 | `/api/sgtx/constitutional/settlement/legs/` | src/middleware.ts:894 | other |
| 73 | `/api/sgtx/constitutional/settlement/submit/` | src/middleware.ts:892 | other |
| 74 | `/api/sgtx/containers/` | src/components/sgtx/LotManagementPanel.tsx:14 | doc |
| 75 | `/api/sgtx/contract` | src/lib/sgtx/reference/consolidated-reference.ts:134 | other |
| 76 | `/api/sgtx/contract/multi-shipment/create.` | src/lib/sgtx/governor/gates-multi-shipment.ts:167 | other |
| 77 | `/api/sgtx/corridor` | src/middleware.ts:56 | doc,other |
| 78 | `/api/sgtx/country-readiness` | src/lib/sgtx/production-readiness/index.ts:4337 | other |
| 79 | `/api/sgtx/currency-risk/` | src/lib/sgtx/landing/developer-reference.ts:50 | doc |
| 80 | `/api/sgtx/customer-care/session/` | src/middleware.ts:425 | other |
| 81 | `/api/sgtx/customs` | src/lib/sgtx/production-readiness/index.ts:4322 | other |
| 82 | `/api/sgtx/customs-declaration` | src/app/operations/page.tsx:4905 | doc |
| 83 | `/api/sgtx/customs-gateway/` | src/lib/sgtx/landing/developer-reference.ts:48 | doc |
| 84 | `/api/sgtx/customs-gateway/declaration/` | src/app/_components/landing/portal-workflow-cbr.tsx:29 | doc |
| 85 | `/api/sgtx/customs/cbam/route.ts` | src/lib/sgtx/documents/carbon-footprint.ts:26 | filepath |
| 86 | `/api/sgtx/deferred-payments/` | src/middleware.ts:1041 | doc,other,prefix-guard |
| 87 | `/api/sgtx/delivery` | src/lib/sgtx/production-readiness/index.ts:4331 | other |
| 88 | `/api/sgtx/demurrage` | src/middleware.ts:64 | other |
| 89 | `/api/sgtx/demurrage/` | src/middleware.ts:1715 | doc,other |
| 90 | `/api/sgtx/disputes/file.` | src/components/portals/PortalContent.tsx:8194 | doc |
| 91 | `/api/sgtx/engines/classification/validate` | src/middleware.ts:1837 | doc |
| 92 | `/api/sgtx/evidence` | src/lib/sgtx/production-readiness/index.ts:4333 | other |
| 93 | `/api/sgtx/evidence-package/` | src/components/sgtx/OneClickCloseUstn.tsx:15 | doc |
| 94 | `/api/sgtx/execution/multimodal/` | src/components/sgtx/transport-screens.tsx:2457 | doc,other |
| 95 | `/api/sgtx/feeling` | src/lib/sgtx/reference/consolidated-reference.ts:134 | other |
| 96 | `/api/sgtx/feelock/` | src/app/money/page.tsx:904 | doc,other,prefix-guard |
| 97 | `/api/sgtx/fees/` | src/app/money/page.tsx:906 | doc,other,prefix-guard |
| 98 | `/api/sgtx/finance/accounting/entries/` | src/middleware.ts:653 | other |
| 99 | `/api/sgtx/finance/cases/` | src/app/money/page.tsx:1695 | doc,other |
| 100 | `/api/sgtx/finance/cases/financier/` | src/app/money/page.tsx:1259 | doc,other |
| 101 | `/api/sgtx/finance/cases/trader/` | src/middleware.ts:600 | other |
| 102 | `/api/sgtx/finance/documentary-match/` | src/middleware.ts:626 | other |
| 103 | `/api/sgtx/finance/documentary-match/by-ustn/` | src/middleware.ts:627 | other |
| 104 | `/api/sgtx/finance/erp-adapters/` | src/middleware.ts:660 | other |
| 105 | `/api/sgtx/finance/erp-adapters/${configurable.id}/test` | src/components/sgtx/finance-screens.tsx:3796 | other |
| 106 | `/api/sgtx/finance/financiers/` | src/app/money/page.tsx:2114 | doc,other |
| 107 | `/api/sgtx/finance/guarantees/` | src/middleware.ts:633 | other |
| 108 | `/api/sgtx/finance/insurance/` | src/middleware.ts:641 | other |
| 109 | `/api/sgtx/finance/lc-lifecycles/` | src/middleware.ts:614 | other |
| 110 | `/api/sgtx/finance/lc-lifecycles/by-lc-number/` | src/middleware.ts:615 | other |
| 111 | `/api/sgtx/finance/payments/` | src/middleware.ts:581 | other |
| 112 | `/api/sgtx/finance/payments/by-payment-id/` | src/middleware.ts:582 | other |
| 113 | `/api/sgtx/finance/payments/by-ustn/` | src/middleware.ts:583 | other |
| 114 | `/api/sgtx/finance/reconciliation/` | src/middleware.ts:669 | other |
| 115 | `/api/sgtx/financing/` | src/lib/sgtx/landing/developer-reference.ts:45 | other |
| 116 | `/api/sgtx/financing/cfr/` | src/lib/sgtx/workflow/financing-preclearance.ts:13 | doc |
| 117 | `/api/sgtx/financing/lc/validate.` | src/components/sgtx/LetterOfCreditPanel.tsx:14 | doc |
| 118 | `/api/sgtx/financing/letter-of-credit.` | src/components/sgtx/LetterOfCreditPanel.tsx:19 | doc |
| 119 | `/api/sgtx/force-majeure/` | src/lib/sgtx/landing/developer-reference.ts:53 | doc |
| 120 | `/api/sgtx/fta/` | src/lib/sgtx/landing/developer-reference.ts:46 | doc |
| 121 | `/api/sgtx/gaps` | src/lib/sgtx/production-readiness/index.ts:4338 | other |
| 122 | `/api/sgtx/gov` | src/lib/sgtx/production-readiness/index.ts:4323 | other |
| 123 | `/api/sgtx/gov-sandbox/` | src/lib/sgtx/landing/developer-reference.ts:48 | other |
| 124 | `/api/sgtx/gov-sandbox/test` | src/middleware.ts:80 | other |
| 125 | `/api/sgtx/government/customs-operations/` | src/components/sgtx/government-screens.tsx:2040 | other |
| 126 | `/api/sgtx/governor/` | src/lib/sgtx/landing/developer-reference.ts:48 | doc |
| 127 | `/api/sgtx/governor/loom/replay.` | src/lib/sgtx/security/index.ts:271 | other |
| 128 | `/api/sgtx/help-center/articles/` | src/middleware.ts:1001 | doc,other |
| 129 | `/api/sgtx/help-center/ticket/` | src/middleware.ts:1003 | doc,other |
| 130 | `/api/sgtx/identity` | src/lib/sgtx/production-readiness/index.ts:4316 | other |
| 131 | `/api/sgtx/imports/declaration/` | src/lib/sgtx/imports/index.ts:1049 | other |
| 132 | `/api/sgtx/inbox/summary` | src/middleware.ts:180 | other |
| 133 | `/api/sgtx/inspection/` | src/lib/sgtx/landing/developer-reference.ts:46 | doc |
| 134 | `/api/sgtx/integrations/` | src/middleware.ts:1779 | doc,prefix-guard |
| 135 | `/api/sgtx/integrations/alerts/` | src/middleware.ts:788 | other |
| 136 | `/api/sgtx/integrations/alerts/by-alert-id/` | src/middleware.ts:792 | other |
| 137 | `/api/sgtx/integrations/catalog/` | src/middleware.ts:750 | other |
| 138 | `/api/sgtx/integrations/catalog/by-connector-id/` | src/middleware.ts:752 | other |
| 139 | `/api/sgtx/integrations/catalog/by-jurisdiction/` | src/middleware.ts:753 | other |
| 140 | `/api/sgtx/integrations/gaps/` | src/middleware.ts:758 | other |
| 141 | `/api/sgtx/integrations/gaps/by-gap-id/` | src/middleware.ts:763 | other |
| 142 | `/api/sgtx/integrations/trade-lanes/` | src/middleware.ts:781 | other |
| 143 | `/api/sgtx/integrations/trade-lanes/by-lane-id/` | src/middleware.ts:783 | other |
| 144 | `/api/sgtx/invoice` | src/lib/sgtx/reference/consolidated-reference.ts:137 | other |
| 145 | `/api/sgtx/lab-tests/` | src/middleware.ts:1694 | doc |
| 146 | `/api/sgtx/licenses` | src/lib/sgtx/production-readiness/index.ts:4320 | other |
| 147 | `/api/sgtx/lots/` | src/components/sgtx/LotManagementPanel.tsx:17 | doc |
| 148 | `/api/sgtx/milestone-payments/` | src/app/trades/[ustn]/page.tsx:722 | doc,other,prefix-guard |
| 149 | `/api/sgtx/negotiation/` | src/components/portals/PortalContent.tsx:10595 | doc |
| 150 | `/api/sgtx/notifications/` | src/middleware.ts:953 | other,prefix-guard |
| 151 | `/api/sgtx/onboarding/` | src/lib/sgtx/landing/developer-reference.ts:51 | doc |
| 152 | `/api/sgtx/onboarding/route.ts` | src/lib/sgtx/identity/gtid.ts:88 | filepath |
| 153 | `/api/sgtx/openapi/route.ts` | src/lib/sgtx/completeness-matrix/index.ts:157 | filepath |
| 154 | `/api/sgtx/operations/` | src/lib/sgtx/reference/consolidated-reference.ts:136 | other |
| 155 | `/api/sgtx/orders/purchase-order/` | src/components/portals/PortalContent.tsx:10596 | doc |
| 156 | `/api/sgtx/orders/sales-order/` | src/components/portals/PortalContent.tsx:10597 | doc |
| 157 | `/api/sgtx/packing` | src/lib/sgtx/production-readiness/index.ts:4326 | other |
| 158 | `/api/sgtx/payment` | src/lib/sgtx/reference/consolidated-reference.ts:137 | other |
| 159 | `/api/sgtx/payment-guarantee/` | src/lib/sgtx/landing/developer-reference.ts:53 | other |
| 160 | `/api/sgtx/payment-manifest/` | src/app/money/page.tsx:905 | doc,other,prefix-guard |
| 161 | `/api/sgtx/payment/` | src/app/money/page.tsx:907 | doc,other,prefix-guard |
| 162 | `/api/sgtx/payment/deferred-expiry/cron.` | src/lib/sgtx/payment/deferred.ts:127 | doc |
| 163 | `/api/sgtx/payment/psp/` | src/lib/sgtx/security/index.ts:326 | other |
| 164 | `/api/sgtx/payment/sla/` | src/app/trades/[ustn]/page.tsx:724 | doc,other,prefix-guard |
| 165 | `/api/sgtx/payments` | src/lib/sgtx/production-readiness/index.ts:4327 | other |
| 166 | `/api/sgtx/payments/country` | src/middleware.ts:135 | other |
| 167 | `/api/sgtx/payments/country/` | src/middleware.ts:1961 | doc,other |
| 168 | `/api/sgtx/payments/finance-checklist` | src/middleware.ts:136 | other |
| 169 | `/api/sgtx/payments/finance-checklist/` | src/middleware.ts:1961 | doc,other |
| 170 | `/api/sgtx/platform/break-glass/` | src/lib/sgtx/platform/break-glass.ts:2 | doc |
| 171 | `/api/sgtx/port` | src/middleware.ts:55 | doc,other |
| 172 | `/api/sgtx/portal-registration/` | src/components/sgtx/PortalRegistrationQueue.tsx:18 | doc |
| 173 | `/api/sgtx/portal-registration/${encodeURIComponent(id)}/` | src/components/sgtx/PortalRegistrationQueue.tsx:286 | other |
| 174 | `/api/sgtx/post-clearance` | src/lib/sgtx/production-readiness/index.ts:4332 | other |
| 175 | `/api/sgtx/proforma/` | src/components/portals/PortalContent.tsx:10598 | doc |
| 176 | `/api/sgtx/providers/list.` | src/components/portals/PortalContent.tsx:1575 | doc |
| 177 | `/api/sgtx/qc-hold-payments/` | src/middleware.ts:1046 | other,prefix-guard |
| 178 | `/api/sgtx/qc-inspections/` | src/lib/sgtx/qc/conditional-qc.ts:397 | other |
| 179 | `/api/sgtx/quotations/` | src/middleware.ts:1100 | doc,other,prefix-guard |
| 180 | `/api/sgtx/quote/accept.` | src/components/sgtx/BuyerNegotiationPanel.tsx:16 | doc |
| 181 | `/api/sgtx/quote/counter.` | src/components/sgtx/BuyerNegotiationPanel.tsx:18 | doc |
| 182 | `/api/sgtx/quote/extension.` | src/components/sgtx/BuyerNegotiationPanel.tsx:20 | doc |
| 183 | `/api/sgtx/rail/` | src/components/sgtx/RailScreen.tsx:18 | doc |
| 184 | `/api/sgtx/readiness/` | src/middleware.ts:1807 | doc,prefix-guard |
| 185 | `/api/sgtx/readiness/cron/route.ts` | src/lib/sgtx/ai/portal-intelligence.ts:36 | filepath |
| 186 | `/api/sgtx/readiness/e2e/` | src/middleware.ts:856 | other |
| 187 | `/api/sgtx/readiness/e2e/by-ustn/` | src/middleware.ts:857 | other |
| 188 | `/api/sgtx/readiness/report/` | src/middleware.ts:869 | other |
| 189 | `/api/sgtx/reconciliation` | src/lib/sgtx/production-readiness/index.ts:4329 | other |
| 190 | `/api/sgtx/regulatory` | src/lib/sgtx/production-readiness/index.ts:4318 | other |
| 191 | `/api/sgtx/regulatory-snapshot.` | src/components/portals/PortalContent.tsx:11243 | doc |
| 192 | `/api/sgtx/regulatory-snapshot/` | src/components/portals/PortalContent.tsx:10599 | doc |
| 193 | `/api/sgtx/regulatory/` | src/middleware.ts:1793 | doc,prefix-guard |
| 194 | `/api/sgtx/regulatory/activation/` | src/middleware.ts:803 | other |
| 195 | `/api/sgtx/regulatory/activation/by-country/` | src/middleware.ts:804 | other |
| 196 | `/api/sgtx/regulatory/changes/` | src/middleware.ts:815 | other |
| 197 | `/api/sgtx/regulatory/changes/by-change-id/` | src/middleware.ts:816 | other |
| 198 | `/api/sgtx/regulatory/classification/rules${qs}` | src/components/sgtx/regulatory-screens.tsx:520 | other |
| 199 | `/api/sgtx/regulatory/impact/` | src/middleware.ts:823 | other |
| 200 | `/api/sgtx/regulatory/origin/rules${qs}` | src/components/sgtx/regulatory-screens.tsx:818 | other |
| 201 | `/api/sgtx/regulatory/pipeline/` | src/middleware.ts:828 | other |
| 202 | `/api/sgtx/regulatory/snapshots/` | src/middleware.ts:840 | other |
| 203 | `/api/sgtx/regulatory/tariff/rules${qs}` | src/components/sgtx/regulatory-screens.tsx:648 | other |
| 204 | `/api/sgtx/release/` | src/lib/sgtx/landing/developer-reference.ts:51 | other |
| 205 | `/api/sgtx/release/authorization/route.ts` | src/lib/sgtx/addons/pentest.ts:309 | filepath |
| 206 | `/api/sgtx/release/crl/verify.` | src/lib/sgtx/security/index.ts:414 | other |
| 207 | `/api/sgtx/reverse-trade/lineage/` | src/app/_components/cinematic/reverse-trade-surface.tsx:19 | doc,other |
| 208 | `/api/sgtx/road/borders/` | src/middleware.ts:453 | other |
| 209 | `/api/sgtx/road/corridors/` | src/middleware.ts:447 | other |
| 210 | `/api/sgtx/road/customs/operations/` | src/middleware.ts:466 | other |
| 211 | `/api/sgtx/road/seals/` | src/middleware.ts:459 | other |
| 212 | `/api/sgtx/road/tir/` | src/middleware.ts:469 | other |
| 213 | `/api/sgtx/roro/` | src/components/sgtx/RoRoScreen.tsx:25 | doc,other |
| 214 | `/api/sgtx/sar/` | src/middleware.ts:393 | doc,other,prefix-guard |
| 215 | `/api/sgtx/security/` | src/lib/sgtx/landing/developer-reference.ts:53 | doc |
| 216 | `/api/sgtx/settlement` | src/lib/sgtx/reference/consolidated-reference.ts:137 | other |
| 217 | `/api/sgtx/settlement/` | src/lib/sgtx/landing/developer-reference.ts:44 | other |
| 218 | `/api/sgtx/ship-quote/request.` | src/components/sgtx/provider-screens.tsx:807 | other |
| 219 | `/api/sgtx/shippers-declaration/` | src/lib/sgtx/landing/developer-reference.ts:53 | doc |
| 220 | `/api/sgtx/shipping-lines` | src/middleware.ts:44 | doc,other |
| 221 | `/api/sgtx/shipping-schedules/search/route.ts` | src/app/operations/page.tsx:4641 | filepath |
| 222 | `/api/sgtx/shipping/unlocode/sync.` | src/lib/sgtx/brain-os/scheduler/free-integrations-sync.ts:165 | doc |
| 223 | `/api/sgtx/special-rate-manager/` | src/middleware.ts:977 | other,prefix-guard |
| 224 | `/api/sgtx/task-center/` | src/middleware.ts:958 | other,prefix-guard |
| 225 | `/api/sgtx/tcn/` | src/components/sgtx/roro-screens.tsx:15 | doc |
| 226 | `/api/sgtx/tcn/corridor/` | src/middleware.ts:58 | other,prefix-guard |
| 227 | `/api/sgtx/tenant` | src/lib/sgtx/reference/consolidated-reference.ts:140 | doc |
| 228 | `/api/sgtx/terminal/` | src/lib/sgtx/landing/developer-reference.ts:47 | doc |
| 229 | `/api/sgtx/trade-cost/landed.` | src/components/sgtx/TradeCostCalculator.tsx:22 | doc |
| 230 | `/api/sgtx/trade-memory/payment-events/` | src/middleware.ts:1069 | other |
| 231 | `/api/sgtx/trade-readiness` | src/middleware.ts:181 | other |
| 232 | `/api/sgtx/trade-request.` | src/lib/sgtx/tcn/index.ts:41 | doc |
| 233 | `/api/sgtx/trade-request/drafts/` | src/lib/sgtx/ria/index.ts:631 | doc |
| 234 | `/api/sgtx/trade-request/priority-profile.` | src/components/portals/PortalContent.tsx:3399 | other |
| 235 | `/api/sgtx/trade-request/route.ts` | src/app/_components/landing/portal-workflow-buyer.tsx:69 | filepath |
| 236 | `/api/sgtx/trades` | src/lib/sgtx/production-readiness/index.ts:4317 | other |
| 237 | `/api/sgtx/trades/` | src/lib/sgtx/addons/pentest.ts:237 | external,other |
| 238 | `/api/sgtx/trades/abc123` | src/lib/sgtx/addons/pentest.ts:239 | other |
| 239 | `/api/sgtx/transport` | src/lib/sgtx/production-readiness/index.ts:4324 | other |
| 240 | `/api/sgtx/transport/` | src/middleware.ts:1727 | doc,prefix-guard |
| 241 | `/api/sgtx/transport/documents/` | src/middleware.ts:553 | other |
| 242 | `/api/sgtx/transport/documents/by-number/` | src/middleware.ts:554 | other |
| 243 | `/api/sgtx/transport/documents/graph/` | src/middleware.ts:561 | other |
| 244 | `/api/sgtx/transport/documents/leg/` | src/middleware.ts:562 | other |
| 245 | `/api/sgtx/transport/graphs/` | src/middleware.ts:512 | other |
| 246 | `/api/sgtx/transport/graphs/by-ustn/` | src/middleware.ts:518 | other |
| 247 | `/api/sgtx/transport/landed-cost/` | src/middleware.ts:546 | other |
| 248 | `/api/sgtx/transport/landed-cost/graph/` | src/middleware.ts:548 | other |
| 249 | `/api/sgtx/transport/landed-cost/leg/` | src/middleware.ts:549 | other |
| 250 | `/api/sgtx/transport/legs/` | src/middleware.ts:519 | other |
| 251 | `/api/sgtx/transport/providers/relationships/` | src/middleware.ts:526 | other |
| 252 | `/api/sgtx/transport/quotes/` | src/middleware.ts:534 | other |
| 253 | `/api/sgtx/transport/quotes/by-quote-id/` | src/middleware.ts:535 | other |
| 254 | `/api/sgtx/transport/quotes/graph/` | src/middleware.ts:542 | other |
| 255 | `/api/sgtx/transport/quotes/leg/` | src/middleware.ts:543 | other |
| 256 | `/api/sgtx/trust-passport` | src/lib/sgtx/reference/consolidated-reference.ts:138 | other |
| 257 | `/api/sgtx/trust-passport/public-key.` | src/lib/sgtx/settlement/index.ts:57 | doc |
| 258 | `/api/sgtx/ustn-close.` | src/components/sgtx/OneClickCloseUstn.tsx:98 | doc |
| 259 | `/api/sgtx/ustn-close/` | src/components/sgtx/OneClickCloseUstn.tsx:17 | doc,other |
| 260 | `/api/sgtx/ustn/` | src/lib/sgtx/landing/developer-reference.ts:48 | doc |
| 261 | `/api/sgtx/ustn/master-contract.` | src/lib/sgtx/ustn/index.ts:487 | doc |
| 262 | `/api/sgtx/ustn/resolve/route.ts` | src/lib/sgtx/addons/pentest.ts:325 | filepath |
| 263 | `/api/sgtx/valuation/` | src/lib/sgtx/landing/developer-reference.ts:46 | doc |
| 264 | `/api/sgtx/voice/` | src/middleware.ts:1857 | doc,other,prefix-guard |
| 265 | `/api/sgtx/voice/execute.` | src/app/operations/page.tsx:2533 | doc |
| 266 | `/api/sgtx/worldwide-routes/` | src/components/sgtx/WorldwideRoutesDashboard.tsx:474 | doc |
| 267 | `/api/sgtx/zk/reserve-proof.` | src/app/money/page.tsx:1437 | doc |
| 268 | `/api/status/declaration` | src/lib/sgtx/customs-gateway/adapters/south-korea-adapter.ts:347 | doc |
| 269 | `/api/submit` | src/lib/sgtx/sar/fiu-filing.ts:166 | external |
| 270 | `/api/v1` | src/lib/sgtx/all-world-adapters/registry.ts:135 | external |
| 271 | `/api/v1/` | src/middleware.ts:314 | doc |
| 272 | `/api/v1/auth/demo-login.` | src/app/_components/landing/portal-quick-action.ts:13 | doc |
| 273 | `/api/v1/auth/demo-login/route.ts` | src/lib/cockpit/demo-session.ts:39 | filepath |
| 274 | `/api/v1/auth/demo-login/route.ts.` | src/middleware.ts:1521 | external |
| 275 | `/api/v1/auth/sso/` | src/middleware.ts:1602 | other |
| 276 | `/api/v1/certificates/` | src/lib/sgtx/compliance/eco.ts:26 | doc,external |
| 277 | `/api/v1/certificates/${encodeURIComponent(cn)}` | src/lib/sgtx/compliance/eco.ts:343 | external |
| 278 | `/api/v1/certificates/${encodeURIComponent(cn)}.` | src/lib/sgtx/compliance/eco.ts:336 | external |
| 279 | `/api/v1/chat/completions` | src/lib/sgtx/ai/multi-provider.ts:209 | external |
| 280 | `/api/v1/documents/${blDoc.id}` | src/lib/sgtx/ustn/index.ts:146 | external |
| 281 | `/api/v1/lei-records` | src/lib/sgtx/onboarding/open-registry.ts:3 | external |
| 282 | `/api/v1/measures` | src/lib/sgtx/customs-gateway/adapters/eu-gateway/index.ts:207 | external |
| 283 | `/api/v1/onboarding` | src/middleware.ts:237 | other |
| 284 | `/api/v1/onboarding/` | src/lib/sgtx/identity/kyb-tiers.ts:22 | doc |
| 285 | `/api/v1/phytos/` | src/lib/sgtx/compliance/ephyto.ts:22 | doc,external |
| 286 | `/api/v1/phytos/${encodeURIComponent(cn)}` | src/lib/sgtx/compliance/ephyto.ts:303 | external |
| 287 | `/api/v1/phytos/${encodeURIComponent(cn)}.` | src/lib/sgtx/compliance/ephyto.ts:295 | external |
| 288 | `/api/v1/shipment/${trade.ustn}/pdf` | src/lib/sgtx/ustn/index.ts:307 | external |
| 289 | `/api/v1/submit` | src/lib/sgtx/sar/fiu-filing.ts:134 | external |
| 290 | `/api/v1/validate` | src/lib/sgtx/customs-gateway/adapters/eu-gateway/index.ts:137 | external |
| 291 | `/api/v2/declaration` | src/lib/sgtx/government/index.ts:95 | doc,other |
| 292 | `/api/v2/declaration/` | src/lib/sgtx/government/index.ts:317 | other |
| 293 | `/api/v2/doc/doc` | src/lib/sgtx/compliance/gdelt-client.ts:5 | external |
| 294 | `/api/v3` | src/lib/sgtx/gov-sandbox/index.ts:80 | external |
| 295 | `/api/v3/integrations/envelope-egypt-aci/` | src/lib/sgtx/government/index.ts:171 | doc,external,other |

### Section 3c — Prefix-guard references to non-existent parent routes

These tokens appear only in `pathname.startsWith(...)` / `pathname.includes(...)` style guards (typically in `src/middleware.ts`) and reference a path that has no `route.ts` (only sub-route folders). This is the standard Next.js middleware pattern (intentional) and is NOT a defect — listed here for transparency.

Total: **16**

| # | Guarded prefix | Caller file:line (first 2) |
|---|---|---|
| 1 | `/api/sgtx/all-world-adapters/` | src/middleware.ts:1846 |
| 2 | `/api/sgtx/bank-mandate/` | src/middleware.ts:1925 |
| 3 | `/api/sgtx/completion/` | src/middleware.ts:1766 |
| 4 | `/api/sgtx/constitutional/` | src/middleware.ts:1822 |
| 5 | `/api/sgtx/corridor/` | src/middleware.ts:1676 |
| 6 | `/api/sgtx/customer-care/` | src/middleware.ts:1858 |
| 7 | `/api/sgtx/data-localization/` | src/middleware.ts:1910 |
| 8 | `/api/sgtx/engines/` | src/middleware.ts:1839 |
| 9 | `/api/sgtx/finance/` | src/middleware.ts:1741 |
| 10 | `/api/sgtx/focus-mode/` | src/middleware.ts:1875 |
| 11 | `/api/sgtx/help-center/` | src/middleware.ts:1876 |
| 12 | `/api/sgtx/mobile/` | src/middleware.ts:1859 |
| 13 | `/api/sgtx/mutual-ustn/` | src/middleware.ts:1848 |
| 14 | `/api/sgtx/port/` | src/middleware.ts:1677 |
| 15 | `/api/sgtx/signature-legality/` | src/middleware.ts:1909 |
| 16 | `/api/sgtx/sovereign-nodes/` | src/middleware.ts:1847 |

## Section 4 — Sample of 30 WIRED routes with caller evidence

| # | Route public path | Route file | First caller location(s) |
|---|---|---|---|
| 1 | `/api/inngest` | `src/app/api/inngest/route.ts` | src/middleware.ts:33 |
| 2 | `/api/openapi.json` | `src/app/api/openapi.json/route.ts` | src/lib/openapi-spec.ts:2 |
| 3 | `/api/sgtx/address/autocomplete` | `src/app/api/sgtx/address/autocomplete/route.ts` | src/middleware.ts:47; src/components/sgtx/AddressAutocomplete.tsx:6 |
| 4 | `/api/sgtx/admin/config-history` | `src/app/api/sgtx/admin/config-history/route.ts` | src/app/admin/page.tsx:1320 |
| 5 | `/api/sgtx/ai/alt-ports` | `src/app/api/sgtx/ai/alt-ports/route.ts` | src/components/portals/PortalContent.tsx:4521 |
| 6 | `/api/sgtx/air/acceptance` | `src/app/api/sgtx/air/acceptance/route.ts` | src/middleware.ts:485 |
| 7 | `/api/sgtx/air-cargo/:id/chargeable-weight` | `src/app/api/sgtx/air-cargo/[id]/chargeable-weight/route.ts` | src/components/sgtx/AirCargoScreen.tsx:861; src/components/sgtx/AirCargoScreen.tsx:862 |
| 8 | `/api/sgtx/all-world-adapters/configure` | `src/app/api/sgtx/all-world-adapters/configure/route.ts` | src/middleware.ts:305 |
| 9 | `/api/sgtx/anonymous-trade/:ustn` | `src/app/api/sgtx/anonymous-trade/[ustn]/route.ts` | src/middleware.ts:968; src/app/operations/page.tsx:3797 |
| 10 | `/api/sgtx/audit/invitations` | `src/app/api/sgtx/audit/invitations/route.ts` | src/app/operations/page.tsx:7141; src/app/operations/page.tsx:7210 |
| 11 | `/api/sgtx/back-to-back-lc/list` | `src/app/api/sgtx/back-to-back-lc/list/route.ts` | src/middleware.ts:101; src/components/sgtx/AddOnsHubScreen.tsx:786 |
| 12 | `/api/sgtx/bank-mandate/agreement` | `src/app/api/sgtx/bank-mandate/agreement/route.ts` | src/middleware.ts:1090 |
| 13 | `/api/sgtx/banks` | `src/app/api/sgtx/banks/route.ts` | src/middleware.ts:46; src/components/sgtx/OnboardingWizard.tsx:287 |
| 14 | `/api/sgtx/barcodes/generate` | `src/app/api/sgtx/barcodes/generate/route.ts` | src/lib/sgtx/documents/packing-list.ts:68 |
| 15 | `/api/sgtx/bonds/:id` | `src/app/api/sgtx/bonds/[id]/route.ts` | src/middleware.ts:110; src/lib/sgtx/force-majeure/index.ts:39 |
| 16 | `/api/sgtx/brain/intelligence` | `src/app/api/sgtx/brain/intelligence/route.ts` | src/lib/openapi-spec.ts:50 |
| 17 | `/api/sgtx/broker-liability/list` | `src/app/api/sgtx/broker-liability/list/route.ts` | src/middleware.ts:112; src/components/sgtx/AddOnsHubScreen.tsx:551 |
| 18 | `/api/sgtx/buyer-submission` | `src/app/api/sgtx/buyer-submission/route.ts` | src/components/portals/PortalContent.tsx:6574 |
| 19 | `/api/sgtx/cargo-insurance/policies` | `src/app/api/sgtx/cargo-insurance/policies/route.ts` | src/middleware.ts:97; src/components/sgtx/AddOnsHubScreen.tsx:744 |
| 20 | `/api/sgtx/causal/analyze` | `src/app/api/sgtx/causal/analyze/route.ts` | src/components/sgtx/admin-screens.tsx:1013 |
| 21 | `/api/sgtx/certificates/:id` | `src/app/api/sgtx/certificates/[id]/route.ts` | src/components/sgtx/CertificateOfOriginPanel.tsx:17; src/components/sgtx/CertificateOfOriginPanel.tsx:179 |
| 22 | `/api/sgtx/chat/:chatId/archive` | `src/app/api/sgtx/chat/[chatId]/archive/route.ts` | src/components/sgtx/common-components.tsx:1643 |
| 23 | `/api/sgtx/clearance/approve` | `src/app/api/sgtx/clearance/approve/route.ts` | src/components/portals/PortalContent.tsx:8965 |
| 24 | `/api/sgtx/cold-chain/anomalies` | `src/app/api/sgtx/cold-chain/anomalies/route.ts` | src/middleware.ts:123; src/components/sgtx/AddOnsHubScreen.tsx:594 |
| 25 | `/api/sgtx/competitor-benchmark` | `src/app/api/sgtx/competitor-benchmark/route.ts` | src/components/sgtx/LifecycleScreens.tsx:189; src/components/sgtx/CompetitorBenchmark.tsx:11 |
| 26 | `/api/sgtx/completion/claims/:id/escalate` | `src/app/api/sgtx/completion/claims/[id]/escalate/route.ts` | src/components/sgtx/completion-screens.tsx:2136 |
| 27 | `/api/sgtx/compliance/certificates` | `src/app/api/sgtx/compliance/certificates/route.ts` | src/components/sgtx/compliance-screens.tsx:944 |
| 28 | `/api/sgtx/compliance-calendar/complete` | `src/app/api/sgtx/compliance-calendar/complete/route.ts` | src/middleware.ts:93 |
| 29 | `/api/sgtx/constitution` | `src/app/api/sgtx/constitution/route.ts` | src/middleware.ts:325; src/lib/sgtx/constitutional-foundation.ts:11 |
| 30 | `/api/sgtx/constitutional/bank-gateway` | `src/app/api/sgtx/constitutional/bank-gateway/route.ts` | src/middleware.ts:927 |

## Section 5 — Domain grouping (top-2 segments)

| Domain | Route count |
|---|---|
| `sgtx/finance` | 85 |
| `sgtx/compliance` | 65 |
| `sgtx/completion` | 56 |
| `sgtx/regulatory` | 56 |
| `sgtx/transport` | 56 |
| `sgtx/government` | 53 |
| `sgtx/customs-gateway` | 51 |
| `sgtx/payment` | 50 |
| `sgtx/integrations` | 43 |
| `sgtx/ai` | 37 |
| `sgtx/constitutional` | 34 |
| `sgtx/air` | 30 |
| `sgtx/financing` | 30 |
| `sgtx/execution` | 28 |
| `sgtx/logistics` | 28 |
| `sgtx/road` | 27 |
| `sgtx/tcn` | 25 |
| `sgtx/gov` | 23 |
| `sgtx/readiness` | 21 |
| `sgtx/disputes` | 20 |
| `sgtx/packing` | 20 |
| `sgtx/marketplace` | 19 |
| `sgtx/settlement` | 19 |
| `sgtx/distressed` | 15 |
| `sgtx/governor` | 14 |
| `sgtx/engines` | 13 |
| `sgtx/trade-request` | 13 |
| `sgtx/onboarding` | 12 |
| `sgtx/ustn` | 12 |
| `sgtx/brain-os` | 11 |
| `sgtx/contract` | 11 |
| `sgtx/mobile` | 11 |
| `sgtx/platform` | 11 |
| `sgtx/roro` | 11 |
| `v1/auth` | 11 |
| `sgtx/addons` | 10 |
| `sgtx/bonds` | 10 |
| `sgtx/jurisdiction` | 10 |
| `sgtx/providers` | 10 |
| `sgtx/release` | 10 |
| `sgtx/trade-memory` | 10 |
| `sgtx/air-cargo` | 9 |
| `sgtx/lab-tests` | 9 |
| `sgtx/qc-inspections` | 9 |
| `sgtx/security` | 9 |
| `sgtx/workflow` | 9 |
| `sgtx/admin` | 8 |
| `sgtx/brain` | 8 |
| `sgtx/chat` | 8 |
| `sgtx/control-tower` | 8 |
| `sgtx/dcsa` | 8 |
| `sgtx/documents` | 8 |
| `sgtx/grire` | 8 |
| `sgtx/imports` | 8 |
| `sgtx/rail` | 8 |
| `sgtx/ria` | 8 |
| `sgtx/road-corridor` | 8 |
| `sgtx/seller` | 8 |
| `sgtx/shipping` | 8 |
| `v1/workflow` | 8 |
| `sgtx/bank-mandate` | 7 |
| `sgtx/demurrage` | 7 |
| `sgtx/device` | 7 |
| `sgtx/fees` | 7 |
| `sgtx/monitoring` | 7 |
| `sgtx/sar` | 7 |
| `sgtx/tri` | 7 |
| `sgtx/certificates` | 6 |
| `sgtx/constitutional-policies` | 6 |
| `sgtx/corridor` | 6 |
| `sgtx/gtid` | 6 |
| `sgtx/notifications` | 6 |
| `sgtx/pdpl` | 6 |
| `sgtx/portal-registration` | 6 |
| `sgtx/qes` | 6 |
| `v1/trade` | 6 |
| `sgtx/agmarket` | 5 |
| `sgtx/agri-forecast` | 5 |
| `sgtx/anonymous-trade` | 5 |
| `sgtx/barcodes` | 5 |
| `sgtx/customer-care` | 5 |
| `sgtx/fine-tuning` | 5 |
| `sgtx/help-center` | 5 |
| `sgtx/inbox` | 5 |
| `sgtx/incoterm-engine` | 5 |
| `sgtx/lots` | 5 |
| `sgtx/nowlun` | 5 |
| `sgtx/payment-manifest` | 5 |
| `sgtx/quotations` | 5 |
| `sgtx/quote` | 5 |
| `sgtx/service-capabilities` | 5 |
| `sgtx/shipping-lines` | 5 |
| `sgtx/shipping-schedules` | 5 |
| `sgtx/trust-passport` | 5 |
| `sgtx/voice` | 5 |
| `v1/dispute` | 5 |
| `v1/distressed` | 5 |
| `v1/financing` | 5 |
| `v1/settlement` | 5 |
| `sgtx/broker-liability` | 4 |
| `sgtx/cold-chain` | 4 |
| `sgtx/contracts` | 4 |
| `sgtx/courier` | 4 |
| `sgtx/deferred-payments` | 4 |
| `sgtx/eu-pesticides` | 4 |
| `sgtx/global-market` | 4 |
| `sgtx/orders` | 4 |
| `sgtx/payments` | 4 |
| `sgtx/regional-pesticides` | 4 |
| `sgtx/special-rate-manager` | 4 |
| `sgtx/task-center` | 4 |
| `sgtx/valuation` | 4 |
| `sgtx/worldwide-routes` | 4 |
| `sgtx/zk` | 4 |
| `v1/onboarding` | 4 |
| `v1/release` | 4 |
| `v1/trust` | 4 |
| `sgtx/back-to-back-lc` | 3 |
| `sgtx/cargo-insurance` | 3 |
| `sgtx/clearance` | 3 |
| `sgtx/compliance-calendar` | 3 |
| `sgtx/currency-risk` | 3 |
| `sgtx/digital-twin` | 3 |
| `sgtx/employee` | 3 |
| `sgtx/evidence` | 3 |
| `sgtx/feelock` | 3 |
| `sgtx/focus-mode` | 3 |
| `sgtx/force-majeure` | 3 |
| `sgtx/fta` | 3 |
| `sgtx/gulf-asia-market` | 3 |
| `sgtx/health` | 3 |
| `sgtx/inspection` | 3 |
| `sgtx/kyc` | 3 |
| `sgtx/milestone-payments` | 3 |
| `sgtx/mutual-ustn` | 3 |
| `sgtx/negotiation` | 3 |
| `sgtx/payment-evidence` | 3 |
| `sgtx/payment-guarantee` | 3 |
| `sgtx/pentest` | 3 |
| `sgtx/pesticides` | 3 |
| `sgtx/pqc` | 3 |
| `sgtx/qc-hold-payments` | 3 |
| `sgtx/quote-v2` | 3 |
| `sgtx/reference` | 3 |
| `sgtx/regulatory-snapshot` | 3 |
| `sgtx/reverse-trade` | 3 |
| `sgtx/self-healing` | 3 |
| `sgtx/ship-quote` | 3 |
| `sgtx/shippers-declaration` | 3 |
| `sgtx/signature-legality` | 3 |
| `sgtx/stuck-trade` | 3 |
| `sgtx/tenant` | 3 |
| `sgtx/terminal` | 3 |
| `sgtx/trade-cost` | 3 |
| `sgtx/trade-finance` | 3 |
| `sgtx/trade` | 3 |
| `v1/finance` | 3 |
| `v1/identity` | 3 |
| `v1/lab` | 3 |
| `v1/packing` | 3 |
| `v1/qc` | 3 |
| `v1/ustn` | 3 |
| `sgtx/address` | 2 |
| `sgtx/all-world-adapters` | 2 |
| `sgtx/auth` | 2 |
| `sgtx/contacts` | 2 |
| `sgtx/container-tracking` | 2 |
| `sgtx/customs-declaration` | 2 |
| `sgtx/customs` | 2 |
| `sgtx/dashboard` | 2 |
| `sgtx/data-localization` | 2 |
| `sgtx/demurrage-dispute` | 2 |
| `sgtx/federated` | 2 |
| `sgtx/financial` | 2 |
| `sgtx/gnn` | 2 |
| `sgtx/gov-sandbox` | 2 |
| `sgtx/incidents` | 2 |
| `sgtx/jurisdiction-fabric` | 2 |
| `sgtx/kyb` | 2 |
| `sgtx/lifecycle` | 2 |
| `sgtx/micro-contract` | 2 |
| `sgtx/multisig` | 2 |
| `sgtx/opa` | 2 |
| `sgtx/org-graph` | 2 |
| `sgtx/permit` | 2 |
| `sgtx/ports` | 2 |
| `sgtx/proforma` | 2 |
| `sgtx/reefer-power` | 2 |
| `sgtx/sandbox` | 2 |
| `sgtx/sovereign-nodes` | 2 |
| `sgtx/threats` | 2 |
| `sgtx/trade-events` | 2 |
| `sgtx/ustn-close` | 2 |
| `sgtx/vessel-tracking` | 2 |
| `v1/quote` | 2 |
| `v1/verify` | 2 |
| `inngest-root` | 1 |
| `openapi.json-root` | 1 |
| `api-root` | 1 |
| `sgtx/analytics` | 1 |
| `sgtx/audit` | 1 |
| `sgtx/banks` | 1 |
| `sgtx/buyer-submission` | 1 |
| `sgtx/carbon-footprint` | 1 |
| `sgtx/causal` | 1 |
| `sgtx/codex-pesticides` | 1 |
| `sgtx/competitor-benchmark` | 1 |
| `sgtx/completeness-matrix` | 1 |
| `sgtx/connector-risk` | 1 |
| `sgtx/consolidated` | 1 |
| `sgtx/constitution` | 1 |
| `sgtx/containers` | 1 |
| `sgtx/countries` | 1 |
| `sgtx/criticality` | 1 |
| `sgtx/customs-procedures` | 1 |
| `sgtx/data-residency-engine` | 1 |
| `sgtx/debug-env` | 1 |
| `sgtx/document-consistency` | 1 |
| `sgtx/document-friction-reducer` | 1 |
| `sgtx/dpia` | 1 |
| `sgtx/dwell-time` | 1 |
| `sgtx/eco-packaging` | 1 |
| `sgtx/events` | 1 |
| `sgtx/evidence-package` | 1 |
| `sgtx/feedback` | 1 |
| `sgtx/free-integrations` | 1 |
| `sgtx/fx` | 1 |
| `sgtx/government-gateway` | 1 |
| `sgtx/hs-codes` | 1 |
| `sgtx/identity` | 1 |
| `sgtx/insurance` | 1 |
| `sgtx/invoice` | 1 |
| `sgtx/jurisdictions` | 1 |
| `sgtx/lc-matching` | 1 |
| `sgtx/market` | 1 |
| `sgtx/metrics` | 1 |
| `sgtx/milestone` | 1 |
| `sgtx/milestones` | 1 |
| `sgtx/next-actions` | 1 |
| `sgtx/non-custody-attestation` | 1 |
| `sgtx/openapi` | 1 |
| `sgtx/packing-plan` | 1 |
| `sgtx/performance` | 1 |
| `sgtx/port-pair-reference` | 1 |
| `sgtx/port` | 1 |
| `sgtx/portal-audit` | 1 |
| `sgtx/post-closure-reclaim` | 1 |
| `sgtx/product-profile` | 1 |
| `sgtx/realtime` | 1 |
| `sgtx/reference-data` | 1 |
| `sgtx/regulatory-precheck` | 1 |
| `sgtx/regulatory-simulation` | 1 |
| `sgtx/reinspection` | 1 |
| `sgtx/role-journey` | 1 |
| `sgtx/search` | 1 |
| `sgtx/ship` | 1 |
| `sgtx/single-window` | 1 |
| `sgtx/sla` | 1 |
| `sgtx/smart-inbox` | 1 |
| `sgtx/smart-timeline` | 1 |
| `sgtx/standards-gateway` | 1 |
| `sgtx/status` | 1 |
| `sgtx/tasks` | 1 |
| `sgtx/tenants` | 1 |
| `sgtx/trade-lane-passport` | 1 |
| `sgtx/trade-readiness` | 1 |
| `sgtx/trade-route` | 1 |
| `sgtx/tradetrust` | 1 |
| `sgtx/trust-flywheel` | 1 |
| `sgtx/truth-triangulation` | 1 |
| `v1/blueprint` | 1 |
| `v1/broker` | 1 |
| `v1/compliance` | 1 |
| `v1/constitution` | 1 |
| `v1/contract` | 1 |
| `v1/customs` | 1 |
| `v1/employee` | 1 |
| `v1/evidence` | 1 |
| `v1/gnn` | 1 |
| `v1/governor` | 1 |
| `v1/gtid` | 1 |
| `v1/inbox` | 1 |
| `v1/keys` | 1 |
| `v1/kyb` | 1 |
| `v1/lsp` | 1 |
| `v1/openapi.json` | 1 |
| `v1/payment` | 1 |
| `v1/public-endpoints` | 1 |
| `v1/reference` | 1 |
| `v1/search` | 1 |
| `v1/ship` | 1 |
| `v1/shipment` | 1 |
| `v1/signature` | 1 |
| `v1/status` | 1 |
| `v1/verification` | 1 |

## Appendix A — DYNAMIC-ONLY routes (subset of WIRED)

Routes referenced exclusively via template-literal constructed paths (e.g. `` `/api/sgtx/${x}/activate` ``). No static-literal caller found.

Total: **145**

| # | Public API path | Route file | Sample caller |
|---|---|---|---|
| 1 | `/api/sgtx/air-cargo/:id` | `src/app/api/sgtx/air-cargo/[id]/route.ts` | src/components/sgtx/AirCargoScreen.tsx:418 |
| 2 | `/api/sgtx/air-cargo/:id/chargeable-weight` | `src/app/api/sgtx/air-cargo/[id]/chargeable-weight/route.ts` | src/components/sgtx/AirCargoScreen.tsx:861 |
| 3 | `/api/sgtx/air-cargo/:id/status` | `src/app/api/sgtx/air-cargo/[id]/status/route.ts` | src/components/sgtx/AirCargoScreen.tsx:943 |
| 4 | `/api/sgtx/air-cargo/:id/uld` | `src/app/api/sgtx/air-cargo/[id]/uld/route.ts` | src/components/sgtx/AirCargoScreen.tsx:696 |
| 5 | `/api/sgtx/air-cargo/:id/waybill` | `src/app/api/sgtx/air-cargo/[id]/waybill/route.ts` | src/components/sgtx/AirCargoScreen.tsx:529 |
| 6 | `/api/sgtx/air-cargo/airport` | `src/app/api/sgtx/air-cargo/airport/route.ts` | src/components/sgtx/AirCargoScreen.tsx:418 |
| 7 | `/api/sgtx/air-cargo/flight` | `src/app/api/sgtx/air-cargo/flight/route.ts` | src/components/sgtx/AirCargoScreen.tsx:418 |
| 8 | `/api/sgtx/air-cargo/one-record` | `src/app/api/sgtx/air-cargo/one-record/route.ts` | src/components/sgtx/AirCargoScreen.tsx:418 |
| 9 | `/api/sgtx/certificates/:id/verify` | `src/app/api/sgtx/certificates/[id]/verify/route.ts` | src/components/sgtx/CertificateOfOriginPanel.tsx:349 |
| 10 | `/api/sgtx/chat/:chatId/archive` | `src/app/api/sgtx/chat/[chatId]/archive/route.ts` | src/components/sgtx/common-components.tsx:1643 |
| 11 | `/api/sgtx/chat/:chatId/delete` | `src/app/api/sgtx/chat/[chatId]/delete/route.ts` | src/components/sgtx/common-components.tsx:1652 |
| 12 | `/api/sgtx/chat/:chatId/message` | `src/app/api/sgtx/chat/[chatId]/message/route.ts` | src/components/sgtx/common-components.tsx:1596 |
| 13 | `/api/sgtx/chat/:chatId/restore` | `src/app/api/sgtx/chat/[chatId]/restore/route.ts` | src/components/sgtx/common-components.tsx:1661 |
| 14 | `/api/sgtx/chat/:chatId/summarize` | `src/app/api/sgtx/chat/[chatId]/summarize/route.ts` | src/components/sgtx/common-components.tsx:1624 |
| 15 | `/api/sgtx/clearance/approve` | `src/app/api/sgtx/clearance/approve/route.ts` | src/components/portals/PortalContent.tsx:8965 |
| 16 | `/api/sgtx/clearance/hold` | `src/app/api/sgtx/clearance/hold/route.ts` | src/components/portals/PortalContent.tsx:8965 |
| 17 | `/api/sgtx/clearance/reject` | `src/app/api/sgtx/clearance/reject/route.ts` | src/components/portals/PortalContent.tsx:8965 |
| 18 | `/api/sgtx/completion/claims/:id/escalate` | `src/app/api/sgtx/completion/claims/[id]/escalate/route.ts` | src/components/sgtx/completion-screens.tsx:2136 |
| 19 | `/api/sgtx/completion/claims/:id/review` | `src/app/api/sgtx/completion/claims/[id]/review/route.ts` | src/components/sgtx/completion-screens.tsx:1890 |
| 20 | `/api/sgtx/completion/deliveries/:id/accept` | `src/app/api/sgtx/completion/deliveries/[id]/accept/route.ts` | src/components/sgtx/completion-screens.tsx:1780 |
| 21 | `/api/sgtx/completion/deliveries/:id/partial-accept` | `src/app/api/sgtx/completion/deliveries/[id]/partial-accept/route.ts` | src/components/sgtx/completion-screens.tsx:2062 |
| 22 | `/api/sgtx/completion/deliveries/:id/reject` | `src/app/api/sgtx/completion/deliveries/[id]/reject/route.ts` | src/components/sgtx/completion-screens.tsx:1820 |
| 23 | `/api/sgtx/completion/evidence-packages/:id/compile` | `src/app/api/sgtx/completion/evidence-packages/[id]/compile/route.ts` | src/components/sgtx/completion-screens.tsx:1178 |
| 24 | `/api/sgtx/completion/evidence-packages/:id/seal` | `src/app/api/sgtx/completion/evidence-packages/[id]/seal/route.ts` | src/components/sgtx/completion-screens.tsx:1180 |
| 25 | `/api/sgtx/completion/evidence-packages/:id/verify` | `src/app/api/sgtx/completion/evidence-packages/[id]/verify/route.ts` | src/components/sgtx/completion-screens.tsx:1184 |
| 26 | `/api/sgtx/completion/post-clearance/:id/approve` | `src/app/api/sgtx/completion/post-clearance/[id]/approve/route.ts` | src/components/sgtx/completion-screens.tsx:1948 |
| 27 | `/api/sgtx/completion/post-clearance/:id/mark-paid` | `src/app/api/sgtx/completion/post-clearance/[id]/mark-paid/route.ts` | src/components/sgtx/completion-screens.tsx:1993 |
| 28 | `/api/sgtx/completion/post-clearance/:id/review` | `src/app/api/sgtx/completion/post-clearance/[id]/review/route.ts` | src/components/sgtx/completion-screens.tsx:1944 |
| 29 | `/api/sgtx/completion/returns/:id/complete` | `src/app/api/sgtx/completion/returns/[id]/complete/route.ts` | src/components/sgtx/completion-screens.tsx:1860 |
| 30 | `/api/sgtx/completion/returns/:id/process` | `src/app/api/sgtx/completion/returns/[id]/process/route.ts` | src/components/sgtx/completion-screens.tsx:1856 |
| 31 | `/api/sgtx/completion/returns/:id/receive` | `src/app/api/sgtx/completion/returns/[id]/receive/route.ts` | src/components/sgtx/completion-screens.tsx:1855 |
| 32 | `/api/sgtx/completion/returns/:id/ship` | `src/app/api/sgtx/completion/returns/[id]/ship/route.ts` | src/components/sgtx/completion-screens.tsx:1852 |
| 33 | `/api/sgtx/constitutional-policies/:id/impact` | `src/app/api/sgtx/constitutional-policies/[id]/impact/route.ts` | src/app/admin/page.tsx:314 |
| 34 | `/api/sgtx/constitutional-policies/:id/propose` | `src/app/api/sgtx/constitutional-policies/[id]/propose/route.ts` | src/app/admin/page.tsx:345 |
| 35 | `/api/sgtx/containers/:id/lots` | `src/app/api/sgtx/containers/[id]/lots/route.ts` | src/components/sgtx/LotManagementPanel.tsx:670 |
| 36 | `/api/sgtx/customs-gateway/declaration/:id` | `src/app/api/sgtx/customs-gateway/declaration/[id]/route.ts` | src/app/_components/landing/portal-workflow-cbr.tsx:108 |
| 37 | `/api/sgtx/evidence-package/:ustn` | `src/app/api/sgtx/evidence-package/[ustn]/route.ts` | src/components/sgtx/OneClickCloseUstn.tsx:262 |
| 38 | `/api/sgtx/execution/reefer-telemetry/:shipmentId` | `src/app/api/sgtx/execution/reefer-telemetry/[shipmentId]/route.ts` | src/components/sgtx/ReeferTelemetryPanel.tsx:417 |
| 39 | `/api/sgtx/execution/reefer-telemetry/:shipmentId/excursions` | `src/app/api/sgtx/execution/reefer-telemetry/[shipmentId]/excursions/route.ts` | src/components/sgtx/ReeferTelemetryPanel.tsx:423 |
| 40 | `/api/sgtx/feelock/:ustn` | `src/app/api/sgtx/feelock/[ustn]/route.ts` | src/app/money/page.tsx:938 |
| 41 | `/api/sgtx/fees/:ustn/decision` | `src/app/api/sgtx/fees/[ustn]/decision/route.ts` | src/app/money/page.tsx:960 |
| 42 | `/api/sgtx/finance/accounting/entries/:id/post` | `src/app/api/sgtx/finance/accounting/entries/[id]/post/route.ts` | src/components/sgtx/finance-screens.tsx:2545 |
| 43 | `/api/sgtx/finance/accounting/entries/:id/reverse` | `src/app/api/sgtx/finance/accounting/entries/[id]/reverse/route.ts` | src/components/sgtx/finance-screens.tsx:2545 |
| 44 | `/api/sgtx/finance/cases/:id/accept` | `src/app/api/sgtx/finance/cases/[id]/accept/route.ts` | src/components/sgtx/finance-screens.tsx:1236 |
| 45 | `/api/sgtx/finance/cases/:id/disburse` | `src/app/api/sgtx/finance/cases/[id]/disburse/route.ts` | src/components/sgtx/finance-screens.tsx:1236 |
| 46 | `/api/sgtx/finance/cases/:id/margin-call` | `src/app/api/sgtx/finance/cases/[id]/margin-call/route.ts` | src/app/money/page.tsx:1736 |
| 47 | `/api/sgtx/finance/cases/:id/repay` | `src/app/api/sgtx/finance/cases/[id]/repay/route.ts` | src/components/sgtx/finance-screens.tsx:1236 |
| 48 | `/api/sgtx/finance/cases/:id/settle` | `src/app/api/sgtx/finance/cases/[id]/settle/route.ts` | src/components/sgtx/finance-screens.tsx:1236 |
| 49 | `/api/sgtx/finance/cases/financier/:financierGtid` | `src/app/api/sgtx/finance/cases/financier/[financierGtid]/route.ts` | src/app/money/page.tsx:1274 |
| 50 | `/api/sgtx/finance/cases/trader/:traderGtid` | `src/app/api/sgtx/finance/cases/trader/[traderGtid]/route.ts` | src/components/sgtx/finance-screens.tsx:1236 |
| 51 | `/api/sgtx/finance/documentary-match/:id/ready` | `src/app/api/sgtx/finance/documentary-match/[id]/ready/route.ts` | src/components/sgtx/finance-screens.tsx:1841 |
| 52 | `/api/sgtx/finance/documentary-match/:id/review` | `src/app/api/sgtx/finance/documentary-match/[id]/review/route.ts` | src/components/sgtx/finance-screens.tsx:1841 |
| 53 | `/api/sgtx/finance/documentary-match/:id/waive-discrepancy` | `src/app/api/sgtx/finance/documentary-match/[id]/waive-discrepancy/route.ts` | src/components/sgtx/finance-screens.tsx:1841 |
| 54 | `/api/sgtx/finance/documentary-match/by-ustn/:ustn` | `src/app/api/sgtx/finance/documentary-match/by-ustn/[ustn]/route.ts` | src/components/sgtx/finance-screens.tsx:1841 |
| 55 | `/api/sgtx/finance/erp-adapters/:id/connect` | `src/app/api/sgtx/finance/erp-adapters/[id]/connect/route.ts` | src/components/sgtx/finance-screens.tsx:2852 |
| 56 | `/api/sgtx/finance/erp-adapters/:id/health` | `src/app/api/sgtx/finance/erp-adapters/[id]/health/route.ts` | src/components/sgtx/finance-screens.tsx:2852 |
| 57 | `/api/sgtx/finance/erp-adapters/:id/sync-from` | `src/app/api/sgtx/finance/erp-adapters/[id]/sync-from/route.ts` | src/components/sgtx/finance-screens.tsx:2852 |
| 58 | `/api/sgtx/finance/erp-adapters/:id/sync-to` | `src/app/api/sgtx/finance/erp-adapters/[id]/sync-to/route.ts` | src/components/sgtx/finance-screens.tsx:2852 |
| 59 | `/api/sgtx/finance/financiers/:id/financed-companies` | `src/app/api/sgtx/finance/financiers/[id]/financed-companies/route.ts` | src/app/money/page.tsx:2125 |
| 60 | `/api/sgtx/finance/guarantees/:id/activate` | `src/app/api/sgtx/finance/guarantees/[id]/activate/route.ts` | src/components/sgtx/finance-screens.tsx:2099 |
| 61 | `/api/sgtx/finance/guarantees/:id/call` | `src/app/api/sgtx/finance/guarantees/[id]/call/route.ts` | src/components/sgtx/finance-screens.tsx:2099 |
| 62 | `/api/sgtx/finance/guarantees/:id/cancel` | `src/app/api/sgtx/finance/guarantees/[id]/cancel/route.ts` | src/components/sgtx/finance-screens.tsx:2099 |
| 63 | `/api/sgtx/finance/guarantees/:id/issue` | `src/app/api/sgtx/finance/guarantees/[id]/issue/route.ts` | src/components/sgtx/finance-screens.tsx:2099 |
| 64 | `/api/sgtx/finance/guarantees/:id/release` | `src/app/api/sgtx/finance/guarantees/[id]/release/route.ts` | src/components/sgtx/finance-screens.tsx:2099 |
| 65 | `/api/sgtx/finance/insurance/:id/advance` | `src/app/api/sgtx/finance/insurance/[id]/advance/route.ts` | src/components/sgtx/finance-screens.tsx:2291 |
| 66 | `/api/sgtx/finance/insurance/:id/bind` | `src/app/api/sgtx/finance/insurance/[id]/bind/route.ts` | src/components/sgtx/finance-screens.tsx:2291 |
| 67 | `/api/sgtx/finance/insurance/:id/certificate` | `src/app/api/sgtx/finance/insurance/[id]/certificate/route.ts` | src/components/sgtx/finance-screens.tsx:2291 |
| 68 | `/api/sgtx/finance/insurance/:id/claim` | `src/app/api/sgtx/finance/insurance/[id]/claim/route.ts` | src/components/sgtx/finance-screens.tsx:2291 |
| 69 | `/api/sgtx/finance/insurance/:id/close` | `src/app/api/sgtx/finance/insurance/[id]/close/route.ts` | src/components/sgtx/finance-screens.tsx:2291 |
| 70 | `/api/sgtx/finance/insurance/:id/incident` | `src/app/api/sgtx/finance/insurance/[id]/incident/route.ts` | src/components/sgtx/finance-screens.tsx:2291 |
| 71 | `/api/sgtx/finance/insurance/:id/progress` | `src/app/api/sgtx/finance/insurance/[id]/progress/route.ts` | src/components/sgtx/finance-screens.tsx:2291 |
| 72 | `/api/sgtx/finance/insurance/:id/settle` | `src/app/api/sgtx/finance/insurance/[id]/settle/route.ts` | src/components/sgtx/finance-screens.tsx:2291 |
| 73 | `/api/sgtx/finance/insurance/:id/survey` | `src/app/api/sgtx/finance/insurance/[id]/survey/route.ts` | src/components/sgtx/finance-screens.tsx:2291 |
| 74 | `/api/sgtx/finance/lc-lifecycles/:id/accept` | `src/app/api/sgtx/finance/lc-lifecycles/[id]/accept/route.ts` | src/components/sgtx/finance-screens.tsx:1622 |
| 75 | `/api/sgtx/finance/lc-lifecycles/:id/advance` | `src/app/api/sgtx/finance/lc-lifecycles/[id]/advance/route.ts` | src/components/sgtx/finance-screens.tsx:1622 |
| 76 | `/api/sgtx/finance/lc-lifecycles/:id/discrepancies` | `src/app/api/sgtx/finance/lc-lifecycles/[id]/discrepancies/route.ts` | src/components/sgtx/finance-screens.tsx:1622 |
| 77 | `/api/sgtx/finance/lc-lifecycles/:id/pay` | `src/app/api/sgtx/finance/lc-lifecycles/[id]/pay/route.ts` | src/components/sgtx/finance-screens.tsx:1622 |
| 78 | `/api/sgtx/finance/lc-lifecycles/:id/progress` | `src/app/api/sgtx/finance/lc-lifecycles/[id]/progress/route.ts` | src/components/sgtx/finance-screens.tsx:1622 |
| 79 | `/api/sgtx/finance/lc-lifecycles/:id/reimburse` | `src/app/api/sgtx/finance/lc-lifecycles/[id]/reimburse/route.ts` | src/components/sgtx/finance-screens.tsx:1622 |
| 80 | `/api/sgtx/finance/lc-lifecycles/:id/waive-discrepancy` | `src/app/api/sgtx/finance/lc-lifecycles/[id]/waive-discrepancy/route.ts` | src/components/sgtx/finance-screens.tsx:1622 |
| 81 | `/api/sgtx/finance/lc-lifecycles/by-lc-number/:lcNumber` | `src/app/api/sgtx/finance/lc-lifecycles/by-lc-number/[lcNumber]/route.ts` | src/components/sgtx/finance-screens.tsx:1622 |
| 82 | `/api/sgtx/finance/payments/:id/cancel` | `src/app/api/sgtx/finance/payments/[id]/cancel/route.ts` | src/components/sgtx/finance-screens.tsx:992 |
| 83 | `/api/sgtx/finance/payments/:id/fail` | `src/app/api/sgtx/finance/payments/[id]/fail/route.ts` | src/components/sgtx/finance-screens.tsx:992 |
| 84 | `/api/sgtx/finance/payments/:id/process` | `src/app/api/sgtx/finance/payments/[id]/process/route.ts` | src/components/sgtx/finance-screens.tsx:992 |
| 85 | `/api/sgtx/finance/payments/:id/reverse` | `src/app/api/sgtx/finance/payments/[id]/reverse/route.ts` | src/components/sgtx/finance-screens.tsx:992 |
| 86 | `/api/sgtx/finance/payments/:id/settle` | `src/app/api/sgtx/finance/payments/[id]/settle/route.ts` | src/components/sgtx/finance-screens.tsx:992 |
| 87 | `/api/sgtx/finance/payments/:id/submit` | `src/app/api/sgtx/finance/payments/[id]/submit/route.ts` | src/components/sgtx/finance-screens.tsx:992 |
| 88 | `/api/sgtx/finance/payments/by-payment-id/:paymentId` | `src/app/api/sgtx/finance/payments/by-payment-id/[paymentId]/route.ts` | src/components/sgtx/finance-screens.tsx:992 |
| 89 | `/api/sgtx/finance/payments/by-ustn/:ustn` | `src/app/api/sgtx/finance/payments/by-ustn/[ustn]/route.ts` | src/components/sgtx/finance-screens.tsx:992 |
| 90 | `/api/sgtx/finance/reconciliation/:id/match` | `src/app/api/sgtx/finance/reconciliation/[id]/match/route.ts` | src/components/sgtx/finance-screens.tsx:3082 |
| 91 | `/api/sgtx/finance/reconciliation/:id/resolve` | `src/app/api/sgtx/finance/reconciliation/[id]/resolve/route.ts` | src/components/sgtx/finance-screens.tsx:3082 |
| 92 | `/api/sgtx/financing/rfq/:id` | `src/app/api/sgtx/financing/rfq/[id]/route.ts` | src/components/sgtx/financing-screens.tsx:774 |
| 93 | `/api/sgtx/government/workflows/:id` | `src/app/api/sgtx/government/workflows/[id]/route.ts` | src/components/sgtx/government-screens.tsx:1268 |
| 94 | `/api/sgtx/government/workflows/for-trade` | `src/app/api/sgtx/government/workflows/for-trade/route.ts` | src/components/sgtx/government-screens.tsx:1268 |
| 95 | `/api/sgtx/integrations/catalog/by-connector-id/:connectorId` | `src/app/api/sgtx/integrations/catalog/by-connector-id/[connectorId]/route.ts` | src/components/sgtx/integration-screens.tsx:1579 |
| 96 | `/api/sgtx/integrations/gaps/:id/status` | `src/app/api/sgtx/integrations/gaps/[id]/status/route.ts` | src/components/sgtx/integration-screens.tsx:1805 |
| 97 | `/api/sgtx/lab-tests/:id/start` | `src/app/api/sgtx/lab-tests/[id]/start/route.ts` | src/app/operations/page.tsx:502 |
| 98 | `/api/sgtx/lab-tests/:id/upload-results` | `src/app/api/sgtx/lab-tests/[id]/upload-results/route.ts` | src/components/portals/PortalContent.tsx:8591 |
| 99 | `/api/sgtx/lots/:id/pallets` | `src/app/api/sgtx/lots/[id]/pallets/route.ts` | src/components/sgtx/LotManagementPanel.tsx:419 |
| 100 | `/api/sgtx/lots/:id/summary` | `src/app/api/sgtx/lots/[id]/summary/route.ts` | src/components/sgtx/LotManagementPanel.tsx:774 |
| 101 | `/api/sgtx/lots/bulk-assign` | `src/app/api/sgtx/lots/bulk-assign/route.ts` | src/components/sgtx/LotManagementPanel.tsx:926 |
| 102 | `/api/sgtx/marketplace/leads/:id/accept` | `src/app/api/sgtx/marketplace/leads/[id]/accept/route.ts` | src/app/money/page.tsx:2455 |
| 103 | `/api/sgtx/marketplace/leads/:id/reject` | `src/app/api/sgtx/marketplace/leads/[id]/reject/route.ts` | src/app/money/page.tsx:2482 |
| 104 | `/api/sgtx/milestone-payments/:ustn/mappings` | `src/app/api/sgtx/milestone-payments/[ustn]/mappings/route.ts` | src/app/trades/[ustn]/page.tsx:836 |
| 105 | `/api/sgtx/payment-manifest/:ustn` | `src/app/api/sgtx/payment-manifest/[ustn]/route.ts` | src/app/money/page.tsx:949 |
| 106 | `/api/sgtx/payment/:id/health` | `src/app/api/sgtx/payment/[id]/health/route.ts` | src/app/money/page.tsx:971 |
| 107 | `/api/sgtx/payment/psp/health` | `src/app/api/sgtx/payment/psp/health/route.ts` | src/app/money/page.tsx:971 |
| 108 | `/api/sgtx/payment/sla/:ustn/status` | `src/app/api/sgtx/payment/sla/[ustn]/status/route.ts` | src/app/trades/[ustn]/page.tsx:858 |
| 109 | `/api/sgtx/qc-inspections/:id/action-plan` | `src/app/api/sgtx/qc-inspections/[id]/action-plan/route.ts` | src/app/operations/page.tsx:819 |
| 110 | `/api/sgtx/qc-inspections/:id/reinspect` | `src/app/api/sgtx/qc-inspections/[id]/reinspect/route.ts` | src/app/operations/page.tsx:867 |
| 111 | `/api/sgtx/qc-inspections/:id/upload-report` | `src/app/api/sgtx/qc-inspections/[id]/upload-report/route.ts` | src/components/portals/PortalContent.tsx:8842 |
| 112 | `/api/sgtx/quotations/:id/accept` | `src/app/api/sgtx/quotations/[id]/accept/route.ts` | src/app/operations/seller/page.tsx:780 |
| 113 | `/api/sgtx/rail/:id` | `src/app/api/sgtx/rail/[id]/route.ts` | src/components/sgtx/RailScreen.tsx:283 |
| 114 | `/api/sgtx/rail/:id/consignment` | `src/app/api/sgtx/rail/[id]/consignment/route.ts` | src/components/sgtx/RailScreen.tsx:657 |
| 115 | `/api/sgtx/rail/:id/status` | `src/app/api/sgtx/rail/[id]/status/route.ts` | src/components/sgtx/RailScreen.tsx:596 |
| 116 | `/api/sgtx/rail/:id/transit` | `src/app/api/sgtx/rail/[id]/transit/route.ts` | src/components/sgtx/RailScreen.tsx:724 |
| 117 | `/api/sgtx/rail/terminal` | `src/app/api/sgtx/rail/terminal/route.ts` | src/components/sgtx/RailScreen.tsx:283 |
| 118 | `/api/sgtx/rail/train` | `src/app/api/sgtx/rail/train/route.ts` | src/components/sgtx/RailScreen.tsx:283 |
| 119 | `/api/sgtx/regulatory-snapshot/:ustn/verify` | `src/app/api/sgtx/regulatory-snapshot/[ustn]/verify/route.ts` | src/components/portals/PortalContent.tsx:11285 |
| 120 | `/api/sgtx/regulatory/activation/:id/cancel` | `src/app/api/sgtx/regulatory/activation/[id]/cancel/route.ts` | src/components/sgtx/regulatory-change-screens.tsx:728 |
| 121 | `/api/sgtx/regulatory/activation/:id/checklist` | `src/app/api/sgtx/regulatory/activation/[id]/checklist/route.ts` | src/components/sgtx/regulatory-change-screens.tsx:728 |
| 122 | `/api/sgtx/regulatory/activation/:id/complete-step` | `src/app/api/sgtx/regulatory/activation/[id]/complete-step/route.ts` | src/components/sgtx/regulatory-change-screens.tsx:728 |
| 123 | `/api/sgtx/regulatory/activation/:id/progress` | `src/app/api/sgtx/regulatory/activation/[id]/progress/route.ts` | src/components/sgtx/regulatory-change-screens.tsx:728 |
| 124 | `/api/sgtx/regulatory/activation/:id/resume` | `src/app/api/sgtx/regulatory/activation/[id]/resume/route.ts` | src/components/sgtx/regulatory-change-screens.tsx:728 |
| 125 | `/api/sgtx/regulatory/activation/:id/suspend` | `src/app/api/sgtx/regulatory/activation/[id]/suspend/route.ts` | src/components/sgtx/regulatory-change-screens.tsx:728 |
| 126 | `/api/sgtx/regulatory/activation/by-country/:countryCode` | `src/app/api/sgtx/regulatory/activation/by-country/[countryCode]/route.ts` | src/components/sgtx/regulatory-change-screens.tsx:728 |
| 127 | `/api/sgtx/regulatory/changes/by-change-id/:changeId` | `src/app/api/sgtx/regulatory/changes/by-change-id/[changeId]/route.ts` | src/components/sgtx/regulatory-change-screens.tsx:1177 |
| 128 | `/api/sgtx/regulatory/impact/:changeId` | `src/app/api/sgtx/regulatory/impact/[changeId]/route.ts` | src/components/sgtx/regulatory-change-screens.tsx:1029 |
| 129 | `/api/sgtx/regulatory/impact/:changeId/assess` | `src/app/api/sgtx/regulatory/impact/[changeId]/assess/route.ts` | src/components/sgtx/regulatory-change-screens.tsx:1038 |
| 130 | `/api/sgtx/regulatory/pipeline/:changeId/advance` | `src/app/api/sgtx/regulatory/pipeline/[changeId]/advance/route.ts` | src/components/sgtx/regulatory-change-screens.tsx:1190 |
| 131 | `/api/sgtx/regulatory/pipeline/:changeId/can-advance` | `src/app/api/sgtx/regulatory/pipeline/[changeId]/can-advance/route.ts` | src/components/sgtx/regulatory-change-screens.tsx:1190 |
| 132 | `/api/sgtx/regulatory/pipeline/:changeId/reject` | `src/app/api/sgtx/regulatory/pipeline/[changeId]/reject/route.ts` | src/components/sgtx/regulatory-change-screens.tsx:1190 |
| 133 | `/api/sgtx/regulatory/pipeline/:changeId/status` | `src/app/api/sgtx/regulatory/pipeline/[changeId]/status/route.ts` | src/components/sgtx/regulatory-change-screens.tsx:1168 |
| 134 | `/api/sgtx/regulatory/pipeline/:changeId/steps` | `src/app/api/sgtx/regulatory/pipeline/[changeId]/steps/route.ts` | src/components/sgtx/regulatory-change-screens.tsx:1190 |
| 135 | `/api/sgtx/road-corridor/shipment/:id` | `src/app/api/sgtx/road-corridor/shipment/[id]/route.ts` | src/components/sgtx/RoadCorridorScreen.tsx:624 |
| 136 | `/api/sgtx/road-corridor/shipment/:id/border-crossing` | `src/app/api/sgtx/road-corridor/shipment/[id]/border-crossing/route.ts` | src/components/sgtx/RoadCorridorScreen.tsx:671 |
| 137 | `/api/sgtx/road-corridor/shipment/:id/gps` | `src/app/api/sgtx/road-corridor/shipment/[id]/gps/route.ts` | src/components/sgtx/RoadCorridorScreen.tsx:705 |
| 138 | `/api/sgtx/roro/unit/:id` | `src/app/api/sgtx/roro/unit/[id]/route.ts` | src/components/sgtx/RoRoScreen.tsx:888 |
| 139 | `/api/sgtx/roro/voyage` | `src/app/api/sgtx/roro/voyage/route.ts` | src/components/sgtx/RoRoScreen.tsx:481 |
| 140 | `/api/sgtx/settlement/statement/:id/download` | `src/app/api/sgtx/settlement/statement/[id]/download/route.ts` | src/components/sgtx/settlement-screens.tsx:372 |
| 141 | `/api/sgtx/special-rate-manager/:id/approve` | `src/app/api/sgtx/special-rate-manager/[id]/approve/route.ts` | src/app/admin/page.tsx:865 |
| 142 | `/api/sgtx/special-rate-manager/:id/revoke` | `src/app/api/sgtx/special-rate-manager/[id]/revoke/route.ts` | src/app/admin/page.tsx:891 |
| 143 | `/api/sgtx/tcn/corridor/:code/eligibility` | `src/app/api/sgtx/tcn/corridor/[code]/eligibility/route.ts` | src/components/portals/PortalContent.tsx:2728 |
| 144 | `/api/sgtx/transport/graphs/:id` | `src/app/api/sgtx/transport/graphs/[id]/route.ts` | src/components/sgtx/transport-screens.tsx:1021 |
| 145 | `/api/sgtx/ustn-close/:ustn` | `src/app/api/sgtx/ustn-close/[ustn]/route.ts` | src/components/sgtx/OneClickCloseUstn.tsx:62 |

## Appendix B — Full WIRED mapping (route → caller ref count)

Total WIRED: **974**

| Route public path | Caller refs |
|---|---|
| `/api/inngest` | 1 |
| `/api/openapi.json` | 1 |
| `/api/sgtx/address/autocomplete` | 5 |
| `/api/sgtx/address/verify` | 3 |
| `/api/sgtx/admin/config-history` | 1 |
| `/api/sgtx/admin/config/rollback` | 1 |
| `/api/sgtx/admin/control-panel` | 2 |
| `/api/sgtx/admin/impersonation-log` | 1 |
| `/api/sgtx/admin/metrics` | 2 |
| `/api/sgtx/admin/tenant/impersonate` | 1 |
| `/api/sgtx/ai/alt-ports` | 1 |
| `/api/sgtx/ai/chat` | 16 |
| `/api/sgtx/ai/clause-forge` | 1 |
| `/api/sgtx/ai/consensus-vote` | 2 |
| `/api/sgtx/ai/container-advisor` | 2 |
| `/api/sgtx/ai/detect-hs-code` | 1 |
| `/api/sgtx/ai/dispute-root-cause` | 1 |
| `/api/sgtx/ai/eco-packaging` | 1 |
| `/api/sgtx/ai/governor-prescreen` | 1 |
| `/api/sgtx/ai/health-summary` | 1 |
| `/api/sgtx/ai/inbox-summary` | 3 |
| `/api/sgtx/ai/incoterm-summary` | 1 |
| `/api/sgtx/ai/inference-log` | 1 |
| `/api/sgtx/ai/loading-guide` | 1 |
| `/api/sgtx/ai/price-band` | 3 |
| `/api/sgtx/ai/price-deviation` | 4 |
| `/api/sgtx/ai/product-form` | 1 |
| `/api/sgtx/ai/providers` | 5 |
| `/api/sgtx/ai/tenant-message` | 2 |
| `/api/sgtx/ai/trade-room` | 5 |
| `/api/sgtx/ai/why-matters` | 1 |
| `/api/sgtx/air-cargo` | 3 |
| `/api/sgtx/air-cargo/:id` | 1 |
| `/api/sgtx/air-cargo/:id/chargeable-weight` | 2 |
| `/api/sgtx/air-cargo/:id/status` | 1 |
| `/api/sgtx/air-cargo/:id/uld` | 1 |
| `/api/sgtx/air-cargo/:id/waybill` | 1 |
| `/api/sgtx/air-cargo/airport` | 1 |
| `/api/sgtx/air-cargo/flight` | 1 |
| `/api/sgtx/air-cargo/one-record` | 1 |
| `/api/sgtx/air/acceptance` | 1 |
| `/api/sgtx/air/awb/validate` | 1 |
| `/api/sgtx/air/bookings` | 3 |
| `/api/sgtx/air/cargo-xml/receive` | 1 |
| `/api/sgtx/air/cargo-xml/send` | 1 |
| `/api/sgtx/air/customs` | 1 |
| `/api/sgtx/air/cutoff/check` | 1 |
| `/api/sgtx/air/dg/declaration` | 1 |
| `/api/sgtx/air/dg/validate` | 1 |
| `/api/sgtx/air/flights` | 3 |
| `/api/sgtx/air/hawb` | 3 |
| `/api/sgtx/air/incident` | 1 |
| `/api/sgtx/air/mawb` | 6 |
| `/api/sgtx/air/one-record/:ustn` | 1 |
| `/api/sgtx/air/one-record/share` | 1 |
| `/api/sgtx/air/pod` | 1 |
| `/api/sgtx/air/reconciliation/run` | 1 |
| `/api/sgtx/air/security/screen` | 1 |
| `/api/sgtx/air/security/verify` | 1 |
| `/api/sgtx/air/shipments` | 3 |
| `/api/sgtx/air/uld` | 1 |
| `/api/sgtx/air/uld/breakdown` | 1 |
| `/api/sgtx/air/uld/build` | 1 |
| `/api/sgtx/all-world-adapters` | 1 |
| `/api/sgtx/all-world-adapters/configure` | 1 |
| `/api/sgtx/anonymous-trade` | 5 |
| `/api/sgtx/anonymous-trade/:ustn` | 6 |
| `/api/sgtx/anonymous-trade/declassification-log` | 3 |
| `/api/sgtx/anonymous-trade/declassify` | 3 |
| `/api/sgtx/audit/invitations` | 2 |
| `/api/sgtx/back-to-back-lc/list` | 2 |
| `/api/sgtx/bank-mandate/agreement` | 1 |
| `/api/sgtx/bank-mandate/banking` | 1 |
| `/api/sgtx/bank-mandate/banking/verify` | 1 |
| `/api/sgtx/bank-mandate/provider-banking` | 1 |
| `/api/sgtx/bank-mandate/registry` | 3 |
| `/api/sgtx/banks` | 5 |
| `/api/sgtx/barcodes/generate` | 1 |
| `/api/sgtx/bonds/:id` | 6 |
| `/api/sgtx/bonds/calculate` | 1 |
| `/api/sgtx/bonds/list` | 1 |
| `/api/sgtx/bonds/status` | 1 |
| `/api/sgtx/bonds/sufficiency-check` | 2 |
| `/api/sgtx/bonds/verify` | 1 |
| `/api/sgtx/brain/intelligence` | 1 |
| `/api/sgtx/brain/market-analysis` | 1 |
| `/api/sgtx/brain/portal-intelligence` | 1 |
| `/api/sgtx/broker-liability/list` | 2 |
| `/api/sgtx/broker-liability/performance` | 1 |
| `/api/sgtx/broker-liability/verify` | 1 |
| `/api/sgtx/buyer-submission` | 1 |
| `/api/sgtx/cargo-insurance/policies` | 2 |
| `/api/sgtx/cargo-insurance/policy` | 1 |
| `/api/sgtx/cargo-insurance/providers` | 1 |
| `/api/sgtx/causal/analyze` | 1 |
| `/api/sgtx/certificates` | 4 |
| `/api/sgtx/certificates/:id` | 4 |
| `/api/sgtx/certificates/:id/verify` | 1 |
| `/api/sgtx/certificates/by-lab` | 1 |
| `/api/sgtx/certificates/generate` | 2 |
| `/api/sgtx/certificates/public/:number` | 1 |
| `/api/sgtx/chat` | 1 |
| `/api/sgtx/chat/:chatId` | 2 |
| `/api/sgtx/chat/:chatId/archive` | 1 |
| `/api/sgtx/chat/:chatId/delete` | 1 |
| `/api/sgtx/chat/:chatId/message` | 1 |
| `/api/sgtx/chat/:chatId/restore` | 1 |
| `/api/sgtx/chat/:chatId/summarize` | 1 |
| `/api/sgtx/chat/start` | 2 |
| `/api/sgtx/clearance/approve` | 1 |
| `/api/sgtx/clearance/hold` | 1 |
| `/api/sgtx/clearance/reject` | 1 |
| `/api/sgtx/cold-chain/anomalies` | 2 |
| `/api/sgtx/cold-chain/compliance` | 1 |
| `/api/sgtx/cold-chain/pti` | 1 |
| `/api/sgtx/cold-chain/reading` | 1 |
| `/api/sgtx/competitor-benchmark` | 3 |
| `/api/sgtx/completion/claims` | 5 |
| `/api/sgtx/completion/claims/:id/escalate` | 1 |
| `/api/sgtx/completion/claims/:id/review` | 1 |
| `/api/sgtx/completion/closure` | 2 |
| `/api/sgtx/completion/closure/checklist` | 2 |
| `/api/sgtx/completion/closure/close` | 3 |
| `/api/sgtx/completion/closure/evaluate` | 2 |
| `/api/sgtx/completion/closure/is-closed` | 1 |
| `/api/sgtx/completion/closure/link-evidence` | 1 |
| `/api/sgtx/completion/closure/reopen` | 1 |
| `/api/sgtx/completion/deliveries` | 5 |
| `/api/sgtx/completion/deliveries/:id/accept` | 1 |
| `/api/sgtx/completion/deliveries/:id/partial-accept` | 1 |
| `/api/sgtx/completion/deliveries/:id/reject` | 1 |
| `/api/sgtx/completion/evidence-packages` | 3 |
| `/api/sgtx/completion/evidence-packages/:id/compile` | 2 |
| `/api/sgtx/completion/evidence-packages/:id/seal` | 2 |
| `/api/sgtx/completion/evidence-packages/:id/verify` | 2 |
| `/api/sgtx/completion/post-clearance` | 5 |
| `/api/sgtx/completion/post-clearance/:id/approve` | 3 |
| `/api/sgtx/completion/post-clearance/:id/mark-paid` | 2 |
| `/api/sgtx/completion/post-clearance/:id/review` | 3 |
| `/api/sgtx/completion/returns` | 3 |
| `/api/sgtx/completion/returns/:id/complete` | 1 |
| `/api/sgtx/completion/returns/:id/process` | 1 |
| `/api/sgtx/completion/returns/:id/receive` | 1 |
| `/api/sgtx/completion/returns/:id/ship` | 1 |
| `/api/sgtx/compliance-calendar/complete` | 1 |
| `/api/sgtx/compliance-calendar/event` | 1 |
| `/api/sgtx/compliance-calendar/events` | 4 |
| `/api/sgtx/compliance/certificates` | 1 |
| `/api/sgtx/compliance/connectors` | 2 |
| `/api/sgtx/compliance/connectors/:id` | 4 |
| `/api/sgtx/compliance/connectors/health` | 2 |
| `/api/sgtx/compliance/connectors/missing` | 2 |
| `/api/sgtx/compliance/controlled-goods` | 1 |
| `/api/sgtx/compliance/licenses` | 1 |
| `/api/sgtx/compliance/list` | 2 |
| `/api/sgtx/compliance/permits` | 1 |
| `/api/sgtx/compliance/sanctions/screenings` | 1 |
| `/api/sgtx/compliance/screen` | 4 |
| `/api/sgtx/compliance/sps/rules` | 1 |
| `/api/sgtx/compliance/tbt/rules` | 1 |
| `/api/sgtx/compliance/wto-tariff/sync` | 1 |
| `/api/sgtx/constitution` | 2 |
| `/api/sgtx/constitutional-policies` | 3 |
| `/api/sgtx/constitutional-policies/:id/impact` | 1 |
| `/api/sgtx/constitutional-policies/:id/propose` | 1 |
| `/api/sgtx/constitutional/bank-gateway` | 1 |
| `/api/sgtx/constitutional/closure-policy` | 1 |
| `/api/sgtx/constitutional/closure/blockers` | 1 |
| `/api/sgtx/constitutional/closure/can-close` | 1 |
| `/api/sgtx/constitutional/closure/evaluate` | 1 |
| `/api/sgtx/constitutional/dispute-packets` | 1 |
| `/api/sgtx/constitutional/dispute-packets/assemble` | 1 |
| `/api/sgtx/constitutional/events` | 1 |
| `/api/sgtx/constitutional/events/:id` | 2 |
| `/api/sgtx/constitutional/events/replay` | 1 |
| `/api/sgtx/constitutional/events/verify-chain` | 1 |
| `/api/sgtx/constitutional/exceptions` | 1 |
| `/api/sgtx/constitutional/exceptions/causal-impact` | 1 |
| `/api/sgtx/constitutional/exposure` | 1 |
| `/api/sgtx/constitutional/exposure/reopen` | 1 |
| `/api/sgtx/constitutional/exposure/update` | 1 |
| `/api/sgtx/constitutional/identifiers` | 1 |
| `/api/sgtx/constitutional/identifiers/link` | 1 |
| `/api/sgtx/constitutional/obligations` | 1 |
| `/api/sgtx/constitutional/obligations/graph` | 1 |
| `/api/sgtx/constitutional/recovery-vault` | 1 |
| `/api/sgtx/constitutional/settlement/instruction` | 1 |
| `/api/sgtx/constitutional/settlement/legs` | 1 |
| `/api/sgtx/constitutional/settlement/status` | 1 |
| `/api/sgtx/constitutional/state-vector` | 3 |
| `/api/sgtx/constitutional/state-vector/update` | 1 |
| `/api/sgtx/constitutional/twin` | 1 |
| `/api/sgtx/constitutional/twin/update` | 1 |
| `/api/sgtx/contacts` | 9 |
| `/api/sgtx/containers/:id/lots` | 1 |
| `/api/sgtx/contract/customs-broker-assign` | 2 |
| `/api/sgtx/contract/lock` | 2 |
| `/api/sgtx/contract/sign` | 10 |
| `/api/sgtx/control-tower` | 3 |
| `/api/sgtx/control-tower/air` | 1 |
| `/api/sgtx/control-tower/global` | 3 |
| `/api/sgtx/control-tower/multimodal` | 4 |
| `/api/sgtx/control-tower/ocean` | 1 |
| `/api/sgtx/control-tower/rail` | 1 |
| `/api/sgtx/control-tower/road` | 1 |
| `/api/sgtx/control-tower/roro` | 1 |
| `/api/sgtx/criticality/rules` | 2 |
| `/api/sgtx/currency-risk/exposure` | 1 |
| `/api/sgtx/currency-risk/hedge` | 1 |
| `/api/sgtx/currency-risk/recommendations` | 2 |
| `/api/sgtx/customer-care/session` | 2 |
| `/api/sgtx/customer-care/session/:id/message` | 1 |
| `/api/sgtx/customs-declaration/generate` | 4 |
| `/api/sgtx/customs-declaration/list` | 1 |
| `/api/sgtx/customs-gateway/adapters` | 3 |
| `/api/sgtx/customs-gateway/admin-overview` | 1 |
| `/api/sgtx/customs-gateway/cbr-dashboard` | 2 |
| `/api/sgtx/customs-gateway/declaration/:id` | 1 |
| `/api/sgtx/customs-gateway/fee-demo/run` | 3 |
| `/api/sgtx/customs-gateway/fee-demo/seed` | 8 |
| `/api/sgtx/customs-gateway/fee-engine/quote` | 3 |
| `/api/sgtx/customs-gateway/fee-observability` | 3 |
| `/api/sgtx/customs-gateway/holds` | 7 |
| `/api/sgtx/customs/cbam` | 1 |
| `/api/sgtx/dashboard` | 59 |
| `/api/sgtx/dashboard/health-composite` | 1 |
| `/api/sgtx/data-localization` | 1 |
| `/api/sgtx/data-localization/check` | 1 |
| `/api/sgtx/dcsa/compliance` | 1 |
| `/api/sgtx/dcsa/ebl` | 2 |
| `/api/sgtx/dcsa/gate` | 1 |
| `/api/sgtx/dcsa/iot` | 1 |
| `/api/sgtx/dcsa/jit` | 1 |
| `/api/sgtx/dcsa/loadlist` | 1 |
| `/api/sgtx/dcsa/schedules` | 1 |
| `/api/sgtx/dcsa/tracking` | 1 |
| `/api/sgtx/debug-env` | 1 |
| `/api/sgtx/deferred-payments` | 2 |
| `/api/sgtx/demurrage-dispute/list` | 2 |
| `/api/sgtx/demurrage/:ustn` | 9 |
| `/api/sgtx/demurrage/alerts` | 2 |
| `/api/sgtx/demurrage/calculate` | 2 |
| `/api/sgtx/demurrage/dispute` | 1 |
| `/api/sgtx/demurrage/forecast` | 1 |
| `/api/sgtx/demurrage/port-free-time` | 2 |
| `/api/sgtx/demurrage/track` | 1 |
| `/api/sgtx/device/list` | 1 |
| `/api/sgtx/device/manage` | 1 |
| `/api/sgtx/device/passkey-recovery` | 1 |
| `/api/sgtx/device/register` | 1 |
| `/api/sgtx/device/security-report` | 1 |
| `/api/sgtx/device/session-risk` | 1 |
| `/api/sgtx/disputes` | 3 |
| `/api/sgtx/disputes/arbitration` | 1 |
| `/api/sgtx/disputes/document-check` | 1 |
| `/api/sgtx/disputes/evidence` | 1 |
| `/api/sgtx/disputes/file` | 4 |
| `/api/sgtx/disputes/mediation` | 6 |
| `/api/sgtx/disputes/proposal` | 2 |
| `/api/sgtx/disputes/qc-overrides` | 1 |
| `/api/sgtx/disputes/respond` | 1 |
| `/api/sgtx/distressed/accept-offer` | 1 |
| `/api/sgtx/distressed/assess` | 2 |
| `/api/sgtx/distressed/declare` | 2 |
| `/api/sgtx/distressed/insurance-claim` | 1 |
| `/api/sgtx/distressed/listings` | 6 |
| `/api/sgtx/distressed/microcontract` | 2 |
| `/api/sgtx/distressed/offer` | 1 |
| `/api/sgtx/distressed/outreach` | 2 |
| `/api/sgtx/distressed/price` | 1 |
| `/api/sgtx/distressed/triage` | 1 |
| `/api/sgtx/documents` | 2 |
| `/api/sgtx/documents/broker-jobs` | 4 |
| `/api/sgtx/documents/expiry-check` | 1 |
| `/api/sgtx/employee` | 1 |
| `/api/sgtx/employee/invite` | 1 |
| `/api/sgtx/engines` | 1 |
| `/api/sgtx/engines/certificate` | 1 |
| `/api/sgtx/engines/classification` | 1 |
| `/api/sgtx/engines/controlled-goods` | 1 |
| `/api/sgtx/engines/customs-valuation` | 1 |
| `/api/sgtx/engines/document-consistency` | 2 |
| `/api/sgtx/engines/license` | 2 |
| `/api/sgtx/engines/origin` | 1 |
| `/api/sgtx/engines/permit` | 1 |
| `/api/sgtx/engines/sps` | 1 |
| `/api/sgtx/engines/tbt` | 1 |
| `/api/sgtx/engines/trade-agreement` | 2 |
| `/api/sgtx/engines/true-landed-cost` | 1 |
| `/api/sgtx/events/emit` | 1 |
| `/api/sgtx/evidence-package/:ustn` | 1 |
| `/api/sgtx/evidence/generate` | 1 |
| `/api/sgtx/evidence/list` | 1 |
| `/api/sgtx/execution/cold-chain/alerts` | 1 |
| `/api/sgtx/execution/customs/submit` | 1 |
| `/api/sgtx/execution/dangerous-goods` | 2 |
| `/api/sgtx/execution/dangerous-goods/:containerId` | 1 |
| `/api/sgtx/execution/dangerous-goods/segregation-check` | 1 |
| `/api/sgtx/execution/delivery/confirm` | 2 |
| `/api/sgtx/execution/document-check` | 1 |
| `/api/sgtx/execution/milestones` | 3 |
| `/api/sgtx/execution/multimodal` | 9 |
| `/api/sgtx/execution/multimodal/:ustn` | 4 |
| `/api/sgtx/execution/pallet/batch-scan` | 1 |
| `/api/sgtx/execution/pallet/scan` | 1 |
| `/api/sgtx/execution/preadvice` | 3 |
| `/api/sgtx/execution/qc/conditional-pass` | 1 |
| `/api/sgtx/execution/qc/reinspection-request` | 2 |
| `/api/sgtx/execution/reefer-telemetry` | 3 |
| `/api/sgtx/execution/reefer-telemetry/:shipmentId` | 1 |
| `/api/sgtx/execution/reefer-telemetry/:shipmentId/excursions` | 1 |
| `/api/sgtx/execution/seals` | 1 |
| `/api/sgtx/execution/stuck-trades` | 2 |
| `/api/sgtx/execution/vgm` | 2 |
| `/api/sgtx/execution/voice-command` | 1 |
| `/api/sgtx/federated/status` | 1 |
| `/api/sgtx/feedback` | 1 |
| `/api/sgtx/feelock/:ustn` | 2 |
| `/api/sgtx/feelock/:ustn/verify` | 1 |
| `/api/sgtx/fees/:ustn/decision` | 2 |
| `/api/sgtx/fees/calculate` | 5 |
| `/api/sgtx/fees/estimate` | 5 |
| `/api/sgtx/fees/validate` | 1 |
| `/api/sgtx/finance/accounting/entries` | 3 |
| `/api/sgtx/finance/accounting/entries/:id/post` | 1 |
| `/api/sgtx/finance/accounting/entries/:id/reverse` | 1 |
| `/api/sgtx/finance/accounting/pnl` | 2 |
| `/api/sgtx/finance/accounting/trial-balance` | 3 |
| `/api/sgtx/finance/cases` | 6 |
| `/api/sgtx/finance/cases/:id/accept` | 1 |
| `/api/sgtx/finance/cases/:id/disburse` | 1 |
| `/api/sgtx/finance/cases/:id/margin-call` | 2 |
| `/api/sgtx/finance/cases/:id/repay` | 1 |
| `/api/sgtx/finance/cases/:id/settle` | 1 |
| `/api/sgtx/finance/cases/financier/:financierGtid` | 3 |
| `/api/sgtx/finance/cases/trader/:traderGtid` | 1 |
| `/api/sgtx/finance/documentary-match` | 2 |
| `/api/sgtx/finance/documentary-match/:id` | 1 |
| `/api/sgtx/finance/documentary-match/:id/ready` | 2 |
| `/api/sgtx/finance/documentary-match/:id/review` | 1 |
| `/api/sgtx/finance/documentary-match/:id/waive-discrepancy` | 1 |
| `/api/sgtx/finance/documentary-match/by-ustn/:ustn` | 1 |
| `/api/sgtx/finance/documentary-match/run` | 1 |
| `/api/sgtx/finance/erp-adapters` | 3 |
| `/api/sgtx/finance/erp-adapters/:id/connect` | 1 |
| `/api/sgtx/finance/erp-adapters/:id/health` | 2 |
| `/api/sgtx/finance/erp-adapters/:id/sync-from` | 1 |
| `/api/sgtx/finance/erp-adapters/:id/sync-to` | 1 |
| `/api/sgtx/finance/financiers` | 1 |
| `/api/sgtx/finance/financiers/:id` | 9 |
| `/api/sgtx/finance/financiers/:id/financed-companies` | 2 |
| `/api/sgtx/finance/financiers/approve` | 1 |
| `/api/sgtx/finance/financiers/by-gtids` | 1 |
| `/api/sgtx/finance/financiers/can-use` | 2 |
| `/api/sgtx/finance/financiers/connected` | 3 |
| `/api/sgtx/finance/financiers/credit-limit` | 1 |
| `/api/sgtx/finance/financiers/trust-score` | 1 |
| `/api/sgtx/finance/guarantees` | 3 |
| `/api/sgtx/finance/guarantees/:id/activate` | 1 |
| `/api/sgtx/finance/guarantees/:id/call` | 1 |
| `/api/sgtx/finance/guarantees/:id/cancel` | 1 |
| `/api/sgtx/finance/guarantees/:id/issue` | 1 |
| `/api/sgtx/finance/guarantees/:id/release` | 1 |
| `/api/sgtx/finance/insurance` | 3 |
| `/api/sgtx/finance/insurance/:id/advance` | 1 |
| `/api/sgtx/finance/insurance/:id/bind` | 1 |
| `/api/sgtx/finance/insurance/:id/certificate` | 1 |
| `/api/sgtx/finance/insurance/:id/claim` | 1 |
| `/api/sgtx/finance/insurance/:id/close` | 1 |
| `/api/sgtx/finance/insurance/:id/incident` | 1 |
| `/api/sgtx/finance/insurance/:id/progress` | 2 |
| `/api/sgtx/finance/insurance/:id/settle` | 1 |
| `/api/sgtx/finance/insurance/:id/survey` | 1 |
| `/api/sgtx/finance/lc-lifecycles` | 3 |
| `/api/sgtx/finance/lc-lifecycles/:id/accept` | 1 |
| `/api/sgtx/finance/lc-lifecycles/:id/advance` | 1 |
| `/api/sgtx/finance/lc-lifecycles/:id/discrepancies` | 1 |
| `/api/sgtx/finance/lc-lifecycles/:id/pay` | 1 |
| `/api/sgtx/finance/lc-lifecycles/:id/progress` | 2 |
| `/api/sgtx/finance/lc-lifecycles/:id/reimburse` | 1 |
| `/api/sgtx/finance/lc-lifecycles/:id/waive-discrepancy` | 1 |
| `/api/sgtx/finance/lc-lifecycles/by-lc-number/:lcNumber` | 1 |
| `/api/sgtx/finance/payments` | 7 |
| `/api/sgtx/finance/payments/:id` | 5 |
| `/api/sgtx/finance/payments/:id/cancel` | 1 |
| `/api/sgtx/finance/payments/:id/fail` | 2 |
| `/api/sgtx/finance/payments/:id/process` | 3 |
| `/api/sgtx/finance/payments/:id/reverse` | 1 |
| `/api/sgtx/finance/payments/:id/settle` | 2 |
| `/api/sgtx/finance/payments/:id/submit` | 3 |
| `/api/sgtx/finance/payments/by-payment-id/:paymentId` | 1 |
| `/api/sgtx/finance/payments/by-ustn/:ustn` | 1 |
| `/api/sgtx/finance/payments/duplicate-check` | 2 |
| `/api/sgtx/finance/payments/split` | 3 |
| `/api/sgtx/finance/reconciliation` | 2 |
| `/api/sgtx/finance/reconciliation/:id` | 7 |
| `/api/sgtx/finance/reconciliation/:id/match` | 1 |
| `/api/sgtx/finance/reconciliation/:id/resolve` | 1 |
| `/api/sgtx/finance/reconciliation/run` | 2 |
| `/api/sgtx/finance/reconciliation/summary` | 4 |
| `/api/sgtx/finance/reconciliation/unreconciled-payments` | 1 |
| `/api/sgtx/financing/accept-bids` | 1 |
| `/api/sgtx/financing/bid` | 4 |
| `/api/sgtx/financing/bids/encrypt` | 2 |
| `/api/sgtx/financing/co-financing/agreement` | 1 |
| `/api/sgtx/financing/credit-intelligence` | 1 |
| `/api/sgtx/financing/defi-protocols` | 3 |
| `/api/sgtx/financing/defi-risk-summary` | 2 |
| `/api/sgtx/financing/disburse` | 1 |
| `/api/sgtx/financing/lc/validate` | 1 |
| `/api/sgtx/financing/letter-of-credit` | 3 |
| `/api/sgtx/financing/liquidation-alerts` | 3 |
| `/api/sgtx/financing/locked-trades` | 1 |
| `/api/sgtx/financing/preferences` | 2 |
| `/api/sgtx/financing/repay` | 3 |
| `/api/sgtx/financing/request` | 2 |
| `/api/sgtx/financing/rfq/:id` | 1 |
| `/api/sgtx/financing/rfqs` | 3 |
| `/api/sgtx/financing/sign` | 2 |
| `/api/sgtx/financing/stablecoin-status` | 1 |
| `/api/sgtx/focus-mode` | 1 |
| `/api/sgtx/focus-mode/activate` | 1 |
| `/api/sgtx/focus-mode/deactivate` | 1 |
| `/api/sgtx/force-majeure/claim` | 1 |
| `/api/sgtx/force-majeure/claims` | 2 |
| `/api/sgtx/force-majeure/events` | 3 |
| `/api/sgtx/free-integrations/cron` | 1 |
| `/api/sgtx/fta/claim` | 1 |
| `/api/sgtx/fta/claims` | 1 |
| `/api/sgtx/fta/preferences` | 2 |
| `/api/sgtx/fx/rates` | 2 |
| `/api/sgtx/gnn/risk` | 1 |
| `/api/sgtx/gov-sandbox/apis` | 2 |
| `/api/sgtx/gov-sandbox/results` | 1 |
| `/api/sgtx/gov/adapters` | 2 |
| `/api/sgtx/gov/cargox/submit` | 1 |
| `/api/sgtx/gov/cbe/fx-rate` | 1 |
| `/api/sgtx/gov/cbe/settlement` | 2 |
| `/api/sgtx/gov/certificates/expiry-check` | 1 |
| `/api/sgtx/gov/eta/invoice` | 1 |
| `/api/sgtx/gov/nafeza/declare` | 1 |
| `/api/sgtx/government/connectors` | 9 |
| `/api/sgtx/government/customs-operations` | 4 |
| `/api/sgtx/government/customs-operations/:id/release` | 2 |
| `/api/sgtx/government/gateway/amend` | 2 |
| `/api/sgtx/government/gateway/calls` | 2 |
| `/api/sgtx/government/gateway/submit` | 3 |
| `/api/sgtx/government/mappings` | 2 |
| `/api/sgtx/government/submissions` | 2 |
| `/api/sgtx/government/workflows` | 3 |
| `/api/sgtx/government/workflows/:id` | 2 |
| `/api/sgtx/government/workflows/for-trade` | 2 |
| `/api/sgtx/governor/audit-cron` | 2 |
| `/api/sgtx/governor/decision` | 2 |
| `/api/sgtx/governor/decisions` | 5 |
| `/api/sgtx/governor/gates` | 2 |
| `/api/sgtx/governor/generate-token` | 1 |
| `/api/sgtx/governor/loom/export` | 1 |
| `/api/sgtx/governor/loom/replay` | 2 |
| `/api/sgtx/governor/verify-loom` | 6 |
| `/api/sgtx/grire/cold-chain` | 1 |
| `/api/sgtx/grire/country-profile` | 2 |
| `/api/sgtx/grire/discover` | 4 |
| `/api/sgtx/grire/fta-preference` | 1 |
| `/api/sgtx/grire/full-report` | 1 |
| `/api/sgtx/grire/required-docs` | 1 |
| `/api/sgtx/grire/tariff` | 1 |
| `/api/sgtx/gtid/autocomplete` | 3 |
| `/api/sgtx/gtid/resolve` | 6 |
| `/api/sgtx/gtid/sanctions-badge` | 1 |
| `/api/sgtx/gtid/trust-explanation` | 1 |
| `/api/sgtx/health` | 7 |
| `/api/sgtx/health/food-safety` | 2 |
| `/api/sgtx/health/ready` | 2 |
| `/api/sgtx/help-center/articles` | 2 |
| `/api/sgtx/help-center/callback` | 2 |
| `/api/sgtx/help-center/ticket` | 2 |
| `/api/sgtx/hs-codes/export` | 1 |
| `/api/sgtx/identity/access` | 2 |
| `/api/sgtx/inbox` | 1 |
| `/api/sgtx/inbox/dismiss` | 7 |
| `/api/sgtx/inbox/history` | 1 |
| `/api/sgtx/inbox/preferences` | 1 |
| `/api/sgtx/inbox/snooze` | 5 |
| `/api/sgtx/incidents` | 2 |
| `/api/sgtx/incidents/resolve` | 1 |
| `/api/sgtx/incoterm-engine` | 3 |
| `/api/sgtx/incoterm-engine/documents` | 1 |
| `/api/sgtx/incoterm-engine/fees` | 3 |
| `/api/sgtx/incoterm-engine/modes` | 2 |
| `/api/sgtx/incoterm-engine/validate` | 1 |
| `/api/sgtx/inspection/accredit` | 1 |
| `/api/sgtx/inspection/accreditations` | 2 |
| `/api/sgtx/inspection/performance` | 1 |
| `/api/sgtx/integrations` | 5 |
| `/api/sgtx/integrations/alerts` | 2 |
| `/api/sgtx/integrations/alerts/:id` | 8 |
| `/api/sgtx/integrations/alerts/critical` | 1 |
| `/api/sgtx/integrations/alerts/expiring-certificates` | 2 |
| `/api/sgtx/integrations/alerts/open` | 1 |
| `/api/sgtx/integrations/alerts/scan` | 3 |
| `/api/sgtx/integrations/alerts/summary` | 1 |
| `/api/sgtx/integrations/catalog` | 7 |
| `/api/sgtx/integrations/catalog/:id` | 3 |
| `/api/sgtx/integrations/catalog/by-connector-id/:connectorId` | 1 |
| `/api/sgtx/integrations/catalog/connected-count` | 3 |
| `/api/sgtx/integrations/country-readiness` | 1 |
| `/api/sgtx/integrations/country-readiness/all` | 1 |
| `/api/sgtx/integrations/country-readiness/assess` | 3 |
| `/api/sgtx/integrations/country-readiness/dimension` | 1 |
| `/api/sgtx/integrations/country-readiness/list` | 2 |
| `/api/sgtx/integrations/country-readiness/summary` | 1 |
| `/api/sgtx/integrations/discover` | 2 |
| `/api/sgtx/integrations/discover/integration-families` | 1 |
| `/api/sgtx/integrations/discover/report` | 1 |
| `/api/sgtx/integrations/discover/transit-countries` | 1 |
| `/api/sgtx/integrations/gaps` | 5 |
| `/api/sgtx/integrations/gaps/:id` | 5 |
| `/api/sgtx/integrations/gaps/:id/status` | 1 |
| `/api/sgtx/integrations/gaps/missing` | 2 |
| `/api/sgtx/integrations/gaps/summary` | 3 |
| `/api/sgtx/integrations/trade-lanes` | 2 |
| `/api/sgtx/integrations/trade-lanes/:id` | 3 |
| `/api/sgtx/integrations/trade-lanes/assess` | 2 |
| `/api/sgtx/integrations/trade-lanes/non-ready` | 1 |
| `/api/sgtx/jurisdiction-fabric` | 1 |
| `/api/sgtx/jurisdiction-fabric/resolve` | 1 |
| `/api/sgtx/jurisdictions` | 2 |
| `/api/sgtx/kyb/approve` | 1 |
| `/api/sgtx/kyb/tiers` | 2 |
| `/api/sgtx/lab-tests` | 2 |
| `/api/sgtx/lab-tests/:id/start` | 1 |
| `/api/sgtx/lab-tests/:id/upload-results` | 1 |
| `/api/sgtx/lab-tests/mandatory` | 2 |
| `/api/sgtx/lab-tests/price-range` | 1 |
| `/api/sgtx/lab-tests/providers` | 1 |
| `/api/sgtx/lifecycle/history` | 1 |
| `/api/sgtx/lifecycle/transition` | 2 |
| `/api/sgtx/logistics/assign` | 1 |
| `/api/sgtx/lots` | 4 |
| `/api/sgtx/lots/:id` | 2 |
| `/api/sgtx/lots/:id/pallets` | 1 |
| `/api/sgtx/lots/:id/summary` | 1 |
| `/api/sgtx/lots/bulk-assign` | 1 |
| `/api/sgtx/marketplace/api-keys` | 3 |
| `/api/sgtx/marketplace/api-keys/regenerate` | 2 |
| `/api/sgtx/marketplace/api-keys/revoke` | 1 |
| `/api/sgtx/marketplace/intent/analyze` | 1 |
| `/api/sgtx/marketplace/leads` | 5 |
| `/api/sgtx/marketplace/leads/:id/accept` | 1 |
| `/api/sgtx/marketplace/leads/:id/reject` | 1 |
| `/api/sgtx/marketplace/revenue` | 4 |
| `/api/sgtx/marketplace/revenue/dispute` | 1 |
| `/api/sgtx/marketplace/sandbox/test` | 2 |
| `/api/sgtx/marketplace/trade/initiate` | 1 |
| `/api/sgtx/marketplace/webhook/register` | 1 |
| `/api/sgtx/marketplace/webhooks` | 4 |
| `/api/sgtx/marketplace/webhooks/register` | 1 |
| `/api/sgtx/marketplace/webhooks/test` | 2 |
| `/api/sgtx/metrics` | 4 |
| `/api/sgtx/milestone-payments/:ustn/mappings` | 1 |
| `/api/sgtx/milestone-payments/trigger` | 2 |
| `/api/sgtx/milestone/confirm` | 4 |
| `/api/sgtx/milestones` | 1 |
| `/api/sgtx/mobile/broker/acknowledge` | 1 |
| `/api/sgtx/mobile/broker/documents` | 4 |
| `/api/sgtx/mobile/broker/sync` | 1 |
| `/api/sgtx/mobile/driver/assignments` | 1 |
| `/api/sgtx/mobile/driver/milestone` | 1 |
| `/api/sgtx/mobile/driver/navigation` | 2 |
| `/api/sgtx/mobile/driver/sync` | 1 |
| `/api/sgtx/mobile/inspector/devices` | 2 |
| `/api/sgtx/mobile/inspector/jobs` | 1 |
| `/api/sgtx/mobile/inspector/submit` | 1 |
| `/api/sgtx/mobile/inspector/sync` | 3 |
| `/api/sgtx/multisig` | 3 |
| `/api/sgtx/multisig/approve` | 1 |
| `/api/sgtx/mutual-ustn` | 1 |
| `/api/sgtx/mutual-ustn/resolve` | 1 |
| `/api/sgtx/mutual-ustn/verify` | 1 |
| `/api/sgtx/negotiation` | 5 |
| `/api/sgtx/notifications` | 3 |
| `/api/sgtx/notifications/category-rules` | 1 |
| `/api/sgtx/notifications/digest` | 1 |
| `/api/sgtx/notifications/quiet-hours` | 1 |
| `/api/sgtx/onboarding` | 5 |
| `/api/sgtx/onboarding/search-registry` | 2 |
| `/api/sgtx/onboarding/verify-registry` | 2 |
| `/api/sgtx/onboarding/wizard` | 2 |
| `/api/sgtx/onboarding/worldbank-indicators` | 1 |
| `/api/sgtx/onboarding/worldbank-indicators/sync` | 2 |
| `/api/sgtx/opa/policies` | 3 |
| `/api/sgtx/openapi` | 2 |
| `/api/sgtx/orders/purchase-order` | 3 |
| `/api/sgtx/orders/sales-order` | 3 |
| `/api/sgtx/org-graph` | 2 |
| `/api/sgtx/packing/container-3d` | 2 |
| `/api/sgtx/payment-evidence/match` | 1 |
| `/api/sgtx/payment-evidence/submit` | 1 |
| `/api/sgtx/payment-evidence/validate` | 1 |
| `/api/sgtx/payment-guarantee/status` | 2 |
| `/api/sgtx/payment-manifest` | 2 |
| `/api/sgtx/payment-manifest/:ustn` | 2 |
| `/api/sgtx/payment/:id/health` | 3 |
| `/api/sgtx/payment/deferred-expiry-check` | 1 |
| `/api/sgtx/payment/deferred-expiry/cron` | 1 |
| `/api/sgtx/payment/deferred/cron` | 1 |
| `/api/sgtx/payment/failure` | 2 |
| `/api/sgtx/payment/fealock/freeze` | 2 |
| `/api/sgtx/payment/fees` | 1 |
| `/api/sgtx/payment/late-fees/cron` | 1 |
| `/api/sgtx/payment/multiship/stage1` | 4 |
| `/api/sgtx/payment/pay` | 1 |
| `/api/sgtx/payment/psp-responsibility` | 1 |
| `/api/sgtx/payment/psp/health` | 3 |
| `/api/sgtx/payment/sla/:ustn/status` | 1 |
| `/api/sgtx/payment/sla/breaches` | 1 |
| `/api/sgtx/payment/sla/end` | 1 |
| `/api/sgtx/payment/sla/start` | 1 |
| `/api/sgtx/payment/split-instruction` | 1 |
| `/api/sgtx/payment/stage1` | 1 |
| `/api/sgtx/payments/route` | 2 |
| `/api/sgtx/payments/summary` | 2 |
| `/api/sgtx/pdpl/consent` | 2 |
| `/api/sgtx/performance` | 3 |
| `/api/sgtx/permit/issue` | 2 |
| `/api/sgtx/permit/list` | 2 |
| `/api/sgtx/port-pair-reference` | 2 |
| `/api/sgtx/portal-audit/matrix` | 1 |
| `/api/sgtx/portal-registration/list-all` | 4 |
| `/api/sgtx/ports/export` | 1 |
| `/api/sgtx/pqc/public-key` | 1 |
| `/api/sgtx/proforma` | 3 |
| `/api/sgtx/providers/clarify` | 3 |
| `/api/sgtx/providers/decline` | 2 |
| `/api/sgtx/providers/list` | 2 |
| `/api/sgtx/providers/performance` | 5 |
| `/api/sgtx/providers/preferences` | 1 |
| `/api/sgtx/providers/quotations` | 2 |
| `/api/sgtx/providers/quote` | 6 |
| `/api/sgtx/qc-hold-payments/freeze` | 2 |
| `/api/sgtx/qc-inspections` | 2 |
| `/api/sgtx/qc-inspections/:id/action-plan` | 2 |
| `/api/sgtx/qc-inspections/:id/reinspect` | 1 |
| `/api/sgtx/qc-inspections/:id/upload-report` | 1 |
| `/api/sgtx/qc-inspections/price-range` | 3 |
| `/api/sgtx/qc-inspections/providers` | 4 |
| `/api/sgtx/qes/enroll` | 1 |
| `/api/sgtx/qes/sign` | 1 |
| `/api/sgtx/quotations` | 11 |
| `/api/sgtx/quotations/:id` | 2 |
| `/api/sgtx/quotations/:id/accept` | 1 |
| `/api/sgtx/quotations/compare` | 2 |
| `/api/sgtx/quote-v2` | 2 |
| `/api/sgtx/quote/accept` | 11 |
| `/api/sgtx/quote/confirm` | 2 |
| `/api/sgtx/quote/counter` | 4 |
| `/api/sgtx/quote/extension` | 1 |
| `/api/sgtx/quote/submit` | 1 |
| `/api/sgtx/rail` | 3 |
| `/api/sgtx/rail/:id` | 1 |
| `/api/sgtx/rail/:id/consignment` | 1 |
| `/api/sgtx/rail/:id/status` | 1 |
| `/api/sgtx/rail/:id/transit` | 1 |
| `/api/sgtx/rail/terminal` | 1 |
| `/api/sgtx/rail/train` | 1 |
| `/api/sgtx/readiness` | 4 |
| `/api/sgtx/readiness/country-tests` | 2 |
| `/api/sgtx/readiness/cron` | 4 |
| `/api/sgtx/readiness/data-reconciliation` | 1 |
| `/api/sgtx/readiness/e2e` | 2 |
| `/api/sgtx/readiness/e2e/:id` | 2 |
| `/api/sgtx/readiness/e2e/validate` | 2 |
| `/api/sgtx/readiness/financial-reconciliation` | 1 |
| `/api/sgtx/readiness/gap-center` | 1 |
| `/api/sgtx/readiness/government-connectivity` | 2 |
| `/api/sgtx/readiness/governor-coverage` | 1 |
| `/api/sgtx/readiness/loom-traceability` | 1 |
| `/api/sgtx/readiness/multimodal-tests` | 7 |
| `/api/sgtx/readiness/report` | 2 |
| `/api/sgtx/readiness/report/:id` | 3 |
| `/api/sgtx/readiness/report/latest` | 3 |
| `/api/sgtx/readiness/run-all-tests` | 2 |
| `/api/sgtx/readiness/security-audit` | 2 |
| `/api/sgtx/readiness/ustn-closure-test` | 1 |
| `/api/sgtx/realtime/notifications` | 2 |
| `/api/sgtx/reefer-power/calculate` | 1 |
| `/api/sgtx/reefer-power/track` | 1 |
| `/api/sgtx/reference/consolidated` | 2 |
| `/api/sgtx/reference/hub` | 6 |
| `/api/sgtx/reference/recommendations` | 1 |
| `/api/sgtx/regulatory-precheck` | 3 |
| `/api/sgtx/regulatory-snapshot` | 3 |
| `/api/sgtx/regulatory-snapshot/:ustn/verify` | 1 |
| `/api/sgtx/regulatory/activation` | 3 |
| `/api/sgtx/regulatory/activation/:id` | 1 |
| `/api/sgtx/regulatory/activation/:id/cancel` | 1 |
| `/api/sgtx/regulatory/activation/:id/checklist` | 2 |
| `/api/sgtx/regulatory/activation/:id/complete-step` | 1 |
| `/api/sgtx/regulatory/activation/:id/progress` | 1 |
| `/api/sgtx/regulatory/activation/:id/resume` | 1 |
| `/api/sgtx/regulatory/activation/:id/suspend` | 1 |
| `/api/sgtx/regulatory/activation/activated-countries` | 1 |
| `/api/sgtx/regulatory/activation/by-country/:countryCode` | 1 |
| `/api/sgtx/regulatory/agreements` | 2 |
| `/api/sgtx/regulatory/changes` | 4 |
| `/api/sgtx/regulatory/changes/:id` | 2 |
| `/api/sgtx/regulatory/changes/by-change-id/:changeId` | 1 |
| `/api/sgtx/regulatory/changes/deployed` | 1 |
| `/api/sgtx/regulatory/changes/pending` | 1 |
| `/api/sgtx/regulatory/compute` | 4 |
| `/api/sgtx/regulatory/impact/:changeId` | 1 |
| `/api/sgtx/regulatory/impact/:changeId/assess` | 1 |
| `/api/sgtx/regulatory/impact/:changeId/simulate` | 2 |
| `/api/sgtx/regulatory/pipeline/:changeId/advance` | 1 |
| `/api/sgtx/regulatory/pipeline/:changeId/can-advance` | 1 |
| `/api/sgtx/regulatory/pipeline/:changeId/reject` | 1 |
| `/api/sgtx/regulatory/pipeline/:changeId/rollback` | 2 |
| `/api/sgtx/regulatory/pipeline/:changeId/status` | 2 |
| `/api/sgtx/regulatory/pipeline/:changeId/steps` | 1 |
| `/api/sgtx/regulatory/pipeline/awaiting-approval` | 1 |
| `/api/sgtx/regulatory/pipeline/awaiting-deployment` | 1 |
| `/api/sgtx/regulatory/products` | 1 |
| `/api/sgtx/regulatory/snapshots` | 3 |
| `/api/sgtx/regulatory/snapshots/:id` | 6 |
| `/api/sgtx/regulatory/snapshots/active` | 1 |
| `/api/sgtx/regulatory/snapshots/for-trade` | 3 |
| `/api/sgtx/regulatory/snapshots/lock-trade` | 2 |
| `/api/sgtx/release/authorization` | 10 |
| `/api/sgtx/release/crl` | 2 |
| `/api/sgtx/release/signed-authorization` | 3 |
| `/api/sgtx/release/webhook` | 1 |
| `/api/sgtx/reverse-trade/adjustment` | 2 |
| `/api/sgtx/reverse-trade/authorize` | 2 |
| `/api/sgtx/road-corridor` | 3 |
| `/api/sgtx/road-corridor/:id` | 4 |
| `/api/sgtx/road-corridor/driver` | 1 |
| `/api/sgtx/road-corridor/shipment` | 1 |
| `/api/sgtx/road-corridor/shipment/:id` | 2 |
| `/api/sgtx/road-corridor/shipment/:id/border-crossing` | 1 |
| `/api/sgtx/road-corridor/shipment/:id/gps` | 1 |
| `/api/sgtx/road-corridor/vehicle` | 1 |
| `/api/sgtx/road/adapters` | 1 |
| `/api/sgtx/road/corridors` | 1 |
| `/api/sgtx/road/customs/operations` | 1 |
| `/api/sgtx/road/dispatch/authorize` | 1 |
| `/api/sgtx/road/documents/validate` | 1 |
| `/api/sgtx/road/drivers/validate` | 2 |
| `/api/sgtx/road/geofence-alerts` | 1 |
| `/api/sgtx/road/incidents` | 1 |
| `/api/sgtx/road/pod` | 1 |
| `/api/sgtx/road/reconciliation/run` | 1 |
| `/api/sgtx/road/seals` | 1 |
| `/api/sgtx/road/tir/:id` | 1 |
| `/api/sgtx/road/tir/apply` | 1 |
| `/api/sgtx/road/vehicles/validate` | 1 |
| `/api/sgtx/roro` | 3 |
| `/api/sgtx/roro/:id` | 3 |
| `/api/sgtx/roro/egypt-adapter` | 3 |
| `/api/sgtx/roro/unit/:id` | 1 |
| `/api/sgtx/roro/voyage` | 1 |
| `/api/sgtx/sandbox/reset` | 1 |
| `/api/sgtx/sar` | 2 |
| `/api/sgtx/sar/file` | 1 |
| `/api/sgtx/sar/filing-history` | 1 |
| `/api/sgtx/security/corridor-score` | 1 |
| `/api/sgtx/security/incident` | 1 |
| `/api/sgtx/security/incidents` | 2 |
| `/api/sgtx/seller/change-impact` | 1 |
| `/api/sgtx/seller/contract-readiness` | 1 |
| `/api/sgtx/seller/control-tower` | 1 |
| `/api/sgtx/seller/decision` | 1 |
| `/api/sgtx/seller/feasibility` | 1 |
| `/api/sgtx/seller/quote-viability` | 1 |
| `/api/sgtx/seller/quote/submit` | 1 |
| `/api/sgtx/service-capabilities` | 1 |
| `/api/sgtx/service-capabilities/:code` | 1 |
| `/api/sgtx/service-capabilities/match` | 1 |
| `/api/sgtx/settlement/approve` | 2 |
| `/api/sgtx/settlement/bank/fallback` | 2 |
| `/api/sgtx/settlement/bank/select` | 2 |
| `/api/sgtx/settlement/camt054` | 2 |
| `/api/sgtx/settlement/cancel` | 1 |
| `/api/sgtx/settlement/deferred-fees` | 1 |
| `/api/sgtx/settlement/dispatch` | 2 |
| `/api/sgtx/settlement/instructions` | 2 |
| `/api/sgtx/settlement/late-penalties` | 2 |
| `/api/sgtx/settlement/milestone-schedule` | 1 |
| `/api/sgtx/settlement/pain001` | 2 |
| `/api/sgtx/settlement/psp-recommend` | 1 |
| `/api/sgtx/settlement/reconcile` | 2 |
| `/api/sgtx/settlement/statement/:id/download` | 1 |
| `/api/sgtx/settlement/statements` | 2 |
| `/api/sgtx/settlement/swift-gpi` | 2 |
| `/api/sgtx/settlement/voice-approve` | 1 |
| `/api/sgtx/ship-quote/list` | 7 |
| `/api/sgtx/ship-quote/request` | 1 |
| `/api/sgtx/ship-quote/select` | 3 |
| `/api/sgtx/ship/bl-issue` | 1 |
| `/api/sgtx/shippers-declaration/list` | 2 |
| `/api/sgtx/shipping-schedules/search` | 2 |
| `/api/sgtx/shipping/export` | 1 |
| `/api/sgtx/signature-legality` | 1 |
| `/api/sgtx/signature-legality/requirements` | 1 |
| `/api/sgtx/signature-legality/validate` | 1 |
| `/api/sgtx/sla` | 1 |
| `/api/sgtx/smart-inbox` | 6 |
| `/api/sgtx/sovereign-nodes` | 1 |
| `/api/sgtx/sovereign-nodes/deploy` | 1 |
| `/api/sgtx/special-rate-manager` | 3 |
| `/api/sgtx/special-rate-manager/:id/approve` | 1 |
| `/api/sgtx/special-rate-manager/:id/revoke` | 1 |
| `/api/sgtx/special-rate-manager/active` | 1 |
| `/api/sgtx/status` | 4 |
| `/api/sgtx/task-center` | 1 |
| `/api/sgtx/tasks` | 4 |
| `/api/sgtx/tcn/compliance/check` | 1 |
| `/api/sgtx/tcn/corridor/:code` | 5 |
| `/api/sgtx/tcn/corridor/:code/eligibility` | 1 |
| `/api/sgtx/tcn/corridor/list` | 4 |
| `/api/sgtx/tcn/corridor/verify` | 1 |
| `/api/sgtx/tcn/government/node/register` | 1 |
| `/api/sgtx/tcn/roro-manifest` | 3 |
| `/api/sgtx/tcn/roro-manifest/:id` | 2 |
| `/api/sgtx/tcn/roro-manifest/roll-off` | 1 |
| `/api/sgtx/tcn/roro-manifest/roll-on` | 1 |
| `/api/sgtx/tcn/vessel-schedules` | 5 |
| `/api/sgtx/tcn/vessel-schedules/:id` | 2 |
| `/api/sgtx/tcn/vessel-schedules/book` | 2 |
| `/api/sgtx/tenants` | 9 |
| `/api/sgtx/terminal/event` | 1 |
| `/api/sgtx/terminal/events` | 1 |
| `/api/sgtx/terminal/integrations` | 2 |
| `/api/sgtx/threats` | 1 |
| `/api/sgtx/threats/mitigate` | 1 |
| `/api/sgtx/trade` | 6 |
| `/api/sgtx/trade-cost/calculate` | 1 |
| `/api/sgtx/trade-cost/landed` | 1 |
| `/api/sgtx/trade-cost/obligations` | 1 |
| `/api/sgtx/trade-events/list` | 1 |
| `/api/sgtx/trade-events/record` | 1 |
| `/api/sgtx/trade-finance/document` | 1 |
| `/api/sgtx/trade-finance/documents` | 2 |
| `/api/sgtx/trade-finance/verify` | 1 |
| `/api/sgtx/trade-memory/cron` | 1 |
| `/api/sgtx/trade-memory/payment-events` | 2 |
| `/api/sgtx/trade-request` | 9 |
| `/api/sgtx/trade-request/attribution` | 1 |
| `/api/sgtx/trade-request/completeness-map` | 1 |
| `/api/sgtx/trade-request/compliance-check` | 3 |
| `/api/sgtx/trade-request/documentation-requirements` | 4 |
| `/api/sgtx/trade-request/draft` | 3 |
| `/api/sgtx/trade-request/express-parse` | 1 |
| `/api/sgtx/trade-request/priority-profile` | 2 |
| `/api/sgtx/trade-request/readiness` | 2 |
| `/api/sgtx/trade-request/special-instructions` | 1 |
| `/api/sgtx/trade-request/why-asking` | 1 |
| `/api/sgtx/trade-route` | 1 |
| `/api/sgtx/trade/list` | 2 |
| `/api/sgtx/trade/modify-schedule` | 1 |
| `/api/sgtx/tradetrust/verify` | 5 |
| `/api/sgtx/transport/documents` | 4 |
| `/api/sgtx/transport/documents/:id` | 1 |
| `/api/sgtx/transport/documents/types-for-mode` | 1 |
| `/api/sgtx/transport/graphs` | 4 |
| `/api/sgtx/transport/graphs/:id` | 2 |
| `/api/sgtx/transport/landed-cost/:id` | 2 |
| `/api/sgtx/transport/landed-cost/compute` | 1 |
| `/api/sgtx/transport/landed-cost/sgtx-fee` | 1 |
| `/api/sgtx/transport/provider-validation` | 1 |
| `/api/sgtx/transport/provider-validation/commodity-auth` | 1 |
| `/api/sgtx/transport/provider-validation/expired` | 3 |
| `/api/sgtx/transport/provider-validation/fully-validated` | 1 |
| `/api/sgtx/transport/provider-validation/list` | 3 |
| `/api/sgtx/transport/provider-validation/route-auth` | 1 |
| `/api/sgtx/transport/provider-validation/validate` | 1 |
| `/api/sgtx/transport/providers/approve` | 1 |
| `/api/sgtx/transport/providers/authorized-commodity` | 1 |
| `/api/sgtx/transport/providers/authorized-route` | 1 |
| `/api/sgtx/transport/providers/can-see` | 1 |
| `/api/sgtx/transport/providers/relationships` | 6 |
| `/api/sgtx/transport/providers/trust-score` | 1 |
| `/api/sgtx/transport/providers/visible` | 2 |
| `/api/sgtx/transport/quotes` | 2 |
| `/api/sgtx/transport/quotes/:id` | 1 |
| `/api/sgtx/transport/quotes/request` | 1 |
| `/api/sgtx/tri` | 2 |
| `/api/sgtx/tri/cron` | 1 |
| `/api/sgtx/trust-flywheel` | 1 |
| `/api/sgtx/trust-passport/generate` | 2 |
| `/api/sgtx/trust-passport/public-key` | 2 |
| `/api/sgtx/trust-passport/revoke` | 1 |
| `/api/sgtx/trust-passport/share` | 5 |
| `/api/sgtx/trust-passport/verify` | 8 |
| `/api/sgtx/ustn-close` | 2 |
| `/api/sgtx/ustn-close/:ustn` | 1 |
| `/api/sgtx/ustn/archival` | 1 |
| `/api/sgtx/ustn/autocomplete` | 2 |
| `/api/sgtx/ustn/blockchain-proof` | 1 |
| `/api/sgtx/ustn/format` | 2 |
| `/api/sgtx/ustn/generate` | 1 |
| `/api/sgtx/ustn/lifecycle` | 2 |
| `/api/sgtx/ustn/master` | 1 |
| `/api/sgtx/ustn/qr` | 1 |
| `/api/sgtx/ustn/resolve` | 5 |
| `/api/sgtx/ustn/verify` | 3 |
| `/api/sgtx/valuation/calculate` | 1 |
| `/api/sgtx/valuation/dispute` | 1 |
| `/api/sgtx/valuation/disputes` | 2 |
| `/api/sgtx/valuation/market-price` | 1 |
| `/api/sgtx/voice/biometric/verify` | 1 |
| `/api/sgtx/voice/execute` | 3 |
| `/api/sgtx/voice/history` | 1 |
| `/api/sgtx/voice/interpret` | 2 |
| `/api/sgtx/voice/transcribe` | 1 |
| `/api/sgtx/workflow/advance` | 2 |
| `/api/sgtx/workflow/buyer` | 2 |
| `/api/sgtx/workflow/cfr` | 2 |
| `/api/sgtx/workflow/finance` | 2 |
| `/api/sgtx/workflow/negotiation` | 2 |
| `/api/sgtx/workflow/physical-execution` | 2 |
| `/api/sgtx/workflow/seller` | 2 |
| `/api/sgtx/workflow/service-provider` | 2 |
| `/api/sgtx/workflow/settlement` | 2 |
| `/api/sgtx/worldwide-routes/cron` | 2 |
| `/api/sgtx/worldwide-routes/learn` | 2 |
| `/api/sgtx/worldwide-routes/routes` | 1 |
| `/api/sgtx/worldwide-routes/stats` | 1 |
| `/api/sgtx/zk/price-proof` | 1 |
| `/api/sgtx/zk/reserve-proof` | 3 |
| `/api/sgtx/zk/status` | 2 |
| `/api/sgtx/zk/verify` | 1 |
| `/api/v1/auth/demo-login` | 5 |
| `/api/v1/auth/login` | 5 |
| `/api/v1/auth/logout` | 2 |
| `/api/v1/auth/mfa` | 3 |
| `/api/v1/auth/passkey` | 3 |
| `/api/v1/auth/passkey/challenge` | 1 |
| `/api/v1/auth/recovery` | 5 |
| `/api/v1/auth/refresh` | 2 |
| `/api/v1/auth/sso/authorize` | 2 |
| `/api/v1/auth/sso/callback` | 4 |
| `/api/v1/auth/sso/status` | 2 |
| `/api/v1/blueprint` | 2 |
| `/api/v1/constitution` | 3 |
| `/api/v1/employee/switch-context` | 1 |
| `/api/v1/gtid/resolve` | 3 |
| `/api/v1/identity/access` | 2 |
| `/api/v1/keys` | 3 |
| `/api/v1/kyb/tiers` | 3 |
| `/api/v1/onboarding/complete` | 2 |
| `/api/v1/onboarding/start` | 4 |
| `/api/v1/onboarding/step` | 2 |
| `/api/v1/onboarding/wizard` | 2 |
| `/api/v1/openapi.json` | 2 |
| `/api/v1/public-endpoints` | 2 |
| `/api/v1/reference/consolidated` | 2 |
| `/api/v1/release/authorization` | 1 |
| `/api/v1/release/crl` | 1 |
| `/api/v1/search` | 1 |
| `/api/v1/status` | 2 |
| `/api/v1/ustn/:ustn` | 8 |
| `/api/v1/ustn/format` | 3 |
| `/api/v1/ustn/track` | 5 |
| `/api/v1/verify/loom` | 1 |
| `/api/v1/verify/ustn` | 1 |
| `/api/v1/workflow/buyer` | 3 |
| `/api/v1/workflow/cfr` | 3 |
| `/api/v1/workflow/finance` | 3 |
| `/api/v1/workflow/negotiation` | 3 |
| `/api/v1/workflow/physical-execution` | 3 |
| `/api/v1/workflow/seller` | 3 |
| `/api/v1/workflow/service-provider` | 3 |
| `/api/v1/workflow/settlement` | 3 |
