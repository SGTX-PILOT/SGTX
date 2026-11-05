"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// Portal #5 — LAB (Laboratory) — Dashboard
// ═══════════════════════════════════════════════════════════════════════════════
//
// v18 spec refs:
//   §2.5.1  Smart Inbox (LAB-specific items)
//   §2.5.2  Trade Command Center (LAB metrics)
//   §16.8.7 / §16.8.6.5 LAB feature list
//   §16.1.3 Web-First device priority (no dedicated mobile app)

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Search, Bell, ChevronRight, ChevronDown, Zap, X,
  TrendingUp, TrendingDown, Minus, Check,
  Clock, FileSignature, ShieldCheck, QrCode, PenTool, UploadCloud, FlaskRound, AlertTriangle, Brain, ArrowRight, Timer,
} from "lucide-react";
import {
  LAB_TENANT, LAB_INBOX, LAB_SUMMARY_CARDS, LAB_QUICK_ACTIONS,
  LAB_HEALTH_SCORE, LAB_ACTIVE_JOBS, LAB_TESTING_JOBS, TEST_RESULTS,
  CERTIFICATES, LAB_PERFORMANCE, ACCREDITATIONS, EQUIPMENT,
  LAB_PORTAL_FEATURES, LAB_RECENT_ACTIVITY, LAB_INTEGRATIONS,
  LAB_RECENT_DECISIONS, LAB_SIDEBAR_ROLE,
} from "@/lib/sgtx/landing/portal-lab-data";
import { SectionHeading } from "./sections-foundation";
import { MRLComplianceMatrix, EquipmentCalibrationTracker, SampleChainOfCustody } from "./lab-add-ons";
import { SIDEBAR_ITEMS } from "@/lib/sgtx/landing/portal-buyer-data";
// AUDIT-FIX (dead quick actions) — honest wiring via live session + API check.
import { firePortalQuickAction } from "./portal-quick-action";

