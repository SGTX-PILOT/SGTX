// ═════════════════════════════════════════════════════════════════════════════════════
// SIMPLE MODE — Workflow Definition (interim manual-execution mode, pre-API)
// ═════════════════════════════════════════════════════════════════════════════════════
//
// Everything is MANUAL except the orchestration:
//   • The exporter uploads the commercial invoice (+ packing list).
//   • The customs broker (or the logistics provider as fallback) uploads ALL
//     customs documents — export declaration, import declaration, duty receipts.
//   • The trucking company (or the logistics provider as fallback) confirms the
//     road milestones — pickup, port arrival, final delivery — and uploads the
//     CMR / proof of delivery.
//   • The logistics provider uploads the main-carriage transport document
//     (Bill of Lading / Air Waybill).
//   • The importer confirms payment and uploads the payment proof.
//
// WHAT IS AUTOMATED (the "workflow steps"):
//   • Step sequencing + gating — a step only opens when the previous one is
//     complete; out-of-order submissions are rejected.
//   • Auto-advance of the current-step pointer the moment requirements are met.
//   • Auto-completion of platform steps (workflow start / trade closure).
//   • Responsible-party resolution with fallbacks (broker→LSP, trucking→LSP).
//   • Audit trail (SimpleWorkflowEvent) + next-party notifications (InboxItem)
//     + trade phase/status sync (Activity + Trade.phase).
//
// FORWARD COMPATIBILITY: when the Nafeza / CargoX / carrier / bank APIs arrive,
// the same step chain is driven by machine events — `mode` flips MANUAL →
// AUTOMATED and the identical step rows are replayed by connectors.

export type SimpleRole =
  | "EXPORTER"
  | "CUSTOMS_BROKER"
  | "LOGISTICS"
  | "TRUCKING"
  | "IMPORTER"
  | "PLATFORM";

export interface SimpleDocTypeDef {
  key: string;
  label: string;
  hint: string;
}

export interface SimpleStepDef {
  seq: number;
  stepKey: string;
  title: string;
  description: string;
  category: "INIT" | "DOCUMENTS" | "CUSTOMS" | "TRANSPORT" | "PAYMENT" | "CLOSURE";
  responsibleRole: SimpleRole;
  requiredDocTypes: string[]; // ALL must be uploaded (via upload endpoint) to auto-complete
  optionalDocTypes: string[];
  confirmationOnly: boolean; // completed by the confirm endpoint (no mandatory docs)
  autoComplete: boolean; // completed by the platform automatically
}

// ── Document type registry (Simple Mode closed set) ─────────────────────────────────

export const SIMPLE_DOC_TYPES: Record<string, SimpleDocTypeDef> = {
  COMMERCIAL_INVOICE: {
    key: "COMMERCIAL_INVOICE",
    label: "Commercial Invoice",
    hint: "Issued by the exporter — value, currency, Incoterm, parties.",
  },
  PACKING_LIST: {
    key: "PACKING_LIST",
    label: "Packing List",
    hint: "Cartons, net/gross weights, marks & numbers.",
  },
  CERTIFICATE_ORIGIN: {
    key: "CERTIFICATE_ORIGIN",
    label: "Certificate of Origin",
    hint: "Chamber of commerce / issuing body.",
  },
  EXPORT_CUSTOMS_DECLARATION: {
    key: "EXPORT_CUSTOMS_DECLARATION",
    label: "Export Customs Declaration",
    hint: "Declared number / registration from the export customs authority.",
  },
  EXPORT_PERMIT: {
    key: "EXPORT_PERMIT",
    label: "Export Permit / License",
    hint: "If the commodity requires an export licence.",
  },
  CMR_ROAD_NOTE: {
    key: "CMR_ROAD_NOTE",
    label: "CMR / Road Waybill",
    hint: "Road transport note for the trucking leg.",
  },
  WAREHOUSE_RECEIPT: {
    key: "WAREHOUSE_RECEIPT",
    label: "Warehouse / Gate-in Receipt",
    hint: "Proof the cargo arrived at the port of loading.",
  },
  BILL_LADING: {
    key: "BILL_LADING",
    label: "Bill of Lading",
    hint: "Ocean transport document issued for the main carriage.",
  },
  AWB_AIR_WAYBILL: {
    key: "AWB_AIR_WAYBILL",
    label: "Air Waybill",
    hint: "Air transport document issued for the main carriage.",
  },
  RAIL_CONSIGNMENT_NOTE: {
    key: "RAIL_CONSIGNMENT_NOTE",
    label: "Rail Consignment Note",
    hint: "CIM / SMGS rail transport document issued for the main carriage.",
  },
  BOOKING_CONFIRMATION: {
    key: "BOOKING_CONFIRMATION",
    label: "Booking Confirmation",
    hint: "Carrier booking confirmation for the main carriage.",
  },
  IMPORT_CUSTOMS_DECLARATION: {
    key: "IMPORT_CUSTOMS_DECLARATION",
    label: "Import Customs Declaration",
    hint: "Declared number / registration from the import customs authority.",
  },
  DUTY_TAX_RECEIPT: {
    key: "DUTY_TAX_RECEIPT",
    label: "Duty & Tax Receipt",
    hint: "Proof of paid import duties / taxes / fees.",
  },
  PROOF_OF_DELIVERY: {
    key: "PROOF_OF_DELIVERY",
    label: "Proof of Delivery (POD)",
    hint: "Signed delivery note at the consignee's premises.",
  },
  PAYMENT_PROOF: {
    key: "PAYMENT_PROOF",
    label: "Payment Proof",
    hint: "SWIFT MT103 / bank transfer receipt / collection evidence.",
  },
};

