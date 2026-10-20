"use client";

import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  TrendingUp, TrendingDown, DollarSign, Package, Truck, Plane, Ship,
  Zap, Brain, Check, ArrowRight, Cpu, Box, Activity, Lock,
} from "lucide-react";
import {
  EXW_PRICE_INTELLIGENCE, CONTAINER_PACKING, LOGISTICS_COMPARATOR,
} from "@/lib/sgtx/landing/portal-seller-data";
import { Container3DViewer } from "@/components/sgtx/Container3DViewer";
import type {
  Container3DData,
  PalletLayer3D,
} from "@/lib/sgtx/packing";

// ─── DEMO DATA — non-uniform layer pattern: 11 layers of 10 cartons + 1 cap
//     layer of 1 carton (111 cartons total) on a single EUR pallet. ─────────
//     Generated programmatically from the PalletLayer3D shape so the Three.js
//     viewer can show every layer. The cap (12th) layer carries `newPallet:
//     true` to demonstrate the second-pallet cap flag in the data shape.
const DEMO_CONTAINER_3D: Container3DData = (() => {
  const deckHeightMm = 150;
  const layerHeightMm = 180;
  const layers: PalletLayer3D[] = [];
  for (let i = 0; i < 12; i++) {
    const isCap = i === 11;
    const zBottomMm = deckHeightMm + i * layerHeightMm;
    const zTopMm = zBottomMm + layerHeightMm;
    layers.push({
      layerIndex: i + 1,
      cartonsPerLayer: isCap ? 1 : 10,
      layerHeightMm,
      zBottomMm,
      zTopMm,
      orientation: isCap ? "centered" : "standard",
      product: "0805.10",
      cartonDimensionsMm: { length: 240, width: 400, height: layerHeightMm },
      newPallet: isCap ? true : undefined,
    });
  }
  return {
    containerDimensions: { length: 12032, width: 2352, height: 2393 },
    pallets: [
      {
        palletId: "P-EG-001",
        sscc: "0001234567000000001",
        position: { x: 0, y: 0, z: 0 },
        dimensions: {
          width: 800,
          length: 1200,
          height: deckHeightMm + 12 * layerHeightMm,
        },
        commodity: "0805.10 — Egyptian Citrus",
        weight: 990,
        layerBreakdown: "11×10 + 1×1 centered",
        layers,
        palletFootprintMm: { length: 1200, width: 800 },
        palletDeckHeightMm: deckHeightMm,
      },
    ],
    totalUtilizationPct: 8,
  };
})();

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
        <div className="space-y-1 mb-3">
          {data.priceDrivers.map((d, i) => (
            <div key={i} className="flex items-center justify-between text-[9px] p-1 rounded bg-white/[0.02]">
              <span className="text-slate-400">{d.factor}</span>
              <span className="font-mono" style={{ color: d.direction === "up" ? "#f87171" : "#34d399" }}>{d.impact}</span>
            </div>
          ))}
        </div>

        {/* Lock Price CTA — §8.3 EXW Price Lock (FeeLock instruction) */}
        <motion.button
          whileHover={{ scale: 1.02, boxShadow: "0 8px 24px -8px rgba(34,211,238,0.45)" }}
          whileTap={{ scale: 0.98 }}
          onClick={() => toast.success("EXW Price Locked", {
            description: `POST /api/sgtx/feelock/[ustn] · §8.3 · $${price.toFixed(2)}/kg held for 48h via FeeLock split (1.5% seller side).`,
          })}
          className="w-full mt-1 px-3 py-2 rounded-lg flex items-center justify-center gap-1.5 text-[11px] font-bold text-slate-950"
          style={{
            background: `linear-gradient(135deg, ${priceColor}, #22d3ee)`,
            boxShadow: `0 4px 12px -4px ${priceColor}66`,
          }}
        >
          <Lock className="w-3.5 h-3.5" /> Lock EXW Price @ ${price.toFixed(2)}/kg
        </motion.button>
        <p className="text-[8px] text-slate-500 mt-1.5 text-center">
          1-CLICK · POST /api/sgtx/feelock/[ustn] · §8.3 · hold 48h via PSP FeeLock split
        </p>
      </div>
    </div>
  );
}

