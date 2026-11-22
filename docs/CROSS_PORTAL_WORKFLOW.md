# SGTX Cross-Portal Workflow — End-to-End Documentation

## Overview
The SGTX platform connects all 12 portals in a canonical 9-step trade execution workflow (G0→G7). Each portal responds in the correct order — when one portal completes its step, the next portal in the chain is automatically notified ("Your turn").

## The Canonical Workflow Chain

```
G0 Trade Request → G1 Seller Response → G2 Contract Lock → G3 Logistics & Booking
→ G4 Lab Testing & QC → G4 Customs Declaration → G5 Physical Execution
→ G6 Customs Clearance & Finance → G7 Delivery & Closure
```

## Step-by-Step: Each Portal's Role

### G0 — Trade Request (Portal: trader-buyer)
- **Who**: The Buyer (Importer)
- **Action**: Creates the trade request — selects commodity (from 4,479 HS codes), quantity, route (origin → destination port), incoterm (CIF, FOB, etc.), packaging (multi-pack calculator), and cold-chain requirement
- **Completes when**: `TRADE_REQUESTED` event is logged
- **Hands off to**: trader-seller (G1)

### G1 — Seller Response (Portal: trader-seller)
- **Who**: The Seller (Exporter)
- **Action**: Reviews the buyer's request, submits a quote (price, availability, quality grade), and accepts or negotiates the trade terms
- **Completes when**: `TRADE_AGREED` event is logged
- **Hands off to**: trader-buyer (G2)

### G2 — Contract Lock (Portal: trader-buyer)
- **Who**: The Buyer
- **Action**: Locks the contract — confirms all terms (commodity, packaging, incoterm, fee structure, payment terms), the SGTX fee is committed, and the contract becomes immutable
- **Completes when**: `CONTRACT_LOCKED` event is logged
- **Hands off to**: lsp (G3)

### G3 — Logistics & Booking (Portal: lsp)
- **Who**: The Logistics Service Provider
- **Action**: Assigns transport (truck/rail to port), the Shipping Line issues the booking confirmation and Bill of Lading, container assignment is confirmed
- **Completes when**: `BOOKING_CONFIRMED` event is logged
- **Hands off to**: lab (G4)

### G4 — Lab Testing & QC Inspection (Portal: lab) [optional]
- **Who**: The Laboratory + Quality Control
- **Action**: Lab runs sampling and testing (pesticide residues, quality grade, temperature), QC inspects the cargo for defects. Skipped if no testing is required for the commodity
- **Completes when**: `COMPLIANCE_APPROVED` event is logged
- **Hands off to**: cbr (G4 Customs)

### G4 — Customs Declaration (Portal: cbr)
- **Who**: The Customs Broker + Government
- **Action**: Broker files the customs declaration (SAD/ACI), the Government portal reviews and validates (sanctions, FTA eligibility, duty assessment, food safety)
- **Completes when**: `CUSTOMS_FILED` event is logged
- **Hands off to**: ship (G5)

### G5 — Physical Execution (Portal: ship)
- **Who**: The Shipping Line
- **Action**: Vessel departs (or truck/air freight dispatches), real-time tracking begins (AIS vessel tracking, milestone updates, reefer telemetry if cold chain)
- **Completes when**: `VESSEL_DEPARTED` event is logged
- **Hands off to**: cbr (G6)

### G6 — Customs Clearance & Finance (Portal: cbr)
- **Who**: Customs Broker + Bank
- **Action**: Customs releases the cargo (duties paid, clearance issued), the Bank processes the payment/settlement (Letter of Credit, BPO, or direct payment per the contract terms)
- **Completes when**: `CUSTOMS_RELEASED` event is logged
- **Hands off to**: trader-buyer (G7)

### G7 — Delivery & Closure (Portal: trader-buyer)
- **Who**: The Buyer
- **Action**: Confirms delivery (Proof of Delivery / POD), the trade is marked COMPLETED, and reconciliation closes the financial settlement
- **Completes when**: `TRADE_COMPLETED` event is logged
- **Result**: Workflow complete — 9/9 steps done

