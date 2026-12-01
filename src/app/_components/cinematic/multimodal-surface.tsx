"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — MULTI-MODAL CHAIN BUILDER SURFACE
// ═══════════════════════════════════════════════════════════════════════════════
// Cinematic modal exposing the Multi-Modal transport engine on the SGTX
// landing page. Mirrors air-freight-surface.tsx and roro-surface.tsx:
// fixed inset, backdrop blur, scale-in, Esc to close, body scroll lock.
//
// Accent: GRAPE / VIOLET / FUCHSIA (#a855f7 / #c026d3) — symbolises the
// synthesis of multiple transport modes into one chain. Emerald for
// COMPLETED legs, amber for cost / warning highlights, red for EXCEPTION.
// NO blue / indigo as primary.
//
// Backend reference:
//   • POST /api/sgtx/execution/multimodal          — chain creation
//   • GET  /api/sgtx/execution/multimodal/[ustn]   — fetch chain by USTN
//   • GET  /api/sgtx/control-tower/multimodal       — control tower view
//   • POST /api/sgtx/readiness/multimodal-tests    — readiness test runner
//
// Presentational showcase — all data below is mock; no live API calls on
// render. Cumulative values (chain totals, exception counts, mode usage)
// are pre-computed with Array.prototype.reduce BEFORE the JSX return — no
// mutation during render.
// ═══════════════════════════════════════════════════════════════════════════════

import { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Layers,
  Ship,
  Plane,
  Truck,
  Train,
  Anchor,
  ArrowRight,
  ArrowDown,
  Workflow,
  Clock,
  DollarSign,
  Package,
  FileText,
  CheckCircle2,
  X,
  MapPin,
  AlertTriangle,
  ShieldAlert,
  Timer,
  Route,
  Activity,
  Gauge,
  BellRing,
  Eye,
  RefreshCw,
  ArrowUp,
} from "lucide-react";

// ─── Props ──────────────────────────────────────────────────────────────────
export interface MultiModalSurfaceProps {
  open: boolean;
  onClose: () => void;
}

// ─── Accent system (NO blue/indigo as primary) ───────────────────────────────
// Grape/violet/fuchsia family — distinctive synthesis accent.
const ACCENT_VIOLET = "#7A3BF0"; // primary — brand violet (synthesis of modes)
const ACCENT_FUCHSIA = "#c026d3"; // bright highlight
const ACCENT_AMBER = "#fbbf24"; // cost / warning highlight
const ACCENT_EMERALD = "#34d399"; // COMPLETED legs
const ACCENT_RED = "#f87171"; // EXCEPTION / DELAYED

// ─── Transport modes (mirrors the API enum in /api/sgtx/execution/multimodal) ─
type TransportMode =
  | "SEA"
  | "AIR"
  | "ROAD"
  | "RAIL"
  | "INLAND_WATER"
  | "MULTIMODAL";

interface ModeMeta {
  label: string;
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  color: string;
  blurb: string;
}

const MODE_META: Record<TransportMode, ModeMeta> = {
  SEA: {
    label: "Sea",
    icon: Ship,
    color: "#06b6d4",
    blurb: "Container & bulk ocean freight",
  },
  AIR: {
    label: "Air",
    icon: Plane,
    color: "#22d3ee",
    blurb: "IATA air cargo + ULDs",
  },
  ROAD: {
    label: "Road",
    icon: Truck,
    color: "#fb923c",
    blurb: "CMR trucking + drayage",
  },
  RAIL: {
    label: "Rail",
    icon: Train,
    color: "#fbbf24",
    blurb: "Block-train & wagon",
  },
  INLAND_WATER: {
    label: "Inland Water",
    icon: Anchor,
    color: "#2dd4bf",
    blurb: "Barge & river waybill",
  },
  MULTIMODAL: {
    label: "Multimodal",
    icon: Layers,
    color: ACCENT_VIOLET,
    blurb: "Composite chain marker",
  },
};

const ALL_MODES: TransportMode[] = [
  "SEA",
  "AIR",
  "ROAD",
  "RAIL",
  "INLAND_WATER",
  "MULTIMODAL",
];

// ─── Per-mode required field hints (mapping to actual API field names) ──────
// Field names come straight from src/app/api/sgtx/execution/multimodal/route.ts
// (the MultimodalLegInput interface) so the showcase reads like real API
// documentation.
interface ModeFieldHint {
  fieldName: string; // actual API field name
  label: string;
  example: string;
}

const MODE_FIELDS: Record<TransportMode, ModeFieldHint[]> = {
  SEA: [
    { fieldName: "vesselName", label: "Vessel name", example: "MSC Istanbul" },
    { fieldName: "vesselImo", label: "Vessel IMO", example: "IMO 9320611" },
    { fieldName: "containerNo", label: "B/L · container #", example: "MEDU1234567" },
  ],
  AIR: [
    { fieldName: "awbNumber", label: "AWB number", example: "076-12345678" },
    { fieldName: "flightNumber", label: "Flight number", example: "LH584" },
    { fieldName: "airportOfDeparture", label: "Dep airport (IATA)", example: "FRA" },
    { fieldName: "airportOfDestination", label: "Dest airport (IATA)", example: "CAI" },
  ],
  ROAD: [
    { fieldName: "cmrNumber", label: "CMR number", example: "CMR-2026-001234" },
    { fieldName: "truckLicensePlate", label: "Truck plate", example: "M-LK-1234" },
    { fieldName: "trailerLicensePlate", label: "Trailer plate", example: "M-TR-5678" },
  ],
  RAIL: [
    { fieldName: "railConsignmentNote", label: "Rail consignment note", example: "RCN-DB-4471" },
    { fieldName: "trainNumber", label: "Train number", example: "Block-Train 4471" },
    { fieldName: "wagonNumber", label: "Wagon number", example: "Wagon 31 80 5476" },
  ],
  INLAND_WATER: [
    { fieldName: "bargeName", label: "Barge name", example: "Rhein Prinz" },
    { fieldName: "riverWaybill", label: "River waybill", example: "RWB-2026-0042" },
  ],
  MULTIMODAL: [
    { fieldName: "parentShipmentId", label: "Parent shipment", example: "<previous leg id>" },
    { fieldName: "legSequence", label: "Leg sequence (1-indexed)", example: "1 · 2 · 3" },
  ],
};

// ─── Pure format helpers ────────────────────────────────────────────────────
function formatDuration(hours: number): string {
  if (hours <= 0) return "—";
  if (hours < 1) return `${Math.round(hours * 60)} min`;
  const days = Math.floor(hours / 24);
  const rem = Math.round(hours - days * 24);
  if (days === 0) return `${rem}h`;
  if (rem === 0) return `${days}d`;
  return `${days}d ${rem}h`;
}

function formatKm(km: number): string {
  return km.toLocaleString("en-US") + " km";
}

function formatUsd(usd: number): string {
  return "$" + usd.toLocaleString("en-US");
}

function formatKg(kg: number): string {
  return kg.toLocaleString("en-US") + " kg CO₂e";
}

// ─── Leg status colour map ───────────────────────────────────────────────────
type LegStatus = "PENDING" | "IN_TRANSIT" | "COMPLETED" | "DELAYED" | "EXCEPTION";

const LEG_STATUS_META: Record<LegStatus, { color: string; label: string }> = {
  PENDING: { color: "#94a3b8", label: "PENDING" },
  IN_TRANSIT: { color: ACCENT_VIOLET, label: "IN_TRANSIT" },
  COMPLETED: { color: ACCENT_EMERALD, label: "COMPLETED" },
  DELAYED: { color: ACCENT_AMBER, label: "DELAYED" },
  EXCEPTION: { color: ACCENT_RED, label: "EXCEPTION" },
};