// ─── ADD-ON 2: 3D CONTAINER PACKING VISUALIZER ─────────────────────────────
//
// NOTE: Previously this was a CSS pseudo-3D mock (transform: rotateY + per-
// pallet absolutely-positioned divs) with hard-coded pallets that showed no
// layer detail. It now renders the real Three.js scene via the
// <Container3DViewer /> component (src/components/sgtx/Container3DViewer.tsx)
// using @react-three/fiber + @react-three/drei. The hard-coded demo data
// (DEMO_CONTAINER_3D above) models the canonical non-uniform packing pattern
// the platform promises: 11 full layers of 10 cartons + 1 cap layer of 1
// carton (111 cartons total) on a single EUR pallet — visible in 3D as 11
// blue semi-transparent layers with carton grids + 1 amber cap layer.
export function ContainerPackingVisualizer() {
  const meta = CONTAINER_PACKING; // container meta (type, payload, AI suggestion)

  return (
    <div className="rounded-2xl border border-violet-500/15 bg-gradient-to-br from-violet-950/15 to-transparent overflow-hidden">
      <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between bg-violet-950/10">
        <h3 className="text-[13px] font-bold text-white flex items-center gap-2">
          <Box className="w-4 h-4 text-violet-400" /> 3D Container Packing
        </h3>
        <span className="text-[8px] font-mono text-slate-500">{meta.containerType} · Three.js</span>
      </div>

      <div className="p-4">
        {/* Three.js 3D viewer — renders container wireframe + pallet stack */}
        <div className="rounded-xl border border-violet-500/15 overflow-hidden bg-slate-950/60 mb-3">
          <Container3DViewer data={DEMO_CONTAINER_3D} height={420} />
        </div>

        {/* Compact metric strip + capacity gauge */}
        <div className="flex items-center justify-between text-[9px] text-slate-400 mb-2">
          <span className="font-mono">
            <span className="text-violet-300">P-EG-001</span>
            <span className="text-slate-600 mx-1.5">·</span>
            <span className="text-amber-300">11×10 + 1×1 centered</span>
            <span className="text-slate-600 mx-1.5">·</span>
            <span className="text-emerald-300">111 cartons</span>
          </span>
        </div>

        {/* Drag/scroll hint — §8.4.2 packing visualization controls */}
        <motion.div
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="flex items-center justify-center gap-3 mb-2 px-2.5 py-1.5 rounded-md border border-violet-500/15 bg-violet-950/10"
        >
          <span className="flex items-center gap-1 text-[9px] font-semibold text-violet-200">
            <motion.span
              animate={{ rotate: [0, 8, -8, 0] }}
              transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
              className="inline-block"
            >✋</motion.span>
            drag to rotate
          </span>
          <span className="text-slate-600">·</span>
          <span className="flex items-center gap-1 text-[9px] font-semibold text-violet-200">
            <motion.span
              animate={{ y: [0, -2, 0] }}
              transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
              className="inline-block"
            >🔍</motion.span>
            scroll to zoom
          </span>
          <span className="text-slate-600">·</span>
          <span className="text-[8px] font-mono text-slate-500">§8.4.2</span>
        </motion.div>

        {/* AI suggestion */}
        <div className="p-2.5 rounded-lg border border-amber-500/15 bg-amber-950/10">
          <div className="flex items-start gap-1.5">
            <Brain className="w-3 h-3 text-amber-400 flex-shrink-0 mt-0.5" />
            <p className="text-[9px] text-amber-200/90 leading-snug">{meta.aiSuggestion}</p>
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
                whileHover={{
                  scale: 1.02,
                  boxShadow: `0 12px 28px -10px ${color}99`,
                  borderColor: `${color}66`,
                }}
                whileTap={{ scale: 0.99 }}
                transition={{ delay: i * 0.1, duration: 0.2 }}
                onClick={() => setSelected(m.mode)}
                style={{ originY: 0 }}
                className={`relative p-2.5 rounded-xl border text-left transition-all ${isSelected ? "border-white/20 bg-white/[0.06]" : "border-white/[0.06] bg-white/[0.02]"}`}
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
