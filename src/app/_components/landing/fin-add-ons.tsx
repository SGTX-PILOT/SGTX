"use client";

import { motion, AnimatePresence } from "framer-motion";
import {
  Calculator, TrendingDown, ShieldCheck, Check, Brain, Activity,
  Network, AlertTriangle, Target, DollarSign, Gauge, Zap,
} from "lucide-react";
import {
  RISK_SIMULATOR, GNN_RISK_GRAPH, BID_POSITIONING,
} from "@/lib/sgtx/landing/portal-fin-data";

// ═══════════════════════════════════════════════════════════════════════════════
// FIN BANK PORTAL — 3 STATE-OF-THE-ART ADD-ONS
// ═══════════════════════════════════════════════════════════════════════════════

// ─── ADD-ON 1: RISK SIMULATOR + LP WATERFALL ───────────────────────────────
export function RiskSimulatorWaterfall() {
  const data = RISK_SIMULATOR;
  const w = 280, h = 80;
  const maxVal = Math.max(...data.waterfall.map(d => Math.abs(d.value)));
  const barW = (w - 40) / data.waterfall.length;

  // Calculate cumulative for waterfall — use reduce to avoid mutating during render.
  const bars = data.waterfall.reduce<
    Array<
      (typeof data.waterfall)[number] & {
        start: number;
        end: number;
        height: number;
      }
    >
  >((acc, d) => {
    const prev = acc.length === 0 ? 0 : acc[acc.length - 1].end;
    let end: number;
    if (d.type === "exposure" || d.type === "loss" || d.type === "recovery" || d.type === "loss-recovery") {
      end = prev + d.value;
    } else {
      end = d.value;
    }
    acc.push({ ...d, start: prev, end, height: Math.abs(d.value) });
    return acc;
  }, []);

  return (
    <div className="rounded-2xl border border-emerald-500/15 bg-gradient-to-br from-emerald-950/15 to-transparent overflow-hidden">
      <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between bg-emerald-950/10">
        <h3 className="text-[13px] font-bold text-white flex items-center gap-2">
          <Calculator className="w-4 h-4 text-emerald-400" /> Risk Simulator + LP Waterfall
        </h3>
        <span className="text-[8px] font-mono text-slate-500">§10 · A2 Risk Scoring</span>
      </div>

      <div className="p-4">
        {/* Input + Result */}
        <div className="grid grid-cols-4 gap-1.5 mb-3">
          <RiskMetric label="PD" value={`${data.inputs.pd}%`} color="#f87171" sub="Probability" />
          <RiskMetric label="LGD" value={`${data.inputs.lgd}%`} color="#fbbf24" sub="Loss Given" />
          <RiskMetric label="EAD" value={`$${(data.inputs.ead/1000).toFixed(0)}K`} color="#60a5fa" sub="Exposure" />
          <RiskMetric label="EL" value={`$${data.results.expectedLoss.toLocaleString()}`} color="#34d399" sub="Expected Loss" highlight />
        </div>

        {/* LP Waterfall chart */}
        <div className="rounded-lg border border-white/[0.06] bg-slate-950/30 p-2 mb-3">
          <div className="text-[8px] font-mono text-slate-500 mb-1">LP Waterfall — Exposure → Final</div>
          <svg width="100%" height={h} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
            {/* Waterfall bars */}
            {bars.map((bar, i) => {
              const barH = (Math.abs(bar.value) / maxVal) * (h - 20);
              const y = h - 10 - barH - (bar.type === "recovery" || bar.type === "loss-recovery" ? (bars[0].height / maxVal) * (h - 20) - barH : 0);
              const x = 20 + i * barW;
              return (
                <motion.g key={i}
                  initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.12 }}
                >
                  <rect x={x} y={h - 10 - barH} width={barW - 6} height={barH} rx="1" fill={`${bar.color}30`} stroke={bar.color} strokeWidth="0.5" />
                  <rect x={x} y={h - 10 - barH} width={barW - 6} height={Math.max(barH, 2)} rx="1" fill={`${bar.color}80`} />
                  {/* Connector line */}
                  {i < bars.length - 1 && (
                    <line x1={x + barW - 6} y1={h - 10 - barH} x2={x + barW} y2={h - 10 - barH} stroke={bar.color} strokeWidth="0.5" strokeDasharray="1 1" opacity="0.4" />
                  )}
                  <text x={x + (barW - 6) / 2} y={h - 4} textAnchor="middle" fontSize="4" fill="rgba(255,255,255,0.4)">{bar.label.split(" ")[0]}</text>
                </motion.g>
              );
            })}
            {/* Baseline */}
            <line x1="0" y1={h - 10} x2={w} y2={h - 10} stroke="rgba(255,255,255,0.08)" strokeWidth="0.5" />
          </svg>
          {/* Legend */}
          <div className="flex items-center gap-2 mt-1 text-[6px] font-mono text-slate-600">
            {data.waterfall.map(d => (
              <span key={d.label} className="flex items-center gap-0.5"><div className="w-1.5 h-1.5 rounded-sm" style={{ background: d.color }} /> {d.label}</span>
            ))}
          </div>
        </div>

        {/* Basel III */}
        <div className="flex items-center justify-between p-2 rounded-lg border border-white/[0.05] bg-white/[0.02] mb-2">
          <div>
            <div className="text-[9px] text-slate-400">Basel III RWA</div>
            <div className="text-[12px] font-bold text-white">${(data.results.baselRWA / 1000).toFixed(0)}K</div>
          </div>
          <div>
            <div className="text-[9px] text-slate-400">Capital Charge (8%)</div>
            <div className="text-[12px] font-bold text-amber-300">${data.results.capitalCharge.toLocaleString()}</div>
          </div>
          <div>
            <div className="text-[9px] text-slate-400">Risk Grade</div>
            <div className="text-[12px] font-bold" style={{ color: data.results.riskGradeColor }}>{data.results.riskGrade}</div>
          </div>
        </div>

        {/* AI assessment */}
        <div className="p-2 rounded-lg border border-emerald-500/15 bg-emerald-950/10">
          <div className="flex items-start gap-1.5">
            <Brain className="w-3 h-3 text-emerald-400 flex-shrink-0 mt-0.5" />
            <p className="text-[9px] text-emerald-200/90 leading-snug">{data.aiAssessment}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── ADD-ON 2: GNN RISK GRAPH ──────────────────────────────────────────────
