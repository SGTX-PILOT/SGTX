"use client";

import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  TrendingUp, Target, Zap, Brain, ShieldCheck, DollarSign,
  ArrowRight, Check, AlertTriangle, Activity, Truck, Clock,
} from "lucide-react";
import {
  RISK_RETURN_PLOT, NICHE_MATRIX, RESOLUTION_TREE,
} from "@/lib/sgtx/landing/portal-pfi-data";

// ═══════════════════════════════════════════════════════════════════════════════
// PFI PORTAL — 3 STATE-OF-THE-ART ADD-ONS
// ═══════════════════════════════════════════════════════════════════════════════

// ─── ADD-ON 1: RISK-RETURN SCATTER + APPETITE SLIDER ──────────────────────
export function RiskReturnScatter() {
  const data = RISK_RETURN_PLOT;
  const [appetite, setAppetite] = useState(data.appetiteThreshold);
  const { plotW, plotH, xMin, xMax, yMin, yMax } = data;

  const toX = (pd: number) => ((pd - xMin) / (xMax - xMin)) * plotW;
  const toY = (apr: number) => plotH - ((apr - yMin) / (yMax - yMin)) * plotH;
  const appetiteX = toX(appetite);

  const allDots = [...data.currentDeals, ...data.opportunities];

  return (
    <div className="rounded-2xl border border-rose-500/15 bg-gradient-to-br from-rose-950/15 to-transparent overflow-hidden">
      <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between bg-rose-950/10">
        <h3 className="text-[13px] font-bold text-white flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-rose-400" /> Risk-Return Scatter + Appetite Slider
        </h3>
        <span className="text-[8px] font-mono text-slate-500">§16.8.6.9 · A1 Advisory</span>
      </div>

      <div className="p-4">
        {/* Scatter plot */}
        <div className="relative rounded-lg border border-white/[0.06] bg-slate-950/30 overflow-hidden mb-3" style={{ height: plotH + 20 }}>
          <svg width="100%" height={plotH + 20} viewBox={`0 0 ${plotW + 30} ${plotH + 20}`} preserveAspectRatio="xMidYMid meet">
            {/* Axes */}
            <line x1="25" y1={plotH} x2={plotW + 25} y2={plotH} stroke="rgba(255,255,255,0.1)" strokeWidth="0.5" />
            <line x1="25" y1="0" x2="25" y2={plotH} stroke="rgba(255,255,255,0.1)" strokeWidth="0.5" />
            {/* Grid */}
            {[0, 2, 4, 6, 8].map(x => (
              <text key={`gx${x}`} x={toX(x) + 25} y={plotH + 8} textAnchor="middle" fontSize="4" fill="rgba(255,255,255,0.2)">{x}%</text>
            ))}
            {[4, 8, 12, 16].map(y => (
              <g key={`gy${y}`}>
                <line x1="25" y1={toY(y)} x2={plotW + 25} y2={toY(y)} stroke="rgba(255,255,255,0.03)" strokeWidth="0.5" />
                <text x="22" y={toY(y) + 1.5} textAnchor="end" fontSize="4" fill="rgba(255,255,255,0.2)">{y}%</text>
              </g>
            ))}
            {/* Appetite zone (below threshold = acceptable) */}
            <rect x="25" y="0" width={appetiteX} height={plotH} fill="rgba(52,211,153,0.04)" />
            <text x={25 + appetiteX / 2} y="8" textAnchor="middle" fontSize="4" fill="rgba(52,211,153,0.4)">APPETITE ZONE</text>
            {/* Above threshold = decline */}
            <rect x={25 + appetiteX} y="0" width={plotW - appetiteX} height={plotH} fill="rgba(248,113,113,0.04)" />
            <text x={25 + appetiteX + (plotW - appetiteX) / 2} y="8" textAnchor="middle" fontSize="4" fill="rgba(248,113,113,0.4)">DECLINE ZONE</text>

            {/* Appetite threshold line */}
            <motion.line x1={25 + appetiteX} y1="0" x2={25 + appetiteX} y2={plotH}
              stroke="#34d399" strokeWidth="1" strokeDasharray="3 2"
              animate={{ opacity: [0.4, 0.8, 0.4] }} transition={{ duration: 2, repeat: Infinity }} />

            {/* Efficient frontier curve */}
            <motion.path
              d={data.efficientFrontier.map((p, i) => `${i === 0 ? "M" : "L"} ${25 + toX(p.pd)} ${toY(p.apr)}`).join(" ")}
              fill="none" stroke="rgba(167,139,250,0.3)" strokeWidth="1" strokeDasharray="2 2"
              initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1 }} />
            <text x={plotW + 20} y={toY(15.5) + 2} fontSize="4" fill="rgba(167,139,250,0.4)">Frontier</text>

            {/* Current deals */}
            {data.currentDeals.map((d, i) => (
              <motion.circle key={`c${i}`} cx={25 + toX(d.pd)} cy={toY(d.apr)} r="3"
                fill={d.color} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: i * 0.1 }} />
            ))}

            {/* Opportunities */}
            {data.opportunities.map((o, i) => {
              const inAppetite = o.pd <= appetite;
              return (
                <motion.g key={`o${i}`}>
                  <motion.circle cx={25 + toX(o.pd)} cy={toY(o.apr)} r="4"
                    fill={inAppetite ? o.color : "#475569"} stroke={o.color} strokeWidth="0.5"
                    initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.3 + i * 0.1 }} />
                  {inAppetite && o.matched && (
                    <motion.circle cx={25 + toX(o.pd)} cy={toY(o.apr)} r="4" fill="none" stroke={o.color}
                      animate={{ r: [4, 8], opacity: [0.6, 0] }} transition={{ duration: 2, repeat: Infinity, delay: i * 0.3 }} />
                  )}
                </motion.g>
              );
            })}

            {/* Axis labels */}
            <text x={plotW / 2 + 25} y={plotH + 15} textAnchor="middle" fontSize="5" fill="rgba(255,255,255,0.3)">PD (Probability of Default %) →</text>
            <text x="8" y={plotH / 2} textAnchor="middle" fontSize="5" fill="rgba(255,255,255,0.3)" transform={`rotate(-90 8 ${plotH / 2})`}>APR % ↑</text>
          </svg>
        </div>

        {/* Appetite slider */}
        <div className="mb-3">
          <div className="flex items-center justify-between text-[9px] mb-1">
            <span className="text-slate-500">Risk Appetite (PD cutoff)</span>
            <span className="font-mono text-emerald-300">{appetite.toFixed(1)}%</span>
          </div>
          <input type="range" min="1" max="8" step="0.1" value={appetite}
            onChange={(e) => setAppetite(parseFloat(e.target.value))}
            className="w-full h-1.5 rounded-full appearance-none cursor-pointer"
            style={{ background: `linear-gradient(to right, #34d399 0%, #34d399 ${((appetite - 1) / 7) * 100}%, rgba(248,113,113,0.3) ${((appetite - 1) / 7) * 100}%)` }} />
          <div className="flex items-center justify-between text-[7px] text-slate-600 font-mono mt-0.5">
            <span>Conservative (1%)</span>
            <span>Aggressive (8%)</span>
          </div>
        </div>

        {/* Legend */}
        <div className="flex items-center gap-2 mb-2 text-[7px]">
          <span className="flex items-center gap-0.5"><div className="w-1.5 h-1.5 rounded-full bg-blue-400" /> Active deals</span>
          <span className="flex items-center gap-0.5"><div className="w-1.5 h-1.5 rounded-full bg-emerald-400" /> Matched opportunity</span>
          <span className="flex items-center gap-0.5"><div className="w-1.5 h-1.5 rounded-full bg-slate-600" /> Declined</span>
          <span className="ml-auto">{data.opportunities.filter(o => o.pd <= appetite).length} in appetite</span>
        </div>

        {/* AI summary */}
        <div className="p-2 rounded-lg border border-rose-500/15 bg-rose-950/10">
          <div className="flex items-start gap-1.5">
            <Brain className="w-3 h-3 text-rose-400 flex-shrink-0 mt-0.5" />
            <p className="text-[9px] text-rose-200/90 leading-snug">{data.aiSummary}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── ADD-ON 2: NICHE OPPORTUNITY MATRIX ────────────────────────────────────