export function docTypeLabel(key: string): string {
  return SIMPLE_DOC_TYPES[key]?.label ?? key;
}

// ── Role metadata (labels + fallback chain) ─────────────────────────────────────────

export const SIMPLE_ROLE_LABELS: Record<SimpleRole, string> = {
  EXPORTER: "Exporter",
  CUSTOMS_BROKER: "Customs Broker",
  LOGISTICS: "Logistics Provider",
  TRUCKING: "Trucking Company",
  IMPORTER: "Importer",
  PLATFORM: "SGTX Platform",
};

/**
 * Fallback chain — who acts when the primary party is not assigned.
 *   CUSTOMS_BROKER → the logistics provider uploads the customs documents
 *   TRUCKING       → the logistics provider runs the road legs
 *   LOGISTICS      → no fallback (the LSP is the anchor of physical execution)
 */
export const SIMPLE_ROLE_FALLBACK: Partial<Record<SimpleRole, SimpleRole>> = {
  CUSTOMS_BROKER: "LOGISTICS",
  TRUCKING: "LOGISTICS",
};

// ── The step chain (10 steps) ───────────────────────────────────────────────────────

export const SIMPLE_WORKFLOW_STEPS: SimpleStepDef[] = [
  {
    seq: 1,
    stepKey: "WORKFLOW_STARTED",
    title: "Simple Mode Initiated",
    description:
      "Manual execution workflow created. SGTX locks the step order and notifies the exporter to open with the commercial invoice.",
    category: "INIT",
    responsibleRole: "PLATFORM",
    requiredDocTypes: [],
    optionalDocTypes: [],
    confirmationOnly: false,
    autoComplete: true,
  },
  {
    seq: 2,
    stepKey: "EXPORT_INVOICE",
    title: "Exporter Uploads Commercial Invoice",
    description:
      "The exporter uploads the commercial invoice and packing list (certificate of origin optional) exactly as agreed in the contract.",
    category: "DOCUMENTS",
    responsibleRole: "EXPORTER",
    requiredDocTypes: ["COMMERCIAL_INVOICE", "PACKING_LIST"],
    optionalDocTypes: ["CERTIFICATE_ORIGIN"],
    confirmationOnly: false,
    autoComplete: false,
  },
  {
    seq: 3,
    stepKey: "EXPORT_CUSTOMS",
    title: "Export Customs Clearance",
    description:
      "The customs broker uploads the export customs declaration (and export permit when required). If no broker is assigned, the logistics provider uploads them.",
    category: "CUSTOMS",
    responsibleRole: "CUSTOMS_BROKER",
    requiredDocTypes: ["EXPORT_CUSTOMS_DECLARATION"],
    optionalDocTypes: ["EXPORT_PERMIT", "CERTIFICATE_ORIGIN"],
    confirmationOnly: false,
    autoComplete: false,
  },
  {
    seq: 4,
    stepKey: "TRUCK_PICKUP",
    title: "Cargo Pickup (Origin Trucking)",
    description:
      "The trucking company confirms the cargo was picked up at the exporter's premises and uploads the CMR / road waybill.",
    category: "TRANSPORT",
    responsibleRole: "TRUCKING",
    requiredDocTypes: [],
    optionalDocTypes: ["CMR_ROAD_NOTE"],
    confirmationOnly: true,
    autoComplete: false,
  },
  {
    seq: 5,
    stepKey: "EXPORT_PORT",
    title: "Arrival at Port of Loading",
    description:
      "The trucking company confirms the cargo arrived at the port of loading and uploads the warehouse / gate-in receipt.",
    category: "TRANSPORT",
    responsibleRole: "TRUCKING",
    requiredDocTypes: [],
    optionalDocTypes: ["WAREHOUSE_RECEIPT", "CMR_ROAD_NOTE"],
    confirmationOnly: true,
    autoComplete: false,
  },
  {
    seq: 6,
    stepKey: "MAIN_CARRIAGE",
    title: "Main Carriage — B/L or AWB",
    description:
      "The logistics provider uploads the transport document for the main carriage (Bill of Lading for ocean, Air Waybill for air) once the vessel / flight departs.",
    category: "TRANSPORT",
    responsibleRole: "LOGISTICS",
    requiredDocTypes: ["BILL_LADING"],
    optionalDocTypes: ["AWB_AIR_WAYBILL", "BOOKING_CONFIRMATION"],
    confirmationOnly: false,
    autoComplete: false,
  },
  {
    seq: 7,
    stepKey: "IMPORT_CUSTOMS",
    title: "Import Customs Clearance",
    description:
      "The customs broker uploads the import customs declaration and the duty & tax receipt. If no broker is assigned, the logistics provider uploads them.",
    category: "CUSTOMS",
    responsibleRole: "CUSTOMS_BROKER",
    requiredDocTypes: ["IMPORT_CUSTOMS_DECLARATION", "DUTY_TAX_RECEIPT"],
    optionalDocTypes: [],
    confirmationOnly: false,
    autoComplete: false,
  },
  {
    seq: 8,
    stepKey: "TRUCK_DELIVERY",
    title: "Final Delivery",
    description:
      "The trucking company confirms the final delivery at the importer's premises and uploads the signed proof of delivery.",
    category: "TRANSPORT",
    responsibleRole: "TRUCKING",
    requiredDocTypes: ["PROOF_OF_DELIVERY"],
    optionalDocTypes: ["CMR_ROAD_NOTE"],
    confirmationOnly: false,
    autoComplete: false,
  },
  {
    seq: 9,
    stepKey: "PAYMENT_SETTLEMENT",
    title: "Payment & Settlement",
    description:
      "The importer confirms the payment against documents and uploads the payment proof (SWIFT MT103 / transfer receipt).",
    category: "PAYMENT",
    responsibleRole: "IMPORTER",
    requiredDocTypes: ["PAYMENT_PROOF"],
    optionalDocTypes: [],
    confirmationOnly: false,
    autoComplete: false,
  },
  {
    seq: 10,
    stepKey: "TRADE_CLOSED",
    title: "Trade Closed",
    description:
      "All steps complete. SGTX closes the workflow, marks the trade settled and archives the evidence chain.",
    category: "CLOSURE",
    responsibleRole: "PLATFORM",
    requiredDocTypes: [],
    optionalDocTypes: [],
    confirmationOnly: false,
    autoComplete: true,
  },
];

