"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — CANONICAL ARCHITECTURE & ENGINEERING EVIDENCE SURFACE
// ═══════════════════════════════════════════════════════════════════════════════
// Cinematic modal exposing the 4 P0 canonical-evidence surfaces identified by
// Task BLUEPRINT-GAP-SCAN-2:
//   • GAP-2-01 (§24.7)   — 13 Engineering Reports A-M + 13 Final Architectural
//                            Test yes/no questions.
//   • GAP-2-02 (§19.134 + §19.134.1) — 13-layer Final Canonical SGTX
//                            Architecture flow + 13-component Convergence
//                            Formula.
//   • GAP-2-03 (§19.135) — Canonical Transaction Hierarchy (TRADE →
//                            CONTRACT → OBLIGATION GRAPH → SETTLEMENT
//                            INSTRUCTIONS → LEGS).
//   • GAP-2-04 (§1.1)    — 10-term Success Condition Equality chain.
//
// Mirrors air-freight-surface.tsx, roro-surface.tsx, multimodal-surface.tsx
// and reverse-trade-surface.tsx: fixed inset, backdrop blur, scale-in, body
// scroll lock, Esc to close, tab system, dark cinematic aesthetic.
//
// Accent: EMERALD + CYAN BLEND (#10b981 emerald, #06b6d4 cyan, #34d399
// emerald-400 bright) — symbolises the convergence of multiple architectural
// layers (architectural integrity + canonical clarity). NO blue (#3b82f6,
// #60a5fa, #38bdf8) or indigo as the primary accent.
//
// Backend reference:
//   • lib:        src/lib/sgtx/landing/canonical-architecture.ts
//   • surfaces:   §1.1, §19.134, §19.134.1, §19.135, §24.7 of the v18
//                 blueprint
//
// Presentational showcase — all data is sourced from the typed lib constants
// (no live API calls on render). Cumulative values are pre-computed with
// Array.prototype.reduce BEFORE the JSX return — no mutation during render.
// ═══════════════════════════════════════════════════════════════════════════════

import { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Layers,
  GitBranch,
  Workflow,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ArrowRight,
  ArrowDown,
  Globe2,
  FileText,
  FileCheck,
  Scale,
  X,
  CircleDashed,
  Boxes,
  Network,
  ScrollText,
  ListChecks,
  Eye,
  Banknote,
} from "lucide-react";
import {
  CANONICAL_ARCH_LAYERS,
  CONVERGENCE_FORMULA,
  EARNED_CLOSURE_REF,
  TRANSACTION_HIERARCHY,
  OBLIGATION_TYPES,
  CORRELATED_EVENT_CLASSES,
  SUCCESS_CONDITION_TERMS,
  SUCCESS_CONDITION_FORMULA,
  SUCCESS_CONDITION_STATEMENT,
  ENGINEERING_REPORTS,
  ARCHITECTURAL_TEST_QUESTIONS,
  ARCHITECTURAL_TEST_DIRECTIVE,
  ARCH_LAYER_COUNT,
  CONVERGENCE_COMPONENT_COUNT,
  HIERARCHY_NODE_COUNT,
  OBLIGATION_TYPE_COUNT,
  SUCCESS_TERM_COUNT,
  ENGINEERING_REPORT_COUNT,
  ARCHITECTURAL_QUESTION_COUNT,
  REPORT_STATUS_COUNTS,
  QUESTION_STATUS_COUNTS,
  SUCCESS_STATUS_COUNTS,
  type ArchLayer,
  type ArchLayerDirection,
  type ConvergenceComponent,
  type HierarchyNode,
  type ObligationType,
  type EngineeringReport,
  type ReportStatus,
  type ArchitecturalQuestion,
  type QuestionStatus,
  type SuccessStatus,
} from "@/lib/sgtx/landing/canonical-architecture";

// ─── Props ──────────────────────────────────────────────────────────────────
export interface CanonicalArchitectureSurfaceProps {
  open: boolean;
  onClose: () => void;
}

// ─── Accent system (NO blue/indigo as primary) ──────────────────────────────
// Emerald + cyan blend — distinctive canonical-architecture accent.
const ACCENT_EMERALD = "#C05A2E"; // primary — brand azure (architectural integrity)
const ACCENT_EMERALD_BRIGHT = "#34d399"; // bright highlight
const ACCENT_CYAN = "#06b6d4"; // canonical clarity
const ACCENT_CYAN_BRIGHT = "#22d3ee"; // bright highlight
const ACCENT_AMBER = "#fbbf24"; // PARTIAL / warning
const ACCENT_RED = "#f87171"; // PENDING / fail
const ACCENT_VIOLET = "#a78bfa"; // alternate (customs / spine)

// ─── Direction metadata (DOWN / SPINE / STATE / EVIDENCE / OUTPUT) ─────────────
interface DirectionMeta {
  label: string;
  color: string;
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
}

const DIRECTION_META: Record<ArchLayerDirection, DirectionMeta> = {
  down: { label: "DOWN", color: ACCENT_EMERALD, icon: ArrowDown },
  spine: { label: "SPINE", color: ACCENT_CYAN_BRIGHT, icon: Network },
  state: { label: "STATE", color: ACCENT_VIOLET, icon: Boxes },
  evidence: { label: "EVIDENCE", color: ACCENT_EMERALD_BRIGHT, icon: FileCheck },
  output: { label: "OUTPUT", color: ACCENT_CYAN, icon: ScrollText },
};

// ─── Obligation type metadata (6 types, color-coded) ─────────────────────────
const OBLIGATION_META: Record<
  ObligationType,
  { label: string; color: string; icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }> }
> = {
  COMMERCIAL: { label: "COMMERCIAL", color: "#34d399", icon: Banknote },
  DOCUMENT: { label: "DOCUMENT", color: "#22d3ee", icon: FileText },
  LOGISTICS: { label: "LOGISTICS", color: "#fbbf24", icon: Layers },
  CUSTOMS: { label: "CUSTOMS", color: "#a78bfa", icon: Globe2 },
  COMPLIANCE: { label: "COMPLIANCE", color: "#fb923c", icon: ShieldCheck },
  FINANCIAL: { label: "FINANCIAL", color: "#f472b6", icon: Scale },
};

// ─── Report status metadata ──────────────────────────────────────────────────
const REPORT_STATUS_META: Record<
  ReportStatus,
  {
    label: string;
    color: string;
    icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  }
