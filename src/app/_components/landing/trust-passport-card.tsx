"use client";

import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ShieldCheck, Globe2, Check, Lock, Fingerprint, TrendingUp, Award, Zap, Eye } from "lucide-react";
import { COUNTERPARTY_TRUST_PASSPORT, type TrustPassportData } from "@/lib/sgtx/landing/portal-buyer-data";

// ═══════════════════════════════════════════════════════════════════════════════
// ADD-ON 2: Counterparty Trust Passport Preview — Buyer Portal Dashboard
// ═══════════════════════════════════════════════════════════════════════════════
// Holographic 3D trust passport card with:
//   • CSS 3D perspective transforms (tilts on pointer)
//   • Animated SVG radar/spider chart (6 trust dimensions)
//   • Circular TRI score gauge (0-1000)
//   • W3C Verifiable Credential badge
//   • Consent-based sharing indicator
//   • Animated reveal sequence
//
// Blueprint refs: §11.1-11.4 (Trust Passport), §3.2 (consent-based)
// AI Authority: None (display only — no AI decision)
// ═══════════════════════════════════════════════════════════════════════════════

const DIMENSIONS = [
  { key: "settlement", label: "Settlement", field: "settlementReliability", weight: 25, color: "#34d399" },
  { key: "compliance", label: "Compliance", field: "complianceHealth", weight: 20, color: "#22d3ee" },
  { key: "documentation", label: "Documentation", field: "documentationQuality", weight: 15, color: "#60a5fa" },
  { key: "financing", label: "Financing", field: "financingPerformance", weight: 20, color: "#a78bfa" },
  { key: "dispute", label: "Disputes", field: "disputeResolution", weight: 20, color: "#fbbf24" },
  { key: "network", label: "Network", field: "trustGraphDegree", weight: 10, color: "#e879f9" },
] as const;

