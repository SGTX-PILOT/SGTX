"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — AIR FREIGHT PORTAL SURFACE
// ═══════════════════════════════════════════════════════════════════════════════
// Cinematic modal exposing the Air Freight engine on the SGTX landing page.
// Mirrors portal-launcher.tsx: fixed inset, backdrop blur, scale-in, Esc to
// close, body scroll lock. Air-themed accent is TEAL/CYAN (NOT blue/indigo)
// with amber highlights for chargeable-weight / winner callouts.
//
// Backend reference:
//   • src/lib/sgtx/air-cargo/index.ts — booking/waybill/ULD/airport APIs +
//     AIR_BOOKING_STATUSES, AIR_STATUS_EVENT_TYPES (RCS/DEP/ARR/RCF/NFD/DLV),
//     ULD_TYPES, WAYBILL_TYPES, AIR_CHARGEABLE_WEIGHT_DIVISOR (=6000).
//   • 20+ API routes under /api/sgtx/air/ (bookings, flights, mawb, hawb,
//     uld, dg, acceptance, customs, …).
//
// This is a presentational showcase — all data below is mock; no live API
// calls are made on render. Cumulative values (e.g. total ULD contents) are
// pre-computed with Array.prototype.reduce before render (no mutation during
// render).
// ═══════════════════════════════════════════════════════════════════════════════

import { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Plane,
  Package,
  FileText,
  Clock,
  CheckCircle2,
  AlertTriangle,
  X,
  MapPin,
  Layers,
  Scale,
  ArrowRight,
  Building2,
  Hash,
  Boxes,
} from "lucide-react";
import { CountryFlag } from "../ui-ext/country-flag";

// ─── IATA airport → ISO 3166-1 alpha-2 (POL/POD country flag lookup) ───────
// Small static table — only the airports used in this surface's mock data
// (CAI, DXB, DOH, CDG, JFK, FRA, IST, SIN). Adds the right country flag next
// to POL/POD references without requiring a full airport master list.
const IATA_TO_COUNTRY: Record<string, string> = {
  CAI: "EG", // Cairo International — Egypt
  DXB: "AE", // Dubai International — United Arab Emirates
  DOH: "QA", // Hamad (Doha) — Qatar
  CDG: "FR", // Charles de Gaulle (Paris) — France
  JFK: "US", // John F. Kennedy (New York) — United States
  FRA: "DE", // Frankfurt am Main — Germany
  IST: "TR", // Istanbul Airport — Türkiye
  SIN: "SG", // Singapore Changi — Singapore
};

// Helper — given an IATA airport code, render the inline country flag.
function AirportFlag({ iata }: { iata: string }) {
  const code = IATA_TO_COUNTRY[iata];
  if (!code) return null;
  return <CountryFlag alpha2={code} size="xs" fallbackEmoji />;
}

// ─── Props ──────────────────────────────────────────────────────────────────
export interface AirFreightSurfaceProps {
  open: boolean;
  onClose: () => void;
}

// ─── Accent system (NO blue/indigo as primary) ──────────────────────────────
// Teal-cyan primary, amber highlight — both are explicit air-themed and
// distinct from the page's blue/indigo accents.
const ACCENT_CYAN = "#A6B436"; // primary — brand cyan
const ACCENT_CYAN_BRIGHT = "#22d3ee"; // bright highlight
const ACCENT_AMBER = "#fbbf24"; // winner / highlight (e.g. chargeable weight)

// ─── Backend constants mirrored from src/lib/sgtx/air-cargo/index.ts ────────
const AIR_CHARGEABLE_WEIGHT_DIVISOR = 6000; // IATA standard (cm^3 / 6000 = kg)

// Custom scrollbar styling scoped to this surface only. Injected once with a
// stable string so React does not re-render the <style> node each render.
const AIR_SCROLLBAR_CSS = `
.air-surface-scroll::-webkit-scrollbar { width: 6px; height: 6px; }
.air-surface-scroll::-webkit-scrollbar-track { background: transparent; }
.air-surface-scroll::-webkit-scrollbar-thumb {
  background: rgba(34, 211, 238, 0.25);
  border-radius: 999px;
}
.air-surface-scroll::-webkit-scrollbar-thumb:hover {
  background: rgba(34, 211, 238, 0.45);
}
.air-surface-scroll {
  scrollbar-width: thin;
  scrollbar-color: rgba(34, 211, 238, 0.25) transparent;
}
`;

