"use client";

import { motion, AnimatePresence } from "framer-motion";
import {
  Scale, Brain, Zap, Check, Clock, Activity, Cpu, KeyRound,
  ShieldCheck, AlertTriangle, Server, GitBranch, ArrowRight, X,
} from "lucide-react";
import {
  BLAST_RADIUS, MULTISIG_CEREMONY, SYSTEM_TOPOLOGY,
} from "@/lib/sgtx/landing/portal-adm-data";

// ═══════════════════════════════════════════════════════════════════════════════
// ADMIN PORTAL — 3 STATE-OF-THE-ART ADD-ONS
// ═══════════════════════════════════════════════════════════════════════════════

// ─── ADD-ON 1: CONSTITUTIONAL BLAST RADIUS VISUALIZER ────────────────────
const IMPACT_COLORS: Record<string, string> = { high: "#f87171", medium: "#fbbf24", low: "#34d399" };

export function BlastRadiusVisualizer() {
  const data = BLAST_RADIUS;
  const mapW = 280, mapH = 140;
  const centerX = mapW / 2, centerY = mapH / 2;
  const ringRadii = [30, 55, 80];

  // Collect all items for placement
  const allItems = data.rings.flatMap(r => r.items.map(item => ({ ...item, level: r.level, ringIndex: r.items.indexOf(item) })));
  const itemsPerRing = data.rings.map(r => r.items.length);

  return (
    <div className="rounded-2xl border border-purple-500/15 bg-gradient-to-br from-purple-950/15 to-transparent overflow-hidden">
      <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between bg-purple-950/10">
        <h3 className="text-[13px] font-bold text-white flex items-center gap-2">
          <Scale className="w-4 h-4 text-purple-400" /> Constitutional Blast Radius
        </h3>
        <span className="text-[8px] font-mono text-slate-500">§3.6 · A1 Impact</span>
      </div>

      <div className="p-4">
        {/* Amendment header */}
        <div className="p-2.5 rounded-lg border border-purple-500/20 bg-purple-950/10 mb-3">
          <div className="text-[10px] font-semibold text-purple-200">{data.amendment}</div>
          <div className="text-[8px] font-mono text-slate-500 mt-0.5">{data.layer}</div>
        </div>

        {/* Blast radius SVG */}
        <div className="relative rounded-lg border border-white/[0.06] bg-slate-950/30 overflow-hidden mb-3" style={{ height: mapH }}>
          <svg width="100%" height={mapH} viewBox={`0 0 ${mapW} ${mapH}`} preserveAspectRatio="xMidYMid meet">
            {/* Concentric rings */}
            {ringRadii.map((r, i) => (
              <motion.circle key={i} cx={centerX} cy={centerY} r={r}
                fill="none" stroke="rgba(167,139,250,0.08)" strokeWidth="0.5" strokeDasharray="2 3"
                initial={{ opacity: 0, scale: 0 }} animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: i * 0.2 }} style={{ transformOrigin: `${centerX}px ${centerY}px` }} />
            ))}

            {/* Animated ripple propagation */}
            {[0, 1, 2].map(i => (
              <motion.circle key={`ripple${i}`} cx={centerX} cy={centerY} r={0}
                fill="none" stroke="rgba(167,139,250,0.3)" strokeWidth="1"
                animate={{ r: [0, ringRadii[2]], opacity: [0.5, 0] }}
                transition={{ duration: 2.5, repeat: Infinity, delay: i * 0.8, ease: "easeOut" }}
              />
            ))}

            {/* Ring labels */}
            {data.rings.map((ring, i) => (
              <text key={ring.level} x={centerX} y={centerY - ringRadii[i] + 6} textAnchor="middle" fontSize="5" fill="rgba(167,139,250,0.5)" fontWeight="bold">
                {ring.label}
              </text>
            ))}

            {/* Center node (amendment) */}
            <g>
              <circle cx={centerX} cy={centerY} r="8" fill="rgba(167,139,250,0.2)" stroke="#a78bfa" strokeWidth="1.5" />
              <text x={centerX} y={centerY + 2} textAnchor="middle" fontSize="5" fill="#a78bfa" fontWeight="bold">A5+</text>
              <motion.circle cx={centerX} cy={centerY} r="8" fill="none" stroke="#a78bfa"
                animate={{ r: [8, 14], opacity: [0.4, 0] }} transition={{ duration: 2, repeat: Infinity }} />
            </g>

            {/* Impact items placed around rings */}
            {data.rings.map((ring, ringIdx) => {
              const r = ringRadii[ringIdx];
              return ring.items.map((item, itemIdx) => {
                const angle = (Math.PI * 2 * itemIdx) / ring.items.length - Math.PI / 2 + (ringIdx * 0.3);
                const x = centerX + r * Math.cos(angle);
                const y = centerY + r * Math.sin(angle);
                const color = IMPACT_COLORS[item.impact];
                return (
                  <motion.g key={`${ringIdx}-${itemIdx}`}
                    initial={{ opacity: 0, scale: 0 }} animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: 0.3 + ringIdx * 0.2 + itemIdx * 0.08 }}>
                    <circle cx={x} cy={y} r="4" fill={`${color}30`} stroke={color} strokeWidth="0.5" />
                    <text x={x} y={y + 2} textAnchor="middle" fontSize="3" fill={color} fontWeight="bold">
                      {item.name.split(" ")[0].slice(0, 4)}
                    </text>
                  </motion.g>
                );
              });
            })}
          </svg>
        </div>

        {/* Impact legend + items list */}
        <div className="space-y-1 mb-2">
          {data.rings.map((ring, i) => (
            <div key={i} className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[8px] font-mono text-slate-500 w-20 flex-shrink-0">{ring.label}:</span>
              {ring.items.map((item, j) => (
                <span key={j} className="text-[7px] px-1.5 py-0.5 rounded border" style={{ background: `${IMPACT_COLORS[item.impact]}10`, color: IMPACT_COLORS[item.impact], borderColor: `${IMPACT_COLORS[item.impact]}20` }}>
                  {item.name}
                </span>
              ))}
            </div>
          ))}
        </div>

        {/* AI summary */}
        <div className="p-2 rounded-lg border border-purple-500/15 bg-purple-950/10">
          <div className="flex items-start gap-1.5">
            <Brain className="w-3 h-3 text-purple-400 flex-shrink-0 mt-0.5" />
            <p className="text-[9px] text-purple-200/90 leading-snug">{data.aiSummary}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── ADD-ON 2: LIVE MULTISIG SIGNING CEREMONY ────────────────────────────