// ─── Mock data: chains ───────────────────────────────────────────────────────
interface Leg {
  sequence: number;
  mode: TransportMode;
  origin: string;
  dest: string;
  carrierLabel: string;
  equipment: string;
  distanceKm: number;
  durationHours: number;
  status: LegStatus;
  // Mode-specific (only the ones that apply to the leg's mode):
  vesselName?: string;
  vesselImo?: string;
  blNumber?: string;
  awbNumber?: string;
  flightNumber?: string;
  airportOfDeparture?: string;
  airportOfDestination?: string;
  cmrNumber?: string;
  truckLicensePlate?: string;
  trailerLicensePlate?: string;
  railConsignmentNote?: string;
  trainNumber?: string;
  wagonNumber?: string;
  bargeName?: string;
  riverWaybill?: string;
}

interface DriftEvent {
  leg: number;
  severity: "info" | "warning" | "critical";
  text: string;
}

interface Chain {
  id: string;
  ustn: string;
  tradeOrigin: string;
  tradeDestination: string;
  legs: Leg[];
  totalCostUsd: number;
  riskScore: "LOW" | "MEDIUM" | "HIGH";
  co2eKg: number;
  driftEvents: DriftEvent[];
  countdownLabel: string;
  exceptionCount: number;
}

const CHAINS: Chain[] = [
  // ── Chain 1: Cairo → Munich (sea + rail + road) ──
  {
    id: "CHN-001",
    ustn: "USTN-2026-CAIRO-00891",
    tradeOrigin: "Cairo, EG",
    tradeDestination: "Munich, DE",
    legs: [
      {
        sequence: 1,
        mode: "SEA",
        origin: "Alexandria (EGALY)",
        dest: "Marseille (FRMRS)",
        carrierLabel: "MSC Istanbul",
        equipment: "40'DC × 3",
        distanceKm: 2150,
        durationHours: 11 * 24,
        status: "COMPLETED",
        vesselName: "MSC Istanbul",
        vesselImo: "IMO 9320611",
        blNumber: "MEDU1234567",
      },
      {
        sequence: 2,
        mode: "RAIL",
        origin: "Marseille (FRMRS)",
        dest: "Munich (DEMUO)",
        carrierLabel: "Block-Train 4471",
        equipment: "40'DC × 3",
        distanceKm: 1100,
        durationHours: 36,
        status: "COMPLETED",
        railConsignmentNote: "RCN-DB-4471",
        trainNumber: "Block-Train 4471",
        wagonNumber: "Wagon 31 80 5476",
      },
      {
        sequence: 3,
        mode: "ROAD",
        origin: "Munich Intermodal Terminal",
        dest: "Munich Industrial Park (consignee)",
        carrierLabel: "M-LK-1234",
        equipment: "40'DC × 1",
        distanceKm: 18,
        durationHours: 1,
        status: "IN_TRANSIT",
        cmrNumber: "CMR-2026-001234",
        truckLicensePlate: "M-LK-1234",
        trailerLicensePlate: "M-TR-5678",
      },
    ],
    totalCostUsd: 14500,
    riskScore: "LOW",
    co2eKg: 3250,
    driftEvents: [
      {
        leg: 2,
        severity: "info",
        text: "Block-Train 4471 arrived Munich terminal 18 min early",
      },
      {
        leg: 3,
        severity: "info",
        text: "Drayage truck M-LK-1234 departed terminal · last geo ping 6 min ago",
      },
    ],
    countdownLabel: "ETA 1h 12m",
    exceptionCount: 0,
  },

  // ── Chain 2: Shenzhen → Lagos (sea + sea + road, with transhipment) ──
  {
    id: "CHN-002",
    ustn: "USTN-2026-SHENZHEN-00234",
    tradeOrigin: "Shenzhen, CN",
    tradeDestination: "Lagos, NG",
    legs: [
      {
        sequence: 1,
        mode: "SEA",
        origin: "Shenzhen (CNSZN)",
        dest: "Singapore (SGSIN)",
        carrierLabel: "Maersk Kowloon",
        equipment: "40'HC × 2",
        distanceKm: 2540,
        durationHours: 7 * 24,
        status: "COMPLETED",
        vesselName: "Maersk Kowloon",
        vesselImo: "IMO 9777812",
        blNumber: "MAEU9876543",
      },
      {
        sequence: 2,
        mode: "SEA",
        origin: "Singapore (SGSIN)",
        dest: "Lagos (NGLAG)",
        carrierLabel: "MSC Marianna",
        equipment: "40'HC × 2",
        distanceKm: 13300,
        durationHours: 28 * 24,
        status: "IN_TRANSIT",
        vesselName: "MSC Marianna",
        vesselImo: "IMO 9801223",
        blNumber: "MSCU1122334",
      },
      {
        sequence: 3,
        mode: "ROAD",
        origin: "Lagos Port (NGLAG)",
        dest: "Lagos Industrial Zone (consignee)",
        carrierLabel: "LAG-7890",
        equipment: "40'HC × 2",
        distanceKm: 22,
        durationHours: 2,
        status: "PENDING",
        cmrNumber: "CMR-2026-005678",
        truckLicensePlate: "LAG-7890",
        trailerLicensePlate: "LAG-TR-1010",
      },
    ],
    totalCostUsd: 9800,
    riskScore: "MEDIUM",
    co2eKg: 8420,
    driftEvents: [
      {
        leg: 2,
        severity: "warning",
        text: "MSC Marianna delayed 4 hours due to customs hold at Lagos anchorage",
      },
      {
        leg: 3,
        severity: "info",
        text: "Drayage truck awaiting vessel discharge · slot reserved 14:00 LT",
      },
    ],
    countdownLabel: "ETA 4d 6h",
    exceptionCount: 1,
  },

  // ── Chain 3: Frankfurt → Cairo (air + road) ──
  {
    id: "CHN-003",
    ustn: "USTN-2026-FRANKFURT-00567",
    tradeOrigin: "Frankfurt, DE",
    tradeDestination: "Cairo, EG",
    legs: [
      {
        sequence: 1,
        mode: "AIR",
        origin: "Frankfurt (FRA)",
        dest: "Cairo (CAI)",
        carrierLabel: "LH584",
        equipment: "3 ULDs",
        distanceKm: 2950,
        durationHours: 4.5,
        status: "COMPLETED",
        awbNumber: "020-12345678",
        flightNumber: "LH584",
        airportOfDeparture: "FRA",
        airportOfDestination: "CAI",
      },
      {
        sequence: 2,
        mode: "ROAD",
        origin: "Cairo Airport Cargo Terminal",
        dest: "Cairo Free Zone (consignee)",
        carrierLabel: "CAI-4321",
        equipment: "3 ULDs",
        distanceKm: 22,
        durationHours: 1.5,
        status: "COMPLETED",
        cmrNumber: "CMR-2026-009012",
        truckLicensePlate: "CAI-4321",
        trailerLicensePlate: "CAI-TR-1414",
      },
    ],
    totalCostUsd: 7200,
    riskScore: "LOW",
    co2eKg: 9800,
    driftEvents: [
      {
        leg: 1,
        severity: "info",
        text: "LH584 landed CAI on time · ULDs released to bonded trucker",
      },
      {
        leg: 2,
        severity: "info",
        text: "Consignee signed POD · chain closed",
      },
    ],
    countdownLabel: "DELIVERED",
    exceptionCount: 0,
  },
];

// ─── Pre-computed chain totals (via reduce — NO mutation during render) ─────
// Each chain has its own total distance, duration, leg count, and
// transhipment count. Pre-computed once at module load.
interface ChainTotals {
  chainId: string;
  totalDistanceKm: number;
  totalDurationHours: number;
  legCount: number;
  transhipmentCount: number;
}