// ─── Mock data: AirBookings ──────────────────────────────────────────────────
interface AirBooking {
  ref: string;
  ustn: string;
  carrier: string;
  origin: string;
  destination: string;
  flight: string;
  status: string;
  aircraft: string;
  weight: string;
  created: string;
}

const BOOKINGS: AirBooking[] = [
  {
    ref: "AIR-2026-001",
    ustn: "USTN-2026-CAIRO-00891",
    carrier: "EgyptAir Cargo",
    origin: "CAI",
    destination: "DXB",
    flight: "MS8100",
    status: "DEPARTED",
    aircraft: "B777-F",
    weight: "12,450 kg",
    created: "2026-01-15 08:42 UTC",
  },
  {
    ref: "AIR-2026-002",
    ustn: "USTN-2026-CAIRO-00892",
    carrier: "Qatar Airways Cargo",
    origin: "DOH",
    destination: "CDG",
    flight: "QR8321",
    status: "CONFIRMED",
    aircraft: "A330-F",
    weight: "8,720 kg",
    created: "2026-01-15 10:12 UTC",
  },
  {
    ref: "AIR-2026-003",
    ustn: "USTN-2026-CAIRO-00893",
    carrier: "Emirates SkyCargo",
    origin: "DXB",
    destination: "JFK",
    flight: "EK9500",
    status: "ACCEPTED",
    aircraft: "B777-F",
    weight: "18,300 kg",
    created: "2026-01-15 14:30 UTC",
  },
  {
    ref: "AIR-2026-004",
    ustn: "USTN-2026-CAIRO-00894",
    carrier: "Lufthansa Cargo",
    origin: "FRA",
    destination: "CAI",
    flight: "LH8012",
    status: "ARRIVED",
    aircraft: "B777-F",
    weight: "9,410 kg",
    created: "2026-01-15 19:05 UTC",
  },
  {
    ref: "AIR-2026-005",
    ustn: "USTN-2026-CAIRO-00895",
    carrier: "Turkish Cargo",
    origin: "IST",
    destination: "SIN",
    flight: "TK6700",
    status: "DELIVERED",
    aircraft: "A330-F",
    weight: "6,250 kg",
    created: "2026-01-15 22:18 UTC",
  },
];

// ─── Mock data: MAWB (Master Air Waybills) ───────────────────────────────────
interface Mawb {
  number: string; // 3-digit carrier prefix + 8-digit serial
  carrier: string;
  shipper: string;
  consignee: string;
  origin: string;
  destination: string;
  declaredValue: string;
  handling: string;
}

const MAWBS: Mawb[] = [
  {
    number: "076-12345678",
    carrier: "EgyptAir Cargo (prefix 076)",
    shipper: "Cairo Trade Co.",
    consignee: "Dubai Logistics LLC",
    origin: "CAI",
    destination: "DXB",
    declaredValue: "USD 450,000",
    handling: "Perishable · keep refrigerated +2°C to +8°C",
  },
  {
    number: "157-87654321",
    carrier: "Qatar Airways Cargo (prefix 157)",
    shipper: "Doha Pharma Group",
    consignee: "Paris Distribution SAS",
    origin: "DOH",
    destination: "CDG",
    declaredValue: "USD 325,000",
    handling: "Pharmaceutical · cold-chain +2°C to +8°C",
  },
  {
    number: "176-11223344",
    carrier: "Emirates SkyCargo (prefix 176)",
    shipper: "Dubai Aerospace Co.",
    consignee: "New York Air Parts Inc.",
    origin: "DXB",
    destination: "JFK",
    declaredValue: "USD 1,250,000",
    handling: "Oversized · main-deck · shockwatch label",
  },
];

