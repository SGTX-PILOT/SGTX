"use client";

import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  TrendingUp, TrendingDown, DollarSign, Package, Truck, Plane, Ship,
  Zap, Brain, Check, ArrowRight, Cpu, Box, Activity,
} from "lucide-react";
import {
  EXW_PRICE_INTELLIGENCE, CONTAINER_PACKING, LOGISTICS_COMPARATOR,
} from "@/lib/sgtx/landing/portal-seller-data";

// ═══════════════════════════════════════════════════════════════════════════════
// SELLER PORTAL — 3 STATE-OF-THE-ART ADD-ONS
// ═══════════════════════════════════════════════════════════════════════════════

// ─── ADD-ON 1: EXW PRICE INTELLIGENCE ─────────────────────────────────────
export function EXWPriceIntelligence() {
  const data = EXW_PRICE_INTELLIGENCE;
  const [price, setPrice] = useState(data.currentPrice);
  const trendUp = data.trend30d > 0;
  const sparkW = 280, sparkH = 60;
  const min = Math.min(...data.sparkline30d);
  const max = Math.max(...data.sparkline30d);
  const range = max - min || 1;
  const points = data.sparkline30d.map((v, i) => ({
    x: (i / (data.sparkline30d.length - 1)) * sparkW,
    y: sparkH - ((v - min) / range) * sparkH,
  }));
  const linePath = points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const areaPath = `${linePath} L ${sparkW} ${sparkH} L 0 ${sparkH} Z`;
  // Benchmark band
  const benchY = sparkH - ((data.marketBenchmark - min) / range) * sparkH;
  const highY = sparkH - ((data.marketHigh - min) / range) * sparkH;
  const lowY = sparkH - ((data.marketLow - min) / range) * sparkH;

  const priceColor = price >= data.aiSuggestedLow && price <= data.aiSuggestedHigh ? "#34d399" : price > data.aiSuggestedHigh ? "#fbbf24" : "#f87171";

  return (
    <div className="rounded-2xl border border-cyan-500/15 bg-gradient-to-br from-cyan-950/15 to-transparent overflow-hidden">
      <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between bg-cyan-950/10">
        <h3 className="text-[13px] font-bold text-white flex items-center gap-2">
          <DollarSign className="w-4 h-4 text-cyan-400" /> EXW Price Intelligence
        </h3>
        <span className="text-[8px] font-mono text-slate-500">§8 · A2 Pricing Dynamics</span>
      </div>

      <div className="p-4">
        {/* Current price + AI suggestion */}
        <div className="flex items-end justify-between mb-3">
          <div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-[28px] font-bold" style={{ color: priceColor }}>${price.toFixed(2)}</span>
              <span className="text-[10px] text-slate-500">{data.currency}</span>
            </div>
            <div className="flex items-center gap-1 mt-0.5">
              {trendUp ? <TrendingUp className="w-2.5 h-2.5 text-rose-400" /> : <TrendingDown className="w-2.5 h-2.5 text-emerald-400" />}
              <span className="text-[9px] text-slate-400">{Math.abs(data.trend30d)}% 30d · {data.volume30d} volume</span>
            </div>
          </div>
          <div className="text-right">
            <div className="text-[8px] text-slate-500 uppercase tracking-wider">AI Optimal</div>
            <div className="text-[14px] font-bold text-cyan-300">${data.aiSuggestedOptimal}</div>
            <div className="text-[8px] font-mono text-slate-500">{data.aiConfidence}% conf</div>
          </div>
        </div>

        {/* Sparkline chart */}
        <div className="relative mb-3" style={{ height: sparkH }}>
          <svg width="100%" height={sparkH} viewBox={`0 0 ${sparkW} ${sparkH}`} preserveAspectRatio="none">
            {/* Benchmark band */}
            <rect x="0" y={highY} width={sparkW} height={lowY - highY} fill="rgba(96,165,250,0.06)" />
            <line x1="0" y1={benchY} x2={sparkW} y2={benchY} stroke="rgba(96,165,250,0.3)" strokeWidth="0.5" strokeDasharray="3 3" />
            {/* Area fill */}
            <motion.path d={areaPath} fill="rgba(34,211,238,0.08)" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }} />
            {/* Line */}
            <motion.path d={linePath} fill="none" stroke="#22d3ee" strokeWidth="1.5"
              initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.5, ease: [0.16, 1, 0.3, 1] }} />
            {/* Current price dot */}
            <motion.circle cx={points[points.length - 1].x} cy={points[points.length - 1].y} r="3" fill="#22d3ee"
              initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 1.2 }} />
            <motion.circle cx={points[points.length - 1].x} cy={points[points.length - 1].y} r="6" fill="none" stroke="#22d3ee" strokeWidth="1"
              animate={{ scale: [1, 2], opacity: [0.6, 0] }} transition={{ duration: 2, repeat: Infinity }} />
          </svg>
        </div>

        {/* Price slider */}
        <div className="mb-3">
          <div className="flex items-center justify-between text-[9px] text-slate-500 mb-1">
            <span>Set EXW Price</span>
            <span className="font-mono" style={{ color: priceColor }}>${price.toFixed(2)}/kg</span>
          </div>
          <input type="range" min={data.marketLow} max={data.marketHigh} step="0.01" value={price}
            onChange={(e) => setPrice(parseFloat(e.target.value))}
            className="w-full h-1.5 rounded-full appearance-none cursor-pointer"
            style={{ background: `linear-gradient(to right, ${priceColor}80 0%, ${priceColor}80 ${((price - data.marketLow) / (data.marketHigh - data.marketLow)) * 100}%, rgba(255,255,255,0.08) ${((price - data.marketLow) / (data.marketHigh - data.marketLow)) * 100}%)` }} />
          {/* AI range indicators */}
          <div className="relative h-3 mt-0.5">
            <div className="absolute top-0 h-full" style={{ left: `${((data.aiSuggestedLow - data.marketLow) / (data.marketHigh - data.marketLow)) * 100}%`, width: `${((data.aiSuggestedHigh - data.aiSuggestedLow) / (data.marketHigh - data.marketLow)) * 100}%`, borderLeft: "1px solid #34d399", borderRight: "1px solid #34d399", borderTop: "1px solid #34d39955" }} />
            <span className="absolute -top-2 text-[7px] text-emerald-400" style={{ left: `${((data.aiSuggestedLow - data.marketLow) / (data.marketHigh - data.marketLow)) * 100}%` }}>AI range</span>
          </div>
        </div>

        {/* Price drivers */}
        <div className="space-y-1">
          {data.priceDrivers.map((d, i) => (
            <div key={i} className="flex items-center justify-between text-[9px] p-1 rounded bg-white/[0.02]">
              <span className="text-slate-400">{d.factor}</span>
              <span className="font-mono" style={{ color: d.direction === "up" ? "#f87171" : "#34d399" }}>{d.impact}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── ADD-ON 2: 3D CONTAINER PACKING VISUALIZER ─────────────────────────────
export function ContainerPackingVisualizer() {
  const data = CONTAINER_PACKING;
  const containerRef = useRef<HTMLDivElement>(null);
  const [rotY, setRotY] = useState(-25);
  const [rotX, setRotX] = useState(15);

  useEffect(() => {
    const interval = setInterval(() => {
      setRotY(prev => prev + 0.3);
    }, 50);
    return () => clearInterval(interval);
  }, []);

  // Scale pallets to fit in 200px width view
  const scale = 16;
  const contW = data.containerDims.l * scale;
  const contD = data.containerDims.w * scale;
  const contH = data.containerDims.h * scale;

  return (
    <div className="rounded-2xl border border-violet-500/15 bg-gradient-to-br from-violet-950/15 to-transparent overflow-hidden">
      <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between bg-violet-950/10">
        <h3 className="text-[13px] font-bold text-white flex items-center gap-2">
          <Box className="w-4 h-4 text-violet-400" /> 3D Container Packing
        </h3>
        <span className="text-[8px] font-mono text-slate-500">{data.containerType}</span>
      </div>

      <div className="p-4">
        <div className="flex items-start gap-3 mb-3">
          {/* 3D Container visualization */}
          <div style={{ perspective: "800px" }} className="flex-shrink-0">
            <div ref={containerRef} style={{ width: contW, height: contH, transformStyle: "preserve-3d", transform: `rotateX(${rotX}deg) rotateY(${rotY}deg)`, transition: "transform 0.1s linear" }}>
              {/* Container frame (wireframe box) */}
              <div className="absolute inset-0 border border-violet-500/30" style={{ transformStyle: "preserve-3d" }} />
              {/* Floor */}
              <div className="absolute" style={{ width: contW, height: contD, transform: `rotateX(90deg) translateZ(-${contH/2}px)`, background: "rgba(167,139,250,0.04)", border: "1px solid rgba(167,139,250,0.15)" }} />
              {/* Back wall */}
              <div className="absolute" style={{ width: contW, height: contH, transform: `translateZ(-${contD/2}px)`, border: "1px solid rgba(167,139,250,0.1)" }} />

              {/* Pallets */}
              {data.pallets.map((p, i) => {
                const px = p.x * scale;
                const py = p.y * scale;
                const pw = p.w * scale;
                const ph = p.h * scale;
                return (
                  <motion.div key={p.id}
                    initial={{ opacity: 0, scale: 0 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: i * 0.04, duration: 0.3 }}
                    className="absolute"
                    style={{
                      left: px, top: contH - ph,
                      width: pw, height: ph,
                      transform: `translateZ(${contD/4}px)`,
                      background: `linear-gradient(135deg, rgba(167,139,250,0.25), rgba(96,165,250,0.15))`,
                      border: "1px solid rgba(167,139,250,0.3)",
                      boxShadow: "inset 0 0 4px rgba(167,139,250,0.2)",
                    }}
                  />
                );
              })}
            </div>
          </div>

          {/* Metrics */}
          <div className="flex-1 min-w-0">
            <div className="grid grid-cols-2 gap-1.5 mb-2">
              <MetricBox label="Pallets" value={`${data.currentPallets}/${data.maxPallets}`} color="#a78bfa" />
              <MetricBox label="Weight" value={`${(data.totalWeight/1000).toFixed(0)}T`} sub={`/${(data.maxPayload/1000).toFixed(0)}T`} color="#60a5fa" />
              <MetricBox label="Volume" value={`${data.utilizationPercent}%`} color="#34d399" />
              <MetricBox label="Container" value={data.containerType} color="#94a3b8" />
            </div>
            {/* Capacity gauge */}
            <div className="mb-2">
              <div className="flex items-center justify-between text-[9px] text-slate-500 mb-0.5">
                <span>Volume Utilization</span>
                <span className="font-mono text-violet-300">{data.utilizationPercent}%</span>
              </div>
              <div className="h-2 rounded-full bg-white/5 overflow-hidden">
                <motion.div className="h-full rounded-full" style={{ background: "linear-gradient(to right, #a78bfa, #60a5fa)" }}
                  initial={{ width: 0 }} animate={{ width: `${data.utilizationPercent}%` }} transition={{ duration: 1, delay: 0.5 }} />
              </div>
            </div>
          </div>
        </div>

        {/* AI suggestion */}
        <div className="p-2.5 rounded-lg border border-amber-500/15 bg-amber-950/10">
          <div className="flex items-start gap-1.5">
            <Brain className="w-3 h-3 text-amber-400 flex-shrink-0 mt-0.5" />
            <p className="text-[9px] text-amber-200/90 leading-snug">{data.aiSuggestion}</p>
          </div>
          <div className="text-[7px] font-mono text-amber-500/60 mt-1">A2 Constraining · may produce CONDITIONAL</div>
        </div>
      </div>
    </div>
  );
}

// ─── ADD-ON 3: LOGISTICS MODE COMPARATOR ────────────────────────────────────
export function LogisticsModeComparator() {
  const data = LOGISTICS_COMPARATOR;
  const [selected, setSelected] = useState<string | null>(null);
  const modeIcons: Record<string, any> = { Ship: Ship, Plane: Plane, Truck: Truck };
  const colors: Record<string, string> = { Sea: "#22d3ee", Air: "#818cf8", Truck: "#fbbf24" };

  return (
    <div className="rounded-2xl border border-amber-500/15 bg-gradient-to-br from-amber-950/15 to-transparent overflow-hidden">
      <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between bg-amber-950/10">
        <h3 className="text-[13px] font-bold text-white flex items-center gap-2">
          <Truck className="w-4 h-4 text-amber-400" /> Logistics Mode Comparator
        </h3>
        <span className="text-[8px] font-mono text-slate-500">§8.5 · 3 Modes</span>
      </div>

      <div className="p-4">
        <div className="grid grid-cols-3 gap-2 mb-3">
          {data.modes.map((m, i) => {
            const Icon = modeIcons[m.icon] || Truck;
            const color = colors[m.mode] || "#94a3b8";
            const isRec = m.recommendation;
            const isSelected = selected === m.mode;
            return (
              <motion.button key={m.mode}
                initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.1 }}
                onClick={() => setSelected(m.mode)}
                className={`relative p-2.5 rounded-xl border text-left transition-all ${isSelected ? "border-white/20 bg-white/[0.06]" : "border-white/[0.06] bg-white/[0.02] hover:border-white/[0.1]"}`}
              >
                {isRec && (
                  <div className="absolute -top-1.5 -right-1.5 px-1.5 py-0.5 text-[7px] font-bold font-mono rounded-full bg-emerald-500 text-white border border-emerald-400/30">
                    AI PICK
                  </div>
                )}
                <div className="flex items-center gap-1.5 mb-1.5">
                  <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: `${color}15`, border: `1px solid ${color}30` }}>
                    <Icon className="w-3.5 h-3.5" style={{ color }} />
                  </div>
                  <span className="text-[11px] font-semibold text-white">{m.mode}</span>
                </div>
                <div className="text-[14px] font-bold" style={{ color }}>{m.cost}</div>
                <div className="text-[8px] text-slate-500 mb-1.5">{m.costPerKg}/kg · {m.transitDays}d</div>
                {/* Comparison bars */}
                <div className="space-y-1">
                  <CompareBar label="Cost" value={parseFloat(m.cost.replace(/[^0-9.]/g, ""))} max={30000} color={color} />
                  <CompareBar label="Time" value={m.transitDays} max={20} color={color} />
                  <CompareBar label="CO₂" value={parseFloat(m.carbon)} max={1} color={color} suffix="kg" />
                </div>
                <div className="mt-1.5 text-[8px] font-mono text-slate-500 truncate">{m.carrier}</div>
              </motion.button>
            );
          })}
        </div>

        {/* AI recommendation */}
        <div className="p-2.5 rounded-lg border border-emerald-500/15 bg-emerald-950/10 mb-2">
          <div className="flex items-start gap-1.5">
            <Zap className="w-3 h-3 text-emerald-400 flex-shrink-0 mt-0.5" />
            <div>
              <div className="text-[10px] font-semibold text-emerald-300 mb-0.5">AI Recommendation: {data.aiRecommendation}</div>
              <p className="text-[9px] text-emerald-200/80 leading-snug">{data.aiRationale}</p>
              <div className="text-[7px] font-mono text-emerald-500/60 mt-0.5">A2 Constraining · {data.aiConfidence}% confidence</div>
            </div>
          </div>
        </div>

        {/* Selected mode details */}
        <AnimatePresence>
          {selected && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
              {(() => {
                const m = data.modes.find(x => x.mode === selected)!;
                return (
                  <div className="p-2.5 rounded-lg bg-white/[0.02] border border-white/[0.06]">
                    <div className="grid grid-cols-2 gap-2 text-[9px] mb-2">
                      <div><span className="text-slate-500">Carrier:</span> <span className="text-slate-300">{m.carrier}</span></div>
                      <div><span className="text-slate-500">ETD:</span> <span className="text-slate-300">{m.etd}</span></div>
                      <div><span className="text-slate-500">ETA:</span> <span className="text-slate-300">{m.eta}</span></div>
                      <div><span className="text-slate-500">Risk:</span> <span className="text-slate-300">{m.riskLevel}</span></div>
                    </div>
                    <div className="grid grid-cols-2 gap-1">
                      <div><div className="text-[8px] text-emerald-400 mb-0.5">Pros</div>{m.pros.map((p, i) => <div key={i} className="text-[8px] text-slate-400">✓ {p}</div>)}</div>
                      <div><div className="text-[8px] text-rose-400 mb-0.5">Cons</div>{m.cons.map((c, i) => <div key={i} className="text-[8px] text-slate-400">✗ {c}</div>)}</div>
                    </div>
                  </div>
                );
              })()}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

// ─── Helper components ──────────────────────────────────────────────────────
function MetricBox({ label, value, sub, color }: { label: string; value: string; sub?: string; color: string }) {
  return (
    <div className="p-1.5 rounded-lg border border-white/[0.05] bg-white/[0.02] text-center">
      <div className="text-[12px] font-bold" style={{ color }}>{value}<span className="text-[8px] text-slate-500">{sub}</span></div>
      <div className="text-[7px] text-slate-500 mt-0.5">{label}</div>
    </div>
  );
}

function CompareBar({ label, value, max, color, suffix }: { label: string; value: number; max: number; color: string; suffix?: string }) {
  const pct = (value / max) * 100;
  return (
    <div className="flex items-center gap-1">
      <span className="text-[7px] text-slate-500 w-7">{label}</span>
      <div className="flex-1 h-1 rounded-full bg-white/5 overflow-hidden">
        <motion.div className="h-full rounded-full" style={{ background: color }}
          initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.6 }} />
      </div>
    </div>
  );
}