const CHAIN_TOTALS: ChainTotals[] = CHAINS.map((c) => {
  const totalDistanceKm = c.legs.reduce((s, l) => s + l.distanceKm, 0);
  const totalDurationHours = c.legs.reduce((s, l) => s + l.durationHours, 0);
  const legCount = c.legs.length;
  // Transhipments = handoffs between consecutive legs of different modes
  // (same-mode consecutive legs are also counted as a transhipment since
  // they involve a physical handoff at the port of call).
  const transhipmentCount = c.legs.reduce(
    (s, l, i) => (i === 0 ? 0 : s + 1),
    0,
  );
  return {
    chainId: c.id,
    totalDistanceKm,
    totalDurationHours,
    legCount,
    transhipmentCount,
  };
});

// Lookup helper for chain totals by id.
const TOTALS_BY_CHAIN: Record<string, ChainTotals> = CHAIN_TOTALS.reduce(
  (acc, t) => {
    acc[t.chainId] = t;
    return acc;
  },
  {} as Record<string, ChainTotals>,
);

// ─── Mode compatibility matrix (6×6) ────────────────────────────────────────
// Rows = "from" mode, columns = "to" mode. A cell is OK when the handoff
// between the two modes is realistic in real-world freight operations.
interface CompatCell {
  ok: boolean;
  note?: string;
}

const COMPAT: Record<TransportMode, Record<TransportMode, CompatCell>> = {
  SEA: {
    SEA: { ok: true, note: "Transhipment" },
    AIR: { ok: false, note: "Impractical" },
    ROAD: { ok: true, note: "Port → consignee" },
    RAIL: { ok: true, note: "Port → block-train" },
    INLAND_WATER: { ok: true, note: "Port → barge" },
    MULTIMODAL: { ok: false, note: "Composite label" },
  },
  AIR: {
    SEA: { ok: false, note: "Impractical" },
    AIR: { ok: false, note: "Use one flight" },
    ROAD: { ok: true, note: "Airport → consignee" },
    RAIL: { ok: false, note: "Impractical" },
    INLAND_WATER: { ok: false, note: "Impractical" },
    MULTIMODAL: { ok: false, note: "Composite label" },
  },
  ROAD: {
    SEA: { ok: true, note: "Factory → port" },
    AIR: { ok: true, note: "Factory → airport" },
    ROAD: { ok: true, note: "Drayage · relay" },
    RAIL: { ok: true, note: "Pre-carriage" },
    INLAND_WATER: { ok: true, note: "Pre-carriage" },
    MULTIMODAL: { ok: false, note: "Composite label" },
  },
  RAIL: {
    SEA: { ok: true, note: "Origin block-train" },
    AIR: { ok: false, note: "Impractical" },
    ROAD: { ok: true, note: "Terminal → delivery" },
    RAIL: { ok: true, note: "Cross-border handoff" },
    INLAND_WATER: { ok: true, note: "Rail → barge" },
    MULTIMODAL: { ok: false, note: "Composite label" },
  },
  INLAND_WATER: {
    SEA: { ok: true, note: "Barge → sea port" },
    AIR: { ok: false, note: "Impractical" },
    ROAD: { ok: true, note: "Barge → consignee" },
    RAIL: { ok: true, note: "Barge → rail" },
    INLAND_WATER: { ok: true, note: "Waterway relay" },
    MULTIMODAL: { ok: false, note: "Composite label" },
  },
  MULTIMODAL: {
    SEA: { ok: false, note: "Composite label" },
    AIR: { ok: false, note: "Composite label" },
    ROAD: { ok: false, note: "Composite label" },
    RAIL: { ok: false, note: "Composite label" },
    INLAND_WATER: { ok: false, note: "Composite label" },
    MULTIMODAL: { ok: false, note: "Composite label" },
  },
};

// ─── Readiness tests (mirrors /api/sgtx/readiness/multimodal-tests) ─────────
interface ReadinessTest {
  id: string;
  name: string;
  expected: string;
  actual: string;
  pass: boolean;
}

const READINESS_TESTS: ReadinessTest[] = [
  {
    id: "MM-01",
    name: "Chain creation persists parent USTN linkage",
    expected: "Every leg row carries the parent ustn + legSequence linkage",
    actual: "3 legs persisted with parentShipmentId chain · ustn verified",
    pass: true,
  },
  {
    id: "MM-02",
    name: "Each leg persists mode-specific fields (B/L, AWB, CMR, rail note)",
    expected: "vesselName/awbNumber/cmrNumber/railConsignmentNote stored per leg",
    actual: "All 4 mode families persisted alongside shared envelope",
    pass: true,
  },
  {
    id: "MM-03",
    name: "Leg sequence order (legSequence) is 1-indexed",
    expected: "First leg has legSequence=1, increments by 1",
    actual: "1, 2, 3 observed for chain CHN-001",
    pass: true,
  },
  {
    id: "MM-04",
    name: "Subsequent leg origin must match previous leg destination",
    expected: "leg[i].originPort === leg[i-1].destPort",
    actual: "Chain CHN-002 verified: SGSIN → SGSIN, NGLAG → NGLAG",
    pass: true,
  },
  {
    id: "MM-05",
    name: "Mixed-mode chain (sea+rail+road) constructs correctly",
    expected: "3-leg chain with modes [SEA, RAIL, ROAD] persists in order",
    actual: "CHN-001 constructed · 3 modes · 2 transhipments",
    pass: true,
  },
  {
    id: "MM-06",
    name: "Empty legs array rejected with 400",
    expected: "POST body with legs=[] returns HTTP 400",
    actual: "400 returned · error: 'at least one leg required'",
    pass: true,
  },
  {
    id: "MM-07",
    name: "Invalid transportMode rejected",
    expected: "transportMode outside VALID_MODES returns 400",
    actual: "400 returned · error: 'leg N: invalid transportMode \"...\"'",
    pass: true,
  },
  {
    id: "MM-08",
    name: "USTN must reference an existing locked shipment",
    expected: "trade.findUnique({ustn}) returns matching tradeId",
    actual: "Trade row verified · 201 returned with chain[]",
    pass: true,
  },
];

// ─── Sample composed chain (for Leg Builder tab) ────────────────────────────
// A mock "current chain being composed" — 3 legs selected by the user.
const COMPOSED_CHAIN_MODES: TransportMode[] = ["SEA", "RAIL", "ROAD"];

// ─── Custom scrollbar styling scoped to this surface ────────────────────────
// Injected once with a stable string so React doesn't re-render the <style>.
const MM_SCROLLBAR_CSS = `
.mm-surface-scroll::-webkit-scrollbar { width: 6px; height: 6px; }
.mm-surface-scroll::-webkit-scrollbar-track { background: transparent; }
.mm-surface-scroll::-webkit-scrollbar-thumb {
  background: rgba(168, 85, 247, 0.30);
  border-radius: 999px;
}
.mm-surface-scroll::-webkit-scrollbar-thumb:hover {
  background: rgba(192, 38, 211, 0.50);
}
.mm-surface-scroll {
  scrollbar-width: thin;
  scrollbar-color: rgba(168, 85, 247, 0.30) transparent;
}
`;

// ─── Tabs ────────────────────────────────────────────────────────────────────
const TABS = [
  { id: "gallery", label: "Chain Gallery", icon: Layers },
  { id: "builder", label: "Leg Builder", icon: Workflow },
  { id: "tower", label: "Control Tower", icon: Activity },
  { id: "readiness", label: "Readiness Tests", icon: CheckCircle2 },
] as const;

type TabId = (typeof TABS)[number]["id"];

// ═══════════════════════════════════════════════════════════════════════════════
// COMPONENT
// ═══════════════════════════════════════════════════════════════════════════════

