// @ts-nocheck
/**
 * SGTX Master Amendment — §68-73, §115 Exception + Recovery Engine
 * ===========================================================================
 *
 * Implements the §70 Exception Engine — the governed path for handling
 * any deviation from the expected transaction state. An exception is NOT
 * an error: it is a structured, SLA-tracked, recovery-path-tagged record
 * that says "something happened that requires governance action".
 *
 * §25 — Exception categories (orthogonal to severity):
 *   FINANCIAL        — payment failed, fee miscalc, FX loss
 *   DOCUMENT         — LC expired, BL revoked, CoO missing
 *   MILESTONE        — shipment delayed, customs late
 *   COMPLIANCE       — sanctions hit, SPS rejection, missing permit
 *   RECONCILIATION   — bank record vs SGTX record divergent
 *   EXECUTION        — goods rejected, partial delivery
 *   CLOSURE          — closure denied, blocker unresolvable
 *
 * §72 — Severity (1..5):
 *   1  Info            — informational only, no action required
 *   2  Operational    — needs action, no financial impact
 *   3  Financial       — has a financial impact (recovery needed)
 *   4  Suspension     — trade execution must pause
 *   5  Legal          — legal authority required (court, regulator)
 *
 * §70 — Resolution Actions (output of evaluation):
 *   CONTINUE              — proceed normally
 *   PAUSE                 — halt execution pending review
 *   ESCALATE              — escalate to higher authority
 *   RECONCILE             — trigger reconciliation
 *   CORRECT              — apply a corrective action
 *   COMPENSATE            — apply compensation
 *   REQUEST_AUTHORITY     — request external authority ruling
 *   CLOSE_WITH_EXCEPTION  — close the trade despite the exception
 *
 * §68 — Recovery Paths: governed pathways for recovering from an
 * exception. Each path is a named action with a target state.
 *
 * §69 — Causal Impact Analysis: when an event occurs, what other
 * obligations / domains are affected?
 *
 * §73 — SLA: detection → acknowledgment → resolution → escalation.
 *
 * §115 — Recovery actions are themselves governed events (recorded
 * in the canonical event spine).
 *
 * All DB calls are try/catch-wrapped with safe defaults — the engine
 * never throws synchronously into API routes.
 */

import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";
import { appendEvent } from "@/lib/sgtx/event-spine";

// ============ §25 Constants — exception categories ============

export const EXCEPTION_CATEGORIES = [
  "FINANCIAL",
  "DOCUMENT",
  "MILESTONE",
  "COMPLIANCE",
  "RECONCILIATION",
  "EXECUTION",
  "CLOSURE",
] as const;

export type ExceptionCategory = (typeof EXCEPTION_CATEGORIES)[number];

/**
 * §72 — Exception severity 1..5.
 */
export const EXCEPTION_SEVERITIES = [
  { level: 1, name: "INFO", description: "Informational only, no action required" },
  { level: 2, name: "OPERATIONAL", description: "Needs action, no financial impact" },
  { level: 3, name: "FINANCIAL", description: "Has a financial impact (recovery needed)" },
  { level: 4, name: "SUSPENSION", description: "Trade execution must pause" },
  { level: 5, name: "LEGAL", description: "Legal authority required (court, regulator)" },
] as const;

/**
 * §70 — Resolution Actions.
 */
export const RESOLUTION_ACTIONS = [
  "CONTINUE",
  "PAUSE",
  "ESCALATE",
  "RECONCILE",
  "CORRECT",
  "COMPENSATE",
  "REQUEST_AUTHORITY",
  "CLOSE_WITH_EXCEPTION",
] as const;

export type ResolutionAction = (typeof RESOLUTION_ACTIONS)[number];

/**
 * §68 — Governed recovery pathways. Each is a named, recoverable action
 * with a default target obligation state.
 */
export const RECOVERY_PATHS = [
  {
    path: "REROUTE_PAYMENT",
    description: "Reroute payment through a different PSP / bank rail",
    targetState: "PENDING",
    appliesTo: ["FINANCIAL"],
  },
  {
    path: "REISSUE_DOCUMENT",
    description: "Re-issue the document with corrections",
    targetState: "PENDING",
    appliesTo: ["DOCUMENT"],
  },
  {
    path: "RETRY_SUBMISSION",
    description: "Retry the failed submission after fix",
    targetState: "PENDING",
    appliesTo: ["MILESTONE", "COMPLIANCE"],
  },
  {
    path: "PARTIAL_RECONCILIATION",
    description: "Reconcile what can be reconciled, escalate the rest",
    targetState: "PARTIALLY_RESOLVED",
    appliesTo: ["RECONCILIATION"],
  },
  {
    path: "GOODS_RETURN",
    description: "Return goods to seller; reverse payment",
    targetState: "REVERSED",
    appliesTo: ["EXECUTION"],
  },
  {
    path: "REFUND_AND_CLOSE",
    description: "Refund the buyer and close the trade",
    targetState: "CLOSED",
    appliesTo: ["FINANCIAL", "EXECUTION"],
  },
  {
    path: "ESCALATE_AUTHORITY",
    description: "Escalate to external authority (court, regulator)",
    targetState: "ESCALATED",
    appliesTo: ["COMPLIANCE", "CLOSURE"],
  },
  {
    path: "COMPENSATE_AND_PROCEED",
    description: "Compensate the affected party and proceed",
    targetState: "COMPLETED",
    appliesTo: ["FINANCIAL", "MILESTONE"],
  },
  {
    path: "CLOSE_WITH_EXCEPTION",
    description: "Close the trade despite the open exception",
    targetState: "CLOSED",
    appliesTo: ["CLOSURE"],
  },
] as const;

/**
 * Exception lifecycle states.
 *
 * LOG-BASELINE FIX (2026-11-11, §31): the baseline requires a 9-state machine:
 * DETECTED, ACKNOWLEDGED, UNDER_ASSESSMENT, PROTECTIVE_ACTION_REQUIRED,
 * CORRECTIVE_ACTION_PENDING, WAITING_FOR_AUTHORIZATION, RESOLVED, CLOSED,
 * REOPENED. The legacy 6-state ladder (OPEN/ACKNOWLEDGED/IN_PROGRESS/
 * RESOLVED/ESCALATED/CLOSED) is retained for backward compatibility with
 * existing rows; CANONICAL_EXCEPTION_STATUSES is the canonical ladder new
 * code uses, and EXCEPTION_STATE_MAP maps legacy → canonical.
 */
export const EXCEPTION_STATUSES = [
  "OPEN",
  "ACKNOWLEDGED",
  "IN_PROGRESS",
  "RESOLVED",
  "ESCALATED",
  "CLOSED",
] as const;

export const CANONICAL_EXCEPTION_STATUSES = [
  "DETECTED",
  "ACKNOWLEDGED",
  "UNDER_ASSESSMENT",
  "PROTECTIVE_ACTION_REQUIRED",
  "CORRECTIVE_ACTION_PENDING",
  "WAITING_FOR_AUTHORIZATION",
  "RESOLVED",
  "CLOSED",
  "REOPENED",
] as const;
export type CanonicalExceptionStatus = (typeof CANONICAL_EXCEPTION_STATUSES)[number];

