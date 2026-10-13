"use client";

import { motion, AnimatePresence } from "framer-motion";
import {
  FlaskConical, ShieldCheck, AlertTriangle, Check, X, Cpu, Thermometer,
  QrCode, ArrowRight, Brain, Zap, Clock, Activity, FileCheck,
} from "lucide-react";
import {
  MRL_MATRIX, EQUIPMENT_CALIBRATION, SAMPLE_CHAIN_OF_CUSTODY,
} from "@/lib/sgtx/landing/portal-lab-data";

// ═══════════════════════════════════════════════════════════════════════════════
// LAB PORTAL — 3 STATE-OF-THE-ART ADD-ONS
// ═══════════════════════════════════════════════════════════════════════════════

// ─── ADD-ON 1: MRL COMPLIANCE MATRIX ────────────────────────────────────────
export function MRLComplianceMatrix() {
  const data = MRL_MATRIX;
  const passColor = "#34d399";
  const failColor = "#f87171";
  const warnColor = "#fbbf24";
  const overallColor = data.failCount > 0 ? failColor : passColor;

  return (
    <div className="rounded-2xl border border-violet-500/15 bg-gradient-to-br from-violet-950/15 to-transparent overflow-hidden">
      <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between bg-violet-950/10">
        <h3 className="text-[13px] font-bold text-white flex items-center gap-2">
          <FlaskConical className="w-4 h-4 text-violet-400" /> MRL Compliance Matrix
        </h3>
        <span className="text-[8px] font-mono text-slate-500">§6.5 · {data.testMethod}</span>
      </div>

      <div className="p-4">
        {/* Overall compliance + summary */}
        <div className="flex items-center justify-between mb-3">
          <div>
            <div className="text-[11px] text-slate-400 mb-0.5">{data.sample}</div>
            <div className="text-[8px] font-mono text-slate-600">{data.origin} → {data.destination}</div>
          </div>
          <div className="flex items-center gap-2">
            <div className="text-center">
              <div className="text-[18px] font-bold" style={{ color: overallColor }}>{data.overallCompliance}</div>
              <div className="text-[7px] text-slate-500 uppercase">EU MRL</div>
            </div>
            <div className="flex items-center gap-1 px-2 py-1 rounded-full" style={{ background: `${overallColor}15`, border: `1px solid ${overallColor}30` }}>
              {data.failCount === 0 ? <Check className="w-3 h-3" style={{ color: overallColor }} /> : <X className="w-3 h-3" style={{ color: overallColor }} />}
              <span className="text-[9px] font-semibold" style={{ color: overallColor }}>{data.passCount}/{data.totalSubstances}</span>
            </div>
          </div>
        </div>

        {/* Substance bars */}
        <div className="space-y-1 mb-3">
          {data.substances.map((s, i) => {
            const color = s.status === "fail" ? failColor : s.pctOfMrl > 80 ? warnColor : passColor;
            return (
              <motion.div key={s.name}
                initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.04 }}
                className="flex items-center gap-2 p-1.5 rounded-lg border border-white/[0.04] bg-white/[0.02]"
              >
                {/* Status icon */}
                <div className={`w-4 h-4 rounded flex items-center justify-center flex-shrink-0 ${s.status === "pass" ? "bg-emerald-500/10" : "bg-rose-500/10"}`}>
                  {s.status === "pass" ? <Check className="w-2.5 h-2.5 text-emerald-400" /> : <X className="w-2.5 h-2.5 text-rose-400" />}
                </div>
                {/* Substance name */}
                <span className="text-[9px] text-slate-300 w-24 flex-shrink-0 truncate">{s.name}</span>
                {/* Bar (measured vs MRL) */}
                <div className="flex-1 h-2 rounded-full bg-white/5 overflow-hidden relative">
                  {/* MRL limit marker */}
                  <div className="absolute top-0 bottom-0 w-px bg-white/30 z-10" style={{ left: "100%", display: "none" }} />
                  {/* Measured level */}
                  <motion.div className="h-full rounded-full" style={{ background: color }}
                    initial={{ width: 0 }} animate={{ width: `${Math.min(s.pctOfMrl, 120)}%` }}
                    transition={{ delay: i * 0.04 + 0.2, duration: 0.6 }} />
                </div>
                {/* Values */}
                <span className="text-[8px] font-mono w-12 text-right" style={{ color }}>{s.measured.toFixed(3)}</span>
                <span className="text-[7px] text-slate-600 w-2">/</span>
                <span className="text-[8px] font-mono w-10 text-slate-500">{s.euMrl.toFixed(3)}</span>
                {/* % of MRL */}
                <span className="text-[7px] font-mono w-8 text-right" style={{ color }}>{s.pctOfMrl}%</span>
              </motion.div>
            );
          })}
        </div>

        {/* Legend */}
        <div className="flex items-center gap-3 mb-2 text-[7px] text-slate-500 font-mono">
          <div className="flex items-center gap-1"><div className="w-1.5 h-1.5 rounded-full" style={{ background: passColor }} /> Pass (&lt;80% MRL)</div>
          <div className="flex items-center gap-1"><div className="w-1.5 h-1.5 rounded-full" style={{ background: warnColor }} /> Warning (80-100% MRL)</div>
          <div className="flex items-center gap-1"><div className="w-1.5 h-1.5 rounded-full" style={{ background: failColor }} /> Fail (&gt;100% MRL)</div>
          <div className="ml-auto">Measured / EU MRL ({data.substances[0]?.unit})</div>
        </div>

        {/* AI summary */}
        <div className={`p-2 rounded-lg border ${data.failCount > 0 ? "border-rose-500/15 bg-rose-950/10" : "border-emerald-500/15 bg-emerald-950/10"}`}>
          <div className="flex items-start gap-1.5">
            <Brain className="w-3 h-3 flex-shrink-0 mt-0.5" style={{ color: overallColor }} />
            <p className="text-[9px] leading-snug" style={{ color: `${overallColor}dd` }}>{data.aiSummary}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── ADD-ON 2: EQUIPMENT CALIBRATION TRACKER ────────────────────────────────
