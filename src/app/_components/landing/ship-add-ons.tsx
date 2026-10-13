"use client";

import { motion, AnimatePresence } from "framer-motion";
import {
  Ship, MapPin, Clock, FileText, ArrowRight, Check, Anchor,
  Zap, Brain, TrendingUp, AlertTriangle, Container, Gauge, Activity,
} from "lucide-react";
import {
  VESSEL_TRACKER, EBL_LIFECYCLE, PORT_CONGESTION,
} from "@/lib/sgtx/landing/portal-ship-data";

// ═══════════════════════════════════════════════════════════════════════════════
// SHIP PORTAL — 3 STATE-OF-THE-ART ADD-ONS
// ═══════════════════════════════════════════════════════════════════════════════

// ─── ADD-ON 1: LIVE VESSEL VOYAGE TRACKER ──────────────────────────────────
export function VesselVoyageTracker() {
  const v = VESSEL_TRACKER;
  const mapW = 300, mapH = 130;

  return (
    <div className="rounded-2xl border border-sky-500/15 bg-gradient-to-br from-sky-950/15 to-transparent overflow-hidden">
      <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between bg-sky-950/10">
        <h3 className="text-[13px] font-bold text-white flex items-center gap-2">
          <Ship className="w-4 h-4 text-sky-400" /> Live Vessel Voyage Tracker
        </h3>
        <span className="text-[8px] font-mono text-slate-500">{v.voyage} · {v.service}</span>
      </div>

      <div className="p-4">
        {/* Maritime SVG Map */}
        <div className="relative rounded-xl border border-white/[0.06] bg-gradient-to-br from-blue-950/30 to-sky-950/10 overflow-hidden mb-3" style={{ height: mapH }}>
          <svg width="100%" height={mapH} viewBox={`0 0 ${mapW} ${mapH}`} preserveAspectRatio="xMidYMid meet">
            {/* Sea grid */}
            {[...Array(5)].map((_, i) => (
              <line key={`h${i}`} x1="0" y1={i * mapH/4} x2={mapW} y2={i * mapH/4} stroke="rgba(56,189,248,0.04)" strokeWidth="0.5" />
            ))}
            {/* Route path */}
            <defs>
              <linearGradient id="routeGrad" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#34d399" />
                <stop offset={`${v.progressPercent}%`} stopColor="#38bdf8" />
                <stop offset="100%" stopColor="#a78bfa" />
              </linearGradient>
            </defs>
            {/* Full route (faded) */}
            <path d={`M ${v.origin.x * mapW / 100} ${v.origin.y * mapH / 100} Q ${(v.origin.x + 15) * mapW / 100} ${(v.origin.y - 10) * mapH / 100} ${v.waypoints[0].x * mapW / 100} ${v.waypoints[0].y * mapH / 100}`}
              fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="1" strokeDasharray="3 3" />
            {v.waypoints.map((wp, i) => {
              const next = i < v.waypoints.length - 1 ? v.waypoints[i + 1] : v.destination;
              return <path key={`wp${i}`} d={`M ${wp.x * mapW / 100} ${wp.y * mapH / 100} Q ${(wp.x + next.x) / 2 * mapW / 100 + 5} ${((wp.y + next.y) / 2 - 5) * mapH / 100} ${next.x * mapW / 100} ${next.y * mapH / 100}`}
                fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="1" strokeDasharray="3 3" />;
            })}
            {/* Active route (colored up to current position) */}
            <motion.path
              d={`M ${v.origin.x * mapW / 100} ${v.origin.y * mapH / 100} Q ${(v.origin.x + 15) * mapW / 100} ${(v.origin.y - 10) * mapH / 100} ${v.currentPosition.x * mapW / 100} ${v.currentPosition.y * mapH / 100}`}
              fill="none" stroke="url(#routeGrad)" strokeWidth="2" strokeLinecap="round"
              initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.5, ease: [0.16, 1, 0.3, 1] }}
            />

            {/* Origin port marker */}
            <circle cx={v.origin.x * mapW / 100} cy={v.origin.y * mapH / 100} r="4" fill="#34d399" />
            <text x={v.origin.x * mapW / 100 + 6} y={v.origin.y * mapH / 100 + 3} fontSize="5" fill="#34d399">ALEXANDRIA</text>

            {/* Waypoint markers */}
            {v.waypoints.map((wp, i) => (
              <g key={`wpt${i}`}>
                <circle cx={wp.x * mapW / 100} cy={wp.y * mapH / 100} r="3" fill="#fbbf24" />
                <text x={wp.x * mapW / 100 + 5} y={wp.y * mapH / 100 - 2} fontSize="4" fill="#fbbf24">{wp.name.split(",")[0]}</text>
              </g>
            ))}

            {/* Destination port marker */}
            <rect x={v.destination.x * mapW / 100 - 5} y={v.destination.y * mapH / 100 - 5} width="10" height="10" fill="none" stroke="#a78bfa" strokeWidth="1.5" />
            <text x={v.destination.x * mapW / 100 + 8} y={v.destination.y * mapH / 100 + 3} fontSize="5" fill="#a78bfa">GENOA</text>

            {/* Current vessel position */}
            <g>
              <motion.circle cx={v.currentPosition.x * mapW / 100} cy={v.currentPosition.y * mapH / 100} r="5" fill="#38bdf8"
                animate={{ scale: [1, 1.3, 1] }} transition={{ duration: 2, repeat: Infinity }} />
              <motion.circle cx={v.currentPosition.x * mapW / 100} cy={v.currentPosition.y * mapH / 100} r="5" fill="none" stroke="#38bdf8" strokeWidth="1"
                animate={{ r: [5, 12], opacity: [0.6, 0] }} transition={{ duration: 2, repeat: Infinity }} />
              <text x={v.currentPosition.x * mapW / 100 + 7} y={v.currentPosition.y * mapH / 100 - 3} fontSize="5" fill="#38bdf8" fontWeight="bold">{v.vesselName}</text>
              <text x={v.currentPosition.x * mapW / 100 + 7} y={v.currentPosition.y * mapH / 100 + 3} fontSize="4" fill="rgba(56,189,248,0.6)">{v.currentPosition.lat} {v.currentPosition.lng}</text>
            </g>

            {/* Progress label */}
            <text x={mapW / 2} y={10} textAnchor="middle" fontSize="5" fill="rgba(56,189,248,0.4)">MEDITERRANEAN SEA · {v.progressPercent}% COMPLETE · {v.currentPosition.speed}</text>
          </svg>
        </div>

        {/* Voyage details + progress */}
        <div className="flex items-center gap-3 mb-2">
          {/* Progress ring */}
          <div className="relative w-14 h-14 flex-shrink-0">
            <svg width="56" height="56" viewBox="0 0 56 56" className="-rotate-90">
              <circle cx="28" cy="28" r="22" fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="4" />
              <motion.circle cx="28" cy="28" r="22" fill="none" stroke="#38bdf8" strokeWidth="4" strokeLinecap="round"
                initial={{ strokeDashoffset: 138 }} animate={{ strokeDashoffset: 138 - (v.progressPercent / 100) * 138 }}
                transition={{ duration: 1.2, delay: 0.3 }} style={{ strokeDasharray: 138 }} />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center text-[14px] font-bold text-sky-300">{v.progressPercent}%</div>
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[13px] font-bold text-white">{v.vesselName}</div>
            <div className="text-[9px] font-mono text-slate-500">{v.imo} · {v.flag} · {v.dwt} DWT</div>
            <div className="flex items-center gap-2 mt-1">
              <span className="text-[9px] text-slate-400">ETD: {v.etd}</span>
              <span className="text-slate-600">→</span>
              <span className="text-[9px] text-slate-400">ETA: {v.eta}</span>
              <span className="flex items-center gap-0.5 text-[8px] font-mono px-1.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">
                <Check className="w-2 h-2" /> On schedule
              </span>
            </div>
          </div>
          {/* Container stats */}
          <div className="flex-shrink-0 text-right">
            <div className="text-[16px] font-bold text-white">{v.containers.total.toLocaleString()}</div>
            <div className="text-[7px] text-slate-500 uppercase">Containers</div>
            <div className="text-[8px] font-mono text-cyan-400 mt-0.5">{v.containers.reefer} reefer · {v.containers.dangerous} DG</div>
          </div>
        </div>

        {/* AI status */}
        <div className="p-2 rounded-lg border border-sky-500/15 bg-sky-950/10">
          <div className="flex items-start gap-1.5">
            <Brain className="w-3 h-3 text-sky-400 flex-shrink-0 mt-0.5" />
            <p className="text-[9px] text-sky-200/90 leading-snug">{v.aiStatus}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── ADD-ON 2: eBL LIFECYCLE FLOW ──────────────────────────────────────────