// Legacy → canonical mapping (read-time normalization).
export const EXCEPTION_STATE_MAP: Record<string, CanonicalExceptionStatus> = {
  OPEN: "DETECTED",
  ACKNOWLEDGED: "ACKNOWLEDGED",
  IN_PROGRESS: "UNDER_ASSESSMENT",
  ESCALATED: "WAITING_FOR_AUTHORIZATION",
  RESOLVED: "RESOLVED",
  CLOSED: "CLOSED",
};

// Canonical transition table (§31): linear progression with REOPENED branch
// from CLOSED/RESOLVED back into UNDER_ASSESSMENT.
export const CANONICAL_EXCEPTION_TRANSITIONS: Record<CanonicalExceptionStatus, CanonicalExceptionStatus[]> = {
  DETECTED: ["ACKNOWLEDGED", "UNDER_ASSESSMENT", "CLOSED"],
  ACKNOWLEDGED: ["UNDER_ASSESSMENT", "PROTECTIVE_ACTION_REQUIRED", "CLOSED"],
  UNDER_ASSESSMENT: ["PROTECTIVE_ACTION_REQUIRED", "CORRECTIVE_ACTION_PENDING", "WAITING_FOR_AUTHORIZATION", "RESOLVED", "CLOSED"],
  PROTECTIVE_ACTION_REQUIRED: ["CORRECTIVE_ACTION_PENDING", "UNDER_ASSESSMENT"],
  CORRECTIVE_ACTION_PENDING: ["WAITING_FOR_AUTHORIZATION", "UNDER_ASSESSMENT", "RESOLVED"],
  WAITING_FOR_AUTHORIZATION: ["RESOLVED", "CORRECTIVE_ACTION_PENDING"],
  RESOLVED: ["CLOSED", "REOPENED"],
  CLOSED: ["REOPENED"],
  REOPENED: ["UNDER_ASSESSMENT", "PROTECTIVE_ACTION_REQUIRED"],
};

// ── §31 mode-specific playbooks ───────────────────────────────────────────────
// "Generic 12/24/48-hour thresholds may be escalation parameters but cannot
//  substitute for recovery workflows." Each mode gets a playbook of ordered
//  recovery actions with owner + evidence requirements. The baseline names
//  these playbook coverage areas; each entry: { step, owner, evidence }.
export const MODE_EXCEPTION_PLAYBOOKS: Record<string, Array<{ step: string; owner: string; evidence: string }>> = {
  ROAD: [
    { step: "Stop safely; secure the scene; assess cargo/person risk", owner: "driver", evidence: "incident report + geolocation" },
    { step: "Notify carrier + insurer + (theft/accident) police", owner: "carrier ops", evidence: "notification log" },
    { step: "Protective action: replacement vehicle / reefer power / transloading plan", owner: "carrier ops + provider", evidence: "recovery instruction" },
    { step: "Revise ETA + assess cost impact + customer notice", owner: "control tower", evidence: "revised plan entry" },
    { step: "Governor authorization for material recovery action", owner: "governance", evidence: "governor decision" },
    { step: "Resolve + close with resolution evidence", owner: "ops manager", evidence: "resolution record" },
  ],
  SEA: [
    { step: "Confirm disruption with carrier (rollover/blank sailing/offload/omission)", owner: "carrier ops", evidence: "carrier notice" },
    { step: "Rebook options + downstream commitment reassessment", owner: "forwarder", evidence: "rebooking plan" },
    { step: "Demurrage/detention clock impact + free-time extension request", owner: "ops", evidence: "recalculation" },
    { step: "Customer notice + revised ETA + cost impact", owner: "control tower", evidence: "notice log" },
    { step: "Governor authorization for material rebooking", owner: "governance", evidence: "governor decision" },
    { step: "Resolve + close", owner: "ops manager", evidence: "resolution record" },
  ],
  AIR: [
    { step: "Confirm irregularity (offload/missed connection/security rejection)", owner: "airline/GHA", evidence: "irregularity record" },
    { step: "Rebook flight / protect perishable cargo priority", owner: "forwarder", evidence: "rebooking instruction" },
    { step: "Cold-chain/quality assessment when perishable", owner: "QC", evidence: "assessment report" },
    { step: "Customer notice + revised ETA", owner: "control tower", evidence: "notice log" },
    { step: "Resolve + close", owner: "ops manager", evidence: "resolution record" },
  ],
  RAIL: [
    { step: "Confirm disruption (wagon shortage/route disruption/interchange delay)", owner: "railway operator", evidence: "operator notice" },
    { step: "Alternative wagon / gauge-change / road-bridge plan", owner: "forwarder", evidence: "recovery plan" },
    { step: "Customer notice + revised ETA", owner: "control tower", evidence: "notice log" },
    { step: "Resolve + close", owner: "ops manager", evidence: "resolution record" },
  ],
  RORO: [
    { step: "Confirm damage/identity issue at terminal or vessel", owner: "terminal/stevedore", evidence: "inspection report + photos" },
    { step: "Insurance claim linkage + protective custody of vehicle keys", owner: "ops", evidence: "claim reference" },
    { step: "Customer/owner notice", owner: "control tower", evidence: "notice log" },
    { step: "Resolve + close", owner: "ops manager", evidence: "resolution record" },
  ],
  FERRY: [
    { step: "Confirm sailing disruption/cutoff miss", owner: "ferry operator", evidence: "operator notice" },
    { step: "Rebook next sailing + protective custody of cargo", owner: "forwarder", evidence: "rebooking + custody record" },
    { step: "Resolve + close", owner: "ops manager", evidence: "resolution record" },
  ],
  BARGE: [
    { step: "Confirm waterway restriction/navigation hold", owner: "barge operator", evidence: "operator notice" },
    { step: "Alternative transshipment plan", owner: "forwarder", evidence: "recovery plan" },
    { step: "Resolve + close", owner: "ops manager", evidence: "resolution record" },
  ],
  WAREHOUSE: [
    { step: "Confirm discrepancy (shortage/damage/quarantine)", owner: "warehouse operator", evidence: "receiving report" },
    { step: "Quarantine/segregate affected stock", owner: "warehouse operator", evidence: "location record" },
    { step: "Claim linkage + revised inventory", owner: "ops", evidence: "claim + adjustment" },
    { step: "Resolve + close", owner: "ops manager", evidence: "resolution record" },
  ],
  CUSTOMS: [
    { step: "Confirm hold/examination/additional-doc request", owner: "customs representative", evidence: "authority notice" },
    { step: "Provide requested docs / attend examination", owner: "broker", evidence: "submission record" },
    { step: "Assessment payment through official channel (spot — §2)", owner: "payer", evidence: "official receipt" },
    { step: "Release confirmation + resolve", owner: "ops manager", evidence: "release record" },
  ],
  MULTIMODAL: [
    { step: "Locate the failing leg + confirm with its provider", owner: "control tower", evidence: "leg status" },
    { step: "Per-leg recovery per that mode's playbook", owner: "leg provider", evidence: "mode playbook steps" },
    { step: "Cross-leg custody continuity plan at the boundary", owner: "control tower", evidence: "custody plan" },
    { step: "Resolve + close", owner: "ops manager", evidence: "resolution record" },
  ],
};

