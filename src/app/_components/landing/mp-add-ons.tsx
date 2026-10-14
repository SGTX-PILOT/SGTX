"use client";

import { motion, AnimatePresence } from "framer-motion";
import {
  Activity, Brain, Zap, Check, X, Clock, ArrowRight, TrendingUp,
  DollarSign, Globe2, Radio, AlertTriangle, Cpu, Server,
} from "lucide-react";
import {
  LEADS_FUNNEL_VIZ, API_USAGE_DASHBOARD, WEBHOOK_HEALTH,
} from "@/lib/sgtx/landing/portal-mp-data";

// ═══════════════════════════════════════════════════════════════════════════════
// MP PORTAL — 3 STATE-OF-THE-ART ADD-ONS (FINAL PORTAL)
// ═══════════════════════════════════════════════════════════════════════════════

// ─── ADD-ON 1: LEADS FUNNEL + REVENUE DONUT ───────────────────────────────
export function LeadsFunnelRevenue() {
  const data = LEADS_FUNNEL_VIZ;
  const donutSize = 100;
  const donutR = 38;
  const donutCircumference = 2 * Math.PI * donutR;
  // Pre-compute cumulative offsets so we never mutate during render.
  const segmentOffsets = data.revenueBySource.reduce<
    { src: (typeof data.revenueBySource)[number]; offset: number }[]
  >((acc, src, i) => {
    const prev = i === 0 ? 0 : acc[i - 1].offset + acc[i - 1].src.pct;
    acc.push({ src, offset: prev });
    return acc;
  }, []);

  return (
    <div className="rounded-2xl border border-fuchsia-500/15 bg-gradient-to-br from-fuchsia-950/15 to-transparent overflow-hidden">
      <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between bg-fuchsia-950/10">
        <h3 className="text-[13px] font-bold text-white flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-fuchsia-400" /> Leads Funnel + Revenue Donut
        </h3>
        <span className="text-[8px] font-mono text-slate-500">§16.8.6.12</span>
      </div>

      <div className="p-4">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 mb-3">
          {/* Left: Funnel */}
          <div>
            <div className="text-[8px] font-mono uppercase tracking-wider text-slate-500 mb-1.5">Conversion Funnel</div>
            {data.stages.map((stage, i) => {
              const widthPct = (stage.count / data.stages[0].count) * 100;
              const offsetPct = (1 - stage.count / data.stages[0].count) * 50;
              return (
                <motion.div key={i}
                  initial={{ opacity: 0, width: 0 }} animate={{ opacity: 1, width: `${widthPct}%` }}
                  transition={{ delay: i * 0.1, duration: 0.5 }}
                  className="flex items-center gap-1.5 mx-auto mb-0.5"
                  style={{ marginLeft: `${offsetPct}%`, marginRight: `${offsetPct}%` }}
                >
                  <div className="flex-1 h-6 rounded flex items-center justify-between px-2"
                    style={{ background: `${stage.color}12`, border: `1px solid ${stage.color}25` }}>
                    <span className="text-[7px] text-white truncate">{stage.name}</span>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      <span className="text-[8px] font-mono font-bold" style={{ color: stage.color }}>{stage.count}</span>
                      <span className="text-[7px] text-slate-500">({stage.rate}%)</span>
                    </div>
                  </div>
                </motion.div>
              );
            })}
            {/* Conversion rate */}
            <div className="text-center mt-2">
              <span className="text-[9px] text-slate-500">Overall conversion: </span>
              <span className="text-[12px] font-bold text-fuchsia-300">{data.conversionRate}%</span>
            </div>
          </div>

          {/* Right: Donut chart */}
          <div className="flex flex-col items-center">
            <div className="text-[8px] font-mono uppercase tracking-wider text-slate-500 mb-1">Revenue by Source</div>
            <div className="relative" style={{ width: donutSize, height: donutSize }}>
              <svg width={donutSize} height={donutSize} viewBox="0 0 100 100" className="-rotate-90">
                {/* Background ring */}
                <circle cx="50" cy="50" r={donutR} fill="none" stroke="rgba(255,255,255,0.04)" strokeWidth="10" />
                {/* Revenue segments */}
                {segmentOffsets.map(({ src, offset }, i) => {
                  const segmentLength = (src.pct / 100) * donutCircumference;
                  return (
                    <motion.circle key={i} cx="50" cy="50" r={donutR} fill="none" stroke={src.color} strokeWidth="10"
                      strokeDasharray={`${segmentLength} ${donutCircumference - segmentLength}`}
                      strokeDashoffset={-(offset / 100) * donutCircumference}
                      initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 + i * 0.1 }}
                    />
                  );
                })}
              </svg>
              {/* Center text */}
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <div className="text-[16px] font-bold text-white">${(data.totalRevenue / 1000).toFixed(1)}K</div>
                <div className="text-[7px] text-slate-500 uppercase">Total Revenue</div>
                <div className="text-[7px] text-fuchsia-300 mt-0.5">${data.avgRevenuePerLead}/lead</div>
              </div>
            </div>
            {/* Legend */}
            <div className="grid grid-cols-2 gap-1 mt-2 w-full">
              {data.revenueBySource.map((src, i) => (
                <div key={i} className="flex items-center gap-1 text-[7px]">
                  <div className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: src.color }} />
                  <span className="text-slate-400 truncate flex-1">{src.source}</span>
                  <span className="font-mono" style={{ color: src.color }}>${(src.amount/1000).toFixed(1)}K</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* AI summary */}
        <div className="p-2 rounded-lg border border-fuchsia-500/15 bg-fuchsia-950/10">
          <div className="flex items-start gap-1.5">
            <Brain className="w-3 h-3 text-fuchsia-400 flex-shrink-0 mt-0.5" />
            <p className="text-[9px] text-fuchsia-200/90 leading-snug">{data.aiSummary}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── ADD-ON 2: API USAGE DASHBOARD ────────────────────────────────────────
