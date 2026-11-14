"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// Portal #6 — QC (Quality Control Inspection) — Dashboard
// ═══════════════════════════════════════════════════════════════════════════════
//
// v18 spec refs:
//   §2.5.1  Smart Inbox (QC-specific items)
//   §2.5.2  Trade Command Center (QC metrics)
//   §16.8.6.6 QC feature list
//   §16.1.4.2 QC Inspector App (mobile, offline-first, AR, HF ViT)

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Search, Bell, ChevronRight, ChevronDown, Zap, X,
  TrendingUp, TrendingDown, Minus, Check,
  Camera, AlertTriangle, Crosshair, Trophy,
  UploadCloud, Image as ImageIcon,
} from "lucide-react";
import {
  QC_TENANT, QC_INBOX, QC_SUMMARY_CARDS, QC_QUICK_ACTIONS,
  QC_HEALTH_SCORE, QC_ACTIVE_INSPECTIONS, QC_INSPECTION_JOBS,
  INSPECTION_REPORTS, CONDITIONAL_PASSES, RE_INSPECTION_REQUESTS,
  DISPUTE_FAST_TRACKS, QC_PERFORMANCE, QC_PORTAL_FEATURES,
  QC_INSPECTOR_APP, QC_RECENT_ACTIVITY, QC_INTEGRATIONS,
  QC_RECENT_DECISIONS, QC_SIDEBAR_ROLE,
} from "@/lib/sgtx/landing/portal-qc-data";
import { SectionHeading } from "./sections-foundation";
import { AQLSamplingCalculator, DefectDetectionDashboard, ARInspectionOverlay } from "./qc-add-ons";
import { SIDEBAR_ITEMS } from "@/lib/sgtx/landing/portal-buyer-data";
// AUDIT-FIX (dead quick actions) — honest wiring via live session + API check.
import { firePortalQuickAction } from "./portal-quick-action";

// AUDIT-FIX — quick actions perform a REAL outcome: ensureSession("qc") then
// a live authenticated GET /api/sgtx/dashboard; the toast reports the true
// HTTP result + row count. Primary actions (book-inspection, inspection-jobs)
// open the full portal workspace at /portal.
const QC_PRIMARY_ACTIONS = new Set(["book-inspection", "inspection-jobs", "dashboard"]);
async function fireQcQuickAction(key: string, label: string) {
  await firePortalQuickAction({
    portalId: "qc",
    label,
    primary: QC_PRIMARY_ACTIONS.has(key),
  });
}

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
  return "bg-teal-400";
};

const integrationStatus = (s: string) => {
  if (s === "operational") return "text-emerald-300 bg-emerald-500/10";
  if (s === "degraded") return "text-amber-300 bg-amber-500/10";
  return "text-rose-300 bg-rose-500/10";
};

const reportVerdictColor = (v: string) => {
  if (v === "PASS") return "bg-emerald-500/15 text-emerald-300";
  if (v === "CONDITIONAL") return "bg-amber-500/15 text-amber-300";
  if (v === "FAIL") return "bg-rose-500/15 text-rose-300";
  return "bg-slate-500/15 text-slate-400";
};

const inspectionStatusColor = (s: string) => {
  if (s === "completed") return "bg-emerald-500/15 text-emerald-300";
  if (s === "conditional") return "bg-amber-500/15 text-amber-300";
  if (s === "disputed") return "bg-rose-500/15 text-rose-300";
  if (s === "re_inspection") return "bg-purple-500/15 text-purple-300";
  if (s === "scheduled") return "bg-teal-500/15 text-teal-300";
  return "bg-slate-500/15 text-slate-400";
};