// ─── Mock data: HAWB (House Air Waybills) ────────────────────────────────────
interface Hawb {
  number: string;
  parentMawb: string;
  shipper: string;
  consignee: string;
  pieces: number;
  weight: string;
  nature: string;
}

const HAWBS: Hawb[] = [
  {
    number: "HAWB-001",
    parentMawb: "076-12345678",
    shipper: "Cairo Fresh Fruits LLC",
    consignee: "Dubai Mall Cold Store",
    pieces: 12,
    weight: "850 kg",
    nature: "Fresh produce · mangoes",
  },
  {
    number: "HAWB-002",
    parentMawb: "157-87654321",
    shipper: "Doha BioTech SARL",
    consignee: "Paris Lab Centre",
    pieces: 4,
    weight: "320 kg",
    nature: "Vaccines · refrigerated",
  },
  {
    number: "HAWB-003",
    parentMawb: "176-11223344",
    shipper: "Dubai Aero Components",
    consignee: "JFK Aviation Supply",
    pieces: 6,
    weight: "4,200 kg",
    nature: "Aircraft turbine blades",
  },
];

// ─── Mock data: ULD assignments ──────────────────────────────────────────────
interface UldAssignment {
  number: string;
  type: string;
  tare: string;
  maxGross: string;
  contents: number;
  dims: string;
}

const ULDS: UldAssignment[] = [
  {
    number: "AKE12345AA",
    type: "AKE · LD3 container",
    tare: "75 kg",
    maxGross: "1,588 kg",
    contents: 14,
    dims: "156 × 153 × 163 cm",
  },
  {
    number: "PMC67890CG",
    type: "PMC · LD7 pallet",
    tare: "105 kg",
    maxGross: "6,804 kg",
    contents: 1,
    dims: "318 × 244 × 162 cm",
  },
  {
    number: "RKN00001LD",
    type: "RKN · Reefer LD3",
    tare: "95 kg",
    maxGross: "1,588 kg",
    contents: 8,
    dims: "156 × 153 × 163 cm",
  },
  {
    number: "PAV45678CG",
    type: "PAG · LD1 pallet",
    tare: "90 kg",
    maxGross: "4,626 kg",
    contents: 5,
    dims: "318 × 224 × 162 cm",
  },
];

// ─── The 6 IATA milestone events ─────────────────────────────────────────────
interface Milestone {
  code: string;
  name: string;
}

const IATA_MILESTONES: Milestone[] = [
  { code: "RCS", name: "Received for Shipment" },
  { code: "DEP", name: "Departed" },
  { code: "ARR", name: "Arrived" },
  { code: "RCF", name: "Received at Consignee Facility" },
  { code: "NFD", name: "Notified for Delivery" },
  { code: "DLV", name: "Delivered" },
];

interface SampleEvent {
  type: string;
  airport: string;
  flight: string;
  ts: string;
  remarks: string;
}

const SAMPLE_EVENTS: SampleEvent[] = [
  {
    type: "RCS",
    airport: "CAI",
    flight: "MS8100",
    ts: "2026-01-15 06:15 UTC",
    remarks: "Cargo received at Cairo terminal 2 · build-up complete · security cleared",
  },
  {
    type: "DEP",
    airport: "CAI",
    flight: "MS8100",
    ts: "2026-01-15 08:42 UTC",
    remarks: "Departed on time · RWY 05C · wind 280/12kt · slot met",
  },
  {
    type: "ARR",
    airport: "DXB",
    flight: "MS8100",
    ts: "2026-01-15 12:30 UTC",
    remarks: "Arrived at Dubai Cargo Village · offload in progress · customs pre-cleared",
  },
];

// ─── Chargeable-weight worked example ───────────────────────────────────────
// Actual = 880 kg, dims 100×80×60 cm, 15 pieces → volumetric = 1,200 kg wins
const CW_EXAMPLE = {
  actualKg: 880,
  l: 100,
  w: 80,
  h: 60,
  pieces: 15,
} as const;

