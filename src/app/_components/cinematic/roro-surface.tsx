"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — RoRo (ROLL-ON / ROLL-OFF) PORTAL SURFACE
// ═══════════════════════════════════════════════════════════════════════════════
// Cinematic modal exposing the SGTX RoRo engine on the landing page.
// Mirrors portal-launcher.tsx + air-freight-surface.tsx: fixed inset, backdrop
// blur, scale-in, body-scroll-lock, Esc-to-close.
//
// RoRo-themed accent is AMBER / ORANGE (NOT blue/indigo) — the colour of
// harbour ramp lights + dawn ferry crossings — with a slate/stone base.
//
// Backend reference:
//   • src/lib/sgtx/roro/index.ts — Articles 55-86 of the SGTX v13.1 spec:
//       Art 55-56 RORO_MASTER_OBJECT (RoRoShipment)
//       Art 57-58 RORO_UNIT_IDENTITY (RoRoUnit, vehicle types)
//       Art 59-62 Booking / Voyage / Manifest / VIN-level Customs Reconciliation
//       Art 63-66 Terminal / Yard / Gate / Inspection engines
//       Art 67    Damage comparison (A2 POSSIBLE_DAMAGE vs human CONFIRMED_DAMAGE)
//       Art 72    RORO_BILL_OF_LADING
//       Art 74-75 Unit state machine (19 states) + Vessel state (12 states, kept separate)
//       Art 77    Egypt RoRo adapter (Nafeza applicability per trade, UCR)
//   • 15+ API routes under /api/sgtx/roro/ (bookings, voyage, units, yard,
//     gate, inspection, BL, egypt-adapter).
//   • TCN manifest: src/lib/sgtx/tcn/roro-manifest.ts
//     (Trans-Mediterranean Corridor RoRo operations).
//
// This is a presentational showcase — all data below is mock; no live API
// calls are made on render. Cumulative values are pre-computed with
// Array.prototype.reduce before render (no mutation during render).
// ═══════════════════════════════════════════════════════════════════════════════

import { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Anchor,
  Ship,
  Car,
  Truck,
  Package,
  FileText,
  Search,
  Wrench,
  AlertTriangle,
  CheckCircle2,
  X,
  MapPin,
  Building2,
  Hash,
  Users,
  Calendar,
  ArrowRight,
  ScanLine,
  ClipboardCheck,
  ShieldAlert,
  Boxes,
  Layers,
  Workflow,
} from "lucide-react";
import { CountryFlag } from "../ui-ext/country-flag";

// ─── UN/LOCODE → ISO 3166-1 alpha-2 (POL/POD country flag lookup) ───────
// UN/LOCODE format is `[2-letter country code][3-letter location]` (e.g. EGALY =
// Alexandria, Egypt; FRMRS = Marseille, France). So extracting the first two
// chars gives us the country code for the country flag.
function locodeToCountry(locode: string): string | undefined {
  if (!locode || locode.length < 5) return undefined;
  const cc = locode.slice(0, 2).toUpperCase();
  // A-Z only — filter out numeric / symbolic codes (XX999 etc.)
  if (!/^[A-Z]{2}$/.test(cc)) return undefined;
  return cc;
}

// Helper — renders the inline country flag for a POL/POD UN/LOCODE.
function LocodeFlag({ locode }: { locode: string }) {
  const code = locodeToCountry(locode);
  if (!code) return null;
  return <CountryFlag alpha2={code} size="xs" fallbackEmoji />;
}

// ─── Props ──────────────────────────────────────────────────────────────────
export interface RoRoSurfaceProps {
  open: boolean;
  onClose: () => void;
}

// ─── Accent system (NO blue/indigo as primary) ──────────────────────────────
// Amber primary (ramp / dawn light) + orange bright + slate base.
const ACCENT_AMBER = "#F5821F"; // primary — brand orange (RoRo vehicles)
const ACCENT_ORANGE = "#fb923c"; // bright highlight
const ACCENT_STONE = "#a8a29e"; // slate/stone neutral text

// ─── The 19-state RoRo unit state machine (Art 74) ──────────────────────────
// Mirrors src/lib/sgtx/roro/index.ts RORO_UNIT_STATUSES verbatim.
const RORO_UNIT_STATUSES = [
  "BOOKED",
  "DOCUMENTS_PENDING",
  "CUSTOMS_PENDING",
  "READY_FOR_GATE",
  "GATE_IN",
  "INSPECTION_PENDING",
  "INSPECTED",
  "YARD",
  "READY_FOR_LOAD",
  "LOADED",
  "AT_SEA",
  "TRANSSHIPMENT",
  "DISCHARGED",
  "DESTINATION_YARD",
  "CUSTOMS_HOLD",
  "CUSTOMS_RELEASED",
  "DELIVERY_ORDER",
  "READY_FOR_GATE_OUT",
  "GATE_OUT",
  "DELIVERED",
  "ACCEPTED",
] as const;
type UnitStatus = (typeof RORO_UNIT_STATUSES)[number];

// State colour grouping by lifecycle phase (used by the visual flow + chips).
type PhaseKey =
  | "booking"
  | "gate"
  | "inspection"
  | "yard"
  | "at_sea"
  | "customs"
  | "delivery"
  | "accepted";

interface PhaseMeta {
  label: string;
  color: string;
  states: UnitStatus[];
}

const STATE_PHASES: PhaseMeta[] = [
  {
    label: "Booking",
    color: "#94a3b8",
    states: ["BOOKED", "DOCUMENTS_PENDING", "CUSTOMS_PENDING"],
  },
  {
    label: "Gate",
    color: ACCENT_AMBER,
    states: ["READY_FOR_GATE", "GATE_IN"],
  },
  {
    label: "Inspection",
    color: "#facc15",
    states: ["INSPECTION_PENDING", "INSPECTED"],
  },
  {
    label: "Yard",
    color: "#a3a3a3",
    states: ["YARD", "READY_FOR_LOAD"],
  },
  {
    label: "At-sea",
    color: ACCENT_ORANGE,
    states: [
      "LOADED",
      "AT_SEA",
      "TRANSSHIPMENT",
      "DISCHARGED",
      "DESTINATION_YARD",
    ],
  },
  {
    label: "Customs",
    color: "#fb7185",
    states: ["CUSTOMS_HOLD", "CUSTOMS_RELEASED"],
  },
  {
    label: "Delivery",
    color: "#34d399",
    states: [
      "DELIVERY_ORDER",
      "READY_FOR_GATE_OUT",
      "GATE_OUT",
      "DELIVERED",
    ],
  },
  {
    label: "Accepted",
    color: "#10b981",
    states: ["ACCEPTED"],
  },
];