// ── §16 ROAD exception playbooks (17 scenario-specific playbooks) ──────────────
// Baseline §16 ("Trucking exceptions and international road"): playbooks must
// cover breakdown, accident, cargo shift/damage, theft/attempted theft,
// reefer failure, temperature excursion, seal discrepancy, route deviation,
// driver unavailability, vehicle replacement, border delay/closure,
// inspection, missed appointment, terminal rejection, traffic, fuel
// shortage and unsafe conditions — each with owner, severity/safety-cargo
// risk, immediate protective action, evidence, notification, escalation,
// revised ETA, cost impact, authorization and resolution. The generic ROAD
// entry in MODE_EXCEPTION_PLAYBOOKS above is retained verbatim (generic
// ladder); the 17 entries below are the scenario-specific playbooks the
// baseline requires. Every resolutionEvidence field names concrete
// artifacts (document + reference + hash class), so closure is evidence-
// gated, not self-declared.
export type RoadExceptionScenario =
  | "ROAD_BREAKDOWN"
  | "ROAD_ACCIDENT"
  | "ROAD_TIRE_FAILURE"
  | "ROAD_REEFER_FAILURE"
  | "ROAD_THEFT"
  | "ROAD_CARGO_DAMAGE"
  | "ROAD_DRIVER_UNAVAILABLE"
  | "ROAD_VEHICLE_REPLACEMENT"
  | "ROAD_MISSED_APPOINTMENT"
  | "ROAD_TERMINAL_REJECTION"
  | "ROAD_TRAFFIC_DELAY"
  | "ROAD_FUEL_SHORTAGE"
  | "ROAD_UNSAFE_CONDITIONS"
  | "ROAD_BORDER_QUEUE"
  | "ROAD_WEIGHT_VIOLATION"
  | "ROAD_DOCUMENT_MISSING"
  | "ROAD_DRIVER_UNREACHABLE";

/** §16 — one scenario-specific road exception playbook. */
export interface RoadScenarioPlaybook {
  code: RoadExceptionScenario;
  /** What happened (scenario description). */
  scenario: string;
  /** §16 immediate protective action (life/cargo/security first). */
  immediateProtectiveAction: string;
  /** §16 owner (role accountable for executing the playbook). */
  ownerRole: string;
  /** §16 authority-to-act boundary (who may act without escalation). */
  authorityToAct: string;
  /** §16 revised-ETA guidance. */
  revisedEtaGuidance: string;
  /** §16 cost impact summary. */
  costImpact: string;
  /** §16 authorization needed for material actions. */
  authorization: string;
  /** §16 resolution evidence — the concrete named artifacts (document,
   * reference, hash class) closure requires; evidence-gated, not
   * self-declared. */
  resolutionEvidence: string[];
}