const CAL_STATUS_META: Record<string, { color: string; label: string }> = {
  calibrated: { color: "#34d399", label: "Calibrated" },
  expiring: { color: "#fbbf24", label: "Expiring" },
  overdue: { color: "#f87171", label: "Overdue" },
};

export function EquipmentCalibrationTracker() {
  const data = EQUIPMENT_CALIBRATION;

  return (
    <div className="rounded-2xl border border-indigo-500/15 bg-gradient-to-br from-indigo-950/15 to-transparent overflow-hidden">
      <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between bg-indigo-950/10">
        <h3 className="text-[13px] font-bold text-white flex items-center gap-2">
          <Cpu className="w-4 h-4 text-indigo-400" /> Equipment Calibration Tracker
        </h3>
        <span className="text-[8px] font-mono text-slate-500">ISO 17025 §5.6</span>
      </div>

      <div className="p-4">
        {/* Summary */}
        <div className="grid grid-cols-4 gap-1.5 mb-3">
          <CalStat label="Total" value={String(data.summary.total)} color="#94a3b8" />
          <CalStat label="OK" value={String(data.summary.calibrated)} color="#34d399" />
          <CalStat label="Expiring" value={String(data.summary.expiring)} color="#fbbf24" />
          <CalStat label="Overdue" value={String(data.summary.overdue)} color="#f87171" />
        </div>

        {/* Equipment cards */}
        <div className="space-y-1.5 mb-3">
          {data.instruments.map((inst, i) => {
            const meta = CAL_STATUS_META[inst.status];
            return (
              <motion.div key={inst.id}
                initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.08 }}
                className="p-2.5 rounded-lg border border-white/[0.05] bg-white/[0.02]"
              >
                <div className="flex items-center justify-between mb-1.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0" style={{ background: `${meta.color}15`, border: `1px solid ${meta.color}30` }}>
                      <Cpu className="w-3.5 h-3.5" style={{ color: meta.color }} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10px] font-semibold text-white truncate">{inst.id}</div>
                      <div className="text-[8px] text-slate-500 truncate">{inst.model}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    {inst.isoCompliant ? (
                      <span className="flex items-center gap-0.5 text-[7px] font-mono px-1.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">
                        <Check className="w-2 h-2" /> ISO
                      </span>
                    ) : (
                      <span className="flex items-center gap-0.5 text-[7px] font-mono px-1.5 py-0.5 rounded-full bg-rose-500/10 text-rose-300 border border-rose-500/20">
                        <X className="w-2 h-2" /> ISO
                      </span>
                    )}
                    <span className="flex items-center gap-0.5 text-[7px] font-mono px-1.5 py-0.5 rounded-full" style={{ background: `${meta.color}15`, color: meta.color, border: `1px solid ${meta.color}25` }}>
                      {meta.label}
                    </span>
                  </div>
                </div>
                {/* Calibration countdown */}
                <div className="flex items-center gap-2">
                  <span className="text-[7px] text-slate-500 w-16">Next cal:</span>
                  <span className="text-[8px] font-mono text-slate-300">{inst.nextDue}</span>
                  <div className="flex-1 h-1 rounded-full bg-white/5 overflow-hidden">
                    <motion.div className="h-full rounded-full" style={{ background: meta.color }}
                      initial={{ width: 0 }} animate={{ width: `${Math.max(0, Math.min(100, (inst.daysRemaining / 90) * 100))}%` }}
                      transition={{ delay: i * 0.08 + 0.3 }} />
                  </div>
                  <span className="text-[8px] font-mono w-10 text-right" style={{ color: inst.daysRemaining < 0 ? failColor : meta.color }}>
                    {inst.daysRemaining > 0 ? `${inst.daysRemaining}d` : `${Math.abs(inst.daysRemaining)}d OVER`}
                  </span>
                </div>
                <div className="flex items-center gap-2 mt-0.5 text-[7px] text-slate-600 font-mono">
                  <span>Last: {inst.lastCal}</span>
                  <span>·</span>
                  <span>Cert: {inst.calCert}</span>
                  <span>·</span>
                  <span>{inst.location}</span>
                </div>
              </motion.div>
            );
          })}
        </div>

        {/* AI alert */}
        <div className="p-2 rounded-lg border border-rose-500/15 bg-rose-950/10">
          <div className="flex items-start gap-1.5">
            <AlertTriangle className="w-3 h-3 text-rose-400 flex-shrink-0 mt-0.5" />
            <p className="text-[9px] text-rose-200/90 leading-snug">{data.aiAlert}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

