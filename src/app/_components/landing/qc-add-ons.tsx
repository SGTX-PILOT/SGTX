"use client";

import { motion, AnimatePresence } from "framer-motion";
import {
  ClipboardCheck, Calculator, Check, X, Brain, Zap, Camera,
  Cpu, Eye, Crosshair, QrCode, Activity, ShieldCheck, AlertTriangle,
} from "lucide-react";
import {
  AQL_CALCULATOR, DEFECT_DETECTION, AR_INSPECTION_OVERLAY,
} from "@/lib/sgtx/landing/portal-qc-data";

// ═══════════════════════════════════════════════════════════════════════════════
// QC PORTAL — 3 STATE-OF-THE-ART ADD-ONS
// ═══════════════════════════════════════════════════════════════════════════════

// ─── ADD-ON 1: AQL SAMPLING CALCULATOR ──────────────────────────────────────
export function AQLSamplingCalculator() {
  const data = AQL_CALCULATOR;
  const chartW = 260, chartH = 50;

  return (
    <div className="rounded-2xl border border-teal-500/15 bg-gradient-to-br from-teal-950/15 to-transparent overflow-hidden">
      <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between bg-teal-950/10">
        <h3 className="text-[13px] font-bold text-white flex items-center gap-2">
          <Calculator className="w-4 h-4 text-teal-400" /> AQL Sampling Calculator
        </h3>
        <span className="text-[8px] font-mono text-slate-500">§6.5.2 · ISO 2859-1</span>
      </div>

      <div className="p-4">
        {/* Input + result */}
        <div className="grid grid-cols-3 gap-2 mb-3">
          <ResultBox label="Lot Size" value={data.lotSize.toLocaleString()} sub="units" color="#60a5fa" />
          <ResultBox label="Sample Size" value={String(data.sampleSize)} sub={`${data.codeLetter} · ${data.inspectionLevel}`} color="#2dd4bf" highlight />
          <ResultBox label="AQL" value={data.aqlLevel} sub={`Accept ${data.acceptNumber} / Reject ${data.rejectNumber}`} color="#34d399" />
        </div>

        {/* Sampling curve (OC curve) */}
        <div className="rounded-lg border border-white/[0.06] bg-slate-950/30 p-2 mb-3">
          <div className="text-[8px] font-mono text-slate-500 mb-1">OC Curve — Probability of Acceptance</div>
          <svg width="100%" height={chartH} viewBox={`0 0 ${chartW} ${chartH}`} preserveAspectRatio="none">
            {/* Accept zone background */}
            <rect x="0" y="0" width={chartW * 0.55} height={chartH} fill="rgba(52,211,153,0.06)" />
            {/* Reject zone background */}
            <rect x={chartW * 0.55} y="0" width={chartW * 0.45} height={chartH} fill="rgba(248,113,113,0.06)" />
            {/* Curve */}
            <path d={data.samplingCurve.map((p, i) => `${i === 0 ? "M" : "L"} ${(i / (data.samplingCurve.length - 1)) * chartW} ${chartH - (p.probability / 100) * chartH}`).join(" ")}
              fill="none" stroke="#2dd4bf" strokeWidth="1.5"
            />
            {/* Area under curve */}
            <path d={`${data.samplingCurve.map((p, i) => `${i === 0 ? "M" : "L"} ${(i / (data.samplingCurve.length - 1)) * chartW} ${chartH - (p.probability / 100) * chartH}`).join(" ")} L ${chartW} ${chartH} L 0 ${chartH} Z`}
              fill="rgba(45,212,191,0.08)" />
            {/* Accept/Reject threshold line */}
            <line x1={chartW * 0.55} y1="0" x2={chartW * 0.55} y2={chartH} stroke="rgba(248,113,113,0.3)" strokeWidth="0.5" strokeDasharray="2 2" />
            {/* Labels */}
            <text x={chartW * 0.25} y={chartH - 2} fontSize="5" fill="rgba(52,211,153,0.6)">ACCEPT (≤7 defects)</text>
            <text x={chartW * 0.6} y={chartH - 2} fontSize="5" fill="rgba(248,113,113,0.6)">REJECT (≥8)</text>
            {/* Current position dot (6 defects = in accept zone) */}
            <motion.circle cx={chartW * 0.46} cy={chartH * 0.42} r="3" fill="#fbbf24"
              initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.5 }} />
            <motion.circle cx={chartW * 0.46} cy={chartH * 0.42} r="5" fill="none" stroke="#fbbf24" strokeWidth="1"
              animate={{ r: [5, 10], opacity: [0.6, 0] }} transition={{ duration: 2, repeat: Infinity }} />
          </svg>
          <div className="flex items-center justify-between text-[7px] font-mono text-slate-600 mt-0.5">
            <span>0 defects</span>
            <span className="text-amber-400">● Current: 6 defects (PASS zone)</span>
            <span>15 defects</span>
          </div>
        </div>

        {/* AI recommendation */}
        <div className="p-2 rounded-lg border border-teal-500/15 bg-teal-950/10">
          <div className="flex items-start gap-1.5">
            <Brain className="w-3 h-3 text-teal-400 flex-shrink-0 mt-0.5" />
            <p className="text-[9px] text-teal-200/90 leading-snug">{data.aiRecommendation}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── ADD-ON 2: AI DEFECT DETECTION DASHBOARD ────────────────────────────────