export const ROAD_EXCEPTION_PLAYBOOKS: Record<string, RoadScenarioPlaybook> = {
  ROAD_BREAKDOWN: {
    code: "ROAD_BREAKDOWN",
    scenario: "Mechanical breakdown of tractor/trailer in transit (engine, gearbox, axle, electrical)",
    immediateProtectiveAction: "Stop at nearest safe parking; hazard lighting + warning triangle; secure load against shift; for temperature-controlled cargo connect emergency power within 30 minutes",
    ownerRole: "Driver + carrier operations (dispatch)",
    authorityToAct: "Carrier ops may order roadside repair/towing without prior approval; repairs estimated > 2h require LSP dispatch sign-off",
    revisedEtaGuidance: "Recalculate ETA from the confirmed workshop estimate (include towing + post-repair road test); broadcast revised ETA to the control tower within 1h of the breakdown",
    costImpact: "Towing + roadside repair + driver overtime; reefer loads add emergency genset hourly cost; demurrage exposure if a gate-in slot is missed",
    authorization: "Minor repair = carrier ops; above repair threshold or cargo-risk actions = LSP + governor",
    resolutionEvidence: [
      "Workshop repair order + invoice",
      "Towing receipt",
      "Breakdown geolocation pin (telematics)",
      "Revised ETA entry in the control tower",
      "Driver statement",
    ],
  },
  ROAD_ACCIDENT: {
    code: "ROAD_ACCIDENT",
    scenario: "Collision, overturning or personal injury involving the carrying vehicle",
    immediateProtectiveAction: "Life safety first — call emergency services + police; do NOT move cargo before police release; photograph scene, vehicle and seal before anything is touched",
    ownerRole: "Driver → carrier ops → insurer",
    authorityToAct: "Police control the scene; no party may move cargo before police release; insurer surveyor required before transloading",
    revisedEtaGuidance: "ETA suspended until police release + transloading plan is confirmed; issue a force-major delay notice to the control tower",
    costImpact: "Insurance deductible + cargo claim exposure + replacement transport; potential total-loss scenario",
    authorization: "Governor + insurer must authorize transloading/claim; police report is mandatory",
    resolutionEvidence: [
      "Police report number + certified copy",
      "Insurer notice reference within policy deadline",
      "Scene + vehicle photo set with hash",
      "Seal photo hash taken before any movement",
      "Transloading EIR if cargo was moved",
    ],
  },
  ROAD_TIRE_FAILURE: {
    code: "ROAD_TIRE_FAILURE",
    scenario: "Tyre blowout or multiple-tyre failure on tractor/trailer",
    immediateProtectiveAction: "Controlled stop; wheel chock; change tyre using vehicle spare or vetted roadside service; walk-around check for load shift + axle-load distribution after the change",
    ownerRole: "Driver + carrier maintenance",
    authorityToAct: "Driver may change a tyre with the vehicle spare; commercial roadside service requires carrier dispatch approval",
    revisedEtaGuidance: "Typically a 1-2h delay — recalculate ETA after service confirmation; monitor remaining tread temperature on the continued run",
    costImpact: "Tyre cost + service call-out; minor unless load-shift damage is detected on the walk-around",
    authorization: "Carrier ops (minor authority); governor not required",
    resolutionEvidence: [
      "Tyre service receipt + invoice",
      "Post-change walk-around photo set",
      "Load-shift check note in CMR remarks",
    ],
  },
  ROAD_REEFER_FAILURE: {
    code: "ROAD_REEFER_FAILURE",
    scenario: "Refrigeration unit failure on temperature-controlled cargo (set-point deviation risk)",
    immediateProtectiveAction: "Connect the emergency genset or a portable reefer unit immediately; if unavailable, transload into a sound reefer unit within the commodity's out-of-refrigeration tolerance; record the continuous temperature trace throughout",
    ownerRole: "Carrier ops + cold-chain controller",
    authorityToAct: "Emergency genset / portable reefer is pre-authorized for the carrier (no prior approval — cold chain protects first); transloading requires LSP + QC witness",
    revisedEtaGuidance: "Recalculate ETA including genset mobilization time; cold-chain cargo gets priority re-dispatch over general freight",
    costImpact: "Salvage value at risk per hour of cold-chain breach + genset/portable reefer hire + QC re-inspection fee; claim exposure rises with each breach hour",
    authorization: "Emergency protective action pre-authorized; material transload/claim = governor + insurer",
    resolutionEvidence: [
      "Continuous temperature download + breach log",
      "Emergency genset / portable reefer hire receipt",
      "QC re-inspection certificate",
      "Transloading EIR if applicable",
    ],
  },
  ROAD_THEFT: {
    code: "ROAD_THEFT",
    scenario: "Cargo or equipment theft, or attempted theft with a broken/missing seal",
    immediateProtectiveAction: "Preserve the scene; photograph the seal BEFORE removal; notify police AND insurer within 1 hour with cargo manifest + seal number; never continue transit with a broken seal before replacement + inspection",
    ownerRole: "Driver → carrier ops → security officer",
    authorityToAct: "Police + insurer notification within 1h is mandatory; carrier may order seal replacement only after police release + QC inspection",
    revisedEtaGuidance: "ETA suspended until police release + shortfall assessment; issue theft notice to control tower + consignee",
    costImpact: "Stolen cargo value + insurance claim + investigation delay costs; possible whole-shipment replacement",
    authorization: "Governor + insurer; police investigation may hold the cargo",
    resolutionEvidence: [
      "Police report reference filed within 1h",
      "Insurer notice reference within 1h",
      "Seal photo hash taken before removal",
      "Cargo manifest copy",
      "Post-inspection shortfall/tally report",
    ],
  },
  ROAD_CARGO_DAMAGE: {
    code: "ROAD_CARGO_DAMAGE",
    scenario: "In-transit cargo damage, load shift, leakage or contamination discovered at a checkpoint or self-inspection",
    immediateProtectiveAction: "Stop and stabilize; segregate damaged units; photograph damage + seal; QC assessment before any further movement decision",
    ownerRole: "Driver → carrier ops + QC inspector",
    authorityToAct: "Carrier ops may stabilize/secure the load; disposal/salvage/transload requires a QC verdict + insurer",
    revisedEtaGuidance: "Recalculate ETA after the QC assessment; the undamaged portion may continue under a partial-delivery note",
    costImpact: "Damage ratio × cargo value + salvage credit + partial-delivery handling + claim deductible",
    authorization: "QC + insurer for claim; governor for material write-off",
    resolutionEvidence: [
      "QC damage certificate with photo hashes",
      "Seal photo hash",
      "Insurer notice reference",
      "Partial-delivery CMR annotations",
    ],
  },
  ROAD_DRIVER_UNAVAILABLE: {
    code: "ROAD_DRIVER_UNAVAILABLE",
    scenario: "Driver illness, driving/rest-hours limit exhaustion, licence issue or abandonment en route",
    immediateProtectiveAction: "Secure the vehicle at monitored/safe parking; verify load security + reefer running state; mobilize a replacement driver",
    ownerRole: "Carrier dispatch",
    authorityToAct: "Carrier dispatch may mobilize a replacement; the replacement MUST pass the §12 driver qualification gate (licence validity, rest hours, visas, DG certificate where applicable) before moving the vehicle",
    revisedEtaGuidance: "ETA = mobilization time + mandatory rest window; an out-of-hours driver must never be allowed to continue",
    costImpact: "Second driver wage + deadhead mileage + secure-parking fees + reefer fuel burn during standby",
    authorization: "Carrier ops; governor only when the delay is SLA-critical",
    resolutionEvidence: [
      "§12 driver qualification check record (DQC ref) for the replacement driver",
      "Replacement driver licence validity + rest-hours verification printout",
      "Standby/secure parking receipt",
      "Dispatch log with timestamps",
    ],
  },
  ROAD_VEHICLE_REPLACEMENT: {
    code: "ROAD_VEHICLE_REPLACEMENT",
    scenario: "Planned or forced tractor/trailer exchange requiring an equipment interchange",
    immediateProtectiveAction: "Perform an EIR (Equipment Interchange Receipt) at the swap point per §14 equipment-interchange rules with a photo condition record; verify seal continuity across the swap",
    ownerRole: "Carrier ops + depot/interchange partner",
    authorityToAct: "Carrier ops may order the swap; the EIR is mandatory at interchange; any seal change requires inspection + the new seal number logged",
    revisedEtaGuidance: "Recalculate ETA including the interchange leg; confirm reefer set-point continuity when a reefer trailer is swapped",
    costImpact: "Interchange fee + possible deadhead; a reefer swap adds pre-cool + PTI check cost",
    authorization: "Carrier ops (operational); governor for cost-material swaps",
    resolutionEvidence: [
      "EIR at swap point (§14) with condition codes + photo hashes",
      "Old + new seal numbers logged at the interchange",
      "Reefer PTI record when temperature-controlled",
    ],
  },
  ROAD_MISSED_APPOINTMENT: {
    code: "ROAD_MISSED_APPOINTMENT",
    scenario: "Missed port terminal or warehouse appointment window (late arrival or cut-off miss)",
    immediateProtectiveAction: "Rebook the earliest slot within free time; if no slot within free time exists, request a free-time extension immediately; divert to safe holding only if rebooking fails",
    ownerRole: "LSP/control-tower scheduler",
    authorityToAct: "Scheduler may rebook autonomously; free-time extension requests go to the terminal/warehouse authority",
    revisedEtaGuidance: "ETA = new appointment slot; publish the new gate-in plan and flag the demurrage clock start",
    costImpact: "Demurrage/detention risk once free time expires + storage + possible re-booking fee",
    authorization: "LSP ops; governor if the demurrage exposure is material",
    resolutionEvidence: [
      "Rebooking confirmation + slot number",
      "Free-time extension approval (or the rejection notice)",
      "Demurrage clock entry with timestamps",
    ],
  },
  ROAD_TERMINAL_REJECTION: {
    code: "ROAD_TERMINAL_REJECTION",
    scenario: "Terminal/warehouse gate refusal — overweight, seal mismatch or documentation/booking mismatch at check-in",
    immediateProtectiveAction: "Divert to the nearest safe parking (never queue obstructing the gate); root-cause the refusal (re-weigh, seal check, document correction) before any re-attempt",
    ownerRole: "Carrier ops + LSP document controller",
    authorityToAct: "Carrier ops may divert; re-attempt requires the corrected root cause; an overweight fix may require load redistribution or a permit (see ROAD_WEIGHT_VIOLATION)",
    revisedEtaGuidance: "ETA = fix time + next gate slot; re-book the slot only after the root cause is closed",
    costImpact: "Diversion/waiting cost + possible VGM re-weigh fee + demurrage risk if the slot is lost",
    authorization: "LSP ops; terminal acceptance authority for re-entry",
    resolutionEvidence: [
      "Gate refusal slip / EDI message copy",
      "Re-weigh certificate when overweight",
      "Corrected document set + re-book confirmation",
      "Safe-parking receipt for the diversion",
    ],
  },
  ROAD_TRAFFIC_DELAY: {
    code: "ROAD_TRAFFIC_DELAY",
    scenario: "Traffic congestion or roadworks delaying transit",
    immediateProtectiveAction: "No cargo action — recompute ETA from live traffic/telematics; notify the control tower when a projected SLA breach appears",
    ownerRole: "Control tower / dispatch",
    authorityToAct: "None needed for plain ETA recalculation; escalate to LSP ops only on projected SLA breach or missed cut-off",
    revisedEtaGuidance: "Auto-recalculate ETA and publish the update; tag the delay cause code CONGESTION for the SLA clock",
    costImpact: "Usually time-only; driver overtime if a night-driving ban forces a stop",
    authorization: "Not required for ETA recalculation; LSP ops on SLA breach",
    resolutionEvidence: [
      "Telematics ETA recalculation record + CONGESTION cause code",
      "Control-tower notification log",
    ],
  },
  ROAD_FUEL_SHORTAGE: {
    code: "ROAD_FUEL_SHORTAGE",
    scenario: "Fuel or AdBlue shortage threatening run-out before the next fuelling point",
    immediateProtectiveAction: "Plan the nearest compatible station; if the driver lacks funds, issue a fuel advance through the minor-authority path; for AdBlue, stop before engine derating begins",
    ownerRole: "Carrier dispatch",
    authorityToAct: "Minor authority — fuel advance approval by carrier ops / LSP within the petty-cash band; no governor involvement",
    revisedEtaGuidance: "ETA + detour to the station; monitor derating margin when the AdBlue level is critical",
    costImpact: "Fuel advance amount + station price premium when remote",
    authorization: "Minor authority — fuel advance (carrier ops); the spend must be documented",
    resolutionEvidence: [
      "Fuel advance approval (minor-authority record)",
      "Station invoice/receipt with litres + price",
      "Odometer reading at fuelling",
    ],
  },
  ROAD_UNSAFE_CONDITIONS: {
    code: "ROAD_UNSAFE_CONDITIONS",
    scenario: "Unsafe weather, security threat or road closure making continued transit dangerous",
    immediateProtectiveAction: "Stop safely — never proceed into unsafe conditions; driver safety overrides delivery SLA; park at a secure location and monitor the condition source",
    ownerRole: "Driver → carrier ops → governor",
    authorityToAct: "The driver has unconditional authority to stop (no approval needed to stop); the resumption decision is carrier ops + governor when cargo/SLA exposure is material",
    revisedEtaGuidance: "ETA suspended while unsafe; recalculate on resumption; raise the force-majeure flag when the condition is an authority-declared event",
    costImpact: "Waiting time + possible secure storage; force-majeure may reallocate cost; SLA relief documentation",
    authorization: "Governor for material protective action/SLA relief; the driver's stop decision needs none",
    resolutionEvidence: [
      "Authority closure notice / weather advisory copy",
      "Stop + resume timestamps from telematics",
      "Force-majeure declaration if invoked",
    ],
  },
  ROAD_BORDER_QUEUE: {
    code: "ROAD_BORDER_QUEUE",
    scenario: "Excessive dwell at a border crossing queue (customs/transit queue)",
    immediateProtectiveAction: "Escalate to the customs playbook (§16 corridor queue profile); track queue position; request a transit-shed inspection slot if the unit is selected",
    ownerRole: "Customs representative / broker at the border",
    authorityToAct: "The customs authority controls the queue; the broker may pre-lodge transit documents to shorten dwell",
    revisedEtaGuidance: "ETA + queue telemetry; update against the border crossing time moving average",
    costImpact: "Demurrage risk when destination free time is consumed by the delay + driver waiting cost + possible escort fees",
    authorization: "Customs authority; LSP ops for any re-route decision",
    resolutionEvidence: [
      "Queue entry/exit timestamps + border authority reference",
      "Transit document set (T1/TIR as applicable) with stamps",
    ],
  },
  ROAD_WEIGHT_VIOLATION: {
    code: "ROAD_WEIGHT_VIOLATION",
    scenario: "Axle or total weight violation detected at a checkpoint weighbridge or terminal re-weigh",
    immediateProtectiveAction: "Stop legally; redistribute the load within axle limits OR obtain the special/overweight permit before moving; never continue overloaded",
    ownerRole: "Carrier ops + compliance",
    authorityToAct: "The legal authority (road police/transport authority) releases the vehicle; load redistribution is carrier ops + shipper coordination",
    revisedEtaGuidance: "ETA + redistribution time (or permit issuance time); re-weigh before resumption",
    costImpact: "Fine/penalty + redistribution labour + possible permit fee + re-weigh cost",
    authorization: "Legal authority + carrier ops; governor when the fine/exposure is material",
    resolutionEvidence: [
      "Weighbridge ticket before + after",
      "Penalty/notice reference",
      "Load redistribution record or overweight permit copy",
    ],
  },
  ROAD_DOCUMENT_MISSING: {
    code: "ROAD_DOCUMENT_MISSING",
    scenario: "Missing or invalid permit, CMR/waybill or transit document discovered at a border/checkpoint",
    immediateProtectiveAction: "Transmit the missing document electronically where the authority accepts e-docs; otherwise re-issue through the issuing authority before the border; stop — never cross without the document set",
    ownerRole: "LSP document controller / broker",
    authorityToAct: "The issuing authority re-issues permits; the carrier may not proceed without the complete document set",
    revisedEtaGuidance: "ETA + document re-issue latency; re-plan the border slot if the window is lost",
    costImpact: "Expedite/re-issue fee + waiting at border + downstream demurrage risk",
    authorization: "Issuing authority + LSP ops; governor when SLA-critical",
    resolutionEvidence: [
      "Re-issued permit/CMR with authority stamp + hash",
      "Transmission log",
      "Border re-presentation acknowledgment",
    ],
  },
  ROAD_DRIVER_UNREACHABLE: {
    code: "ROAD_DRIVER_UNREACHABLE",
    scenario: "Driver unreachable past the expected check-in (welfare/communication lost)",
    immediateProtectiveAction: "Welfare-check escalation ladder: 30 min no contact → call driver + carrier dispatch attempts; 2h → next-of-kin + telematics welfare check + police welfare request; 6h → formal police welfare/missing-person escalation",
    ownerRole: "Carrier ops duty officer",
    authorityToAct: "Duty-of-care escalation may involve police at the 2h/6h marks; cargo status must never be assumed without welfare confirmation",
    revisedEtaGuidance: "ETA marked UNREACHABLE; recalculate only after contact is re-established",
    costImpact: "Escalation costs are minor; the primary exposure is driver welfare + cargo security",
    authorization: "Duty-of-care authority overrides commercial secrecy (driver welfare first); governor informed",
    resolutionEvidence: [
      "Contact-attempt log with timestamps (30min/2h/6h welfare ladder)",
      "Telematics last-known position record",
      "Police welfare/missing-person reference if invoked",
      "Driver confirmation once reached",
    ],
  },
};