const STAGE_META = [
  { name: "Issued", icon: FileText, color: "#34d399" },
  { name: "Transferred", icon: ArrowRight, color: "#22d3ee" },
  { name: "Endorsed", icon: Check, color: "#60a5fa" },
  { name: "Surrendered", icon: Anchor, color: "#a78bfa" },
];

export function EBLLifecycleFlow() {
  const data = EBL_LIFECYCLE;

  return (
    <div className="rounded-2xl border border-emerald-500/15 bg-gradient-to-br from-emerald-950/15 to-transparent overflow-hidden">
      <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between bg-emerald-950/10">
        <h3 className="text-[13px] font-bold text-white flex items-center gap-2">
          <FileText className="w-4 h-4 text-emerald-400" /> eBL Lifecycle Flow
        </h3>
        <span className="text-[8px] font-mono text-slate-500">CargoX · Blockchain-verified</span>
      </div>

      <div className="p-4">
        {/* Summary */}
        <div className="flex items-center gap-2 mb-3 text-[9px]">
          <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">{data.summary.issued} issued</span>
          <span className="px-1.5 py-0.5 rounded-full bg-cyan-500/10 text-cyan-300 border border-cyan-500/20">{data.summary.transferred} transferred</span>
          <span className="px-1.5 py-0.5 rounded-full bg-slate-500/10 text-slate-400 border border-slate-500/20">{data.summary.endorsed} endorsed</span>
          {data.summary.allVerified && <span className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/20"><Check className="w-2.5 h-2.5" /> All verified</span>}
        </div>

        {/* eBL cards with lifecycle */}
        <div className="space-y-2">
          {data.ebls.map((ebl, idx) => {
            const currentStageIdx = STAGE_META.findIndex(s => s.name.toLowerCase() === ebl.stage);
            return (
              <div key={ebl.blNumber} className="p-2.5 rounded-lg border border-white/[0.05] bg-white/[0.02]">
                {/* B/L header */}
                <div className="flex items-center justify-between mb-2">
                  <div className="min-w-0">
                    <div className="text-[10px] font-mono font-semibold text-white">{ebl.blNumber}</div>
                    <div className="text-[8px] text-slate-500 truncate">{ebl.shipper} → {ebl.consignee}</div>
                  </div>
                  {ebl.cargoXVerified && (
                    <span className="flex items-center gap-0.5 text-[7px] font-mono px-1.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 flex-shrink-0">
                      <Check className="w-2 h-2" /> CargoX
                    </span>
                  )}
                </div>

                {/* Lifecycle flow diagram */}
                <div className="flex items-center gap-0.5 mb-2">
                  {STAGE_META.map((stage, i) => {
                    const stageData = ebl.stages[i];
                    const isComplete = stageData.status === "complete";
                    const isCurrent = i === currentStageIdx && stageData.status !== "complete";
                    const Icon = stage.icon;
                    return (
                      <div key={stage.name} className="flex items-center flex-1">
                        <div className="flex flex-col items-center gap-0.5">
                          <motion.div
                            initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                            transition={{ delay: idx * 0.1 + i * 0.08 }}
                            className={`w-6 h-6 rounded-full flex items-center justify-center border ${isComplete ? "" : isCurrent ? "ring-2 ring-offset-1 ring-offset-transparent" : ""}`}
                            style={{
                              background: isComplete ? `${stage.color}20` : isCurrent ? `${stage.color}15` : "rgba(255,255,255,0.02)",
                              borderColor: isComplete ? `${stage.color}40` : isCurrent ? `${stage.color}60` : "rgba(255,255,255,0.06)",
                              boxShadow: isCurrent ? `0 0 8px ${stage.color}40` : "none",
                            }}
                          >
                            <Icon className="w-3 h-3" style={{ color: isComplete || isCurrent ? stage.color : "#64748b" }} />
                          </motion.div>
                          <span className="text-[7px] font-mono" style={{ color: isComplete || isCurrent ? stage.color : "#64748b" }}>{stage.name}</span>
                          {isComplete && stageData.timestamp && (
                            <span className="text-[6px] font-mono text-slate-600">{stageData.timestamp.split(" ")[1]}</span>
                          )}
                        </div>
                        {/* Connector line */}
                        {i < STAGE_META.length - 1 && (
                          <div className="flex-1 h-0.5 rounded-full mx-1 overflow-hidden bg-white/5">
                            <motion.div className="h-full rounded-full" style={{ background: stage.color }}
                              initial={{ width: 0 }} animate={{ width: isComplete ? "100%" : isCurrent ? "50%" : "0%" }}
                              transition={{ delay: idx * 0.1 + i * 0.08 + 0.2, duration: 0.5 }} />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Cargo details */}
                <div className="flex items-center gap-2 text-[8px] text-slate-500 font-mono">
                  <span className="truncate">{ebl.cargo}</span>
                  <span className="text-slate-600">·</span>
                  <span className="truncate">{ebl.container}</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* AI status */}
        <div className="p-2 rounded-lg border border-emerald-500/15 bg-emerald-950/10 mt-2">
          <div className="flex items-start gap-1.5">
            <Brain className="w-3 h-3 text-emerald-400 flex-shrink-0 mt-0.5" />
            <p className="text-[9px] text-emerald-200/90 leading-snug">{data.aiStatus}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── ADD-ON 3: PORT CONGESTION + BERTH SCHEDULER ────────────────────────────
export function PortCongestionBerth() {
  const data = PORT_CONGESTION;
  const congColor = data.congestionIndex < 40 ? "#34d399" : data.congestionIndex < 70 ? "#fbbf24" : "#f87171";

  return (
    <div className="rounded-2xl border border-amber-500/15 bg-gradient-to-br from-amber-950/15 to-transparent overflow-hidden">
      <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between bg-amber-950/10">
        <h3 className="text-[13px] font-bold text-white flex items-center gap-2">
          <Anchor className="w-4 h-4 text-amber-400" /> Port Congestion + Berth Scheduler
        </h3>
        <span className="text-[8px] font-mono text-slate-500">{data.port}</span>
      </div>

      <div className="p-4">
        {/* Congestion gauge + crane stats */}
        <div className="flex items-center gap-3 mb-3">
          {/* Congestion circular gauge */}
          <div className="relative w-14 h-14 flex-shrink-0">
            <svg width="56" height="56" viewBox="0 0 56 56" className="-rotate-90">
              <circle cx="28" cy="28" r="22" fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="4" />
              <motion.circle cx="28" cy="28" r="22" fill="none" stroke={congColor} strokeWidth="4" strokeLinecap="round"
                initial={{ strokeDashoffset: 138 }} animate={{ strokeDashoffset: 138 - (data.congestionIndex / 100) * 138 }}
                transition={{ duration: 1, delay: 0.3 }} style={{ strokeDasharray: 138 }} />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <div className="text-[14px] font-bold" style={{ color: congColor }}>{data.congestionIndex}</div>
              <div className="text-[6px] text-slate-500 uppercase">{data.congestionLevel}</div>
            </div>
          </div>
          <div className="flex-1 grid grid-cols-3 gap-1.5">
            <MiniStat label="Waiting" value={String(data.vesselsWaiting)} color="#fbbf24" />
            <MiniStat label="Avg wait" value={data.avgWaitTime} color="#34d399" />
            <MiniStat label="Cranes" value={`${data.cranes.operational}/${data.cranes.total}`} color="#60a5fa" />
          </div>
        </div>

        {/* Berth window timeline */}
        <div className="mb-3">
          <h4 className="text-[9px] font-mono uppercase tracking-wider text-slate-500 mb-1.5">Berth Windows</h4>
          <div className="space-y-1">
            {data.berthWindows.map((bw, i) => {
              const isQueue = bw.status === "queue";
              return (
                <motion.div key={i}
                  initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.06 }}
                  className="flex items-center gap-2 p-1.5 rounded-lg border border-white/[0.04] bg-white/[0.02]"
                >
                  <div className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${isQueue ? "bg-amber-400 animate-pulse" : "bg-emerald-400"}`} />
                  <span className="text-[9px] font-semibold text-white flex-shrink-0 w-20 truncate">{bw.vessel}</span>
                  <span className={`text-[8px] font-mono px-1 py-0.5 rounded ${isQueue ? "bg-amber-500/10 text-amber-300" : "bg-emerald-500/10 text-emerald-300"}`}>
                    {isQueue ? "QUEUE" : bw.berth}
                  </span>
                  <span className="text-[8px] text-slate-400 flex-1 truncate">{bw.window}</span>
                  <span className="text-[8px] font-mono text-slate-500 flex-shrink-0">{bw.eta}</span>
                </motion.div>
              );
            })}
          </div>
        </div>

        {/* Demurrage tracker */}
        <div className="p-2.5 rounded-lg border border-rose-500/15 bg-rose-950/10 mb-2">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[9px] font-semibold text-rose-300">Demurrage / Detention</span>
            <span className="text-[8px] font-mono text-slate-500">Free time: {data.demurrage.freeTime}</span>
          </div>
          <div className="flex items-center gap-2 mb-1">
            <div className="flex-1 h-1.5 rounded-full bg-white/5 overflow-hidden">
              <motion.div className="h-full rounded-full" style={{ background: "linear-gradient(to right, #34d399, #fbbf24, #f87171)" }}
                initial={{ width: 0 }} animate={{ width: `${((7 * 24 - 4 * 24 - 12) / (7 * 24)) * 100}%` }} transition={{ duration: 0.8 }} />
            </div>
            <span className="text-[9px] font-mono text-rose-300 flex-shrink-0">{data.demurrage.freeTimeRemaining}</span>
          </div>
          <div className="text-[8px] text-slate-500 mb-1">Current exposure: <span className="text-emerald-400">{data.demurrage.currentExposure}</span> · Rate: {data.demurrage.dailyRate}</div>
          <div className="flex items-start gap-1">
            <AlertTriangle className="w-2.5 h-2.5 text-amber-400 flex-shrink-0 mt-0.5" />
            <p className="text-[8px] text-amber-200/80 leading-snug">{data.demurrage.aiAlert}</p>
          </div>
        </div>

        {/* AI suggestion */}
        <div className="p-2 rounded-lg border border-amber-500/15 bg-amber-950/10">
          <div className="flex items-start gap-1.5">
            <Brain className="w-3 h-3 text-amber-400 flex-shrink-0 mt-0.5" />
            <p className="text-[9px] text-amber-200/90 leading-snug">{data.aiSuggestion}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function MiniStat({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="p-1.5 rounded-lg border border-white/[0.05] bg-white/[0.02] text-center">
      <div className="text-[12px] font-bold" style={{ color }}>{value}</div>
      <div className="text-[7px] text-slate-500 mt-0.5">{label}</div>
    </div>
  );
}