// Pre-compute cumulative values BEFORE render (no mutation during render).
const VOLUMETRIC_KG = +(
  (CW_EXAMPLE.l * CW_EXAMPLE.w * CW_EXAMPLE.h * CW_EXAMPLE.pieces) /
  AIR_CHARGEABLE_WEIGHT_DIVISOR
).toFixed(2);
const CHARGEABLE_KG = Math.max(CW_EXAMPLE.actualKg, VOLUMETRIC_KG);
const CW_WINNER: "actual" | "volumetric" =
  CHARGEABLE_KG === CW_EXAMPLE.actualKg ? "actual" : "volumetric";

// ─── Booking status colour map ──────────────────────────────────────────────
const STATUS_META: Record<string, { color: string }> = {
  BOOKED: { color: "#94a3b8" },
  CONFIRMED: { color: ACCENT_CYAN_BRIGHT },
  ACCEPTED: { color: ACCENT_AMBER },
  DEPARTED: { color: ACCENT_CYAN },
  ARRIVED: { color: "#34d399" },
  DELIVERED: { color: "#10b981" },
  CANCELLED: { color: "#f87171" },
};

// ─── Tabs ────────────────────────────────────────────────────────────────────
const TABS = [
  { id: "bookings", label: "Bookings", icon: Plane },
  { id: "waybills", label: "Waybills", icon: FileText },
  { id: "ulds", label: "ULDs & Pieces", icon: Boxes },
  { id: "events", label: "Status Events", icon: Clock },
] as const;

type TabId = (typeof TABS)[number]["id"];

// ═══════════════════════════════════════════════════════════════════════════════
// COMPONENT
// ═══════════════════════════════════════════════════════════════════════════════

export function AirFreightSurface({ open, onClose }: AirFreightSurfaceProps) {
  const [activeTab, setActiveTab] = useState<TabId>("bookings");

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

  // Pre-compute total ULD contents with reduce (no mutation during render).
  const totalUldContents = useMemo(
    () => ULDS.reduce((sum, u) => sum + u.contents, 0),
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
          aria-label="Air Freight Portal Surface"
        >
          {/* Inject scoped scrollbar styling once */}
          <style dangerouslySetInnerHTML={{ __html: AIR_SCROLLBAR_CSS }} />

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
                background: `linear-gradient(to right, ${ACCENT_CYAN}15, transparent)`,
              }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0"
                  style={{
                    background: `${ACCENT_CYAN}15`,
                    border: `1px solid ${ACCENT_CYAN}40`,
                    boxShadow: `0 0 20px ${ACCENT_CYAN}30`,
                  }}
                >
                  <Plane
                    className="w-4 h-4"
                    style={{ color: ACCENT_CYAN_BRIGHT }}
                  />
                </div>
                <div className="min-w-0">
                  <h2 className="text-[14px] font-bold text-white tracking-tight">
                    Air Freight Portal Surface
                  </h2>
                  <p className="text-[10px] font-mono text-slate-500 truncate">
                    AIR-BOOKING · MAWB / HAWB · ULD · IATA MILESTONES
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-2 rounded-md text-slate-400 hover:text-white hover:bg-white/5 transition-colors flex-shrink-0"
                aria-label="Close air freight surface"
              >
                <X className="w-4 h-4" />
              </button>
            </header>

            {/* Tabs */}
            <nav
              aria-label="Air freight sections"
              className="flex items-center gap-1 px-3 lg:px-5 py-2 border-b border-white/[0.06] flex-shrink-0 overflow-x-auto air-surface-scroll"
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
                      style={{ color: active ? ACCENT_CYAN_BRIGHT : undefined }}
                    />
                    {t.label}
                  </button>
                );
              })}
            </nav>

            {/* Body */}
            <div className="flex-1 overflow-y-auto air-surface-scroll bg-[#02040c]/40 p-4 lg:p-6">
              {activeTab === "bookings" && <BookingsTab />}
              {activeTab === "waybills" && <WaybillsTab />}
              {activeTab === "ulds" && (
                <UldsTab totalUldContents={totalUldContents} />
              )}
              {activeTab === "events" && <EventsTab />}
            </div>

            {/* Footer — backend reference */}
            <footer className="px-4 lg:px-6 py-2.5 border-t border-white/[0.06] flex items-center justify-between gap-3 text-[10px] text-slate-500 flex-shrink-0 flex-wrap">
              <span className="font-mono">
                <span className="text-slate-600">backend:</span>{" "}
                <span className="text-slate-400">
                  src/lib/sgtx/air-cargo/index.ts
                </span>{" "}
                <span className="text-slate-600">·</span>{" "}
                <span className="text-slate-400">
                  20+ routes /api/sgtx/air/
                </span>
              </span>
              <span className="font-mono text-slate-400">SGTX · AIR CARGO ENGINE</span>
            </footer>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// TAB 1 — BOOKINGS (AirBooking lifecycle)