/** §16 — the 17 road exception incident type codes (canonical order). */
export const ROAD_EXCEPTION_INCIDENT_TYPES: string[] = [
  "ROAD_BREAKDOWN",
  "ROAD_ACCIDENT",
  "ROAD_TIRE_FAILURE",
  "ROAD_REEFER_FAILURE",
  "ROAD_THEFT",
  "ROAD_CARGO_DAMAGE",
  "ROAD_DRIVER_UNAVAILABLE",
  "ROAD_VEHICLE_REPLACEMENT",
  "ROAD_MISSED_APPOINTMENT",
  "ROAD_TERMINAL_REJECTION",
  "ROAD_TRAFFIC_DELAY",
  "ROAD_FUEL_SHORTAGE",
  "ROAD_UNSAFE_CONDITIONS",
  "ROAD_BORDER_QUEUE",
  "ROAD_WEIGHT_VIOLATION",
  "ROAD_DOCUMENT_MISSING",
  "ROAD_DRIVER_UNREACHABLE",
];

/**
 * §16 — tolerant scenario-code normalization: uppercases and strips
 * non-alphanumerics (underscores, hyphens, spaces, dots), so
 * "road_reefer_failure", "Road-Reefer-Failure" and "roadreeferfailure"
 * all resolve to ROAD_REEFER_FAILURE. A missing ROAD_ prefix is tolerated
 * ("reefer_failure" → ROAD_REEFER_FAILURE). Returns the canonical code or
 * null when nothing matches.
 */
export function normalizeRoadScenarioCode(raw: string): RoadExceptionScenario | null {
  const key = String(raw || "")
    .toUpperCase()
    .replace(/[^A-Z]/g, "");
  if (!key) return null;
  const index = ROAD_EXCEPTION_INCIDENT_TYPES.findIndex((c) => c.replace(/_/g, "") === key);
  if (index >= 0) return ROAD_EXCEPTION_INCIDENT_TYPES[index] as RoadExceptionScenario;
  if (!key.startsWith("ROAD")) {
    const prefixed = ROAD_EXCEPTION_INCIDENT_TYPES.findIndex(
      (c) => c.replace(/_/g, "") === `ROAD${key}`,
    );
    if (prefixed >= 0) return ROAD_EXCEPTION_INCIDENT_TYPES[prefixed] as RoadExceptionScenario;
  }
  return null;
}