export function QcPortalDashboard() {
  const [activeTab, setActiveTab] = useState("smart-inbox");
  const [priorityFilter, setPriorityFilter] = useState<PriorityBand>("All");
  const [expandedInbox, setExpandedInbox] = useState<string | null>("INB-2026-0946");
  const [showFullDashboard, setShowFullDashboard] = useState(false);

  const filteredInbox = priorityFilter === "All"
    ? QC_INBOX
    : QC_INBOX.filter(i => i.band === priorityFilter);

  return (
    <section className="px-4 lg:px-6 py-8">
      <div className="max-w-[1400px] mx-auto">
        <SectionHeading
          kicker="§16.8.6.6 · Portal #6 — QC (Quality Control Inspection)"
          title="QC Dashboard — Live Preview"
          subtitle="The default post-login landing surface for an authenticated QC Provider (Cairo QC Services, GTID SGTX-EG-26-CQ5A-0019, KYB Tier 3, ISO 17020:2012). Hybrid device priority — mobile for inspectors."
        />

        <div className="mt-4 mb-6 flex flex-wrap items-center gap-3">
          <button
            onClick={() => { setShowFullDashboard(!showFullDashboard); if (!showFullDashboard) { void fireQcQuickAction("dashboard", "Open Interactive Dashboard"); } }}
            className="flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white rounded-full transition-all hover:shadow-lg hover:shadow-teal-500/30"
            style={{ background: 'linear-gradient(135deg, #14b8a6, #22c55e)' }}
          >
            {showFullDashboard ? <><X className="w-3.5 h-3.5" /> Collapse Full Dashboard</> : <><Zap className="w-3.5 h-3.5" /> Open Interactive Dashboard</>}
          </button>
          <span className="text-[10px] text-slate-500">
            QC-specific: Inspection Jobs (AQL), Mobile App (AR + HF ViT defect detection), PASS/FAIL/CONDITIONAL reports, Conditional Pass, Re-inspection, Dispute Fast-Track.
          </span>
        </div>

        <AnimatePresence>
          {showFullDashboard && (
            <motion.div
              key="qc-dashboard"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.4 }}
              className="overflow-hidden"
            >
              <QcPortalFrame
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
            {QC_PORTAL_FEATURES.map((f, i) => (
              <motion.div
                key={f.name}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.03 }}
                className="p-3 rounded-lg border border-[rgba(20,184,166,0.1)] bg-[rgba(15,23,42,0.5)]"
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
function QcPortalFrame({
  activeTab, setActiveTab, priorityFilter, setPriorityFilter,
  filteredInbox, expandedInbox, setExpandedInbox,
}: any) {
  return (
    <div className="rounded-2xl border border-[rgba(20,184,166,0.2)] bg-[rgba(2,6,23,0.9)] backdrop-blur-xl overflow-hidden shadow-2xl">
      {/* ── Global Header ─────────────────────────────────────────────── */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-[rgba(20,184,166,0.15)] bg-[rgba(2,6,23,0.95)]">
        <div className="flex items-center gap-3">
          <div className="w-7 h-7 flex items-center justify-center font-bold text-white text-xs rounded-md"
            style={{ background: 'linear-gradient(135deg, #14b8a6, #22c55e)', clipPath: 'polygon(50% 0%, 93% 25%, 93% 75%, 50% 100%, 7% 75%, 7% 25%)' }}>
            S
          </div>
          <span className="text-xs font-bold text-white">SGTX</span>
        </div>

        <div className="hidden md:flex flex-1 max-w-md mx-4 relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-500" />
          <input
            placeholder="Search USTN, GTID, Inspection ID, AQL Plan, Report, Loom hash…"
            className="w-full pl-8 pr-3 py-1.5 text-[11px] text-slate-200 bg-[rgba(15,23,42,0.6)] border border-[rgba(20,184,166,0.12)] rounded-lg focus:outline-none focus:border-teal-400/40"
            aria-label="Universal search"
          />
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[9px] px-2 py-0.5 rounded-full bg-teal-500/15 text-teal-300 font-mono">QC</span>
          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 font-mono">ISO 17020</span>
          <button className="relative p-1.5 text-slate-300 hover:text-white rounded-lg hover:bg-[rgba(20,184,166,0.08)]" aria-label="Notifications">
            <Bell className="w-4 h-4" />
            <span className="absolute -top-0.5 -right-0.5 w-4 h-4 text-[10px] font-bold text-white bg-red-500 rounded-full flex items-center justify-center">6</span>
          </button>
          <div className="w-7 h-7 rounded-full bg-gradient-to-br from-teal-500 to-green-500 flex items-center justify-center text-[10px] font-bold text-white">
            {QC_TENANT.avatarInitials}
          </div>
        </div>
      </div>

      {/* ── Body: Sidebar + Main ───────────────────────────────────────── */}
      <div className="flex">
        {/* Sidebar */}
        <aside className="hidden md:flex flex-col w-52 lg:w-56 border-r border-[rgba(20,184,166,0.12)] bg-[rgba(2,6,23,0.6)] p-2 gap-0.5 max-h-[2000px] overflow-y-auto">
          <p className="text-[10px] text-slate-500 uppercase tracking-wider px-2 py-1.5 font-semibold">Common Tabs</p>
          {SIDEBAR_ITEMS.map((item: any) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                onClick={() => setActiveTab(item.label.toLowerCase().replace(/\s/g, "-"))}
                className={`flex items-center gap-2 px-2.5 py-1.5 text-[11px] rounded-lg transition-all text-left border ${
                  activeTab === item.label.toLowerCase().replace(/\s/g, "-")
                    ? "bg-teal-500/15 text-teal-200 border-teal-400/30"
                    : "text-slate-300 hover:bg-[rgba(20,184,166,0.06)] hover:text-white border-transparent"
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
          <p className="text-[10px] text-slate-500 uppercase tracking-wider px-2 py-1.5 font-semibold mt-2">QC Role</p>
          {QC_SIDEBAR_ROLE.map((item: any) => {
            const Icon = item.icon;
            return (
              <button key={item.label} className="flex items-center gap-2 px-2.5 py-1.5 text-[11px] rounded-lg text-slate-300 hover:bg-[rgba(20,184,166,0.06)] hover:text-white transition-all text-left border border-transparent">
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="flex-1 truncate">{item.label}</span>
              </button>
            );
          })}

          {/* Tenant card */}
          <div className="mt-auto p-2 rounded-lg bg-[rgba(15,23,42,0.6)] border border-[rgba(20,184,166,0.1)]">
            <p className="text-[9px] text-slate-400 truncate">{QC_TENANT.name}</p>
            <p className="text-[10px] font-mono text-teal-300 truncate">{QC_TENANT.gtid}</p>
            <div className="flex items-center gap-1 mt-1 flex-wrap">
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-mono">T{QC_TENANT.kybTier}</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-teal-500/15 text-teal-300 font-mono">{QC_TENANT.role}</span>
            </div>
            <div className="flex items-center gap-1 mt-1 text-[10px] text-slate-500 flex-wrap">
              <span className="text-emerald-300">{QC_TENANT.accreditation.split(":")[0]}</span>
              <span>·</span>
              <span>{QC_TENANT.inspectors} inspectors</span>
            </div>
          </div>
        </aside>

        {/* Main content */}
        <div className="flex-1 p-3 lg:p-4 space-y-4 max-w-full overflow-x-hidden">
          <QcWelcomeBar />

          {/* POLISH: Quick Actions Strip (Book Inspection, Upload Report, Override, Re-inspect) */}
          <QcQuickActionsStrip />

          {/* ADD-ONS: AQL Calculator + Defect Detection + AR Overlay */}
          <AQLSamplingCalculator />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <DefectDetectionDashboard />
            <ARInspectionOverlay />
          </div>

          {/* POLISH: Defect Dashboard + AI Confidence + Photo Evidence + 24-pallet AR grid */}
          <QcDefectDashboardCard />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <QcPhotoEvidenceGallery />
            <QcAROverlay24PalletGrid />
          </div>

          {/* Summary cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {QC_SUMMARY_CARDS.map((c) => {
              const Icon = c.icon;
              const TrendIcon = c.trend === "up" ? TrendingUp : c.trend === "down" ? TrendingDown : Minus;
              return (
                <motion.div
                  key={c.label}
                  whileHover={{ scale: 1.02 }}
                  transition={{ type: "spring", stiffness: 300, damping: 20 }}
                  className="p-2.5 rounded-lg border border-[rgba(20,184,166,0.1)] bg-[rgba(15,23,42,0.6)] cursor-default"
                >
                  <div className="flex items-center justify-between mb-1">
                    <Icon className={`w-3.5 h-3.5 ${c.color}`} />
                    <TrendIcon className={`w-3 h-3 ${c.trend === "up" ? "text-emerald-400" : c.trend === "down" ? "text-emerald-400" : "text-slate-500"}`} />
                  </div>
                  <div className="text-lg font-bold text-white">{c.value}</div>
                  <div className="text-[9px] text-slate-400">{c.label}</div>
                  <div className={`text-[10px] ${c.trend === "up" ? "text-emerald-400" : c.trend === "down" ? "text-emerald-400" : "text-slate-500"}`}>{c.delta}</div>
                </motion.div>
              );
            })}
          </div>

          {/* POLISH: QC Agency Performance Leaderboard */}
          <QcAgencyLeaderboard />

          {/* Quick actions */}
          <div>
            <h3 className="text-[11px] font-semibold text-slate-300 mb-2 flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-teal-400" /> Quick Actions (QC role aware, max 8)
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {QC_QUICK_ACTIONS.map((a) => {
                const Icon = a.icon;
                return (
                  <button key={a.key} onClick={() => fireQcQuickAction(a.key, a.label)} className="p-2.5 rounded-lg border border-[rgba(20,184,166,0.1)] bg-[rgba(15,23,42,0.5)] hover:border-[rgba(20,184,166,0.3)] hover:bg-[rgba(30,41,59,0.6)] transition-all text-left group">
                    <div className="flex items-center justify-between mb-1">
                      <Icon className="w-4 h-4 text-teal-300 group-hover:scale-110 transition-transform" />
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

          {/* Smart Inbox (QC-specific) */}
          <QcSmartInbox
            filteredInbox={filteredInbox}
            priorityFilter={priorityFilter}
            setPriorityFilter={setPriorityFilter}
            expandedInbox={expandedInbox}
            setExpandedInbox={setExpandedInbox}
          />

          {/* Inspection Jobs (AQL sampling) */}
          <InspectionJobsPanel />

          {/* Two-column: Inspection Reports + Conditional Pass */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <InspectionReportsCard />
            <ConditionalPassCard />
          </div>

          {/* Active Inspections table */}
          <QcActiveInspectionsTable />

          {/* Two-column: Re-inspection + Dispute Fast-Track */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <ReInspectionCard />
            <DisputeFastTrackCard />
          </div>

          {/* Two-column: Health Score + Performance */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <QcHealthScoreCard />
            <QcPerformanceCard />
          </div>

          {/* Mobile App (QC Inspector App) */}
          <QcInspectorAppCard />

          {/* Two-column: Integrations + Activity */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <QcIntegrationsCard />
            <QcActivityFeed />
          </div>

          {/* Governor Decisions */}
          <QcDecisionsPanel />
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// WELCOME BAR + HEALTH GAUGE
// ═══════════════════════════════════════════════════════════════════════════════
function QcWelcomeBar() {
  const health = QC_HEALTH_SCORE.total;
  const circumference = 2 * Math.PI * 28;
  const offset = circumference - (health / 100) * circumference;
  const healthColor = health >= 80 ? "#10b981" : health >= 60 ? "#f59e0b" : "#ef4444";

  return (
    <div className="p-4 rounded-xl border border-[rgba(20,184,166,0.15)] bg-gradient-to-r from-teal-950/30 to-green-950/20 flex items-center gap-4 flex-wrap">
      <div className="flex-1 min-w-0">
        <p className="text-[10px] text-slate-400">Welcome back,</p>
        <h3 className="text-sm font-bold text-white truncate">{QC_TENANT.name}</h3>
        <div className="flex items-center gap-2 mt-1 flex-wrap">
          <span className="text-[9px] font-mono text-teal-300">{QC_TENANT.gtid}</span>
          <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-mono">KYB T{QC_TENANT.kybTier}</span>
          <span className="text-[9px] px-1.5 py-0.5 rounded bg-teal-500/15 text-teal-300 font-mono">{QC_TENANT.role}</span>
          <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-mono">{QC_TENANT.accreditation}</span>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <div className="relative w-20 h-20">
          <svg className="w-20 h-20 -rotate-90" viewBox="0 0 64 64">
            <circle cx="32" cy="32" r="28" fill="none" stroke="rgba(20,184,166,0.1)" strokeWidth="6" />
            <circle cx="32" cy="32" r="28" fill="none" stroke={healthColor} strokeWidth="6" strokeLinecap="round" strokeDasharray={circumference} strokeDashoffset={offset} style={{ transition: "stroke-dashoffset 1s ease" }} />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-lg font-bold text-white">{health}</span>
            <span className="text-[10px] text-slate-500">HEALTH</span>
          </div>
        </div>
        <div className="hidden sm:block">
          <p className="text-[10px] font-semibold text-slate-300">Trade Health Score</p>
          <p className="text-[9px] text-slate-500">QC composite (0–100)</p>
          <p className="text-[9px] text-emerald-400 mt-1">● Good (82 trust)</p>
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// SMART INBOX (QC-specific)
// ═══════════════════════════════════════════════════════════════════════════════
function QcSmartInbox({ filteredInbox, priorityFilter, setPriorityFilter, expandedInbox, setExpandedInbox }: any) {
  return (
    <div>
      <div className="flex items-center justify-between mb-2 flex-wrap gap-2">
        <h3 className="text-[11px] font-semibold text-slate-300 flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 bg-teal-400 rounded-full animate-pulse" />
          Smart Inbox — QC-Specific Items
          <span className="text-[9px] text-slate-500 font-normal">(§2.5.1 · 4-part: WHAT / WHY / DEADLINE / ACTION)</span>
        </h3>
        <div className="flex items-center gap-1">
          {(["All", "High", "Medium", "Low"] as PriorityBand[]).map(b => (
            <button key={b} onClick={() => setPriorityFilter(b)} className={`px-2 py-0.5 text-[9px] font-medium rounded-full border transition-all ${priorityFilter === b ? "bg-teal-500/20 border-teal-400/40 text-teal-200" : "bg-[rgba(15,23,42,0.5)] border-[rgba(20,184,166,0.1)] text-slate-400 hover:text-slate-200"}`}>
              {b}
              <span className="ml-0.5 text-[10px] text-slate-500">{b === "All" ? QC_INBOX.length : QC_INBOX.filter(i => i.band === b).length}</span>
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
              <button onClick={() => setExpandedInbox(expanded ? null : item.id)} className="w-full flex items-start gap-2 p-2.5 text-left hover:bg-[rgba(20,184,166,0.04)] transition-colors">
                <div className="w-7 h-7 rounded-md bg-[rgba(20,184,166,0.1)] flex items-center justify-center shrink-0">
                  <Icon className="w-3.5 h-3.5 text-teal-300" />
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
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }} className="overflow-hidden border-t border-[rgba(20,184,166,0.06)]">
                    <div className="p-2.5 grid grid-cols-1 sm:grid-cols-4 gap-2 text-[10px]">
                      <div><p className="text-[10px] text-slate-500 uppercase tracking-wider font-bold mb-0.5">WHAT</p><p className="text-slate-200 leading-relaxed">{item.what}</p></div>
                      <div><p className="text-[10px] text-slate-500 uppercase tracking-wider font-bold mb-0.5">WHY</p><p className="text-slate-400 leading-relaxed">{item.why}</p></div>
                      <div><p className="text-[10px] text-slate-500 uppercase tracking-wider font-bold mb-0.5">DEADLINE</p><p className="text-amber-300 leading-relaxed font-mono">{item.deadline}</p>{item.ustn && <p className="text-[9px] text-teal-300 font-mono mt-1">{item.ustn}</p>}</div>
                      <div className="flex flex-col gap-1">
                        <p className="text-[10px] text-slate-500 uppercase tracking-wider font-bold mb-0.5">ACTION</p>
                        <button className="flex items-center gap-1 px-2 py-1 text-[10px] font-semibold text-white rounded-md bg-gradient-to-r from-teal-500 to-green-500 hover:shadow-lg hover:shadow-teal-500/30 transition-all">{item.action} <ChevronRight className="w-3 h-3" /></button>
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
// INSPECTION JOBS (AQL sampling enforcement)
// ═══════════════════════════════════════════════════════════════════════════════
function InspectionJobsPanel() {
  return (
    <div>
      <h3 className="text-[11px] font-semibold text-slate-300 mb-2 flex items-center gap-1.5">
        <ClipboardCheck className="w-3.5 h-3.5 text-teal-400" /> Inspection Jobs — AQL Sampling Enforcement
        <span className="text-[9px] text-slate-500 font-normal">(§16.8.6.6 · Level I/II/III, code letters)</span>
      </h3>
      <div className="space-y-2">
        {QC_INSPECTION_JOBS.map((job, i) => (
          <motion.div key={job.id} initial={{ opacity: 0, y: 10 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.05 }} className="p-3 rounded-lg border border-[rgba(20,184,166,0.12)] bg-[rgba(15,23,42,0.5)]">
            <div className="flex items-start justify-between gap-2 mb-2 flex-wrap">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[10px] font-mono text-slate-500">{job.id}</span>
                  <span className="text-[11px] font-semibold text-white">{job.seller}</span>
                </div>
                <p className="text-[10px] text-slate-400 mt-0.5">{job.commodity}</p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button className="px-2.5 py-1 text-[10px] font-semibold text-white rounded-md bg-emerald-500/20 border border-emerald-400/30 text-emerald-200 hover:bg-emerald-500/30 transition-all">Submit Report</button>
                <button className="px-2.5 py-1 text-[10px] font-semibold text-white rounded-md bg-teal-500/20 border border-teal-400/30 text-teal-200 hover:bg-teal-500/30 transition-all">View Details</button>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px]">
              <div><p className="text-[10px] text-slate-500 uppercase tracking-wider">Inspection Type</p><p className="text-slate-300">{job.inspectionType}</p></div>
              <div><p className="text-[10px] text-slate-500 uppercase tracking-wider">AQL Level</p><p className="text-teal-300 font-mono">{job.aqlLevel}</p></div>
              <div><p className="text-[10px] text-slate-500 uppercase tracking-wider">Sample Size</p><p className="text-slate-300 font-mono text-[9px]">{job.sampleSize}</p></div>
              <div><p className="text-[10px] text-slate-500 uppercase tracking-wider">Fee</p><p className="text-emerald-300 font-mono">{job.fee}</p></div>
            </div>
            <div className="mt-2 pt-2 border-t border-[rgba(20,184,166,0.06)]">
              <p className="text-[9px] text-slate-500 uppercase tracking-wider mb-1">AI-Recommended Inspection Points</p>
              <div className="flex flex-wrap gap-1">
                {job.inspectionPoints.map((p, j) => (
                  <span key={j} className="text-[9px] px-1.5 py-0.5 rounded-full bg-teal-500/10 text-teal-300 border border-teal-500/15">{p}</span>
                ))}
              </div>
              <div className="flex items-center justify-between mt-2 text-[9px] text-slate-500">
                <span>Inspector: {job.inspector}</span>
                <span className="text-amber-400 font-mono">⏱ {job.scheduledDate}</span>
              </div>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// INSPECTION REPORTS (PASS/FAIL/CONDITIONAL) + CONDITIONAL PASS
// ═══════════════════════════════════════════════════════════════════════════════
function InspectionReportsCard() {
  return (
    <div className="p-3.5 rounded-xl border border-[rgba(20,184,166,0.12)] bg-[rgba(15,23,42,0.6)]">
      <h3 className="text-[11px] font-semibold text-slate-200 mb-3 flex items-center gap-1.5">
        <FileText className="w-3.5 h-3.5 text-teal-400" /> Inspection Reports
        <span className="text-[9px] text-slate-500 font-normal ml-1">(PASS/FAIL/CONDITIONAL + photo evidence)</span>
      </h3>
      <div className="space-y-1.5">
        {INSPECTION_REPORTS.map((r) => (
          <div key={r.id} className="p-2 rounded-lg bg-[rgba(255,255,255,0.02)] border border-[rgba(20,184,166,0.06)]">
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center gap-2">
                <span className="text-[9px] font-mono text-slate-500">{r.id}</span>
                <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${reportVerdictColor(r.verdict)}`}>{r.verdict}</span>
              </div>
              <span className="text-[10px] text-slate-500">{r.submittedAt}</span>
            </div>
            <p className="text-[9px] font-mono text-teal-300">{r.ustn}</p>
            <p className="text-[9px] text-slate-400 mt-0.5">{r.defects}</p>
            <div className="flex items-center gap-2 text-[9px] text-slate-400 mt-0.5 flex-wrap">
              <span>Photos: {r.photos}</span>
              <span>·</span>
              <span>Inspector: {r.inspector}</span>
            </div>
            <p className="text-[10px] text-teal-400 mt-0.5 italic">{r.aiAssist}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function ConditionalPassCard() {
  return (
    <div className="p-3.5 rounded-xl border border-amber-500/20 bg-slate-950/10">
      <h3 className="text-[11px] font-semibold text-slate-200 mb-3 flex items-center gap-1.5">
        <ShieldAlert className="w-3.5 h-3.5 text-amber-400" /> Conditional Pass Workflow
        <span className="text-[9px] text-slate-500 font-normal ml-1">(action plan + hold flag)</span>
      </h3>
      <div className="space-y-1.5">
        {CONDITIONAL_PASSES.map((c) => (
          <div key={c.id} className="p-2 rounded-lg bg-[rgba(255,255,255,0.02)] border border-amber-500/10">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[9px] font-mono text-slate-500">{c.id}</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 font-medium">{c.actionPlanStatus.replace(/_/g, " ")}</span>
            </div>
            <p className="text-[9px] font-mono text-teal-300">{c.ustn}</p>
            <p className="text-[9px] text-slate-400 mt-0.5">{c.defects}</p>
            <p className="text-[9px] text-slate-300 mt-1">{c.actionPlan}</p>
            <div className="flex items-center gap-2 text-[9px] mt-1">
              <span className="text-amber-400 font-bold">{c.holdFlag}</span>
            </div>
            <div className="flex items-center justify-between mt-1 text-[10px] text-slate-500">
              <span>Inspector: {c.inspector}</span>
              <span className="text-amber-400 font-mono">⏱ {c.deadline}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// ACTIVE INSPECTIONS TABLE (QC-filtered)
// ═══════════════════════════════════════════════════════════════════════════════
function QcActiveInspectionsTable() {
  return (
    <div>
      <h3 className="text-[11px] font-semibold text-slate-300 mb-2">Active Inspections — QC-Filtered Columns</h3>
      <div className="overflow-x-auto max-h-72 overflow-y-auto rounded-lg border border-[rgba(20,184,166,0.1)]">
        <table className="w-full text-[10px]">
          <thead className="sticky top-0 bg-[rgba(2,6,23,0.95)] backdrop-blur">
            <tr className="text-left text-slate-400">
              <th className="px-2.5 py-1.5 font-medium">USTN</th>
              <th className="px-2.5 py-1.5 font-medium">Type</th>
              <th className="px-2.5 py-1.5 font-medium">AQL Plan</th>
              <th className="px-2.5 py-1.5 font-medium">Result</th>
              <th className="px-2.5 py-1.5 font-medium">Defects</th>
              <th className="px-2.5 py-1.5 font-medium">Health</th>
            </tr>
          </thead>
          <tbody>
            {QC_ACTIVE_INSPECTIONS.map((t) => (
              <tr key={t.ustn} className="border-t border-[rgba(20,184,166,0.06)] hover:bg-[rgba(20,184,166,0.04)] cursor-pointer">
                <td className="px-2.5 py-1.5 font-mono text-teal-300 text-[9px]">{t.ustn}</td>
                <td className="px-2.5 py-1.5 text-slate-300 text-[9px]">{t.inspectionType}</td>
                <td className="px-2.5 py-1.5 text-slate-400 text-[9px]">{t.aqlPlan}</td>
                <td className="px-2.5 py-1.5">
                  <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${inspectionStatusColor(t.status)}`}>{t.result.split("—")[0].trim()}</span>
                </td>
                <td className="px-2.5 py-1.5 text-slate-400 text-[9px]">{t.defects}</td>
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
// RE-INSPECTION + DISPUTE FAST-TRACK
// ═══════════════════════════════════════════════════════════════════════════════
function ReInspectionCard() {
  return (
    <div className="p-3.5 rounded-xl border border-purple-500/20 bg-purple-950/10">
      <h3 className="text-[11px] font-semibold text-slate-200 mb-3 flex items-center gap-1.5">
        <RotateCcw className="w-3.5 h-3.5 text-purple-400" /> Re-inspection Requests
        <span className="text-[9px] text-slate-500 font-normal ml-1">(disputed verdicts, Level III tightened)</span>
      </h3>
      <div className="space-y-1.5">
        {RE_INSPECTION_REQUESTS.map((r) => (
          <div key={r.id} className="p-2 rounded-lg bg-[rgba(255,255,255,0.02)] border border-purple-500/10">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[9px] font-mono text-slate-500">{r.id}</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 font-medium">Approved</span>
            </div>
            <p className="text-[9px] font-mono text-teal-300">{r.ustn}</p>
            <p className="text-[9px] text-rose-300 mt-0.5">Original: {r.originalVerdict}</p>
            <p className="text-[9px] text-slate-400 mt-1">{r.disputeReason}</p>
            <div className="grid grid-cols-2 gap-2 mt-2 text-[9px]">
              <div><p className="text-[10px] text-slate-500 uppercase">New Inspector</p><p className="text-slate-300">{r.newInspector}</p></div>
              <div><p className="text-[10px] text-slate-500 uppercase">AQL</p><p className="text-purple-300">{r.aqlLevel}</p></div>
              <div><p className="text-[10px] text-slate-500 uppercase">Scheduled</p><p className="text-amber-300">{r.scheduledDate}</p></div>
              <div><p className="text-[10px] text-slate-500 uppercase">Fee</p><p className="text-emerald-300 font-mono">{r.fee}</p></div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function DisputeFastTrackCard() {
  return (
    <div className="p-3.5 rounded-xl border border-rose-500/20 bg-rose-950/10">
      <h3 className="text-[11px] font-semibold text-slate-200 mb-3 flex items-center gap-1.5">
        <Gavel className="w-3.5 h-3.5 text-rose-400" /> Dispute Fast-Track
        <span className="text-[9px] text-slate-500 font-normal ml-1">(override, A5 forbidden)</span>
      </h3>
      <div className="space-y-1.5">
        {DISPUTE_FAST_TRACKS.map((d) => (
          <div key={d.id} className="p-2 rounded-lg bg-[rgba(255,255,255,0.02)] border border-rose-500/10">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[9px] font-mono text-slate-500">{d.id}</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 font-medium">{d.status.replace(/_/g, " ")}</span>
            </div>
            <p className="text-[9px] font-mono text-teal-300">{d.ustn}</p>
            <p className="text-[9px] text-slate-400 mt-0.5">Disputant: {d.disputant}</p>
            <p className="text-[9px] text-rose-300 mt-0.5">Original: {d.originalVerdict}</p>
            <p className="text-[9px] text-slate-400 mt-1">{d.disputeReason}</p>
            <div className="flex items-center gap-2 text-[9px] mt-2 flex-wrap">
              <span className="px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-300 border border-rose-500/15">Override requested</span>
              <span className="text-slate-400">{d.overrideReasonRequired}</span>
            </div>
            <div className="flex items-center justify-between mt-2 text-[10px] text-slate-500">
              <span>Reviewer: {d.overrideReviewer}</span>
              <span className="text-amber-400 font-mono">⏱ {d.deadline}</span>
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
function QcHealthScoreCard() {
  return (
    <div className="p-3.5 rounded-xl border border-[rgba(20,184,166,0.12)] bg-[rgba(15,23,42,0.6)]">
      <h3 className="text-[11px] font-semibold text-slate-200 mb-3">Trade Health Score Breakdown <span className="text-[9px] text-slate-500 font-normal">(§16.13.8)</span></h3>
      <div className="space-y-2">
        {QC_HEALTH_SCORE.components.map((c) => {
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
      <div className="mt-3 pt-2 border-t border-[rgba(20,184,166,0.08)] flex items-center justify-between">
        <span className="text-[10px] text-slate-400">Composite Total</span>
        <span className="text-lg font-black text-emerald-300">{QC_HEALTH_SCORE.total}</span>
      </div>
    </div>
  );
}

function QcPerformanceCard() {
  return (
    <div className="p-3.5 rounded-xl border border-[rgba(20,184,166,0.12)] bg-[rgba(15,23,42,0.6)]">
      <h3 className="text-[11px] font-semibold text-slate-200 mb-3">Performance Dashboard <span className="text-[9px] text-slate-500 font-normal">(§16.8.6.6)</span></h3>
      <div className="space-y-1.5">
        {QC_PERFORMANCE.metrics.map((m) => {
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
      <div className="mt-2 pt-2 border-t border-[rgba(20,184,166,0.08)]">
        <p className="text-[10px] text-emerald-300 font-semibold">● {QC_PERFORMANCE.trend}</p>
        <p className="text-[9px] text-slate-400 mt-0.5">{QC_PERFORMANCE.percentile}</p>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// QC INSPECTOR APP (mobile app card)
// ═══════════════════════════════════════════════════════════════════════════════
function QcInspectorAppCard() {
  return (
    <div className="p-3.5 rounded-xl border border-[rgba(20,184,166,0.12)] bg-[rgba(15,23,42,0.6)]">
      <h3 className="text-[11px] font-semibold text-slate-200 mb-3 flex items-center gap-1.5">
        <Smartphone className="w-3.5 h-3.5 text-teal-400" /> QC Inspector App
        <span className="text-[9px] text-slate-500 font-normal ml-1">(§16.1.4.2 · offline-first, AR, HF ViT)</span>
      </h3>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {/* App features */}
        <div>
          <p className="text-[9px] text-slate-500 uppercase tracking-wider mb-2">Stack & Features</p>
          <p className="text-[9px] font-mono text-teal-300 mb-2">{QC_INSPECTOR_APP.stack}</p>
          <div className="space-y-1">
            {QC_INSPECTOR_APP.features.map((f, i) => (
              <div key={i} className="flex items-start gap-1.5">
                <span className="w-1 h-1 rounded-full bg-teal-400 mt-1.5 shrink-0" />
                <span className="text-[9px] text-slate-300 leading-relaxed">{f}</span>
              </div>
            ))}
          </div>
        </div>
        {/* Inspector status */}
        <div>
          <p className="text-[9px] text-slate-500 uppercase tracking-wider mb-2">Inspector Status ({QC_INSPECTOR_APP.inspectors.length})</p>
          <div className="space-y-1.5">
            {QC_INSPECTOR_APP.inspectors.map((ins) => (
              <div key={ins.name} className="p-2 rounded-lg bg-[rgba(255,255,255,0.02)] border border-[rgba(20,184,166,0.06)]">
                <div className="flex items-center justify-between mb-0.5">
                  <div className="flex items-center gap-1.5">
                    <span className={`w-1.5 h-1.5 rounded-full ${ins.status === "online" ? "bg-emerald-400" : "bg-amber-400"}`} />
                    <span className="text-[10px] font-semibold text-white">{ins.name}</span>
                  </div>
                  <span className="text-[10px] text-slate-500">⭐{ins.rating} · {ins.jobs} jobs</span>
                </div>
                <div className="flex items-center gap-2 text-[10px] text-slate-400 flex-wrap">
                  <span>{ins.location}</span>
                  <span>·</span>
                  <span>Last sync: {ins.lastSync}</span>
                  {ins.queue > 0 && <span className="text-amber-400 font-bold">· Queue: {ins.queue}</span>}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// INTEGRATIONS + ACTIVITY + DECISIONS
// ═══════════════════════════════════════════════════════════════════════════════
function QcIntegrationsCard() {
  return (
    <div className="p-3.5 rounded-xl border border-[rgba(20,184,166,0.12)] bg-[rgba(15,23,42,0.6)]">
      <h3 className="text-[11px] font-semibold text-slate-200 mb-3">External Integrations Health <span className="text-[9px] text-slate-500 font-normal">(aggregated every 10s)</span></h3>
      <div className="space-y-1.5">
        {QC_INTEGRATIONS.map((int) => {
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

function QcActivityFeed() {
  return (
    <div className="p-3.5 rounded-xl border border-[rgba(20,184,166,0.12)] bg-[rgba(15,23,42,0.6)]">
      <h3 className="text-[11px] font-semibold text-slate-200 mb-3">Recent Activity <span className="text-[9px] text-slate-500 font-normal">(real-time via NATS)</span></h3>
      <div className="space-y-2 max-h-60 overflow-y-auto">
        {QC_RECENT_ACTIVITY.map((e, i) => (
          <div key={i} className="flex items-start gap-2">
            <span className={`w-1.5 h-1.5 rounded-full mt-1.5 shrink-0 ${activityColor(e.type)}`} />
            <div className="flex-1 min-w-0">
              <p className="text-[10px] text-slate-300 leading-relaxed">
                <span className="font-semibold text-white">{e.actor}</span> {e.action} <span className="font-mono text-teal-300 text-[9px]">{e.target}</span>
              </p>
              <p className="text-[10px] text-slate-500">{e.time}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function QcDecisionsPanel() {
  return (
    <div className="p-3.5 rounded-xl border border-[rgba(20,184,166,0.12)] bg-[rgba(15,23,42,0.6)]">
      <h3 className="text-[11px] font-semibold text-slate-200 mb-3">Recent Governor Decisions <span className="text-[9px] text-slate-500 font-normal">(plain-language §3.5.8)</span></h3>
      <div className="space-y-2">
        {QC_RECENT_DECISIONS.map((d, i) => (
          <div key={i} className="p-2 rounded-lg bg-[rgba(255,255,255,0.02)] border border-[rgba(20,184,166,0.06)]">
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center gap-1.5">
                <span className="text-[9px] font-mono font-bold text-emerald-300">{d.gate}</span>
                <span className="text-[10px] text-slate-200">{d.type}</span>
              </div>
              <span className={`text-[9px] px-1.5 py-0.5 rounded-full border font-bold ${verdictColor(d.verdict)}`}>{d.verdict}</span>
            </div>
            <p className="text-[9px] text-teal-300 font-mono mb-1">{d.ustn}</p>
            <p className="text-[10px] text-slate-400 leading-relaxed">{d.reason}</p>
            <p className="text-[10px] text-slate-500 mt-1">{d.timestamp}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

// Re-export icons
import { ClipboardCheck, FileText, ShieldAlert, RotateCcw, Gavel, Smartphone, Eye, ScanLine, MessageSquare, DollarSign } from "lucide-react";

// ═══════════════════════════════════════════════════════════════════════════════
// POLISH — Quick Actions Strip (Book Inspection, Upload Report, Override, Re-inspect)
// ═══════════════════════════════════════════════════════════════════════════════
function QcQuickActionsStrip() {
  const actions = [
    { key: "book-inspection", label: "Book Inspection", icon: ClipboardCheck, accent: "teal", spec: "§16.8.6.6" },
    { key: "upload-report", label: "Upload Report", icon: UploadCloud, accent: "cyan", spec: "§16.8.6.6" },
    { key: "override", label: "Override", icon: ShieldAlert, accent: "rose", spec: "§16.8.6.6 · A5 forbidden" },
    { key: "re-inspect", label: "Re-inspect", icon: RotateCcw, accent: "purple", spec: "§16.8.6.6 · L3" },
  ];
  const accentMap: Record<string, string> = {
    teal: "from-teal-500/20 to-teal-500/5 border-teal-400/30 text-teal-200 hover:border-teal-400/60",
    cyan: "from-cyan-500/20 to-cyan-500/5 border-cyan-400/30 text-cyan-200 hover:border-cyan-400/60",
    rose: "from-rose-500/20 to-rose-500/5 border-rose-400/30 text-rose-200 hover:border-rose-400/60",
    purple: "from-purple-500/20 to-purple-500/5 border-purple-400/30 text-purple-200 hover:border-purple-400/60",
  };
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.4 }}
      className="p-3 rounded-xl border border-[rgba(20,184,166,0.12)] bg-[rgba(15,23,42,0.55)]"
    >
      <div className="flex items-center justify-between mb-2 flex-wrap gap-2">
        <h3 className="text-[11px] font-semibold text-slate-200 flex items-center gap-1.5">
          <Zap className="w-3.5 h-3.5 text-teal-400" /> Quick Actions Strip
          <span className="text-[9px] text-slate-500 font-normal ml-1">(1-click · QC role aware)</span>
        </h3>
        <span className="text-[9px] text-slate-500 font-mono">4 primary actions</span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {actions.map((a) => {
          const Icon = a.icon;
          return (
            <motion.button
              key={a.key}
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.97 }}
              transition={{ type: "spring", stiffness: 300, damping: 18 }}
              onClick={() => fireQcQuickAction(a.key, a.label)}
              className={`flex items-center gap-2 p-2.5 rounded-lg bg-gradient-to-br border transition-all text-left ${accentMap[a.accent]}`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold leading-tight">{a.label}</p>
                <p className="text-[9px] opacity-70 font-mono">{a.spec}</p>
              </div>
            </motion.button>
          );
        })}
      </div>
    </motion.div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// POLISH — Defect Dashboard with severity color coding + AI Confidence
// ═══════════════════════════════════════════════════════════════════════════════
function QcDefectDashboardCard() {
  const defects = [
    { id: "DEF-2026-2143", ustn: "SGTX-EG-26-F3A-21", area: "Pallet-04 · Box 17", type: "Bruising (mechanical)", severity: "critical", confidence: 96, photo: "thumb-def-bruise-04.jpg" },
    { id: "DEF-2026-2142", ustn: "SGTX-EG-26-F3A-21", area: "Pallet-08 · Box 02", type: "Mold (Botrytis)", severity: "major", confidence: 89, photo: "thumb-def-mold-08.jpg" },
    { id: "DEF-2026-2141", ustn: "SGTX-EG-26-F3A-20", area: "Pallet-12 · Box 05", type: "Undersize (CAL-25)", severity: "minor", confidence: 78, photo: "thumb-def-size-12.jpg" },
    { id: "DEF-2026-2140", ustn: "SGTX-EG-26-F3A-20", area: "Pallet-15 · Box 09", type: "Color mismatch", severity: "minor", confidence: 71, photo: "thumb-def-color-15.jpg" },
    { id: "DEF-2026-2139", ustn: "SGTX-EG-26-F3A-19", area: "Pallet-22 · Box 14", type: "Puncture wound", severity: "major", confidence: 84, photo: "thumb-def-puncture-22.jpg" },
  ];
  const sevColor = (s: string) =>
    s === "critical" ? { bg: "bg-rose-500/15", text: "text-rose-300", border: "border-rose-500/30", dot: "bg-rose-400" } :
    s === "major" ? { bg: "bg-amber-500/15", text: "text-amber-300", border: "border-amber-500/30", dot: "bg-amber-400" } :
    { bg: "bg-slate-500/15", text: "text-slate-300", border: "border-slate-500/30", dot: "bg-slate-400" };
  const confidenceColor = (c: number) => c >= 90 ? "#10b981" : c >= 75 ? "#f59e0b" : "#ef4444";
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      whileHover={{ scale: 1.005 }}
      transition={{ duration: 0.4 }}
      className="p-3.5 rounded-xl border border-[rgba(20,184,166,0.15)] bg-[rgba(15,23,42,0.6)]"
    >
      <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
        <h3 className="text-[11px] font-semibold text-slate-200 flex items-center gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 text-teal-400" /> Defect Dashboard
          <span className="text-[9px] text-slate-500 font-normal ml-1">(severity-coded + AI confidence · §16.8.6.6)</span>
        </h3>
        <div className="flex items-center gap-1 text-[9px]">
          <span className="px-1.5 py-0.5 rounded-full bg-rose-500/15 text-rose-300 font-mono">● critical {defects.filter(d => d.severity === "critical").length}</span>
          <span className="px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 font-mono">● major {defects.filter(d => d.severity === "major").length}</span>
          <span className="px-1.5 py-0.5 rounded-full bg-slate-500/15 text-slate-300 font-mono">● minor {defects.filter(d => d.severity === "minor").length}</span>
        </div>
      </div>
      <div className="space-y-2">
        {defects.map((d) => {
          const sc = sevColor(d.severity);
          return (
            <motion.div
              key={d.id}
              whileHover={{ scale: 1.01 }}
              transition={{ type: "spring", stiffness: 300, damping: 18 }}
              className="p-2.5 rounded-lg bg-[rgba(255,255,255,0.02)] border border-[rgba(20,184,166,0.06)]"
            >
              <div className="flex items-start justify-between gap-2 flex-wrap mb-1.5">
                <div className="flex items-center gap-2">
                  <span className={`w-1.5 h-1.5 rounded-full ${sc.dot} shrink-0`} />
                  <span className="text-[10px] font-mono text-slate-500">{d.id}</span>
                  <span className="text-[10px] font-semibold text-white">{d.type}</span>
                  <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-bold border ${sc.bg} ${sc.text} ${sc.border}`}>{d.severity}</span>
                </div>
                <span className="text-[9px] font-mono text-slate-400">{d.ustn}</span>
              </div>
              <div className="flex items-center justify-between text-[9px] text-slate-400 mb-1.5">
                <span>📍 {d.area}</span>
                <span className="font-mono">📷 {d.photo}</span>
              </div>
              {/* AI Confidence meter */}
              <div className="flex items-center gap-2">
                <span className="text-[9px] text-slate-500 uppercase tracking-wider shrink-0 w-24">AI Confidence</span>
                <div className="flex-1 h-1.5 rounded-full bg-slate-700/50 overflow-hidden">
                  <motion.div
                    className="h-full rounded-full"
                    style={{ background: confidenceColor(d.confidence) }}
                    initial={{ width: 0 }}
                    whileInView={{ width: `${d.confidence}%` }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.6 }}
                  />
                </div>
                <span className="text-[9px] font-mono font-bold w-8 text-right" style={{ color: confidenceColor(d.confidence) }}>{d.confidence}%</span>
              </div>
            </motion.div>
          );
        })}
      </div>
    </motion.div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// POLISH — Photo Evidence Gallery (grid of thumbnails)
// ═══════════════════════════════════════════════════════════════════════════════
function QcPhotoEvidenceGallery() {
  const photos = [
    { id: "ph-01", label: "Pallet-04 · Bruise", severity: "critical", time: "T-2h" },
    { id: "ph-02", label: "Pallet-08 · Mold", severity: "major", time: "T-2h" },
    { id: "ph-03", label: "Pallet-12 · Size", severity: "minor", time: "T-3h" },
    { id: "ph-04", label: "Pallet-15 · Color", severity: "minor", time: "T-3h" },
    { id: "ph-05", label: "Pallet-22 · Puncture", severity: "major", time: "T-4h" },
    { id: "ph-06", label: "Pallet-01 · OK ref", severity: "ok", time: "T-4h" },
    { id: "ph-07", label: "Pallet-09 · OK ref", severity: "ok", time: "T-4h" },
    { id: "ph-08", label: "Pallet-18 · OK ref", severity: "ok", time: "T-4h" },
  ];
  const sev = (s: string) =>
    s === "critical" ? "border-rose-500/40 from-rose-500/15 to-rose-500/5" :
    s === "major" ? "border-amber-500/40 from-amber-500/15 to-amber-500/5" :
    s === "minor" ? "border-slate-500/40 from-slate-500/15 to-slate-500/5" :
    "border-emerald-500/40 from-emerald-500/15 to-emerald-500/5";
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      whileHover={{ scale: 1.005 }}
      transition={{ duration: 0.4 }}
      className="p-3.5 rounded-xl border border-[rgba(20,184,166,0.15)] bg-[rgba(15,23,42,0.6)]"
    >
      <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
        <h3 className="text-[11px] font-semibold text-slate-200 flex items-center gap-1.5">
          <Camera className="w-3.5 h-3.5 text-teal-400" /> Photo Evidence Gallery
          <span className="text-[9px] text-slate-500 font-normal ml-1">(AR-captured · HF ViT classified)</span>
        </h3>
        <span className="text-[9px] px-2 py-0.5 rounded-full bg-teal-500/15 text-teal-300 font-mono border border-teal-500/30">{photos.length} photos</span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {photos.map((p, i) => (
          <motion.div
            key={p.id}
            initial={{ opacity: 0, scale: 0.9 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            transition={{ delay: i * 0.04 }}
            whileHover={{ scale: 1.05 }}
            className={`relative aspect-square rounded-lg border bg-gradient-to-br ${sev(p.severity)} overflow-hidden cursor-pointer group`}
          >
            {/* Placeholder thumbnail content */}
            <div className="absolute inset-0 flex items-center justify-center">
              <ImageIcon className="w-6 h-6 text-slate-600 group-hover:text-slate-400 transition-colors" />
            </div>
            {/* Severity badge */}
            <div className={`absolute top-1 right-1 w-2 h-2 rounded-full ${p.severity === "critical" ? "bg-rose-400" : p.severity === "major" ? "bg-amber-400" : p.severity === "minor" ? "bg-slate-400" : "bg-emerald-400"}`} />
            {/* Label footer */}
            <div className="absolute bottom-0 left-0 right-0 px-1.5 py-0.5 bg-[rgba(2,6,23,0.85)] backdrop-blur-sm">
              <p className="text-[8px] font-semibold text-white truncate">{p.label}</p>
              <p className="text-[7px] text-slate-400 font-mono">{p.time}</p>
            </div>
          </motion.div>
        ))}
      </div>
      <p className="text-[9px] text-slate-500 mt-2">Click any thumbnail to enlarge · all photos integrity-hashed + stored on IPFS.</p>
    </motion.div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// POLISH — AR Overlay 24-pallet grid visualizer
// ═══════════════════════════════════════════════════════════════════════════════
function QcAROverlay24PalletGrid() {
  // 24 pallets in a 6×4 grid; random states
  const pallets = Array.from({ length: 24 }, (_, i) => {
    const state = i === 11 ? "current" : i === 4 ? "defect_critical" : i === 7 || i === 21 ? "defect_major" : i === 13 || i === 17 ? "defect_minor" : "pass";
    return { id: `P${(i + 1).toString().padStart(2, "0")}`, state };
  });
  const cellColor = (s: string) =>
    s === "current" ? "#22d3ee" :
    s === "defect_critical" ? "#f87171" :
    s === "defect_major" ? "#fbbf24" :
    s === "defect_minor" ? "#94a3b8" :
    "#10b981";
  const scanned = pallets.filter(p => p.state !== "current").length;
  const scanPct = Math.round((scanned / 24) * 100);
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      whileHover={{ scale: 1.005 }}
      transition={{ duration: 0.4 }}
      className="p-3.5 rounded-xl border border-[rgba(20,184,166,0.15)] bg-gradient-to-br from-cyan-950/15 to-transparent"
    >
      <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
        <h3 className="text-[11px] font-semibold text-slate-200 flex items-center gap-1.5">
          <Crosshair className="w-3.5 h-3.5 text-cyan-400" /> AR Overlay — 24-Pallet Grid
          <span className="text-[9px] text-slate-500 font-normal ml-1">(warehouse floor · HF ViT live)</span>
        </h3>
        <span className="text-[9px] font-mono text-cyan-300 bg-cyan-500/10 border border-cyan-500/20 px-2 py-0.5 rounded-full">{scanned}/24 · {scanPct}% scanned</span>
      </div>
      {/* 6×4 grid */}
      <div className="grid grid-cols-6 gap-1.5 p-2 rounded-lg bg-[rgba(2,6,23,0.4)] border border-[rgba(20,184,166,0.08)]">
        {pallets.map((p, i) => {
          const color = cellColor(p.state);
          return (
            <motion.div
              key={p.id}
              initial={{ opacity: 0, scale: 0.7 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.02 }}
              whileHover={{ scale: 1.1 }}
              className="aspect-square rounded-md flex flex-col items-center justify-center border-2 relative"
              style={{
                background: `${color}15`,
                borderColor: color,
                boxShadow: p.state === "current" ? `0 0 8px ${color}80` : "none",
              }}
            >
              <span className="text-[8px] font-mono font-bold" style={{ color }}>{p.id}</span>
              {p.state === "current" && (
                <motion.div
                  className="absolute inset-0 rounded-md border-2"
                  style={{ borderColor: color }}
                  animate={{ opacity: [0.4, 1, 0.4] }}
                  transition={{ duration: 1.5, repeat: Infinity }}
                />
              )}
              {p.state !== "pass" && p.state !== "current" && (
                <span className="text-[7px] mt-0.5" style={{ color }}>{p.state.split("_")[1][0].toUpperCase()}</span>
              )}
            </motion.div>
          );
        })}
      </div>
      {/* Legend */}
      <div className="flex items-center gap-3 mt-2 text-[9px] flex-wrap">
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-emerald-500" /> PASS</span>
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-cyan-400" /> CURRENT</span>
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-rose-400" /> CRITICAL</span>
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-amber-400" /> MAJOR</span>
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-slate-400" /> MINOR</span>
      </div>
    </motion.div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// POLISH — QC Agency Performance Leaderboard
// ═══════════════════════════════════════════════════════════════════════════════
function QcAgencyLeaderboard() {
  const agencies = [
    { rank: 1, name: "Cairo QC Services", gtid: "SGTX-EG-26-CQ5A-0019", score: 92, jobs: 184, avgTAT: "19.2h", disputeRate: "2.1%", accent: "#10b981", isUs: true },
    { rank: 2, name: "Alexandria Inspect", gtid: "SGTX-EG-26-CQ5A-0022", score: 88, jobs: 167, avgTAT: "20.8h", disputeRate: "3.4%", accent: "#22d3ee", isUs: false },
    { rank: 3, name: "Giza Quality Partners", gtid: "SGTX-EG-26-CQ5A-0031", score: 85, jobs: 142, avgTAT: "21.4h", disputeRate: "3.8%", accent: "#a78bfa", isUs: false },
    { rank: 4, name: "Suez Cargo Check", gtid: "SGTX-EG-26-CQ5A-0044", score: 81, jobs: 118, avgTAT: "22.9h", disputeRate: "4.7%", accent: "#f59e0b", isUs: false },
    { rank: 5, name: "Luxor Trade Verify", gtid: "SGTX-EG-26-CQ5A-0058", score: 76, jobs: 96, avgTAT: "24.1h", disputeRate: "6.2%", accent: "#f43f5e", isUs: false },
  ];
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      whileHover={{ scale: 1.005 }}
      transition={{ duration: 0.4 }}
      className="p-3.5 rounded-xl border border-[rgba(20,184,166,0.15)] bg-gradient-to-r from-teal-950/15 to-transparent"
    >
      <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
        <h3 className="text-[11px] font-semibold text-slate-200 flex items-center gap-1.5">
          <Trophy className="w-3.5 h-3.5 text-amber-400" /> QC Agency Performance Leaderboard
          <span className="text-[9px] text-slate-500 font-normal ml-1">(Egypt · rolling 30-day · composite score)</span>
        </h3>
        <span className="text-[9px] text-emerald-300 font-mono">You: rank #{agencies.find(a => a.isUs)?.rank}</span>
      </div>
      <div className="space-y-1.5">
        {agencies.map((a) => (
          <motion.div
            key={a.gtid}
            whileHover={{ scale: 1.01 }}
            transition={{ type: "spring", stiffness: 300, damping: 18 }}
            className={`p-2 rounded-lg border ${a.isUs ? "border-emerald-500/30 bg-emerald-500/5" : "border-[rgba(20,184,166,0.06)] bg-[rgba(255,255,255,0.02)]"}`}
          >
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-mono font-bold w-6 text-center" style={{ color: a.accent }}>#{a.rank}</span>
              <div className="flex-1 min-w-0">
                <p className="text-[10px] font-semibold text-white truncate">{a.name} {a.isUs && <span className="text-[9px] text-emerald-300">(you)</span>}</p>
                <p className="text-[9px] font-mono text-slate-500 truncate">{a.gtid}</p>
              </div>
              <div className="flex items-center gap-3 text-[9px] font-mono">
                <span className="text-slate-400">{a.jobs} jobs</span>
                <span className="text-amber-300">{a.avgTAT}</span>
                <span className="text-slate-400">{a.disputeRate}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="w-12 h-1.5 rounded-full bg-slate-700/50 overflow-hidden">
                  <motion.div
                    className="h-full rounded-full"
                    style={{ background: a.accent }}
                    initial={{ width: 0 }}
                    whileInView={{ width: `${a.score}%` }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.6 }}
                  />
                </div>
                <span className="text-[10px] font-mono font-bold w-8 text-right" style={{ color: a.accent }}>{a.score}</span>
              </div>
            </div>
          </motion.div>
        ))}
      </div>
    </motion.div>
  );
}