// Map state → { phase label, color } for O(1) lookup when colouring a chip.
const STATE_META: Record<UnitStatus, { color: string; phase: string }> =
  STATE_PHASES.reduce((acc, p) => {
    for (const s of p.states) {
      acc[s] = { color: p.color, phase: p.label };
    }
    return acc;
  }, {} as Record<UnitStatus, { color: string; phase: string }>);

// Custom scrollbar styling scoped to this surface only. Injected once with a
// stable string so React does not re-render the <style> node each render.
const RORO_SCROLLBAR_CSS = `
.roro-surface-scroll::-webkit-scrollbar { width: 6px; height: 6px; }
.roro-surface-scroll::-webkit-scrollbar-track { background: transparent; }
.roro-surface-scroll::-webkit-scrollbar-thumb {
  background: rgba(245, 158, 11, 0.28);
  border-radius: 999px;
}
.roro-surface-scroll::-webkit-scrollbar-thumb:hover {
  background: rgba(245, 158, 11, 0.48);
}
.roro-surface-scroll {
  scrollbar-width: thin;
  scrollbar-color: rgba(245, 158, 11, 0.28) transparent;
}
`;

// ─── Mock data: RoRo voyages (Art 55-56 — RoRoShipment) ─────────────────────
interface RoRoVoyage {
  ref: string;
  ustn: string;
  vessel: string;
  voyageNo: string;
  pol: string;
  polCode: string;
  pod: string;
  podCode: string;
  etd: string;
  eta: string;
  operator: string;
  status: string;
  units: number;
  blRef: string;
}

const VOYAGES: RoRoVoyage[] = [
  {
    ref: "RORO-2026-EG-001",
    ustn: "USTN-2026-CAIRO-00891",
    vessel: "TUTANXCAR Ferry",
    voyageNo: "VOY-245",
    pol: "Alexandria",
    polCode: "EGALY",
    pod: "Marseille",
    podCode: "FRMRS",
    etd: "2026-02-14 18:00 UTC",
    eta: "2026-02-17 09:30 UTC",
    operator: "Nafeza RoRo Lines",
    status: "AT_SEA",
    units: 187,
    blRef: "RBL-2026-0001",
  },
  {
    ref: "RORO-2026-EG-002",
    ustn: "USTN-2026-CAIRO-00892",
    vessel: "Cairo RoRo Express",
    voyageNo: "VOY-118",
    pol: "Alexandria",
    polCode: "EGALY",
    pod: "Trieste",
    podCode: "ITTRS",
    etd: "2026-02-18 14:00 UTC",
    eta: "2026-02-21 07:00 UTC",
    operator: "MedTrade Marine",
    status: "BOOKED",
    units: 142,
    blRef: "RBL-2026-0002",
  },
  {
    ref: "RORO-2026-EG-003",
    ustn: "USTN-2026-CAIRO-00893",
    vessel: "Nile Star Carrier",
    voyageNo: "VOY-073",
    pol: "Alexandria",
    polCode: "EGALY",
    pod: "Mersin",
    podCode: "TRMER",
    etd: "2026-02-22 06:00 UTC",
    eta: "2026-02-24 16:30 UTC",
    operator: "EastMed RoRo Co.",
    status: "DISCHARGED",
    units: 96,
    blRef: "RBL-2026-0003",
  },
  {
    ref: "RORO-2026-EG-004",
    ustn: "USTN-2026-CAIRO-00894",
    vessel: "TUTANXCAR Ferry",
    voyageNo: "VOY-251",
    pol: "Alexandria",
    polCode: "EGALY",
    pod: "Marseille",
    podCode: "FRMRS",
    etd: "2026-02-28 18:00 UTC",
    eta: "2026-03-03 09:30 UTC",
    operator: "Nafeza RoRo Lines",
    status: "DELIVERED",
    units: 168,
    blRef: "RBL-2026-0004",
  },
];

const VOYAGE_STATUS_META: Record<string, { color: string }> = {
  BOOKED: { color: "#94a3b8" },
  LOADED: { color: ACCENT_AMBER },
  AT_SEA: { color: ACCENT_ORANGE },
  DISCHARGED: { color: "#facc15" },
  DELIVERED: { color: "#10b981" },
};

// ─── Mock data: RoRo units (Art 57-58 — vehicle types + 19-state machine) ─
type VehicleType =
  | "Vehicle Saloon"
  | "SUV"
  | "Truck"
  | "Trailer"
  | "Bus"
  | "Heavy Equipment";

interface RoRoUnit {
  vin: string;
  type: VehicleType;
  state: UnitStatus;
  bookingRef: string;
  driver: string;
  yardSlot: string;
  inspectionStatus: "PENDING" | "PASSED" | "DAMAGE_FOUND";
}

const UNITS: RoRoUnit[] = [
  {
    vin: "WBXT12345678901234",
    type: "Vehicle Saloon",
    state: "AT_SEA",
    bookingRef: "RORO-2026-EG-001",
    driver: "Self-drive",
    yardSlot: "B-12-A",
    inspectionStatus: "PASSED",
  },
  {
    vin: "JTMZB3JV8N0123456",
    type: "SUV",
    state: "YARD",
    bookingRef: "RORO-2026-EG-002",
    driver: "Self-drive",
    yardSlot: "C-04-D",
    inspectionStatus: "PENDING",
  },
  {
    vin: "1FUJGLDR8XLA12345",
    type: "Truck",
    state: "CUSTOMS_HOLD",
    bookingRef: "RORO-2026-EG-003",
    driver: "Hassan M. (Lic. EG-CDL-44120)",
    yardSlot: "A-22-F",
    inspectionStatus: "DAMAGE_FOUND",
  },
  {
    vin: "4V4NC9EH8LN123456",
    type: "Trailer",
    state: "DELIVERED",
    bookingRef: "RORO-2026-EG-004",
    driver: "Self-drive",
    yardSlot: "D-01-A",
    inspectionStatus: "PASSED",
  },
  {
    vin: "WP1ZZA9P7KLA12345",
    type: "Bus",
    state: "GATE_IN",
    bookingRef: "RORO-2026-EG-002",
    driver: "Mariam A. (Lic. EG-PSV-22187)",
    yardSlot: "B-08-C",
    inspectionStatus: "PENDING",
  },
  {
    vin: "1XKDP49XXNJ123456",
    type: "Heavy Equipment",
    state: "INSPECTED",
    bookingRef: "RORO-2026-EG-001",
    driver: "Self-drive (escort required)",
    yardSlot: "E-15-B",
    inspectionStatus: "DAMAGE_FOUND",
  },
];