export function GNNRiskGraph() {
  const data = GNN_RISK_GRAPH;
  const mapW = 280, mapH = 120;
  const center = { x: 50, y: 55 };

  const nodeColors: Record<string, string> = {
    clean: "#34d399", watchlist: "#fbbf24", sanctioned: "#f87171",
  };

  return (
    <div className="rounded-2xl border border-blue-500/15 bg-gradient-to-br from-blue-950/15 to-transparent overflow-hidden">
      <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between bg-blue-950/10">
        <h3 className="text-[13px] font-bold text-white flex items-center gap-2">
          <Network className="w-4 h-4 text-blue-400" /> GNN Risk Graph — Sanctions Network
        </h3>
        <span className="text-[8px] font-mono text-slate-500">§22 Add-On 1 · A2</span>
      </div>

      <div className="p-4">
        {/* Network graph */}
        <div className="relative rounded-lg border border-white/[0.06] bg-slate-950/30 overflow-hidden mb-3" style={{ height: mapH }}>
          <svg width="100%" height={mapH} viewBox={`0 0 ${mapW} ${mapH}`} preserveAspectRatio="xMidYMid meet">
            {/* Edges */}
            {data.edges.map((e, i) => {
              const from = data.nodes.find(n => n.id === e.from) || center;
              const to = data.nodes.find(n => n.id === e.to);
              if (!to) return null;
              const x1 = (from === center ? center : from).x * mapW / 100;
              const y1 = (from === center ? center : from).y * mapH / 100;
              const x2 = to.x * mapW / 100;
              const y2 = to.y * mapH / 100;
              return (
                <motion.line key={`e${i}`} x1={x1} y1={y1} x2={x2} y2={y2}
                  stroke={e.color} strokeWidth={e.weight * 2} opacity="0.3"
                  initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: i * 0.1 }} />
              );
            })}

            {/* Center node (counterparty) */}
            <g>
              <circle cx={center.x * mapW / 100} cy={center.y * mapH / 100} r="8" fill="rgba(96,165,250,0.2)" stroke="#60a5fa" strokeWidth="1.5" />
              <text x={center.x * mapW / 100} y={center.y * mapH / 100 + 2} textAnchor="middle" fontSize="5" fill="white" fontWeight="bold">NH3T</text>
              <motion.circle cx={center.x * mapW / 100} cy={center.y * mapH / 100} r="8" fill="none" stroke="#60a5fa"
                animate={{ r: [8, 14], opacity: [0.4, 0] }} transition={{ duration: 2, repeat: Infinity }} />
            </g>

            {/* Other nodes */}
            {data.nodes.map((n, i) => {
              const color = nodeColors[n.status] || "#94a3b8";
              const r = n.status === "sanctioned" ? 5 : n.status === "watchlist" ? 4 : 3.5;
              return (
                <motion.g key={n.id}
                  initial={{ opacity: 0, scale: 0 }} animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: i * 0.08 }}>
                  <circle cx={n.x * mapW / 100} cy={n.y * mapH / 100} r={r} fill={`${color}30`} stroke={color} strokeWidth="1" />
                  {n.status === "sanctioned" && (
                    <motion.circle cx={n.x * mapW / 100} cy={n.y * mapH / 100} r={r} fill="none" stroke={color}
                      animate={{ r: [r, r + 4], opacity: [0.6, 0] }} transition={{ duration: 1.5, repeat: Infinity }} />
                  )}
                  <text x={n.x * mapW / 100} y={n.y * mapH / 100 + 2} textAnchor="middle" fontSize="4" fill={color} fontWeight="bold">{n.id}</text>
                </motion.g>
              );
            })}

            {/* Proximity score overlay */}
            <text x={5} y={mapH - 5} fontSize="5" fill="rgba(96,165,250,0.5)">SANCTIONS PROXIMITY: {data.sanctionsProximityScore}/100 ({data.proximityLevel})</text>
          </svg>
        </div>

        {/* Node legend */}
        <div className="grid grid-cols-3 gap-1.5 mb-2">
          <LegendItem color="#34d399" label="Clean" count={data.nodes.filter(n => n.status === "clean").length} />
          <LegendItem color="#fbbf24" label="Watchlist" count={data.nodes.filter(n => n.status === "watchlist").length} />
          <LegendItem color="#f87171" label="Sanctioned" count={data.nodes.filter(n => n.status === "sanctioned").length} />
        </div>

        {/* AI assessment */}
        <div className="p-2 rounded-lg border border-blue-500/15 bg-blue-950/10">
          <div className="flex items-start gap-1.5">
            <Brain className="w-3 h-3 text-blue-400 flex-shrink-0 mt-0.5" />
            <p className="text-[9px] text-blue-200/90 leading-snug">{data.aiAssessment}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── ADD-ON 3: COMPETITIVE BID POSITIONING ────────────────────────────────