const failColor = "#f87171";

function CalStat({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="p-1.5 rounded-lg border border-white/[0.05] bg-white/[0.02] text-center">
      <div className="text-[14px] font-bold" style={{ color }}>{value}</div>
      <div className="text-[7px] text-slate-500 mt-0.5">{label}</div>
    </div>
  );
}

// ─── ADD-ON 3: SAMPLE CHAIN OF CUSTODY VISUALIZER ──────────────────────────
export function SampleChainOfCustody() {
  const data = SAMPLE_CHAIN_OF_CUSTODY;

  return (
    <div className="rounded-2xl border border-cyan-500/15 bg-gradient-to-br from-cyan-950/15 to-transparent overflow-hidden">
      <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between bg-cyan-950/10">
        <h3 className="text-[13px] font-bold text-white flex items-center gap-2">
          <ArrowRight className="w-4 h-4 text-cyan-400" /> Sample Chain of Custody
        </h3>
        <span className="text-[8px] font-mono text-slate-500">§6.3 · {data.sampleId}</span>
      </div>

      <div className="p-4">
        {/* Sample info + QR */}
        <div className="flex items-center gap-3 mb-3">
          <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-cyan-500/10 border border-cyan-500/20 flex-shrink-0">
            <QrCode className="w-5 h-5 text-cyan-400" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[11px] font-semibold text-white truncate">{data.sampleDesc}</div>
            <div className="text-[8px] font-mono text-slate-500 truncate">USTN: {data.ustn} · QR: {data.qrCode}</div>
          </div>
          {/* Temp log */}
          <div className="text-center flex-shrink-0">
            <div className="flex items-center gap-0.5 text-[12px] font-bold text-cyan-300">
              <Thermometer className="w-3 h-3" /> {data.tempLog.avg}°C
            </div>
            <div className="text-[7px] text-slate-500">avg · 0 breaches</div>
          </div>
        </div>

        {/* Custody timeline */}
        <div className="relative mb-3">
          {/* Vertical line */}
          <div className="absolute left-[11px] top-0 bottom-0 w-0.5 bg-gradient-to-b from-cyan-500/20 via-cyan-500/10 to-transparent" />

          <div className="space-y-1.5">
            {data.custodyChain.map((step, i) => {
              const isCurrent = i === data.currentStep - 1;
              const isComplete = i < data.currentStep;
              const color = isComplete ? "#34d399" : isCurrent ? "#22d3ee" : "#64748b";
              return (
                <motion.div key={step.step}
                  initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.08 }}
                  className="relative flex items-start gap-2.5 pl-0"
                >
                  {/* Node */}
                  <div className="relative z-10 w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 border-2"
                    style={{ background: `${color}20`, borderColor: color, boxShadow: isCurrent ? `0 0 8px ${color}60` : "none" }}>
                    {isComplete ? <Check className="w-3 h-3" style={{ color }} /> : isCurrent ? <motion.div className="w-1.5 h-1.5 rounded-full" style={{ background: color }} animate={{ scale: [1, 1.5, 1] }} transition={{ duration: 1.5, repeat: Infinity }} /> : null}
                  </div>
                  {/* Content */}
                  <div className={`flex-1 pb-2 ${isComplete ? "opacity-100" : "opacity-40"}`}>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[9px] font-semibold text-white">{step.action}</span>
                      {step.qrScanned && <QrCode className="w-2 h-2 text-cyan-500" />}
                    </div>
                    <div className="flex items-center gap-2 text-[7px] font-mono text-slate-500 mt-0.5">
                      <span>{step.timestamp}</span>
                      <span>·</span>
                      <span>{step.actor}</span>
                      <span>·</span>
                      <span>{step.location}</span>
                      {step.tempC !== null && (
                        <>
                          <span>·</span>
                          <span className="text-cyan-400">{step.tempC}°C</span>
                        </>
                      )}
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>

        {/* Integrity hash + AI */}
        <div className="flex items-center justify-between p-2 rounded-lg border border-white/[0.06] bg-white/[0.02] mb-2">
          <div className="flex items-center gap-1.5">
            <FileCheck className="w-3 h-3 text-emerald-400" />
            <span className="text-[8px] font-mono text-slate-500">{data.integrityHash}</span>
          </div>
          <span className="flex items-center gap-0.5 text-[7px] font-mono px-1.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">
            <Check className="w-2 h-2" /> Sealed
          </span>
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
