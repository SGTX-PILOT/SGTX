"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// Portal #4 — SHIP (Shipping Line) — Dashboard
// ═══════════════════════════════════════════════════════════════════════════════
//
// v18 spec refs:
//   §2.5.1  Smart Inbox (SHIP-specific items)
//   §2.5.2  Trade Command Center (SHIP metrics)
//   §16.8.6.4 SHIP feature list
//   §16.1.3 Web-First device priority (no dedicated mobile app)

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Search, Bell, ChevronRight, ChevronDown, Zap, X,
  TrendingUp, TrendingDown, Minus, Check,
  Inbox, Calendar, DollarSign, Scale, FileSignature,
  Globe, Flame, Navigation, Anchor, Activity,
  ShieldCheck, Plus, FileText, Clock,
} from "lucide-react";
import {
  SHIP_TENANT, SHIP_INBOX, SHIP_SUMMARY_CARDS, SHIP_QUICK_ACTIONS,
  SHIP_HEALTH_SCORE, SHIP_ACTIVE_SHIPMENTS, SHIP_BOOKING_REQUESTS,
  EBL_RECORDS, VESSEL_SCHEDULE, FREIGHT_INVOICES, CONTRACT_RATES,
  SHIP_PERFORMANCE, SHIP_PORTAL_FEATURES, SHIP_RECENT_ACTIVITY,
  SHIP_INTEGRATIONS, SHIP_RECENT_DECISIONS, SHIP_SIDEBAR_ROLE,
} from "@/lib/sgtx/landing/portal-ship-data";
import { SectionHeading } from "./sections-foundation";
import { VesselVoyageTracker, EBLLifecycleFlow, PortCongestionBerth } from "./ship-add-ons";
import { SIDEBAR_ITEMS } from "@/lib/sgtx/landing/portal-buyer-data";
// AUDIT-FIX (dead quick actions) — honest wiring via live session + API check.
import { firePortalQuickAction } from "./portal-quick-action";

// ─── SHIP polish helpers (§16.8.6.4) ─────────────────────────────────────────
// World map ports (lat/lng → x/y on 360×180 grid)
const WORLD_PORTS = [
  { name: "Alexandria", x: 207, y: 78, color: "#34d399" },
  { name: "Genoa", x: 222, y: 70, color: "#a78bfa" },
  { name: "Jeddah", x: 226, y: 95, color: "#fbbf24" },
  { name: "Rotterdam", x: 218, y: 50, color: "#60a5fa" },
  { name: "Singapore", x: 282, y: 110, color: "#22d3ee" },
  { name: "Shanghai", x: 305, y: 80, color: "#f87171" },
];
const WORLD_VESSELS = [
  { x: 215, y: 74, name: "MV Maersk Genoa", status: "scheduled" },
  { x: 218, y: 72, name: "MV Maersk Alexandria", status: "in_transit" },
  { x: 222, y: 84, name: "MV Maersk Cairo", status: "in_transit" },
  { x: 226, y: 90, name: "MV Maersk Jeddah", status: "arrived" },
];
const VESSEL_DOT_COLOR: Record<string, string> = {
  scheduled: "#22d3ee",
  in_transit: "#38bdf8",
  arrived: "#34d399",
};
// Port congestion heatmap (6 ports, 7-day cells per port)
const PORT_HEATMAP = [
  { port: "Alexandria", cells: [3, 5, 4, 6, 7, 5, 4], avg: 4.9 },
  { port: "Genoa", cells: [7, 8, 9, 8, 7, 6, 8], avg: 7.6 },
  { port: "Jeddah", cells: [2, 3, 2, 4, 3, 2, 3], avg: 2.7 },
  { port: "Rotterdam", cells: [6, 5, 7, 6, 8, 7, 6], avg: 6.4 },
  { port: "Singapore", cells: [4, 5, 4, 5, 4, 5, 5], avg: 4.6 },
  { port: "Shanghai", cells: [8, 9, 9, 8, 7, 6, 7], avg: 7.7 },
];
const heatColor = (v: number) =>
  v >= 8 ? "#ef4444" : v >= 6 ? "#f59e0b" : v >= 4 ? "#fbbf24" : "#34d399";
