// @ts-nocheck
// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — Transport Modes Registry
// ═══════════════════════════════════════════════════════════════════════════════
//
// §12 Physical Execution + §20 Global Trade Graph
//
// Five first-class freight modes supported by SGTX. Each mode maps to:
//   • A backend engine module (in src/lib/sgtx/)
//   • A portal (or portal expansion) where the mode is surfaced
//   • A workflow (the canonical steps for that mode)
//   • Key documents, milestones, and equipment
//
// STATUS LEGEND:
//   ✅ COMPLETE  — backend engine + portal/surface + workflow + landing presence
//   ⚠️ PARTIAL  — backend engine exists, portal/surface incomplete
//   ❌ MISSING  — no backend, no portal, no workflow
//
// SURFACE INTEGRATION (post master-prompt reconciliation):
//   • Air Freight → cinematic surface at src/app/_components/cinematic/air-freight-surface.tsx
//   • RoRo        → cinematic surface at src/app/_components/cinematic/roro-surface.tsx
//   • Multi-Modal → cinematic surface at src/app/_components/cinematic/multimodal-surface.tsx
//   All three surfaces mount in transport-modes-section.tsx via the ModeDetail
//   "Open Surface" action. Each is a 4-tab modal exposing the full lifecycle.
// ═══════════════════════════════════════════════════════════════════════════════

import type { LucideIcon } from "lucide-react";
import { Ship, Plane, Truck, Anchor, Layers, Container, Package, FileText, MapPin, Radio, Box, Clock, Globe2 } from "lucide-react";

export type TransportMode = "SEA" | "AIR" | "TRUCKING" | "RORO" | "MULTI_MODAL";
export type ModeStatus = "COMPLETE" | "PARTIAL" | "MISSING";

export interface ModeMilestone {
  code: string;
  name: string;
  description: string;
}

export interface ModeDocument {
  type: string;
  name: string;
  digital: boolean;
}

export interface TransportModeProfile {
  mode: TransportMode;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
  accent: string;
  accentSoft: string;
  status: ModeStatus;
  portal: string;
  backendModule: string;
  speed: string;
  costRange: string;
  bestFor: string;
  typicalTransitTime: string;
  equipment: string[];
  documents: ModeDocument[];
  milestones: ModeMilestone[];
  workflow: string[];
  specRef: string;
  description: string;
}