> = {
  produced: { label: "PRODUCED", color: ACCENT_EMERALD, icon: CheckCircle2 },
  partial: { label: "PARTIAL", color: ACCENT_AMBER, icon: AlertTriangle },
  pending: { label: "PENDING", color: ACCENT_RED, icon: CircleDashed },
};

// ─── Architectural question status metadata ──────────────────────────────────
const QUESTION_STATUS_META: Record<
  QuestionStatus,
  {
    label: string;
    color: string;
    icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  }
> = {
  pass: { label: "PASS", color: ACCENT_EMERALD, icon: CheckCircle2 },
  warning: { label: "WARNING", color: ACCENT_AMBER, icon: AlertTriangle },
  fail: { label: "FAIL", color: ACCENT_RED, icon: XCircle },
};

// ─── Success condition status metadata ──────────────────────────────────────
const SUCCESS_STATUS_META: Record<
  SuccessStatus,
  { label: string; color: string; icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }> }
> = {
  verified: { label: "VERIFIED", color: ACCENT_EMERALD, icon: CheckCircle2 },
  implemented: { label: "IMPLEMENTED", color: ACCENT_EMERALD_BRIGHT, icon: CheckCircle2 },
  partial: { label: "PARTIAL", color: ACCENT_AMBER, icon: AlertTriangle },
  pending: { label: "PENDING", color: ACCENT_RED, icon: CircleDashed },
  // Amber = honest "designed, not live" — neither verified nor failing.
  designed_runtime_not_configured: { label: "Designed — runtime not configured", color: ACCENT_AMBER, icon: FileCheck },
  contained_fail_closed: { label: "Contained — fails closed", color: ACCENT_AMBER, icon: ShieldCheck },
};

// ─── Custom scrollbar styling scoped to this surface ─────────────────────────
// Injected once with a stable string so React doesn't re-render the <style>.
const CA_SCROLLBAR_CSS = `
.ca-surface-scroll::-webkit-scrollbar { width: 6px; height: 6px; }
.ca-surface-scroll::-webkit-scrollbar-track { background: transparent; }
.ca-surface-scroll::-webkit-scrollbar-thumb {
  background: rgba(16, 185, 129, 0.30);
  border-radius: 999px;
}
.ca-surface-scroll::-webkit-scrollbar-thumb:hover {
  background: rgba(34, 211, 238, 0.50);
}
.ca-surface-scroll {
  scrollbar-width: thin;
  scrollbar-color: rgba(16, 185, 129, 0.30) transparent;
}
`;

// ─── Tabs ────────────────────────────────────────────────────────────────────
const TABS = [
  { id: "arch", label: "Canonical Architecture", icon: Layers },
  { id: "hierarchy", label: "Transaction Hierarchy", icon: GitBranch },
  { id: "success", label: "Success Condition", icon: CheckCircle2 },
  { id: "evidence", label: "Engineering Evidence", icon: FileCheck },
] as const;

type TabId = (typeof TABS)[number]["id"];

// ═══════════════════════════════════════════════════════════════════════════════
// COMPONENT
// ═══════════════════════════════════════════════════════════════════════════════