const INSPECTION_BADGE_META: Record<
  RoRoUnit["inspectionStatus"],
  { color: string }
> = {
  PENDING: { color: "#facc15" },
  PASSED: { color: "#10b981" },
  DAMAGE_FOUND: { color: "#fb7185" },
};

const VEHICLE_ICON: Record<VehicleType, React.ComponentType<{ className?: string; style?: React.CSSProperties }>> = {
  "Vehicle Saloon": Car,
  SUV: Car,
  Truck,
  Trailer: Package,
  Bus: Users,
  "Heavy Equipment": Wrench,
};

// ─── Mock data: Egypt RoRo adapter decisions (Art 77) ───────────────────────
type NafezaDecision = "REQUIRED" | "NOT_REQUIRED" | "CONDITIONAL";

interface EgyptTrade {
  tradeNo: number;
  origin: string;
  originCode: string;
  destination: string;
  destinationCode: string;
  commodity: string;
  nafezaDecision: NafezaDecision;
  ucr: string;
  regulatoryBasis: string;
  customsChannel: string;
}

const EGYPT_TRADES: EgyptTrade[] = [
  {
    tradeNo: 1,
    origin: "Alexandria",
    originCode: "EGALY",
    destination: "Marseille",
    destinationCode: "FRMRS",
    commodity: "Vehicles (saloon + SUV)",
    nafezaDecision: "REQUIRED",
    ucr: "EG-NAFEZA-2026-0001",
    regulatoryBasis:
      "Origin = EG → Nafeza single-window applies. EX1 export declaration + UCR Verification required.",
    customsChannel: "EX1 (export) · UCR Verification · Manifest",
  },
  {
    tradeNo: 2,
    origin: "Alexandria",
    originCode: "EGALY",
    destination: "Aqaba",
    destinationCode: "JOAQJ",
    commodity: "Commercial trucks",
    nafezaDecision: "NOT_REQUIRED",
    ucr: "EG-JO-2026-0007",
    regulatoryBasis:
      "EG-JO bilateral agreement (1996) exempts registered bilateral RoRo from Nafeza single-window. Manifest still filed.",
    customsChannel: "Bilateral · Manifest only",
  },
  {
    tradeNo: 3,
    origin: "Damietta",
    originCode: "EGDAM",
    destination: "Trieste",
    destinationCode: "ITTRS",
    commodity: "Heavy equipment (cranes)",
    nafezaDecision: "CONDITIONAL",
    ucr: "EG-IT-ADV-2026-0012",
    regulatoryBasis:
      "EG-IT advanced ruling pending (Art 76). Nafeza applies conditionally — advanced ruling certificate required at gate-in.",
    customsChannel: "T1 (transit) · Advanced ruling",
  },
];

const NAFEZA_DECISION_META: Record<
  NafezaDecision,
  { color: string; label: string }
> = {
  REQUIRED: { color: ACCENT_ORANGE, label: "Nafeza REQUIRED" },
  NOT_REQUIRED: { color: "#34d399", label: "Nafeza NOT REQUIRED" },
  CONDITIONAL: { color: "#facc15", label: "Nafeza CONDITIONAL" },
};

// ─── Mock data: Inspections (Art 67 — A2 vs human boundary) ────────────────
type InspectorType = "A2 AI Vision System" | "Human Inspector (Licensed)";
type DamageVerdict =
  | "POSSIBLE_DAMAGE"
  | "NO_DAMAGE_CONFIRMED"
  | "CONFIRMED_DAMAGE";

interface SuspectArea {
  area: string;
  confidence: number; // % — only meaningful for A2 records
}

interface InspectionRecord {
  id: string;
  unitVin: string;
  voyageRef: string;
  inspectorType: InspectorType;
  verdict: DamageVerdict;
  suspectAreas: SuspectArea[]; // A2 only — POSSIBLE_DAMAGE candidates
  confirmedDamage?: string; // Human only — when CONFIRMED_DAMAGE
  photos: number;
  decisionTs: string;
}

const INSPECTIONS: InspectionRecord[] = [
  {
    id: "INS-RORO-0001",
    unitVin: "WBXT12345678901234",
    voyageRef: "RORO-2026-EG-001",
    inspectorType: "A2 AI Vision System",
    verdict: "POSSIBLE_DAMAGE",
    suspectAreas: [
      { area: "Front bumper — scratch (left corner)", confidence: 87 },
      { area: "Driver door — dent (mid panel)", confidence: 62 },
    ],
    photos: 14,
    decisionTs: "2026-02-13 11:24 UTC",
  },
  {
    id: "INS-RORO-0002",
    unitVin: "WBXT12345678901234",
    voyageRef: "RORO-2026-EG-001",
    inspectorType: "Human Inspector (Licensed)",
    verdict: "NO_DAMAGE_CONFIRMED",
    suspectAreas: [],
    confirmedDamage: undefined,
    photos: 14,
    decisionTs: "2026-02-13 14:08 UTC",
  },
  {
    id: "INS-RORO-0003",
    unitVin: "1FUJGLDR8XLA12345",
    voyageRef: "RORO-2026-EG-003",
    inspectorType: "A2 AI Vision System",
    verdict: "POSSIBLE_DAMAGE",
    suspectAreas: [
      { area: "Rear trailer hitch — bent (45° offset)", confidence: 91 },
      { area: "Cab roof — hail pitting", confidence: 73 },
    ],
    photos: 9,
    decisionTs: "2026-02-22 05:41 UTC",
  },
  {
    id: "INS-RORO-0004",
    unitVin: "1FUJGLDR8XLA12345",
    voyageRef: "RORO-2026-EG-003",
    inspectorType: "Human Inspector (Licensed)",
    verdict: "CONFIRMED_DAMAGE",
    suspectAreas: [],
    confirmedDamage:
      "Rear trailer hitch confirmed bent — 47° offset measured with caliper. Cab roof hail pitting confirmed across 0.8 m².",
    photos: 11,
    decisionTs: "2026-02-22 08:12 UTC",
  },
  {
    id: "INS-RORO-0005",
    unitVin: "1XKDP49XXNJ123456",
    voyageRef: "RORO-2026-EG-001",
    inspectorType: "A2 AI Vision System",
    verdict: "POSSIBLE_DAMAGE",
    suspectAreas: [
      { area: "Boom arm — hydraulic leak (joint 3)", confidence: 84 },
      { area: "Outrigger pad — surface corrosion", confidence: 58 },
    ],
    photos: 17,
    decisionTs: "2026-02-13 09:17 UTC",
  },
];

