// SGTX Cross-Portal Workflow — Canonical trade execution chain
// =========================================================================
// Connects all 12 portals in the correct execution order. Each trade flows
// through these steps in sequence — when one portal completes its step,
// the next portal in the chain gets notified ("ready for you").
//
// The order mirrors the TradeEvent lifecycle (G0→G7) and maps each gate
// to the portal responsible for executing it.

export type WorkflowPortalId =
  | "trader-buyer" | "trader-seller" | "lsp" | "ship"
  | "lab" | "qc" | "cbr" | "bank" | "gov"
  // Station owners without a legacy chain step (WS-0.x ADM stations, WS-8.x MP
  // stations) — mapped by workflow/station-bridge STATION_OWNER_TO_PORTAL.
  | "admin" | "marketplace-partner";

export type StepStatus = "PENDING" | "ACTIVE" | "DONE" | "BLOCKED" | "SKIPPED";

export interface WorkflowStep {
  id: string;           // step key (e.g. "G0_REQUEST")
  gate: string;         // gate code (G0-G7)
  label: string;        // human-readable label
  portal: WorkflowPortalId; // responsible portal
  action: string;       // what the portal does
  eventType: string;    // TradeEvent type that marks this step done
  nextStep: string | null; // next step in the chain
  optional?: boolean;   // step can be skipped (e.g. lab if no testing needed)
}

// ── Optional-step skipping (Task 4-A) ───────────────────────────────────
// An optional step that is NOT applicable to a trade (e.g. G2B_FINANCING
// when buyerFinancingRequired=false) is not "done" — it is explicitly
// SKIPPED. The skip is recorded on the TradeEvent hash chain as a marker
// event: `${step.eventType}${STEP_SKIPPED_SUFFIX}` (e.g. FINANCING_APPROVED_SKIPPED).
// computeWorkflowStatus treats the marker as DONE-equivalent for chain
// progression but surfaces the step as "SKIPPED" so portals/UIs can
// distinguish a real completion from an explicit skip.
export const STEP_SKIPPED_SUFFIX = "_SKIPPED";

export function skipMarkerEventFor(step: WorkflowStep): string {
  return `${step.eventType}${STEP_SKIPPED_SUFFIX}`;
}

// ── Portal → tenant-type binding map (Task 4-A) ──────────────────────────
// Which Tenant.type values may execute steps owned by each portal.
// trader-buyer  → TRD with traderMode BUY|DUAL (checked at the call site,
//                and always satisfied when callerGtid === trade.buyerGtid)
// trader-seller → TRD with traderMode SELL|DUAL (same note, seller side)
// lsp → LSP, ship → SHIP, lab → LAB, qc → QC, cbr → CBR,
// bank → BANK|PFI, gov → GOV (gov owns no step; ADM/GOV may supervise any),
// admin → ADM, marketplace-partner → MKT (station-bridge owners, no legacy step).
const PORTAL_TENANT_TYPES: Record<WorkflowPortalId, string[]> = {
  "trader-buyer": ["TRD"],
  "trader-seller": ["TRD"],
  lsp: ["LSP"],
  ship: ["SHIP"],
  lab: ["LAB"],
  qc: ["QC"],
  cbr: ["CBR"],
  bank: ["BANK", "PFI"],
  gov: ["GOV"],
  admin: ["ADM"],
  "marketplace-partner": ["MKT"],
};

export function portalTenantTypes(portalId: string): string[] {
  const key = portalId as WorkflowPortalId;
  return PORTAL_TENANT_TYPES[key] ?? [];
}