// Vessel schedule progress by status
const SCHEDULE_PROGRESS: Record<string, number> = { scheduled: 5, in_transit: 60, arrived: 100 };
const SCHEDULE_BADGE: Record<string, { label: string; cls: string }> = {
  scheduled: { label: "Scheduled", cls: "bg-cyan-500/15 text-cyan-300 border-cyan-500/30" },
  in_transit: { label: "In Transit", cls: "bg-blue-500/15 text-blue-300 border-blue-500/30" },
  arrived: { label: "Arrived", cls: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30" },
};
// B/L lifecycle stages — Draft → Issued → Surrendered → Released (§16.8.6.4)
const BL_STAGES = ["Draft", "Issued", "Surrendered", "Released"];
const BL_STAGE_COLOR = ["#f59e0b", "#22d3ee", "#a78bfa", "#34d399"];
const DEMO_BL_LIFECYCLE = { bl: "MAEU-2026-0036", currentStage: 2 }; // Surrendered

type PriorityBand = "All" | "High" | "Medium" | "Low";

const bandColor = (band: string) => {
  if (band === "High") return "border-red-500/30 bg-red-500/5";
  if (band === "Medium") return "border-amber-500/30 bg-amber-500/5";
  return "border-slate-500/30 bg-slate-500/5";
};

const verdictColor = (v: string) => {
  if (v === "ALLOW") return "text-emerald-300 bg-emerald-500/10 border-emerald-500/30";
  if (v === "CONDITIONAL") return "text-amber-300 bg-amber-500/10 border-amber-500/30";
  return "text-rose-300 bg-rose-500/10 border-rose-500/30";
};

const activityColor = (t: string) => {
  if (t === "success") return "bg-emerald-400";
  if (t === "warning") return "bg-amber-400";
  if (t === "error") return "bg-rose-400";
  return "bg-blue-400";
};

const integrationStatus = (s: string) => {
  if (s === "operational") return "text-emerald-300 bg-emerald-500/10";
  if (s === "degraded") return "text-amber-300 bg-amber-500/10";
  return "text-rose-300 bg-rose-500/10";
};

const vesselStatusColor = (s: string) => {
  if (s === "in_transit") return "bg-blue-500/15 text-blue-300";
  if (s === "arrived") return "bg-emerald-500/15 text-emerald-300";
  if (s === "scheduled") return "bg-cyan-500/15 text-cyan-300";
  return "bg-slate-500/15 text-slate-400";
};

const eblStatusColor = (s: string) => {
  if (s === "issued") return "bg-blue-500/15 text-blue-300";
  if (s === "claimed") return "bg-emerald-500/15 text-emerald-300";
  if (s === "pending") return "bg-amber-500/15 text-amber-300";
  return "bg-slate-500/15 text-slate-400";
};

export function ShipPortalDashboard() {
  const [activeTab, setActiveTab] = useState("smart-inbox");
  const [priorityFilter, setPriorityFilter] = useState<PriorityBand>("All");
  const [expandedInbox, setExpandedInbox] = useState<string | null>("INB-2026-0946");
  const [showFullDashboard, setShowFullDashboard] = useState(false);

  const filteredInbox = priorityFilter === "All"
    ? SHIP_INBOX
    : SHIP_INBOX.filter(i => i.band === priorityFilter);

  return (
    <section className="px-4 lg:px-6 py-8">
      <div className="max-w-[1400px] mx-auto">
        <SectionHeading
          kicker="§16.8.6.4 · Portal #4 — SHIP (Shipping Line)"
          title="SHIP Dashboard — Live Preview"
          subtitle="The default post-login landing surface for an authenticated Shipping Line (Maersk Line Egypt, GTID SGTX-EG-26-ML1A-0003, KYB Tier 4). Web-First device priority."
        />

        <div className="mt-4 mb-6 flex flex-wrap items-center gap-3">
          <button
            onClick={() => { setShowFullDashboard(!showFullDashboard); if (!showFullDashboard) { void fireShipQuickAction("dashboard", "Open Interactive Dashboard"); } }}
            className="flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white rounded-full transition-all hover:shadow-lg hover:shadow-blue-500/30"
            style={{ background: 'linear-gradient(135deg, #2563eb, #06b6d4)' }}
          >
            {showFullDashboard ? <><X className="w-3.5 h-3.5" /> Collapse Full Dashboard</> : <><Zap className="w-3.5 h-3.5" /> Open Interactive Dashboard</>}
          </button>
          <span className="text-[10px] text-slate-500">
            SHIP-specific: Booking Requests (contract-rate auto), eBL Management (CargoX webhook), Vessel Schedule, Freight Invoices, Contract Rate Manager.
          </span>
        </div>

        <AnimatePresence>
          {showFullDashboard && (
            <motion.div
              key="ship-dashboard"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.4 }}
              className="overflow-hidden"
            >
              <ShipPortalFrame
                activeTab={activeTab}
                setActiveTab={setActiveTab}
                priorityFilter={priorityFilter}
                setPriorityFilter={setPriorityFilter}
                filteredInbox={filteredInbox}
                expandedInbox={expandedInbox}
                setExpandedInbox={setExpandedInbox}
              />
            </motion.div>
          )}
        </AnimatePresence>

        {!showFullDashboard && (
          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {SHIP_PORTAL_FEATURES.map((f, i) => (
              <motion.div
                key={f.name}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.03 }}
                className="p-3 rounded-lg border border-[rgba(37,99,235,0.1)] bg-[rgba(15,23,42,0.5)]"
              >
                <div className="flex items-center justify-between mb-1">
                  <h4 className="text-[11px] font-semibold text-white">{f.name}</h4>
                  <span className="text-[10px] font-mono text-slate-500">{f.section}</span>
                </div>
                <p className="text-[10px] text-slate-400 leading-relaxed">{f.desc}</p>
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// PORTAL FRAME
// ═══════════════════════════════════════════════════════════════════════════════
function ShipPortalFrame({
  activeTab, setActiveTab, priorityFilter, setPriorityFilter,
  filteredInbox, expandedInbox, setExpandedInbox,
}: any) {
  return (
    <div className="rounded-2xl border border-[rgba(37,99,235,0.2)] bg-[rgba(2,6,23,0.9)] backdrop-blur-xl overflow-hidden shadow-2xl">
      {/* ── Global Header ─────────────────────────────────────────────── */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-[rgba(37,99,235,0.15)] bg-[rgba(2,6,23,0.95)]">
        <div className="flex items-center gap-3">
          <div className="w-7 h-7 flex items-center justify-center font-bold text-white text-xs rounded-md"
            style={{ background: 'linear-gradient(135deg, #2563eb, #06b6d4)', clipPath: 'polygon(50% 0%, 93% 25%, 93% 75%, 50% 100%, 7% 75%, 7% 25%)' }}>
            S
          </div>
          <span className="text-xs font-bold text-white">SGTX</span>
        </div>

        <div className="hidden md:flex flex-1 max-w-md mx-4 relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-500" />
          <input
            placeholder="Search USTN, GTID, Voyage, B/L, Container, Loom hash…"
            className="w-full pl-8 pr-3 py-1.5 text-[11px] text-slate-200 bg-[rgba(15,23,42,0.6)] border border-[rgba(37,99,235,0.12)] rounded-lg focus:outline-none focus:border-blue-400/40"
            aria-label="Universal search"
          />
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[9px] px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-300 font-mono">SHIP</span>
          <button className="relative p-1.5 text-slate-300 hover:text-white rounded-lg hover:bg-[rgba(37,99,235,0.08)]" aria-label="Notifications">
            <Bell className="w-4 h-4" />
            <span className="absolute -top-0.5 -right-0.5 w-4 h-4 text-[10px] font-bold text-white bg-red-500 rounded-full flex items-center justify-center">7</span>
          </button>
          <div className="w-7 h-7 rounded-full bg-gradient-to-br from-blue-500 to-cyan-500 flex items-center justify-center text-[10px] font-bold text-white">
            {SHIP_TENANT.avatarInitials}
          </div>
        </div>
      </div>

      {/* ── Body: Sidebar + Main ───────────────────────────────────────── */}
      <div className="flex">
        {/* Sidebar */}
        <aside className="hidden md:flex flex-col w-52 lg:w-56 border-r border-[rgba(37,99,235,0.12)] bg-[rgba(2,6,23,0.6)] p-2 gap-0.5 max-h-[1800px] overflow-y-auto">
          <p className="text-[10px] text-slate-500 uppercase tracking-wider px-2 py-1.5 font-semibold">Common Tabs</p>
          {SIDEBAR_ITEMS.map((item: any) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                onClick={() => setActiveTab(item.label.toLowerCase().replace(/\s/g, "-"))}
                className={`flex items-center gap-2 px-2.5 py-1.5 text-[11px] rounded-lg transition-all text-left border ${
                  activeTab === item.label.toLowerCase().replace(/\s/g, "-")
                    ? "bg-blue-500/15 text-blue-200 border-blue-400/30"
                    : "text-slate-300 hover:bg-[rgba(37,99,235,0.06)] hover:text-white border-transparent"
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="flex-1 truncate">{item.label}</span>
                {item.badge > 0 && (
                  <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-red-500/20 text-red-300 font-bold">{item.badge}</span>
                )}
              </button>
            );
          })}
          <p className="text-[10px] text-slate-500 uppercase tracking-wider px-2 py-1.5 font-semibold mt-2">SHIP Role</p>
          {SHIP_SIDEBAR_ROLE.map((item: any) => {
            const Icon = item.icon;
            return (
              <button key={item.label} className="flex items-center gap-2 px-2.5 py-1.5 text-[11px] rounded-lg text-slate-300 hover:bg-[rgba(37,99,235,0.06)] hover:text-white transition-all text-left border border-transparent">
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="flex-1 truncate">{item.label}</span>
              </button>
            );
          })}

          {/* Tenant card */}
          <div className="mt-auto p-2 rounded-lg bg-[rgba(15,23,42,0.6)] border border-[rgba(37,99,235,0.1)]">
            <p className="text-[9px] text-slate-400 truncate">{SHIP_TENANT.name}</p>
            <p className="text-[10px] font-mono text-blue-300 truncate">{SHIP_TENANT.gtid}</p>
            <div className="flex items-center gap-1 mt-1 flex-wrap">
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-mono">T{SHIP_TENANT.kybTier}</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-300 font-mono">{SHIP_TENANT.role}</span>
            </div>
            <div className="flex items-center gap-1 mt-1 text-[10px] text-slate-500">
              <span>Vessels {SHIP_TENANT.vessels}</span>
              <span>·</span>
              <span>Voyages {SHIP_TENANT.activeVoyages}</span>
            </div>
          </div>
        </aside>

        {/* Main content */}
        <div className="flex-1 p-3 lg:p-4 space-y-4 max-w-full overflow-x-hidden">
          <ShipWelcomeBar />

          {/* SHIP POLISH: Quick Actions + World Map + Health Badge (§16.8.6.4) */}
          <ShipQuickActionsStrip />
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
            <ShipVesselWorldMap />
            <ShipPortCongestionHeatmap />
            <ShipLineHealthBadge />
          </div>

          {/* ADD-ONS: Vessel Tracker + eBL Flow + Port Congestion */}
          <VesselVoyageTracker />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <EBLLifecycleFlow />
            <PortCongestionBerth />
          </div>

          {/* Summary cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {SHIP_SUMMARY_CARDS.map((c) => {
              const Icon = c.icon;
              const TrendIcon = c.trend === "up" ? TrendingUp : c.trend === "down" ? TrendingDown : Minus;
              return (
                <div key={c.label} className="p-2.5 rounded-lg border border-[rgba(37,99,235,0.1)] bg-[rgba(15,23,42,0.6)]">
                  <div className="flex items-center justify-between mb-1">
                    <Icon className={`w-3.5 h-3.5 ${c.color}`} />
                    <TrendIcon className={`w-3 h-3 ${c.trend === "up" ? "text-emerald-400" : c.trend === "down" ? "text-emerald-400" : "text-slate-500"}`} />
                  </div>
                  <div className="text-lg font-bold text-white">{c.value}</div>
                  <div className="text-[9px] text-slate-400">{c.label}</div>
                  <div className={`text-[10px] ${c.trend === "up" ? "text-emerald-400" : c.trend === "down" ? "text-emerald-400" : "text-slate-500"}`}>{c.delta}</div>
                </div>
              );
            })}
          </div>

          {/* Quick actions */}
          <div>
            <h3 className="text-[11px] font-semibold text-slate-300 mb-2 flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-blue-400" /> Quick Actions (SHIP role aware, max 8)
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {SHIP_QUICK_ACTIONS.map((a) => {
                const Icon = a.icon;
                return (
                  <button key={a.key} onClick={() => fireShipQuickAction(a.key, a.label)} className="p-2.5 rounded-lg border border-[rgba(37,99,235,0.1)] bg-[rgba(15,23,42,0.5)] hover:border-[rgba(37,99,235,0.3)] hover:bg-[rgba(30,41,59,0.6)] transition-all text-left group">
                    <div className="flex items-center justify-between mb-1">
                      <Icon className="w-4 h-4 text-blue-300 group-hover:scale-110 transition-transform" />
                      {a.oneClick && (
                        <span className="text-[7px] px-1 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-bold">1-CLICK</span>
                      )}
                    </div>
                    <p className="text-[10px] font-semibold text-white leading-tight">{a.label}</p>
                    <p className="text-[10px] text-slate-500 mt-0.5">{a.specRef}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Smart Inbox (SHIP-specific) */}
          <ShipSmartInbox
            filteredInbox={filteredInbox}
            priorityFilter={priorityFilter}
            setPriorityFilter={setPriorityFilter}
            expandedInbox={expandedInbox}
            setExpandedInbox={setExpandedInbox}
          />

          {/* Booking Requests (contract-rate auto-applied) */}
          <BookingRequestsPanel />

          {/* Two-column: eBL Management + Vessel Schedule */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <EblManagementCard />
            <VesselScheduleCard />
          </div>

          {/* B/L Lifecycle Stepper (Draft → Issued → Surrendered → Released) */}
          <ShipBLLifecycleStepper />

          {/* Active Shipments table */}
          <ShipActiveShipmentsTable />

          {/* Two-column: Freight Invoices + Contract Rates */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <FreightInvoicesCard />
            <ContractRatesCard />
          </div>

          {/* Two-column: Health Score + Performance */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <ShipHealthScoreCard />
            <ShipPerformanceCard />
          </div>

          {/* Two-column: Integrations + Activity */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <ShipIntegrationsCard />
            <ShipActivityFeed />
          </div>

          {/* Governor Decisions */}
          <ShipDecisionsPanel />
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// SHIP POLISH — Quick Actions + World Map + Heatmap + Health + B/L Stepper (§16.8.6.4)
// ═══════════════════════════════════════════════════════════════════════════════
// AUDIT-FIX — each quick action now produces a REAL outcome: a demo session
// is ensured ("ship" portal), then a live authenticated GET hits
// /api/sgtx/dashboard and the toast reports the true HTTP result + row count.
// new-booking / booking-requests (primary actions of each strip) open the
// full portal workspace at /portal.
const SHIP_PRIMARY_ACTIONS = new Set(["new-booking", "booking-requests", "dashboard"]);
async function fireShipQuickAction(key: string, label: string) {
  await firePortalQuickAction({
    portalId: "ship",
    label,
    primary: SHIP_PRIMARY_ACTIONS.has(key),
  });
}

function ShipQuickActionsStrip() {
  const actions = [
    { key: "new-booking", label: "New Booking", icon: Plus, spec: "§16.8.6.4 · contract rate", glow: "rgba(37,99,235,0.5)" },
    { key: "issue-bl", label: "Issue B/L", icon: FileSignature, spec: "§16.8.6.4 · CargoX Ed25519", glow: "rgba(16,185,129,0.45)" },
    { key: "verify-vgm", label: "Verify VGM", icon: Scale, spec: "§12 · SOLAS M1/M2", glow: "rgba(251,191,36,0.45)" },
    { key: "track-vessel", label: "Track Vessel", icon: Navigation, spec: "§16.8.6.4 · AIS live", glow: "rgba(56,189,248,0.45)" },
  ];
  return (
    <motion.div
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="grid grid-cols-2 lg:grid-cols-4 gap-2"
    >
      {actions.map((a, i) => {
        const Icon = a.icon;
        return (
          <motion.button
            key={a.key}
            whileHover={{ scale: 1.03, boxShadow: `0 10px 24px -10px ${a.glow}` }}
            whileTap={{ scale: 0.98 }}
            transition={{ delay: i * 0.05 }}
            onClick={() => fireShipQuickAction(a.key, a.label)}
            className="p-2.5 rounded-xl border border-[rgba(37,99,235,0.18)] bg-[rgba(2,6,23,0.6)] flex items-center gap-2.5 text-left"
          >
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500/20 to-cyan-500/15 border border-blue-400/20 flex items-center justify-center shrink-0">
              <Icon className="w-4 h-4 text-blue-300" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-white">{a.label}</p>
              <p className="text-[9px] text-slate-500 truncate">{a.spec}</p>
            </div>
          </motion.button>
        );
      })}
    </motion.div>
  );
}

function ShipVesselWorldMap() {
  return (
    <motion.div
      whileHover={{ scale: 1.01, boxShadow: "0 12px 28px -14px rgba(37,99,235,0.5)" }}
      className="p-3 rounded-xl border border-[rgba(37,99,235,0.16)] bg-[rgba(15,23,42,0.6)]"
    >
      <h3 className="text-[11px] font-semibold text-slate-200 mb-2 flex items-center gap-1.5">
        <Globe className="w-3.5 h-3.5 text-blue-400" /> Vessel Tracker
        <span className="text-[9px] text-slate-500 font-normal ml-auto">§16.8.6.4 · global fleet</span>
      </h3>
      <div className="rounded-lg border border-white/[0.06] bg-gradient-to-br from-blue-950/30 to-slate-950/40 p-1.5 mb-2">
        <svg viewBox="0 0 360 180" className="w-full h-auto" preserveAspectRatio="xMidYMid meet" role="img" aria-label="World map with vessel positions">
          {/* Simplified continents (abstract blobs) */}
          <g fill="rgba(96,165,250,0.08)" stroke="rgba(96,165,250,0.18)" strokeWidth="0.5">
            {/* Americas */}
            <path d="M30,40 Q60,30 75,60 L80,100 Q70,140 55,150 L40,140 Q25,90 30,40 Z" />
            {/* Europe + Africa */}
            <path d="M180,40 Q210,35 225,55 L230,80 Q220,120 210,140 L195,150 Q175,110 180,40 Z" />
            {/* Asia */}
            <path d="M225,40 Q280,30 320,55 L330,80 Q300,110 285,115 L260,100 Q230,70 225,40 Z" />
            {/* Oceania */}
            <path d="M285,120 Q310,115 320,135 L305,150 Q290,145 285,120 Z" />
          </g>
          {/* Grid lines (lat/lon) */}
          {[45, 90, 135].map((x) => (
            <line key={`lon${x}`} x1={x} y1="0" x2={x} y2="180" stroke="rgba(96,165,250,0.06)" strokeWidth="0.3" />
          ))}
          {[45, 90, 135].map((y) => (
            <line key={`lat${y}`} x1="0" y1={y} x2="360" y2={y} stroke="rgba(96,165,250,0.06)" strokeWidth="0.3" />
          ))}
          {/* Ports */}
          {WORLD_PORTS.map((p) => (
            <g key={p.name}>
              <circle cx={p.x} cy={p.y} r="2" fill={p.color} />
              <circle cx={p.x} cy={p.y} r="3.5" fill="none" stroke={p.color} strokeWidth="0.5" opacity="0.5" />
              <text x={p.x + 4} y={p.y + 1.5} fontSize="3.5" fill={p.color} opacity="0.85">{p.name}</text>
            </g>
          ))}
          {/* Vessels (pulsing) */}
          {WORLD_VESSELS.map((v, i) => {
            const color = VESSEL_DOT_COLOR[v.status] || "#94a3b8";
            return (
              <g key={i}>
                <motion.circle cx={v.x} cy={v.y} r="1.8" fill={color}
                  animate={{ scale: [1, 1.4, 1] }} transition={{ duration: 1.8, repeat: Infinity, delay: i * 0.3 }}
                />
                <motion.circle cx={v.x} cy={v.y} r="1.8" fill="none" stroke={color} strokeWidth="0.4"
                  animate={{ r: [1.8, 5], opacity: [0.7, 0] }} transition={{ duration: 2, repeat: Infinity, delay: i * 0.3 }}
                />
              </g>
            );
          })}
          {/* Legend */}
          <text x="4" y="170" fontSize="4" fill="rgba(148,163,184,0.5)">● Ports   ● Vessels (pulsing)</text>
        </svg>
      </div>
      <div className="flex items-center gap-2 text-[9px] text-slate-400 flex-wrap">
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-cyan-400" /> Scheduled</span>
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-blue-400" /> In Transit</span>
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-400" /> Arrived</span>
        <span className="ml-auto text-slate-500 font-mono">{WORLD_VESSELS.length} active</span>
      </div>
    </motion.div>
  );
}

function ShipPortCongestionHeatmap() {
  return (
    <motion.div
      whileHover={{ scale: 1.01, boxShadow: "0 12px 28px -14px rgba(251,191,36,0.45)" }}
      className="p-3 rounded-xl border border-[rgba(37,99,235,0.16)] bg-[rgba(15,23,42,0.6)]"
    >
      <h3 className="text-[11px] font-semibold text-slate-200 mb-2 flex items-center gap-1.5">
        <Flame className="w-3.5 h-3.5 text-amber-400" /> Port Congestion
        <span className="text-[9px] text-slate-500 font-normal ml-auto">§16.8.6.4 · 7-day heatmap</span>
      </h3>
      <div className="space-y-1">
        {PORT_HEATMAP.map((row) => (
          <div key={row.port} className="flex items-center gap-1.5">
            <span className="text-[9px] text-slate-300 w-16 truncate shrink-0">{row.port}</span>
            <div className="flex items-center gap-0.5 flex-1">
              {row.cells.map((v, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, scale: 0.6 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: i * 0.04 }}
                  whileHover={{ scale: 1.15 }}
                  className="h-3.5 flex-1 rounded-sm"
                  style={{ background: heatColor(v) }}
                  title={`${row.port} day ${i + 1}: ${v} vessels waiting`}
                />
              ))}
            </div>
            <span className="text-[9px] font-mono text-slate-400 w-8 text-right shrink-0">{row.avg.toFixed(1)}</span>
          </div>
        ))}
      </div>
      <div className="flex items-center gap-2 text-[8px] text-slate-500 mt-1.5">
        <span>Low</span>
        <div className="flex items-center gap-0.5">
          {[2, 4, 6, 8].map((v) => (
            <span key={v} className="w-3 h-2 rounded-sm" style={{ background: heatColor(v) }} />
          ))}
        </div>
        <span>High</span>
        <span className="ml-auto font-mono">vessels waiting (7d avg)</span>
      </div>
    </motion.div>
  );
}

function ShipLineHealthBadge() {
  const score = SHIP_HEALTH_SCORE.total;
  const tier = score >= 90 ? "HEALTHY" : score >= 75 ? "STABLE" : "DEGRADED";
  const color = score >= 90 ? "#34d399" : score >= 75 ? "#fbbf24" : "#f87171";
  const circumference = 2 * Math.PI * 26;
  const offset = circumference - (score / 100) * circumference;
  return (
    <motion.div
      whileHover={{ scale: 1.01, boxShadow: `0 12px 28px -14px ${color}66` }}
      className="p-3 rounded-xl border border-[rgba(37,99,235,0.16)] bg-gradient-to-br from-blue-950/20 to-transparent"
    >
      <h3 className="text-[11px] font-semibold text-slate-200 mb-2 flex items-center gap-1.5">
        <ShieldCheck className="w-3.5 h-3.5 text-blue-400" /> Shipping Line Health
        <span className="text-[9px] text-slate-500 font-normal ml-auto">§16.13.8</span>
      </h3>
      <div className="flex items-center gap-3">
        <div className="relative w-14 h-14 shrink-0">
          <svg width="56" height="56" viewBox="0 0 56 56" className="-rotate-90">
            <circle cx="28" cy="28" r="26" fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="5" />
            <motion.circle cx="28" cy="28" r="26" fill="none" stroke={color} strokeWidth="5" strokeLinecap="round"
              initial={{ strokeDashoffset: circumference }} animate={{ strokeDashoffset: offset }}
              transition={{ duration: 1.2, delay: 0.3 }} style={{ strokeDasharray: circumference }} />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-sm font-bold" style={{ color }}>{score}</span>
            <span className="text-[7px] text-slate-500 uppercase">/100</span>
          </div>
        </div>
        <div className="min-w-0 text-[10px] space-y-0.5">
          <span className="inline-block px-1.5 py-0.5 rounded-md text-[9px] font-bold border" style={{ color, borderColor: `${color}40`, background: `${color}15` }}>{tier}</span>
          <p className="text-slate-300">Top 12% corridor</p>
          <p className="text-slate-400">96.8% on-time dep</p>
        </div>
      </div>
    </motion.div>
  );
}

function ShipBLLifecycleStepper() {
  const { bl, currentStage } = DEMO_BL_LIFECYCLE;
  return (
    <motion.div
      whileHover={{ scale: 1.005, boxShadow: "0 10px 24px -14px rgba(34,211,238,0.45)" }}
      className="p-3.5 rounded-xl border border-[rgba(34,211,238,0.18)] bg-[rgba(15,23,42,0.6)]"
    >
      <h3 className="text-[11px] font-semibold text-slate-200 mb-3 flex items-center gap-1.5">
        <FileText className="w-3.5 h-3.5 text-cyan-400" /> B/L Lifecycle
        <span className="text-[8px] font-mono text-cyan-300 ml-1">{bl}</span>
        <span className="text-[9px] text-slate-500 font-normal ml-auto">§16.8.6.4 · Draft → Issued → Surrendered → Released</span>
      </h3>
      <div className="flex items-center">
        {BL_STAGES.map((stage, i) => {
          const color = BL_STAGE_COLOR[i];
          const isComplete = i < currentStage;
          const isCurrent = i === currentStage;
          const Icon = i === 0 ? FileText : i === 1 ? FileSignature : i === 2 ? Anchor : Check;
          return (
            <div key={stage} className="flex items-center flex-1 last:flex-none">
              <div className="flex flex-col items-center gap-1">
                <motion.div
                  initial={{ scale: 0.7, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: i * 0.12 }}
                  whileHover={{ scale: 1.1 }}
                  className="w-9 h-9 rounded-full flex items-center justify-center border"
                  style={{
                    background: isComplete || isCurrent ? `${color}20` : "rgba(255,255,255,0.02)",
                    borderColor: isComplete || isCurrent ? `${color}50` : "rgba(255,255,255,0.08)",
                    boxShadow: isCurrent ? `0 0 12px ${color}66` : "none",
                  }}
                >
                  <Icon className="w-4 h-4" style={{ color: isComplete || isCurrent ? color : "#64748b" }} />
                </motion.div>
                <span className="text-[9px] font-semibold" style={{ color: isComplete || isCurrent ? color : "#64748b" }}>{stage}</span>
                {isCurrent && <span className="text-[8px] font-mono text-slate-500">current</span>}
              </div>
              {i < BL_STAGES.length - 1 && (
                <div className="flex-1 h-0.5 rounded-full mx-2 overflow-hidden bg-white/5">
                  <motion.div
                    className="h-full rounded-full"
                    style={{ background: color }}
                    initial={{ width: 0 }}
                    animate={{ width: isComplete ? "100%" : isCurrent ? "50%" : "0%" }}
                    transition={{ delay: i * 0.12 + 0.2, duration: 0.5 }}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div className="mt-2 pt-2 border-t border-white/[0.06] flex items-center justify-between text-[9px]">
        <span className="text-slate-500 font-mono">Buyer: Mediterra Foods · Genoa</span>
        <button
          onClick={() => fireShipQuickAction("issue-bl", "Release B/L")}
          className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25 transition-all"
        >
          Release B/L →
        </button>
      </div>
    </motion.div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// WELCOME BAR + HEALTH GAUGE
// ═══════════════════════════════════════════════════════════════════════════════
function ShipWelcomeBar() {
  const health = SHIP_HEALTH_SCORE.total;
  const circumference = 2 * Math.PI * 28;
  const offset = circumference - (health / 100) * circumference;
  const healthColor = health >= 80 ? "#10b981" : health >= 60 ? "#f59e0b" : "#ef4444";

  return (
    <div className="p-4 rounded-xl border border-[rgba(37,99,235,0.15)] bg-gradient-to-r from-blue-950/30 to-cyan-950/20 flex items-center gap-4 flex-wrap">
      <div className="flex-1 min-w-0">
        <p className="text-[10px] text-slate-400">Welcome back,</p>
        <h3 className="text-sm font-bold text-white truncate">{SHIP_TENANT.name}</h3>
        <div className="flex items-center gap-2 mt-1 flex-wrap">
          <span className="text-[9px] font-mono text-blue-300">{SHIP_TENANT.gtid}</span>
          <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-mono">KYB T{SHIP_TENANT.kybTier}</span>
          <span className="text-[9px] px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-300 font-mono">{SHIP_TENANT.role}</span>
          <span className="text-[9px] px-1.5 py-0.5 rounded bg-purple-500/15 text-purple-300 font-mono">Trust {SHIP_TENANT.trustScore}</span>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <div className="relative w-20 h-20">
          <svg className="w-20 h-20 -rotate-90" viewBox="0 0 64 64">
            <circle cx="32" cy="32" r="28" fill="none" stroke="rgba(37,99,235,0.1)" strokeWidth="6" />
            <circle cx="32" cy="32" r="28" fill="none" stroke={healthColor} strokeWidth="6" strokeLinecap="round" strokeDasharray={circumference} strokeDashoffset={offset} style={{ transition: "stroke-dashoffset 1s ease" }} />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-lg font-bold text-white">{health}</span>
            <span className="text-[10px] text-slate-500">HEALTH</span>
          </div>
        </div>
        <div className="hidden sm:block">
          <p className="text-[10px] font-semibold text-slate-300">Trade Health Score</p>
          <p className="text-[9px] text-slate-500">SHIP composite (0–100)</p>
          <p className="text-[9px] text-emerald-400 mt-1">● Excellent</p>
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// SMART INBOX (SHIP-specific)
// ═══════════════════════════════════════════════════════════════════════════════
function ShipSmartInbox({ filteredInbox, priorityFilter, setPriorityFilter, expandedInbox, setExpandedInbox }: any) {
  return (
    <div>
      <div className="flex items-center justify-between mb-2 flex-wrap gap-2">
        <h3 className="text-[11px] font-semibold text-slate-300 flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 bg-blue-400 rounded-full animate-pulse" />
          Smart Inbox — SHIP-Specific Items
          <span className="text-[9px] text-slate-500 font-normal">(§2.5.1 · 4-part: WHAT / WHY / DEADLINE / ACTION)</span>
        </h3>
        <div className="flex items-center gap-1">
          {(["All", "High", "Medium", "Low"] as PriorityBand[]).map(b => (
            <button key={b} onClick={() => setPriorityFilter(b)} className={`px-2 py-0.5 text-[9px] font-medium rounded-full border transition-all ${priorityFilter === b ? "bg-blue-500/20 border-blue-400/40 text-blue-200" : "bg-[rgba(15,23,42,0.5)] border-[rgba(37,99,235,0.1)] text-slate-400 hover:text-slate-200"}`}>
              {b}
              <span className="ml-0.5 text-[10px] text-slate-500">{b === "All" ? SHIP_INBOX.length : SHIP_INBOX.filter(i => i.band === b).length}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="space-y-1.5 max-h-[600px] overflow-y-auto pr-1">
        {filteredInbox.map((item: any, i: number) => {
          const Icon = item.icon;
          const expanded = expandedInbox === item.id;
          return (
            <motion.div key={item.id} layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.02 }} className={`rounded-lg border ${bandColor(item.band)} overflow-hidden`}>
              <button onClick={() => setExpandedInbox(expanded ? null : item.id)} className="w-full flex items-start gap-2 p-2.5 text-left hover:bg-[rgba(37,99,235,0.04)] transition-colors">
                <div className="w-7 h-7 rounded-md bg-[rgba(37,99,235,0.1)] flex items-center justify-center shrink-0">
                  <Icon className="w-3.5 h-3.5 text-blue-300" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="text-[11px] font-semibold text-white truncate">{item.what}</span>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ml-auto shrink-0 ${item.band === "High" ? "bg-red-500/15 text-red-300" : item.band === "Medium" ? "bg-amber-500/15 text-amber-300" : "bg-slate-500/15 text-slate-300"}`}>{item.priority}</span>
                  </div>
                  <p className="text-[9px] text-slate-500 font-mono">{item.category} · {item.id}</p>
                </div>
                <ChevronDown className={`w-3.5 h-3.5 text-slate-500 shrink-0 transition-transform ${expanded ? "rotate-180" : ""}`} />
              </button>
              <AnimatePresence>
                {expanded && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }} className="overflow-hidden border-t border-[rgba(37,99,235,0.06)]">
                    <div className="p-2.5 grid grid-cols-1 sm:grid-cols-4 gap-2 text-[10px]">
                      <div><p className="text-[10px] text-slate-500 uppercase tracking-wider font-bold mb-0.5">WHAT</p><p className="text-slate-200 leading-relaxed">{item.what}</p></div>
                      <div><p className="text-[10px] text-slate-500 uppercase tracking-wider font-bold mb-0.5">WHY</p><p className="text-slate-400 leading-relaxed">{item.why}</p></div>
                      <div><p className="text-[10px] text-slate-500 uppercase tracking-wider font-bold mb-0.5">DEADLINE</p><p className="text-amber-300 leading-relaxed font-mono">{item.deadline}</p>{item.ustn && <p className="text-[9px] text-blue-300 font-mono mt-1">{item.ustn}</p>}</div>
                      <div className="flex flex-col gap-1">
                        <p className="text-[10px] text-slate-500 uppercase tracking-wider font-bold mb-0.5">ACTION</p>
                        <button className="flex items-center gap-1 px-2 py-1 text-[10px] font-semibold text-white rounded-md bg-gradient-to-r from-blue-500 to-cyan-500 hover:shadow-lg hover:shadow-blue-500/30 transition-all">{item.action} <ChevronRight className="w-3 h-3" /></button>
                        <div className="flex gap-1 mt-0.5">
                          <button className="text-[10px] px-1.5 py-0.5 rounded bg-slate-500/10 text-slate-400 hover:text-slate-200">Snooze 2h</button>
                          <button className="text-[10px] px-1.5 py-0.5 rounded bg-slate-500/10 text-slate-400 hover:text-slate-200">Dismiss</button>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// BOOKING REQUESTS (contract-rate auto-applied)
// ═══════════════════════════════════════════════════════════════════════════════
function BookingRequestsPanel() {
  return (
    <div>
      <h3 className="text-[11px] font-semibold text-slate-300 mb-2 flex items-center gap-1.5">
        <Inbox className="w-3.5 h-3.5 text-blue-400" /> Booking Requests — Contract Rate Auto-Applied
        <span className="text-[9px] text-slate-500 font-normal">(§16.8.6.4 · no manual rate lookup)</span>
      </h3>
      <div className="space-y-2">
        {SHIP_BOOKING_REQUESTS.map((r, i) => (
          <motion.div key={r.id} initial={{ opacity: 0, y: 10 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.05 }} className="p-3 rounded-lg border border-[rgba(37,99,235,0.12)] bg-[rgba(15,23,42,0.5)]">
            <div className="flex items-start justify-between gap-2 mb-2 flex-wrap">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[10px] font-mono text-slate-500">{r.id}</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-blue-500/15 text-blue-300 font-bold border border-blue-500/20">{r.rateType.toUpperCase()}</span>
                  <span className="text-[11px] font-semibold text-white">{r.seller}</span>
                  <span className="text-[9px] text-slate-500">via {r.lsp}</span>
                </div>
                <p className="text-[10px] text-slate-400 mt-0.5">{r.route} · {r.equipment} × {r.containerCount}</p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button className="px-2.5 py-1 text-[10px] font-semibold text-white rounded-md bg-emerald-500/20 border border-emerald-400/30 text-emerald-200 hover:bg-emerald-500/30 transition-all">Confirm Booking</button>
                <button className="px-2.5 py-1 text-[10px] font-semibold text-white rounded-md bg-rose-500/20 border border-rose-400/30 text-rose-200 hover:bg-rose-500/30 transition-all">Decline</button>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px]">
              <div><p className="text-[10px] text-slate-500 uppercase tracking-wider">Voyage</p><p className="text-blue-300 font-mono">{r.voyage}</p></div>
              <div><p className="text-[10px] text-slate-500 uppercase tracking-wider">ETD</p><p className="text-slate-300">{r.etd}</p></div>
              <div><p className="text-[10px] text-slate-500 uppercase tracking-wider">Contract Rate</p><p className="text-emerald-300 font-mono">{r.contractRate}</p></div>
              <div><p className="text-[10px] text-slate-500 uppercase tracking-wider">Spot Rate</p><p className="text-slate-400 line-through">{r.marketRate}</p></div>
            </div>
            <div className="flex items-center justify-between mt-2 pt-2 border-t border-[rgba(37,99,235,0.06)] text-[9px] text-slate-500">
              <span>Received {r.receivedAt}</span>
              <span className="text-amber-400 font-mono">⏱ Expires in {r.expires}</span>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// eBL MANAGEMENT (CargoX webhook) + VESSEL SCHEDULE
// ═══════════════════════════════════════════════════════════════════════════════
function EblManagementCard() {
  return (
    <div className="p-3.5 rounded-xl border border-[rgba(37,99,235,0.12)] bg-[rgba(15,23,42,0.6)]">
      <h3 className="text-[11px] font-semibold text-slate-200 mb-3 flex items-center gap-1.5">
        <FileSignature className="w-3.5 h-3.5 text-blue-400" /> eBL Management
        <span className="text-[9px] text-slate-500 font-normal ml-1">(CargoX webhook · Ed25519)</span>
      </h3>
      <div className="space-y-1.5">
        {EBL_RECORDS.map((e) => (
          <div key={e.id} className="p-2 rounded-lg bg-[rgba(255,255,255,0.02)] border border-[rgba(37,99,235,0.06)]">
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center gap-2">
                <span className="text-[9px] font-mono text-slate-500">{e.id}</span>
                <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${eblStatusColor(e.status)}`}>{e.status}</span>
              </div>
              <span className="text-[10px] text-slate-500">{e.timestamp}</span>
            </div>
            <p className="text-[9px] font-mono text-blue-300">{e.bl} · {e.ustn}</p>
            <div className="flex items-center gap-2 text-[9px] text-slate-400 mt-0.5">
              <span>Buyer: {e.buyer}</span>
              {e.webhookStatus === "delivered" && <span className="text-emerald-400">✓ Webhook delivered</span>}
              {e.cargoX === "verified" && <span className="text-emerald-400">✓ CargoX verified</span>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function VesselScheduleCard() {
  return (
    <motion.div
      whileHover={{ scale: 1.005, boxShadow: "0 10px 24px -14px rgba(37,99,235,0.4)" }}
      className="p-3.5 rounded-xl border border-[rgba(37,99,235,0.12)] bg-[rgba(15,23,42,0.6)]"
    >
      <h3 className="text-[11px] font-semibold text-slate-200 mb-3 flex items-center gap-1.5">
        <Calendar className="w-3.5 h-3.5 text-blue-400" /> Vessel Schedule
        <span className="text-[9px] text-slate-500 font-normal ml-1">(§16.8.6.4 · ETD/ETA badges + progress)</span>
      </h3>
      <div className="space-y-1.5">
        {VESSEL_SCHEDULE.map((v, i) => {
          const badge = SCHEDULE_BADGE[v.status] || SCHEDULE_BADGE.scheduled;
          const progress = SCHEDULE_PROGRESS[v.status] ?? 0;
          const capPct = parseInt(v.capacity);
          const capColor = capPct >= 90 ? "#ef4444" : capPct >= 75 ? "#fbbf24" : "#10b981";
          return (
            <motion.div
              key={v.voyage}
              initial={{ opacity: 0, x: -6 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.05 }}
              className="p-2 rounded-lg bg-[rgba(255,255,255,0.02)] border border-[rgba(37,99,235,0.06)]"
            >
              <div className="flex items-center justify-between mb-1.5">
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold text-white truncate">{v.vessel}</p>
                  <p className="text-[10px] font-mono text-blue-300 truncate">{v.voyage} · {v.route}</p>
                </div>
                <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-medium border ${badge.cls}`}>{badge.label}</span>
              </div>
              {/* ETD / ETA badges */}
              <div className="flex items-center gap-1.5 mb-1.5">
                <span className="text-[9px] px-1.5 py-0.5 rounded-md bg-amber-500/10 text-amber-300 border border-amber-500/20 font-mono">ETD {v.etd.split(" ")[0]}</span>
                <span className="text-slate-500">→</span>
                <span className="text-[9px] px-1.5 py-0.5 rounded-md bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 font-mono">ETA {v.eta.split(" ")[0]}</span>
                <span className="ml-auto text-[9px] text-slate-500 font-mono">{v.containers} ctr · {v.reefer} reefer</span>
              </div>
              {/* Voyage progress bar */}
              <div className="flex items-center gap-2 mb-1">
                <div className="flex-1 h-1 rounded-full bg-slate-700/50 overflow-hidden">
                  <motion.div
                    className="h-full rounded-full"
                    style={{ background: `linear-gradient(to right, #34d399, #38bdf8 ${progress}%, rgba(255,255,255,0.08) ${progress}%)` }}
                    initial={{ width: 0 }}
                    animate={{ width: `${progress}%` }}
                    transition={{ duration: 0.8, delay: 0.2 }}
                  />
                </div>
                <span className="text-[9px] font-mono text-slate-400 shrink-0">{progress}%</span>
              </div>
              {/* Capacity indicator */}
              <div className="flex items-center gap-2 text-[9px] text-slate-400">
                <span>Capacity</span>
                <div className="flex-1 h-1 rounded-full bg-slate-700/40 overflow-hidden">
                  <div className="h-full rounded-full" style={{ width: v.capacity, background: capColor }} />
                </div>
                <span className="font-mono shrink-0" style={{ color: capColor }}>{v.capacity}</span>
              </div>
            </motion.div>
          );
        })}
      </div>
    </motion.div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// ACTIVE SHIPMENTS TABLE (SHIP-filtered)
// ═══════════════════════════════════════════════════════════════════════════════
function ShipActiveShipmentsTable() {
  return (
    <div>
      <h3 className="text-[11px] font-semibold text-slate-300 mb-2">Active Shipments — Shared Shipments Vault (SHIP-filtered)</h3>
      <div className="overflow-x-auto max-h-72 overflow-y-auto rounded-lg border border-[rgba(37,99,235,0.1)]">
        <table className="w-full text-[10px]">
          <thead className="sticky top-0 bg-[rgba(2,6,23,0.95)] backdrop-blur">
            <tr className="text-left text-slate-400">
              <th className="px-2.5 py-1.5 font-medium">USTN</th>
              <th className="px-2.5 py-1.5 font-medium">Vessel</th>
              <th className="px-2.5 py-1.5 font-medium">Voyage</th>
              <th className="px-2.5 py-1.5 font-medium">B/L</th>
              <th className="px-2.5 py-1.5 font-medium">Container</th>
              <th className="px-2.5 py-1.5 font-medium">Milestone</th>
              <th className="px-2.5 py-1.5 font-medium">Health</th>
            </tr>
          </thead>
          <tbody>
            {SHIP_ACTIVE_SHIPMENTS.map((t) => (
              <tr key={t.ustn} className="border-t border-[rgba(37,99,235,0.06)] hover:bg-[rgba(37,99,235,0.04)] cursor-pointer">
                <td className="px-2.5 py-1.5 font-mono text-blue-300 text-[9px]">{t.ustn}</td>
                <td className="px-2.5 py-1.5 text-slate-200 text-[9px]">{t.vessel}</td>
                <td className="px-2.5 py-1.5 text-blue-300 font-mono text-[9px]">{t.voyage}</td>
                <td className="px-2.5 py-1.5 text-slate-300 font-mono text-[9px]">{t.bl}</td>
                <td className="px-2.5 py-1.5 text-slate-300 text-[9px]">{t.container}</td>
                <td className="px-2.5 py-1.5 text-amber-300 text-[9px]">{t.milestone}</td>
                <td className="px-2.5 py-1.5">
                  {t.health > 0 ? (
                    <div className="flex items-center gap-1.5">
                      <div className="w-10 h-1.5 rounded-full bg-slate-700 overflow-hidden">
                        <div className="h-full rounded-full" style={{ width: `${t.health}%`, background: t.health >= 85 ? "#10b981" : t.health >= 65 ? "#f59e0b" : "#ef4444" }} />
                      </div>
                      <span className="text-[9px] text-slate-400 font-mono">{t.health}</span>
                    </div>
                  ) : (
                    <span className="text-[9px] text-slate-600">—</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// FREIGHT INVOICES + CONTRACT RATES
// ═══════════════════════════════════════════════════════════════════════════════
function FreightInvoicesCard() {
  const statusColor = (s: string) => {
    if (s === "settled") return "bg-emerald-500/15 text-emerald-300";
    if (s === "issued") return "bg-blue-500/15 text-blue-300";
    if (s === "disputed") return "bg-rose-500/15 text-rose-300";
    return "bg-amber-500/15 text-amber-300";
  };
  return (
    <div className="p-3.5 rounded-xl border border-[rgba(37,99,235,0.12)] bg-[rgba(15,23,42,0.6)]">
      <h3 className="text-[11px] font-semibold text-slate-200 mb-3 flex items-center gap-1.5">
        <DollarSign className="w-3.5 h-3.5 text-blue-400" /> Freight Invoices
        <span className="text-[9px] text-slate-500 font-normal ml-1">(30-day net terms · ISO 20022)</span>
      </h3>
      <div className="space-y-1.5">
        {FREIGHT_INVOICES.map((inv) => (
          <div key={inv.id} className="p-2 rounded-lg bg-[rgba(255,255,255,0.02)] border border-[rgba(37,99,235,0.06)]">
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center gap-2">
                <span className="text-[9px] font-mono text-slate-500">{inv.id}</span>
                <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${statusColor(inv.status)}`}>{inv.status}</span>
              </div>
              <span className="text-[10px] font-bold text-emerald-300 font-mono">{inv.amount}</span>
            </div>
            <p className="text-[9px] text-slate-400">{inv.seller} · {inv.terms}</p>
            <p className="text-[10px] text-slate-500 mt-0.5">{inv.settledAt}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function ContractRatesCard() {
  return (
    <div className="p-3.5 rounded-xl border border-[rgba(37,99,235,0.12)] bg-[rgba(15,23,42,0.6)]">
      <h3 className="text-[11px] font-semibold text-slate-200 mb-3 flex items-center gap-1.5">
        <Scale className="w-3.5 h-3.5 text-blue-400" /> Contract Rate Manager
        <span className="text-[9px] text-slate-500 font-normal ml-1">(private rates per seller)</span>
      </h3>
      <div className="space-y-1.5">
        {CONTRACT_RATES.map((c) => (
          <div key={c.seller} className="p-2 rounded-lg bg-[rgba(255,255,255,0.02)] border border-[rgba(37,99,235,0.06)]">
            <div className="flex items-center justify-between mb-1">
              <p className="text-[10px] font-semibold text-white">{c.seller}</p>
              <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${c.status === "active" ? "bg-emerald-500/15 text-emerald-300" : "bg-amber-500/15 text-amber-300"}`}>{c.status.replace("_", " ")}</span>
            </div>
            <div className="flex items-center gap-2 text-[9px] text-slate-400 flex-wrap">
              <span>{c.corridor}</span>
              <span>·</span>
              <span>{c.equipment}</span>
            </div>
            <div className="flex items-center justify-between mt-1 text-[9px]">
              <span className="text-emerald-300 font-mono font-bold">{c.rate}</span>
              <span className="text-slate-400 line-through">{c.spot}</span>
              <span className="text-emerald-400">{c.discount}</span>
              <span className="text-amber-400">Renewal: {c.renewal}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// HEALTH SCORE + PERFORMANCE
// ═══════════════════════════════════════════════════════════════════════════════
function ShipHealthScoreCard() {
  return (
    <div className="p-3.5 rounded-xl border border-[rgba(37,99,235,0.12)] bg-[rgba(15,23,42,0.6)]">
      <h3 className="text-[11px] font-semibold text-slate-200 mb-3">Trade Health Score Breakdown <span className="text-[9px] text-slate-500 font-normal">(§16.13.8)</span></h3>
      <div className="space-y-2">
        {SHIP_HEALTH_SCORE.components.map((c) => {
          const Icon = c.icon;
          const color = c.score >= 85 ? "#10b981" : c.score >= 70 ? "#f59e0b" : "#ef4444";
          return (
            <div key={c.name}>
              <div className="flex items-center justify-between mb-0.5 text-[10px]">
                <div className="flex items-center gap-1.5">
                  <Icon className="w-3 h-3 text-slate-400" />
                  <span className="text-slate-300">{c.name}</span>
                  <span className="text-[10px] text-slate-500 font-mono">({c.weight}%)</span>
                </div>
                <span className="font-mono text-white font-bold">{c.score}</span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-slate-700/50 overflow-hidden">
                <motion.div initial={{ width: 0 }} whileInView={{ width: `${c.score}%` }} viewport={{ once: true }} transition={{ duration: 0.8 }} className="h-full rounded-full" style={{ background: color }} />
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-3 pt-2 border-t border-[rgba(37,99,235,0.08)] flex items-center justify-between">
        <span className="text-[10px] text-slate-400">Composite Total</span>
        <span className="text-lg font-black text-emerald-300">{SHIP_HEALTH_SCORE.total}</span>
      </div>
    </div>
  );
}

function ShipPerformanceCard() {
  return (
    <div className="p-3.5 rounded-xl border border-[rgba(37,99,235,0.12)] bg-[rgba(15,23,42,0.6)]">
      <h3 className="text-[11px] font-semibold text-slate-200 mb-3">Performance Dashboard <span className="text-[9px] text-slate-500 font-normal">(§16.8.6.4)</span></h3>
      <div className="space-y-1.5">
        {SHIP_PERFORMANCE.metrics.map((m) => {
          const Icon = m.icon;
          return (
            <div key={m.name} className="flex items-center justify-between p-2 rounded-lg bg-[rgba(255,255,255,0.02)]">
              <div className="flex items-center gap-2">
                <Icon className="w-3.5 h-3.5 text-slate-400" />
                <span className="text-[10px] text-slate-300">{m.name}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold text-white font-mono">{m.value}</span>
                <span className="text-[10px] text-slate-500">vs {m.benchmark}</span>
                <span className={`text-[10px] px-1 py-0.5 rounded ${m.status === "above" ? "bg-emerald-500/15 text-emerald-300" : "bg-rose-500/15 text-rose-300"}`}>{m.status === "above" ? "↑" : "↓"}</span>
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-2 pt-2 border-t border-[rgba(37,99,235,0.08)]">
        <p className="text-[10px] text-emerald-300 font-semibold">● {SHIP_PERFORMANCE.trend}</p>
        <p className="text-[9px] text-slate-400 mt-0.5">{SHIP_PERFORMANCE.percentile}</p>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// INTEGRATIONS + ACTIVITY + DECISIONS
// ═══════════════════════════════════════════════════════════════════════════════
function ShipIntegrationsCard() {
  return (
    <div className="p-3.5 rounded-xl border border-[rgba(37,99,235,0.12)] bg-[rgba(15,23,42,0.6)]">
      <h3 className="text-[11px] font-semibold text-slate-200 mb-3">External Integrations Health <span className="text-[9px] text-slate-500 font-normal">(aggregated every 10s)</span></h3>
      <div className="space-y-1.5">
        {SHIP_INTEGRATIONS.map((int) => {
          const Icon = int.icon;
          return (
            <div key={int.name} className="flex items-center justify-between p-2 rounded-lg bg-[rgba(255,255,255,0.02)]">
              <div className="flex items-center gap-2">
                <Icon className="w-3.5 h-3.5 text-slate-400" />
                <span className="text-[10px] text-slate-200">{int.name}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[9px] font-mono text-slate-500">{int.latency}</span>
                <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-medium ${integrationStatus(int.status)}`}>● {int.status}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ShipActivityFeed() {
  return (
    <motion.div
      whileHover={{ scale: 1.01, boxShadow: "0 10px 24px -12px rgba(37,99,235,0.4)" }}
      className="p-3.5 rounded-xl border border-[rgba(37,99,235,0.12)] bg-[rgba(15,23,42,0.6)]"
    >
      <h3 className="text-[11px] font-semibold text-slate-200 mb-3 flex items-center gap-1.5">
        <Activity className="w-3.5 h-3.5 text-blue-400" /> Recent Activity
        <span className="text-[9px] text-slate-500 font-normal ml-1">(real-time via NATS · timestamps)</span>
      </h3>
      <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
        {SHIP_RECENT_ACTIVITY.map((e, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, x: -6 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.03 }}
            className="flex items-start gap-2"
          >
            <span className={`w-1.5 h-1.5 rounded-full mt-1.5 shrink-0 ${activityColor(e.type)}`} />
            <div className="flex-1 min-w-0">
              <p className="text-[10px] text-slate-300 leading-relaxed">
                <span className="font-semibold text-white">{e.actor}</span> {e.action} <span className="font-mono text-blue-300 text-[9px]">{e.target}</span>
              </p>
              <p className="text-[10px] text-slate-500 flex items-center gap-1">
                <Clock className="w-2.5 h-2.5 text-slate-600" /> {e.time}
              </p>
            </div>
          </motion.div>
        ))}
      </div>
    </motion.div>
  );
}

function ShipDecisionsPanel() {
  return (
    <motion.div
      whileHover={{ scale: 1.005, boxShadow: "0 10px 24px -14px rgba(37,99,235,0.4)" }}
      className="p-3.5 rounded-xl border border-[rgba(37,99,235,0.12)] bg-[rgba(15,23,42,0.6)]"
    >
      <h3 className="text-[11px] font-semibold text-slate-200 mb-3">Recent Governor Decisions <span className="text-[9px] text-slate-500 font-normal">(plain-language §3.5.8)</span></h3>
      <div className="space-y-2">
        {SHIP_RECENT_DECISIONS.map((d, i) => (
          <div key={i} className="p-2 rounded-lg bg-[rgba(255,255,255,0.02)] border border-[rgba(37,99,235,0.06)]">
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center gap-1.5">
                <span className="text-[9px] font-mono font-bold text-emerald-300">{d.gate}</span>
                <span className="text-[10px] text-slate-200">{d.type}</span>
              </div>
              <span className={`text-[9px] px-1.5 py-0.5 rounded-full border font-bold ${verdictColor(d.verdict)}`}>{d.verdict}</span>
            </div>
            <p className="text-[9px] text-blue-300 font-mono mb-1">{d.ustn}</p>
            <p className="text-[10px] text-slate-400 leading-relaxed">{d.reason}</p>
            <p className="text-[10px] text-slate-500 mt-1 flex items-center gap-1"><Clock className="w-2.5 h-2.5 text-slate-600" /> {d.timestamp}</p>
          </div>
        ))}
      </div>
    </motion.div>
  );
}