/**
 * §16 — get the scenario-specific playbook for a road exception code.
 * Tolerant lookup (see normalizeRoadScenarioCode); returns null when the
 * code is not one of the 17 road scenarios.
 */
export function getRoadPlaybook(scenarioCode: string): RoadScenarioPlaybook | null {
  const normalized = normalizeRoadScenarioCode(scenarioCode);
  if (!normalized) return null;
  return ROAD_EXCEPTION_PLAYBOOKS[normalized] ?? null;
}

/**
 * Default SLA hours by severity (§73).
 */
export const DEFAULT_SLA_HOURS: Record<number, {
  detection: number;
  acknowledgment: number;
  resolution: number;
  escalation: number;
}> = {
  1: { detection: 24, acknowledgment: 48, resolution: 168, escalation: 336 },
  2: { detection: 8, acknowledgment: 24, resolution: 72, escalation: 144 },
  3: { detection: 4, acknowledgment: 8, resolution: 48, escalation: 96 },
  4: { detection: 1, acknowledgment: 4, resolution: 24, escalation: 48 },
  5: { detection: 1, acknowledgment: 2, resolution: 12, escalation: 24 },
};

// ============ Types ============

export interface RaiseExceptionInput {
  ustn?: string | null;
  exceptionCategory: string;
  exceptionType: string;
  severity?: number;
  triggeringEvent?: string | null;
  currentStateVector?: Record<string, any> | null;
  policyApplied?: string | null;
  affectedScope?: string[] | null;
  notes?: string | null;
  raisedBy?: string | null;
}

