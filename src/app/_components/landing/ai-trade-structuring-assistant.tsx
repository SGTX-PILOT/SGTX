"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Brain, Zap, ArrowRight, FileText, Truck, DollarSign, ShieldCheck, Check, Sparkles, Cpu } from "lucide-react";

// ═══════════════════════════════════════════════════════════════════════════════
// ADD-ON 3: AI Trade Structuring Assistant — Buyer Portal Dashboard
// ═══════════════════════════════════════════════════════════════════════════════
// Pre-workflow "Step 0" that takes buyer intent (commodity, origin, destination,
// quantity, timeline) and generates a structured trade blueprint with:
//   • Optimal incoterm recommendation
//   • Transport mode + equipment
//   • Required documents (auto-extracted)
//   • Fee estimate (Dynamic Fee Engine)
//   • Financing options (CFR)
//   • Risk assessment + criticality
//   • Confidence scores per suggestion
//
// Features:
//   • Animated neural network background (SVG nodes + connections)
//   • "AI Thinking" → "Results" reveal sequence
//   • Structured suggestion cards with confidence badges
//   • "Accept & Prefill Workflow" action button
//
// Blueprint refs: §3.3 (A1 Advisory + A2 Constraining), §6 (AI-assisted workflow)
// ═══════════════════════════════════════════════════════════════════════════════

interface TradeSuggestion {
  field: string;
  icon: any;
  label: string;
  value: string;
  confidence: number;
  rationale: string;
  color: string;
}

const SUGGESTIONS: TradeSuggestion[] = [
  {
    field: "incoterm",
    icon: FileText,
    label: "Recommended Incoterm",
    value: "CIF (Cost, Insurance, Freight)",
    confidence: 94,
    rationale: "Buyer is importer in Egypt; seller is exporter with logistics capability. CIF transfers risk at destination port — optimal for buyer's first cross-border trade. Insurance included in freight.",
    color: "#60a5fa",
  },
  {
    field: "transport",
    icon: Truck,
    label: "Transport Mode & Equipment",
    value: "Sea Freight · 40' HC Reefer (+2°C)",
    confidence: 91,
    rationale: "Frozen strawberries, 20,000 kg, Alexandria → Genoa. Reefer container required. Sea freight is 8x cheaper than air for this weight. 40' HC maximizes volume efficiency for palletized cargo.",
    color: "#22d3ee",
  },
  {
    field: "documents",
    icon: ShieldCheck,
    label: "Required Documents (11)",
    value: "Commercial Invoice, Packing List, B/L, COO, Phytosanitary Cert, Health Cert, MRL Test Report, Cold Chain Log, Insurance Cert, DG Decl (if applicable), Customs Form 13",
    confidence: 88,
    rationale: "Based on: commodity (frozen strawberries → phytosanitary + health), origin (Egypt → Nafeza customs), destination (Italy → EU phytosanitary), incoterm (CIF → insurance cert required).",
    color: "#34d399",
  },
  {
    field: "fee",
    icon: DollarSign,
    label: "Fee Estimate (Dynamic Fee Engine)",
    value: "$151.34 (0.144% of $105,100)",
    confidence: 96,
    rationale: "Canonical Fee Basis: $105,100 (EXW price + freight + insurance). Effective rate: 0.144% — within 0.03%-1.50% bounds. Tier 3 KYB → institutional pricing. No subscriptions, no per-seat.",
    color: "#fbbf24",
  },
  {
    field: "financing",
    icon: DollarSign,
    label: "Financing Pre-Clearance (CFR)",
    value: "Pre-cleared: Cairo Amman Bank · $420K buyer-side",
    confidence: 85,
    rationale: "Buyer declared $420K financing need. CFR pre-cleared (non-binding). Seller declared is data-sovereign (not visible). Binding formal execution after FeeLock (G4).",
    color: "#a78bfa",
  },
  {
    field: "risk",
    icon: ShieldCheck,
    label: "Risk Assessment & Criticality",
    value: "Priority · Low sanctions risk · FX: managed",
    confidence: 82,
    rationale: "Sanctions: both parties CLEAR (OFAC/UN/EU/HMT). PEP: CLEAR. FX: EGP→EUR partially convertible — CBE approval may be needed for >$100K. Criticality: Priority (perishable, time-sensitive).",
    color: "#f87171",
  },
];