const SEVERITY_META: Record<string, { color: string; label: string }> = {
  critical: { color: "#f87171", label: "Critical" },
  major: { color: "#fb923c", label: "Major" },
  minor: { color: "#fbbf24", label: "Minor" },
};

export function DefectDetectionDashboard() {
  const data = DEFECT_DETECTION;

  return (
    <div className="rounded-2xl border border-amber-500/15 bg-gradient-to-br from-amber-950/15 to-transparent overflow-hidden">
      <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between bg-amber-950/10">
        <h3 className="text-[13px] font-bold text-white flex items-center gap-2">
          <Cpu className="w-4 h-4 text-amber-400" /> AI Defect Detection (HF ViT)
        </h3>
        <span className="text-[8px] font-mono text-slate-500">{data.inspectionId} · {data.device.split("(")[0].trim()}</span>
      </div>

      <div className="p-4">
        {/* Summary */}
        <div className="flex items-center gap-3 mb-3">
          <div className="flex-1 grid grid-cols-4 gap-1.5">
            <DefectStat label="Scanned" value={String(data.totalScanned)} color="#60a5fa" />
            <DefectStat label="Defects" value={String(data.defectsDetected)} color="#fbbf24" />
            <DefectStat label="AI Conf" value={`${data.aiConfidence}%`} color="#34d399" />
            <DefectStat label="Verdict" value={data.overallVerdict} color={data.overallVerdict === "PASS" ? "#34d399" : "#fbbf24"} />
          </div>
        </div>

        {/* Severity breakdown */}
        <div className="flex items-center gap-2 mb-3">
          <span className="text-[8px] text-slate-500 uppercase tracking-wider">Severity:</span>
          <span className="text-[8px] font-mono px-1.5 py-0.5 rounded-full bg-rose-500/10 text-rose-300 border border-rose-500/20">{data.severityBreakdown.critical} critical</span>
          <span className="text-[8px] font-mono px-1.5 py-0.5 rounded-full bg-orange-500/10 text-orange-300 border border-orange-500/20">{data.severityBreakdown.major} major</span>
          <span className="text-[8px] font-mono px-1.5 py-0.5 rounded-full bg-amber-500/10 text-amber-300 border border-amber-500/20">{data.severityBreakdown.minor} minor</span>
        </div>

        {/* Defect list */}
        <div className="space-y-1 mb-3 max-h-[200px] overflow-y-auto portals-scrollbar">
          {data.defects.map((d, i) => {
            const sev = SEVERITY_META[d.severity];
            return (
              <motion.div key={d.id}
                initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.06 }}
                className="flex items-center gap-2 p-1.5 rounded-lg border border-white/[0.04] bg-white/[0.02]"
              >
                {/* Severity indicator */}
                <div className="w-1 h-8 rounded-full flex-shrink-0" style={{ background: sev.color }} />
                {/* Defect info */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[9px] font-semibold text-white">{d.type}</span>
                    <span className="text-[7px] font-mono px-1 py-0.5 rounded" style={{ background: `${sev.color}15`, color: sev.color }}>{sev.label}</span>
                  </div>
                  <div className="text-[7px] text-slate-500 truncate">{d.pallet} · {d.aiAssessment.slice(0, 50)}</div>
                </div>
                {/* AI confidence */}
                <div className="flex flex-col items-end flex-shrink-0">
                  <div className="flex items-center gap-1">
                    <div className="w-8 h-1 rounded-full bg-white/5 overflow-hidden">
                      <motion.div className="h-full rounded-full" style={{ background: sev.color }}
                        initial={{ width: 0 }} animate={{ width: `${d.aiConfidence}%` }} transition={{ delay: i * 0.06 + 0.2 }} />
                    </div>
                    <span className="text-[7px] font-mono" style={{ color: sev.color }}>{d.aiConfidence}%</span>
                  </div>
                  <div className="flex items-center gap-0.5 mt-0.5">
                    {d.humanConfirmed ? (
                      <span className="flex items-center gap-0.5 text-[6px] font-mono text-emerald-400"><Check className="w-2 h-2" /> Human</span>
                    ) : (
                      <span className="flex items-center gap-0.5 text-[6px] font-mono text-slate-500"><Eye className="w-2 h-2" /> Pending</span>
                    )}
                    <Camera className="w-2 h-2 text-slate-600" />
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>

        {/* AI summary */}
        <div className="p-2 rounded-lg border border-amber-500/15 bg-amber-950/10">
          <div className="flex items-start gap-1.5">
            <Brain className="w-3 h-3 text-amber-400 flex-shrink-0 mt-0.5" />
            <p className="text-[9px] text-amber-200/90 leading-snug">{data.aiSummary}</p>
          </div>
          <div className="text-[7px] font-mono text-amber-500/60 mt-0.5">A2 Constraining · AI suggests, human confirms · A5 forbidden (no autonomous reject)</div>
        </div>
      </div>
    </div>
  );
}

// ─── ADD-ON 3: AR INSPECTION OVERLAY PREVIEW ────────────────────────────────
const PALLET_STATUS_META: Record<string, { color: string }> = {
  inspected: { color: "#34d399" },
  current: { color: "#22d3ee" },
  pending: { color: "#94a3b8" },
};

export function ARInspectionOverlay() {
  const data = AR_INSPECTION_OVERLAY;
  const mapW = 280, mapH = 130;

  return (
    <div className="rounded-2xl border border-cyan-500/15 bg-gradient-to-br from-cyan-950/15 to-transparent overflow-hidden">
      <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between bg-cyan-950/10">
        <h3 className="text-[13px] font-bold text-white flex items-center gap-2">
          <Crosshair className="w-4 h-4 text-cyan-400" /> AR Inspection Overlay
        </h3>
        <span className="text-[8px] font-mono text-slate-500">{data.warehouse}</span>
      </div>

      <div className="p-4">
        {/* AR floor plan */}
        <div className="relative rounded-xl border border-white/[0.06] bg-gradient-to-br from-slate-950/50 to-cyan-950/10 overflow-hidden mb-3" style={{ height: mapH + 10 }}>
          <svg width="100%" height={mapH + 10} viewBox={`0 0 ${mapW} ${mapH + 10}`} preserveAspectRatio="xMidYMid meet">
            {/* Floor plan outline */}
            <rect x="5" y="5" width={mapW - 10} height={mapH} fill="none" stroke="rgba(34,211,238,0.1)" strokeWidth="0.5" rx="2" />

            {/* Pallet positions */}
            {data.pallets.map((p, i) => {
              const meta = PALLET_STATUS_META[p.status] || PALLET_STATUS_META.pending;
              const px = (p.x / 100) * mapW;
              const py = (p.y / 120) * mapH + 5;
              return (
                <g key={p.id}>
                  {/* Pallet box */}
                  <motion.rect
                    x={px - 8} y={py - 6} width={16} height={12} rx="1"
                    fill={`${meta.color}15`} stroke={meta.color} strokeWidth="0.5"
                    initial={{ opacity: 0, scale: 0.5 }} animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: i * 0.03 }}
                  />
                  {/* Pallet ID */}
                  <text x={px} y={py + 1} textAnchor="middle" fontSize="4" fill={meta.color} fontWeight="bold">{p.id}</text>
                  {/* Defect indicator */}
                  {p.defects > 0 && (
                    <circle cx={px + 6} cy={py - 5} r="2.5" fill="#f87171">
                      <animate attributeName="opacity" values="1;0.4;1" dur="1s" repeatCount="indefinite" />
                    </circle>
                  )}
                  {/* Current pallet pulse */}
                  {p.status === "current" && (
                    <motion.circle cx={px} cy={py} r="12" fill="none" stroke="#22d3ee" strokeWidth="0.5"
                      animate={{ r: [10, 16], opacity: [0.6, 0] }} transition={{ duration: 1.5, repeat: Infinity }} />
                  )}
                </g>
              );
            })}

            {/* Inspector position + viewing cone */}
            <g>
              {/* Viewing cone (translucent) */}
              <motion.path
                d={`M ${(data.inspectorPosition.x / 100) * mapW} ${(data.inspectorPosition.y / 120) * mapH + 5}
                    L ${(data.inspectorPosition.x / 100) * mapW + data.viewingRange} ${(data.inspectorPosition.y / 120) * mapH + 5 - 15}
                    L ${(data.inspectorPosition.x / 100) * mapW + data.viewingRange} ${(data.inspectorPosition.y / 120) * mapH + 5 + 15}
                    Z`}
                fill="rgba(34,211,238,0.06)" stroke="rgba(34,211,238,0.2)" strokeWidth="0.5"
                animate={{ opacity: [0.5, 0.8, 0.5] }} transition={{ duration: 2, repeat: Infinity }}
              />
              {/* Inspector dot */}
              <circle cx={(data.inspectorPosition.x / 100) * mapW} cy={(data.inspectorPosition.y / 120) * mapH + 5} r="3" fill="#22d3ee" />
              <motion.circle cx={(data.inspectorPosition.x / 100) * mapW} cy={(data.inspectorPosition.y / 120) * mapH + 5} r="3" fill="none" stroke="#22d3ee"
                animate={{ r: [3, 8], opacity: [0.6, 0] }} transition={{ duration: 1.5, repeat: Infinity }} />
            </g>

            {/* Scan progress bar (top) */}
            <rect x="5" y="0" width={mapW - 10} height="2" fill="rgba(255,255,255,0.05)" rx="1" />
            <motion.rect x="5" y="0" width={(data.scanProgress / 100) * (mapW - 10)} height="2" fill="#22d3ee" rx="1"
              initial={{ width: 0 }} animate={{ width: (data.scanProgress / 100) * (mapW - 10) }} transition={{ duration: 1 }} />
          </svg>

          {/* AR overlay labels */}
          <div className="absolute top-1 left-2 text-[7px] font-mono text-cyan-500/60">AR MODE · {data.scanProgress}% SCANNED</div>
          <div className="absolute bottom-1 right-2 flex items-center gap-2 text-[7px] font-mono">
            <span className="flex items-center gap-0.5 text-emerald-400"><div className="w-1.5 h-1.5 rounded-full bg-emerald-400" /> {data.palletsInspected} inspected</span>
            <span className="flex items-center gap-0.5 text-slate-400"><div className="w-1.5 h-1.5 rounded-full bg-slate-400" /> {data.palletsPending} pending</span>
            <span className="flex items-center gap-0.5 text-rose-400"><div className="w-1.5 h-1.5 rounded-full bg-rose-400" /> {data.palletsDefect} defect</span>
          </div>
        </div>

        {/* AI status */}
        <div className="p-2 rounded-lg border border-cyan-500/15 bg-cyan-950/10">
          <div className="flex items-start gap-1.5">
            <Brain className="w-3 h-3 text-cyan-400 flex-shrink-0 mt-0.5" />
            <p className="text-[9px] text-cyan-200/90 leading-snug">{data.aiStatus}</p>
          </div>
          <div className="text-[7px] font-mono text-cyan-500/60 mt-0.5">A1 Advisory · AR.js · HF ViT on-device · all scans logged to Loom</div>
        </div>
      </div>
    </div>
  );
}

// ─── Helper components ──────────────────────────────────────────────────────
function ResultBox({ label, value, sub, color, highlight }: { label: string; value: string; sub?: string; color: string; highlight?: boolean }) {
  return (
    <div className={`p-2 rounded-lg border text-center ${highlight ? "border-teal-500/30 bg-teal-500/5" : "border-white/[0.05] bg-white/[0.02]"}`}>
      <div className="text-[9px] text-slate-500 uppercase tracking-wider">{label}</div>
      <div className="text-[16px] font-bold" style={{ color }}>{value}</div>
      {sub && <div className="text-[7px] text-slate-600 font-mono">{sub}</div>}
    </div>
  );
}

function DefectStat({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="p-1.5 rounded-lg border border-white/[0.05] bg-white/[0.02] text-center">
      <div className="text-[12px] font-bold" style={{ color }}>{value}</div>
      <div className="text-[7px] text-slate-500 mt-0.5">{label}</div>
    </div>
  );
}