// ── The canonical workflow chain (9 steps, G0→G7) ──────────────────────
export const WORKFLOW_CHAIN: WorkflowStep[] = [
  {
    id: "G0_REQUEST",
    gate: "G0",
    label: "Trade Request",
    portal: "trader-buyer",
    action: "Buyer creates the trade request (commodity, quantity, route, terms)",
    eventType: "TRADE_REQUESTED",
    nextStep: "G1_RESPONSE",
  },
  {
    id: "G1_RESPONSE",
    gate: "G1",
    label: "Seller Response",
    portal: "trader-seller",
    action: "Seller reviews the request, submits a quote, and accepts the trade",
    eventType: "TRADE_AGREED",
    nextStep: "G2_CONTRACT",
  },
  {
    id: "G2_CONTRACT",
    gate: "G2",
    label: "Contract Lock",
    portal: "trader-buyer",
    action: "Buyer locks the contract (terms, incoterm, fee, packaging confirmed)",
    eventType: "CONTRACT_LOCKED",
    nextStep: "G2B_FINANCING",
  },
  {
    id: "G2B_FINANCING",
    gate: "G2B",
    label: "Financing Request",
    portal: "bank",
    action: "Buyer requests trade financing (LC/BPO/advance) → Bank reviews + approves the facility",
    eventType: "FINANCING_APPROVED",
    nextStep: "G3_LOGISTICS",
    optional: true, // only if buyer marked buyerFinancingRequired=true in the trade request
  },
  {
    id: "G3_LOGISTICS",
    gate: "G3",
    label: "Logistics & Booking",
    portal: "lsp",
    action: "LSP assigns transport + Ship issues booking confirmation / B/L",
    eventType: "BOOKING_CONFIRMED",
    nextStep: "G4_LAB",
  },
  {
    id: "G4_LAB",
    gate: "G4",
    label: "Lab Testing",
    portal: "lab",
    action: "Lab runs sampling + testing (pesticide residues, quality grade, temperature)",
    eventType: "COMPLIANCE_APPROVED",
    nextStep: "G4B_QC",
    optional: true,
  },
  {
    id: "G4B_QC",
    gate: "G4B",
    label: "Third-Party QC Inspection",
    portal: "qc",
    action: "Third-party QC inspector verifies quality (SGS/Bureau Veritas — visual, packaging, quantity, defects)",
    eventType: "QC_INSPECTION_PASSED",
    nextStep: "G4_CUSTOMS",
    optional: true, // only if the buyer requested third-party QC in the trade request
  },
  {
    id: "G4_CUSTOMS",
    gate: "G4",
    label: "Customs Declaration",
    portal: "cbr",
    action: "Customs broker files the declaration (SAD/ACI) + government reviews",
    eventType: "CUSTOMS_FILED",
    nextStep: "G5_EXECUTION",
  },
  {
    id: "G5_EXECUTION",
    gate: "G5",
    label: "Physical Execution",
    portal: "ship",
    action: "Vessel departs / truck dispatched — tracking + milestones begin",
    eventType: "VESSEL_DEPARTED",
    nextStep: "G6_CLEARANCE",
  },
  {
    id: "G6_CLEARANCE",
    gate: "G6",
    label: "Customs Clearance & Finance",
    portal: "cbr",
    action: "Customs releases the cargo + Bank processes payment/settlement",
    eventType: "CUSTOMS_RELEASED",
    nextStep: "G7_DELIVERY",
  },
  {
    id: "G7_DELIVERY",
    gate: "G7",
    label: "Delivery & Closure",
    portal: "trader-buyer",
    action: "Buyer confirms delivery (POD) → trade completed + reconciled",
    eventType: "TRADE_COMPLETED",
    nextStep: null,
  },
];

// ── Helpers ─────────────────────────────────────────────────────────────

export function getStepById(id: string): WorkflowStep | undefined {
  return WORKFLOW_CHAIN.find(s => s.id === id);
}

export function getStepForPortal(portalId: string): WorkflowStep[] {
  return WORKFLOW_CHAIN.filter(s => s.portal === portalId);
}

export function getFirstStep(): WorkflowStep {
  return WORKFLOW_CHAIN[0];
}

// Given a list of completed TradeEvent types, compute the status of each step.
// Task 4-A: a `${eventType}_SKIPPED` marker event is DONE-equivalent for chain
// progression (successor steps become ACTIVE) but reports as "SKIPPED" so the
// step is never shown as falsely completed. This is the ONLY behavioral change
// to this function — existing callers read `.status` and treat "DONE" as before.
export function computeWorkflowStatus(completedEvents: string[]): {
  step: WorkflowStep;
  status: StepStatus;
}[] {
  return WORKFLOW_CHAIN.map(step => {
    if (completedEvents.includes(step.eventType)) {
      return { step, status: "DONE" as StepStatus };
    }
    if (completedEvents.includes(skipMarkerEventFor(step))) {
      return { step, status: "SKIPPED" as StepStatus };
    }
    // Check if all previous steps are done (or skipped, or optional)
    const prevSteps = WORKFLOW_CHAIN.slice(0, WORKFLOW_CHAIN.indexOf(step));
    const allPrevDone = prevSteps.every(s =>
      completedEvents.includes(s.eventType) ||
      completedEvents.includes(skipMarkerEventFor(s)) ||
      s.optional
    );
    return {
      step,
      status: allPrevDone ? ("ACTIVE" as StepStatus) : ("PENDING" as StepStatus),
    };
  });
}

// Which portal is currently active (has the ball)?
export function getActivePortal(completedEvents: string[]): WorkflowPortalId | null {
  const status = computeWorkflowStatus(completedEvents);
  const active = status.find(s => s.status === "ACTIVE");
  return active ? active.step.portal : null;
}

// What's the next portal after the current active one?
export function getNextPortal(completedEvents: string[]): WorkflowPortalId | null {
  const status = computeWorkflowStatus(completedEvents);
  const activeIdx = status.findIndex(s => s.status === "ACTIVE");
  if (activeIdx === -1 || activeIdx === status.length - 1) return null;
  return status[activeIdx + 1].step.portal;
}

// Is it this portal's turn?
export function isPortalTurn(portalId: string, completedEvents: string[]): boolean {
  const active = getActivePortal(completedEvents);
  return active === portalId;
}