export function AITradeStructuringAssistant() {
  const [analyzing, setAnalyzing] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const [intent, setIntent] = useState({
    commodity: "Frozen Strawberries",
    origin: "Egypt (Alexandria)",
    destination: "Italy (Genoa)",
    quantity: "20,000 kg",
    timeline: "30 days",
  });

  const analyze = () => {
    setAnalyzing(true);
    setShowResults(false);
    setTimeout(() => {
      setAnalyzing(false);
      setShowResults(true);
    }, 2200);
  };

  return (
    <div className="rounded-2xl border border-purple-500/15 bg-gradient-to-br from-purple-950/20 to-transparent overflow-hidden">
      {/* Header */}
      <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between bg-purple-950/10">
        <div className="flex items-center gap-2">
          <div className="relative">
            <Brain className="w-4 h-4 text-purple-300" />
            <motion.div
              className="absolute inset-0 rounded-full"
              style={{ background: "rgba(167,139,250,0.3)" }}
              animate={{ scale: [1, 2], opacity: [0.5, 0] }}
              transition={{ duration: 2, repeat: Infinity }}
            />
          </div>
          <div>
            <h3 className="text-[13px] font-bold text-white">AI Trade Structuring Assistant</h3>
            <p className="text-[8px] font-mono text-slate-500">§3.3 A1+A2 · Pre-workflow Step 0</p>
          </div>
        </div>
        <span className="text-[8px] font-mono px-1.5 py-0.5 rounded-full bg-purple-500/10 text-purple-300 border border-purple-500/20">A1 Advisory</span>
      </div>

      <div className="p-4">
        {/* Neural network background animation */}
        <div className="absolute inset-0 opacity-20 pointer-events-none overflow-hidden">
          <NeuralNetwork active={analyzing} />
        </div>

        <div className="relative">
          {/* Intent input form */}
          {!showResults && !analyzing && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-3">
              <p className="text-[11px] text-slate-400 mb-2">
                <Sparkles className="w-3 h-3 inline mr-1 text-purple-400" />
                Describe your trade intent. AI will suggest the optimal structure before you start the 13-step workflow.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <Input label="Commodity" value={intent.commodity} onChange={(v) => setIntent({ ...intent, commodity: v })} />
                <Input label="Quantity" value={intent.quantity} onChange={(v) => setIntent({ ...intent, quantity: v })} />
                <Input label="Origin" value={intent.origin} onChange={(v) => setIntent({ ...intent, origin: v })} />
                <Input label="Destination" value={intent.destination} onChange={(v) => setIntent({ ...intent, destination: v })} />
                <Input label="Timeline" value={intent.timeline} onChange={(v) => setIntent({ ...intent, timeline: v })} />
                <button onClick={analyze} className="flex items-center justify-center gap-1.5 px-4 py-2 text-[12px] font-semibold text-white rounded-lg transition-all hover:shadow-lg hover:shadow-purple-500/30"
                  style={{ background: "linear-gradient(135deg, #7c3aed, #a78bfa)" }}>
                  <Cpu className="w-3.5 h-3.5" /> Analyze
                </button>
              </div>
            </motion.div>
          )}

          {/* AI thinking animation */}
          {analyzing && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col items-center py-8">
              <div className="relative w-16 h-16 mb-4">
                <motion.div className="absolute inset-0 rounded-full border-2 border-purple-500/30" animate={{ rotate: 360 }} transition={{ duration: 2, repeat: Infinity, ease: "linear" }} />
                <motion.div className="absolute inset-2 rounded-full border-2 border-cyan-500/30 border-t-cyan-400" animate={{ rotate: -360 }} transition={{ duration: 1.5, repeat: Infinity, ease: "linear" }} />
                <Brain className="absolute inset-0 m-auto w-6 h-6 text-purple-300 animate-pulse" />
              </div>
              <motion.p className="text-[11px] text-slate-400" animate={{ opacity: [0.5, 1, 0.5] }} transition={{ duration: 1.5, repeat: Infinity }}>
                Analyzing trade structure...
              </motion.p>
              <div className="text-[8px] text-slate-600 font-mono mt-1 space-y-0.5">
                <motion.div animate={{ opacity: [0, 1] }} transition={{ delay: 0.3 }}>→ Querying jurisdiction matrix (§20)...</motion.div>
                <motion.div animate={{ opacity: [0, 1] }} transition={{ delay: 0.6 }}>→ Matching HS code + incoterm rules...</motion.div>
                <motion.div animate={{ opacity: [0, 1] }} transition={{ delay: 0.9 }}>→ Computing fee bounds (0.03%-1.50%)...</motion.div>
                <motion.div animate={{ opacity: [0, 1] }} transition={{ delay: 1.2 }}>→ Extracting document requirements...</motion.div>
                <motion.div animate={{ opacity: [0, 1] }} transition={{ delay: 1.5 }}>→ Checking CFR pre-clearance status...</motion.div>
                <motion.div animate={{ opacity: [0, 1] }} transition={{ delay: 1.8 }}>→ Generating trade blueprint...</motion.div>
              </div>
            </motion.div>
          )}

          {/* Results */}
          <AnimatePresence>
            {showResults && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
                <div className="flex items-center gap-2 mb-3">
                  <div className="w-6 h-6 rounded-full bg-emerald-500/15 flex items-center justify-center border border-emerald-500/30">
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  </div>
                  <span className="text-[12px] font-semibold text-white">Trade Blueprint Generated</span>
                  <span className="text-[8px] font-mono text-slate-500 ml-auto">6 suggestions · A1+A2</span>
                </div>

                <div className="space-y-2">
                  {SUGGESTIONS.map((s, i) => {
                    const Icon = s.icon;
                    return (
                      <motion.div key={s.field}
                        initial={{ opacity: 0, x: -15 }} animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.3, delay: i * 0.08 }}
                        className="p-2.5 rounded-lg border border-white/[0.05] bg-white/[0.02] hover:border-white/[0.1] transition-all"
                      >
                        <div className="flex items-start gap-2">
                          <div className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0" style={{ background: `${s.color}15`, border: `1px solid ${s.color}30` }}>
                            <Icon className="w-3.5 h-3.5" style={{ color: s.color }} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2 mb-0.5">
                              <span className="text-[10px] text-slate-500 uppercase tracking-wider">{s.label}</span>
                              <span className="text-[8px] font-mono px-1.5 py-0.5 rounded-full" style={{ background: `${s.color}15`, color: s.color, border: `1px solid ${s.color}25` }}>
                                {s.confidence}% conf
                              </span>
                            </div>
                            <div className="text-[11px] font-semibold text-white mb-1">{s.value}</div>
                            <p className="text-[9px] text-slate-400 leading-snug">{s.rationale}</p>
                          </div>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2 mt-3">
                  <button onClick={() => { setShowResults(false); }}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-white rounded-lg"
                    style={{ background: "linear-gradient(135deg, #7c3aed, #a78bfa)" }}>
                    <ArrowRight className="w-3 h-3" /> Accept & Prefill Workflow
                  </button>
                  <button onClick={() => { setShowResults(false); setAnalyzing(false); }}
                    className="px-3 py-1.5 text-[11px] text-slate-400 hover:text-white transition-colors">
                    Reset
                  </button>
                </div>
                <p className="text-[8px] text-slate-600 mt-2 font-mono">A1 Advisory: suggestions only — cannot block. A2 Constraining: may produce CONDITIONAL if risk detected. All suggestions pass through Governor G1-G3.</p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

// ── Neural Network Background Animation ──────────────────────────────────────
function NeuralNetwork({ active }: { active: boolean }) {
  const nodes = Array.from({ length: 12 }, (_, i) => ({
    x: 20 + (i % 4) * 30 + Math.random() * 10,
    y: 20 + Math.floor(i / 4) * 30 + Math.random() * 10,
  }));

  return (
    <svg className="absolute inset-0 w-full h-full" viewBox="0 0 100 100" preserveAspectRatio="none">
      {nodes.map((n, i) => (
        <motion.circle key={`n${i}`} cx={n.x} cy={n.y} r="1.5" fill="#a78bfa"
          animate={active ? { opacity: [0.2, 1, 0.2], scale: [1, 1.5, 1] } : { opacity: 0.3 }}
          transition={{ duration: 1.5, repeat: Infinity, delay: i * 0.1 }}
        />
      ))}
      {nodes.slice(0, -1).map((n, i) => {
        const next = nodes[i + 1];
        return (
          <motion.line key={`l${i}`} x1={n.x} y1={n.y} x2={next.x} y2={next.y}
            stroke="#7c3aed" strokeWidth="0.3"
            animate={active ? { opacity: [0.05, 0.3, 0.05] } : { opacity: 0.05 }}
            transition={{ duration: 2, repeat: Infinity, delay: i * 0.15 }}
          />
        );
      })}
    </svg>
  );
}

function Input({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <label className="text-[9px] uppercase tracking-wider text-slate-500 mb-0.5 block">{label}</label>
      <input value={value} onChange={(e) => onChange(e.target.value)}
        className="w-full px-2.5 py-1.5 text-[11px] rounded-lg bg-white/[0.04] border border-white/[0.06] text-slate-200 focus:outline-none focus:border-purple-500/30" />
    </div>
  );
}
