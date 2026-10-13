"use client";

import { motion, AnimatePresence } from "framer-motion";
import {
  Globe2, Radar, ShieldAlert, Brain, DollarSign, Check,
  AlertTriangle, Activity, FileText, Clock, ArrowRight, TrendingUp,
} from "lucide-react";
import {
  TRADE_FLOW_MAP, FRAUD_RADAR, CLEARANCE_FUNNEL_DATA,
} from "@/lib/sgtx/landing/portal-gov-data";

// ═══════════════════════════════════════════════════════════════════════════════
// GOV PORTAL — 3 STATE-OF-THE-ART ADD-ONS
// ═══════════════════════════════════════════════════════════════════════════════

// ─── ADD-ON 1: TRADE FLOW MAP + RISK HEATMAP ──────────────────────────────
export function TradeFlowMap() {
  const data = TRADE_FLOW_MAP;
  const mapW = 280, mapH = 130;

  const heatColors: Record<string, string> = { high: "#f87171", medium: "#fbbf24", low: "#34d399" };

  return (
    <div className="rounded-2xl border border-gold-500/15 bg-gradient-to-br from-yellow-950/10 to-transparent overflow-hidden"
      style={{ borderColor: "rgba(250,204,21,0.15)" }}>
      <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between" style={{ background: "rgba(250,204,21,0.05)" }}>
        <h3 className="text-[13px] font-bold text-white flex items-center gap-2">
          <Globe2 className="w-4 h-4 text-yellow-400" /> Trade Flow Map + Risk Heatmap
        </h3>
        <span className="text-[8px] font-mono text-slate-500">§20 · §23.2</span>
      </div>

      <div className="p-4">
        {/* SVG Map */}
        <div className="relative rounded-xl border border-white/[0.06] bg-gradient-to-br from-slate-950/50 to-blue-950/20 overflow-hidden mb-3" style={{ height: mapH }}>
          <svg width="100%" height={mapH} viewBox={`0 0 ${mapW} ${mapH}`} preserveAspectRatio="xMidYMid meet">
            {/* Risk heatmap zones */}
            {data.heatmap.highRisk.map((h, i) => (
              <motion.circle key={`h${i}`} cx={h.x * mapW / 100} cy={h.y * mapH / 100} r="20" fill="#f8717110"
                initial={{ opacity: 0 }} animate={{ opacity: 0.4 }} transition={{ delay: 0.3 }} />
            ))}
            {data.heatmap.mediumRisk.map((h, i) => (
              <motion.circle key={`m${i}`} cx={h.x * mapW / 100} cy={h.y * mapH / 100} r="15" fill="#fbbf2410"
                initial={{ opacity: 0 }} animate={{ opacity: 0.3 }} transition={{ delay: 0.4 }} />
            ))}
            {data.heatmap.lowRisk.map((h, i) => (
              <motion.circle key={`l${i}`} cx={h.x * mapW / 100} cy={h.y * mapH / 100} r="10" fill="#34d39910"
                initial={{ opacity: 0 }} animate={{ opacity: 0.15 }} transition={{ delay: 0.5 }} />
            ))}

            {/* Trade flow arrows */}
            {data.flows.map((f, i) => {
              const cx = data.center.x * mapW / 100;
              const cy = data.center.y * mapH / 100;
              const fx = f.x * mapW / 100;
              const fy = f.y * mapH / 100;
              const midX = (cx + fx) / 2;
              const midY = (cy + fy) / 2 - 8;
              return (
                <g key={`f${i}`}>
                  {/* Flow path */}
                  <motion.path d={`M ${cx} ${cy} Q ${midX} ${midY} ${fx} ${fy}`}
                    fill="none" stroke={f.color} strokeWidth="1" opacity="0.3"
                    initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: i * 0.1, duration: 1 }} />
                  {/* Animated dot along path */}
                  <motion.circle r="1.5" fill={f.color}
                    initial={{ offsetDistance: "0%" }} animate={{ offsetDistance: "100%" }}
                    transition={{ duration: 3, repeat: Infinity, delay: i * 0.3 }}>
                    <animateMotion dur="3s" repeatCount="indefinite" path={`M ${cx - fx} ${cy - fy} Q ${midX - fx} ${midY - fy} 0 0`} />
                  </motion.circle>
                </g>
              );
            })}

            {/* Partner markers */}
            {data.flows.map((f, i) => (
              <g key={`p${i}`}>
                <circle cx={f.x * mapW / 100} cy={f.y * mapH / 100} r="3" fill={f.color} />
                <text x={f.x * mapW / 100 + 5} y={f.y * mapH / 100 - 3} fontSize="4" fill={f.color} fontWeight="bold">{f.partner.slice(0, 3).toUpperCase()}</text>
                <text x={f.x * mapW / 100 + 5} y={f.y * mapH / 100 + 1} fontSize="3" fill="rgba(255,255,255,0.3)">{f.volume}</text>
              </g>
            ))}

            {/* Center (Egypt) */}
            <g>
              <circle cx={data.center.x * mapW / 100} cy={data.center.y * mapH / 100} r="5" fill="#facc15" />
              <motion.circle cx={data.center.x * mapW / 100} cy={data.center.y * mapH / 100} r="5" fill="none" stroke="#facc15"
                animate={{ r: [5, 12], opacity: [0.5, 0] }} transition={{ duration: 2, repeat: Infinity }} />
              <text x={data.center.x * mapW / 100 + 7} y={data.center.y * mapH / 100 + 2} fontSize="5" fill="#facc15" fontWeight="bold">EGYPT</text>
            </g>

            {/* Legend */}
            <text x="5" y={mapH - 3} fontSize="4" fill="rgba(248,113,113,0.5)">● High risk</text>
            <text x="55" y={mapH - 3} fontSize="4" fill="rgba(251,191,36,0.5)">● Medium risk</text>
            <text x="115" y={mapH - 3} fontSize="4" fill="rgba(52,211,153,0.5)">● Low risk</text>
            <text x={mapW - 60} y={mapH - 3} fontSize="4" fill="rgba(255,255,255,0.2)">{data.totalVolume} · {data.totalTrades} trades</text>
          </svg>
        </div>

        {/* AI summary */}
        <div className="p-2 rounded-lg border" style={{ borderColor: "rgba(250,204,21,0.15)", background: "rgba(250,204,21,0.05)" }}>
          <div className="flex items-start gap-1.5">
            <Brain className="w-3 h-3 text-yellow-400 flex-shrink-0 mt-0.5" />
            <p className="text-[9px] text-yellow-200/90 leading-snug">{data.aiSummary}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── ADD-ON 2: FRAUD/AML RADAR + SAR QUEUE ────────────────────────────────