export const SIMPLE_STEP_COUNT = SIMPLE_WORKFLOW_STEPS.length;

// ── Shipping-mode-aware MAIN_CARRIAGE requirements ─────────────────────────────────
// The trade wizard captures transportMode ∈ {OCEAN, AIR, RAIL, TRUCK, RORO,
// MULTIMODAL} (legacy/DB rows may also carry taxonomy spellings such as SEA /
// ROAD / INLAND_WATERWAY). The main-carriage document differs per mode:
//   OCEAN / RORO / FERRY → Bill of Lading
//   AIR                  → Air Waybill
//   TRUCK / ROAD         → CMR road note (the road leg IS the main carriage)
//   RAIL                 → CIM/SMGS rail consignment note
//   MULTIMODAL / other   → ANY ONE of the main-carriage documents (union slot)
//
// A requirement "slot" is either a single docType key or a "|"-joined union
// group ("BILL_LADING|AWB_AIR_WAYBILL|…") meaning any ONE member satisfies
// the slot. This keeps the JSON-string `requiredDocTypes` column unchanged.

export const MAIN_CARRIAGE_UNION_GROUP =
  "BILL_LADING|AWB_AIR_WAYBILL|CMR_ROAD_NOTE|RAIL_CONSIGNMENT_NOTE";

/** All doc types accepted on the MAIN_CARRIAGE step (union of every mode's
 *  requirement plus the optional booking confirmation). */
export const MAIN_CARRIAGE_ACCEPTED_DOCS = [
  "BILL_LADING",
  "AWB_AIR_WAYBILL",
  "CMR_ROAD_NOTE",
  "RAIL_CONSIGNMENT_NOTE",
  "BOOKING_CONFIRMATION",
];