export function NicheOpportunityMatrix() {
  const data = NICHE_MATRIX;
  const cellW = 50, cellH = 18;

  return (
    <div className="rounded-2xl border border-amber-500/15 bg-gradient-to-br from-slate-950/15 to-transparent overflow-hidden">
      <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between bg-slate-950/10">
        <h3 className="text-[13px] font-bold text-white flex items-center gap-2">
          <Target className="w-4 h-4 text-amber-400" /> Niche Opportunity Matrix
        </h3>
        <span className="text-[8px] font-mono text-slate-500">§16.8.6.9 · AI Scan</span>
      </div>

      <div className="p-4">
        {/* Matrix grid */}
        <div className="overflow-x-auto portals-scrollbar mb-3">
          <div className="inline-block">
            {/* Tenor headers */}
            <div className="flex items-center">
              <div className="w-12" />
              {data.tenors.map(t => (
                <div key={t} className="text-center text-[8px] font-mono text-slate-500" style={{ width: cellW }}>{t}</div>
              ))}
            </div>
            {/* Risk grade rows */}
            {data.riskGrades.map(grade => {
              const isBank = ["AAA", "AA", "A", "BBB"].includes(grade);
              const isPFI = ["BB", "B"].includes(grade);
              const zoneColor = isBank ? "rgba(96,165,250,0.04)" : isPFI ? "rgba(251,191,36,0.06)" : "transparent";
              return (
                <div key={grade} className="flex items-center" style={{ background: zoneColor, borderBottom: "1px solid rgba(255,255,255,0.03)" }}>
                  <div className="w-12 text-[8px] font-mono font-semibold text-center" style={{ color: isBank ? "#60a5fa" : isPFI ? "#fbbf24" : "#64748b" }}>{grade}</div>
                  {data.tenors.map(tenor => {
                    const opps = data.opportunities.filter(o => o.grade === grade && o.tenor === tenor);
                    return (
                      <div key={tenor} className="relative" style={{ width: cellW, height: cellH, borderRight: "1px solid rgba(255,255,255,0.03)" }}>
                        {opps.map(o => (
                          <motion.div key={o.id}
                            initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                            transition={{ duration: 0.3 }}
                            className="absolute inset-0 m-auto w-5 h-5 rounded-full flex items-center justify-center text-[6px] font-bold text-white"
                            style={{ background: `${o.color}40`, border: `1px solid ${o.color}` }}
                            title={o.detail}
                          >
                            ${o.amount}K
                            <motion.div className="absolute inset-0 rounded-full border" style={{ borderColor: o.color }}
                              animate={{ scale: [1, 1.4], opacity: [0.6, 0] }} transition={{ duration: 2, repeat: Infinity }} />
                          </motion.div>
                        ))}
                      </div>
                    );
                  })}
                </div>
              );
            })}
            {/* Zone labels */}
            <div className="flex items-center mt-1">
              <div className="w-12" />
              <div className="flex items-center gap-1 text-[6px] font-mono" style={{ width: cellW * 4 }}>
                <span className="text-blue-400/60">BANK ZONE</span>
                <span className="text-slate-700">|</span>
                <span className="text-amber-400/60 ml-auto">PFI SWEET SPOT</span>
              </div>
            </div>
          </div>
        </div>

        {/* Opportunity types */}
        <div className="flex flex-wrap gap-1.5 mb-2">
          {[
            { label: "Distressed", color: "#f87171" },
            { label: "Short-tenor", color: "#fbbf24" },
            { label: "High-risk", color: "#f87171" },
            { label: "Unconventional", color: "#a78bfa" },
            { label: "Flash (30d)", color: "#22d3ee" },
            { label: "Bank overflow", color: "#60a5fa" },
          ].map(t => (
            <span key={t.label} className="flex items-center gap-0.5 text-[7px] font-mono px-1.5 py-0.5 rounded bg-white/[0.03] border border-white/[0.06]">
              <div className="w-1.5 h-1.5 rounded-full" style={{ background: t.color }} /> {t.label}
            </span>
          ))}
        </div>

        {/* AI summary */}
        <div className="p-2 rounded-lg border border-amber-500/15 bg-slate-950/10">
          <div className="flex items-start gap-1.5">
            <Brain className="w-3 h-3 text-amber-400 flex-shrink-0 mt-0.5" />
            <p className="text-[9px] text-amber-200/90 leading-snug">{data.aiSummary}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── ADD-3: DISTRESSED CARGO RESOLUTION TREE ───────────────────────────────
export function ResolutionTree() {
  const data = RESOLUTION_TREE;
  const pathIcons: Record<string, any> = { Truck, DollarSign, ShieldCheck };

  return (
    <div className="rounded-2xl border border-violet-500/15 bg-gradient-to-br from-violet-950/15 to-transparent overflow-hidden">
      <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between bg-violet-950/10">
        <h3 className="text-[13px] font-bold text-white flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-violet-400" /> Distressed Cargo Resolution Tree
        </h3>
        <span className="text-[8px] font-mono text-slate-500">§6.7 · A2 Resolution</span>
      </div>

      <div className="p-4">
        {/* Event header */}
        <div className="p-2.5 rounded-lg border border-rose-500/20 bg-rose-950/10 mb-3">
          <div className="flex items-center gap-1.5 mb-0.5">
            <AlertTriangle className="w-3 h-3 text-rose-400" />
            <span className="text-[10px] font-semibold text-rose-300">{data.trigger}</span>
          </div>
          <div className="text-[8px] font-mono text-slate-500">USTN: {data.ustn} · Cargo value: ${data.cargoValue.toLocaleString()} · Exposure: ${data.financingExposure.toLocaleString()}</div>
        </div>

        {/* Decision tree (3 branches) */}
        <div className="relative mb-3" style={{ minHeight: 140 }}>
          {/* Root node */}
          <div className="absolute left-1/2 -translate-x-1/2 top-0">
            <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ duration: 0.3 }}
              className="w-16 h-7 rounded-lg flex items-center justify-center text-[8px] font-bold text-white bg-rose-500/20 border border-rose-500/40"
            >
              DISTRESSED
            </motion.div>
          </div>

          {/* 3 branch paths */}
          <div className="absolute top-8 left-0 right-0 flex items-start justify-around">
            {data.paths.map((path, i) => {
              const Icon = pathIcons[path.icon] || Activity;
              const isRec = path.aiRecommended;
              return (
                <motion.div key={path.id}
                  initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.15 }}
                  className={`flex-1 max-w-[90px] mx-1`}
                >
                  {/* Connector line */}
                  <div className="w-px h-4 mx-auto" style={{ background: `${path.color}40` }} />
                  {/* Path node */}
                  <div className={`p-2 rounded-lg border text-center ${isRec ? "ring-2 ring-offset-1 ring-offset-transparent" : ""}`}
                    style={{ background: `${path.color}10`, borderColor: `${path.color}30`, boxShadow: isRec ? `0 0 8px ${path.color}40` : "none" }}>
                    {isRec && <div className="text-[6px] font-bold font-mono mb-0.5 text-emerald-400">AI PICK</div>}
                    <Icon className="w-4 h-4 mx-auto mb-1" style={{ color: path.color }} />
                    <div className="text-[8px] font-semibold text-white leading-tight">{path.name}</div>
                  </div>
                  {/* Metrics */}
                  <div className="mt-1.5 space-y-0.5 text-[7px] font-mono text-center">
                    <div className="flex items-center justify-between px-1">
                      <span className="text-slate-500">Cost</span>
                      <span style={{ color: path.color }}>${path.cost.toLocaleString()}</span>
                    </div>
                    <div className="flex items-center justify-between px-1">
                      <span className="text-slate-500">Time</span>
                      <span style={{ color: path.color }}>{path.timeDays}d</span>
                    </div>
                    <div className="flex items-center justify-between px-1">
                      <span className="text-slate-500">Recovery</span>
                      <span style={{ color: path.color }}>{path.recoveryRate}%</span>
                    </div>
                    <div className="flex items-center justify-between px-1">
                      <span className="text-slate-500">Loss</span>
                      <span className="text-rose-400">-${path.lossAmount.toLocaleString()}</span>
                    </div>
                    {/* Probability bar */}
                    <div className="mt-1">
                      <div className="h-1 rounded-full bg-white/5 overflow-hidden">
                        <motion.div className="h-full rounded-full" style={{ background: path.color }}
                          initial={{ width: 0 }} animate={{ width: `${path.probability}%` }} transition={{ delay: i * 0.15 + 0.3 }} />
                      </div>
                      <div className="text-[6px] text-slate-600 mt-0.5">{path.probability}% prob</div>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>

        {/* AI recommendation */}
        <div className="p-2 rounded-lg border border-violet-500/15 bg-violet-950/10">
          <div className="flex items-start gap-1.5">
            <Brain className="w-3 h-3 text-violet-400 flex-shrink-0 mt-0.5" />
            <div>
              <div className="text-[9px] font-semibold text-violet-300 mb-0.5">AI Recommendation: {data.aiRecommendation.toUpperCase()}</div>
              <p className="text-[8px] text-violet-200/80 leading-snug">{data.aiRationale}</p>
              <div className="text-[7px] font-mono text-violet-500/60 mt-0.5">A2 Constraining · {data.aiConfidence}% confidence</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