// ═══════════════════════════════════════════════════════════════════════════════
function BookingsTab() {
  return (
    <div>
      <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
        <h3 className="text-[12px] font-mono uppercase tracking-[0.2em] text-slate-400">
          AirBookings · {BOOKINGS.length} live records
        </h3>
        <span className="text-[10px] text-slate-500 font-mono">
          lifecycle: BOOKED → DLV
        </span>
      </div>
      <div className="max-h-96 overflow-y-auto air-surface-scroll pr-1 space-y-2">
        {BOOKINGS.map((b) => {
          const sm = STATUS_META[b.status] ?? { color: "#94a3b8" };
          return (
            <article
              key={b.ref}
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
                    <Plane className="w-3.5 h-3.5" style={{ color: sm.color }} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[13px] font-semibold text-white font-mono">
                        {b.ref}
                      </span>
                      <span
                        className="text-[10px] font-mono px-1.5 py-0.5 rounded"
                        style={{
                          background: `${sm.color}15`,
                          color: sm.color,
                          border: `1px solid ${sm.color}30`,
                        }}
                      >
                        {b.status}
                      </span>
                    </div>
                    <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                      {b.ustn}
                    </div>
                  </div>
                </div>
                <div className="text-[10px] font-mono text-slate-400">
                  {b.created}
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-[11px]">
                <Field label="Carrier" value={b.carrier} icon={Plane} />
                <Field
                  label="Route"
                  value={
                    <span className="flex items-center gap-1">
                      <AirportFlag iata={b.origin} />
                      <span className="font-mono">{b.origin}</span>
                      <ArrowRight className="w-3 h-3 text-slate-600" />
                      <AirportFlag iata={b.destination} />
                      <span className="font-mono">{b.destination}</span>
                    </span>
                  }
                  icon={MapPin}
                />
                <Field label="Flight" value={b.flight} icon={Hash} />
                <Field
                  label="Chargeable wt"
                  value={b.weight}
                  icon={Scale}
                  highlight
                />
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px] mt-2 pt-2 border-t border-white/[0.04]">
                <Field label="Aircraft" value={b.aircraft} icon={Plane} />
                <Field
                  label="Origin / Dest"
                  value={
                    <span className="flex items-center gap-1">
                      <AirportFlag iata={b.origin} />
                      <span className="font-mono">{b.origin}</span>
                      <span className="text-slate-600">/</span>
                      <AirportFlag iata={b.destination} />
                      <span className="font-mono">{b.destination}</span>
                    </span>
                  }
                  icon={Building2}
                />
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// TAB 2 — WAYBILLS (MAWB / HAWB)
// ═══════════════════════════════════════════════════════════════════════════════
function WaybillsTab() {
  return (
    <div className="space-y-5">
      {/* MAWB */}
      <section>
        <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
          <h3 className="text-[12px] font-mono uppercase tracking-[0.2em] text-slate-400 flex items-center gap-2">
            <FileText
              className="w-3.5 h-3.5"
              style={{ color: ACCENT_CYAN_BRIGHT }}
            />
            MAWB · Master Air Waybills ({MAWBS.length})
          </h3>
          <span className="text-[10px] text-slate-500 font-mono">
            format: 3-digit prefix + 8-digit serial
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {MAWBS.map((m) => (
            <article
              key={m.number}
              className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3"
            >
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-[13px] font-mono font-bold text-white">
                  {m.number}
                </span>
                <span
                  className="text-[9px] px-1.5 py-0.5 rounded"
                  style={{
                    background: `${ACCENT_CYAN}15`,
                    color: ACCENT_CYAN_BRIGHT,
                    border: `1px solid ${ACCENT_CYAN}30`,
                  }}
                >
                  MAWB
                </span>
              </div>
              <div className="space-y-1.5 text-[11px]">
                <MiniField label="Carrier" value={m.carrier} />
                <MiniField label="Shipper" value={m.shipper} />
                <MiniField label="Consignee" value={m.consignee} />
                <MiniField
                  label="Origin → Dest"
                  value={`${m.origin} → ${m.destination}`}
                  mono
                />
                <MiniField
                  label="Declared value"
                  value={m.declaredValue}
                  highlight
                />
                <MiniField label="Handling" value={m.handling} wrap />
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* HAWB */}
      <section>
        <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
          <h3 className="text-[12px] font-mono uppercase tracking-[0.2em] text-slate-400 flex items-center gap-2">
            <FileText
              className="w-3.5 h-3.5"
              style={{ color: ACCENT_AMBER }}
            />
            HAWB · House Air Waybills ({HAWBS.length})
          </h3>
          <span className="text-[10px] text-slate-500 font-mono">
            linked to parent MAWB
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {HAWBS.map((h) => (
            <article
              key={h.number}
              className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3"
            >
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-[13px] font-mono font-bold text-white">
                  {h.number}
                </span>
                <span
                  className="text-[9px] px-1.5 py-0.5 rounded"
                  style={{
                    background: `${ACCENT_AMBER}15`,
                    color: ACCENT_AMBER,
                    border: `1px solid ${ACCENT_AMBER}30`,
                  }}
                >
                  HAWB
                </span>
              </div>
              <div className="text-[9px] font-mono text-slate-500 mb-2 flex items-center gap-1">
                <ArrowRight className="w-3 h-3" /> parent {h.parentMawb}
              </div>
              <div className="space-y-1.5 text-[11px]">
                <MiniField label="Shipper" value={h.shipper} />
                <MiniField label="Consignee" value={h.consignee} />
                <MiniField label="Pieces" value={String(h.pieces)} mono />
                <MiniField label="Weight" value={h.weight} mono />
                <MiniField label="Nature of goods" value={h.nature} wrap />
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// TAB 3 — ULDs & PIECES (with chargeable-weight calculator)
// ═══════════════════════════════════════════════════════════════════════════════
function UldsTab({ totalUldContents }: { totalUldContents: number }) {
  return (
    <div className="space-y-5">
      <section>
        <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
          <h3 className="text-[12px] font-mono uppercase tracking-[0.2em] text-slate-400 flex items-center gap-2">
            <Boxes
              className="w-3.5 h-3.5"
              style={{ color: ACCENT_CYAN_BRIGHT }}
            />
            ULD Assignments ({ULDS.length})
          </h3>
          <span className="text-[10px] text-slate-500 font-mono">
            {totalUldContents} pieces across all ULDs
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {ULDS.map((u) => (
            <article
              key={u.number}
              className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3"
            >
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-[13px] font-mono font-bold text-white">
                  {u.number}
                </span>
                <span
                  className="text-[9px] px-1.5 py-0.5 rounded font-mono"
                  style={{
                    background: `${ACCENT_CYAN}15`,
                    color: ACCENT_CYAN_BRIGHT,
                    border: `1px solid ${ACCENT_CYAN}30`,
                  }}
                >
                  {u.type}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <MiniField label="Tare wt" value={u.tare} mono />
                <MiniField
                  label="Max gross wt"
                  value={u.maxGross}
                  mono
                  highlight
                />
                <MiniField
                  label="Contents"
                  value={`${u.contents} pieces`}
                  mono
                />
                <MiniField label="Dimensions" value={u.dims} mono wrap />
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Chargeable weight calculator */}
      <section>
        <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
          <h3 className="text-[12px] font-mono uppercase tracking-[0.2em] text-slate-400 flex items-center gap-2">
            <Scale
              className="w-3.5 h-3.5"
              style={{ color: ACCENT_AMBER }}
            />
            Chargeable Weight Calculator
          </h3>
          <span className="text-[10px] text-slate-500 font-mono">
            IATA divisor {AIR_CHARGEABLE_WEIGHT_DIVISOR} cm³/kg
          </span>
        </div>
        <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Inputs */}
            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-2">
                Worked example
              </div>
              <div className="space-y-1.5 text-[11px] font-mono">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Actual gross weight</span>
                  <span className="text-slate-200">{CW_EXAMPLE.actualKg} kg</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Piece dims (L × W × H)</span>
                  <span className="text-slate-200">
                    {CW_EXAMPLE.l} × {CW_EXAMPLE.w} × {CW_EXAMPLE.h} cm
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Pieces</span>
                  <span className="text-slate-200">{CW_EXAMPLE.pieces}</span>
                </div>
              </div>
            </div>

            {/* Formula */}
            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-2">
                Formula
              </div>
              <div className="rounded-lg bg-black/30 border border-white/[0.05] p-3 font-mono text-[11px] text-slate-300 leading-relaxed">
                <div className="text-slate-500">volumetric =</div>
                <div className="text-slate-200 pl-3">
                  (L × W × H × n) ÷ {AIR_CHARGEABLE_WEIGHT_DIVISOR}
                </div>
                <div className="text-slate-500 mt-1.5">=</div>
                <div className="text-slate-200 pl-3">
                  ({CW_EXAMPLE.l} × {CW_EXAMPLE.w} × {CW_EXAMPLE.h} ×{" "}
                  {CW_EXAMPLE.pieces}) ÷ {AIR_CHARGEABLE_WEIGHT_DIVISOR}
                </div>
                <div className="text-slate-500 mt-1.5">=</div>
                <div className="pl-3" style={{ color: ACCENT_AMBER }}>
                  {VOLUMETRIC_KG} kg
                </div>
              </div>
            </div>
          </div>

          {/* Verdict */}
          <div className="mt-4 rounded-lg border border-white/[0.06] bg-white/[0.02] p-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[11px]">
              <div className="flex items-center gap-2">
                <Scale className="w-3.5 h-3.5 text-slate-500" />
                <div>
                  <div className="text-[9px] uppercase text-slate-500">Actual</div>
                  <div className="font-mono text-slate-300">
                    {CW_EXAMPLE.actualKg} kg
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Layers className="w-3.5 h-3.5 text-slate-500" />
                <div>
                  <div className="text-[9px] uppercase text-slate-500">
                    Volumetric
                  </div>
                  <div className="font-mono text-slate-300">
                    {VOLUMETRIC_KG} kg
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2
                  className="w-3.5 h-3.5"
                  style={{ color: ACCENT_AMBER }}
                />
                <div>
                  <div
                    className="text-[9px] uppercase tracking-wider"
                    style={{ color: ACCENT_AMBER }}
                  >
                    Chargeable (max)
                  </div>
                  <div
                    className="font-mono font-bold"
                    style={{ color: ACCENT_AMBER }}
                  >
                    {CHARGEABLE_KG} kg
                  </div>
                </div>
              </div>
            </div>
            <div className="mt-2.5 text-[10px] text-slate-500 leading-snug">
              {CW_WINNER === "volumetric" ? (
                <>
                  Volumetric weight wins (low-density cargo). Carrier charges
                  by volume, not mass — the bigger number wins via{" "}
                  <span className="font-mono text-slate-400">Math.max</span>.
                </>
              ) : (
                <>
                  Actual gross weight wins (dense cargo). Carrier charges by
                  mass — the bigger number wins via{" "}
                  <span className="font-mono text-slate-400">Math.max</span>.
                </>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// TAB 4 — STATUS EVENTS (the 6 IATA milestone events)
// ═══════════════════════════════════════════════════════════════════════════════
function EventsTab() {
  // For our sample event set (RCS/DEP/ARR) the first 3 milestones are
  // considered "reached". Pre-compute to avoid mutating during render.
  const reachedCount = SAMPLE_EVENTS.length;

  return (
    <div className="space-y-5">
      <section>
        <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
          <h3 className="text-[12px] font-mono uppercase tracking-[0.2em] text-slate-400 flex items-center gap-2">
            <Clock
              className="w-3.5 h-3.5"
              style={{ color: ACCENT_CYAN_BRIGHT }}
            />
            6 IATA Milestone Events
          </h3>
          <span className="text-[10px] text-slate-500 font-mono">
            end-to-end lifecycle · {reachedCount}/{IATA_MILESTONES.length} reached
          </span>
        </div>

        {/* Timeline */}
        <div className="relative">
          <div
            className="absolute left-[14px] top-1 bottom-1 w-px bg-gradient-to-b from-cyan-400/40 via-slate-700/40 to-emerald-400/40"
            aria-hidden
          />
          <ol className="space-y-2">
            {IATA_MILESTONES.map((m, i) => {
              const reached = i < reachedCount;
              const color = reached ? ACCENT_CYAN_BRIGHT : "#64748b";
              return (
                <li key={m.code} className="relative flex items-start gap-3 pl-1">
                  <div
                    className="relative z-10 w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 font-mono text-[10px] font-bold"
                    style={{
                      background: reached ? `${color}15` : "#0b0f1a",
                      color,
                      border: `1px solid ${color}40`,
                    }}
                  >
                    {i + 1}
                  </div>
                  <div className="flex-1 min-w-0 pb-1 pt-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className="text-[12px] font-mono font-bold"
                        style={{ color }}
                      >
                        {m.code}
                      </span>
                      <span className="text-[12px] text-white">{m.name}</span>
                      {reached ? (
                        <CheckCircle2
                          className="w-3 h-3"
                          style={{ color: ACCENT_CYAN_BRIGHT }}
                        />
                      ) : (
                        <Clock className="w-3 h-3 text-slate-600" />
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      {/* Sample events */}
      <section>
        <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
          <h3 className="text-[12px] font-mono uppercase tracking-[0.2em] text-slate-400 flex items-center gap-2">
            <MapPin
              className="w-3.5 h-3.5"
              style={{ color: ACCENT_AMBER }}
            />
            Sample Events ({SAMPLE_EVENTS.length})
          </h3>
        </div>
        <div className="space-y-2">
          {SAMPLE_EVENTS.map((e, i) => {
            const ms = IATA_MILESTONES.find((m) => m.code === e.type);
            return (
              <div
                key={`${e.type}-${i}`}
                className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-3 flex items-start gap-3"
              >
                <div
                  className="w-8 h-8 rounded-md flex items-center justify-center flex-shrink-0 font-mono text-[10px] font-bold"
                  style={{
                    background: `${ACCENT_CYAN}15`,
                    color: ACCENT_CYAN_BRIGHT,
                    border: `1px solid ${ACCENT_CYAN}30`,
                  }}
                >
                  {e.type}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <span className="text-[12px] text-white">
                      {ms ? ms.name : e.type}
                    </span>
                    <span className="text-[10px] font-mono text-slate-400">
                      @ {e.airport}
                    </span>
                    <span className="text-[10px] font-mono text-slate-500">
                      · {e.flight}
                    </span>
                  </div>
                  <div className="text-[10px] font-mono text-slate-500 mb-1.5">
                    {e.ts}
                  </div>
                  <div className="text-[11px] text-slate-300 leading-snug">
                    {e.remarks}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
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
}

function Field({ label, value, icon: Icon, highlight = false }: FieldProps) {
  return (
    <div className="flex items-start gap-1.5">
      {Icon ? (
        <Icon className="w-3 h-3 text-slate-600 mt-0.5 flex-shrink-0" />
      ) : null}
      <div className="min-w-0">
        <div className="text-[9px] uppercase tracking-wider text-slate-600 mb-0.5">
          {label}
        </div>
        <div
          className={`truncate ${highlight ? "font-semibold" : "text-slate-300"}`}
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

// Re-export for type-only consumers (keeps tree-shaking happy).
export type {
  AirBooking,
  Mawb,
  Hawb,
  UldAssignment,
  Milestone,
  SampleEvent,
};