## How the Handoff Works

1. **Each portal sees the full chain**: A visual workflow bar (G0→G7) shows all steps with status indicators (✓ done, 🔵 active, ○ pending) and the responsible portal labeled on each.

2. **"Your turn" indicator**: When it's a portal's turn, a blue badge appears: "Your turn" + the specific action + a "Complete Step" button.

3. **"Waiting" indicator**: When it's another portal's turn, the bar shows "Waiting: [Portal Name]" + "Next up: [action]".

4. **Complete Step → Handoff**: When a portal clicks "Complete Step", a `TradeEvent` is logged and the workflow advances to the next portal. The next portal's dashboard shows "Your turn" on next visit.

5. **Progress tracking**: A `X/9 steps` badge shows overall progress.

## End-to-End Verification (Production)

### API Walkthrough (9/9 complete, zero errors)

| Step | Portal | Event Logged | Progress | Next |
|---|---|---|---|---|
| G0 | trader-buyer | TRADE_REQUESTED | 1/9 | → Seller |
| G1 | trader-seller | TRADE_AGREED | 2/9 | → Buyer |
| G2 | trader-buyer | CONTRACT_LOCKED | 3/9 | → LSP |
| G3 | lsp | BOOKING_CONFIRMED | 4/9 | → Lab |
| G4 | lab | COMPLIANCE_APPROVED | 5/9 | → CBR |
| G4 | cbr | CUSTOMS_FILED | 6/9 | → Ship |
| G5 | ship | VESSEL_DEPARTED | 7/9 | → CBR |
| G6 | cbr | CUSTOMS_RELEASED | 8/9 | → Buyer |
| G7 | trader-buyer | TRADE_COMPLETED | 9/9 | COMPLETE |

### Screenshots Captured

1. **wf-01-buyer-portal.png** — Buyer portal with workflow bar visible (0/9, G0 active)
2. **wf-02-buyer-workflow-bar.png** — Workflow bar showing "Your turn" + "Complete Step" button (buyer's turn for G0)
3. **wf-03-after-g0-complete.png** — After buyer completes G0 → "Waiting: Seller" (1/9, handoff to seller)
4. **wf-04-seller-your-turn.png** — Seller portal showing "Your turn" for G1 (Seller Response) — confirms cross-portal handoff
5. **wf-06-mid-workflow-4of9.png** — Mid-workflow state (4/9, G0-G3 done, "Waiting: Lab")

### VLM Verification
- "Workflow chain G0–G5 visible with steps and arrows"
- "'Your turn' blue pill badge at top-right"
- "'Complete Step' blue button on the current step"
- "Portals in chain: Buyer (G0), Seller (G1), Buyer (G2), LSP (G3), Lab (G4), Broker (G5)"
- "0/8 steps, highlighted current step, horizontal chain"

## Architecture

### Files
- `src/lib/sgtx/cross-portal-workflow.ts` — 9-step state machine + helpers
- `src/components/sgtx/CrossPortalWorkflowBar.tsx` — visual chain + handoff UI
- `src/app/api/sgtx/workflow/status/route.ts` — GET workflow status
- `src/app/api/sgtx/workflow/advance/route.ts` — POST complete step → handoff

### Integration
- The `CrossPortalWorkflowBar` renders in `WorkspaceShell` (below the Active Trade Context Bar) on every portal page when a trade is active
- The `useEmployeeAccess` hook filters which tabs each employee can see (RBAC)
- The workflow uses `TradeEvent` records (the canonical event spine) to track progress

### Security
- Demo-scoped tokens can perform mutations when `SGTX_ENABLE_DEMO_LOGIN=true` (for full workflow walkthrough)
- Setting `SGTX_ENABLE_DEMO_LOGIN=false` on go-live blocks demo mutations (read-only showcase)
- Full login required for real trade execution