const SIGN_STATUS_META: Record<string, { color: string; label: string; icon: any }> = {
  signed: { color: "#34d399", label: "Signed", icon: Check },
  pending: { color: "#fbbf24", label: "Pending", icon: Clock },
  offline: { color: "#94a3b8", label: "Offline", icon: X },
};

export function MultisigCeremonyLive() {
  const data = MULTISIG_CEREMONY;
  const thresholdMet = data.signed >= data.threshold;

  return (
    <div className="rounded-2xl border border-indigo-500/15 bg-gradient-to-br from-indigo-950/15 to-transparent overflow-hidden">
      <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between bg-indigo-950/10">
        <h3 className="text-[13px] font-bold text-white flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-indigo-400" /> Live Multisig Signing Ceremony
        </h3>
        <span className="text-[8px] font-mono text-slate-500">{data.proposalId}</span>
      </div>

      <div className="p-4">
        {/* Proposal */}
        <div className="p-2 rounded-lg bg-white/[0.02] border border-white/[0.05] mb-3">
          <div className="text-[10px] font-semibold text-white">{data.proposal}</div>
          <div className="text-[8px] font-mono text-slate-500 mt-0.5">L0 Immutable · 3-of-5 multisig · 30-day notice</div>
        </div>

        {/* Threshold gauge */}
        <div className="flex items-center gap-3 mb-3">
          {/* Circular threshold gauge */}
          <div className="relative w-14 h-14 flex-shrink-0">
            <svg width="56" height="56" viewBox="0 0 56 56" className="-rotate-90">
              <circle cx="28" cy="28" r="22" fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="4" />
              <motion.circle cx="28" cy="28" r="22" fill="none" stroke={thresholdMet ? "#34d399" : "#fbbf24"} strokeWidth="4" strokeLinecap="round"
                initial={{ strokeDashoffset: 138 }} animate={{ strokeDashoffset: 138 - (data.signed / data.total) * 138 }}
                transition={{ duration: 0.8 }} style={{ strokeDasharray: 138 }} />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <div className="text-[16px] font-bold" style={{ color: thresholdMet ? "#34d399" : "#fbbf24" }}>{data.signed}/{data.total}</div>
              <div className="text-[6px] text-slate-500">of {data.threshold} needed</div>
            </div>
          </div>
          {/* Countdown */}
          <div className="flex-1">
            <div className="text-[8px] text-slate-500 uppercase tracking-wider">Notice Period</div>
            <div className="flex items-center gap-1.5">
              <Clock className="w-3 h-3 text-amber-400" />
              <span className="text-[14px] font-bold text-amber-300">{data.daysRemaining} days</span>
              <span className="text-[8px] text-slate-500">remaining</span>
            </div>
            <div className="text-[8px] font-mono text-slate-600">Ends: {data.noticeEnds}</div>
          </div>
        </div>

        {/* Keyholder signing cards */}
        <div className="space-y-1.5 mb-3">
          {data.keyholders.map((kh, i) => {
            const meta = SIGN_STATUS_META[kh.status];
            const Icon = meta.icon;
            return (
              <motion.div key={kh.id}
                initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.08 }}
                className={`flex items-center gap-2 p-2 rounded-lg border ${kh.status === "signed" ? "border-emerald-500/20 bg-emerald-950/5" : "border-white/[0.05] bg-white/[0.02]"}`}
              >
                {/* Avatar */}
                <div className="w-8 h-8 rounded-full flex items-center justify-center text-[9px] font-bold flex-shrink-0"
                  style={{ background: `${meta.color}15`, color: meta.color, border: `1px solid ${meta.color}30` }}>
                  {kh.avatar}
                </div>
                {/* Info */}
                <div className="flex-1 min-w-0">
                  <div className="text-[10px] font-semibold text-white truncate">{kh.name}</div>
                  <div className="text-[7px] font-mono text-slate-500 truncate">{kh.role} · {kh.country}</div>
                </div>
                {/* Status */}
                <div className="flex items-center gap-1 flex-shrink-0">
                  {kh.status === "signed" && kh.signedAt && (
                    <span className="text-[7px] font-mono text-emerald-400">{kh.signedAt.split(" ")[1]}</span>
                  )}
                  <div className="flex items-center gap-0.5 text-[8px] font-mono px-1.5 py-0.5 rounded-full"
                    style={{ background: `${meta.color}15`, color: meta.color, border: `1px solid ${meta.color}25` }}>
                    <Icon className="w-2.5 h-2.5" /> {meta.label}
                  </div>
                </div>
                {/* Signature check animation */}
                {kh.status === "signed" && (
                  <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: i * 0.08 + 0.3, type: "spring" }}
                    className="w-5 h-5 rounded-full bg-emerald-500/20 flex items-center justify-center border border-emerald-500/40">
                    <Check className="w-3 h-3 text-emerald-400" />
                  </motion.div>
                )}
              </motion.div>
            );
          })}
        </div>

        {/* AI summary */}
        <div className="p-2 rounded-lg border border-indigo-500/15 bg-indigo-950/10">
          <div className="flex items-start gap-1.5">
            <Brain className="w-3 h-3 text-indigo-400 flex-shrink-0 mt-0.5" />
            <p className="text-[9px] text-indigo-200/90 leading-snug">{data.aiSummary}</p>
          </div>
          <div className="text-[7px] font-mono text-indigo-500/60 mt-0.5">A3 Escalation · human approval required · cannot auto-proceed</div>
        </div>
      </div>
    </div>
  );
}