// AUDIT-FIX — quick actions perform a REAL outcome: ensureSession("lab") then
// a live authenticated GET /api/sgtx/dashboard; the toast reports the true
// HTTP result + row count. Primary actions (book-test, testing-jobs) open the
// full portal workspace at /portal.
const LAB_PRIMARY_ACTIONS = new Set(["book-test", "testing-jobs", "dashboard"]);
async function fireLabQuickAction(key: string, label: string) {
  await firePortalQuickAction({
    portalId: "lab",
    label,
    primary: LAB_PRIMARY_ACTIONS.has(key),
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
  return "bg-violet-400";
};

const integrationStatus = (s: string) => {
  if (s === "operational") return "text-emerald-300 bg-emerald-500/10";
  if (s === "degraded") return "text-amber-300 bg-amber-500/10";
  return "text-rose-300 bg-rose-500/10";
};

const testResultColor = (s: string) => {
  if (s === "compliant") return "bg-emerald-500/15 text-emerald-300";
  if (s === "non_compliant") return "bg-rose-500/15 text-rose-300";
  return "bg-amber-500/15 text-amber-300";
};

const certStatusColor = (s: string) => {
  if (s === "issued") return "bg-emerald-500/15 text-emerald-300";
  if (s === "pending") return "bg-amber-500/15 text-amber-300";
  return "bg-slate-500/15 text-slate-400";
};

const equipStatusColor = (s: string) => {
  if (s === "calibrated") return "bg-emerald-500/15 text-emerald-300";
  if (s === "calibration_due") return "bg-amber-500/15 text-amber-300";
  return "bg-rose-500/15 text-rose-300";
};

export function LabPortalDashboard() {
  const [activeTab, setActiveTab] = useState("smart-inbox");
  const [priorityFilter, setPriorityFilter] = useState<PriorityBand>("All");
  const [expandedInbox, setExpandedInbox] = useState<string | null>("INB-2026-0945");
  const [showFullDashboard, setShowFullDashboard] = useState(false);

  const filteredInbox = priorityFilter === "All"
    ? LAB_INBOX
    : LAB_INBOX.filter(i => i.band === priorityFilter);

  return (
    <section className="px-4 lg:px-6 py-8">
      <div className="max-w-[1400px] mx-auto">
        <SectionHeading
          kicker="§16.8.7 · Portal #5 — LAB (Laboratory)"
          title="LAB Dashboard — Live Preview"
          subtitle="The default post-login landing surface for an authenticated Laboratory (Nile Laboratories, GTID SGTX-EG-26-NL8B-0044, KYB Tier 3, ISO 17025:2017). Web-First device priority."
        />

        <div className="mt-4 mb-6 flex flex-wrap items-center gap-3">
          <button
            onClick={() => { setShowFullDashboard(!showFullDashboard); if (!showFullDashboard) { void fireLabQuickAction("dashboard", "Open Interactive Dashboard"); } }}
            className="flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white rounded-full transition-all hover:shadow-lg hover:shadow-violet-500/30"
            style={{ background: 'linear-gradient(135deg, #7c3aed, #4f46e5)' }}
          >
            {showFullDashboard ? <><X className="w-3.5 h-3.5" /> Collapse Full Dashboard</> : <><Zap className="w-3.5 h-3.5" /> Open Interactive Dashboard</>}
          </button>
          <span className="text-[10px] text-slate-500">
            LAB-specific: Testing Jobs, Result Submission (MRL validation), Certificates (Nafeza auto-trigger), Sample Tracking, Accreditations, Equipment Calibration.
          </span>
        </div>

        <AnimatePresence>
          {showFullDashboard && (
            <motion.div
              key="lab-dashboard"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.4 }}
              className="overflow-hidden"
            >
              <LabPortalFrame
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
            {LAB_PORTAL_FEATURES.map((f, i) => (
              <motion.div
                key={f.name}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.03 }}
                className="p-3 rounded-lg border border-[rgba(124,58,237,0.1)] bg-[rgba(15,23,42,0.5)]"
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
function LabPortalFrame({
  activeTab, setActiveTab, priorityFilter, setPriorityFilter,
  filteredInbox, expandedInbox, setExpandedInbox,
}: any) {
  return (
    <div className="rounded-2xl border border-[rgba(124,58,237,0.2)] bg-[rgba(2,6,23,0.9)] backdrop-blur-xl overflow-hidden shadow-2xl">
      {/* ── Global Header ─────────────────────────────────────────────── */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-[rgba(124,58,237,0.15)] bg-[rgba(2,6,23,0.95)]">
        <div className="flex items-center gap-3">
          <div className="w-7 h-7 flex items-center justify-center font-bold text-white text-xs rounded-md"
            style={{ background: 'linear-gradient(135deg, #7c3aed, #4f46e5)', clipPath: 'polygon(50% 0%, 93% 25%, 93% 75%, 50% 100%, 7% 75%, 7% 25%)' }}>
            S
          </div>
          <span className="text-xs font-bold text-white">SGTX</span>
        </div>

        <div className="hidden md:flex flex-1 max-w-md mx-4 relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-500" />
          <input
            placeholder="Search USTN, GTID, Sample ID, Test Panel, Certificate, Loom hash…"
            className="w-full pl-8 pr-3 py-1.5 text-[11px] text-slate-200 bg-[rgba(15,23,42,0.6)] border border-[rgba(124,58,237,0.12)] rounded-lg focus:outline-none focus:border-violet-400/40"
            aria-label="Universal search"
          />
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[9px] px-2 py-0.5 rounded-full bg-violet-500/15 text-violet-300 font-mono">LAB</span>
          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 font-mono">ISO 17025</span>
          <button className="relative p-1.5 text-slate-300 hover:text-white rounded-lg hover:bg-[rgba(124,58,237,0.08)]" aria-label="Notifications">
            <Bell className="w-4 h-4" />
            <span className="absolute -top-0.5 -right-0.5 w-4 h-4 text-[10px] font-bold text-white bg-red-500 rounded-full flex items-center justify-center">5</span>
          </button>
          <div className="w-7 h-7 rounded-full bg-gradient-to-br from-violet-500 to-indigo-500 flex items-center justify-center text-[10px] font-bold text-white">
            {LAB_TENANT.avatarInitials}
          </div>
        </div>
      </div>

      {/* ── Body: Sidebar + Main ───────────────────────────────────────── */}
      <div className="flex">
        {/* Sidebar */}
        <aside className="hidden md:flex flex-col w-52 lg:w-56 border-r border-[rgba(124,58,237,0.12)] bg-[rgba(2,6,23,0.6)] p-2 gap-0.5 max-h-[2000px] overflow-y-auto">
          <p className="text-[10px] text-slate-500 uppercase tracking-wider px-2 py-1.5 font-semibold">Common Tabs</p>
          {SIDEBAR_ITEMS.map((item: any) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                onClick={() => setActiveTab(item.label.toLowerCase().replace(/\s/g, "-"))}
                className={`flex items-center gap-2 px-2.5 py-1.5 text-[11px] rounded-lg transition-all text-left border ${
                  activeTab === item.label.toLowerCase().replace(/\s/g, "-")
                    ? "bg-violet-500/15 text-violet-200 border-violet-400/30"
                    : "text-slate-300 hover:bg-[rgba(124,58,237,0.06)] hover:text-white border-transparent"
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
          <p className="text-[10px] text-slate-500 uppercase tracking-wider px-2 py-1.5 font-semibold mt-2">LAB Role</p>
          {LAB_SIDEBAR_ROLE.map((item: any) => {
            const Icon = item.icon;
            return (
              <button key={item.label} className="flex items-center gap-2 px-2.5 py-1.5 text-[11px] rounded-lg text-slate-300 hover:bg-[rgba(124,58,237,0.06)] hover:text-white transition-all text-left border border-transparent">
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="flex-1 truncate">{item.label}</span>
              </button>
            );
          })}

          {/* Tenant card */}
          <div className="mt-auto p-2 rounded-lg bg-[rgba(15,23,42,0.6)] border border-[rgba(124,58,237,0.1)]">
            <p className="text-[9px] text-slate-400 truncate">{LAB_TENANT.name}</p>
            <p className="text-[10px] font-mono text-violet-300 truncate">{LAB_TENANT.gtid}</p>
            <div className="flex items-center gap-1 mt-1 flex-wrap">
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-mono">T{LAB_TENANT.kybTier}</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-300 font-mono">{LAB_TENANT.role}</span>
            </div>
            <div className="flex items-center gap-1 mt-1 text-[10px] text-slate-500 flex-wrap">
              <span className="text-emerald-300">{LAB_TENANT.accreditation.split(":")[0]}</span>
              <span>·</span>
              <span>{LAB_TENANT.accreditedTests} tests</span>
            </div>
          </div>
        </aside>

        {/* Main content */}
        <div className="flex-1 p-3 lg:p-4 space-y-4 max-w-full overflow-x-hidden">
          <LabWelcomeBar />

          {/* POLISH: Lab Accreditation Badge (ISO 17025 + GFSI) */}
          <LabAccreditationBadge />

          {/* POLISH: Quick Actions Strip (Book Test, Upload Results, Issue Certificate, QES Sign) */}
          <LabQuickActionsStrip />

          {/* ADD-ONS: MRL Matrix + Equipment Calibration + Chain of Custody */}
          <MRLComplianceMatrix />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <EquipmentCalibrationTracker />
            <SampleChainOfCustody />
          </div>

          {/* POLISH: Improved Sample Chain-of-Custody Visualizer (v2 with checkpoints + timeline) */}
          <LabChainOfCustodyV2 />

          {/* Summary cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {LAB_SUMMARY_CARDS.map((c) => {
              const Icon = c.icon;
              const TrendIcon = c.trend === "up" ? TrendingUp : c.trend === "down" ? TrendingDown : Minus;
              return (
                <motion.div
                  key={c.label}
                  whileHover={{ scale: 1.02 }}
                  transition={{ type: "spring", stiffness: 300, damping: 20 }}
                  className="p-2.5 rounded-lg border border-[rgba(124,58,237,0.1)] bg-[rgba(15,23,42,0.6)] cursor-default"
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

          {/* POLISH: Turnaround Time metric card (24h target) */}
          <LabTurnaroundTimeCard />

          {/* POLISH: Test Queue with status badges */}
          <LabTestQueueCard />

          {/* POLISH: Mandatory Tests checklist (EU MRL per commodity) */}
          <LabMandatoryTestsChecklist />

          {/* POLISH: AI footer */}
          <LabAIFooter />

          {/* Quick actions */}
          <div>
            <h3 className="text-[11px] font-semibold text-slate-300 mb-2 flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-violet-400" /> Quick Actions (LAB role aware, max 8)
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {LAB_QUICK_ACTIONS.map((a) => {
                const Icon = a.icon;
                return (
                  <button key={a.key} onClick={() => fireLabQuickAction(a.key, a.label)} className="p-2.5 rounded-lg border border-[rgba(124,58,237,0.1)] bg-[rgba(15,23,42,0.5)] hover:border-[rgba(124,58,237,0.3)] hover:bg-[rgba(30,41,59,0.6)] transition-all text-left group">
                    <div className="flex items-center justify-between mb-1">
                      <Icon className="w-4 h-4 text-violet-300 group-hover:scale-110 transition-transform" />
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

          {/* Smart Inbox (LAB-specific) */}
          <LabSmartInbox
            filteredInbox={filteredInbox}
            priorityFilter={priorityFilter}
            setPriorityFilter={setPriorityFilter}
            expandedInbox={expandedInbox}
            setExpandedInbox={setExpandedInbox}
          />

          {/* Testing Jobs (sample tracking) */}
          <TestingJobsPanel />

          {/* Two-column: Test Results (MRL validation) + Certificates */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <TestResultsCard />
            <CertificatesCard />
          </div>

          {/* Active Jobs table */}
          <LabActiveJobsTable />

          {/* Two-column: Accreditations + Equipment Calibration */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <AccreditationsCard />
            <EquipmentCalibrationCard />
          </div>

          {/* Two-column: Health Score + Performance */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <LabHealthScoreCard />
            <LabPerformanceCard />
          </div>

          {/* Two-column: Integrations + Activity */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <LabIntegrationsCard />
            <LabActivityFeed />
          </div>

          {/* Governor Decisions */}
          <LabDecisionsPanel />
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// WELCOME BAR + HEALTH GAUGE
// ═══════════════════════════════════════════════════════════════════════════════
function LabWelcomeBar() {
  const health = LAB_HEALTH_SCORE.total;
  const circumference = 2 * Math.PI * 28;
  const offset = circumference - (health / 100) * circumference;
  const healthColor = health >= 80 ? "#10b981" : health >= 60 ? "#f59e0b" : "#ef4444";

  return (
    <div className="p-4 rounded-xl border border-[rgba(124,58,237,0.15)] bg-gradient-to-r from-violet-950/30 to-indigo-950/20 flex items-center gap-4 flex-wrap">
      <div className="flex-1 min-w-0">
        <p className="text-[10px] text-slate-400">Welcome back,</p>
        <h3 className="text-sm font-bold text-white truncate">{LAB_TENANT.name}</h3>
        <div className="flex items-center gap-2 mt-1 flex-wrap">
          <span className="text-[9px] font-mono text-violet-300">{LAB_TENANT.gtid}</span>
          <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-mono">KYB T{LAB_TENANT.kybTier}</span>
          <span className="text-[9px] px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-300 font-mono">{LAB_TENANT.role}</span>
          <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-mono">{LAB_TENANT.accreditation}</span>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <div className="relative w-20 h-20">
          <svg className="w-20 h-20 -rotate-90" viewBox="0 0 64 64">
            <circle cx="32" cy="32" r="28" fill="none" stroke="rgba(124,58,237,0.1)" strokeWidth="6" />
            <circle cx="32" cy="32" r="28" fill="none" stroke={healthColor} strokeWidth="6" strokeLinecap="round" strokeDasharray={circumference} strokeDashoffset={offset} style={{ transition: "stroke-dashoffset 1s ease" }} />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-lg font-bold text-white">{health}</span>
            <span className="text-[10px] text-slate-500">HEALTH</span>
          </div>
        </div>
        <div className="hidden sm:block">
          <p className="text-[10px] font-semibold text-slate-300">Trade Health Score</p>
          <p className="text-[9px] text-slate-500">LAB composite (0–100)</p>
          <p className="text-[9px] text-emerald-400 mt-1">● Excellent (93 trust)</p>
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// SMART INBOX (LAB-specific)
// ═══════════════════════════════════════════════════════════════════════════════
function LabSmartInbox({ filteredInbox, priorityFilter, setPriorityFilter, expandedInbox, setExpandedInbox }: any) {
  return (
    <div>
      <div className="flex items-center justify-between mb-2 flex-wrap gap-2">
        <h3 className="text-[11px] font-semibold text-slate-300 flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 bg-violet-400 rounded-full animate-pulse" />
          Smart Inbox — LAB-Specific Items
          <span className="text-[9px] text-slate-500 font-normal">(§2.5.1 · 4-part: WHAT / WHY / DEADLINE / ACTION)</span>
        </h3>
        <div className="flex items-center gap-1">
          {(["All", "High", "Medium", "Low"] as PriorityBand[]).map(b => (
            <button key={b} onClick={() => setPriorityFilter(b)} className={`px-2 py-0.5 text-[9px] font-medium rounded-full border transition-all ${priorityFilter === b ? "bg-violet-500/20 border-violet-400/40 text-violet-200" : "bg-[rgba(15,23,42,0.5)] border-[rgba(124,58,237,0.1)] text-slate-400 hover:text-slate-200"}`}>
              {b}
              <span className="ml-0.5 text-[10px] text-slate-500">{b === "All" ? LAB_INBOX.length : LAB_INBOX.filter(i => i.band === b).length}</span>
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
              <button onClick={() => setExpandedInbox(expanded ? null : item.id)} className="w-full flex items-start gap-2 p-2.5 text-left hover:bg-[rgba(124,58,237,0.04)] transition-colors">
                <div className="w-7 h-7 rounded-md bg-[rgba(124,58,237,0.1)] flex items-center justify-center shrink-0">
                  <Icon className="w-3.5 h-3.5 text-violet-300" />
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
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }} className="overflow-hidden border-t border-[rgba(124,58,237,0.06)]">
                    <div className="p-2.5 grid grid-cols-1 sm:grid-cols-4 gap-2 text-[10px]">
                      <div><p className="text-[10px] text-slate-500 uppercase tracking-wider font-bold mb-0.5">WHAT</p><p className="text-slate-200 leading-relaxed">{item.what}</p></div>
                      <div><p className="text-[10px] text-slate-500 uppercase tracking-wider font-bold mb-0.5">WHY</p><p className="text-slate-400 leading-relaxed">{item.why}</p></div>
                      <div><p className="text-[10px] text-slate-500 uppercase tracking-wider font-bold mb-0.5">DEADLINE</p><p className="text-amber-300 leading-relaxed font-mono">{item.deadline}</p>{item.ustn && <p className="text-[9px] text-violet-300 font-mono mt-1">{item.ustn}</p>}</div>
                      <div className="flex flex-col gap-1">
                        <p className="text-[10px] text-slate-500 uppercase tracking-wider font-bold mb-0.5">ACTION</p>
                        <button className="flex items-center gap-1 px-2 py-1 text-[10px] font-semibold text-white rounded-md bg-gradient-to-r from-violet-500 to-indigo-500 hover:shadow-lg hover:shadow-violet-500/30 transition-all">{item.action} <ChevronRight className="w-3 h-3" /></button>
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
// TESTING JOBS (sample tracking)
// ═══════════════════════════════════════════════════════════════════════════════
function TestingJobsPanel() {
  return (
    <div>
      <h3 className="text-[11px] font-semibold text-slate-300 mb-2 flex items-center gap-1.5">
        <FlaskConical className="w-3.5 h-3.5 text-violet-400" /> Testing Jobs — Sample Tracking
        <span className="text-[9px] text-slate-500 font-normal">(§16.8.7 · chain-of-custody + test panels)</span>
      </h3>
      <div className="space-y-2">
        {LAB_TESTING_JOBS.map((job, i) => (
          <motion.div key={job.id} initial={{ opacity: 0, y: 10 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.05 }} className="p-3 rounded-lg border border-[rgba(124,58,237,0.12)] bg-[rgba(15,23,42,0.5)]">
            <div className="flex items-start justify-between gap-2 mb-2 flex-wrap">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[10px] font-mono text-slate-500">{job.id}</span>
                  <span className="text-[11px] font-semibold text-white">{job.seller}</span>
                </div>
                <p className="text-[10px] text-slate-400 mt-0.5">{job.commodity}</p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button className="px-2.5 py-1 text-[10px] font-semibold text-white rounded-md bg-emerald-500/20 border border-emerald-400/30 text-emerald-200 hover:bg-emerald-500/30 transition-all">Submit Results</button>
                <button className="px-2.5 py-1 text-[10px] font-semibold text-white rounded-md bg-violet-500/20 border border-violet-400/30 text-violet-200 hover:bg-violet-500/30 transition-all">View Details</button>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px]">
              <div><p className="text-[10px] text-slate-500 uppercase tracking-wider">Test Panel</p><p className="text-slate-300">{job.testPanel}</p></div>
              <div><p className="text-[10px] text-slate-500 uppercase tracking-wider">Analytes</p><p className="text-violet-300 font-mono">{job.analytes}</p></div>
              <div><p className="text-[10px] text-slate-500 uppercase tracking-wider">Fee</p><p className="text-emerald-300 font-mono">{job.fee}</p></div>
              <div><p className="text-[10px] text-slate-500 uppercase tracking-wider">USTN</p><p className="text-slate-400 font-mono text-[9px]">{job.ustn}</p></div>
            </div>
            <div className="mt-2 pt-2 border-t border-[rgba(124,58,237,0.06)]">
              <p className="text-[9px] text-slate-400">{job.sampleStatus}</p>
              <div className="flex items-center justify-between mt-1 text-[9px] text-slate-500">
                <span>Received {job.receivedAt}</span>
                <span className="text-amber-400 font-mono">⏱ {job.deadline}</span>
              </div>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// TEST RESULTS (MRL validation) + CERTIFICATES
// ═══════════════════════════════════════════════════════════════════════════════
function TestResultsCard() {
  return (
    <div className="p-3.5 rounded-xl border border-[rgba(124,58,237,0.12)] bg-[rgba(15,23,42,0.6)]">
      <h3 className="text-[11px] font-semibold text-slate-200 mb-3 flex items-center gap-1.5">
        <Scale className="w-3.5 h-3.5 text-violet-400" /> MRL Validation — Test Results
        <span className="text-[9px] text-slate-500 font-normal ml-1">(EU Regulation 396/2005)</span>
      </h3>
      <div className="overflow-x-auto max-h-64 overflow-y-auto rounded-lg border border-[rgba(124,58,237,0.08)]">
        <table className="w-full text-[10px]">
          <thead className="sticky top-0 bg-[rgba(2,6,23,0.95)] backdrop-blur">
            <tr className="text-left text-slate-400">
              <th className="px-2 py-1.5 font-medium">Analyte</th>
              <th className="px-2 py-1.5 font-medium">EU MRL</th>
              <th className="px-2 py-1.5 font-medium">Detected</th>
              <th className="px-2 py-1.5 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {TEST_RESULTS.map((r) => (
              <tr key={r.analyte} className="border-t border-[rgba(124,58,237,0.06)]">
                <td className="px-2 py-1.5 text-slate-200">{r.analyte}</td>
                <td className="px-2 py-1.5 text-slate-400 font-mono text-[9px]">{r.euMrl}</td>
                <td className="px-2 py-1.5 text-slate-300 font-mono text-[9px]">{r.detected}</td>
                <td className="px-2 py-1.5">
                  <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${testResultColor(r.status)}`}>{r.status.replace("_", " ")}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[9px] text-rose-300 mt-2 font-semibold">⚠ 2/14 non-compliant: Chlorpyrifos (8× EU MRL), Malathion (2.5× EU MRL). Conditional QC hold raised.</p>
    </div>
  );
}

function CertificatesCard() {
  return (
    <div className="p-3.5 rounded-xl border border-[rgba(124,58,237,0.12)] bg-[rgba(15,23,42,0.6)]">
      <h3 className="text-[11px] font-semibold text-slate-200 mb-3 flex items-center gap-1.5">
        <FileSignature className="w-3.5 h-3.5 text-violet-400" /> Certificates — Nafeza Auto-Trigger
        <span className="text-[9px] text-slate-500 font-normal ml-1">(§16.8.7)</span>
      </h3>
      <div className="space-y-1.5">
        {CERTIFICATES.map((c) => (
          <div key={c.id} className="p-2 rounded-lg bg-[rgba(255,255,255,0.02)] border border-[rgba(124,58,237,0.06)]">
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center gap-2">
                <span className="text-[9px] font-mono text-slate-500">{c.id}</span>
                <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${certStatusColor(c.status)}`}>{c.status}</span>
              </div>
              <span className="text-[10px] text-slate-500">{c.timestamp}</span>
            </div>
            <p className="text-[10px] font-semibold text-white">{c.type}</p>
            <p className="text-[9px] text-violet-300 font-mono mt-0.5">{c.ustn}</p>
            <div className="flex items-center gap-2 text-[9px] text-slate-400 mt-0.5 flex-wrap">
              <span>Trigger: {c.trigger}</span>
              {c.nafeza === "auto-propagated" && <span className="text-emerald-400">✓ Nafeza propagated</span>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// ACTIVE JOBS TABLE (LAB-filtered)
// ═══════════════════════════════════════════════════════════════════════════════
function LabActiveJobsTable() {
  return (
    <div>
      <h3 className="text-[11px] font-semibold text-slate-300 mb-2">Active Testing Jobs — LAB-Filtered Columns</h3>
      <div className="overflow-x-auto max-h-72 overflow-y-auto rounded-lg border border-[rgba(124,58,237,0.1)]">
        <table className="w-full text-[10px]">
          <thead className="sticky top-0 bg-[rgba(2,6,23,0.95)] backdrop-blur">
            <tr className="text-left text-slate-400">
              <th className="px-2.5 py-1.5 font-medium">USTN</th>
              <th className="px-2.5 py-1.5 font-medium">Seller</th>
              <th className="px-2.5 py-1.5 font-medium">Test Panel</th>
              <th className="px-2.5 py-1.5 font-medium">Result</th>
              <th className="px-2.5 py-1.5 font-medium">Certificate</th>
              <th className="px-2.5 py-1.5 font-medium">Health</th>
            </tr>
          </thead>
          <tbody>
            {LAB_ACTIVE_JOBS.map((t) => (
              <tr key={t.ustn} className="border-t border-[rgba(124,58,237,0.06)] hover:bg-[rgba(124,58,237,0.04)] cursor-pointer">
                <td className="px-2.5 py-1.5 font-mono text-violet-300 text-[9px]">{t.ustn}</td>
                <td className="px-2.5 py-1.5 text-slate-200 text-[9px]">{t.seller}</td>
                <td className="px-2.5 py-1.5 text-slate-300 text-[9px]">{t.testPanel}</td>
                <td className="px-2.5 py-1.5 text-[9px]">
                  {t.status === "completed" ? <span className="text-emerald-300">{t.result}</span> :
                   t.status === "conditional" ? <span className="text-amber-300">{t.result}</span> :
                   t.status === "testing" ? <span className="text-violet-300">{t.result}</span> :
                   <span className="text-slate-500">{t.result}</span>}
                </td>
                <td className="px-2.5 py-1.5 text-slate-400 text-[9px]">{t.certificate}</td>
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
// ACCREDITATIONS + EQUIPMENT CALIBRATION
// ═══════════════════════════════════════════════════════════════════════════════
function AccreditationsCard() {
  return (
    <div className="p-3.5 rounded-xl border border-[rgba(124,58,237,0.12)] bg-[rgba(15,23,42,0.6)]">
      <h3 className="text-[11px] font-semibold text-slate-200 mb-3 flex items-center gap-1.5">
        <Award className="w-3.5 h-3.5 text-violet-400" /> Accreditations
        <span className="text-[9px] text-slate-500 font-normal ml-1">(§4.9 · annual renewal)</span>
      </h3>
      <div className="space-y-1.5">
        {ACCREDITATIONS.map((a) => (
          <div key={a.name} className="p-2 rounded-lg bg-[rgba(255,255,255,0.02)] border border-[rgba(124,58,237,0.06)]">
            <div className="flex items-center justify-between mb-1">
              <p className="text-[10px] font-semibold text-white">{a.name}</p>
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 font-medium">{a.status}</span>
            </div>
            <p className="text-[9px] text-slate-400">{a.issuer}</p>
            <p className="text-[9px] text-slate-400 mt-0.5">{a.scope}</p>
            <div className="flex items-center justify-between mt-1 text-[9px]">
              <span className="text-slate-500">Valid until: <span className="text-slate-300 font-mono">{a.valid}</span></span>
              <span className={`font-mono ${parseInt(a.renewal) < 90 ? "text-amber-400" : "text-emerald-400"}`}>{a.renewal} to renew</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function EquipmentCalibrationCard() {
  return (
    <div className="p-3.5 rounded-xl border border-[rgba(124,58,237,0.12)] bg-[rgba(15,23,42,0.6)]">
      <h3 className="text-[11px] font-semibold text-slate-200 mb-3 flex items-center gap-1.5">
        <Microscope className="w-3.5 h-3.5 text-violet-400" /> Equipment Calibration
        <span className="text-[9px] text-slate-500 font-normal ml-1">(§16.8.7)</span>
      </h3>
      <div className="space-y-1.5">
        {EQUIPMENT.map((e) => (
          <div key={e.name} className="p-2 rounded-lg bg-[rgba(255,255,255,0.02)] border border-[rgba(124,58,237,0.06)]">
            <div className="flex items-center justify-between mb-1">
              <p className="text-[10px] font-semibold text-white">{e.name}</p>
              <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${equipStatusColor(e.status)}`}>{e.status.replace("_", " ")}</span>
            </div>
            <p className="text-[9px] text-slate-400">{e.purpose}</p>
            <div className="flex items-center justify-between mt-1 text-[9px]">
              <span className="text-slate-500">Last: <span className="text-slate-300 font-mono">{e.lastCal}</span></span>
              <span className="text-slate-500">Next: <span className="text-amber-300 font-mono">{e.nextCal}</span></span>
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
function LabHealthScoreCard() {
  return (
    <div className="p-3.5 rounded-xl border border-[rgba(124,58,237,0.12)] bg-[rgba(15,23,42,0.6)]">
      <h3 className="text-[11px] font-semibold text-slate-200 mb-3">Trade Health Score Breakdown <span className="text-[9px] text-slate-500 font-normal">(§16.13.8)</span></h3>
      <div className="space-y-2">
        {LAB_HEALTH_SCORE.components.map((c) => {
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
      <div className="mt-3 pt-2 border-t border-[rgba(124,58,237,0.08)] flex items-center justify-between">
        <span className="text-[10px] text-slate-400">Composite Total</span>
        <span className="text-lg font-black text-emerald-300">{LAB_HEALTH_SCORE.total}</span>
      </div>
    </div>
  );
}

function LabPerformanceCard() {
  return (
    <div className="p-3.5 rounded-xl border border-[rgba(124,58,237,0.12)] bg-[rgba(15,23,42,0.6)]">
      <h3 className="text-[11px] font-semibold text-slate-200 mb-3">Performance Dashboard <span className="text-[9px] text-slate-500 font-normal">(§16.8.7)</span></h3>
      <div className="space-y-1.5">
        {LAB_PERFORMANCE.metrics.map((m) => {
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
      <div className="mt-2 pt-2 border-t border-[rgba(124,58,237,0.08)]">
        <p className="text-[10px] text-emerald-300 font-semibold">● {LAB_PERFORMANCE.trend}</p>
        <p className="text-[9px] text-slate-400 mt-0.5">{LAB_PERFORMANCE.percentile}</p>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// INTEGRATIONS + ACTIVITY + DECISIONS
// ═══════════════════════════════════════════════════════════════════════════════
function LabIntegrationsCard() {
  return (
    <div className="p-3.5 rounded-xl border border-[rgba(124,58,237,0.12)] bg-[rgba(15,23,42,0.6)]">
      <h3 className="text-[11px] font-semibold text-slate-200 mb-3">External Integrations Health <span className="text-[9px] text-slate-500 font-normal">(aggregated every 10s)</span></h3>
      <div className="space-y-1.5">
        {LAB_INTEGRATIONS.map((int) => {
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

function LabActivityFeed() {
  return (
    <div className="p-3.5 rounded-xl border border-[rgba(124,58,237,0.12)] bg-[rgba(15,23,42,0.6)]">
      <h3 className="text-[11px] font-semibold text-slate-200 mb-3">Recent Activity <span className="text-[9px] text-slate-500 font-normal">(real-time via NATS)</span></h3>
      <div className="space-y-2 max-h-60 overflow-y-auto">
        {LAB_RECENT_ACTIVITY.map((e, i) => (
          <div key={i} className="flex items-start gap-2">
            <span className={`w-1.5 h-1.5 rounded-full mt-1.5 shrink-0 ${activityColor(e.type)}`} />
            <div className="flex-1 min-w-0">
              <p className="text-[10px] text-slate-300 leading-relaxed">
                <span className="font-semibold text-white">{e.actor}</span> {e.action} <span className="font-mono text-violet-300 text-[9px]">{e.target}</span>
              </p>
              <p className="text-[10px] text-slate-500">{e.time}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function LabDecisionsPanel() {
  return (
    <div className="p-3.5 rounded-xl border border-[rgba(124,58,237,0.12)] bg-[rgba(15,23,42,0.6)]">
      <h3 className="text-[11px] font-semibold text-slate-200 mb-3">Recent Governor Decisions <span className="text-[9px] text-slate-500 font-normal">(plain-language §3.5.8)</span></h3>
      <div className="space-y-2">
        {LAB_RECENT_DECISIONS.map((d, i) => (
          <div key={i} className="p-2 rounded-lg bg-[rgba(255,255,255,0.02)] border border-[rgba(124,58,237,0.06)]">
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center gap-1.5">
                <span className="text-[9px] font-mono font-bold text-emerald-300">{d.gate}</span>
                <span className="text-[10px] text-slate-200">{d.type}</span>
              </div>
              <span className={`text-[9px] px-1.5 py-0.5 rounded-full border font-bold ${verdictColor(d.verdict)}`}>{d.verdict}</span>
            </div>
            <p className="text-[9px] text-violet-300 font-mono mb-1">{d.ustn}</p>
            <p className="text-[10px] text-slate-400 leading-relaxed">{d.reason}</p>
            <p className="text-[10px] text-slate-500 mt-1">{d.timestamp}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// POLISH — Lab Accreditation Badge (ISO 17025 + GFSI)
// ═══════════════════════════════════════════════════════════════════════════════
function LabAccreditationBadge() {
  const items = [
    { name: "ISO/IEC 17025:2017", issuer: "EGAC", status: "ACTIVE", valid: "2027-04-18", color: "emerald" },
    { name: "GFSI Recognised", issuer: "GFSI Bv", status: "ACTIVE", valid: "2026-12-31", color: "violet" },
    { name: "EPA 40 CFR Part 180", issuer: "US EPA", status: "ACTIVE", valid: "2027-01-15", color: "cyan" },
    { name: "Codex Alimentarius", issuer: "FAO/WHO", status: "RENEWAL_DUE", valid: "2026-11-30", color: "amber" },
  ];
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      whileHover={{ scale: 1.005 }}
      transition={{ duration: 0.4 }}
      className="p-3.5 rounded-xl border border-[rgba(124,58,237,0.18)] bg-gradient-to-r from-violet-950/20 to-indigo-950/10"
    >
      <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
        <h3 className="text-[11px] font-semibold text-slate-200 flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-violet-400" /> Lab Accreditation & Standards Compliance
          <span className="text-[9px] text-slate-500 font-normal ml-1">(§4.9 · annual renewal, EGAC-recognised)</span>
        </h3>
        <span className="text-[9px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 font-mono border border-emerald-500/30">
          ● ACCREDITED · 4 standards
        </span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
        {items.map((a) => (
          <motion.div
            key={a.name}
            whileHover={{ scale: 1.02 }}
            transition={{ type: "spring", stiffness: 300, damping: 18 }}
            className="p-2 rounded-lg bg-[rgba(255,255,255,0.02)] border border-[rgba(124,58,237,0.08)]"
          >
            <div className="flex items-center justify-between mb-0.5">
              <p className="text-[10px] font-semibold text-white truncate">{a.name}</p>
              <span
                className={`text-[9px] px-1.5 py-0.5 rounded-full font-mono font-bold ${
                  a.status === "ACTIVE"
                    ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/20"
                    : "bg-amber-500/15 text-amber-300 border border-amber-500/20"
                }`}
              >
                {a.status}
              </span>
            </div>
            <p className="text-[9px] text-slate-400">{a.issuer}</p>
            <p className="text-[9px] text-slate-500 font-mono mt-0.5">valid → {a.valid}</p>
          </motion.div>
        ))}
      </div>
    </motion.div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// POLISH — Quick Actions Strip (Book Test, Upload Results, Issue Certificate, QES Sign)
// ═══════════════════════════════════════════════════════════════════════════════
function LabQuickActionsStrip() {
  const actions = [
    { key: "book-test", label: "Book Test", icon: FlaskRound, accent: "violet", spec: "§16.8.7" },
    { key: "upload-results", label: "Upload Results", icon: UploadCloud, accent: "cyan", spec: "§16.8.7" },
    { key: "issue-cert", label: "Issue Certificate", icon: FileSignature, accent: "emerald", spec: "§16.8.7" },
    { key: "qes-sign", label: "QES Sign", icon: PenTool, accent: "amber", spec: "§9.4" },
  ];
  const accentMap: Record<string, string> = {
    violet: "from-violet-500/20 to-violet-500/5 border-violet-400/30 text-violet-200 hover:border-violet-400/60",
    cyan: "from-cyan-500/20 to-cyan-500/5 border-cyan-400/30 text-cyan-200 hover:border-cyan-400/60",
    emerald: "from-emerald-500/20 to-emerald-500/5 border-emerald-400/30 text-emerald-200 hover:border-emerald-400/60",
    amber: "from-amber-500/20 to-amber-500/5 border-amber-400/30 text-amber-200 hover:border-amber-400/60",
  };
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.4 }}
      className="p-3 rounded-xl border border-[rgba(124,58,237,0.12)] bg-[rgba(15,23,42,0.55)]"
    >
      <div className="flex items-center justify-between mb-2 flex-wrap gap-2">
        <h3 className="text-[11px] font-semibold text-slate-200 flex items-center gap-1.5">
          <Zap className="w-3.5 h-3.5 text-violet-400" /> Quick Actions Strip
          <span className="text-[9px] text-slate-500 font-normal ml-1">(1-click · LAB role aware)</span>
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
              onClick={() => fireLabQuickAction(a.key, a.label)}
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
// POLISH — Improved Sample Chain-of-Custody Visualizer (v2)
// ═══════════════════════════════════════════════════════════════════════════════
function LabChainOfCustodyV2() {
  const checkpoints = [
    { step: 1, label: "Sample Collection", actor: "Inspector · Cairo", ts: "T-26h", temp: "21.4°C", status: "done" },
    { step: 2, label: "Sealed QR Tag", actor: "Inspector · Cairo", ts: "T-26h", temp: "21.4°C", status: "done" },
    { step: 3, label: "Cold-Chain Transit", actor: "DHL Cold Chain", ts: "T-22h → T-4h", temp: "4.2°C", status: "done" },
    { step: 4, label: "Lab Receipt + Scan", actor: "Nile Lab · Receiving", ts: "T-3h", temp: "4.0°C", status: "current" },
    { step: 5, label: "Aliquot + LIMS Ingest", actor: "Lab Tech · Panel 8E", ts: "pending", temp: "—", status: "pending" },
    { step: 6, label: "GC-MS Run + Result", actor: "Analyst · GC-MS-3", ts: "pending", temp: "—", status: "pending" },
    { step: 7, label: "QES Sign + Cert Issue", actor: "Lab Director", ts: "pending", temp: "—", status: "pending" },
  ];
  const statusColor = (s: string) =>
    s === "done" ? "#10b981" : s === "current" ? "#a78bfa" : "#64748b";
  const doneCount = checkpoints.filter(c => c.status === "done").length;
  const pct = (doneCount / checkpoints.length) * 100;
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      whileHover={{ scale: 1.005 }}
      transition={{ duration: 0.4 }}
      className="p-3.5 rounded-xl border border-[rgba(124,58,237,0.15)] bg-gradient-to-br from-violet-950/15 to-transparent"
    >
      <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
        <h3 className="text-[11px] font-semibold text-slate-200 flex items-center gap-1.5">
          <ArrowRight className="w-3.5 h-3.5 text-violet-400" /> Sample Chain-of-Custody Visualizer (v2)
          <span className="text-[9px] text-slate-500 font-normal ml-1">(7-checkpoint timeline · QR-sealed · cold-chain)</span>
        </h3>
        <span className="text-[9px] font-mono text-violet-300 bg-violet-500/10 border border-violet-500/20 px-2 py-0.5 rounded-full">
          {doneCount}/{checkpoints.length} sealed · {pct.toFixed(0)}%
        </span>
      </div>

      {/* Horizontal timeline */}
      <div className="relative overflow-x-auto pb-2">
        <div className="flex items-center min-w-[640px] lg:min-w-0">
          {checkpoints.map((c, i) => {
            const color = statusColor(c.status);
            return (
              <div key={c.step} className="flex items-center flex-1 last:flex-none">
                <motion.div
                  initial={{ opacity: 0, scale: 0.8 }}
                  whileInView={{ opacity: 1, scale: 1 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.06 }}
                  className="flex flex-col items-center text-center w-24 shrink-0"
                >
                  <div
                    className="w-7 h-7 rounded-full flex items-center justify-center border-2 shrink-0"
                    style={{
                      background: `${color}25`,
                      borderColor: color,
                      boxShadow: c.status === "current" ? `0 0 10px ${color}80` : "none",
                    }}
                  >
                    {c.status === "done" ? (
                      <Check className="w-3 h-3" style={{ color }} />
                    ) : c.status === "current" ? (
                      <motion.div
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ background: color }}
                        animate={{ scale: [1, 1.6, 1] }}
                        transition={{ duration: 1.4, repeat: Infinity }}
                      />
                    ) : (
                      <span className="text-[9px] font-mono" style={{ color }}>{c.step}</span>
                    )}
                  </div>
                  <p className="text-[9px] font-semibold text-white mt-1 leading-tight">{c.label}</p>
                  <p className="text-[8px] text-slate-500 font-mono">{c.actor}</p>
                  <p className="text-[8px] text-amber-300 font-mono">{c.ts}</p>
                  <p className="text-[8px] text-cyan-300 font-mono">{c.temp}</p>
                </motion.div>
                {i < checkpoints.length - 1 && (
                  <div className="flex-1 h-0.5 mx-1 rounded-full" style={{ background: `${statusColor(checkpoints[i+1].status === "done" ? "done" : "current")}40` }} />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Integrity footer */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-3">
        <div className="p-2 rounded-lg border border-[rgba(124,58,237,0.08)] bg-[rgba(255,255,255,0.02)]">
          <p className="text-[9px] text-slate-500 uppercase tracking-wider">Integrity Hash</p>
          <p className="text-[9px] font-mono text-emerald-300 truncate">0x7f3a9e2c…b8d1</p>
        </div>
        <div className="p-2 rounded-lg border border-[rgba(124,58,237,0.08)] bg-[rgba(255,255,255,0.02)]">
          <p className="text-[9px] text-slate-500 uppercase tracking-wider">QR Tag</p>
          <p className="text-[9px] font-mono text-violet-300 truncate">SGTX-QR-LAB-NL8B-044</p>
        </div>
        <div className="p-2 rounded-lg border border-[rgba(124,58,237,0.08)] bg-[rgba(255,255,255,0.02)]">
          <p className="text-[9px] text-slate-500 uppercase tracking-wider">Temp Breaches</p>
          <p className="text-[9px] font-mono text-emerald-300">0 breaches · 4.0–4.2°C</p>
        </div>
      </div>
    </motion.div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// POLISH — Turnaround Time metric card (24h target)
// ═══════════════════════════════════════════════════════════════════════════════
function LabTurnaroundTimeCard() {
  const tat = 18.4; // current avg
  const target = 24; // 24h target
  const pct = (tat / target) * 100;
  const onTrack = tat <= target;
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      whileHover={{ scale: 1.01 }}
      transition={{ type: "spring", stiffness: 300, damping: 18 }}
      className="p-3.5 rounded-xl border border-[rgba(124,58,237,0.15)] bg-gradient-to-r from-emerald-950/20 to-violet-950/10"
    >
      <div className="flex items-center justify-between mb-2 flex-wrap gap-2">
        <h3 className="text-[11px] font-semibold text-slate-200 flex items-center gap-1.5">
          <Timer className="w-3.5 h-3.5 text-emerald-400" /> Turnaround Time (TAT)
          <span className="text-[9px] text-slate-500 font-normal ml-1">(24h target · SLA §16.8.7)</span>
        </h3>
        <span className={`text-[9px] px-2 py-0.5 rounded-full font-mono font-bold border ${onTrack ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30" : "bg-rose-500/15 text-rose-300 border-rose-500/30"}`}>
          {onTrack ? "● ON TRACK" : "● SLA BREACH"}
        </span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div>
          <p className="text-[9px] text-slate-500 uppercase tracking-wider">Avg TAT</p>
          <p className="text-lg font-black text-emerald-300">{tat.toFixed(1)}h</p>
        </div>
        <div>
          <p className="text-[9px] text-slate-500 uppercase tracking-wider">Target</p>
          <p className="text-lg font-black text-slate-200">{target}h</p>
        </div>
        <div>
          <p className="text-[9px] text-slate-500 uppercase tracking-wider">Headroom</p>
          <p className="text-lg font-black text-amber-300">+{(target - tat).toFixed(1)}h</p>
        </div>
        <div>
          <p className="text-[9px] text-slate-500 uppercase tracking-wider">P95 TAT</p>
          <p className="text-lg font-black text-violet-300">22.1h</p>
        </div>
      </div>
      {/* SLA progress bar */}
      <div className="mt-3">
        <div className="flex items-center justify-between text-[9px] mb-1">
          <span className="text-slate-400">SLA utilisation</span>
          <span className={`font-mono font-bold ${onTrack ? "text-emerald-300" : "text-rose-300"}`}>{pct.toFixed(0)}%</span>
        </div>
        <div className="w-full h-2 rounded-full bg-slate-700/50 overflow-hidden relative">
          <motion.div
            className="h-full rounded-full"
            style={{ background: onTrack ? "linear-gradient(90deg,#10b981,#34d399)" : "linear-gradient(90deg,#f43f5e,#ef4444)" }}
            initial={{ width: 0 }}
            whileInView={{ width: `${Math.min(pct, 100)}%` }}
            viewport={{ once: true }}
            transition={{ duration: 0.8 }}
          />
          {/* Target marker at 100% */}
          <div className="absolute right-0 top-0 bottom-0 w-0.5 bg-amber-400" />
        </div>
      </div>
    </motion.div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// POLISH — Test Queue with status badges (REQUESTED/TESTING/COMPLETED/FAILED)
// ═══════════════════════════════════════════════════════════════════════════════
function LabTestQueueCard() {
  const queue = [
    { id: "TQ-2026-1041", ustn: "SGTX-EG-26-F3A-21", commodity: "Oranges 0805.10", panel: "Pesticide Multi-8", status: "REQUESTED", tat: "T-3h", priority: "HIGH" },
    { id: "TQ-2026-1040", ustn: "SGTX-EG-26-F3A-20", commodity: "Strawberries 0810.10", panel: "Pesticide Multi-8", status: "TESTING", tat: "T+18h", priority: "HIGH" },
    { id: "TQ-2026-1039", ustn: "SGTX-EG-26-F3A-19", commodity: "Grapes 0806.10", panel: "Mycotoxin OTA", status: "COMPLETED", tat: "Done 21h", priority: "MED" },
    { id: "TQ-2026-1038", ustn: "SGTX-EG-26-F3A-18", commodity: "Peppers 0709.10", panel: "Pesticide Multi-8", status: "FAILED", tat: "Re-run", priority: "HIGH" },
    { id: "TQ-2026-1037", ustn: "SGTX-EG-26-F3A-17", commodity: "Beans 0708.10", panel: "Heavy Metals 4", status: "COMPLETED", tat: "Done 19h", priority: "LOW" },
  ];
  const statusColor = (s: string) =>
    s === "REQUESTED" ? "bg-slate-500/15 text-slate-300 border-slate-500/30" :
    s === "TESTING" ? "bg-violet-500/15 text-violet-300 border-violet-500/30" :
    s === "COMPLETED" ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30" :
    "bg-rose-500/15 text-rose-300 border-rose-500/30";
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      whileHover={{ scale: 1.005 }}
      transition={{ duration: 0.4 }}
      className="p-3.5 rounded-xl border border-[rgba(124,58,237,0.15)] bg-[rgba(15,23,42,0.6)]"
    >
      <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
        <h3 className="text-[11px] font-semibold text-slate-200 flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5 text-violet-400" /> Test Queue
          <span className="text-[9px] text-slate-500 font-normal ml-1">(REQUESTED → TESTING → COMPLETED/FAILED)</span>
        </h3>
        <div className="flex items-center gap-1 text-[9px]">
          <span className="px-1.5 py-0.5 rounded-full bg-slate-500/15 text-slate-300 font-mono">REQ {queue.filter(q => q.status === "REQUESTED").length}</span>
          <span className="px-1.5 py-0.5 rounded-full bg-violet-500/15 text-violet-300 font-mono">TEST {queue.filter(q => q.status === "TESTING").length}</span>
          <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 font-mono">DONE {queue.filter(q => q.status === "COMPLETED").length}</span>
          <span className="px-1.5 py-0.5 rounded-full bg-rose-500/15 text-rose-300 font-mono">FAIL {queue.filter(q => q.status === "FAILED").length}</span>
        </div>
      </div>
      <div className="overflow-x-auto rounded-lg border border-[rgba(124,58,237,0.08)]">
        <table className="w-full text-[10px]">
          <thead className="sticky top-0 bg-[rgba(2,6,23,0.95)] backdrop-blur">
            <tr className="text-left text-slate-400">
              <th className="px-2 py-1.5 font-medium">Test ID</th>
              <th className="px-2 py-1.5 font-medium">USTN</th>
              <th className="px-2 py-1.5 font-medium hidden sm:table-cell">Commodity</th>
              <th className="px-2 py-1.5 font-medium hidden md:table-cell">Panel</th>
              <th className="px-2 py-1.5 font-medium">Status</th>
              <th className="px-2 py-1.5 font-medium">TAT</th>
              <th className="px-2 py-1.5 font-medium hidden sm:table-cell">Priority</th>
            </tr>
          </thead>
          <tbody>
            {queue.map((q) => (
              <tr key={q.id} className="border-t border-[rgba(124,58,237,0.06)] hover:bg-[rgba(124,58,237,0.04)]">
                <td className="px-2 py-1.5 font-mono text-violet-300 text-[9px]">{q.id}</td>
                <td className="px-2 py-1.5 font-mono text-slate-300 text-[9px]">{q.ustn}</td>
                <td className="px-2 py-1.5 text-slate-200 text-[9px] hidden sm:table-cell">{q.commodity}</td>
                <td className="px-2 py-1.5 text-slate-300 text-[9px] hidden md:table-cell">{q.panel}</td>
                <td className="px-2 py-1.5">
                  <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-bold border ${statusColor(q.status)}`}>{q.status}</span>
                </td>
                <td className="px-2 py-1.5 font-mono text-amber-300 text-[9px]">{q.tat}</td>
                <td className="px-2 py-1.5 text-[9px] hidden sm:table-cell">
                  <span className={`font-mono font-bold ${q.priority === "HIGH" ? "text-rose-300" : q.priority === "MED" ? "text-amber-300" : "text-slate-400"}`}>{q.priority}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </motion.div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// POLISH — Mandatory Tests checklist (EU MRL requirements per commodity)
// ═══════════════════════════════════════════════════════════════════════════════
function LabMandatoryTestsChecklist() {
  const rows = [
    { commodity: "Oranges (0805.10)", tests: ["Chlorpyrifos", "Glyphosate", "Malathion", "DM-Fungicides"], mrl: "EU 396/2005", required: 4, done: 3 },
    { commodity: "Strawberries (0810.10)", tests: ["Captan", "Cyprodinil", "Fludioxonil", "Pyrethroids"], mrl: "EU 396/2005", required: 4, done: 2 },
    { commodity: "Grapes (0806.10)", tests: ["OTA Mycotoxin", "DON", "Aflatoxin B1"], mrl: "EC 1881/2006", required: 3, done: 3 },
    { commodity: "Peppers (0709.10)", tests: ["Acephate", "Carbofuran", "Methamidophos"], mrl: "EU 396/2005", required: 3, done: 1 },
    { commodity: "Beans (0708.10)", tests: ["Pb", "Cd", "Hg", "As"], mrl: "EC 1881/2006", required: 4, done: 4 },
  ];
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      whileHover={{ scale: 1.005 }}
      transition={{ duration: 0.4 }}
      className="p-3.5 rounded-xl border border-[rgba(124,58,237,0.15)] bg-[rgba(15,23,42,0.6)]"
    >
      <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
        <h3 className="text-[11px] font-semibold text-slate-200 flex items-center gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-400" /> Mandatory Tests Checklist
          <span className="text-[9px] text-slate-500 font-normal ml-1">(EU MRL requirements per commodity · EU 396/2005 + EC 1881/2006)</span>
        </h3>
        <span className="text-[9px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 font-mono">
          {rows.reduce((a, r) => a + r.done, 0)}/{rows.reduce((a, r) => a + r.required, 0)} tests done
        </span>
      </div>
      <div className="space-y-2">
        {rows.map((r) => {
          const pct = (r.done / r.required) * 100;
          const complete = r.done === r.required;
          return (
            <motion.div
              key={r.commodity}
              whileHover={{ scale: 1.01 }}
              transition={{ type: "spring", stiffness: 300, damping: 18 }}
              className="p-2.5 rounded-lg bg-[rgba(255,255,255,0.02)] border border-[rgba(124,58,237,0.06)]"
            >
              <div className="flex items-center justify-between mb-1.5 flex-wrap gap-1">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold text-white">{r.commodity}</span>
                  <span className="text-[9px] font-mono text-slate-500">{r.mrl}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-mono text-slate-400">{r.done}/{r.required}</span>
                  <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-bold ${complete ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30" : "bg-amber-500/15 text-amber-300 border border-amber-500/30"}`}>
                    {complete ? "COMPLETE" : "INCOMPLETE"}
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap gap-1 mb-1.5">
                {r.tests.map((t, i) => (
                  <span key={t} className={`text-[9px] px-1.5 py-0.5 rounded-full font-mono border ${i < r.done ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/20" : "bg-slate-500/10 text-slate-400 border-slate-500/20"}`}>
                    {i < r.done && "✓ "}{t}
                  </span>
                ))}
              </div>
              <div className="w-full h-1.5 rounded-full bg-slate-700/50 overflow-hidden">
                <motion.div
                  className="h-full rounded-full"
                  style={{ background: complete ? "#10b981" : "#f59e0b" }}
                  initial={{ width: 0 }}
                  whileInView={{ width: `${pct}%` }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.6 }}
                />
              </div>
            </motion.div>
          );
        })}
      </div>
    </motion.div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// POLISH — AI Defect Confidence Brain footer
// ═══════════════════════════════════════════════════════════════════════════════
function LabAIFooter() {
  return (
    <div className="p-2 rounded-lg border border-violet-500/15 bg-violet-950/10 flex items-center gap-1.5">
      <Brain className="w-3 h-3 text-violet-400 shrink-0" />
      <p className="text-[9px] text-violet-200/90 leading-snug">AI: All 5 commodities pre-screened; 2/5 still incomplete — prioritize Strawberry + Peppers panels.</p>
    </div>
  );
}

// Re-export icons
import { FlaskConical, Scale, Award, Microscope } from "lucide-react";