const VERDICT_META: Record<
  DamageVerdict,
  { color: string; label: string; icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }> }
> = {
  POSSIBLE_DAMAGE: { color: "#facc15", label: "POSSIBLE_DAMAGE", icon: AlertTriangle },
  NO_DAMAGE_CONFIRMED: { color: "#10b981", label: "NO_DAMAGE_CONFIRMED", icon: CheckCircle2 },
  CONFIRMED_DAMAGE: { color: "#fb7185", label: "CONFIRMED_DAMAGE", icon: ShieldAlert },
};

// ─── Tabs ────────────────────────────────────────────────────────────────────
const TABS = [
  { id: "voyages", label: "Voyages", icon: Ship },
  { id: "units", label: "Units", icon: Car },
  { id: "egypt", label: "Egypt Adapter", icon: Anchor },
  { id: "inspections", label: "Inspections", icon: Search },
] as const;

type TabId = (typeof TABS)[number]["id"];

// ═══════════════════════════════════════════════════════════════════════════════
// COMPONENT
// ═══════════════════════════════════════════════════════════════════════════════

export function RoRoSurface({ open, onClose }: RoRoSurfaceProps) {
  const [activeTab, setActiveTab] = useState<TabId>("voyages");
  // For Tab 2 — clicking a state chip highlights a sample unit currently at
  // that state. Falls back to "no match" highlight (border-only) when none.
  const [highlightState, setHighlightState] = useState<UnitStatus | null>(null);

  // Lock body scroll while open
  useEffect(() => {
    if (open) {
      const prev = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = prev;
      };
    }
  }, [open]);

  // Esc to close
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && open) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  // Pre-compute cumulative totals with reduce (no mutation during render).
  const totalVoyageUnits = useMemo(
    () => VOYAGES.reduce((sum, v) => sum + v.units, 0),
    [],
  );
  const totalDamageFound = useMemo(
    () => UNITS.reduce((s, u) => s + (u.inspectionStatus === "DAMAGE_FOUND" ? 1 : 0), 0),
    [],
  );

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          className="fixed inset-0 z-[75] bg-[rgba(2,4,12,0.85)] backdrop-blur-2xl flex items-center justify-center p-0 sm:p-3 lg:p-6"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label="RoRo Portal Surface"
        >
          {/* Inject scoped scrollbar styling once */}
          <style dangerouslySetInnerHTML={{ __html: RORO_SCROLLBAR_CSS }} />

          <motion.div
            initial={{ scale: 0.96, opacity: 0, y: 12 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.97, opacity: 0, y: 8 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-[1200px] max-h-[calc(100vh-0rem)] sm:max-h-[calc(100vh-1.5rem)] lg:max-h-[calc(100vh-3rem)] rounded-none sm:rounded-2xl border border-white/[0.08] bg-[#050816]/95 shadow-2xl overflow-hidden flex flex-col"
          >
            {/* Header */}
            <header
              className="flex items-center justify-between gap-3 px-4 lg:px-6 h-14 border-b border-white/[0.06] flex-shrink-0"
              style={{
                background: `linear-gradient(to right, ${ACCENT_AMBER}15, transparent)`,
              }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0"
                  style={{
                    background: `${ACCENT_AMBER}15`,
                    border: `1px solid ${ACCENT_AMBER}40`,
                    boxShadow: `0 0 20px ${ACCENT_AMBER}30`,
                  }}
                >
                  <Anchor
                    className="w-4 h-4"
                    style={{ color: ACCENT_ORANGE }}
                  />
                </div>
                <div className="min-w-0">
                  <h2 className="text-[14px] font-bold text-white tracking-tight">
                    RoRo Portal Surface
                  </h2>
                  <p className="text-[10px] font-mono text-slate-500 truncate">
                    RORO-SHIPMENT · UNIT-19-STATE · EGYPT ADAPTER · ART 67
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-2 rounded-md text-slate-400 hover:text-white hover:bg-white/5 transition-colors flex-shrink-0"
                aria-label="Close RoRo surface"
              >
                <X className="w-4 h-4" />
              </button>
            </header>

            {/* Tabs */}
            <nav
              aria-label="RoRo sections"
              className="flex items-center gap-1 px-3 lg:px-5 py-2 border-b border-white/[0.06] flex-shrink-0 overflow-x-auto roro-surface-scroll"
            >
              {TABS.map((t) => {
                const TIcon = t.icon;
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => setActiveTab(t.id)}
                    aria-current={active ? "page" : undefined}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[12px] font-medium whitespace-nowrap transition-all ${
                      active
                        ? "bg-white/[0.08] text-white border border-white/[0.1]"
                        : "text-slate-400 border border-transparent hover:text-white hover:bg-white/[0.04]"
                    }`}
                  >
                    <TIcon
                      className="w-3.5 h-3.5"
                      style={{ color: active ? ACCENT_ORANGE : undefined }}
                    />
                    {t.label}
                  </button>
                );
              })}
            </nav>

            {/* Body */}
            <div className="flex-1 overflow-y-auto roro-surface-scroll bg-[#02040c]/40 p-4 lg:p-6">
              {activeTab === "voyages" && (
                <VoyagesTab totalUnits={totalVoyageUnits} />
              )}
              {activeTab === "units" && (
                <UnitsTab
                  highlightState={highlightState}
                  setHighlightState={setHighlightState}
                  damageFound={totalDamageFound}
                />
              )}
              {activeTab === "egypt" && <EgyptTab />}
              {activeTab === "inspections" && <InspectionsTab />}
            </div>

            {/* Footer — backend reference */}
            <footer className="px-4 lg:px-6 py-2.5 border-t border-white/[0.06] flex items-center justify-between gap-3 text-[10px] text-slate-500 flex-shrink-0 flex-wrap">
              <span className="font-mono">
                <span className="text-slate-600">backend:</span>{" "}
                <span className="text-slate-400">
                  src/lib/sgtx/roro/index.ts (Articles 55-86)
                </span>{" "}
                <span className="text-slate-600">·</span>{" "}
                <span className="text-slate-400">
                  15+ routes under /api/sgtx/roro/
                </span>{" "}
                <span className="text-slate-600">·</span>{" "}
                <span className="text-slate-400">
                  TCN manifest: src/lib/sgtx/tcn/roro-manifest.ts
                </span>
              </span>
              <span className="font-mono text-slate-400">SGTX · RORO ENGINE</span>
            </footer>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// TAB 1 — VOYAGES (Art 55-56 RoRoShipment)
// ═══════════════════════════════════════════════════════════════════════════════
function VoyagesTab({ totalUnits }: { totalUnits: number }) {
  return (
    <div>
      <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
        <h3 className="text-[12px] font-mono uppercase tracking-[0.2em] text-slate-400">
          RoRo Voyages · {VOYAGES.length} live shipments
        </h3>
        <span className="text-[10px] text-slate-500 font-mono">
          {totalUnits.toLocaleString()} units in transit · Art 55-56
        </span>
      </div>
      <div className="max-h-96 overflow-y-auto roro-surface-scroll pr-1 space-y-2">
        {VOYAGES.map((v) => {
          const sm = VOYAGE_STATUS_META[v.status] ?? { color: "#94a3b8" };
          return (
            <article
              key={v.ref}
              className="rounded-xl border border-white/[0.06] bg-white/[0.02] hover:bg-white/[0.035] hover:border-white/[0.1] transition-colors p-3.5"
            >
              <div className="flex items-center justify-between gap-3 mb-2.5 flex-wrap">
                <div className="flex items-center gap-2.5">
                  <div
                    className="w-7 h-7 rounded-md flex items-center justify-center flex-shrink-0"
                    style={{
                      background: `${sm.color}15`,
                      border: `1px solid ${sm.color}30`,
                    }}
                  >
                    <Ship className="w-3.5 h-3.5" style={{ color: sm.color }} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[13px] font-semibold text-white font-mono">
                        {v.ref}
                      </span>
                      <span
                        className="text-[10px] font-mono px-1.5 py-0.5 rounded"
                        style={{
                          background: `${sm.color}15`,
                          color: sm.color,
                          border: `1px solid ${sm.color}30`,
                        }}
                      >
                        {v.status}
                      </span>
                    </div>
                    <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                      {v.ustn}
                    </div>
                  </div>
                </div>
                <div className="text-[10px] font-mono text-slate-400 flex items-center gap-1">
                  <Layers className="w-3 h-3" />
                  {v.units} units
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-[11px]">
                <Field label="Vessel" value={v.vessel} icon={Ship} />
                <Field label="Voyage no." value={v.voyageNo} icon={Hash} />
                <Field
                  label="POL (loading)"
                  value={
                    <span className="flex items-center gap-1">
                      <LocodeFlag locode={v.polCode} />
                      <span>{v.pol}</span>
                      <span className="text-slate-600 font-mono">({v.polCode})</span>
                    </span>
                  }
                  icon={MapPin}
                />
                <Field
                  label="POD (discharge)"
                  value={
                    <span className="flex items-center gap-1">
                      <LocodeFlag locode={v.podCode} />
                      <span>{v.pod}</span>
                      <span className="text-slate-600 font-mono">({v.podCode})</span>
                    </span>
                  }
                  icon={MapPin}
                  highlight
                />
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-[11px] mt-2 pt-2 border-t border-white/[0.04]">
                <Field label="ETD" value={v.etd} icon={Calendar} />
                <Field label="ETA" value={v.eta} icon={Calendar} />
                <Field label="Operator" value={v.operator} icon={Building2} />
                <Field label="Bill of Lading" value={v.blRef} icon={FileText} highlight />
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// TAB 2 — UNITS (Art 74 — 19-state machine, the centerpiece)
// ═══════════════════════════════════════════════════════════════════════════════
interface UnitsTabProps {
  highlightState: UnitStatus | null;
  setHighlightState: (s: UnitStatus | null) => void;
  damageFound: number;
}

function UnitsTab({
  highlightState,
  setHighlightState,
  damageFound,
}: UnitsTabProps) {
  return (
    <div className="space-y-5">
      {/* 19-state machine visual flow */}
      <section>
        <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
          <h3 className="text-[12px] font-mono uppercase tracking-[0.2em] text-slate-400 flex items-center gap-2">
            <Workflow
              className="w-3.5 h-3.5"
              style={{ color: ACCENT_ORANGE }}
            />
            19-State Unit Machine · Art 74
          </h3>
          <span className="text-[10px] text-slate-500 font-mono">
            click a chip to highlight matching units
            {highlightState ? ` · ${highlightState}` : ""}
          </span>
        </div>

        {/* Phase legend */}
        <div className="flex items-center flex-wrap gap-x-3 gap-y-1.5 mb-3 text-[10px] font-mono">
          {STATE_PHASES.map((p) => (
            <div key={p.label} className="flex items-center gap-1.5">
              <span
                className="w-2 h-2 rounded-sm"
                style={{
                  background: p.color,
                  boxShadow: `0 0 6px ${p.color}50`,
                }}
                aria-hidden
              />
              <span className="text-slate-400">{p.label}</span>
              <span className="text-slate-600">({p.states.length})</span>
            </div>
          ))}
        </div>

        {/* Phase-grouped state chips (wraps as needed) */}
        <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
          <div className="flex flex-col gap-2.5">
            {STATE_PHASES.map((phase) => (
              <div
                key={phase.label}
                className="flex items-start gap-2 flex-wrap"
              >
                <div
                  className="text-[10px] font-mono uppercase tracking-wider w-[68px] flex-shrink-0 pt-0.5"
                  style={{ color: phase.color }}
                >
                  {phase.label}
                </div>
                <div className="flex items-center flex-wrap gap-1.5">
                  {phase.states.map((s) => {
                    const active = highlightState === s;
                    const meta = STATE_META[s];
                    return (
                      <button
                        key={s}
                        onClick={() =>
                          setHighlightState(active ? null : s)
                        }
                        aria-pressed={active}
                        title={`${s} · ${meta.phase} phase`}
                        className="text-[10px] font-mono px-1.5 py-1 rounded transition-all border"
                        style={{
                          background: active
                            ? `${meta.color}25`
                            : `${meta.color}10`,
                          color: active ? "#fff" : meta.color,
                          borderColor: active
                            ? `${meta.color}80`
                            : `${meta.color}25`,
                          boxShadow: active
                            ? `0 0 12px ${meta.color}40`
                            : "none",
                        }}
                      >
                        {s}
                      </button>
                    );
                  })}
                  {phase.label !== "Accepted" && (
                    <ArrowRight
                      className="w-3 h-3 text-slate-700 ml-0.5"
                      aria-hidden
                    />
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Side-branch callout */}
        <div className="mt-2 text-[10px] text-slate-500 leading-snug px-1">
          Side branches:{" "}
          <span className="font-mono text-slate-400">CUSTOMS_HOLD</span> can be
          raised from CUSTOMS_PENDING / DISCHARGED / DESTINATION_YARD;{" "}
          <span className="font-mono text-slate-400">CUSTOMS_RELEASED</span>{" "}
          returns to the main flow at DELIVERY_ORDER.{" "}
          <span className="font-mono text-slate-400">ACCEPTED</span> is the
          sole terminal state.
        </div>
      </section>

      {/* Sample RoRo units */}
      <section>
        <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
          <h3 className="text-[12px] font-mono uppercase tracking-[0.2em] text-slate-400 flex items-center gap-2">
            <Car
              className="w-3.5 h-3.5"
              style={{ color: ACCENT_ORANGE }}
            />
            Sample RoRo Units ({UNITS.length})
          </h3>
          <span className="text-[10px] text-slate-500 font-mono">
            {damageFound} with damage flagged · Art 57-58
          </span>
        </div>
        <div className="max-h-[26rem] overflow-y-auto roro-surface-scroll pr-1 space-y-2">
          {UNITS.map((u) => {
            const meta = STATE_META[u.state];
            const isHi =
              highlightState !== null && u.state === highlightState;
            const Icon = VEHICLE_ICON[u.type] ?? Car;
            const insp = INSPECTION_BADGE_META[u.inspectionStatus];
            return (
              <article
                key={u.vin}
                className="rounded-xl border bg-white/[0.02] hover:bg-white/[0.035] transition-colors p-3.5"
                style={{
                  borderColor: isHi ? `${meta.color}80` : "rgba(255,255,255,0.06)",
                  boxShadow: isHi ? `0 0 18px ${meta.color}30` : "none",
                }}
              >
                <div className="flex items-center justify-between gap-3 mb-2.5 flex-wrap">
                  <div className="flex items-center gap-2.5">
                    <div
                      className="w-7 h-7 rounded-md flex items-center justify-center flex-shrink-0"
                      style={{
                        background: `${meta.color}15`,
                        border: `1px solid ${meta.color}30`,
                      }}
                    >
                      <Icon className="w-3.5 h-3.5" style={{ color: meta.color }} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[12px] font-mono font-bold text-white">
                          {u.vin}
                        </span>
                        <span
                          className="text-[9px] px-1.5 py-0.5 rounded"
                          style={{
                            background: `${meta.color}15`,
                            color: meta.color,
                            border: `1px solid ${meta.color}30`,
                          }}
                        >
                          {u.state}
                        </span>
                        <span
                          className="text-[9px] px-1.5 py-0.5 rounded"
                          style={{
                            background: `${insp.color}15`,
                            color: insp.color,
                            border: `1px solid ${insp.color}30`,
                          }}
                        >
                          INSP: {u.inspectionStatus}
                        </span>
                      </div>
                      <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                        {u.type}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-[11px]">
                  <Field label="Booking" value={u.bookingRef} icon={FileText} />
                  <Field label="Driver / mode" value={u.driver} icon={Users} wrap />
                  <Field label="Yard slot" value={u.yardSlot} icon={MapPin} mono />
                  <Field
                    label="Phase"
                    value={meta.phase}
                    icon={Workflow}
                    highlight
                  />
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// TAB 3 — EGYPT RORO ADAPTER (Art 77 — Nafeza applicability per trade)
// ═══════════════════════════════════════════════════════════════════════════════
function EgyptTab() {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between mb-1 flex-wrap gap-2">
        <h3 className="text-[12px] font-mono uppercase tracking-[0.2em] text-slate-400 flex items-center gap-2">
          <Anchor
            className="w-3.5 h-3.5"
            style={{ color: ACCENT_ORANGE }}
          />
          Egypt RoRo Adapter · Art 77
        </h3>
        <span className="text-[10px] text-slate-500 font-mono">
          Nafeza applicability is decided per-trade — NOT one-size-fits-all
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {EGYPT_TRADES.map((t) => {
          const d = NAFEZA_DECISION_META[t.nafezaDecision];
          return (
            <article
              key={t.tradeNo}
              className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5 flex flex-col"
            >
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-[10px] font-mono text-slate-500">
                  Trade #{t.tradeNo}
                </span>
                <span
                  className="text-[9px] font-mono px-2 py-0.5 rounded"
                  style={{
                    background: `${d.color}15`,
                    color: d.color,
                    border: `1px solid ${d.color}30`,
                  }}
                >
                  {d.label}
                </span>
              </div>

              <div className="flex items-center gap-2 text-[11px] font-mono mb-3">
                <span className="text-slate-300">{t.originCode}</span>
                <ArrowRight className="w-3 h-3 text-slate-600" />
                <span className="text-slate-300">{t.destinationCode}</span>
                <span className="text-slate-600 text-[10px]">
                  · {t.commodity}
                </span>
              </div>

              <div className="space-y-1.5 text-[11px] flex-1">
                <MiniField label="UCR reference" value={t.ucr} mono highlight />
                <MiniField label="Regulatory basis" value={t.regulatoryBasis} wrap />
                <MiniField
                  label="Required customs channel"
                  value={t.customsChannel}
                  mono
                  wrap
                />
              </div>

              <div className="mt-3 pt-2 border-t border-white/[0.05] text-[10px] text-slate-500 leading-snug">
                Origin: {t.origin} ({t.originCode}) · Destination: {t.destination} (
                {t.destinationCode})
              </div>
            </article>
          );
        })}
      </div>

      {/* Adapter decision-matrix callout */}
      <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
        <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1.5">
          <Anchor className="w-3 h-3" />
          Adapter decision matrix
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-[11px]">
          <div className="flex items-start gap-2">
            <CheckCircle2
              className="w-3.5 h-3.5 flex-shrink-0 mt-0.5"
              style={{ color: ACCENT_ORANGE }}
            />
            <div className="leading-snug text-slate-300">
              <span className="font-mono text-slate-400">REQUIRED</span> when
              origin OR destination = EG → Nafeza single-window applies; UCR +
              manifest required.
            </div>
          </div>
          <div className="flex items-start gap-2">
            <CheckCircle2
              className="w-3.5 h-3.5 flex-shrink-0 mt-0.5"
              style={{ color: "#34d399" }}
            />
            <div className="leading-snug text-slate-300">
              <span className="font-mono text-slate-400">NOT_REQUIRED</span>{" "}
              when a bilateral agreement (e.g. EG-JO 1996) covers the trade;
              manifest still filed.
            </div>
          </div>
          <div className="flex items-start gap-2">
            <CheckCircle2
              className="w-3.5 h-3.5 flex-shrink-0 mt-0.5"
              style={{ color: "#facc15" }}
            />
            <div className="leading-snug text-slate-300">
              <span className="font-mono text-slate-400">CONDITIONAL</span> when
              an advanced ruling is pending (Art 76); certificate required at
              gate-in.
            </div>
          </div>
        </div>
        <div className="mt-3 text-[10px] text-slate-500 leading-snug">
          Customs procedure codes:{" "}
          <span className="font-mono text-slate-400">EX1</span> (export from EG)
          · <span className="font-mono text-slate-400">IM4</span> (import into
          EG) · <span className="font-mono text-slate-400">T1</span> (transit
          through EG). The{" "}
          <span className="font-mono text-slate-400">Empty Containers</span>{" "}
          message is intentionally omitted for RoRo (it is container-only).
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// TAB 4 — INSPECTIONS (Art 67 — A2 vs human boundary)
// ═══════════════════════════════════════════════════════════════════════════════
function InspectionsTab() {
  // Pre-compute counts (no mutation during render).
  const a2Count = INSPECTIONS.reduce(
    (s, r) => s + (r.inspectorType === "A2 AI Vision System" ? 1 : 0),
    0,
  );
  const humanCount = INSPECTIONS.length - a2Count;
  const possibleCount = INSPECTIONS.reduce(
    (s, r) => s + (r.verdict === "POSSIBLE_DAMAGE" ? 1 : 0),
    0,
  );
  const confirmedCount = INSPECTIONS.reduce(
    (s, r) => s + (r.verdict === "CONFIRMED_DAMAGE" ? 1 : 0),
    0,
  );

  return (
    <div className="space-y-4">
      {/* Boundary callout banner (required by spec) */}
      <div
        className="rounded-xl border p-4 flex items-start gap-3"
        style={{
          background: `${ACCENT_AMBER}08`,
          borderColor: `${ACCENT_AMBER}30`,
        }}
      >
        <ShieldAlert
          className="w-4 h-4 flex-shrink-0 mt-0.5"
          style={{ color: ACCENT_ORANGE }}
        />
        <div className="text-[11px] text-slate-200 leading-snug">
          <span className="font-semibold text-white">
            AI Vision emits POSSIBLE_DAMAGE only.
          </span>{" "}
          Only a licensed human inspector can elevate to CONFIRMED_DAMAGE. The
          RoRo engine preserves this boundary —{" "}
          <span className="font-mono text-slate-300">
            recordInspection(aiDamageAssessment)
          </span>{" "}
          is stored separately from human-confirmed{" "}
          <span className="font-mono text-slate-300">newDamage</span>.
        </div>
      </div>

      {/* Summary stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        <StatCard label="Inspections" value={INSPECTIONS.length} icon={Search} color={ACCENT_STONE} />
        <StatCard label="A2 AI assessments" value={a2Count} icon={ScanLine} color="#facc15" />
        <StatCard label="Human inspectors" value={humanCount} icon={ClipboardCheck} color="#34d399" />
        <StatCard
          label="Confirmed damage"
          value={confirmedCount}
          icon={ShieldAlert}
          color="#fb7185"
        />
      </div>

      <div className="flex items-center justify-between flex-wrap gap-2">
        <h3 className="text-[12px] font-mono uppercase tracking-[0.2em] text-slate-400 flex items-center gap-2">
          <Search
            className="w-3.5 h-3.5"
            style={{ color: ACCENT_ORANGE }}
          />
          Inspection Records
        </h3>
        <span className="text-[10px] text-slate-500 font-mono">
          {possibleCount} POSSIBLE_DAMAGE (A2, non-authoritative) ·{" "}
          {confirmedCount} CONFIRMED_DAMAGE (human, authoritative)
        </span>
      </div>

      {/* Records — A2 and Human are paired where applicable */}
      <div className="max-h-[28rem] overflow-y-auto roro-surface-scroll pr-1 space-y-2">
        {INSPECTIONS.map((r) => {
          const v = VERDICT_META[r.verdict];
          const VIcon = v.icon;
          const isA2 = r.inspectorType === "A2 AI Vision System";
          const accentColor = isA2 ? "#facc15" : "#34d399";
          return (
            <article
              key={r.id}
              className="rounded-xl border bg-white/[0.02] hover:bg-white/[0.035] transition-colors p-3.5"
              style={{
                borderColor: isA2
                  ? "rgba(250,204,21,0.18)"
                  : "rgba(52,211,153,0.18)",
              }}
            >
              <div className="flex items-center justify-between gap-3 mb-2.5 flex-wrap">
                <div className="flex items-center gap-2.5">
                  <div
                    className="w-7 h-7 rounded-md flex items-center justify-center flex-shrink-0"
                    style={{
                      background: `${accentColor}15`,
                      border: `1px solid ${accentColor}30`,
                    }}
                  >
                    {isA2 ? (
                      <ScanLine
                        className="w-3.5 h-3.5"
                        style={{ color: accentColor }}
                      />
                    ) : (
                      <ClipboardCheck
                        className="w-3.5 h-3.5"
                        style={{ color: accentColor }}
                      />
                    )}
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[12px] font-mono font-bold text-white">
                        {r.id}
                      </span>
                      <span
                        className="text-[9px] px-1.5 py-0.5 rounded"
                        style={{
                          background: `${accentColor}15`,
                          color: accentColor,
                          border: `1px solid ${accentColor}30`,
                        }}
                      >
                        {isA2 ? "A2 AI" : "HUMAN"}
                      </span>
                    </div>
                    <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                      {r.inspectorType}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <VIcon className="w-3.5 h-3.5" style={{ color: v.color }} />
                  <span
                    className="text-[10px] font-mono px-1.5 py-0.5 rounded"
                    style={{
                      background: `${v.color}15`,
                      color: v.color,
                      border: `1px solid ${v.color}30`,
                    }}
                  >
                    {v.label}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-[11px]">
                <Field label="Unit VIN" value={r.unitVin} icon={Car} mono />
                <Field label="Voyage" value={r.voyageRef} icon={Ship} />
                <Field
                  label="Photos"
                  value={`${r.photos} frames`}
                  icon={Boxes}
                  mono
                />
                <Field
                  label="Decision at"
                  value={r.decisionTs}
                  icon={Calendar}
                />
              </div>

              {/* Verdict detail block — different shape for A2 vs human */}
              {isA2 ? (
                // A2 — list suspect areas with confidence %, NO confirmed
                <div className="mt-2 pt-2 border-t border-white/[0.04]">
                  <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-1.5 flex items-center gap-1">
                    <AlertTriangle
                      className="w-3 h-3"
                      style={{ color: "#facc15" }}
                    />
                    Suspect areas — AI POSSIBLE_DAMAGE (non-authoritative)
                  </div>
                  <ul className="space-y-1">
                    {r.suspectAreas.map((a, i) => (
                      <li
                        key={i}
                        className="flex items-center justify-between gap-2 text-[11px]"
                      >
                        <span className="text-slate-300 truncate">
                          {a.area}
                        </span>
                        <span
                          className="font-mono text-[10px] px-1.5 py-0.5 rounded"
                          style={{
                            background: "#facc1515",
                            color: "#facc15",
                            border: "1px solid #facc1530",
                          }}
                        >
                          {a.confidence}%
                        </span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-2 text-[10px] text-slate-500 leading-snug">
                    Stored as{" "}
                    <span className="font-mono text-slate-400">
                      aiDamageAssessment
                    </span>{" "}
                    — AI cannot elevate to CONFIRMED_DAMAGE or determine
                    liability. A human must review.
                  </div>
                </div>
              ) : (
                // Human — either NO_DAMAGE_CONFIRMED or CONFIRMED_DAMAGE with description
                <div className="mt-2 pt-2 border-t border-white/[0.04]">
                  <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-1.5 flex items-center gap-1">
                    <ClipboardCheck
                      className="w-3 h-3"
                      style={{ color: v.color }}
                    />
                    Human verdict — authoritative
                  </div>
                  {r.verdict === "NO_DAMAGE_CONFIRMED" ? (
                    <div className="text-[11px] text-slate-300 leading-snug">
                      Inspector reviewed the A2 POSSIBLE_DAMAGE candidates and
                      found{" "}
                      <span className="font-semibold" style={{ color: v.color }}>
                        no actionable damage
                      </span>
                      . Record sealed; no liability raised.
                    </div>
                  ) : (
                    <div
                      className="text-[11px] leading-snug"
                      style={{ color: "#fda4af" }}
                    >
                      {r.confirmedDamage}
                    </div>
                  )}
                  <div className="mt-2 text-[10px] text-slate-500 leading-snug">
                    Stored as{" "}
                    <span className="font-mono text-slate-400">newDamage</span>{" "}
                    — separate record from the A2 assessment.
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// Small presentational helpers
// ═══════════════════════════════════════════════════════════════════════════════

interface FieldProps {
  label: string;
  value: React.ReactNode;
  icon?: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  highlight?: boolean;
  mono?: boolean;
  wrap?: boolean;
}

function Field({
  label,
  value,
  icon: Icon,
  highlight = false,
  mono = false,
  wrap = false,
}: FieldProps) {
  return (
    <div className="flex items-start gap-1.5 min-w-0">
      {Icon ? (
        <Icon className="w-3 h-3 text-slate-600 mt-0.5 flex-shrink-0" />
      ) : null}
      <div className="min-w-0">
        <div className="text-[9px] uppercase tracking-wider text-slate-600 mb-0.5">
          {label}
        </div>
        <div
          className={`${wrap ? "leading-snug" : "truncate"} ${
            mono ? "font-mono" : ""
          } ${highlight ? "font-semibold" : "text-slate-300"}`}
          style={highlight ? { color: ACCENT_AMBER } : undefined}
        >
          {value}
        </div>
      </div>
    </div>
  );
}

interface MiniFieldProps {
  label: string;
  value: string;
  mono?: boolean;
  highlight?: boolean;
  wrap?: boolean;
}

function MiniField({
  label,
  value,
  mono = false,
  highlight = false,
  wrap = false,
}: MiniFieldProps) {
  return (
    <div
      className={`flex items-start justify-between gap-2 ${
        wrap ? "flex-col items-start" : ""
      }`}
    >
      <span className="text-[9px] uppercase tracking-wider text-slate-600">
        {label}
      </span>
      <span
        className={`text-[11px] ${mono ? "font-mono" : ""} ${
          highlight ? "font-semibold" : "text-slate-300"
        } ${wrap ? "leading-snug" : "truncate"}`}
        style={highlight ? { color: ACCENT_AMBER } : undefined}
      >
        {value}
      </span>
    </div>
  );
}

interface StatCardProps {
  label: string;
  value: number;
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  color: string;
}

function StatCard({ label, value, icon: Icon, color }: StatCardProps) {
  return (
    <div
      className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-3 flex items-center gap-2.5"
    >
      <div
        className="w-8 h-8 rounded-md flex items-center justify-center flex-shrink-0"
        style={{
          background: `${color}15`,
          border: `1px solid ${color}30`,
        }}
      >
        <Icon className="w-4 h-4" style={{ color }} />
      </div>
      <div>
        <div className="text-[9px] uppercase tracking-wider text-slate-500">
          {label}
        </div>
        <div className="text-[14px] font-mono font-bold text-white">
          {value}
        </div>
      </div>
    </div>
  );
}

// Re-export for type-only consumers (keeps tree-shaking happy).
export type {
  RoRoVoyage,
  RoRoUnit,
  VehicleType,
  UnitStatus,
  EgyptTrade,
  NafezaDecision,
  InspectionRecord,
  InspectorType,
  DamageVerdict,
  SuspectArea,
};