// ─── ADD-ON 3: SYSTEM TOPOLOGY + WASM MONITOR ────────────────────────────
export function SystemTopologyGraph() {
  const data = SYSTEM_TOPOLOGY;
  const mapW = 280, mapH = 130;

  const nodeById = (id: string) => data.nodes.find(n => n.id === id)!;

  return (
    <div className="rounded-2xl border border-cyan-500/15 bg-gradient-to-br from-cyan-950/15 to-transparent overflow-hidden">
      <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between bg-cyan-950/10">
        <h3 className="text-[13px] font-bold text-white flex items-center gap-2">
          <Server className="w-4 h-4 text-cyan-400" /> System Topology + WASM Monitor
        </h3>
        <span className="text-[8px] font-mono text-slate-500">§3.5 · §5.5</span>
      </div>

      <div className="p-4">
        {/* Topology graph */}
        <div className="relative rounded-lg border border-white/[0.06] bg-slate-950/30 overflow-hidden mb-3" style={{ height: mapH }}>
          <svg width="100%" height={mapH} viewBox={`0 0 ${mapW} ${mapH}`} preserveAspectRatio="xMidYMid meet">
            {/* Edges */}
            {data.edges.map((e, i) => {
              const from = nodeById(e.from);
              const to = nodeById(e.to);
              return (
                <motion.line key={i}
                  x1={from.x * mapW / 100} y1={from.y * mapH / 100}
                  x2={to.x * mapW / 100} y2={to.y * mapH / 100}
                  stroke="rgba(34,211,238,0.1)" strokeWidth="0.5"
                  initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: i * 0.06 }} />
              );
            })}

            {/* Animated data flow along edges */}
            {data.edges.map((e, i) => {
              const from = nodeById(e.from);
              const to = nodeById(e.to);
              return (
                <motion.circle key={`flow${i}`} r="1" fill="#22d3ee" opacity="0.4"
                  animate={{
                    cx: [from.x * mapW / 100, to.x * mapW / 100],
                    cy: [from.y * mapH / 100, to.y * mapH / 100],
                  }}
                  transition={{ duration: 2, repeat: Infinity, delay: i * 0.2, ease: "linear" }} />
              );
            })}

            {/* Nodes */}
            {data.nodes.map((n, i) => {
              const x = n.x * mapW / 100;
              const y = n.y * mapH / 100;
              const isCore = n.type === "core";
              const r = isCore ? 6 : 4;
              return (
                <motion.g key={n.id}
                  initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: i * 0.06 }}>
                  <circle cx={x} cy={y} r={r} fill={`${n.color}20`} stroke={n.color} strokeWidth="1" />
                  {isCore && (
                    <motion.circle cx={x} cy={y} r={r} fill="none" stroke={n.color}
                      animate={{ r: [r, r + 4], opacity: [0.4, 0] }} transition={{ duration: 2, repeat: Infinity, delay: i * 0.3 }} />
                  )}
                  <text x={x} y={y - r - 2} textAnchor="middle" fontSize="4" fill={n.color} fontWeight="bold">{n.name}</text>
                  <text x={x} y={y + r + 5} textAnchor="middle" fontSize="3" fill="rgba(255,255,255,0.3)">{n.health}%</text>
                </motion.g>
              );
            })}
          </svg>
        </div>

        {/* WASM modules panel */}
        <div className="mb-2">
          <div className="text-[8px] font-mono uppercase tracking-wider text-slate-500 mb-1.5 flex items-center gap-1">
            <Cpu className="w-2.5 h-2.5" /> WASM Modules (Hot-Reload Monitor)
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {data.wasmModules.map((mod, i) => {
              const isCompiling = mod.status === "compiling";
              const color = isCompiling ? "#fbbf24" : "#34d399";
              return (
                <motion.div key={mod.name}
                  initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.08 }}
                  className="p-1.5 rounded border border-white/[0.05] bg-white/[0.02]"
                >
                  <div className="flex items-center justify-between mb-0.5">
                    <span className="text-[7px] font-mono text-slate-300 truncate">{mod.name}</span>
                    <div className="flex items-center gap-0.5">
                      <div className="w-1.5 h-1.5 rounded-full" style={{ background: color }} />
                      {isCompiling && <motion.div className="w-1.5 h-1.5 rounded-full" style={{ background: color }} animate={{ opacity: [1, 0.3, 1] }} transition={{ duration: 1, repeat: Infinity }} />}
                    </div>
                  </div>
                  <div className="text-[7px] font-mono" style={{ color }}>{mod.version}</div>
                  <div className="text-[6px] font-mono text-slate-600">
                    {mod.compiledAt || "compiling..."} · reloads: {mod.hotReloadCount}
                  </div>
                </motion.div>
              );
            })}
          </div>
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