export function APIUsageDashboard() {
  const data = API_USAGE_DASHBOARD;
  const sparkW = 280, sparkH = 50;
  const min = Math.min(...data.sparkline24h);
  const max = Math.max(...data.sparkline24h);
  const range = max - min || 1;
  const points = data.sparkline24h.map((v, i) => ({
    x: (i / (data.sparkline24h.length - 1)) * sparkW,
    y: sparkH - ((v - min) / range) * sparkH,
  }));
  const linePath = points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const areaPath = `${linePath} L ${sparkW} ${sparkH} L 0 ${sparkH} Z`;
  const rateColor = data.rateLimitUsed > 90 ? "#f87171" : data.rateLimitUsed > 75 ? "#fbbf24" : "#34d399";

  return (
    <div className="rounded-2xl border border-cyan-500/15 bg-gradient-to-br from-cyan-950/15 to-transparent overflow-hidden">
      <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between bg-cyan-950/10">
        <h3 className="text-[13px] font-bold text-white flex items-center gap-2">
          <Activity className="w-4 h-4 text-cyan-400" /> API Usage Dashboard
        </h3>
        <span className="text-[8px] font-mono text-slate-500">§18 · 24h window</span>
      </div>

      <div className="p-4">
        {/* Sparkline + rate limit gauge */}
        <div className="flex items-start gap-3 mb-3">
          {/* Sparkline */}
          <div className="flex-1">
            <div className="flex items-baseline justify-between mb-1">
              <span className="text-[8px] text-slate-500 uppercase tracking-wider">API Calls (24h)</span>
              <span className="text-[14px] font-bold text-cyan-300">{data.totalCalls24h.toLocaleString()}</span>
            </div>
            <svg width="100%" height={sparkH} viewBox={`0 0 ${sparkW} ${sparkH}`} preserveAspectRatio="none">
              <defs>
                <linearGradient id="apiGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="rgba(34,211,238,0.15)" />
                  <stop offset="100%" stopColor="rgba(34,211,238,0)" />
                </linearGradient>
              </defs>
              <path d={areaPath} fill="url(#apiGrad)" />
              <motion.path d={linePath} fill="none" stroke="#22d3ee" strokeWidth="1.5"
                initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.5, ease: [0.16, 1, 0.3, 1] }} />
              {/* Peak marker */}
              <circle cx={points[19].x} cy={points[19].y} r="2.5" fill="#fbbf24" />
              <motion.circle cx={points[19].x} cy={points[19].y} r="2.5" fill="none" stroke="#fbbf24"
                animate={{ r: [2.5, 6], opacity: [0.6, 0] }} transition={{ duration: 2, repeat: Infinity }} />
            </svg>
            <div className="flex items-center justify-between text-[6px] font-mono text-slate-600 mt-0.5">
              <span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>24:00</span>
            </div>
          </div>

          {/* Rate limit gauge */}
          <div className="flex-shrink-0 w-14 h-14 relative">
            <svg width="56" height="56" viewBox="0 0 56 56" className="-rotate-90">
              <circle cx="28" cy="28" r="22" fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="4" />
              <motion.circle cx="28" cy="28" r="22" fill="none" stroke={rateColor} strokeWidth="4" strokeLinecap="round"
                initial={{ strokeDashoffset: 138 }} animate={{ strokeDashoffset: 138 - (data.rateLimitUsed / 100) * 138 }}
                transition={{ duration: 1, delay: 0.3 }} style={{ strokeDasharray: 138 }} />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <div className="text-[14px] font-bold" style={{ color: rateColor }}>{data.rateLimitUsed}%</div>
              <div className="text-[6px] text-slate-500">of {data.rateLimit.toLocaleString()}</div>
            </div>
          </div>
        </div>

        {/* Endpoint breakdown */}
        <div className="mb-2">
          <div className="text-[8px] font-mono uppercase tracking-wider text-slate-500 mb-1">Top Endpoints</div>
          <div className="space-y-1">
            {data.endpoints.map((ep, i) => (
              <motion.div key={ep.path}
                initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.06 }}
                className="flex items-center gap-1.5"
              >
                <span className="text-[7px] font-mono text-slate-400 w-32 truncate flex-shrink-0">{ep.path}</span>
                <div className="flex-1 h-1.5 rounded-full bg-white/5 overflow-hidden">
                  <motion.div className="h-full rounded-full" style={{ background: ep.color }}
                    initial={{ width: 0 }} animate={{ width: `${ep.pct}%` }} transition={{ delay: i * 0.06 + 0.2 }} />
                </div>
                <span className="text-[7px] font-mono w-12 text-right" style={{ color: ep.color }}>{ep.calls.toLocaleString()}</span>
                <span className="text-[7px] font-mono text-slate-600 w-10 text-right">{ep.avgLatency}</span>
              </motion.div>
            ))}
          </div>
        </div>

        {/* Latency percentiles */}
        <div className="grid grid-cols-3 gap-1.5 mb-2">
          <Percentile label="p50" value={data.latency.p50} color="#34d399" />
          <Percentile label="p95" value={data.latency.p95} color="#fbbf24" />
          <Percentile label="p99" value={data.latency.p99} color="#f87171" />
        </div>

        {/* AI summary */}
        <div className="p-2 rounded-lg border border-cyan-500/15 bg-cyan-950/10">
          <div className="flex items-start gap-1.5">
            <Brain className="w-3 h-3 text-cyan-400 flex-shrink-0 mt-0.5" />
            <p className="text-[9px] text-cyan-200/90 leading-snug">{data.aiSummary}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function Percentile({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="p-1.5 rounded-lg border border-white/[0.05] bg-white/[0.02] text-center">
      <div className="text-[10px] font-mono font-bold" style={{ color }}>{value}</div>
      <div className="text-[6px] text-slate-500 uppercase">{label}</div>
    </div>
  );
}