/** Mode-specific required-doc slots for the MAIN_CARRIAGE step. */
export function mainCarriageRequiredSlots(transportMode?: string | null): string[] {
  const m = (transportMode || "").trim().toUpperCase();
  switch (m) {
    case "OCEAN":
    case "SEA":
    case "OCEAN_FREIGHT":
    case "MARITIME":
    case "SEA_FREIGHT":
    case "RORO":
    case "FERRY":
      return ["BILL_LADING"];
    case "AIR":
    case "AIR_FREIGHT":
    case "AIR_CARGO":
      return ["AWB_AIR_WAYBILL"];
    case "TRUCK":
    case "ROAD":
    case "TRUCKING":
    case "ROAD_FREIGHT":
    case "SURFACE":
      return ["CMR_ROAD_NOTE"];
    case "RAIL":
    case "RAIL_FREIGHT":
    case "TRAIN":
      return ["RAIL_CONSIGNMENT_NOTE"];
    default:
      // MULTIMODAL, INLAND_WATERWAY, unknown or unset — any one main-carriage doc.
      return [MAIN_CARRIAGE_UNION_GROUP];
  }
}

/** Mode-adapted MAIN_CARRIAGE presentation (title + description). */
export function mainCarriagePresentation(transportMode?: string | null): { title: string; description: string } {
  const m = (transportMode || "").trim().toUpperCase();
  switch (m) {
    case "AIR":
    case "AIR_FREIGHT":
    case "AIR_CARGO":
      return {
        title: "Main Carriage — Air Waybill",
        description:
          "The logistics provider uploads the Air Waybill for the main carriage once the flight departs.",
      };
    case "TRUCK":
    case "ROAD":
    case "TRUCKING":
    case "ROAD_FREIGHT":
    case "SURFACE":
      return {
        title: "Main Carriage — CMR Road Note",
        description:
          "The logistics provider uploads the CMR / international road waybill covering the main road leg.",
      };
    case "RAIL":
    case "RAIL_FREIGHT":
    case "TRAIN":
      return {
        title: "Main Carriage — Rail Consignment Note",
        description:
          "The logistics provider uploads the CIM / SMGS rail consignment note once the train departs.",
      };
    case "MULTIMODAL":
      return {
        title: "Main Carriage — Through Transport Document",
        description:
          "The logistics provider uploads the governing main-carriage document — Bill of Lading, Air Waybill, CMR or rail consignment note.",
      };
    default:
      return {
        title: "Main Carriage — B/L or AWB",
        description:
          "The logistics provider uploads the transport document for the main carriage (Bill of Lading for ocean, Air Waybill for air) once the vessel / flight departs.",
      };
  }
}

/** Does a requirement slot contain a "|" union group? */
export function isUnionSlot(slot: string): boolean {
  return slot.includes("|");
}

/** Expand a slot (single key or union group) to its concrete docType keys. */
export function expandSlot(slot: string): string[] {
  return isUnionSlot(slot) ? slot.split("|") : [slot];
}

/** Human label for a slot — single key → doc label; union → "one of …" list. */
export function slotLabel(slot: string): string {
  if (!isUnionSlot(slot)) return SIMPLE_DOC_TYPES[slot]?.label ?? slot;
  return expandSlot(slot)
    .map((k) => SIMPLE_DOC_TYPES[k]?.label ?? k)
    .join(" or ");
}

/** Is a requirement slot satisfied by the set of uploaded doc types? */
export function slotSatisfied(slot: string, uploaded: Set<string>): boolean {
  return expandSlot(slot).some((k) => uploaded.has(k));
}

export function stepDef(stepKey: string): SimpleStepDef | undefined {
  return SIMPLE_WORKFLOW_STEPS.find((s) => s.stepKey === stepKey);
}

// ── Status → Trade sync map ─────────────────────────────────────────────────────────
// When a step completes, the trade phase/status advances so the rest of the
// platform (dashboards, timelines, passports) reflects manual-mode progress.

export const SIMPLE_STEP_TRADE_SYNC: Record<string, { phase?: number; status?: string }> = {
  WORKFLOW_STARTED: { phase: 3, status: "CONTRACT_SIGNED" },
  EXPORT_INVOICE: { phase: 3 },
  EXPORT_CUSTOMS: { phase: 4, status: "IN_EXECUTION" },
  TRUCK_PICKUP: { phase: 4 },
  EXPORT_PORT: { phase: 4 },
  MAIN_CARRIAGE: { phase: 4 },
  IMPORT_CUSTOMS: { phase: 5 },
  TRUCK_DELIVERY: { phase: 6, status: "DELIVERED" },
  PAYMENT_SETTLEMENT: { phase: 7, status: "SETTLED" },
  TRADE_CLOSED: { phase: 8, status: "SETTLED" },
};

// ── Upload constraints ──────────────────────────────────────────────────────────────

/** Max raw file size stored inline (base64) so parties can re-download it. */
export const SIMPLE_UPLOAD_MAX_BYTES = 1_000_000; // 1 MB

export const SIMPLE_UPLOAD_ALLOWED_MIME = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "text/plain",
  "application/json",
]);