export interface ExceptionEventRow {
  id: string;
  exceptionId: string;
  ustn?: string | null;
  exceptionCategory: string;
  exceptionType: string;
  severity: number;
  triggeringEvent?: string | null;
  currentStateVector?: string | null;
  policyApplied?: string | null;
  resolutionAction?: string | null;
  affectedScope?: string | null;
  detectionDeadline?: Date | null;
  acknowledgmentDeadline?: Date | null;
  resolutionTarget?: Date | null;
  escalationDeadline?: Date | null;
  status: string;
  acknowledgedBy?: string | null;
  acknowledgedAt?: Date | null;
  resolvedBy?: string | null;
  resolvedAt?: Date | null;
  resolutionNotes?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CausalImpact {
  eventType: string;
  ustn?: string | null;
  affectedDomains: string[];
  affectedObligationTypes: string[];
  affectedExceptionCategories: string[];
  propagationPaths: string[];
  severityEscalation: number;
}

export interface RecoveryPathOption {
  path: string;
  description: string;
  targetState: string;
  appliesTo: string[];
  recommended: boolean;
}

// ============ §70.0 Pure helpers ============

/**
 * Pure: generate an exceptionId in the form:
 *   EX-{ustn8}-{YYYYMMDDHHMMSS}-{RANDOM6}
 */
export function generateExceptionId(
  ustn?: string | null,
  when?: Date,
): string {
  const u = (ustn || "GLOBAL").slice(0, 8).toUpperCase();
  const t = when || new Date();
  const pad = (n: number, w = 2) => String(n).padStart(w, "0");
  const ts =
    `${t.getUTCFullYear()}${pad(t.getUTCMonth() + 1)}${pad(t.getUTCDate())}` +
    `${pad(t.getUTCHours())}${pad(t.getUTCMinutes())}${pad(t.getUTCSeconds())}`;
  const r = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `EX-${u}-${ts}-${r}`;
}

/**
 * Pure: derive default SLA deadlines for a given severity (§73).
 * Returns absolute Date values relative to now.
 */
export function deriveSlaDeadlines(severity: number, from?: Date): {
  detectionDeadline: Date;
  acknowledgmentDeadline: Date;
  resolutionTarget: Date;
  escalationDeadline: Date;
} {
  const base = from || new Date();
  const sla = DEFAULT_SLA_HOURS[severity] || DEFAULT_SLA_HOURS[2];
  const add = (h: number) => new Date(base.getTime() + h * 3600 * 1000);
  return {
    detectionDeadline: add(sla.detection),
    acknowledgmentDeadline: add(sla.acknowledgment),
    resolutionTarget: add(sla.resolution),
    escalationDeadline: add(sla.escalation),
  };
}

/**
 * Pure: parse the affectedScope JSON array. Defensive — returns [] on
 * parse error or non-array input.
 */
export function parseAffectedScope(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw as string[];
  if (typeof raw !== "string" || !raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Pure: parse the currentStateVector JSON. Defensive — returns {} on
 * parse error or non-object input.
 */
export function parseStateVector(raw: unknown): Record<string, any> {
  if (raw && typeof raw === "object") return raw as Record<string, any>;
  if (typeof raw !== "string" || !raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

/**
 * Pure: evaluate the resolution action for an exception based on its
 * category + severity. Algorithm:
 *
 *   - severity >= 5 (LEGAL)         → REQUEST_AUTHORITY
 *   - severity == 4 (SUSPENSION)     → PAUSE
 *   - category == RECONCILIATION    → RECONCILE
 *   - category == CLOSURE           → CLOSE_WITH_EXCEPTION
 *   - category == FINANCIAL + sev 3 → COMPENSATE
 *   - category == EXECUTION         → CORRECT (then maybe COMPENSATE)
 *   - severity == 2 (OPERATIONAL)   → CONTINUE
 *   - severity == 1 (INFO)          → CONTINUE
 *
 * Default: CONTINUE.
 */
export function evaluateResolutionAction(
  category: string,
  severity: number,
): string {
  if (severity >= 5) return "REQUEST_AUTHORITY";
  if (severity === 4) return "PAUSE";
  const cat = String(category || "").toUpperCase();
  if (cat === "RECONCILIATION") return "RECONCILE";
  if (cat === "CLOSURE") return "CLOSE_WITH_EXCEPTION";
  if (cat === "FINANCIAL" && severity === 3) return "COMPENSATE";
  if (cat === "EXECUTION" && severity >= 3) return "CORRECT";
  if (cat === "COMPLIANCE" && severity >= 3) return "ESCALATE";
  return "CONTINUE";
}

// ============ §70.1 raiseException ============

/**
 * Raise a new exception event. Computes the SLA deadlines from severity
 * (§73), evaluates the initial resolutionAction (§70), and persists the
 * ExceptionEvent row. Also appends a canonical EXCEPTION_RAISED event.
 *
 * Returns the new exception row (or null on error).
 */
export async function raiseException(
  input: RaiseExceptionInput,
): Promise<ExceptionEventRow | null> {
  if (!input || !input.exceptionCategory || !input.exceptionType) {
    logger.warn("[exception-engine] raiseException rejected: missing required fields");
    return null;
  }
  if (!EXCEPTION_CATEGORIES.includes(input.exceptionCategory as ExceptionCategory)) {
    logger.warn("[exception-engine] unknown category", {
      category: input.exceptionCategory,
    });
    return null;
  }
  const severity =
    typeof input.severity === "number" && input.severity >= 1 && input.severity <= 5
      ? input.severity
      : 2;
  const exceptionId = generateExceptionId(input.ustn);
  const sla = deriveSlaDeadlines(severity);
  const resolutionAction = evaluateResolutionAction(input.exceptionCategory, severity);

  // ── §16 integration (additive) ─────────────────────────────────────────
  // When the exception category is EXECUTION and the exceptionType matches
  // one of the 17 road exception scenario codes (exact or normalized), the
  // matching scenario-specific playbook is attached to the persisted row via
  // the policyApplied JSON hint ({ playbookCode, playbook }). This is the
  // least-invasive additive placement: affectedScope keeps its caller-
  // controlled string-array semantics untouched, and rows for every other
  // category/type store exactly what they stored before this change.
  const roadPlaybook =
    String(input.exceptionCategory || "").toUpperCase() === "EXECUTION"
      ? getRoadPlaybook(String(input.exceptionType || ""))
      : null;
  const policyAppliedValue = roadPlaybook
    ? JSON.stringify(
        input.policyApplied
          ? { playbookCode: roadPlaybook.code, playbook: roadPlaybook, callerPolicyApplied: input.policyApplied }
          : { playbookCode: roadPlaybook.code, playbook: roadPlaybook },
      )
    : input.policyApplied || null;

  try {
    const row = await db.exceptionEvent.create({
      data: {
        exceptionId,
        ustn: input.ustn || null,
        exceptionCategory: input.exceptionCategory,
        exceptionType: input.exceptionType,
        severity,
        triggeringEvent: input.triggeringEvent || null,
        currentStateVector: input.currentStateVector
          ? JSON.stringify(input.currentStateVector)
          : null,
        policyApplied: policyAppliedValue,
        resolutionAction,
        affectedScope: input.affectedScope
          ? JSON.stringify(input.affectedScope)
          : null,
        detectionDeadline: sla.detectionDeadline,
        acknowledgmentDeadline: sla.acknowledgmentDeadline,
        resolutionTarget: sla.resolutionTarget,
        escalationDeadline: sla.escalationDeadline,
        status: "OPEN",
      },
    });
    logger.info("[exception-engine] exception raised", {
      exceptionId,
      ustn: input.ustn,
      category: input.exceptionCategory,
      type: input.exceptionType,
      severity,
      resolutionAction,
      roadPlaybookCode: roadPlaybook ? roadPlaybook.code : null,
    });

    // Append canonical EXCEPTION_RAISED event
    try {
      await appendEvent({
        ustn: input.ustn,
        eventType: "EXCEPTION_RAISED",
        eventTypeCategory: "ASSERTION",
        authority: "SGTX",
        actor: input.raisedBy || "exception-engine",
        evidenceReference: [exceptionId],
        notes: `Exception ${exceptionId} raised: ${input.exceptionType} (severity ${severity})`,
        idempotencyKey: `EX-RAISE-${exceptionId}`,
      });
    } catch (err) {
      logger.warn("[exception-engine] could not append canonical event", {
        error: String(err),
        exceptionId,
      });
    }

    return row as ExceptionEventRow;
  } catch (err) {
    logger.error("[exception-engine] raiseException create failed", {
      error: String(err),
      exceptionId,
      ustn: input.ustn,
    });
    return null;
  }
}

// ============ §70.2 evaluateExceptionResolution ============

/**
 * Re-evaluate the resolution action for an exception based on the latest
 * inputs (severity, category, age, prior resolution attempts).
 *
 * Returns the recommended resolution action + an explanation. Does NOT
 * mutate the exception — callers should call `executeRecovery` to apply
 * the resolution.
 */
export async function evaluateExceptionResolution(
  exceptionId: string,
): Promise<{
  exceptionId: string;
  currentResolutionAction: string | null;
  recommendedResolutionAction: string;
  status: string;
  severity: number;
  category: string;
  isOverdue: boolean;
  explanation: string;
}> {
  const empty = {
    exceptionId,
    currentResolutionAction: null,
    recommendedResolutionAction: "CONTINUE",
    status: "UNKNOWN",
    severity: 2,
    category: "OPERATIONAL",
    isOverdue: false,
    explanation: "exception not found",
  };
  if (!exceptionId) return empty;
  try {
    const row = (await db.exceptionEvent.findUnique({
      where: { exceptionId },
    })) as ExceptionEventRow | null;
    if (!row) return empty;

    const recommended = evaluateResolutionAction(
      row.exceptionCategory,
      row.severity,
    );
    const now = new Date();
    const resolutionTarget = row.resolutionTarget || new Date(0);
    const isOverdue = now.getTime() > resolutionTarget.getTime();
    let final = recommended;
    if (isOverdue && row.severity >= 3) final = "ESCALATE";
    if (row.status === "ESCALATED") final = "REQUEST_AUTHORITY";

    return {
      exceptionId,
      currentResolutionAction: row.resolutionAction,
      recommendedResolutionAction: final,
      status: row.status,
      severity: row.severity,
      category: row.exceptionCategory,
      isOverdue,
      explanation: isOverdue
        ? `Exception is overdue (resolution target ${resolutionTarget.toISOString()}); escalating.`
        : `Recommended action: ${final}`,
    };
  } catch (err) {
    logger.error("[exception-engine] evaluateExceptionResolution failed", {
      error: String(err),
      exceptionId,
    });
    return empty;
  }
}

// ============ §69 causalImpactAnalysis ============

/**
 * §69 — Causal Impact Analysis: given an event type, evaluate what else
 * is affected. Returns a structured impact profile.
 *
 * Pure-ish (no DB writes), but reads the current state vector for the
 * USTN to inform the analysis. Falls back to a deterministic mapping
 * when no USTN is provided.
 */
export async function causalImpactAnalysis(
  eventType: string,
  ustn?: string | null,
): Promise<CausalImpact> {
  const t = String(eventType || "").toUpperCase();
  const base: CausalImpact = {
    eventType: t,
    ustn: ustn || null,
    affectedDomains: [],
    affectedObligationTypes: [],
    affectedExceptionCategories: [],
    propagationPaths: [],
    severityEscalation: 0,
  };

  // Deterministic mapping (no DB needed)
  const M: Record<string, Partial<CausalImpact>> = {
    PAYMENT_REJECTED: {
      affectedDomains: ["financial", "reconciliation", "exposure"],
      affectedObligationTypes: ["FINANCIAL"],
      affectedExceptionCategories: ["FINANCIAL", "RECONCILIATION"],
      propagationPaths: ["financial→exposure", "financial→reconciliation"],
      severityEscalation: 1,
    },
    PAYMENT_REVERSED: {
      affectedDomains: ["financial", "reconciliation", "exposure", "closure"],
      affectedObligationTypes: ["FINANCIAL"],
      affectedExceptionCategories: ["FINANCIAL", "RECONCILIATION", "CLOSURE"],
      propagationPaths: ["financial→exposure", "financial→closure"],
      severityEscalation: 2,
    },
    CUSTOMS_HOLD: {
      affectedDomains: ["compliance", "regulatory", "execution"],
      affectedObligationTypes: ["COMPLIANCE", "CUSTOMS"],
      affectedExceptionCategories: ["COMPLIANCE", "MILESTONE"],
      propagationPaths: ["compliance→execution"],
      severityEscalation: 1,
    },
    DOCUMENT_REVOKED: {
      affectedDomains: ["documentary", "legal", "compliance"],
      affectedObligationTypes: ["DOCUMENT"],
      affectedExceptionCategories: ["DOCUMENT"],
      propagationPaths: ["documentary→legal"],
      severityEscalation: 1,
    },
    GOODS_REJECTED: {
      affectedDomains: ["execution", "physicalOperational", "dispute", "exposure"],
      affectedObligationTypes: ["LOGISTICS"],
      affectedExceptionCategories: ["EXECUTION", "FINANCIAL", "RECONCILIATION"],
      propagationPaths: ["execution→dispute", "execution→exposure"],
      severityEscalation: 2,
    },
    EXCEPTION_RAISED: {
      affectedDomains: ["execution"],
      affectedObligationTypes: [],
      affectedExceptionCategories: [],
      propagationPaths: [],
      severityEscalation: 0,
    },
    CLOSURE_DENIED: {
      affectedDomains: ["closure"],
      affectedObligationTypes: [],
      affectedExceptionCategories: ["CLOSURE"],
      propagationPaths: [],
      severityEscalation: 1,
    },
  };

  const mapped = M[t] || {
    affectedDomains: [],
    affectedObligationTypes: [],
    affectedExceptionCategories: [],
    propagationPaths: [],
    severityEscalation: 0,
  };

  return { ...base, ...mapped } as CausalImpact;
}

// ============ §68 getRecoveryPaths ============

/**
 * §68 — Get governed recovery pathways applicable to a given exception.
 * Returns the matching RECOVERY_PATHS entries (those whose `appliesTo`
 * includes the exception's category). The first applicable path is
 * marked `recommended=true`.
 */
export async function getRecoveryPaths(
  exceptionId: string,
): Promise<RecoveryPathOption[]> {
  if (!exceptionId) return [];
  try {
    const row = (await db.exceptionEvent.findUnique({
      where: { exceptionId },
    })) as ExceptionEventRow | null;
    if (!row) return [];
    const category = row.exceptionCategory;
    const applicable = RECOVERY_PATHS.filter((p) =>
      (p.appliesTo as readonly string[]).includes(category),
    ).map((p) => ({
      path: p.path,
      description: p.description,
      targetState: p.targetState,
      appliesTo: [...p.appliesTo],
      recommended: false,
    }));
    if (applicable.length > 0) applicable[0].recommended = true;
    return applicable;
  } catch (err) {
    logger.error("[exception-engine] getRecoveryPaths failed", {
      error: String(err),
      exceptionId,
    });
    return [];
  }
}

// ============ §115 executeRecovery ============

/**
 * Execute a recovery action for an exception. Marks the exception
 * RESOLVED (or ESCALATED for the ESCALATE_AUTHORITY path), records the
 * recovery on the canonical event spine, and returns the updated row.
 *
 * Returns null on error or unknown recovery path.
 */
export async function executeRecovery(
  exceptionId: string,
  recoveryPath: string,
  metadata?: { resolvedBy?: string; notes?: string },
): Promise<ExceptionEventRow | null> {
  if (!exceptionId || !recoveryPath) return null;
  try {
    const row = (await db.exceptionEvent.findUnique({
      where: { exceptionId },
    })) as ExceptionEventRow | null;
    if (!row) {
      logger.warn("[exception-engine] executeRecovery: exception not found", {
        exceptionId,
      });
      return null;
    }
    const path = RECOVERY_PATHS.find((p) => p.path === recoveryPath);
    if (!path) {
      logger.warn("[exception-engine] unknown recovery path", {
        exceptionId,
        recoveryPath,
      });
      return null;
    }

    const newStatus =
      recoveryPath === "ESCALATE_AUTHORITY"
        ? "ESCALATED"
        : recoveryPath === "CLOSE_WITH_EXCEPTION"
          ? "CLOSED"
          : "RESOLVED";

    const updated = await db.exceptionEvent.update({
      where: { exceptionId },
      data: {
        status: newStatus,
        resolvedBy: metadata?.resolvedBy || row.resolvedBy || "exception-engine",
        resolvedAt: new Date(),
        resolutionNotes: metadata?.notes || `Recovery path: ${recoveryPath}`,
      },
    });

    // Append canonical RECOVERY_INITIATED event
    try {
      await appendEvent({
        ustn: row.ustn,
        eventType: "RECOVERY_INITIATED",
        eventTypeCategory: "COMMAND",
        authority: "SGTX",
        actor: metadata?.resolvedBy || "exception-engine",
        evidenceReference: [exceptionId],
        notes: `Recovery ${recoveryPath} executed for exception ${exceptionId}`,
        idempotencyKey: `EX-RECOVER-${exceptionId}-${recoveryPath}`,
      });
    } catch (err) {
      logger.warn("[exception-engine] could not append canonical event", {
        error: String(err),
        exceptionId,
      });
    }

    logger.info("[exception-engine] recovery executed", {
      exceptionId,
      recoveryPath,
      newStatus,
    });
    return updated as ExceptionEventRow;
  } catch (err) {
    logger.error("[exception-engine] executeRecovery failed", {
      error: String(err),
      exceptionId,
      recoveryPath,
    });
    return null;
  }
}

// ============ §70.3 getExceptions ============

/**
 * Get all exceptions for a USTN, ordered by severity (desc) then by
 * createdAt (asc). Returns [] on error.
 */
export async function getExceptions(
  ustn: string,
  filters?: {
    status?: string[];
    category?: string[];
    minSeverity?: number;
  },
): Promise<ExceptionEventRow[]> {
  if (!ustn) return [];
  try {
    const where: any = { ustn };
    if (filters?.status && filters.status.length > 0) {
      where.status = { in: filters.status };
    }
    if (filters?.category && filters.category.length > 0) {
      where.exceptionCategory = { in: filters.category };
    }
    if (typeof filters?.minSeverity === "number") {
      where.severity = { gte: filters.minSeverity };
    }
    const rows = await db.exceptionEvent.findMany({
      where,
      orderBy: [{ severity: "desc" }, { createdAt: "asc" }],
    });
    return (rows as ExceptionEventRow[]) || [];
  } catch (err) {
    logger.error("[exception-engine] getExceptions failed", {
      error: String(err),
      ustn,
    });
    return [];
  }
}

/**
 * Get a single exception by its exceptionId. Returns null if not found.
 */
export async function getException(
  exceptionId: string,
): Promise<ExceptionEventRow | null> {
  if (!exceptionId) return null;
  try {
    const row = await db.exceptionEvent.findUnique({
      where: { exceptionId },
    });
    return (row as ExceptionEventRow) || null;
  } catch (err) {
    logger.error("[exception-engine] getException failed", {
      error: String(err),
      exceptionId,
    });
    return null;
  }
}

/**
 * Acknowledge an exception (§73 acknowledgment SLA). Sets status to
 * ACKNOWLEDGED + records who/when. Returns the updated row.
 */
export async function acknowledgeException(
  exceptionId: string,
  acknowledgedBy: string,
): Promise<ExceptionEventRow | null> {
  if (!exceptionId) return null;
  try {
    const updated = await db.exceptionEvent.update({
      where: { exceptionId },
      data: {
        status: "ACKNOWLEDGED",
        acknowledgedBy: acknowledgedBy || "unknown",
        acknowledgedAt: new Date(),
      },
    });
    return updated as ExceptionEventRow;
  } catch (err) {
    logger.error("[exception-engine] acknowledgeException failed", {
      error: String(err),
      exceptionId,
    });
    return null;
  }
}