// ─── ADD-ON 3: WEBHOOK HEALTH MONITOR ────────────────────────────────────
const DELIVERY_STATUS_META: Record<string, { color: string; icon: any; label: string }> = {
  success: { color: "#34d399", icon: Check, label: "Success" },
  failed: { color: "#f87171", icon: X, label: "Failed" },
  retry: { color: "#fbbf24", icon: Clock, label: "Retry" },
};

export function WebhookHealthMonitor() {
  const data = WEBHOOK_HEALTH;
  const successColor = data.successRate >= 95 ? "#34d399" : data.successRate >= 80 ? "#fbbf24" : "#f87171";

  return (
    <div className="rounded-2xl border border-emerald-500/15 bg-gradient-to-br from-emerald-950/15 to-transparent overflow-hidden">
      <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between bg-emerald-950/10">
        <h3 className="text-[13px] font-bold text-white flex items-center gap-2">
          <Radio className="w-4 h-4 text-emerald-400" /> Webhook Health Monitor
        </h3>
        <span className="text-[8px] font-mono text-slate-500">§18 · ed25519 signed</span>
      </div>

      <div className="p-4">
        {/* Success rate gauge + stats */}
        <div className="flex items-center gap-3 mb-3">
          <div className="relative w-14 h-14 flex-shrink-0">
            <svg width="56" height="56" viewBox="0 0 56 56" className="-rotate-90">
              <circle cx="28" cy="28" r="22" fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="4" />
              <motion.circle cx="28" cy="28" r="22" fill="none" stroke={successColor} strokeWidth="4" strokeLinecap="round"
                initial={{ strokeDashoffset: 138 }} animate={{ strokeDashoffset: 138 - (data.successRate / 100) * 138 }}
                transition={{ duration: 1, delay: 0.3 }} style={{ strokeDasharray: 138 }} />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <div className="text-[14px] font-bold" style={{ color: successColor }}>{data.successRate}%</div>
              <div className="text-[6px] text-slate-500">success</div>
            </div>
          </div>
          <div className="flex-1 grid grid-cols-3 gap-1.5">
            <WebhookStat label="Total" value={String(data.totalToday)} color="#60a5fa" />
            <WebhookStat label="Success" value={String(data.successful)} color="#34d399" />
            <WebhookStat label="Failed" value={String(data.failed)} color="#f87171" />
          </div>
        </div>

        {/* Endpoint info */}
        <div className="p-1.5 rounded-lg bg-white/[0.02] border border-white/[0.05] mb-2">
          <div className="text-[7px] font-mono text-slate-500 truncate">{data.endpoint}</div>
          <div className="flex items-center gap-1 mt-0.5">
            <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-[7px] font-mono text-emerald-400">Active</span>
            <span className="text-[7px] text-slate-600 ml-auto">{data.signingKey}</span>
          </div>
        </div>

        {/* Recent deliveries timeline */}
        <div className="mb-2">
          <div className="text-[8px] font-mono uppercase tracking-wider text-slate-500 mb-1.5">Recent Deliveries</div>
          <div className="space-y-0.5">
            {data.recentDeliveries.map((del, i) => {
              const meta = DELIVERY_STATUS_META[del.status];
              const Icon = meta.icon;
              return (
                <motion.div key={del.id}
                  initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.06 }}
                  className="flex items-center gap-1.5 p-1 rounded border border-white/[0.03] bg-white/[0.01]"
                >
                  <div className="w-1 h-4 rounded-full flex-shrink-0" style={{ background: meta.color }} />
                  <span className="text-[7px] font-mono text-slate-500 w-12 flex-shrink-0">{del.timestamp}</span>
                  <span className="text-[7px] font-mono text-slate-300 w-24 truncate flex-1">{del.event}</span>
                  <span className="text-[7px] font-mono text-slate-500 w-12 text-right">{del.responseTime}</span>
                  <span className="text-[7px] font-mono w-6 text-right" style={{ color: meta.color }}>{del.httpCode}</span>
                  <Icon className="w-2.5 h-2.5 flex-shrink-0" style={{ color: meta.color }} />
                </motion.div>
              );
            })}
          </div>
        </div>

        {/* Retry queue */}
        {data.pendingRetry > 0 && (
          <div className="flex items-center gap-1.5 p-1.5 rounded-lg border border-amber-500/15 bg-amber-950/10 mb-2">
            <Clock className="w-2.5 h-2.5 text-amber-400" />
            <span className="text-[8px] text-amber-300">{data.pendingRetry} pending retries · exponential backoff</span>
          </div>
        )}

        {/* AI summary */}
        <div className="p-2 rounded-lg border border-emerald-500/15 bg-emerald-950/10">
          <div className="flex items-start gap-1.5">
            <Brain className="w-3 h-3 text-emerald-400 flex-shrink-0 mt-0.5" />
            <p className="text-[9px] text-emerald-200/90 leading-snug">{data.aiSummary}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function WebhookStat({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="p-1.5 rounded-lg border border-white/[0.05] bg-white/[0.02] text-center">
      <div className="text-[12px] font-bold" style={{ color }}>{value}</div>
      <div className="text-[6px] text-slate-500 mt-0.5">{label}</div>
    </div>
  );
}