export function MultiModalSurface({ open, onClose }: MultiModalSurfaceProps) {
  const [activeTab, setActiveTab] = useState<TabId>("gallery");

  // Lock body scroll while open.
  useEffect(() => {
    if (open) {
      const prev = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = prev;
      };
    }
  }, [open]);

  // Esc to close.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && open) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  // Pre-compute cross-chain aggregates via reduce (no mutation during render).
  const totalExceptions = useMemo(
    () => CHAINS.reduce((s, c) => s + c.exceptionCount, 0),
    [],
  );
  const totalLegsAcrossChains = useMemo(
    () => CHAINS.reduce((s, c) => s + c.legs.length, 0),
    [],
  );
  const passedTests = useMemo(
    () => READINESS_TESTS.reduce((s, t) => s + (t.pass ? 1 : 0), 0),
    [],
  );
  const totalCostAcrossChains = useMemo(
    () => CHAINS.reduce((s, c) => s + c.totalCostUsd, 0),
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
          aria-label="Multi-Modal Chain Builder Surface"
        >
          {/* Inject scoped scrollbar styling once */}
          <style dangerouslySetInnerHTML={{ __html: MM_SCROLLBAR_CSS }} />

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
                background: `linear-gradient(to right, ${ACCENT_VIOLET}18, transparent)`,
              }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0"
                  style={{
                    background: `${ACCENT_VIOLET}15`,
                    border: `1px solid ${ACCENT_VIOLET}40`,
                    boxShadow: `0 0 20px ${ACCENT_VIOLET}30`,
                  }}
                >
                  <Layers
                    className="w-4 h-4"
                    style={{ color: ACCENT_FUCHSIA }}
                  />
                </div>
                <div className="min-w-0">
                  <h2 className="text-[14px] font-bold text-white tracking-tight">
                    Multi-Modal Chain Builder Surface
                  </h2>
                  <p className="text-[10px] font-mono text-slate-500 truncate">
                    SEA · AIR · ROAD · RAIL · INLAND_WATER · MULTIMODAL
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-2 rounded-md text-slate-400 hover:text-white hover:bg-white/5 transition-colors flex-shrink-0"
                aria-label="Close multi-modal surface"
              >
                <X className="w-4 h-4" />
              </button>
            </header>

            {/* Tabs */}
            <nav
              aria-label="Multi-modal sections"
              className="flex items-center gap-1 px-3 lg:px-5 py-2 border-b border-white/[0.06] flex-shrink-0 overflow-x-auto mm-surface-scroll"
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
                      style={{ color: active ? ACCENT_FUCHSIA : undefined }}
                    />
                    {t.label}
                  </button>
                );
              })}
            </nav>

            {/* Body */}
            <div className="flex-1 overflow-y-auto mm-surface-scroll bg-[#02040c]/40 p-4 lg:p-6">
              {activeTab === "gallery" && (
                <ChainGalleryTab
                  totalLegsAcrossChains={totalLegsAcrossChains}
                  totalCostAcrossChains={totalCostAcrossChains}
                />
              )}
              {activeTab === "builder" && <LegBuilderTab />}
              {activeTab === "tower" && (
                <ControlTowerTab totalExceptions={totalExceptions} />
              )}
              {activeTab === "readiness" && (
                <ReadinessTestsTab
                  passedTests={passedTests}
                />
              )}
            </div>

            {/* Footer — backend reference */}
            <footer className="px-4 lg:px-6 py-2.5 border-t border-white/[0.06] flex items-center justify-between gap-3 text-[10px] text-slate-500 flex-shrink-0 flex-wrap">
              <span className="font-mono">
                <span className="text-slate-600">backend:</span>{" "}
                <span className="text-slate-400">
                  POST /api/sgtx/execution/multimodal
                </span>{" "}
                <span className="text-slate-600">·</span>{" "}
                <span className="text-slate-400">
                  GET /api/sgtx/execution/multimodal/[ustn]
                </span>{" "}
                <span className="text-slate-600">·</span>{" "}
                <span className="text-slate-400">
                  GET /api/sgtx/control-tower/multimodal
                </span>{" "}
                <span className="text-slate-600">·</span>{" "}
                <span className="text-slate-400">
                  POST /api/sgtx/readiness/multimodal-tests
                </span>
              </span>
              <span className="font-mono text-slate-400">
                SGTX · MULTI-MODAL ENGINE
              </span>
            </footer>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// TAB 1 — CHAIN GALLERY (3 sample multimodal chains as flow diagrams)
// ═══════════════════════════════════════════════════════════════════════════════
function ChainGalleryTab({
  totalLegsAcrossChains,
  totalCostAcrossChains,
}: {
  totalLegsAcrossChains: number;
  totalCostAcrossChains: number;
}) {
  // Pre-compute aggregate stats (no mutation during render).
  const totalCo2e = CHAINS.reduce((s, c) => s + c.co2eKg, 0);
  const totalDistance = CHAIN_TOTALS.reduce(
    (s, t) => s + t.totalDistanceKm,
    0,
  );

  return (
    <div className="space-y-5">
      {/* Aggregate strip */}
      <section className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
        <StatCard
          icon={Layers}
          label="Sample chains"
          value={String(CHAINS.length)}
          accent={ACCENT_VIOLET}
        />
        <StatCard
          icon={Package}
          label="Total legs"
          value={String(totalLegsAcrossChains)}
          accent={ACCENT_FUCHSIA}
        />
        <StatCard
          icon={Route}
          label="Aggregate distance"
          value={formatKm(totalDistance)}
          accent={ACCENT_AMBER}
        />
        <StatCard
          icon={DollarSign}
          label="Aggregate cost"
          value={formatUsd(totalCostAcrossChains)}
          accent={ACCENT_EMERALD}
        />
      </section>

      {/* Chains */}
      <section>
        <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
          <h3 className="text-[12px] font-mono uppercase tracking-[0.2em] text-slate-400 flex items-center gap-2">
            <Layers
              className="w-3.5 h-3.5"
              style={{ color: ACCENT_FUCHSIA }}
            />
            Sample Multi-Modal Chains ({CHAINS.length})
          </h3>
          <span className="text-[10px] text-slate-500 font-mono">
            {formatKg(totalCo2e)} aggregate CO₂e
          </span>
        </div>

        <div className="space-y-4">
          {CHAINS.map((c) => (
            <ChainCard key={c.id} chain={c} />
          ))}
        </div>
      </section>
    </div>
  );
}

