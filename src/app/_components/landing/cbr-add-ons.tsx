"use client";

import { motion, AnimatePresence } from "framer-motion";
import {
  Search, Calculator, ShieldCheck, Check, Brain, Zap, Clock,
  QrCode, MapPin, KeyRound, FileCheck, ArrowRight, Activity, Crosshair,
} from "lucide-react";
import {
  HS_CLASSIFIER, CLEARANCE_TIMELINE, DIGITAL_SEAL_CARD,
} from "@/lib/sgtx/landing/portal-cbr-data";

// ═══════════════════════════════════════════════════════════════════════════════
// CBR PORTAL — 3 STATE-OF-THE-ART ADD-ONS
// ═══════════════════════════════════════════════════════════════════════════════

// ─── ADD-ON 1: HS CODE CLASSIFIER + DUTY CALCULATOR ────────────────────────
export function HSCodeClassifier() {
  const data = HS_CLASSIFIER;

  return (
    <div className="rounded-2xl border border-amber-500/15 bg-gradient-to-br from-amber-950/15 to-transparent overflow-hidden">
      <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between bg-amber-950/10">
        <h3 className="text-[13px] font-bold text-white flex items-center gap-2">
          <Search className="w-4 h-4 text-amber-400" /> HS Code Classifier + Duty Calculator
        </h3>
        <span className="text-[8px] font-mono text-slate-500">§6.2 · A2 Classification</span>
      </div>

      <div className="p-4">
        {/* Commodity input */}
        <div className="mb-3">
          <label className="text-[8px] uppercase tracking-wider text-slate-500 mb-0.5 block">Commodity Description</label>
          <div className="p-2 rounded-lg bg-white/[0.03] border border-white/[0.06] text-[10px] text-slate-300">{data.commodityInput}</div>
        </div>

        {/* AI classification result */}
        <div className="p-2.5 rounded-lg border border-emerald-500/20 bg-emerald-950/10 mb-3">
          <div className="flex items-center justify-between mb-1">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg flex items-center justify-center bg-emerald-500/10 border border-emerald-500/30">
                <Check className="w-4 h-4 text-emerald-400" />
              </div>
              <div>
                <div className="text-[14px] font-bold font-mono text-emerald-300">{data.aiSuggestion.hsCode}</div>
                <div className="text-[8px] text-slate-400">{data.aiSuggestion.description}</div>
              </div>
            </div>
            <div className="text-right">
              <div className="flex items-center gap-1">
                <div className="w-10 h-1.5 rounded-full bg-white/5 overflow-hidden">
                  <motion.div className="h-full rounded-full bg-emerald-400" initial={{ width: 0 }} animate={{ width: `${data.aiSuggestion.confidence}%` }} transition={{ delay: 0.3 }} />
                </div>
                <span className="text-[9px] font-mono text-emerald-300">{data.aiSuggestion.confidence}%</span>
              </div>
              <div className="text-[7px] text-slate-500">AI confidence</div>
            </div>
          </div>
          {/* Alternatives */}
          <div className="flex items-center gap-1.5 mt-1.5">
            <span className="text-[7px] text-slate-500">Alternatives:</span>
            {data.aiSuggestion.alternativeCodes.map(alt => (
              <span key={alt.code} className="text-[7px] font-mono px-1.5 py-0.5 rounded bg-white/[0.03] text-slate-400 border border-white/[0.06]">{alt.code} ({alt.confidence}%)</span>
            ))}
          </div>
        </div>

        {/* Duty breakdown */}
        <div className="p-2.5 rounded-lg border border-white/[0.06] bg-white/[0.02] mb-3">
          <div className="flex items-center gap-1.5 mb-2">
            <Calculator className="w-3 h-3 text-amber-400" />
            <span className="text-[10px] font-semibold text-white">Duty Calculation</span>
            <span className="text-[8px] font-mono text-slate-500 ml-auto">Customs value: ${data.duty.customsValue.toLocaleString()}</span>
          </div>
          <div className="space-y-1">
            <DutyRow label="Base duty rate" value={`${data.duty.baseDutyRate}%`} amount={`$${data.duty.baseDuty.toLocaleString()}`} color="#f87171" strikeThrough />
            <DutyRow label="FTA preference" value={data.duty.ftaPreference.slice(0, 25)} amount="$0" color="#34d399" highlight />
            <DutyRow label="FTA savings" value={data.duty.ftaEligible ? "Eligible ✓" : "Not eligible"} amount={`-$${data.duty.ftaSavings.toLocaleString()}`} color="#34d399" />
            <DutyRow label="VAT (14%)" value="14%" amount={`$${data.duty.vat.toLocaleString()}`} color="#fbbf24" />
            {data.duty.otherCharges.map(c => (
              <DutyRow key={c.name} label={c.name} value="—" amount={`$${c.amount}`} color="#94a3b8" />
            ))}
            <div className="flex items-center justify-between pt-1.5 mt-1 border-t border-white/[0.06]">
              <span className="text-[10px] font-bold text-white">Total Payable</span>
              <span className="text-[14px] font-bold text-amber-300">${data.duty.grandTotal.toLocaleString()}</span>
            </div>
          </div>
        </div>

        {/* AI summary */}
        <div className="p-2 rounded-lg border border-amber-500/15 bg-amber-950/10">
          <div className="flex items-start gap-1.5">
            <Brain className="w-3 h-3 text-amber-400 flex-shrink-0 mt-0.5" />
            <p className="text-[9px] text-amber-200/90 leading-snug">{data.aiSummary}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function DutyRow({ label, value, amount, color, strikeThrough, highlight }: { label: string; value: string; amount: string; color: string; strikeThrough?: boolean; highlight?: boolean }) {
  return (
    <div className={`flex items-center justify-between text-[9px] ${highlight ? "p-1 rounded bg-emerald-500/5" : ""}`}>
      <span className={`${strikeThrough ? "line-through text-slate-600" : "text-slate-400"}`}>{label}</span>
      <div className="flex items-center gap-2">
        <span className="text-slate-500 font-mono text-[8px]">{value}</span>
        <span className="font-mono font-semibold" style={{ color: strikeThrough ? "#64748b" : color }}>{amount}</span>
      </div>
    </div>
  );
}

// ─── ADD-ON 2: CUSTOMS CLEARANCE TIMELINE ──────────────────────────────────
export function ClearanceTimeline() {
  const data = CLEARANCE_TIMELINE;
  const isGreen = data.channel === "GREEN";
  const channelColor = isGreen ? "#34d399" : data.channel === "RED" ? "#f87171" : "#fbbf24";

  return (
    <div className="rounded-2xl border border-cyan-500/15 bg-gradient-to-br from-cyan-950/15 to-transparent overflow-hidden">
      <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between bg-cyan-950/10">
        <h3 className="text-[13px] font-bold text-white flex items-center gap-2">
          <Clock className="w-4 h-4 text-cyan-400" /> Customs Clearance Timeline
        </h3>
        <div className="flex items-center gap-1.5">
          <span className="text-[8px] font-mono text-slate-500">{data.declaration}</span>
          <span className="flex items-center gap-0.5 text-[8px] font-mono px-1.5 py-0.5 rounded-full" style={{ background: `${channelColor}15`, color: channelColor, border: `1px solid ${channelColor}25` }}>
            <div className="w-1.5 h-1.5 rounded-full" style={{ background: channelColor }} /> {data.channel} CHANNEL
          </span>
        </div>
      </div>

      <div className="p-4">
        {/* Horizontal timeline */}
        <div className="relative mb-4">
          {/* Progress line */}
          <div className="absolute top-[11px] left-0 right-0 h-0.5 rounded-full bg-white/[0.06]" />
          <motion.div className="absolute top-[11px] left-0 h-0.5 rounded-full" style={{ background: channelColor }}
            initial={{ width: 0 }} animate={{ width: `${((data.currentStage - 1) / (data.stages.length - 1)) * 100}%` }}
            transition={{ duration: 1, delay: 0.3 }} />

          {/* Stage nodes */}
          <div className="flex items-start justify-between">
            {data.stages.map((stage, i) => {
              const isComplete = stage.status === "complete";
              const isCurrent = stage.status === "current";
              const color = isComplete ? "#34d399" : isCurrent ? channelColor : "#475569";
              return (
                <div key={stage.id} className="flex flex-col items-center" style={{ width: `${100 / data.stages.length}%` }}>
                  {/* Node */}
                  <div className="relative">
                    <motion.div
                      initial={{ scale: 0 }} animate={{ scale: 1 }}
                      transition={{ delay: i * 0.08 }}
                      className="w-6 h-6 rounded-full flex items-center justify-center border-2"
                      style={{ background: isComplete ? `${color}20` : isCurrent ? `${color}15` : "rgba(255,255,255,0.02)", borderColor: color, boxShadow: isCurrent ? `0 0 8px ${color}60` : "none" }}
                    >
                      {isComplete ? <Check className="w-3 h-3" style={{ color }} /> : isCurrent ? <motion.div className="w-1.5 h-1.5 rounded-full" style={{ background: color }} animate={{ scale: [1, 1.5, 1] }} transition={{ duration: 1, repeat: Infinity }} /> : null}
                    </motion.div>
                    {isCurrent && <motion.div className="absolute inset-0 rounded-full border-2" style={{ borderColor: color }} animate={{ scale: [1, 1.6], opacity: [0.6, 0] }} transition={{ duration: 1.5, repeat: Infinity }} />}
                  </div>
                  {/* Label */}
                  <div className="text-center mt-1 max-w-[60px]">
                    <div className="text-[7px] font-semibold" style={{ color: isComplete || isCurrent ? color : "#64748b" }}>{stage.name}</div>
                    {stage.timestamp && <div className="text-[6px] font-mono text-slate-600 mt-0.5">{stage.timestamp.split(" ")[1] || stage.timestamp}</div>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Current stage detail */}
        <div className="p-2 rounded-lg border border-cyan-500/15 bg-cyan-950/10 mb-2">
          <div className="text-[8px] font-mono text-slate-500 mb-0.5">Current Stage</div>
          <div className="text-[10px] font-semibold text-white">{data.stages[data.currentStage - 1].detail}</div>
          <div className="text-[8px] text-slate-500 mt-0.5">{data.stages[data.currentStage - 1].actor} · {data.stages[data.currentStage - 1].timestamp}</div>
        </div>

        {/* AI ETA */}
        <div className="p-2 rounded-lg border border-emerald-500/15 bg-emerald-950/10">
          <div className="flex items-start gap-1.5">
            <Zap className="w-3 h-3 text-emerald-400 flex-shrink-0 mt-0.5" />
            <p className="text-[9px] text-emerald-200/90 leading-snug">{data.aiETA}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── ADD-ON 3: DIGITAL SEAL + QR/GPS VERIFICATION ──────────────────────────
export function DigitalSealCard() {
  const data = DIGITAL_SEAL_CARD;

  return (
    <div className="rounded-2xl border border-violet-500/15 bg-gradient-to-br from-violet-950/15 to-transparent overflow-hidden">
      <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between bg-violet-950/10">
        <h3 className="text-[13px] font-bold text-white flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-violet-400" /> Digital Seal + QR/GPS Verification
        </h3>
        <span className="text-[8px] font-mono text-slate-500">{data.sealId}</span>
      </div>

      <div className="p-4">
        <div className="flex items-start gap-3 mb-3">
          {/* Animated seal SVG */}
          <div className="relative flex-shrink-0" style={{ width: 72, height: 72 }}>
            <motion.svg width="72" height="72" viewBox="0 0 72 72"
              initial={{ rotate: -10, scale: 0.8 }} animate={{ rotate: 0, scale: 1 }}
              transition={{ type: "spring", stiffness: 120, damping: 12 }}
            >
              {/* Outer ring */}
              <circle cx="36" cy="36" r="33" fill="none" stroke="rgba(167,139,250,0.3)" strokeWidth="1" strokeDasharray="2 4" />
              {/* Seal body */}
              <circle cx="36" cy="36" r="28" fill="rgba(167,139,250,0.08)" stroke="rgba(167,139,250,0.4)" strokeWidth="1.5" />
              {/* Inner pattern */}
              <polygon points="36,14 54,26 54,46 36,58 18,46 18,26" fill="none" stroke="rgba(167,139,250,0.2)" strokeWidth="0.5" />
              {/* Center icon */}
              <text x="36" y="40" textAnchor="middle" fontSize="14" fill="#a78bfa" fontWeight="bold">✓</text>
              {/* Seal text */}
              <text x="36" y="52" textAnchor="middle" fontSize="4" fill="rgba(167,139,250,0.5)">TAMPER-EVIDENT</text>
            </motion.svg>
            {/* Pulse ring */}
            <motion.div className="absolute inset-0 rounded-full border-2 border-violet-400/30"
              animate={{ scale: [1, 1.15], opacity: [0.4, 0] }} transition={{ duration: 2.5, repeat: Infinity }} />
          </div>

          {/* Seal details */}
          <div className="flex-1 min-w-0">
            <div className="text-[12px] font-semibold text-white mb-1">{data.sealType}</div>
            <div className="space-y-0.5 text-[8px] font-mono text-slate-500">
              <div className="flex items-center gap-1.5"><KeyRound className="w-2.5 h-2.5 text-violet-400" /> {data.signature}</div>
              <div className="flex items-center gap-1.5"><MapPin className="w-2.5 h-2.5 text-cyan-400" /> {data.gps.location}</div>
              <div className="flex items-center gap-1.5"><Clock className="w-2.5 h-2.5 text-amber-400" /> {data.timestamp}</div>
              <div className="flex items-center gap-1.5"><FileCheck className="w-2.5 h-2.5 text-emerald-400" /> UCR: {data.nafezaUCR}</div>
            </div>
          </div>
        </div>

        {/* QR code (simulated) + GPS */}
        <div className="grid grid-cols-2 gap-2 mb-3">
          <div className="p-2 rounded-lg border border-white/[0.06] bg-white/[0.02] text-center">
            <div className="w-10 h-10 mx-auto mb-1 rounded flex items-center justify-center bg-white/[0.05] border border-violet-500/20">
              <QrCode className="w-5 h-5 text-violet-400" />
            </div>
            <div className="text-[7px] text-slate-500 font-mono">Scan to verify</div>
            <div className="text-[6px] text-slate-600 font-mono truncate">{data.qrData.slice(0, 30)}...</div>
          </div>
          <div className="p-2 rounded-lg border border-white/[0.06] bg-white/[0.02] text-center">
            <div className="w-10 h-10 mx-auto mb-1 rounded flex items-center justify-center bg-white/[0.05] border border-cyan-500/20">
              <MapPin className="w-5 h-5 text-cyan-400" />
            </div>
            <div className="text-[7px] text-slate-500 font-mono">GPS Location</div>
            <div className="text-[6px] text-slate-600 font-mono">{data.gps.lat} {data.gps.lng}</div>
          </div>
        </div>

        {/* Verification badges */}
        <div className="flex items-center gap-1.5 mb-2">
          {data.verified && (
            <span className="flex items-center gap-0.5 text-[7px] font-mono px-1.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">
              <Check className="w-2.5 h-2.5" /> Ed25519 verified
            </span>
          )}
          <span className="flex items-center gap-0.5 text-[7px] font-mono px-1.5 py-0.5 rounded-full bg-violet-500/10 text-violet-300 border border-violet-500/20">
            <Crosshair className="w-2.5 h-2.5" /> Tamper-evident
          </span>
          <span className="flex items-center gap-0.5 text-[7px] font-mono px-1.5 py-0.5 rounded-full bg-cyan-500/10 text-cyan-300 border border-cyan-500/20">
            <FileCheck className="w-2.5 h-2.5" /> Nafeza UCR
          </span>
        </div>

        {/* Blockchain hash */}
        <div className="p-1.5 rounded bg-white/[0.02] mb-2">
          <div className="text-[7px] font-mono text-slate-500">{data.blockchainHash}</div>
          <div className="text-[6px] font-mono text-slate-600 mt-0.5">Verify: {data.verificationEndpoint}</div>
        </div>

        {/* AI status */}
        <div className="p-2 rounded-lg border border-violet-500/15 bg-violet-950/10">
          <div className="flex items-start gap-1.5">
            <Brain className="w-3 h-3 text-violet-400 flex-shrink-0 mt-0.5" />
            <p className="text-[9px] text-violet-200/90 leading-snug">{data.aiStatus}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