export function TrustPassportCard() {
  const data = COUNTERPARTY_TRUST_PASSPORT;
  const cardRef = useRef<HTMLDivElement>(null);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [expanded, setExpanded] = useState(false);

  // Track pointer for 3D tilt
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!cardRef.current) return;
      const rect = cardRef.current.getBoundingClientRect();
      const cx = (e.clientX - rect.left) / rect.width - 0.5;
      const cy = (e.clientY - rect.top) / rect.height - 0.5;
      setTilt({ x: cy * 12, y: -cx * 16 });
    };
    const card = cardRef.current;
    if (card) {
      card.addEventListener("mousemove", onMove);
      return () => card.removeEventListener("mousemove", onMove);
    }
  }, []);

  const triColor = data.triScore >= 900 ? "#34d399" : data.triScore >= 700 ? "#60a5fa" : "#fbbf24";
  const triRadius = 44;
  const triCircumference = 2 * Math.PI * triRadius;
  const triOffset = triCircumference - (data.triScore / 1000) * triCircumference;

  return (
    <div
      style={{ perspective: "1200px" }}
      className="relative"
    >
      <motion.div
        ref={cardRef}
        initial={{ opacity: 0, y: 20, rotateX: -10 }}
        animate={{ opacity: 1, y: 0, rotateX: 0 }}
        transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
        style={{
          transformStyle: "preserve-3d",
          transform: `perspective(1200px) rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
          transition: "transform 0.15s ease-out",
        }}
        className="relative rounded-2xl overflow-hidden border border-white/[0.1] cursor-pointer"
      >
        {/* Holographic gradient background */}
        <div className="absolute inset-0" style={{
          background: `linear-gradient(135deg, rgba(52,211,153,0.08) 0%, rgba(96,165,250,0.06) 30%, rgba(167,139,250,0.08) 60%, rgba(34,211,238,0.06) 100%)`,
        }} />
        {/* Holographic shimmer */}
        <motion.div
          className="absolute inset-0 opacity-30 pointer-events-none"
          style={{
            background: "linear-gradient(110deg, transparent 25%, rgba(255,255,255,0.04) 50%, transparent 75%)",
            backgroundSize: "200% 100%",
          }}
          animate={{ backgroundPosition: ["200% 0", "-200% 0"] }}
          transition={{ duration: 4, repeat: Infinity, ease: "linear" }}
        />
        {/* Border glow */}
        <div className="absolute inset-0 rounded-2xl pointer-events-none" style={{
          boxShadow: `inset 0 0 30px ${triColor}15, 0 0 20px ${triColor}10`,
        }} />

        {/* Content */}
        <div className="relative p-4" style={{ transform: "translateZ(20px)" }}>
          {/* Header */}
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: `${triColor}20`, border: `1px solid ${triColor}40` }}>
                <ShieldCheck className="w-4 h-4" style={{ color: triColor }} />
              </div>
              <div>
                <h3 className="text-[12px] font-bold text-white">Trust Passport™</h3>
                <p className="text-[8px] font-mono text-slate-500">§11 · W3C Verifiable Credential</p>
              </div>
            </div>
            {data.verified && (
              <div className="flex items-center gap-1 text-[8px] font-mono px-1.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">
                <Check className="w-2.5 h-2.5" /> Verified
              </div>
            )}
          </div>

          {/* Counterparty identity */}
          <div className="flex items-center gap-2 mb-3">
            <div className="w-9 h-9 rounded-full flex items-center justify-center text-[10px] font-bold" style={{ background: `${triColor}15`, color: triColor, border: `1px solid ${triColor}30` }}>
              {data.legalName.split(" ").map(w => w[0]).join("").slice(0, 2)}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[13px] font-semibold text-white truncate">{data.legalName}</div>
              <div className="text-[9px] font-mono text-slate-500">{data.gtid} · {data.jurisdiction} · T{data.kybTier}</div>
            </div>
          </div>

          {/* TRI Score + Radar chart side by side */}
          <div className="flex items-center gap-3 mb-3">
            {/* TRI Score circular gauge */}
            <div className="relative flex-shrink-0" style={{ width: 100, height: 100 }}>
              <svg width="100" height="100" viewBox="0 0 100 100" className="-rotate-90">
                <circle cx="50" cy="50" r={triRadius} fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="6" />
                <motion.circle
                  cx="50" cy="50" r={triRadius} fill="none" stroke={triColor} strokeWidth="6"
                  strokeLinecap="round"
                  initial={{ strokeDashoffset: triCircumference }}
                  animate={{ strokeDashoffset: triOffset }}
                  transition={{ duration: 1.5, ease: [0.16, 1, 0.3, 1], delay: 0.3 }}
                  style={{ strokeDasharray: triCircumference }}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <motion.div
                  initial={{ opacity: 0, scale: 0.3 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.8, duration: 0.5 }}
                  className="text-[24px] font-bold leading-none" style={{ color: triColor }}
                >
                  {data.triScore}
                </motion.div>
                <div className="text-[7px] text-slate-500 uppercase tracking-wider mt-0.5">TRI</div>
              </div>
              {/* Pulse ring */}
              <motion.div
                className="absolute inset-0 rounded-full border-2 pointer-events-none"
                style={{ borderColor: triColor }}
                animate={{ scale: [1, 1.15], opacity: [0.4, 0] }}
                transition={{ duration: 2.5, repeat: Infinity, ease: "easeOut" }}
              />
            </div>

            {/* Radar/spider chart (6 dimensions) */}
            <RadarChart data={data} size={100} />

            {/* TRI Status badge */}
            <div className="flex-1 min-w-0">
              <div className="text-[10px] text-slate-500 mb-0.5">Status</div>
              <div className="flex items-center gap-1 mb-2">
                <Award className="w-3 h-3" style={{ color: triColor }} />
                <span className="text-[11px] font-semibold" style={{ color: triColor }}>{data.triStatus}</span>
              </div>
              <div className="text-[10px] text-slate-500 mb-0.5">Confidence</div>
              <div className="flex items-center gap-1">
                <div className="flex-1 h-1 rounded-full bg-white/10 overflow-hidden">
                  <motion.div className="h-full rounded-full" style={{ background: triColor }}
                    initial={{ width: 0 }} animate={{ width: `${data.triConfidence}%` }}
                    transition={{ duration: 1, delay: 0.5 }} />
                </div>
                <span className="text-[9px] font-mono" style={{ color: triColor }}>{data.triConfidence}%</span>
              </div>
            </div>
          </div>

          {/* Quick metrics grid */}
          <div className="grid grid-cols-4 gap-1.5 mb-3">
            <Metric label="Trades" value={String(data.totalTrades)} icon={TrendingUp} color="#60a5fa" />
            <Metric label="On-time" value={`${data.onTimeRate}%`} icon={Check} color="#34d399" />
            <Metric label="Defaults" value={String(data.defaults)} icon={ShieldCheck} color={data.defaults === 0 ? "#34d399" : "#f87171"} />
            <Metric label="Res. days" value={String(data.avgResolutionDays)} icon={Zap} color="#fbbf24" />
          </div>

          {/* Expandable detail */}
          <AnimatePresence>
            {expanded && (
              <motion.div
                initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.3 }}
                className="overflow-hidden"
              >
                <div className="grid grid-cols-2 gap-1.5 mb-3 pt-2 border-t border-white/[0.06]">
                  <DetailRow label="Sanctions" value={data.sanctionsClear ? "✓ Clear" : "✗ Flagged"} color={data.sanctionsClear ? "#34d399" : "#f87171"} />
                  <DetailRow label="PEP Status" value={data.pepStatus} color="#60a5fa" />
                  <DetailRow label="Network degree" value={String(data.trustGraphDegree)} color="#e879f9" />
                  <DetailRow label="Months active" value={String(data.monthsActive)} color="#fbbf24" />
                  <DetailRow label="Last review" value={data.lastReview} color="#94a3b8" />
                  <DetailRow label="KYB Tier" value={`Tier ${data.kybTier}`} color="#a78bfa" />
                </div>
                {/* Dimension bars */}
                <div className="space-y-1 mb-2">
                  {DIMENSIONS.map((d, i) => {
                    const val = (data as any)[d.field] as number;
                    const normalized = Math.min(val / 10, 100);
                    return (
                      <div key={d.key} className="flex items-center gap-2">
                        <span className="text-[9px] text-slate-400 w-16 flex-shrink-0">{d.label}</span>
                        <span className="text-[7px] text-slate-600 w-6">{d.weight}%</span>
                        <div className="flex-1 h-1 rounded-full bg-white/5 overflow-hidden">
                          <motion.div className="h-full rounded-full" style={{ background: d.color }}
                            initial={{ width: 0 }} animate={{ width: `${normalized}%` }}
                            transition={{ duration: 0.8, delay: i * 0.08 }} />
                        </div>
                        <span className="text-[8px] font-mono w-8 text-right" style={{ color: d.color }}>{val}</span>
                      </div>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Footer: VC hash + consent */}
          <div className="flex items-center justify-between pt-2 border-t border-white/[0.06]">
            <div className="flex items-center gap-1.5">
              <Fingerprint className="w-3 h-3 text-slate-600" />
              <span className="text-[8px] font-mono text-slate-600">{data.vcHash}</span>
            </div>
            <div className="flex items-center gap-1.5">
              {data.consentGiven ? (
                <span className="flex items-center gap-0.5 text-[8px] font-mono text-emerald-400">
                  <Eye className="w-2.5 h-2.5" /> Consent given
                </span>
              ) : (
                <span className="flex items-center gap-0.5 text-[8px] font-mono text-slate-500">
                  <Lock className="w-2.5 h-2.5" /> No consent
                </span>
              )}
              <button onClick={() => setExpanded(!expanded)} className="text-[8px] font-mono text-blue-400 hover:text-blue-300">
                {expanded ? "− Less" : "+ Details"}
              </button>
            </div>
          </div>

          {/* Issuer line */}
          <div className="text-center mt-2 text-[7px] font-mono text-slate-700">
            Issued by {data.issuer} · Signed Ed25519 · Revocation endpoint: /v1/trust/verify
          </div>
        </div>
      </motion.div>
    </div>
  );
}

// ── Radar/Spider Chart (6 dimensions) ────────────────────────────────────────
function RadarChart({ data, size }: { data: TrustPassportData; size: number }) {
  const center = size / 2;
  const maxRadius = size * 0.38;
  const angles = DIMENSIONS.map((_, i) => (Math.PI * 2 * i) / DIMENSIONS.length - Math.PI / 2);

  // Normalize values (0-1000 → 0-maxRadius)
  const points = DIMENSIONS.map((d, i) => {
    const val = (data as any)[d.field] as number;
    const r = (val / 1000) * maxRadius;
    return {
      x: center + r * Math.cos(angles[i]),
      y: center + r * Math.sin(angles[i]),
      color: d.color,
      label: d.label,
      val,
    };
  });

  const pathData = points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ") + " Z";
  // Grid hexagons
  const gridLevels = [0.25, 0.5, 0.75, 1.0];
  const gridHexes = gridLevels.map(level => {
    return angles.map(a => ({
      x: center + level * maxRadius * Math.cos(a),
      y: center + level * maxRadius * Math.sin(a),
    }));
  });
  const gridPaths = gridHexes.map(hex => hex.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ") + " Z");

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="flex-shrink-0">
      {/* Grid */}
      {gridPaths.map((d, i) => (
        <path key={i} d={d} fill="none" stroke="rgba(255,255,255,0.04)" strokeWidth="0.5" />
      ))}
      {/* Axes */}
      {angles.map((a, i) => (
        <line key={i} x1={center} y1={center} x2={center + maxRadius * Math.cos(a)} y2={center + maxRadius * Math.sin(a)} stroke="rgba(255,255,255,0.04)" strokeWidth="0.5" />
      ))}
      {/* Data polygon */}
      <motion.path
        d={pathData}
        fill="rgba(96,165,250,0.08)"
        stroke="#60a5fa"
        strokeWidth="1"
        initial={{ scale: 0, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.8, delay: 0.5, ease: [0.16, 1, 0.3, 1] }}
        style={{ transformOrigin: "center" }}
      />
      {/* Data points */}
      {points.map((p, i) => (
        <motion.circle
          key={i} cx={p.x} cy={p.y} r="2" fill={p.color}
          initial={{ scale: 0 }} animate={{ scale: 1 }}
          transition={{ delay: 0.8 + i * 0.08 }}
        />
      ))}
      {/* Labels */}
      {DIMENSIONS.map((d, i) => {
        const labelR = maxRadius + 10;
        const lx = center + labelR * Math.cos(angles[i]);
        const ly = center + labelR * Math.sin(angles[i]);
        return (
          <text key={i} x={lx} y={ly} textAnchor="middle" dominantBaseline="middle" fontSize="5" fill={d.color} opacity="0.6">
            {d.label.slice(0, 4)}
          </text>
        );
      })}
    </svg>
  );
}

function Metric({ label, value, icon: Icon, color }: { label: string; value: string; icon: any; color: string }) {
  return (
    <div className="p-1.5 rounded-lg border border-white/[0.05] bg-white/[0.02] text-center">
      <Icon className="w-2.5 h-2.5 mx-auto mb-0.5" style={{ color }} />
      <div className="text-[11px] font-bold text-white leading-none">{value}</div>
      <div className="text-[7px] text-slate-500 mt-0.5">{label}</div>
    </div>
  );
}

function DetailRow({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="flex items-center justify-between text-[9px] p-1 rounded bg-white/[0.02]">
      <span className="text-slate-500">{label}</span>
      <span className="font-mono font-medium" style={{ color }}>{value}</span>
    </div>
  );
}