export function BidPositioning() {
  const data = BID_POSITIONING;
  const spectrumW = 280;

  return (
    <div className="rounded-2xl border border-violet-500/15 bg-gradient-to-br from-violet-950/15 to-transparent overflow-hidden">
      <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between bg-violet-950/10">
        <h3 className="text-[13px] font-bold text-white flex items-center gap-2">
          <Target className="w-4 h-4 text-violet-400" /> Competitive Bid Positioning
        </h3>
        <span className="text-[8px] font-mono text-slate-500">§10.4 · A1 Bid Optimizer</span>
      </div>

      <div className="p-4">
        {/* Rate spectrum */}
        <div className="mb-4">
          <div className="text-[9px] text-slate-500 mb-2">{data.opportunity}</div>
          {/* Spectrum bar */}
          <div className="relative" style={{ height: 40 }}>
            <div className="absolute top-5 left-0 right-0 h-1 rounded-full bg-gradient-to-r from-emerald-500/30 via-amber-500/30 to-rose-500/30" />
            {/* Bid dots */}
            {data.bids.map((bid, i) => {
              const pos = ((bid.apr - data.spectrumMin) / (data.spectrumMax - data.spectrumMin)) * spectrumW;
              const isMine = bid.isMine;
              const color = isMine ? "#a78bfa" : "#64748b";
              return (
                <motion.div key={i}
                  initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.1 }}
                  className="absolute flex flex-col items-center"
                  style={{ left: `calc(${(pos / spectrumW) * 100}% - 20px)`, top: 0 }}
                >
                  {/* Win probability bar */}
                  <div className="w-8 h-3 rounded-t bg-white/5 overflow-hidden mb-1">
                    <motion.div className="h-full rounded-t" style={{ background: isMine ? "#a78bfa" : "#64748b" }}
                      initial={{ height: 0 }} animate={{ height: `${bid.winProbability}%` }} transition={{ delay: i * 0.1 + 0.3 }} />
                  </div>
                  {/* Dot */}
                  <div className={`w-3 h-3 rounded-full ${isMine ? "ring-2 ring-violet-400 ring-offset-1 ring-offset-transparent" : ""}`}
                    style={{ background: color, boxShadow: isMine ? "0 0 8px #a78bfa80" : "none" }} />
                  {/* Label */}
                  <div className="text-[7px] mt-0.5" style={{ color: isMine ? "#a78bfa" : "#64748b" }}>
                    {isMine ? "YOU" : bid.bidder.split("(")[0].trim()}
                  </div>
                  <div className="text-[7px] font-mono" style={{ color: isMine ? "#a78bfa" : "#64748b" }}>{bid.apr}%</div>
                </motion.div>
              );
            })}
            {/* AI optimized position */}
            <motion.div
              initial={{ opacity: 0, scale: 0.5 }} animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.6 }}
              className="absolute flex flex-col items-center"
              style={{ left: `calc(${((data.aiOptimized.suggestedApr - data.spectrumMin) / (data.spectrumMax - data.spectrumMin)) * 100}% - 20px)`, top: 28 }}
            >
              <Zap className="w-3 h-3 text-emerald-400" />
              <div className="text-[7px] font-bold text-emerald-400">AI: {data.aiOptimized.suggestedApr}%</div>
            </motion.div>
          </div>
          {/* Spectrum labels */}
          <div className="flex items-center justify-between text-[7px] font-mono text-slate-600 mt-1">
            <span>{data.spectrumMin}% (low rate)</span>
            <span>{data.spectrumMax}% (high rate)</span>
          </div>
        </div>

        {/* Bid details */}
        <div className="space-y-1 mb-2">
          {data.bids.map((bid, i) => (
            <div key={i} className={`flex items-center gap-2 p-1.5 rounded-lg border ${bid.isMine ? "border-violet-500/20 bg-violet-500/5" : "border-white/[0.04] bg-white/[0.02]"}`}>
              <span className="text-[8px] font-semibold text-white w-24 truncate">{bid.bidder}</span>
              <span className="text-[8px] font-mono text-slate-400">{bid.apr}% APR</span>
              <span className="text-[7px] text-slate-500">{bid.collateral}</span>
              <span className="text-[8px] font-mono ml-auto" style={{ color: bid.winProbability > 30 ? "#34d399" : "#64748b" }}>{bid.winProbability}% win</span>
            </div>
          ))}
        </div>

        {/* AI optimizer */}
        <div className="p-2 rounded-lg border border-emerald-500/15 bg-emerald-950/10">
          <div className="flex items-start gap-1.5">
            <Zap className="w-3 h-3 text-emerald-400 flex-shrink-0 mt-0.5" />
            <div>
              <div className="text-[9px] font-semibold text-emerald-300 mb-0.5">AI Bid Optimizer — Suggested: {data.aiOptimized.suggestedApr}% APR ({data.aiOptimized.winProbability}% win prob)</div>
              <p className="text-[8px] text-emerald-200/80 leading-snug">{data.aiOptimized.rationale}</p>
              <div className="text-[7px] font-mono text-emerald-500/60 mt-0.5">A1 Advisory · {data.aiOptimized.confidence}% confidence</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Helper components ──────────────────────────────────────────────────────
function RiskMetric({ label, value, color, sub, highlight }: { label: string; value: string; color: string; sub: string; highlight?: boolean }) {
  return (
    <div className={`p-1.5 rounded-lg border text-center ${highlight ? "border-emerald-500/30 bg-emerald-500/5" : "border-white/[0.05] bg-white/[0.02]"}`}>
      <div className="text-[9px] text-slate-500 uppercase tracking-wider">{label}</div>
      <div className="text-[12px] font-bold" style={{ color }}>{value}</div>
      <div className="text-[6px] text-slate-600">{sub}</div>
    </div>
  );
}

function LegendItem({ color, label, count }: { color: string; label: string; count: number }) {
  return (
    <div className="flex items-center justify-center gap-1 p-1 rounded border border-white/[0.04] bg-white/[0.02]">
      <div className="w-1.5 h-1.5 rounded-full" style={{ background: color }} />
      <span className="text-[7px] text-slate-400">{label} ({count})</span>
    </div>
  );
}