export function FraudAMLRadar() {
  const data = FRAUD_RADAR;
  const radarW = 130, radarH = 130;
  const centerX = radarW / 2, centerY = radarH / 2;
  const maxR = 48;

  const indicatorColors: Record<string, string> = { clear: "#34d399", watch: "#fbbf24", alert: "#f87171" };

  return (
    <div className="rounded-2xl border border-rose-500/15 bg-gradient-to-br from-rose-950/15 to-transparent overflow-hidden">
      <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between bg-rose-950/10">
        <h3 className="text-[13px] font-bold text-white flex items-center gap-2">
          <Radar className="w-4 h-4 text-rose-400" /> Fraud/AML Radar + SAR Queue
        </h3>
        <span className="text-[8px] font-mono text-slate-500">§3.3 · A2/A3</span>
      </div>

      <div className="p-4">
        <div className="flex items-start gap-3 mb-3">
          {/* Circular radar */}
          <div className="flex-shrink-0">
            <svg width={radarW} height={radarH} viewBox={`0 0 ${radarW} ${radarH}`}>
              {/* Radar rings */}
              {[maxR, maxR * 0.66, maxR * 0.33].map((r, i) => (
                <circle key={i} cx={centerX} cy={centerY} r={r} fill="none" stroke="rgba(248,113,113,0.08)" strokeWidth="0.5" />
              ))}
              {/* Radar sectors (5 indicators) */}
              {data.indicators.map((ind, i) => {
                const angle = (Math.PI * 2 * i) / data.indicators.length - Math.PI / 2;
                const scoreR = (ind.score / 100) * maxR;
                const color = indicatorColors[ind.status] || "#94a3b8";
                const x = centerX + scoreR * Math.cos(angle);
                const y = centerY + scoreR * Math.sin(angle);
                const labelX = centerX + (maxR + 8) * Math.cos(angle);
                const labelY = centerY + (maxR + 8) * Math.sin(angle);
                return (
                  <g key={ind.id}>
                    {/* Sector line */}
                    <line x1={centerX} y1={centerY} x2={centerX + maxR * Math.cos(angle)} y2={centerY + maxR * Math.sin(angle)} stroke="rgba(255,255,255,0.04)" strokeWidth="0.5" />
                    {/* Score dot */}
                    <motion.circle cx={x} cy={y} r="3" fill={color}
                      initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: i * 0.1 }} />
                    {ind.status === "watch" && (
                      <motion.circle cx={x} cy={y} r="3" fill="none" stroke={color}
                        animate={{ r: [3, 7], opacity: [0.6, 0] }} transition={{ duration: 1.5, repeat: Infinity }} />
                    )}
                    {/* Label */}
                    <text x={labelX} y={labelY + 2} textAnchor="middle" fontSize="3.5" fill={color} opacity="0.7">{ind.name.split(" ")[0]}</text>
                    <text x={labelX} y={labelY + 6} textAnchor="middle" fontSize="3" fill="rgba(255,255,255,0.3)">{ind.score}</text>
                  </g>
                );
              })}
              {/* Center */}
              <circle cx={centerX} cy={centerY} r="3" fill="#f87171" />
              {/* Sweep animation */}
              <motion.line x1={centerX} y1={centerY} x2={centerX + maxR} y2={centerY}
                stroke="rgba(248,113,113,0.2)" strokeWidth="1"
                animate={{ rotate: 360 }} transition={{ duration: 4, repeat: Infinity, ease: "linear" }}
                style={{ transformOrigin: `${centerX}px ${centerY}px` }} />
            </svg>
          </div>

          {/* Indicator details */}
          <div className="flex-1 min-w-0 space-y-1">
            {data.indicators.map(ind => {
              const color = indicatorColors[ind.status];
              return (
                <div key={ind.id} className="flex items-center gap-1.5 text-[8px]">
                  <div className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: color }} />
                  <span className="text-slate-400 w-20 truncate">{ind.name}</span>
                  <div className="flex-1 h-1 rounded-full bg-white/5 overflow-hidden">
                    <motion.div className="h-full rounded-full" style={{ background: color }}
                      initial={{ width: 0 }} animate={{ width: `${ind.score}%` }} transition={{ delay: 0.3 }} />
                  </div>
                  <span className="font-mono w-6 text-right" style={{ color }}>{ind.score}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* SAR Queue */}
        <div className="mb-2">
          <div className="text-[8px] font-mono uppercase tracking-wider text-slate-500 mb-1.5 flex items-center gap-1">
            <FileText className="w-2.5 h-2.5" /> SAR Queue ({data.sarQueue.length})
          </div>
          <div className="space-y-1">
            {data.sarQueue.map(sar => {
              const isFiled = sar.status === "filed";
              const color = isFiled ? "#34d399" : "#fbbf24";
              return (
                <div key={sar.id} className="flex items-center gap-1.5 p-1.5 rounded border border-white/[0.04] bg-white/[0.02]">
                  <div className="w-1 h-6 rounded-full flex-shrink-0" style={{ background: color }} />
                  <div className="flex-1 min-w-0">
                    <div className="text-[8px] font-mono text-white truncate">{sar.id} · {sar.type}</div>
                    <div className="text-[7px] text-slate-500 truncate">{sar.ustn} · {sar.complianceOfficer}</div>
                  </div>
                  <div className="flex flex-col items-end flex-shrink-0">
                    {sar.aiGenerated && <span className="text-[6px] font-mono text-amber-400">AI-gen</span>}
                    <span className="text-[7px] font-mono" style={{ color }}>{isFiled ? "✓ Filed" : sar.deadline ? `⏳ ${sar.deadline}` : "—"}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* AI summary */}
        <div className="p-2 rounded-lg border border-rose-500/15 bg-rose-950/10">
          <div className="flex items-start gap-1.5">
            <Brain className="w-3 h-3 text-rose-400 flex-shrink-0 mt-0.5" />
            <p className="text-[9px] text-rose-200/90 leading-snug">{data.aiSummary}</p>
          </div>
          <div className="text-[7px] font-mono text-rose-500/60 mt-0.5">A2 Detection · A3 Escalation (human approval required for SAR filing)</div>
        </div>
      </div>
    </div>
  );
}

// ─── ADD-ON 3: CLEARANCE FUNNEL + REVENUE TRACKER ──────────────────────────
export function ClearanceFunnelRevenue() {
  const data = CLEARANCE_FUNNEL_DATA;
  const maxCount = Math.max(...data.stages.map(s => s.count));
  const funnelW = 200;

  return (
    <div className="rounded-2xl border border-blue-500/15 bg-gradient-to-br from-blue-950/15 to-transparent overflow-hidden">
      <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between bg-blue-950/10">
        <h3 className="text-[13px] font-bold text-white flex items-center gap-2">
          <Activity className="w-4 h-4 text-blue-400" /> Clearance Funnel + Revenue Tracker
        </h3>
        <span className="text-[8px] font-mono text-slate-500">§6.6 · §13</span>
      </div>

      <div className="p-4">
        {/* Funnel visualization */}
        <div className="mb-3">
          {data.stages.map((stage, i) => {
            const widthPct = (stage.count / maxCount) * 100;
            const offsetPct = (1 - stage.count / maxCount) * 50;
            return (
              <motion.div key={stage.id}
                initial={{ opacity: 0, width: 0 }} animate={{ opacity: 1, width: `${widthPct}%` }}
                transition={{ delay: i * 0.08, duration: 0.5 }}
                className="flex items-center gap-2 mx-auto mb-0.5"
                style={{ marginLeft: `${offsetPct}%`, marginRight: `${offsetPct}%` }}
              >
                <div className="flex-1 h-5 rounded flex items-center justify-between px-2"
                  style={{ background: `${stage.color}15`, border: `1px solid ${stage.color}30` }}>
                  <span className="text-[7px] text-white truncate">{stage.name}</span>
                  <span className="text-[8px] font-mono font-bold" style={{ color: stage.color }}>{stage.count}</span>
                </div>
              </motion.div>
            );
          })}
        </div>

        {/* Channel rates */}
        <div className="flex items-center gap-2 mb-3">
          <div className="flex-1 p-1.5 rounded-lg border border-emerald-500/15 bg-emerald-950/10 text-center">
            <div className="text-[14px] font-bold text-emerald-300">{data.greenChannelRate}%</div>
            <div className="text-[6px] text-slate-500 uppercase">Green (auto)</div>
          </div>
          <div className="flex-1 p-1.5 rounded-lg border border-rose-500/15 bg-rose-950/10 text-center">
            <div className="text-[14px] font-bold text-rose-300">{data.redChannelRate}%</div>
            <div className="text-[6px] text-slate-500 uppercase">Red (inspect)</div>
          </div>
          <div className="flex-1 p-1.5 rounded-lg border border-white/[0.06] bg-white/[0.02] text-center">
            <div className="text-[10px] font-bold text-white">{data.avgClearanceTime.split(" ")[0]}</div>
            <div className="text-[6px] text-slate-500 uppercase">Avg green</div>
          </div>
        </div>

        {/* Revenue tracker */}
        <div className="p-2.5 rounded-lg border border-white/[0.06] bg-white/[0.02] mb-2">
          <div className="flex items-center gap-1.5 mb-2">
            <DollarSign className="w-3 h-3 text-emerald-400" />
            <span className="text-[10px] font-semibold text-white">Revenue Collection</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <RevenueBox label="Today" duty={data.revenue.today.duty} vat={data.revenue.today.vat} fees={data.revenue.today.fees} total={data.revenue.today.total} color="#60a5fa" />
            <RevenueBox label="Month" duty={data.revenue.month.duty} vat={data.revenue.month.vat} fees={data.revenue.month.fees} total={data.revenue.month.total} color="#34d399" highlight />
            <RevenueBox label="Year" duty={data.revenue.year.duty} vat={data.revenue.year.vat} fees={data.revenue.year.fees} total={data.revenue.year.total} color="#a78bfa" />
          </div>
          <div className="flex items-center justify-between mt-1.5 pt-1.5 border-t border-white/[0.04] text-[8px]">
            <span className="text-slate-500">FTA savings (duty waived):</span>
            <span className="font-mono text-emerald-300">${data.revenue.ftaSavings.toLocaleString()}</span>
          </div>
        </div>

        {/* AI summary */}
        <div className="p-2 rounded-lg border border-blue-500/15 bg-blue-950/10">
          <div className="flex items-start gap-1.5">
            <Brain className="w-3 h-3 text-blue-400 flex-shrink-0 mt-0.5" />
            <p className="text-[9px] text-blue-200/90 leading-snug">{data.aiSummary}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function RevenueBox({ label, duty, vat, fees, total, color, highlight }: { label: string; duty: number; vat: number; fees: number; total: number; color: string; highlight?: boolean }) {
  return (
    <div className={`p-1.5 rounded ${highlight ? "bg-emerald-500/5 border border-emerald-500/15" : ""}`}>
      <div className="text-[7px] text-slate-500 uppercase mb-0.5">{label}</div>
      <div className="text-[12px] font-bold" style={{ color }}>${(total / 1000).toFixed(1)}K</div>
      <div className="text-[6px] text-slate-600 font-mono mt-0.5">D:$${(duty/1000).toFixed(0)}K V:$${(vat/1000).toFixed(0)}K</div>
    </div>
  );
}
