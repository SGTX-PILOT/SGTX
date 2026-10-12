"use client";

import { motion } from "framer-motion";
import { ChevronRight, Zap } from "lucide-react";
import { TRADE_READINESS_GAUGE, type ReadinessDimension } from "@/lib/sgtx/landing/portal-buyer-data";

// ═══════════════════════════════════════════════════════════════════════════════
// ADD-ON 1: Trade Readiness Gauge — Buyer Portal Dashboard
// ═══════════════════════════════════════════════════════════════════════════════
// Circular SVG gauge (0-100%) showing overall trade readiness + 8 dimension
// bars (KYB, Sanctions, CFR, Docs, Logistics, QC, Lab, Customs) with status,
// next action, and AI advisory suggestion.
//
// Blueprint refs: §2.5.2 (Trade Command Center), §15 (Governor Gates G1-G5)
// AI Authority: A1 (Advisory — suggestions only, cannot block)
// ═══════════════════════════════════════════════════════════════════════════════

const STATUS_COLOR: Record<string, string> = {
  "complete": "#34d399",
  "in-progress": "#fbbf24",
  "pending": "#60a5fa",
  "blocked": "#f87171",
};

const STATUS_ICON: Record<string, string> = {
  "complete": "✓",
  "in-progress": "→",
  "pending": "○",
  "blocked": "✗",
};

export function TradeReadinessGauge() {
  const { overall, dimensions, nextAction, aiSuggestion } = TRADE_READINESS_GAUGE;
  const gaugeColor = overall >= 80 ? "#34d399" : overall >= 50 ? "#fbbf24" : "#f87171";

  // SVG circular gauge math
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (overall / 100) * circumference;

  return (
    <div className="rounded-2xl border border-blue-500/15 bg-gradient-to-br from-blue-950/20 to-transparent overflow-hidden">
      {/* Header */}
      <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between bg-blue-950/10">
        <h3 className="text-[13px] font-semibold text-white flex items-center gap-2">
          <span className="w-1.5 h-1.5 bg-blue-400 rounded-full animate-pulse" />
          Trade Readiness Gauge
        </h3>
        <span className="text-[9px] font-mono text-slate-500">§2.5.2 · G1-G5</span>
      </div>

      <div className="p-4">
        <div className="flex items-start gap-4 mb-4">
          {/* Circular SVG gauge */}
          <div className="relative flex-shrink-0" style={{ width: 120, height: 120 }}>
            <svg width="120" height="120" viewBox="0 0 120 120" className="-rotate-90">
              {/* Background circle */}
              <circle cx="60" cy="60" r={radius} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="8" />
              {/* Progress circle */}
              <motion.circle
                cx="60" cy="60" r={radius} fill="none" stroke={gaugeColor} strokeWidth="8"
                strokeLinecap="round"
                initial={{ strokeDashoffset: circumference }}
                animate={{ strokeDashoffset }}
                transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }}
                style={{ strokeDasharray: circumference }}
              />
            </svg>
            {/* Center text */}
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <motion.div
                initial={{ opacity: 0, scale: 0.5 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.5, duration: 0.5 }}
                className="text-[28px] font-bold leading-none" style={{ color: gaugeColor }}
              >
                {overall}%
              </motion.div>
              <div className="text-[8px] text-slate-500 uppercase tracking-wider mt-0.5">Ready</div>
            </div>
          </div>

          {/* Next action + AI suggestion */}
          <div className="flex-1 min-w-0">
            <div className="mb-2">
              <p className="text-[9px] uppercase tracking-wider text-slate-500 mb-0.5">Next Action</p>
              <p className="text-[12px] text-white font-medium leading-snug">{nextAction}</p>
            </div>
            <div className="p-2.5 rounded-lg border border-amber-500/15 bg-amber-950/10">
              <div className="flex items-start gap-1.5">
                <Zap className="w-3 h-3 text-amber-400 flex-shrink-0 mt-0.5" />
                <p className="text-[10px] text-amber-200/90 leading-snug">{aiSuggestion}</p>
              </div>
              <div className="text-[8px] font-mono text-amber-500/60 mt-1">A1 Advisory · suggestions only</div>
            </div>
          </div>
        </div>

        {/* 8 dimension bars */}
        <div className="space-y-1.5">
          {dimensions.map((d, i) => {
            const Icon = d.icon;
            const color = STATUS_COLOR[d.status];
            return (
              <motion.div key={d.key}
                initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.3, delay: i * 0.06 }}
                className="flex items-center gap-2.5"
              >
                {/* Icon */}
                <div className="w-6 h-6 rounded flex items-center justify-center flex-shrink-0"
                  style={{ background: `${color}15`, border: `1px solid ${color}30` }}>
                  <Icon className="w-3 h-3" style={{ color }} />
                </div>
                {/* Label */}
                <span className="text-[11px] text-slate-300 w-28 flex-shrink-0 truncate">{d.label}</span>
                {/* Progress bar */}
                <div className="flex-1 h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                  <motion.div className="h-full rounded-full"
                    initial={{ width: 0 }} animate={{ width: `${d.percent}%` }}
                    transition={{ duration: 0.8, delay: i * 0.06 + 0.3 }}
                    style={{ background: color }}
                  />
                </div>
                {/* Percent */}
                <span className="text-[9px] font-mono w-8 text-right" style={{ color }}>{d.percent}%</span>
                {/* Status icon */}
                <span className="text-[9px] font-mono w-3 text-center" style={{ color }}>{STATUS_ICON[d.status]}</span>
                {/* Gate */}
                <span className="text-[8px] font-mono text-slate-600 w-5">{d.governorGate}</span>
              </motion.div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="mt-3 pt-2 border-t border-white/[0.04] flex items-center justify-between text-[8px] text-slate-600 font-mono">
          <span>8 dimensions · G1-G5 gates</span>
          <span>Overall: {overall}% → {overall >= 80 ? "Ready to lock" : overall >= 50 ? "In progress" : "Early stage"}</span>
        </div>
      </div>
    </div>
  );
}