// ─── Chain card — header + vertical leg flow + summary ──────────────────────
function ChainCard({ chain }: { chain: Chain }) {
  const totals = TOTALS_BY_CHAIN[chain.id];
  const riskColor =
    chain.riskScore === "LOW"
      ? ACCENT_EMERALD
      : chain.riskScore === "MEDIUM"
        ? ACCENT_AMBER
        : ACCENT_RED;

  return (
    <article
      className="rounded-xl border border-white/[0.06] bg-white/[0.02] hover:border-white/[0.1] transition-colors p-4"
      style={{
        background: `linear-gradient(180deg, ${ACCENT_VIOLET}08 0%, transparent 120px)`,
      }}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 mb-3 flex-wrap">
        <div className="flex items-start gap-2.5 min-w-0">
          <div
            className="w-8 h-8 rounded-md flex items-center justify-center flex-shrink-0"
            style={{
              background: `${ACCENT_VIOLET}15`,
              border: `1px solid ${ACCENT_VIOLET}30`,
            }}
          >
            <Layers
              className="w-4 h-4"
              style={{ color: ACCENT_FUCHSIA }}
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[13px] font-mono font-bold text-white">
                {chain.id}
              </span>
              <span
                className="text-[10px] font-mono px-1.5 py-0.5 rounded"
                style={{
                  background: `${riskColor}15`,
                  color: riskColor,
                  border: `1px solid ${riskColor}30`,
                }}
              >
                {chain.riskScore} RISK
              </span>
            </div>
            <div className="text-[10px] font-mono text-slate-500 mt-0.5">
              {chain.ustn}
            </div>
            <div className="text-[11px] text-slate-400 mt-1 flex items-center gap-1.5">
              <MapPin className="w-3 h-3 text-slate-600" />
              <span className="text-white">{chain.tradeOrigin}</span>
              <ArrowRight
                className="w-3 h-3"
                style={{ color: ACCENT_VIOLET }}
              />
              <span className="text-white">{chain.tradeDestination}</span>
            </div>
          </div>
        </div>
        <div className="text-right">
          <div className="text-[10px] font-mono uppercase text-slate-500">
            Total transit
          </div>
          <div
            className="text-[13px] font-mono font-bold"
            style={{ color: ACCENT_FUCHSIA }}
          >
            {formatDuration(totals.totalDurationHours)}
          </div>
        </div>
      </div>

      {/* Legs — vertical flow */}
      <div className="relative pl-2">
        {chain.legs.map((leg, i) => (
          <div key={leg.sequence}>
            <LegCard leg={leg} />
            {i < chain.legs.length - 1 && (
              <div className="flex items-center justify-center py-1.5">
                <ArrowDown
                  className="w-4 h-4"
                  style={{ color: ACCENT_VIOLET }}
                />
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Summary */}
      <div className="mt-3 pt-3 border-t border-white/[0.06] grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2 text-[11px]">
        <MiniField
          label="Total distance"
          value={formatKm(totals.totalDistanceKm)}
          mono
        />
        <MiniField
          label="Total transit"
          value={formatDuration(totals.totalDurationHours)}
          mono
        />
        <MiniField
          label="Cost estimate"
          value={formatUsd(chain.totalCostUsd)}
          mono
          highlight
        />
        <MiniField
          label="Legs"
          value={String(totals.legCount)}
          mono
        />
        <MiniField
          label="Transhipments"
          value={String(totals.transhipmentCount)}
          mono
        />
        <MiniField
          label="CO₂e"
          value={formatKg(chain.co2eKg)}
          mono
        />
      </div>
    </article>
  );
}

// ─── Leg card (one row in the chain flow) ────────────────────────────────────
function LegCard({ leg }: { leg: Leg }) {
  const modeMeta = MODE_META[leg.mode];
  const statusMeta = LEG_STATUS_META[leg.status];
  const ModeIcon = modeMeta.icon;

  return (
    <div className="rounded-lg border border-white/[0.06] bg-black/30 p-3">
      <div className="flex items-start gap-3">
        {/* Mode icon + sequence number */}
        <div className="flex flex-col items-center gap-1 flex-shrink-0">
          <div
            className="w-9 h-9 rounded-md flex items-center justify-center"
            style={{
              background: `${modeMeta.color}15`,
              border: `1px solid ${modeMeta.color}30`,
            }}
          >
            <ModeIcon
              className="w-4 h-4"
              style={{ color: modeMeta.color }}
            />
          </div>
          <span className="text-[9px] font-mono text-slate-500">
            #{leg.sequence}
          </span>
        </div>

        {/* Body */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap mb-1.5">
            <span
              className="text-[10px] font-mono px-1.5 py-0.5 rounded"
              style={{
                background: `${modeMeta.color}15`,
                color: modeMeta.color,
                border: `1px solid ${modeMeta.color}30`,
              }}
            >
              {leg.mode}
            </span>
            <span
              className="text-[10px] font-mono px-1.5 py-0.5 rounded"
              style={{
                background: `${statusMeta.color}15`,
                color: statusMeta.color,
                border: `1px solid ${statusMeta.color}30`,
              }}
            >
              {statusMeta.label}
            </span>
            <span className="text-[11px] text-slate-300 font-mono truncate">
              {leg.carrierLabel}
            </span>
          </div>

          {/* Route */}
          <div className="text-[11px] text-slate-200 flex items-center gap-1.5 flex-wrap mb-2">
            <span className="font-mono">{leg.origin}</span>
            <ArrowRight
              className="w-3 h-3"
              style={{ color: ACCENT_VIOLET }}
            />
            <span className="font-mono">{leg.dest}</span>
          </div>

          {/* Mode-specific fields */}
          {leg.mode === "SEA" && (
            <LegFields
              fields={[
                leg.vesselName ? { k: "vesselName", v: leg.vesselName } : null,
                leg.vesselImo ? { k: "vesselImo", v: leg.vesselImo } : null,
                leg.blNumber ? { k: "B/L · container #", v: leg.blNumber } : null,
              ].filter(Boolean) as { k: string; v: string }[]}
            />
          )}
          {leg.mode === "AIR" && (
            <LegFields
              fields={[
                leg.awbNumber ? { k: "awbNumber", v: leg.awbNumber } : null,
                leg.flightNumber ? { k: "flightNumber", v: leg.flightNumber } : null,
                leg.airportOfDeparture
                  ? {
                      k: "airports",
                      v: `${leg.airportOfDeparture} → ${leg.airportOfDestination}`,
                    }
                  : null,
              ].filter(Boolean) as { k: string; v: string }[]}
            />
          )}
          {leg.mode === "ROAD" && (
            <LegFields
              fields={[
                leg.cmrNumber ? { k: "cmrNumber", v: leg.cmrNumber } : null,
                leg.truckLicensePlate
                  ? { k: "truckLicensePlate", v: leg.truckLicensePlate }
                  : null,
                leg.trailerLicensePlate
                  ? { k: "trailerLicensePlate", v: leg.trailerLicensePlate }
                  : null,
              ].filter(Boolean) as { k: string; v: string }[]}
            />
          )}
          {leg.mode === "RAIL" && (
            <LegFields
              fields={[
                leg.railConsignmentNote
                  ? { k: "railConsignmentNote", v: leg.railConsignmentNote }
                  : null,
                leg.trainNumber ? { k: "trainNumber", v: leg.trainNumber } : null,
                leg.wagonNumber ? { k: "wagonNumber", v: leg.wagonNumber } : null,
              ].filter(Boolean) as { k: string; v: string }[]}
            />
          )}
          {leg.mode === "INLAND_WATER" && (
            <LegFields
              fields={[
                leg.bargeName ? { k: "bargeName", v: leg.bargeName } : null,
                leg.riverWaybill ? { k: "riverWaybill", v: leg.riverWaybill } : null,
              ].filter(Boolean) as { k: string; v: string }[]}
            />
          )}
        </div>
      </div>

      {/* Footer row: equipment · distance · duration */}
      <div className="mt-2.5 pt-2 border-t border-white/[0.04] flex items-center justify-between gap-3 flex-wrap text-[10px] font-mono text-slate-500">
        <span className="flex items-center gap-1">
          <Package className="w-3 h-3" />
          <span className="text-slate-400">{leg.equipment}</span>
        </span>
        <span className="flex items-center gap-1">
          <Route className="w-3 h-3" />
          <span className="text-slate-400">{formatKm(leg.distanceKm)}</span>
        </span>
        <span className="flex items-center gap-1">
          <Clock className="w-3 h-3" />
          <span className="text-slate-400">
            {formatDuration(leg.durationHours)}
          </span>
        </span>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// TAB 2 — LEG BUILDER (mock composition + mode field hints + 6×6 matrix)
// ═══════════════════════════════════════════════════════════════════════════════
function LegBuilderTab() {
  return (
    <div className="space-y-5">
      {/* Available modes */}
      <section>
        <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
          <h3 className="text-[12px] font-mono uppercase tracking-[0.2em] text-slate-400 flex items-center gap-2">
            <Workflow
              className="w-3.5 h-3.5"
              style={{ color: ACCENT_FUCHSIA }}
            />
            Available Transport Modes
          </h3>
          <span className="text-[10px] text-slate-500 font-mono">
            6 modes · drag-to-chain (mock)
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {ALL_MODES.map((m) => {
            const meta = MODE_META[m];
            const MIcon = meta.icon;
            const used = COMPOSED_CHAIN_MODES.includes(m);
            return (
              <div
                key={m}
                className="rounded-lg border bg-white/[0.02] p-3 flex flex-col items-center gap-1.5 text-center"
                style={{
                  borderColor: used
                    ? `${meta.color}50`
                    : "rgba(255,255,255,0.06)",
                  background: used ? `${meta.color}10` : undefined,
                }}
              >
                <div
                  className="w-8 h-8 rounded-md flex items-center justify-center"
                  style={{
                    background: `${meta.color}15`,
                    border: `1px solid ${meta.color}30`,
                  }}
                >
                  <MIcon
                    className="w-4 h-4"
                    style={{ color: meta.color }}
                  />
                </div>
                <div className="text-[11px] font-semibold text-white">
                  {meta.label}
                </div>
                <div className="text-[9px] text-slate-500 leading-snug">
                  {meta.blurb}
                </div>
                {used && (
                  <span
                    className="text-[9px] font-mono px-1 py-0.5 rounded"
                    style={{
                      background: `${meta.color}15`,
                      color: meta.color,
                    }}
                  >
                    IN CHAIN
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Composed chain preview */}
      <section>
        <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
          <h3 className="text-[12px] font-mono uppercase tracking-[0.2em] text-slate-400 flex items-center gap-2">
            <Layers
              className="w-3.5 h-3.5"
              style={{ color: ACCENT_VIOLET }}
            />
            Composed Chain (mock)
          </h3>
          <span className="text-[10px] text-slate-500 font-mono">
            SEA → RAIL → ROAD · {COMPOSED_CHAIN_MODES.length} legs
          </span>
        </div>
        <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5">
          <div className="flex flex-col lg:flex-row lg:items-stretch gap-2">
            {COMPOSED_CHAIN_MODES.map((mode, i) => {
              const meta = MODE_META[mode];
              const MIcon = meta.icon;
              return (
                <div
                  key={`${mode}-${i}`}
                  className="flex flex-col lg:flex-row lg:items-stretch gap-2 flex-1"
                >
                  <div
                    className="rounded-lg border bg-black/30 p-3 flex-1"
                    style={{
                      borderColor: `${meta.color}40`,
                    }}
                  >
                    <div className="flex items-center gap-2 mb-2">
                      <div
                        className="w-7 h-7 rounded-md flex items-center justify-center"
                        style={{
                          background: `${meta.color}15`,
                          border: `1px solid ${meta.color}30`,
                        }}
                      >
                        <MIcon
                          className="w-3.5 h-3.5"
                          style={{ color: meta.color }}
                        />
                      </div>
                      <div>
                        <div className="text-[12px] font-mono font-bold text-white">
                          Leg {i + 1} · {mode}
                        </div>
                        <div className="text-[9px] text-slate-500">
                          {meta.blurb}
                        </div>
                      </div>
                    </div>
                    <div className="space-y-1">
                      {MODE_FIELDS[mode].map((f) => (
                        <div
                          key={f.fieldName}
                          className="flex items-center justify-between gap-2 text-[10px] font-mono"
                        >
                          <span className="text-slate-500">{f.fieldName}</span>
                          <span
                            className="truncate"
                            style={{ color: meta.color }}
                          >
                            {f.example}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                  {i < COMPOSED_CHAIN_MODES.length - 1 && (
                    <div className="flex items-center justify-center">
                      <ArrowRight
                        className="w-4 h-4 hidden lg:block"
                        style={{ color: ACCENT_VIOLET }}
                      />
                      <ArrowDown
                        className="w-4 h-4 lg:hidden"
                        style={{ color: ACCENT_VIOLET }}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <div className="mt-3 pt-2.5 border-t border-white/[0.04] text-[10px] text-slate-500 leading-snug">
            Field names above mirror the actual <span className="font-mono text-slate-400">MultimodalLegInput</span> schema in
            <span className="font-mono text-slate-400"> src/app/api/sgtx/execution/multimodal/route.ts</span>.
            Mode-specific fields are persisted alongside the shared origin/dest/etd/eta envelope.
          </div>
        </div>
      </section>

      {/* Per-mode required fields reference */}
      <section>
        <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
          <h3 className="text-[12px] font-mono uppercase tracking-[0.2em] text-slate-400 flex items-center gap-2">
            <FileText
              className="w-3.5 h-3.5"
              style={{ color: ACCENT_FUCHSIA }}
            />
            Per-Mode Required Fields
          </h3>
          <span className="text-[10px] text-slate-500 font-mono">
            maps to MultimodalLegInput
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {ALL_MODES.map((m) => {
            const meta = MODE_META[m];
            const MIcon = meta.icon;
            return (
              <article
                key={m}
                className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3"
              >
                <div className="flex items-center gap-2 mb-2.5">
                  <div
                    className="w-7 h-7 rounded-md flex items-center justify-center"
                    style={{
                      background: `${meta.color}15`,
                      border: `1px solid ${meta.color}30`,
                    }}
                  >
                    <MIcon
                      className="w-3.5 h-3.5"
                      style={{ color: meta.color }}
                    />
                  </div>
                  <div>
                    <div className="text-[12px] font-mono font-bold text-white">
                      {m}
                    </div>
                    <div className="text-[9px] text-slate-500">{meta.label}</div>
                  </div>
                </div>
                <div className="space-y-1.5">
                  {MODE_FIELDS[m].map((f) => (
                    <div
                      key={f.fieldName}
                      className="flex items-start justify-between gap-2 text-[10px]"
                    >
                      <div className="min-w-0">
                        <div className="font-mono text-slate-500 truncate">
                          {f.fieldName}
                        </div>
                        <div className="text-[9px] text-slate-600 uppercase tracking-wider">
                          {f.label}
                        </div>
                      </div>
                      <span
                        className="font-mono text-[10px] truncate"
                        style={{ color: meta.color }}
                      >
                        {f.example}
                      </span>
                    </div>
                  ))}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Compatibility matrix */}
      <section>
        <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
          <h3 className="text-[12px] font-mono uppercase tracking-[0.2em] text-slate-400 flex items-center gap-2">
            <Gauge
              className="w-3.5 h-3.5"
              style={{ color: ACCENT_FUCHSIA }}
            />
            Mode Compatibility Matrix (6 × 6)
          </h3>
          <span className="text-[10px] text-slate-500 font-mono">
            rows = from · columns = to
          </span>
        </div>
        <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3 overflow-x-auto mm-surface-scroll">
          <table className="w-full text-[10px] font-mono border-collapse min-w-[640px]">
            <thead>
              <tr>
                <th className="text-left text-slate-500 px-1.5 py-1.5 font-normal uppercase tracking-wider text-[9px]">
                  from ↓ / to →
                </th>
                {ALL_MODES.map((m) => {
                  const meta = MODE_META[m];
                  return (
                    <th
                      key={m}
                      className="px-1.5 py-1.5 text-center font-bold"
                      style={{ color: meta.color }}
                    >
                      {m}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {ALL_MODES.map((from) => {
                const fromMeta = MODE_META[from];
                return (
                  <tr key={from}>
                    <td
                      className="px-1.5 py-1.5 font-bold text-left whitespace-nowrap"
                      style={{ color: fromMeta.color }}
                    >
                      {from}
                    </td>
                    {ALL_MODES.map((to) => {
                      const cell = COMPAT[from][to];
                      return (
                        <td
                          key={to}
                          className="px-1 py-1 text-center"
                          title={cell.note}
                        >
                          <div
                            className="inline-flex items-center justify-center w-7 h-7 rounded-md"
                            style={{
                              background: cell.ok
                                ? `${ACCENT_EMERALD}15`
                                : `${ACCENT_RED}10`,
                              border: cell.ok
                                ? `1px solid ${ACCENT_EMERALD}30`
                                : `1px solid ${ACCENT_RED}25`,
                            }}
                          >
                            {cell.ok ? (
                              <CheckCircle2
                                className="w-3.5 h-3.5"
                                style={{ color: ACCENT_EMERALD }}
                              />
                            ) : (
                              <X
                                className="w-3.5 h-3.5"
                                style={{ color: ACCENT_RED }}
                              />
                            )}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="mt-2 text-[10px] text-slate-500 leading-snug">
          <span className="font-mono text-slate-400">Multimodal</span> is a
          composite marker — it is never a valid chain handoff target. Same-mode
          handoffs (e.g. <span className="font-mono text-slate-400">SEA → SEA</span>)
          represent physical transhipments at intermediate ports.
        </div>
      </section>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// TAB 3 — CONTROL TOWER VIEW (per-chain status + drift events + countdown)
// ═══════════════════════════════════════════════════════════════════════════════
function ControlTowerTab({ totalExceptions }: { totalExceptions: number }) {
  return (
    <div className="space-y-5">
      {/* Aggregate strip */}
      <section className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
        <StatCard
          icon={Layers}
          label="Active chains"
          value={String(CHAINS.length)}
          accent={ACCENT_VIOLET}
        />
        <StatCard
          icon={ShieldAlert}
          label="Open exceptions"
          value={String(totalExceptions)}
          accent={totalExceptions > 0 ? ACCENT_RED : ACCENT_EMERALD}
        />
        <StatCard
          icon={Activity}
          label="Mode transitions"
          value={String(
            CHAINS.reduce((s, c) => s + Math.max(0, c.legs.length - 1), 0),
          )}
          accent={ACCENT_FUCHSIA}
        />
        <StatCard
          icon={Timer}
          label="Last sync"
          value="LIVE"
          accent={ACCENT_EMERALD}
        />
      </section>

      {/* Per-chain cards */}
      <section>
        <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
          <h3 className="text-[12px] font-mono uppercase tracking-[0.2em] text-slate-400 flex items-center gap-2">
            <Activity
              className="w-3.5 h-3.5"
              style={{ color: ACCENT_FUCHSIA }}
            />
            Live Chain Monitoring
          </h3>
          <span className="text-[10px] text-slate-500 font-mono">
            static mock · no live polling
          </span>
        </div>

        <div className="space-y-3">
          {CHAINS.map((c) => (
            <ControlTowerCard key={c.id} chain={c} />
          ))}
        </div>
      </section>
    </div>
  );
}

// ─── Control tower card — per-leg status row + drift events + actions ───────
function ControlTowerCard({ chain }: { chain: Chain }) {
  const exColor =
    chain.exceptionCount > 0 ? ACCENT_RED : ACCENT_EMERALD;
  const isDelivered =
    chain.countdownLabel === "DELIVERED";

  return (
    <article
      className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5"
      style={{
        background: `linear-gradient(180deg, ${ACCENT_VIOLET}08 0%, transparent 80px)`,
      }}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 mb-3 flex-wrap">
        <div className="flex items-start gap-2.5 min-w-0">
          <div
            className="w-8 h-8 rounded-md flex items-center justify-center flex-shrink-0"
            style={{
              background: `${ACCENT_VIOLET}15`,
              border: `1px solid ${ACCENT_VIOLET}30`,
            }}
          >
            <Activity
              className="w-4 h-4"
              style={{ color: ACCENT_FUCHSIA }}
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[13px] font-mono font-bold text-white">
                {chain.id}
              </span>
              <span
                className="text-[10px] font-mono px-1.5 py-0.5 rounded"
                style={{
                  background: `${exColor}15`,
                  color: exColor,
                  border: `1px solid ${exColor}30`,
                }}
              >
                {chain.exceptionCount} EXCEPTIONS
              </span>
            </div>
            <div className="text-[10px] font-mono text-slate-500 mt-0.5">
              {chain.ustn}
            </div>
          </div>
        </div>

        {/* Countdown */}
        <div className="text-right">
          <div className="text-[9px] font-mono uppercase text-slate-500">
            ETA countdown
          </div>
          <div
            className="text-[12px] font-mono font-bold flex items-center gap-1 justify-end"
            style={{
              color: isDelivered ? ACCENT_EMERALD : ACCENT_FUCHSIA,
            }}
          >
            <Timer className="w-3.5 h-3.5" />
            {chain.countdownLabel}
          </div>
        </div>
      </div>

      {/* Per-leg status row */}
      <div className="rounded-lg border border-white/[0.06] bg-black/30 p-2.5 mb-3">
        <div className="text-[9px] font-mono uppercase tracking-wider text-slate-500 mb-2">
          Per-leg status
        </div>
        <div className="flex flex-col lg:flex-row lg:items-stretch gap-2">
          {chain.legs.map((leg, i) => {
            const modeMeta = MODE_META[leg.mode];
            const statusMeta = LEG_STATUS_META[leg.status];
            const MIcon = modeMeta.icon;
            return (
              <div
                key={leg.sequence}
                className="flex flex-col lg:flex-row lg:items-stretch gap-2 flex-1"
              >
                <div
                  className="rounded-md border bg-white/[0.02] p-2 flex-1"
                  style={{
                    borderColor: `${statusMeta.color}30`,
                  }}
                >
                  <div className="flex items-center gap-1.5 mb-1.5">
                    <div
                      className="w-6 h-6 rounded-md flex items-center justify-center"
                      style={{
                        background: `${modeMeta.color}15`,
                      }}
                    >
                      <MIcon
                        className="w-3 h-3"
                        style={{ color: modeMeta.color }}
                      />
                    </div>
                    <span className="text-[10px] font-mono text-slate-400">
                      Leg {leg.sequence} · {leg.mode}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span
                      className="inline-block w-1.5 h-1.5 rounded-full"
                      style={{ background: statusMeta.color }}
                    />
                    <span
                      className="text-[10px] font-mono font-bold"
                      style={{ color: statusMeta.color }}
                    >
                      {statusMeta.label}
                    </span>
                  </div>
                  <div className="text-[9px] font-mono text-slate-500 mt-1 truncate">
                    {leg.carrierLabel}
                  </div>
                </div>
                {i < chain.legs.length - 1 && (
                  <div className="flex items-center justify-center">
                    <ArrowRight
                      className="w-3.5 h-3.5 hidden lg:block"
                      style={{ color: ACCENT_VIOLET }}
                    />
                    <ArrowDown
                      className="w-3.5 h-3.5 lg:hidden"
                      style={{ color: ACCENT_VIOLET }}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Drift events */}
      <div className="mb-3">
        <div className="text-[9px] font-mono uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1.5">
          <BellRing className="w-3 h-3" />
          Live drift events ({chain.driftEvents.length})
        </div>
        <div className="space-y-1.5 max-h-44 overflow-y-auto mm-surface-scroll pr-1">
          {chain.driftEvents.map((ev, i) => {
            const sevColor =
              ev.severity === "critical"
                ? ACCENT_RED
                : ev.severity === "warning"
                  ? ACCENT_AMBER
                  : ACCENT_EMERALD;
            const SevIcon =
              ev.severity === "critical"
                ? ShieldAlert
                : ev.severity === "warning"
                  ? AlertTriangle
                  : CheckCircle2;
            return (
              <div
                key={`${ev.leg}-${i}`}
                className="rounded-md border border-white/[0.04] bg-white/[0.015] p-2 flex items-start gap-2 text-[10px]"
              >
                <SevIcon
                  className="w-3.5 h-3.5 flex-shrink-0 mt-0.5"
                  style={{ color: sevColor }}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap mb-0.5">
                    <span
                      className="font-mono uppercase text-[9px] font-bold"
                      style={{ color: sevColor }}
                    >
                      {ev.severity}
                    </span>
                    <span className="text-[9px] font-mono text-slate-500">
                      · Leg {ev.leg}
                    </span>
                  </div>
                  <div className="text-slate-300 leading-snug">
                    {ev.text}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Action buttons */}
      <div className="flex items-center gap-2 flex-wrap">
        <MockActionButton
          icon={Eye}
          label="View details"
          color={ACCENT_VIOLET}
        />
        <MockActionButton
          icon={RefreshCw}
          label="Re-route"
          color={ACCENT_AMBER}
        />
        <MockActionButton
          icon={ArrowUp}
          label="Escalate exception"
          color={ACCENT_RED}
          disabled={chain.exceptionCount === 0}
        />
      </div>
    </article>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// TAB 4 — READINESS TESTS (8 sample tests with pass/fail)
// ═══════════════════════════════════════════════════════════════════════════════
function ReadinessTestsTab({ passedTests }: { passedTests: number }) {
  const total = READINESS_TESTS.length;
  const passRate = Math.round((passedTests / total) * 100);

  return (
    <div className="space-y-5">
      {/* Aggregate strip */}
      <section className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
        <StatCard
          icon={CheckCircle2}
          label="Tests run"
          value={String(total)}
          accent={ACCENT_VIOLET}
        />
        <StatCard
          icon={CheckCircle2}
          label="Passed"
          value={String(passedTests)}
          accent={ACCENT_EMERALD}
        />
        <StatCard
          icon={X}
          label="Failed"
          value={String(total - passedTests)}
          accent={ACCENT_RED}
        />
        <StatCard
          icon={Gauge}
          label="Pass rate"
          value={`${passRate}%`}
          accent={ACCENT_FUCHSIA}
        />
      </section>

      {/* Banner */}
      <div
        className="rounded-lg border p-3 text-[11px] leading-snug"
        style={{
          background: `${ACCENT_VIOLET}08`,
          borderColor: `${ACCENT_VIOLET}25`,
        }}
      >
        <div className="flex items-start gap-2">
          <ShieldAlert
            className="w-3.5 h-3.5 flex-shrink-0 mt-0.5"
            style={{ color: ACCENT_FUCHSIA }}
          />
          <div className="text-slate-300">
            Mirror of{" "}
            <span className="font-mono text-slate-200">
              runMultimodalTests()
            </span>{" "}
            in
            <span className="font-mono text-slate-200">
              {" "}src/lib/sgtx/production-readiness/index.ts
            </span>{" "}
            — invoked by the
            <span className="font-mono text-slate-200">
              {" "}POST /api/sgtx/readiness/multimodal-tests
            </span>{" "}
            endpoint. Each test asserts a different invariant of the chain
            creation pipeline.
          </div>
        </div>
      </div>

      {/* Test cards */}
      <section>
        <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
          <h3 className="text-[12px] font-mono uppercase tracking-[0.2em] text-slate-400 flex items-center gap-2">
            <CheckCircle2
              className="w-3.5 h-3.5"
              style={{ color: ACCENT_FUCHSIA }}
            />
            Test Results ({total})
          </h3>
          <span className="text-[10px] text-slate-500 font-mono">
            {passedTests}/{total} passed · {passRate}%
          </span>
        </div>
        <div className="space-y-2">
          {READINESS_TESTS.map((t) => (
            <TestCard key={t.id} test={t} />
          ))}
        </div>
      </section>
    </div>
  );
}

// ─── Test card ───────────────────────────────────────────────────────────────
function TestCard({ test }: { test: ReadinessTest }) {
  const color = test.pass ? ACCENT_EMERALD : ACCENT_RED;
  const Icon = test.pass ? CheckCircle2 : X;
  return (
    <article
      className="rounded-lg border bg-white/[0.02] p-3"
      style={{ borderColor: `${color}25` }}
    >
      <div className="flex items-start gap-2.5">
        <div
          className="w-7 h-7 rounded-md flex items-center justify-center flex-shrink-0"
          style={{
            background: `${color}15`,
            border: `1px solid ${color}30`,
          }}
        >
          <Icon className="w-3.5 h-3.5" style={{ color }} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap mb-1.5">
            <span
              className="text-[9px] font-mono px-1.5 py-0.5 rounded"
              style={{
                background: `${ACCENT_VIOLET}15`,
                color: ACCENT_FUCHSIA,
                border: `1px solid ${ACCENT_VIOLET}30`,
              }}
            >
              {test.id}
            </span>
            <span className="text-[12px] font-semibold text-white">
              {test.name}
            </span>
            <span
              className="text-[9px] font-mono px-1.5 py-0.5 rounded"
              style={{
                background: `${color}15`,
                color,
                border: `1px solid ${color}30`,
              }}
            >
              {test.pass ? "PASS" : "FAIL"}
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[10px]">
            <div>
              <div className="text-[9px] font-mono uppercase tracking-wider text-slate-600 mb-0.5">
                Expected
              </div>
              <div className="text-slate-400 leading-snug">{test.expected}</div>
            </div>
            <div>
              <div className="text-[9px] font-mono uppercase tracking-wider text-slate-600 mb-0.5">
                Actual
              </div>
              <div className="leading-snug" style={{ color }}>
                {test.actual}
              </div>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// Small presentational helpers
// ═══════════════════════════════════════════════════════════════════════════════

interface StatCardProps {
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  label: string;
  value: string;
  accent: string;
}

function StatCard({ icon: Icon, label, value, accent }: StatCardProps) {
  return (
    <div
      className="rounded-lg border bg-white/[0.02] p-3 flex items-center gap-2.5"
      style={{
        borderColor: `${accent}25`,
        background: `${accent}08`,
      }}
    >
      <div
        className="w-8 h-8 rounded-md flex items-center justify-center flex-shrink-0"
        style={{
          background: `${accent}15`,
          border: `1px solid ${accent}30`,
        }}
      >
        <Icon className="w-4 h-4" style={{ color: accent }} />
      </div>
      <div className="min-w-0">
        <div className="text-[9px] font-mono uppercase tracking-wider text-slate-500 truncate">
          {label}
        </div>
        <div
          className="text-[13px] font-mono font-bold truncate"
          style={{ color: accent }}
        >
          {value}
        </div>
      </div>
    </div>
  );
}

interface LegFieldsProps {
  fields: { k: string; v: string }[];
}

function LegFields({ fields }: LegFieldsProps) {
  if (fields.length === 0) return null;
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[10px]">
      {fields.map((f) => (
        <div key={f.k} className="min-w-0">
          <div className="text-[9px] font-mono uppercase tracking-wider text-slate-600 mb-0.5">
            {f.k}
          </div>
          <div className="font-mono text-slate-300 truncate">{f.v}</div>
        </div>
      ))}
    </div>
  );
}

interface MiniFieldProps {
  label: string;
  value: string;
  mono?: boolean;
  highlight?: boolean;
}

function MiniField({
  label,
  value,
  mono = false,
  highlight = false,
}: MiniFieldProps) {
  return (
    <div className="min-w-0">
      <div className="text-[9px] font-mono uppercase tracking-wider text-slate-600 mb-0.5 truncate">
        {label}
      </div>
      <div
        className={`text-[11px] ${mono ? "font-mono" : ""} ${
          highlight ? "font-semibold" : "text-slate-300"
        } truncate`}
        style={highlight ? { color: ACCENT_AMBER } : undefined}
      >
        {value}
      </div>
    </div>
  );
}

interface MockActionButtonProps {
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  label: string;
  color: string;
  disabled?: boolean;
}

function MockActionButton({
  icon: Icon,
  label,
  color,
  disabled = false,
}: MockActionButtonProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={label}
      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[10px] font-medium transition-colors border disabled:opacity-40 disabled:cursor-not-allowed"
      style={{
        background: disabled ? "transparent" : `${color}12`,
        borderColor: `${color}30`,
        color,
      }}
    >
      <Icon className="w-3 h-3" />
      {label}
    </button>
  );
}

// Re-export for type-only consumers (keeps tree-shaking happy).
// NOTE: `MultiModalSurfaceProps` is already `export`ed at its declaration
// site above, so it is intentionally omitted from this list to avoid an
// "Export declaration conflicts with exported declaration" TS error.
export type {
  TransportMode,
  LegStatus,
  Leg,
  Chain,
  DriftEvent,
  ReadinessTest,
  ModeFieldHint,
  CompatCell,
  ChainTotals,
};