export const TRANSPORT_MODES: TransportModeProfile[] = [
  // ─── 1. SEA FREIGHT ──────────────────────────────────────────────────────
  {
    mode: "SEA",
    label: "Sea Freight",
    shortLabel: "Sea",
    icon: Ship,
    accent: "#38bdf8",
    accentSoft: "rgba(56,189,248,0.14)",
    status: "COMPLETE",
    portal: "SHIP Portal (#4)",
    backendModule: "src/lib/sgtx/shipping/ (searates-client, vessel-finder, unlocode, worldwide-port-routes)",
    speed: "Slowest",
    costRange: "$0.05–0.15/kg (lowest cost per kg)",
    bestFor: "Bulk, heavy, non-urgent cargo — containers, bulk commodities, vehicles",
    typicalTransitTime: "15–40 days (intercontinental)",
    equipment: ["20' DC", "40' DC", "40' HC", "40' Reefer", "Flat Rack", "Open Top", "Tank Container"],
    documents: [
      { type: "B/L", name: "Bill of Lading (eBL via CargoX)", digital: true },
      { type: "S/O", name: "Shipping Order / Booking Confirmation", digital: true },
      { type: "D/O", name: "Delivery Order", digital: true },
      { type: "VGM", name: "Verified Gross Mass (SOLAS)", digital: true },
      { type: "COO", name: "Certificate of Origin", digital: true },
    ],
    milestones: [
      { code: "BOOK", name: "Booking Confirmed", description: "Carrier confirms space + equipment" },
      { code: "CY-IN", name: "Container Gate-In (CY)", description: "Full container received at terminal" },
      { code: "LOAD", name: "Vessel Loading", description: "Container loaded onto vessel" },
      { code: "DEP", name: "ATD — Actual Time of Departure", description: "Vessel departs origin port" },
      { code: "ARR", name: "ATA — Actual Time of Arrival", description: "Vessel arrives destination port" },
      { code: "DISC", name: "Vessel Discharge", description: "Container discharged from vessel" },
      { code: "CY-OUT", name: "Container Gate-Out (CY)", description: "Full container released from terminal" },
    ],
    workflow: [
      "Booking Request (contract rate auto-applied)",
      "Container availability + VGM submission",
      "Gate-in (CY) → Vessel loading",
      "ATD → ATA (vessel tracking via searates)",
      "eBL issuance (CargoX webhook)",
      "Discharge → Gate-out (CY)",
      "Last-mile delivery (if LSP contracted)",
      "Freight invoice settlement (ISO 20022)",
    ],
    specRef: "§12.2, §16.8.6.4 (SHIP Portal)",
    description: "Ocean container shipping via container yard (CY) to CY model. ISO 20022 settlement. eBL via CargoX blockchain. Vessel tracking via SeaRates + VesselFinder APIs.",
  },

  // ─── 2. AIR FREIGHT ──────────────────────────────────────────────────────
  {
    mode: "AIR",
    label: "Air Freight",
    shortLabel: "Air",
    icon: Plane,
    accent: "#06b6d4",
    accentSoft: "rgba(6,182,212,0.14)",
    status: "COMPLETE",
    portal: "Air Freight Portal (surface at #freight)",
    backendModule: "src/lib/sgtx/air-cargo/ (AirBooking, AirFlight, AirAirport, AirBookingWaybill, AirPiece, AirUld, AirStatusEvent, AirChargeableWeight)",
    speed: "Fastest",
    costRange: "$2–8/kg (premium cost)",
    bestFor: "Time-critical, high-value, perishable, pharma, electronics",
    typicalTransitTime: "1–5 days (door-to-door, incl. customs)",
    equipment: ["ULD (Unit Load Device)", "PMC Pallet", "LD3 Container", "LD7 Pallet", "AKE Container", "RKN Active Cool"],
    documents: [
      { type: "MAWB", name: "Master Air Waybill", digital: true },
      { type: "HAWB", name: "House Air Waybill", digital: true },
      { type: "IATA-COR", name: "IATA Certificate of Receipt", digital: true },
      { type: "ONE-REC", name: "IATA ONE Record", digital: true },
      { type: "DG-DECL", name: "Dangerous Goods Declaration (IATA DGR)", digital: true },
    ],
    milestones: [
      { code: "RCS", name: "Acceptance (Received for Carriage)", description: "Cargo accepted by carrier at origin" },
      { code: "DEP", name: "ATD — Departure", description: "Flight departs origin airport" },
      { code: "ARR", name: "ATA — Arrival", description: "Flight arrives destination airport" },
      { code: "RCF", name: "Received (from Flight)", description: "Cargo received at destination terminal" },
      { code: "NFD", name: "Notified for Delivery", description: "Consignee notified" },
      { code: "DLV", name: "Delivered", description: "Cargo delivered to consignee" },
    ],
    workflow: [
      "Air Booking Request (capacity + rate)",
      "MAWB issuance (carrier) + HAWB (forwarder)",
      "Acceptance (RCS) at origin terminal",
      "ULD build-up (if consolidated) or loose loading",
      "ATD → ATA (flight tracking via ONE Record)",
      "Breakdown at destination terminal (RCF)",
      "Customs clearance (priority for air cargo)",
      "Delivery to consignee (DLV)",
      "Chargeable weight calculation (max gross, volumetric)",
    ],
    specRef: "§12.3, Articles 47-52 (Air Cargo Engine)",
    description: "IATA ONE Record compliant air cargo lifecycle. 8 entity types: AirBooking, AirFlight, AirAirport, AirBookingWaybill, AirPiece, AirUld, AirStatusEvent, AirChargeableWeight. Volumetric weight = (L×W×H cm)/6000.",
  },

  // ─── 3. TRUCKING ──────────────────────────────────────────────────────────
  {
    mode: "TRUCKING",
    label: "Trucking (Road)",
    shortLabel: "Trucking",
    icon: Truck,
    accent: "#22d3ee",
    accentSoft: "rgba(34,211,238,0.14)",
    status: "COMPLETE",
    portal: "LSP Portal (#3)",
    backendModule: "src/lib/sgtx/logistics/ (carrier-apis, edifact) + VRP solver",
    speed: "Medium",
    costRange: "$0.10–0.50/kg (regional) / $1–3/kg (long-haul)",
    bestFor: "Regional distribution, first/last mile, intra-continental, door-to-door",
    typicalTransitTime: "1–7 days (regional), 7–14 days (cross-continent)",
    equipment: ["Dry Van (Box)", "Reefer (Refrigerated)", "Flatbed", "Tanker", "Container Chassis", "Lowboy", " curtainsider"],
    documents: [
      { type: "CMR", name: "CMR Consignment Note (international road)", digital: true },
      { type: "POD", name: "Proof of Delivery (ePOD)", digital: true },
      { type: "SSCC", name: "Serial Shipping Container Code (barcode)", digital: true },
      { type: "ECS", name: "Empty Container Stub (return)", digital: true },
    ],
    milestones: [
      { code: "DISPATCH", name: "Dispatch Planned (VRP)", description: "Route optimized + driver assigned" },
      { code: "PICKUP", name: "Pickup Confirmed", description: "Cargo collected from shipper (SSCC scan)" },
      { code: "IN-TRANSIT", name: "In-Transit", description: "Real-time GPS tracking (geofence alerts)" },
      { code: "DELIVERY", name: "Delivery Confirmed (ePOD)", description: "Cargo delivered + signed" },
      { code: "SETTLE", name: "Settlement", description: "Logistics fee settled (ISO 20022)" },
    ],
    workflow: [
      "RFQ Response (directed or anonymous)",
      "Clarification Q&A",
      "Quote Awarded (contract signed)",
      "Dispatch Planning (OR-Tools VRP optimization)",
      "Driver QR Pairing + App Sync (offline-first)",
      "Pickup Execution (SSCC scanning)",
      "In-Transit Tracking (milestones + geofence)",
      "Port/Destination Delivery (gate-out confirmation)",
      "Settlement (logistics fee, ISO 20022)",
    ],
    specRef: "§12.4, §16.8.6.3 (LSP Portal)",
    description: "Road freight with OR-Tools VRP route optimization. Driver app (React Native, offline-first, barcode scanning, geofence alerts). ePOD. CMR digital consignment note. 3-mode logistics quotes (truck/train/ship) per seller workflow.",
  },

  // ─── 4. RoRo (Roll-on / Roll-off) ────────────────────────────────────────
  {
    mode: "RORO",
    label: "RoRo (Roll-on/Roll-off)",
    shortLabel: "RoRo",
    icon: Anchor,
    accent: "#f59e0b",
    accentSoft: "rgba(245,158,11,0.14)",
    status: "COMPLETE",
    portal: "RoRo Portal (surface at #freight)",
    backendModule: "src/lib/sgtx/roro/ (RoRoShipment, RoRoUnit, 19-state unit machine, 12-state vessel, Egypt Nafeza adapter)",
    speed: "Slow (like sea, but faster port handling)",
    costRange: "$0.08–0.20/kg (vehicle/rolling cargo)",
    bestFor: "Vehicles, heavy machinery, rolling stock, project cargo, break-bulk on wheels",
    typicalTransitTime: "10–25 days (intercontinental)",
    equipment: ["RoRo Vessel (Pure Car/Truck Carrier)", "Multi-Purpose RoRo", "ConRo (Container+RoRo)", "LoLo fallback", "Ramp/Deck", "Lashing equipment"],
    documents: [
      { type: "RORO-BL", name: "RoRo Bill of Lading", digital: true },
      { type: "VIN", name: "VIN-level Manifest (vehicle identification)", digital: true },
      { type: "UCR", name: "Unique Consignment Reference (Nafeza)", digital: true },
      { type: "VOY", name: "Voyage Manifest", digital: true },
      { type: "DAMAGE", name: "Damage Inspection (A2 possible vs human confirmed)", digital: true },
    ],
    milestones: [
      { code: "BOOK", name: "Booking Confirmed (unit-level)", description: "Vehicle/unit space reserved on vessel" },
      { code: "GATE-IN", name: "Gate-In (terminal)", description: "Unit received at origin terminal (VIN scan)" },
      { code: "LOAD", name: "Vessel Loading (ramp)", description: "Unit driven/loaded onto vessel" },
      { code: "DEP", name: "ATD — Vessel Departure", description: "Vessel departs origin port" },
      { code: "ARR", name: "ATA — Vessel Arrival", description: "Vessel arrives destination port" },
      { code: "DISC", name: "Vessel Discharge (ramp)", description: "Unit discharged from vessel (VIN scan)" },
      { code: "GATE-OUT", name: "Gate-Out (terminal)", description: "Unit released from terminal" },
    ],
    workflow: [
      "Booking Request (unit-level: VIN, type, dimensions)",
      "Voyage assignment + space allocation",
      "Gate-in (VIN scan + damage pre-inspection)",
      "Vessel loading (ramp, lashing)",
      "ATD → ATA (vessel tracking)",
      "RoRo B/L issuance",
      "Discharge (VIN scan + damage post-inspection)",
      "VIN-level Customs Reconciliation (Nafeza UCR)",
      "Gate-out + delivery",
      "Settlement (ISO 20022)",
    ],
    specRef: "Articles 55-77 (RoRo Engine), §12.5",
    description: "First-class RoRo engine with 19-state unit state machine + 12-state vessel state. VIN-level customs reconciliation. AI damage detection (A2 possible_damage) vs human-confirmed damage. Egypt Nafeza adapter (UCR applicability per trade).",
  },

  // ─── 5. MULTI-MODAL ───────────────────────────────────────────────────────
  {
    mode: "MULTI_MODAL",
    label: "Multi-Modal",
    shortLabel: "Multi",
    icon: Layers,
    accent: "#a855f7",
    accentSoft: "rgba(168,85,247,0.14)",
    status: "COMPLETE",
    portal: "Multi-Modal Chain Builder (surface at #freight)",
    backendModule: "POST /api/sgtx/execution/multimodal (chain creation) + GET /api/sgtx/execution/multimodal/[ustn] + /api/sgtx/control-tower/multimodal + /api/sgtx/readiness/multimodal-tests",
    speed: "Variable (depends on leg combination)",
    costRange: "$0.08–0.30/kg (optimized across modes)",
    bestFor: "Cost-optimized or balanced (speed+cost) cross-continental cargo — sea + rail + truck, air + truck",
    typicalTransitTime: "10–25 days (sea+rail+truck), 3–7 days (air+truck)",
    equipment: ["Combines equipment from 2+ modes (e.g., 40' container on vessel → rail → truck chassis)"],
    documents: [
      { type: "FBL", name: "FIATA Multi-Modal Bill of Lading (FBL)", digital: true },
      { type: "MULTI-CMR", name: "Multi-Modal CMR (road legs)", digital: true },
      { type: "T1", name: "T1 Transit Document (EU customs)", digital: true },
      { type: "CARNET", name: "TIR Carnet (if applicable)", digital: true },
    ],
    milestones: [
      { code: "LEG1-START", name: "Leg 1 Dispatch (e.g., sea OR air)", description: "First transport leg begins" },
      { code: "HUB1", name: "Hub 1 Arrival (e.g., destination port/airport)", description: "First leg arrives at transshipment hub" },
      { code: "CUST1", name: "Customs Transit (hub 1)", description: "Transit customs clearance (T1/TIR)" },
      { code: "LEG2-START", name: "Leg 2 Dispatch (e.g., truck OR rail)", description: "Second transport leg begins" },
      { code: "DELIVERY", name: "Final Delivery", description: "Cargo delivered to consignee (door)" },
    ],
    workflow: [
      "Multi-Modal RFQ (specify origin, destination, preferred modes)",
      "Route Optimization (transport-graph: cost vs speed vs risk per leg)",
      "Leg 1 carrier selection (e.g., sea vessel OR air flight)",
      "Leg 1 execution + milestone tracking",
      "Hub arrival + customs transit (T1/TIR/carnet)",
      "Leg 2 carrier selection (e.g., truck OR rail)",
      "Leg 2 execution + milestone tracking",
      "FIATA FBL issuance (multi-modal B/L)",
      "Final delivery + settlement (ISO 20022)",
    ],
    specRef: "§12.6 Multi-Modal Chain, §20 Transport Graph — IMPLEMENTED (session-5/6)",
    description: "Multi-modal transport combines 2+ freight modes (sea+truck, air+truck, sea+rail+truck) into one through-B/L (FIATA FBL). IMPLEMENTED: POST /api/sgtx/execution/multimodal creates leg chains, TransportGraph + TransportLeg + TransportDocument Prisma models, control-tower/multimodal aggregate, 10 readiness test scenarios. NOTE: this registry uses the legacy 'MULTI_MODAL' label (with underscore) for presentation; the canonical DB/code enum is 'MULTIMODAL' (no underscore) — see v1/trade/request/submit/route.ts.",
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────────────────────────

export const MODE_BY_CODE: Record<TransportMode, TransportModeProfile> =
  Object.fromEntries(TRANSPORT_MODES.map(m => [m.mode, m])) as Record<TransportMode, TransportModeProfile>;

export function getMode(code: TransportMode): TransportModeProfile | undefined {
  return MODE_BY_CODE[code];
}

export const MODE_SUMMARY = {
  total: TRANSPORT_MODES.length,
  complete: TRANSPORT_MODES.filter(m => m.status === "COMPLETE").length,
  partial: TRANSPORT_MODES.filter(m => m.status === "PARTIAL").length,
  missing: TRANSPORT_MODES.filter(m => m.status === "MISSING").length,
};

export const STATUS_META: Record<ModeStatus, { label: string; color: string }> = {
  COMPLETE: { label: "Complete", color: "#34d399" },
  PARTIAL:  { label: "Partial",  color: "#fbbf24" },
  MISSING:  { label: "Missing",  color: "#f87171" },
};