export function CanonicalArchitectureSurface({
  open,
  onClose,
}: CanonicalArchitectureSurfaceProps) {
  const [activeTab, setActiveTab] = useState<TabId>("arch");

  // Lock body scroll while open.
  useEffect(() => {
    if (open) {
      const prev = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = prev;
      };
    }
  }, [open]);

  // Esc to close.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && open) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          className="fixed inset-0 z-[75] bg-[rgba(2,4,12,0.85)] backdrop-blur-2xl flex items-center justify-center p-0 sm:p-3 lg:p-6"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label="Canonical Architecture & Engineering Evidence Surface"
        >
          {/* Inject scoped scrollbar styling once */}
          <style dangerouslySetInnerHTML={{ __html: CA_SCROLLBAR_CSS }} />

          <motion.div
            initial={{ scale: 0.96, opacity: 0, y: 12 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.97, opacity: 0, y: 8 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-[1200px] max-h-[calc(100vh-0rem)] sm:max-h-[calc(100vh-1.5rem)] lg:max-h-[calc(100vh-3rem)] rounded-none sm:rounded-2xl border border-white/[0.08] bg-[#050816]/95 shadow-2xl overflow-hidden flex flex-col"
          >
            {/* Header */}
            <header
              className="flex items-center justify-between gap-3 px-4 lg:px-6 h-14 border-b border-white/[0.06] flex-shrink-0"
              style={{
                background: `linear-gradient(to right, ${ACCENT_EMERALD}18, transparent)`,
              }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0"
                  style={{
                    background: `${ACCENT_EMERALD}15`,
                    border: `1px solid ${ACCENT_EMERALD}40`,
                    boxShadow: `0 0 20px ${ACCENT_EMERALD}30`,
                  }}
                >
                  <Layers
                    className="w-4 h-4"
                    style={{ color: ACCENT_EMERALD_BRIGHT }}
                  />
                </div>
                <div className="min-w-0">
                  <h2 className="text-[14px] font-bold text-white tracking-tight">
                    Canonical Architecture &amp; Engineering Evidence
                  </h2>
                  <p className="text-[10px] font-mono text-slate-500 truncate">
                    §1.1 · §19.134 · §19.134.1 · §19.135 · §24.7 — Final Canonical Architecture · Convergence Formula · Transaction Hierarchy · Success Condition · Engineering Reports · Final Architectural Test
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-2 rounded-md text-slate-400 hover:text-white hover:bg-white/5 transition-colors flex-shrink-0"
                aria-label="Close canonical architecture surface"
              >
                <X className="w-4 h-4" />
              </button>
            </header>

            {/* Tabs */}
            <nav
              aria-label="Canonical architecture sections"
              className="flex items-center gap-1 px-3 lg:px-5 py-2 border-b border-white/[0.06] flex-shrink-0 overflow-x-auto ca-surface-scroll"
            >
              {TABS.map((t) => {
                const TIcon = t.icon;
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => setActiveTab(t.id)}
                    aria-current={active ? "page" : undefined}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[12px] font-medium whitespace-nowrap transition-all ${
                      active
                        ? "bg-white/[0.08] text-white border border-white/[0.1]"
                        : "text-slate-400 border border-transparent hover:text-white hover:bg-white/[0.04]"
                    }`}
                  >
                    <TIcon
                      className="w-3.5 h-3.5"
                      style={{ color: active ? ACCENT_EMERALD_BRIGHT : undefined }}
                    />
                    {t.label}
                  </button>
                );
              })}
            </nav>

            {/* Body */}
            <div className="flex-1 overflow-y-auto ca-surface-scroll bg-[#02040c]/40 p-4 lg:p-6">
              {activeTab === "arch" && <CanonicalArchitectureTab />}
              {activeTab === "hierarchy" && <TransactionHierarchyTab />}
              {activeTab === "success" && <SuccessConditionTab />}
              {activeTab === "evidence" && <EngineeringEvidenceTab />}
            </div>

            {/* Footer — backend references */}
            <footer className="px-4 lg:px-6 py-2.5 border-t border-white/[0.06] flex items-center justify-between gap-3 text-[10px] text-slate-500 flex-shrink-0 flex-wrap">
              <span className="font-mono">
                <span className="text-slate-600">backend:</span>{" "}
                <span className="text-slate-400">
                  src/lib/sgtx/landing/canonical-architecture.ts
                </span>{" "}
                <span className="text-slate-600">·</span>{" "}
                <span className="text-slate-400">
                  Surfaces §1.1, §19.134, §19.134.1, §19.135, §24.7 of the v18 blueprint
                </span>
              </span>
              <span className="font-mono text-slate-400">
                SGTX · CANONICAL ARCHITECTURE
              </span>
            </footer>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// TAB 1 — CANONICAL ARCHITECTURE (GAP-2-02: §19.134 + §19.134.1)
// ═══════════════════════════════════════════════════════════════════════════════

function CanonicalArchitectureTab() {
  // Pre-compute counts via reduce (no mutation during render).
  const downCount = CANONICAL_ARCH_LAYERS.reduce(
    (s, l) => s + (l.direction === "down" ? 1 : 0),
    0,
  );
  const spineCount = CANONICAL_ARCH_LAYERS.reduce(
    (s, l) => s + (l.direction === "spine" ? 1 : 0),
    0,
  );
  const stateCount = CANONICAL_ARCH_LAYERS.reduce(
    (s, l) => s + (l.direction === "state" ? 1 : 0),
    0,
  );
  const evidenceCount = CANONICAL_ARCH_LAYERS.reduce(
    (s, l) => s + (l.direction === "evidence" ? 1 : 0),
    0,
  );
  const outputCount = CANONICAL_ARCH_LAYERS.reduce(
    (s, l) => s + (l.direction === "output" ? 1 : 0),
    0,
  );

  return (
    <div className="space-y-5">
      {/* Aggregate stats strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <StatCard
          icon={Layers}
          label="Architecture layers"
          value={String(ARCH_LAYER_COUNT)}
          accent={ACCENT_EMERALD_BRIGHT}
        />
        <StatCard
          icon={Network}
          label="Direction groups"
          value="5"
          accent={ACCENT_CYAN_BRIGHT}
          sub="DOWN · SPINE · STATE · EVIDENCE · OUTPUT"
        />
        <StatCard
          icon={GitBranch}
          label="Convergence components"
          value={String(CONVERGENCE_COMPONENT_COUNT)}
          accent={ACCENT_EMERALD}
        />
        <StatCard
          icon={ScrollText}
          label="Spine clocks"
          value="5"
          accent={ACCENT_VIOLET}
          sub="Exec · Fin · Legal · Phys · Doc"
        />
      </div>

      {/* §19.134 explanation banner */}
      <div
        className="rounded-lg border p-3 flex items-start gap-3"
        style={{
          background: `${ACCENT_EMERALD}08`,
          borderColor: `${ACCENT_EMERALD}25`,
        }}
      >
        <FileText
          className="w-4 h-4 flex-shrink-0 mt-0.5"
          style={{ color: ACCENT_EMERALD_BRIGHT }}
        />
        <div className="min-w-0">
          <p className="text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1">
            Per §19.134 — Final Canonical SGTX Architecture
          </p>
          <p className="text-[12px] text-slate-300 leading-relaxed">
            The architecture is one unified whole. Corrections, extensions, and
            domain models are parts of a single architecture, not independent
            feature patches. No subsystem introduces a second state
            architecture; no adapter redefines USTN or Section 19 semantics;
            no confidence score becomes authoritative evidence; no payment
            state becomes settlement truth; no settlement becomes closure; and
            no witness signature becomes trade-party status.
          </p>
        </div>
      </div>

      {/* Direction legend */}
      <div className="flex flex-wrap gap-2 items-center text-[10px] font-mono text-slate-400">
        <span className="text-slate-600 uppercase tracking-wider mr-1">
          directions:
        </span>
        <DirectionChip dir="down" count={downCount} />
        <DirectionChip dir="spine" count={spineCount} />
        <DirectionChip dir="state" count={stateCount} />
        <DirectionChip dir="evidence" count={evidenceCount} />
        <DirectionChip dir="output" count={outputCount} />
      </div>

      {/* 13-layer vertical flow diagram */}
      <div className="rounded-lg border border-white/[0.08] bg-white/[0.015] p-3 lg:p-4">
        <div className="space-y-2">
          {CANONICAL_ARCH_LAYERS.map((layer, idx) => (
            <div key={layer.id}>
              <ArchLayerCard layer={layer} />
              {idx < CANONICAL_ARCH_LAYERS.length - 1 && (
                <div className="flex justify-center my-1">
                  <ArrowDown
                    className="w-3 h-3"
                    style={{ color: `${ACCENT_EMERALD}50` }}
                  />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* §19.134.1 Convergence Formula */}
      <div>
        <div className="flex items-center gap-2 mb-3">
          <Workflow
            className="w-4 h-4"
            style={{ color: ACCENT_CYAN_BRIGHT }}
          />
          <h3 className="text-[13px] font-bold text-white">
            §19.134.1 — Canonical Convergence Formula
          </h3>
          <span className="text-[10px] font-mono text-slate-500">
            {CONVERGENCE_COMPONENT_COUNT} components + earned closure
          </span>
        </div>
        <p className="text-[11px] text-slate-400 mb-3 leading-relaxed">
          Every subsystem, adapter, and portal is a projection of exactly this
          composition and never a competing variant.
        </p>

        {/* Chevron list of 13 components */}
        <div className="flex flex-wrap items-stretch gap-1">
          {CONVERGENCE_FORMULA.map((c, idx) => (
            <ConvergenceChevron key={c.id} component={c} isLast={idx === CONVERGENCE_FORMULA.length - 1} />
          ))}
          {/* Earned closure final chip */}
          <div
            className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[10px] font-mono font-bold uppercase tracking-wider border"
            style={{
              background: `${ACCENT_EMERALD}12`,
              color: ACCENT_EMERALD_BRIGHT,
              borderColor: `${ACCENT_EMERALD}40`,
            }}
            title={EARNED_CLOSURE_REF}
          >
            <CheckCircle2 className="w-3 h-3" />
            Earned Closure
          </div>
        </div>

        {/* Implementation references table */}
        <div className="mt-4 rounded-lg border border-white/[0.06] overflow-hidden">
          <div className="grid grid-cols-12 gap-2 px-3 py-2 text-[9px] font-mono uppercase tracking-wider text-slate-500 bg-white/[0.03] border-b border-white/[0.06]">
            <div className="col-span-1">#</div>
            <div className="col-span-3">Component</div>
            <div className="col-span-8">Implementation reference</div>
          </div>
          <div className="max-h-64 overflow-y-auto ca-surface-scroll">
            {CONVERGENCE_FORMULA.map((c) => (
              <div
                key={c.id}
                className="grid grid-cols-12 gap-2 px-3 py-2 text-[11px] border-b border-white/[0.04] last:border-b-0 hover:bg-white/[0.02]"
              >
                <div
                  className="col-span-1 font-mono font-bold"
                  style={{ color: ACCENT_EMERALD_BRIGHT }}
                >
                  {String(c.id).padStart(2, "0")}
                </div>
                <div className="col-span-3 font-mono text-white truncate">
                  {c.name}
                </div>
                <div className="col-span-8 font-mono text-slate-400 truncate" title={c.implementationRef}>
                  {c.implementationRef}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function ArchLayerCard({ layer }: { layer: ArchLayer }) {
  const meta = DIRECTION_META[layer.direction];
  const DIcon = meta.icon;

  return (
    <div
      className="rounded-lg border p-3 transition-colors"
      style={{
        borderColor: `${meta.color}30`,
        background: `${meta.color}06`,
      }}
    >
      <div className="flex items-start gap-3">
        {/* Layer number circle */}
        <div
          className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 font-mono font-bold text-[12px]"
          style={{
            background: `${meta.color}15`,
            border: `1px solid ${meta.color}40`,
            color: meta.color,
          }}
        >
          {String(layer.id).padStart(2, "0")}
        </div>

        <div className="flex-1 min-w-0">
          {/* Title row */}
          <div className="flex items-center justify-between gap-2 flex-wrap mb-1">
            <h3
              className="text-[13px] font-bold tracking-tight"
              style={{ color: meta.color }}
            >
              {layer.name}
            </h3>
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[9px] font-mono font-bold uppercase tracking-wider"
              style={{
                background: `${meta.color}15`,
                color: meta.color,
                border: `1px solid ${meta.color}30`,
              }}
            >
              <DIcon className="w-2.5 h-2.5" />
              {meta.label}
            </span>
          </div>

          {/* Role / sub-components */}
          <div className="text-[10px] font-mono text-slate-400 mb-1.5 uppercase tracking-wider">
            {layer.role}
          </div>

          {/* Description */}
          <p className="text-[12px] text-slate-300 leading-relaxed mb-2">
            {layer.description}
          </p>

          {/* Components chips */}
          {layer.components && layer.components.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {layer.components.map((c, i) => (
                <span
                  key={i}
                  className="text-[9px] font-mono px-1.5 py-0.5 rounded border text-slate-400"
                  style={{ borderColor: `${meta.color}25`, background: `${meta.color}05` }}
                >
                  {c}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function DirectionChip({
  dir,
  count,
}: {
  dir: ArchLayerDirection;
  count: number;
}) {
  const meta = DIRECTION_META[dir];
  const DIcon = meta.icon;
  return (
    <span
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded border"
      style={{
        borderColor: `${meta.color}30`,
        background: `${meta.color}08`,
      }}
    >
      <DIcon className="w-2.5 h-2.5" style={{ color: meta.color }} />
      <span style={{ color: meta.color }}>{meta.label}</span>
      <span className="text-slate-500 ml-0.5">{count}</span>
    </span>
  );
}

function ConvergenceChevron({
  component,
  isLast,
}: {
  component: ConvergenceComponent;
  isLast: boolean;
}) {
  return (
    <div className="inline-flex items-stretch">
      <div
        className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[10px] font-mono font-bold uppercase tracking-wider border"
        style={{
          background: `${ACCENT_CYAN}10`,
          color: ACCENT_CYAN_BRIGHT,
          borderColor: `${ACCENT_CYAN}35`,
        }}
        title={component.description}
      >
        <span className="text-slate-500">{String(component.id).padStart(2, "0")}</span>
        {component.name}
      </div>
      {!isLast && (
        <span
          className="inline-flex items-center text-slate-600 font-mono text-[10px] px-1"
          aria-hidden
        >
          +
        </span>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// TAB 2 — TRANSACTION HIERARCHY (GAP-2-03: §19.135)
// ═══════════════════════════════════════════════════════════════════════════════

function TransactionHierarchyTab() {
  // Pre-compute lookups via reduce (no mutation during render).
  const nodeMap = useMemo(() => {
    const m = new Map<string, HierarchyNode>();
    TRANSACTION_HIERARCHY.forEach((n) => m.set(n.id, n));
    return m;
  }, []);

  // Children of a node — pre-computed lookup.
  const childrenByParent = useMemo(() => {
    const map = new Map<string, HierarchyNode[]>();
    TRANSACTION_HIERARCHY.forEach((n) => {
      if (n.parent) {
        const arr = map.get(n.parent) || [];
        arr.push(n);
        map.set(n.parent, arr);
      }
    });
    return map;
  }, []);

  // Find root (TRADE).
  const root = useMemo(
    () => TRANSACTION_HIERARCHY.find((n) => n.level === 0),
    [],
  );

  if (!root) return null;

  return (
    <div className="space-y-5">
      {/* Aggregate stats strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <StatCard
          icon={GitBranch}
          label="Hierarchy nodes"
          value={String(HIERARCHY_NODE_COUNT)}
          accent={ACCENT_EMERALD_BRIGHT}
        />
        <StatCard
          icon={Layers}
          label="Obligation types"
          value={String(OBLIGATION_TYPE_COUNT)}
          accent={ACCENT_CYAN_BRIGHT}
        />
        <StatCard
          icon={Boxes}
          label="Event classes"
          value={String(CORRELATED_EVENT_CLASSES.length)}
          accent={ACCENT_VIOLET}
        />
        <StatCard
          icon={Workflow}
          label="Tree depth"
          value="5 levels"
          accent={ACCENT_EMERALD}
          sub="TRADE → CONTRACT → OBLIG → INSTR → LEG"
        />
      </div>

      {/* §19.135 explanation banner */}
      <div
        className="rounded-lg border p-3 flex items-start gap-3"
        style={{
          background: `${ACCENT_CYAN}08`,
          borderColor: `${ACCENT_CYAN}25`,
        }}
      >
        <FileText
          className="w-4 h-4 flex-shrink-0 mt-0.5"
          style={{ color: ACCENT_CYAN_BRIGHT }}
        />
        <div className="min-w-0">
          <p className="text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1">
            Per §19.135 — Canonical Transaction Hierarchy
          </p>
          <p className="text-[12px] text-slate-300 leading-relaxed">
            Everything remains correlated through USTN and event lineage. A
            TRADE fans into a CONTRACT, which fans into an OBLIGATION GRAPH of
            six obligation types. The FINANCIAL OBLIGATION produces 1..n
            SETTLEMENT INSTRUCTIONS, each producing SETTLEMENT LEGS. Nine
            correlated event classes hang directly off TRADE — never off the
            contract, never off the obligation.
          </p>
        </div>
      </div>

      {/* Obligation type legend */}
      <div className="flex flex-wrap gap-2 items-center text-[10px] font-mono text-slate-400">
        <span className="text-slate-600 uppercase tracking-wider mr-1">
          obligation types:
        </span>
        {OBLIGATION_TYPES.map((o) => {
          const meta = OBLIGATION_META[o.type];
          const OIcon = meta.icon;
          return (
            <span
              key={o.type}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded border"
              style={{
                borderColor: `${meta.color}30`,
                background: `${meta.color}08`,
              }}
              title={o.description}
            >
              <OIcon className="w-2.5 h-2.5" style={{ color: meta.color }} />
              <span style={{ color: meta.color }}>{meta.label}</span>
            </span>
          );
        })}
      </div>

      {/* Tree visualization + sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Tree (left, 2/3 width) */}
        <div className="lg:col-span-2 rounded-lg border border-white/[0.08] bg-white/[0.015] p-3 lg:p-4 overflow-x-auto ca-surface-scroll">
          <div className="min-w-[520px] space-y-1">
            <HierarchyNodeRow node={root} level={0} isRoot />
            {/* Render children of root recursively */}
            {renderChildren(root.id, 1, childrenByParent, nodeMap)}
          </div>
        </div>

        {/* Sidebar: 9 correlated event classes (right, 1/3 width) */}
        <div className="rounded-lg border border-white/[0.08] bg-white/[0.015] p-3 lg:p-4">
          <div className="flex items-center gap-2 mb-3">
            <Boxes
              className="w-4 h-4"
              style={{ color: ACCENT_VIOLET }}
            />
            <h3 className="text-[13px] font-bold text-white">
              9 Correlated Event Classes
            </h3>
          </div>
          <p className="text-[10px] text-slate-500 mb-3 leading-relaxed">
            All hang directly off TRADE — correlated through USTN and event
            lineage. Each has its own clock on the spine.
          </p>
          <div className="space-y-1.5">
            {CORRELATED_EVENT_CLASSES.map((c, idx) => (
              <div
                key={c.id}
                className="rounded border px-2 py-1.5 flex items-start gap-2"
                style={{
                  borderColor: `${ACCENT_VIOLET}20`,
                  background: `${ACCENT_VIOLET}05`,
                }}
              >
                <span
                  className="text-[9px] font-mono font-bold flex-shrink-0 mt-0.5"
                  style={{ color: ACCENT_VIOLET }}
                >
                  {String(idx + 1).padStart(2, "0")}
                </span>
                <div className="min-w-0">
                  <div className="text-[11px] font-mono font-bold text-white">
                    {c.label}
                  </div>
                  <div className="text-[9px] text-slate-500 leading-relaxed">
                    {c.description}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// Recursive child renderer for the hierarchy tree. Returns a flat array of
// rows; depth is encoded via the `level` prop for indentation.
function renderChildren(
  parentId: string,
  level: number,
  childrenByParent: Map<string, HierarchyNode[]>,
  nodeMap: Map<string, HierarchyNode>,
): React.ReactNode[] {
  const children = childrenByParent.get(parentId) || [];
  const rows: React.ReactNode[] = [];
  children.forEach((child) => {
    rows.push(
      <HierarchyNodeRow
        key={child.id}
        node={child}
        level={level}
      />,
    );
    // Recurse into grandchildren.
    const grandRows = renderChildren(child.id, level + 1, childrenByParent, nodeMap);
    rows.push(...grandRows);
  });
  return rows;
}

function HierarchyNodeRow({
  node,
  level,
  isRoot = false,
}: {
  node: HierarchyNode;
  level: number;
  isRoot?: boolean;
}) {
  // Resolve obligation type metadata if present.
  const oblMeta = node.obligationType ? OBLIGATION_META[node.obligationType] : null;
  // Resolve parent for non-root nodes (for the connector label).
  const indentPx = level * 24;

  // Pick accent: root = emerald, obligation leaves = their type color, others = slate.
  const accent = isRoot
    ? ACCENT_EMERALD
    : oblMeta
      ? oblMeta.color
      : "#94a3b8";

  return (
    <div
      className="rounded border px-2.5 py-1.5"
      style={{
        marginLeft: `${indentPx}px`,
        borderColor: `${accent}30`,
        background: `${accent}06`,
      }}
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          {/* Tree connector glyphs */}
          {level > 0 && (
            <span
              className="font-mono text-[12px] flex-shrink-0"
              style={{ color: `${accent}60` }}
              aria-hidden
            >
              {level === 1 ? "└→" : level === 2 ? "└→" : level === 3 ? "├→" : "└→"}
            </span>
          )}
          <span
            className="text-[11px] font-mono font-bold tracking-tight"
            style={{ color: accent }}
          >
            {node.label}
          </span>
          {oblMeta && (
            <span
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[8px] font-mono font-bold uppercase tracking-wider border"
              style={{
                background: `${oblMeta.color}15`,
                color: oblMeta.color,
                borderColor: `${oblMeta.color}30`,
              }}
            >
              {oblMeta.label}
            </span>
          )}
        </div>
        <span
          className="text-[9px] font-mono uppercase tracking-wider flex-shrink-0"
          style={{ color: `${accent}90` }}
        >
          L{node.level}
        </span>
      </div>
      <p className="text-[10px] text-slate-400 leading-relaxed mt-0.5 pl-5">
        {node.description}
      </p>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// TAB 3 — SUCCESS CONDITION (GAP-2-04: §1.1)
// ═══════════════════════════════════════════════════════════════════════════════

function SuccessConditionTab() {
  return (
    <div className="space-y-5">
      {/* Aggregate stats strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <StatCard
          icon={ListChecks}
          label="Equality terms"
          value={String(SUCCESS_TERM_COUNT)}
          accent={ACCENT_EMERALD_BRIGHT}
        />
        <StatCard
          icon={CheckCircle2}
          label="Implemented"
          value={String(SUCCESS_STATUS_COUNTS.implemented)}
          accent={ACCENT_EMERALD}
        />
        <StatCard
          icon={AlertTriangle}
          label="Partial"
          value={String(SUCCESS_STATUS_COUNTS.partial)}
          accent={ACCENT_AMBER}
        />
        <StatCard
          icon={CircleDashed}
          label="Pending"
          value={String(SUCCESS_STATUS_COUNTS.pending)}
          accent={ACCENT_RED}
        />
      </div>

      {/* §1.1 explanation banner */}
      <div
        className="rounded-lg border p-3 flex items-start gap-3"
        style={{
          background: `${ACCENT_EMERALD}08`,
          borderColor: `${ACCENT_EMERALD}25`,
        }}
      >
        <Scale
          className="w-4 h-4 flex-shrink-0 mt-0.5"
          style={{ color: ACCENT_EMERALD_BRIGHT }}
        />
        <div className="min-w-0">
          <p className="text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1">
            Per §1.1 — Success Condition
          </p>
          <p className="text-[12px] text-slate-300 leading-relaxed">
            {SUCCESS_CONDITION_STATEMENT}
          </p>
        </div>
      </div>

      {/* 10-term equality chevron flow */}
      <div>
        <div className="flex items-center gap-2 mb-3">
          <Workflow
            className="w-4 h-4"
            style={{ color: ACCENT_CYAN_BRIGHT }}
          />
          <h3 className="text-[13px] font-bold text-white">
            10-Term Equality Chain
          </h3>
          <span className="text-[10px] font-mono text-slate-500">
            all terms must equal one another — demonstrably tested
          </span>
        </div>

        <div className="space-y-2">
          {SUCCESS_CONDITION_TERMS.map((term, idx) => (
            <div key={term.term}>
              <SuccessTermCard term={term} index={idx} />
              {idx < SUCCESS_CONDITION_TERMS.length - 1 && (
                <div className="flex justify-center my-1">
                  <span
                    className="font-mono font-bold text-[16px]"
                    style={{ color: `${ACCENT_EMERALD}80` }}
                    aria-label="equals"
                  >
                    =
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Canonical formula text */}
      <div
        className="rounded-lg border p-4"
        style={{
          background: `${ACCENT_CYAN}06`,
          borderColor: `${ACCENT_CYAN}25`,
        }}
      >
        <div className="flex items-center gap-2 mb-2">
          <FileText
            className="w-4 h-4"
            style={{ color: ACCENT_CYAN_BRIGHT }}
          />
          <h3 className="text-[12px] font-bold text-white uppercase tracking-wider">
            Canonical Formula (§1.1 verbatim)
          </h3>
        </div>
        <pre
          className="text-[11px] font-mono text-slate-300 whitespace-pre-wrap leading-relaxed"
          style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}
        >
          {SUCCESS_CONDITION_FORMULA}
        </pre>
      </div>

      {/* Closing directive */}
      <div
        className="rounded-lg border p-3 flex items-start gap-3"
        style={{
          background: `${ACCENT_AMBER}08`,
          borderColor: `${ACCENT_AMBER}25`,
        }}
      >
        <AlertTriangle
          className="w-4 h-4 flex-shrink-0 mt-0.5"
          style={{ color: ACCENT_AMBER }}
        />
        <div className="min-w-0">
          <p className="text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1">
            Validation gates
          </p>
          <p className="text-[12px] text-slate-300 leading-relaxed">
            A transaction must never be reported as production-complete merely
            because individual service tests pass; completion requires the
            end-to-end semantic validation defined in §24.4.13. The mandatory
            validation gates that prove this equality are defined in §24.4.11
            through §24.4.13 and §24.7.
          </p>
        </div>
      </div>
    </div>
  );
}

function SuccessTermCard({
  term,
  index,
}: {
  term: (typeof SUCCESS_CONDITION_TERMS)[number];
  index: number;
}) {
  const meta = SUCCESS_STATUS_META[term.status];
  const SIcon = meta.icon;

  return (
    <div
      className="rounded-lg border p-3 transition-colors"
      style={{
        borderColor: `${meta.color}30`,
        background: `${meta.color}06`,
      }}
    >
      <div className="flex items-start gap-3">
        {/* Term number chevron */}
        <div
          className="w-9 h-9 rounded-md flex items-center justify-center flex-shrink-0 font-mono font-bold text-[12px]"
          style={{
            background: `${meta.color}15`,
            border: `1px solid ${meta.color}40`,
            color: meta.color,
          }}
        >
          {String(index + 1).padStart(2, "0")}
        </div>

        <div className="flex-1 min-w-0">
          {/* Term name + status badge */}
          <div className="flex items-center justify-between gap-2 flex-wrap mb-1">
            <h3 className="text-[14px] font-bold text-white tracking-tight">
              {term.term}
            </h3>
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[9px] font-mono font-bold uppercase tracking-wider"
              style={{
                background: `${meta.color}15`,
                color: meta.color,
                border: `1px solid ${meta.color}30`,
              }}
            >
              <SIcon className="w-2.5 h-2.5" />
              {meta.label}
            </span>
          </div>

          {/* Description */}
          <p className="text-[12px] text-slate-400 leading-relaxed mb-2">
            {term.description}
          </p>

          {/* Evidence */}
          <div className="flex items-center gap-2 pt-1 border-t border-white/[0.05]">
            <Eye
              className="w-3 h-3 flex-shrink-0"
              style={{ color: ACCENT_EMERALD_BRIGHT }}
            />
            <span className="text-[9px] font-mono uppercase tracking-wider text-slate-600">
              evidence:
            </span>
            <span
              className="text-[10px] font-mono text-slate-300 truncate"
              title={term.evidence}
            >
              {term.evidence}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// TAB 4 — ENGINEERING EVIDENCE (GAP-2-01: §24.7)
// ═══════════════════════════════════════════════════════════════════════════════

function EngineeringEvidenceTab() {
  return (
    <div className="space-y-6">
      {/* Aggregate stats strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <StatCard
          icon={FileCheck}
          label="Engineering reports"
          value={`${ENGINEERING_REPORT_COUNT} (A-M)`}
          accent={ACCENT_EMERALD_BRIGHT}
        />
        <StatCard
          icon={CheckCircle2}
          label="Produced"
          value={String(REPORT_STATUS_COUNTS.produced)}
          accent={ACCENT_EMERALD}
        />
        <StatCard
          icon={AlertTriangle}
          label="Partial"
          value={String(REPORT_STATUS_COUNTS.partial)}
          accent={ACCENT_AMBER}
        />
        <StatCard
          icon={CircleDashed}
          label="Pending"
          value={String(REPORT_STATUS_COUNTS.pending)}
          accent={ACCENT_RED}
        />
      </div>

      {/* Sub-section A: 13 Engineering Reports (3-col grid) */}
      <div>
        <div className="flex items-center gap-2 mb-3">
          <FileText
            className="w-4 h-4"
            style={{ color: ACCENT_EMERALD_BRIGHT }}
          />
          <h3 className="text-[13px] font-bold text-white">
            Sub-section A — 13 Engineering Reports (A-M)
          </h3>
          <span className="text-[10px] font-mono text-slate-500">§24.7</span>
        </div>
        <p className="text-[11px] text-slate-400 mb-3 leading-relaxed">
          Every engineering engagement produces a complete evidence package.
          Reports are produced as evidence, not as restatements of intent:
          each report cites implementing files, schemas, and tests.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {ENGINEERING_REPORTS.map((r) => (
            <ReportCard key={r.id} report={r} />
          ))}
        </div>
      </div>

      {/* Sub-section B: Final Architectural Test (13 questions) */}
      <div>
        <div className="flex items-center gap-2 mb-3">
          <ListChecks
            className="w-4 h-4"
            style={{ color: ACCENT_CYAN_BRIGHT }}
          />
          <h3 className="text-[13px] font-bold text-white">
            Sub-section B — Final Architectural Test (13 yes/no questions)
          </h3>
          <span className="text-[10px] font-mono text-slate-500">§24.7</span>
        </div>
        <p className="text-[11px] text-slate-400 mb-3 leading-relaxed">
          Before declaring any engagement complete, the following questions are
          answered with actual code and schema evidence.
        </p>

        {/* Question status mini-strip */}
        <div className="grid grid-cols-3 gap-2 mb-3">
          <div
            className="rounded border px-2.5 py-1.5 flex items-center justify-between"
            style={{
              borderColor: `${ACCENT_EMERALD}25`,
              background: `${ACCENT_EMERALD}06`,
            }}
          >
            <span className="text-[9px] font-mono uppercase tracking-wider text-slate-500">
              Pass
            </span>
            <span
              className="text-[14px] font-mono font-bold"
              style={{ color: ACCENT_EMERALD }}
            >
              {QUESTION_STATUS_COUNTS.pass}/{ARCHITECTURAL_QUESTION_COUNT}
            </span>
          </div>
          <div
            className="rounded border px-2.5 py-1.5 flex items-center justify-between"
            style={{
              borderColor: `${ACCENT_AMBER}25`,
              background: `${ACCENT_AMBER}06`,
            }}
          >
            <span className="text-[9px] font-mono uppercase tracking-wider text-slate-500">
              Warning
            </span>
            <span
              className="text-[14px] font-mono font-bold"
              style={{ color: ACCENT_AMBER }}
            >
              {QUESTION_STATUS_COUNTS.warning}/{ARCHITECTURAL_QUESTION_COUNT}
            </span>
          </div>
          <div
            className="rounded border px-2.5 py-1.5 flex items-center justify-between"
            style={{
              borderColor: `${ACCENT_RED}25`,
              background: `${ACCENT_RED}06`,
            }}
          >
            <span className="text-[9px] font-mono uppercase tracking-wider text-slate-500">
              Fail
            </span>
            <span
              className="text-[14px] font-mono font-bold"
              style={{ color: ACCENT_RED }}
            >
              {QUESTION_STATUS_COUNTS.fail}/{ARCHITECTURAL_QUESTION_COUNT}
            </span>
          </div>
        </div>

        {/* Question cards */}
        <div className="space-y-2 max-h-[480px] overflow-y-auto ca-surface-scroll pr-1">
          {ARCHITECTURAL_TEST_QUESTIONS.map((q) => (
            <QuestionCard key={q.id} question={q} />
          ))}
        </div>
      </div>

      {/* Footer banner */}
      <div
        className="rounded-lg border p-3 flex items-start gap-3"
        style={{
          background: `${ACCENT_EMERALD}08`,
          borderColor: `${ACCENT_EMERALD}30`,
        }}
      >
        <ShieldCheck
          className="w-4 h-4 flex-shrink-0 mt-0.5"
          style={{ color: ACCENT_EMERALD_BRIGHT }}
        />
        <div className="min-w-0">
          <p className="text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1">
            Per §24.7
          </p>
          <p className="text-[12px] text-slate-300 leading-relaxed">
            <span className="font-semibold" style={{ color: ACCENT_EMERALD_BRIGHT }}>
              {ARCHITECTURAL_TEST_DIRECTIVE}
            </span>{" "}
            All {ARCHITECTURAL_QUESTION_COUNT} questions answered with code
            evidence above.
          </p>
        </div>
      </div>
    </div>
  );
}

function ReportCard({ report }: { report: EngineeringReport }) {
  const meta = REPORT_STATUS_META[report.status];
  const SIcon = meta.icon;

  return (
    <div
      className="rounded-lg border p-3 transition-colors flex flex-col"
      style={{
        borderColor: `${meta.color}30`,
        background: `${meta.color}06`,
      }}
    >
      {/* Header: ID badge + name + status */}
      <div className="flex items-start justify-between gap-2 mb-2">
        <div
          className="w-10 h-10 rounded-md flex items-center justify-center flex-shrink-0 font-mono font-bold text-[16px]"
          style={{
            background: `${meta.color}15`,
            border: `1px solid ${meta.color}40`,
            color: meta.color,
          }}
        >
          {report.id}
        </div>
        <span
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[9px] font-mono font-bold uppercase tracking-wider"
          style={{
            background: `${meta.color}15`,
            color: meta.color,
            border: `1px solid ${meta.color}30`,
          }}
        >
          <SIcon className="w-2.5 h-2.5" />
          {meta.label}
        </span>
      </div>

      {/* Name */}
      <h3 className="text-[12px] font-bold text-white leading-tight mb-1">
        {report.name}
      </h3>

      {/* Spec ref */}
      <div className="text-[9px] font-mono uppercase tracking-wider text-slate-500 mb-2">
        {report.specRef}
      </div>

      {/* Purpose */}
      <p className="text-[11px] text-slate-400 leading-relaxed mb-2 flex-1">
        {report.purpose}
      </p>

      {/* Evidence */}
      <div className="mt-auto space-y-1.5">
        <div className="text-[9px] font-mono uppercase tracking-wider text-slate-600">
          evidence
        </div>
        <div className="space-y-0.5">
          {report.evidence.map((e, i) => (
            <div
              key={i}
              className="text-[10px] font-mono text-slate-400 truncate"
              title={e}
            >
              <ArrowRight
                className="w-2.5 h-2.5 inline-block mr-1 flex-shrink-0"
                style={{ color: `${meta.color}80` }}
              />
              {e}
            </div>
          ))}
        </div>

        {/* Key findings (only for PRODUCED) */}
        {report.keyFindings && report.keyFindings.length > 0 && (
          <div className="pt-2 mt-2 border-t border-white/[0.06] space-y-1">
            <div className="text-[9px] font-mono uppercase tracking-wider text-slate-600">
              key findings
            </div>
            {report.keyFindings.map((k, i) => (
              <div
                key={i}
                className="text-[10px] text-slate-300 leading-relaxed flex gap-1.5"
              >
                <CheckCircle2
                  className="w-2.5 h-2.5 flex-shrink-0 mt-0.5"
                  style={{ color: meta.color }}
                />
                <span>{k}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function QuestionCard({ question }: { question: ArchitecturalQuestion }) {
  const meta = QUESTION_STATUS_META[question.status];
  const SIcon = meta.icon;

  return (
    <div
      className="rounded-lg border p-3 transition-colors"
      style={{
        borderColor: `${meta.color}30`,
        background: `${meta.color}05`,
      }}
    >
      <div className="flex items-start gap-3">
        {/* Question number */}
        <div
          className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 font-mono font-bold text-[12px]"
          style={{
            background: `${meta.color}15`,
            border: `1px solid ${meta.color}40`,
            color: meta.color,
          }}
        >
          {String(question.id).padStart(2, "0")}
        </div>

        <div className="flex-1 min-w-0">
          {/* Question + status */}
          <div className="flex items-start justify-between gap-2 flex-wrap mb-2">
            <h3 className="text-[12px] text-slate-200 leading-relaxed flex-1">
              {question.question}
            </h3>
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[9px] font-mono font-bold uppercase tracking-wider flex-shrink-0"
              style={{
                background: `${meta.color}15`,
                color: meta.color,
                border: `1px solid ${meta.color}30`,
              }}
            >
              <SIcon className="w-2.5 h-2.5" />
              {meta.label}
            </span>
          </div>

          {/* Required + actual answer grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-2">
            <AnswerCell
              label="Required"
              answer={question.requiredAnswer}
              accent="#94a3b8"
            />
            <AnswerCell
              label="Actual"
              answer={question.actualAnswer}
              accent={meta.color}
            />
            <div
              className="col-span-2 sm:col-span-1 rounded border px-2 py-1 flex items-center gap-2"
              style={{
                borderColor: `${meta.color}20`,
                background: `${meta.color}05`,
              }}
            >
              <span className="text-[9px] font-mono uppercase tracking-wider text-slate-600 flex-shrink-0">
                Status
              </span>
              <span
                className="text-[10px] font-mono font-bold"
                style={{ color: meta.color }}
              >
                {meta.label}
              </span>
            </div>
          </div>

          {/* Evidence */}
          <div className="flex items-center gap-2 pt-1.5 border-t border-white/[0.05]">
            <Eye
              className="w-3 h-3 flex-shrink-0"
              style={{ color: ACCENT_EMERALD_BRIGHT }}
            />
            <span className="text-[9px] font-mono uppercase tracking-wider text-slate-600 flex-shrink-0">
              evidence:
            </span>
            <span
              className="text-[10px] font-mono text-slate-300 truncate"
              title={question.evidence}
            >
              {question.evidence}
            </span>
          </div>

          {/* Optional notes */}
          {question.notes && (
            <p className="text-[10px] text-slate-500 leading-relaxed mt-1.5 pl-5 italic">
              {question.notes}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function AnswerCell({
  label,
  answer,
  accent,
}: {
  label: string;
  answer: "yes" | "no" | "n/a";
  accent: string;
}) {
  return (
    <div
      className="rounded border px-2 py-1 flex items-center gap-2"
      style={{
        borderColor: `${accent}20`,
        background: `${accent}05`,
      }}
    >
      <span className="text-[9px] font-mono uppercase tracking-wider text-slate-600 flex-shrink-0">
        {label}
      </span>
      <span
        className="text-[10px] font-mono font-bold uppercase"
        style={{ color: accent }}
      >
        {answer}
      </span>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// Small presentational helpers
// ═══════════════════════════════════════════════════════════════════════════════

interface StatCardProps {
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  label: string;
  value: string;
  accent: string;
  sub?: string;
}

function StatCard({ icon: Icon, label, value, accent, sub }: StatCardProps) {
  return (
    <div
      className="rounded-lg border bg-white/[0.02] p-3 flex items-center gap-2.5"
      style={{
        borderColor: `${accent}25`,
        background: `${accent}08`,
      }}
    >
      <div
        className="w-8 h-8 rounded-md flex items-center justify-center flex-shrink-0"
        style={{
          background: `${accent}15`,
          border: `1px solid ${accent}30`,
        }}
      >
        <Icon className="w-4 h-4" style={{ color: accent }} />
      </div>
      <div className="min-w-0">
        <div className="text-[9px] font-mono uppercase tracking-wider text-slate-500 truncate">
          {label}
        </div>
        <div
          className="text-[13px] font-mono font-bold truncate"
          style={{ color: accent }}
        >
          {value}
        </div>
        {sub && (
          <div className="text-[9px] font-mono text-slate-600 truncate mt-0.5">
            {sub}
          </div>
        )}
      </div>
    </div>
  );
}
