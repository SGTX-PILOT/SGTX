"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — PROVIDER NETWORK POC CONSOLE (v21.4 TPIF CINEMATIC SURFACE)
// ═══════════════════════════════════════════════════════════════════════════════
// The proof-of-concept surface for the Technology Provider Integration
// Framework. Four tabs:
//
//   1. EXECUTIVE AUDIT — live COO/CTO/PM full platform audit (12 portals,
//      workflow chain, database, engines, providers, findings).
//   2. PROVIDER REGISTRY — the 16-provider registry with categories,
//      jurisdictions, legal bases and integration contracts.
//   3. ORCHESTRATION STUDIO — pick one of 7 scenarios (or build a custom
//      corridor), generate the jurisdiction-driven plan, then RUN the
//      end-to-end POC with an animated provider-call timeline and artifacts.
//   4. COVERAGE MATRIX — jurisdiction × category provider coverage grid.
//
// Mirrors the other cinematic surfaces (air-freight, roro, multimodal,
// reverse-trade, canonical): fixed inset, backdrop blur, scale-in, body
// scroll lock, Esc to close, dark cinematic aesthetic.
//
// Accent: CYAN + VIOLET blend (#22d3ee cyan, #a78bfa violet) — the network
// orchestration accent. NO blue (#3b82f6) or indigo as the primary accent.
//
// Backend: GET /api/v1/audit/full · GET /api/v1/tech-providers ·
//          POST /api/v1/tech-providers/orchestrate ·
//          POST /api/v1/tech-providers/poc · GET /api/v1/tech-providers/poc/runs
// ═══════════════════════════════════════════════════════════════════════════════

import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Network, X, ClipboardCheck, LayoutGrid, Workflow, Grid3x3,
  RefreshCw, Play, ChevronRight, ShieldCheck, FileCheck2, FlaskConical,
  Microscope, Truck, Radar, BadgeCheck, AlertTriangle, CheckCircle2,
  Clock, Landmark, Globe2, ArrowRight, Sparkles, Copy, Check,
  Loader2, Ban, Fingerprint,
} from "lucide-react";

// ─── Props ──────────────────────────────────────────────────────────────────

export interface ProviderNetworkSurfaceProps {
  open: boolean;
  onClose: () => void;
}

// ─── Accent system (NO blue/indigo as primary) ──────────────────────────────

const ACCENT_CYAN = "#22d3ee";
const ACCENT_VIOLET = "#a78bfa";
const ACCENT_EMERALD = "#34d399";
const ACCENT_AMBER = "#fbbf24";
const ACCENT_RED = "#f87171";

interface CategoryMeta {
  label: string;
  /** Compact header text for the narrow jurisdiction coverage table columns. */
  shortLabel: string;
  color: string;
  icon: typeof FileCheck2;
}

const CATEGORY_META: Record<string, CategoryMeta> = {
  EBL: { label: "eBL & Transferable Documents", shortLabel: "eBL / Docs", color: "#22d3ee", icon: FileCheck2 },
  INSPECTION: { label: "Inspection & Conformity", shortLabel: "Inspection", color: "#fbbf24", icon: Microscope },
  LAB: { label: "Laboratory Testing", shortLabel: "Lab Testing", color: "#34d399", icon: FlaskConical },
  TRUCKING: { label: "Trucking & Land Transport", shortLabel: "Trucking", color: "#fb7185", icon: Truck },
  TRACKING: { label: "Tracking & Visibility", shortLabel: "Tracking", color: "#a78bfa", icon: Radar },
};

const MODE_LABEL: Record<string, string> = {
  SEA_FCL: "Sea FCL",
  SEA_LCL: "Sea LCL",
  AIR: "Air",
  LAND: "Land / Road",
  RAIL: "Rail",
  MULTIMODAL: "Multimodal",
};

// ─── Types (API shapes, client-side loose) ───────────────────────────────────

interface AuditReport {
  generatedAt: string;
  version: string;
  executive: { overall: string; headline: string; kpis: { label: string; value: string; hint?: string }[] };
  portals: { expected: number; found: number; rag: string; entries: any[] };
  workflow: { rag: string; steps: number; gates: string[]; chainIntact: boolean; checks: any[]; optionalSteps: string[] };
  database: any;
  engines: any;
  providers: any;
  findings: any[];
}

interface ProviderEntry {
  key: string; name: string; category: string; hq: string; tagline: string;
  legalBasis: string[]; jurisdictions: string[]; mandatoryIn: any[]; capabilities: string[];
  integration: { style: string; authModel: string; sandbox: string; endpoints: any[] };
  status: string; accent: string; website: string;
}

interface ScenarioEntry {
  key: string; title: string; origin: string; destination: string; mode: string;
  financing: boolean; commodity: string; viewerRole: string; story: string;
}

interface PlanStep {
  seq: number; gate: string; title: string; portal: string; portalName: string;
  jurisdiction: { code: string; basis: string };
  execution: { mode: string; providerKey?: string; providerName?: string; reason: string };
}

interface PlanResponse {
  ok: boolean; scenarioTitle: string | null;
  plan: { input: any; steps: PlanStep[]; providersEngaged: string[]; notes: string[] };
}

interface TimelineEvent {
  seq: number; at: string; kind: string; stepSeq?: number; gate?: string; stepTitle?: string;
  portalName?: string; providerKey?: string; providerName?: string;
  call?: { op: string; verb: string; path: string; latencyMs: number; response: Record<string, unknown> };
  artifact?: { kind: string; label: string; ref: string; hash?: string };
  summary?: string; jurisdiction?: { code: string; basis: string };
}

interface RunResult {
  runId: string; title: string; timeline: TimelineEvent[]; artifacts: any[];
  summary: { stepsTotal: number; providerSteps: number; nativeSteps: number; manualSteps: number; providersEngaged: string[]; providerCalls: number; artifactsIssued: number; simulatedLatencyMs: number; portalsTouched: string[]; outcome: string };
}

// ─── Component ───────────────────────────────────────────────────────────────

type Tab = "audit" | "registry" | "studio" | "matrix";

export function ProviderNetworkSurface({ open, onClose }: ProviderNetworkSurfaceProps) {
  const [tab, setTab] = useState<Tab>("audit");
  const [audit, setAudit] = useState<AuditReport | null>(null);
  const [auditRefreshing, setAuditRefreshing] = useState(false);
  const [registry, setRegistry] = useState<{ providers: ProviderEntry[]; scenarios: ScenarioEntry[]; coverage: any[]; stats: any } | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string | "ALL">("ALL");

  // Studio state
  const [selectedScenario, setSelectedScenario] = useState<ScenarioEntry | null>(null);
  const [customOrigin, setCustomOrigin] = useState("ES");
  const [customDest, setCustomDest] = useState("EG");
  const [customMode, setCustomMode] = useState("SEA_FCL");
  const [customFinancing, setCustomFinancing] = useState(false);
  const [plan, setPlan] = useState<PlanResponse | null>(null);
  const [planLoading, setPlanLoading] = useState(false);
  const [run, setRun] = useState<RunResult | null>(null);
  const [runLoading, setRunLoading] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(0);
  const [copied, setCopied] = useState<string | null>(null);
  const timelineRef = useRef<HTMLDivElement>(null);

  // ── Esc close + body scroll lock ──
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", handler);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", handler);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  // ── Data loading (lazy per tab, cached in state). Loading is derived from
  // data presence (audit === null → initial load); the first setState in each
  // loader happens AFTER the await so no synchronous setState runs in an effect.
  const loadAudit = useCallback(async (force = false) => {
    if (audit && !force) return;
    try {
      const res = await fetch("/api/v1/audit/full");
      const data = await res.json();
      if (data.report) setAudit(data.report);
    } catch { /* surface shows empty state */ }
    if (force) setAuditRefreshing(false);
  }, [audit]);

  const loadRegistry = useCallback(async () => {
    if (registry) return;
    try {
      const res = await fetch("/api/v1/tech-providers");
      const data = await res.json();
      if (data.providers) {
        setRegistry({ providers: data.providers, scenarios: data.scenarios, coverage: data.coverage, stats: data.stats });
      }
    } catch { /* surface shows empty state */ }
  }, [registry]);

  // Lazy per-tab loading. setState only ever fires inside .then callbacks
  // (asynchronous — never synchronously inside the effect body).
  useEffect(() => {
    if (!open) return;
    if (tab === "audit" && !audit) {
      fetch("/api/v1/audit/full")
        .then((r) => r.json())
        .then((d) => { if (d.report) setAudit(d.report); })
        .catch(() => {});
    }
    if ((tab === "registry" || tab === "matrix" || tab === "studio") && !registry) {
      fetch("/api/v1/tech-providers")
        .then((r) => r.json())
        .then((d) => {
          if (d.providers) {
            setRegistry({ providers: d.providers, scenarios: d.scenarios, coverage: d.coverage, stats: d.stats });
          }
        })
        .catch(() => {});
    }
  }, [open, tab, audit, registry]);

  // ── Timeline reveal animation ──
  useEffect(() => {
    if (!run || revealed >= run.timeline.length) return;
    const t = setTimeout(() => {
      setRevealed((r) => r + 1);
      if (timelineRef.current) {
        timelineRef.current.scrollTop = timelineRef.current.scrollHeight;
      }
    }, 110);
    return () => clearTimeout(t);
  }, [run, revealed]);

  // ── Studio actions ──
  const generatePlan = useCallback(async (scenario?: ScenarioEntry | null, custom?: boolean) => {
    setPlanLoading(true);
    setRun(null);
    setRunError(null);
    setRevealed(0);
    try {
      const body = scenario
        ? { scenarioKey: scenario.key }
        : custom
          ? { custom: { origin: customOrigin, destination: customDest, mode: customMode, financing: customFinancing, viewerRole: "admin" } }
          : null;
      if (!body) { setPlanLoading(false); return; }
      const res = await fetch("/api/v1/tech-providers/orchestrate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (data.plan) setPlan(data);
      else setRunError(data.error ?? "Plan generation failed");
    } catch (e: any) {
      setRunError(e?.message ?? "Plan generation failed");
    }
    setPlanLoading(false);
  }, [customOrigin, customDest, customMode, customFinancing]);

  const runPoc = useCallback(async () => {
    setRunLoading(true);
    setRunError(null);
    setRevealed(0);
    try {
      const body = selectedScenario
        ? { scenarioKey: selectedScenario.key }
        : { custom: { origin: customOrigin, destination: customDest, mode: customMode, financing: customFinancing, viewerRole: "admin" } };
      const res = await fetch("/api/v1/tech-providers/poc", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (data.result) { setRun(data.result); loadAudit(true); }
      else setRunError(data.error ?? "POC run failed");
    } catch (e: any) {
      setRunError(e?.message ?? "POC run failed");
    }
    setRunLoading(false);
  }, [selectedScenario, customOrigin, customDest, customMode, customFinancing, loadAudit]);

  const copyArtifact = useCallback((text: string, id: string) => {
    try {
      navigator.clipboard?.writeText(text);
      setCopied(id);
      setTimeout(() => setCopied(null), 1500);
    } catch { /* clipboard unavailable */ }
  }, []);

  const filteredProviders = useMemo(() => {
    if (!registry) return [];
    return categoryFilter === "ALL"
      ? registry.providers
      : registry.providers.filter((p) => p.category === categoryFilter);
  }, [registry, categoryFilter]);

  // ─── Render ────────────────────────────────────────────────────────────────

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-[rgba(2,4,12,0.85)] backdrop-blur-2xl p-0 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Technology Provider Network POC Console"
          onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="relative flex h-full w-full max-w-6xl flex-col overflow-hidden rounded-none border border-white/10 bg-[#05070f] shadow-2xl sm:rounded-2xl"
          >
            {/* ─── Header ─── */}
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-4 sm:px-7">
              <div className="flex items-center gap-3">
                <div
                  className="flex h-9 w-9 items-center justify-center rounded-lg border"
                  style={{ borderColor: `${ACCENT_CYAN}44`, background: `linear-gradient(135deg, ${ACCENT_CYAN}18, ${ACCENT_VIOLET}18)` }}
                >
                  <Network className="h-4.5 w-4.5" style={{ color: ACCENT_CYAN }} aria-hidden />
                </div>
                <div>
                  <h2 className="text-[16px] font-semibold tracking-tight text-white">
                    Provider Network — POC Console
                  </h2>
                  <p className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-white/40">
                    v21.4 TPIF · jurisdiction-driven orchestration · all adapters simulated
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="rounded-lg border border-white/10 p-2 text-white/60 transition-colors hover:bg-white/5 hover:text-white"
                aria-label="Close provider network console"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* ─── Tabs ─── */}
            <div className="flex gap-1 overflow-x-auto border-b border-white/10 px-5 py-2.5 sm:px-7" role="tablist">
              {([
                { key: "audit", label: "Executive Audit", icon: ClipboardCheck },
                { key: "registry", label: "Provider Registry", icon: LayoutGrid },
                { key: "studio", label: "Orchestration Studio", icon: Workflow },
                { key: "matrix", label: "Coverage Matrix", icon: Grid3x3 },
              ] as const).map((t) => (
                <button
                  key={t.key}
                  role="tab"
                  aria-selected={tab === t.key}
                  onClick={() => setTab(t.key)}
                  className={`flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 text-[13px] font-medium transition-colors ${
                    tab === t.key ? "bg-white/10 text-white" : "text-white/50 hover:bg-white/5 hover:text-white/80"
                  }`}
                >
                  <t.icon className="h-3.5 w-3.5" aria-hidden />
                  {t.label}
                </button>
              ))}
            </div>

            {/* ─── Body ─── */}
            <div className="flex-1 overflow-hidden">
              {/* ═══ TAB 1 — EXECUTIVE AUDIT ═══ */}
              {tab === "audit" && (
                <div className="h-full overflow-y-auto px-5 py-5 sm:px-7" style={{ scrollbarWidth: "thin", scrollbarColor: "rgba(255,255,255,0.15) transparent" }}>
                  {!audit ? (
                    <div className="flex h-40 items-center justify-center gap-2 text-white/50">
                      <Loader2 className="h-4 w-4 animate-spin" /> Running full platform audit…
                    </div>
                  ) : audit ? (
                    <div className="space-y-5">
                      {/* Overall banner */}
                      <div
                        className="flex flex-col gap-3 rounded-xl border p-5 sm:flex-row sm:items-center sm:justify-between"
                        style={{
                          borderColor: audit.executive.overall === "GREEN" ? `${ACCENT_EMERALD}40` : `${ACCENT_AMBER}40`,
                          background: audit.executive.overall === "GREEN" ? `${ACCENT_EMERALD}0C` : `${ACCENT_AMBER}0C`,
                        }}
                      >
                        <div className="flex items-center gap-3">
                          {audit.executive.overall === "GREEN" ? (
                            <ShieldCheck className="h-8 w-8" style={{ color: ACCENT_EMERALD }} aria-hidden />
                          ) : (
                            <AlertTriangle className="h-8 w-8" style={{ color: ACCENT_AMBER }} aria-hidden />
                          )}
                          <div>
                            <div className="font-mono text-[10.5px] uppercase tracking-[0.16em]" style={{ color: audit.executive.overall === "GREEN" ? ACCENT_EMERALD : ACCENT_AMBER }}>
                              Overall status — {audit.executive.overall} · {audit.version}
                            </div>
                            <div className="mt-1 text-[15px] font-medium text-white">{audit.executive.headline}</div>
                            <div className="mt-0.5 font-mono text-[10.5px] text-white/40">
                              Generated {new Date(audit.generatedAt).toLocaleString("en-GB", { timeZone: "UTC" })} UTC
                              <button
                                onClick={() => { setAuditRefreshing(true); loadAudit(true); }}
                                className="ml-3 inline-flex items-center gap-1 rounded border border-white/15 px-2 py-0.5 text-white/60 transition-colors hover:bg-white/5 hover:text-white"
                              >
                                <RefreshCw className={`h-3 w-3 ${auditRefreshing ? "animate-spin" : ""}`} /> Re-run
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* KPI grid */}
                      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                        {audit.executive.kpis.map((kpi) => (
                          <div key={kpi.label} className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                            <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-white/40">{kpi.label}</div>
                            <div className="mt-1.5 text-[22px] font-semibold leading-none text-white">{kpi.value}</div>
                            {kpi.hint && <div className="mt-1.5 text-[11px] leading-tight text-white/45">{kpi.hint}</div>}
                          </div>
                        ))}
                      </div>

                      {/* 12 portals */}
                      <section aria-label="Portal audit">
                        <h3 className="mb-2.5 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-white/60">
                          <Landmark className="h-3.5 w-3.5" aria-hidden /> 12-Portal Audit — {audit.portals.found}/{audit.portals.expected} registered
                        </h3>
                        <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                          {audit.portals.entries.map((p: any) => (
                            <div key={p.portalId} className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <span className="flex h-5 w-5 items-center justify-center rounded font-mono text-[10px] font-semibold text-[#05070f]" style={{ background: p.accent }}>
                                    {p.portalId}
                                  </span>
                                  <span className="text-[13.5px] font-medium text-white">{p.name}</span>
                                </div>
                                <span
                                  className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[9.5px] uppercase tracking-wider"
                                  style={{
                                    borderColor: p.rating === "GREEN" ? `${ACCENT_EMERALD}50` : `${ACCENT_RED}50`,
                                    color: p.rating === "GREEN" ? ACCENT_EMERALD : ACCENT_RED,
                                  }}
                                >
                                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: p.rating === "GREEN" ? ACCENT_EMERALD : ACCENT_RED }} /> {p.rating}
                                </span>
                              </div>
                              <div className="mt-2 font-mono text-[10.5px] text-white/45">{p.demoTenant} · {p.demoTenantName}</div>
                              <div className="mt-1.5 text-[11.5px] leading-snug text-white/60">{p.note}</div>
                              {p.simpleModeRole && (
                                <div className="mt-2 inline-flex items-center gap-1 rounded border border-white/10 px-2 py-0.5 text-[10.5px] text-white/55">
                                  <Sparkles className="h-3 w-3" style={{ color: ACCENT_VIOLET }} aria-hidden /> Simple Mode: {p.simpleModeRole}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </section>

                      {/* Workflow checks */}
                      <section aria-label="Workflow integrity">
                        <h3 className="mb-2.5 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-white/60">
                          <Workflow className="h-3.5 w-3.5" aria-hidden /> Workflow Chain — {audit.workflow.steps} steps · gates {audit.workflow.gates.join(" → ")}
                        </h3>
                        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                          {audit.workflow.checks.map((c: any) => (
                            <div key={c.name} className="flex items-start gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3.5 py-2.5">
                              {c.pass ? (
                                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: ACCENT_EMERALD }} aria-hidden />
                              ) : (
                                <Ban className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: ACCENT_RED }} aria-hidden />
                              )}
                              <div>
                                <div className="text-[12.5px] font-medium text-white/85">{c.name}</div>
                                <div className="mt-0.5 text-[11px] text-white/45">{c.detail}</div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </section>

                      {/* Findings */}
                      <section aria-label="Findings and recommendations">
                        <h3 className="mb-2.5 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-white/60">
                          <Fingerprint className="h-3.5 w-3.5" aria-hidden /> Findings — COO · CTO · PM
                        </h3>
                        <div className="space-y-2">
                          {audit.findings.map((f: any) => (
                            <div key={f.id} className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-white/70">{f.id}</span>
                                <span
                                  className="rounded px-1.5 py-0.5 font-mono text-[10px] uppercase"
                                  style={{
                                    background: f.severity === "INFO" ? `${ACCENT_CYAN}1A` : f.severity === "LOW" ? `${ACCENT_EMERALD}1A` : f.severity === "MEDIUM" ? `${ACCENT_AMBER}1A` : `${ACCENT_RED}1A`,
                                    color: f.severity === "INFO" ? ACCENT_CYAN : f.severity === "LOW" ? ACCENT_EMERALD : f.severity === "MEDIUM" ? ACCENT_AMBER : ACCENT_RED,
                                  }}
                                >
                                  {f.severity}
                                </span>
                                <span className="rounded border border-white/10 px-1.5 py-0.5 font-mono text-[10px] text-white/50">{f.hat}</span>
                                <span className="text-[12px] text-white/60">{f.area}</span>
                              </div>
                              <p className="mt-2.5 text-[13px] leading-relaxed text-white/80">{f.finding}</p>
                              <p className="mt-2 border-l-2 pl-3 text-[12.5px] leading-relaxed text-white/55" style={{ borderColor: `${ACCENT_VIOLET}55` }}>
                                <span className="font-medium" style={{ color: ACCENT_VIOLET }}>Recommendation · </span>{f.recommendation}
                              </p>
                            </div>
                          ))}
                        </div>
                      </section>
                    </div>
                  ) : (
                    <div className="flex h-40 items-center justify-center text-white/40">Audit unavailable.</div>
                  )}
                </div>
              )}

              {/* ═══ TAB 2 — PROVIDER REGISTRY ═══ */}
              {tab === "registry" && (
                <div className="h-full overflow-y-auto px-5 py-5 sm:px-7" style={{ scrollbarWidth: "thin", scrollbarColor: "rgba(255,255,255,0.15) transparent" }}>
                  {!registry ? (
                    <div className="flex h-40 items-center justify-center gap-2 text-white/50">
                      <Loader2 className="h-4 w-4 animate-spin" /> Loading provider registry…
                    </div>
                  ) : registry ? (
                    <div className="space-y-4">
                      {/* Filter chips */}
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          onClick={() => setCategoryFilter("ALL")}
                          className={`rounded-full border px-3 py-1.5 text-[12px] font-medium transition-colors ${
                            categoryFilter === "ALL" ? "border-white/30 bg-white/10 text-white" : "border-white/10 text-white/50 hover:text-white/80"
                          }`}
                        >
                          All · {registry.providers.length}
                        </button>
                        {Object.entries(CATEGORY_META).map(([key, meta]) => {
                          const count = registry.providers.filter((p) => p.category === key).length;
                          return (
                            <button
                              key={key}
                              onClick={() => setCategoryFilter(key)}
                              className={`rounded-full border px-3 py-1.5 text-[12px] font-medium transition-colors ${
                                categoryFilter === key ? "text-white" : "border-white/10 text-white/50 hover:text-white/80"
                              }`}
                              style={categoryFilter === key ? { borderColor: `${meta.color}66`, background: `${meta.color}18` } : undefined}
                            >
                              {meta.label} · {count}
                            </button>
                          );
                        })}
                      </div>

                      {/* Provider cards */}
                      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                        {filteredProviders.map((p) => {
                          const meta = CATEGORY_META[p.category];
                          return (
                            <div key={p.key} className="flex flex-col rounded-xl border border-white/10 bg-white/[0.03] p-5">
                              <div className="flex items-start justify-between gap-3">
                                <div className="flex items-center gap-2.5">
                                  <div className="flex h-8 w-8 items-center justify-center rounded-lg border" style={{ borderColor: `${meta.color}44`, background: `${meta.color}14` }}>
                                    <meta.icon className="h-4 w-4" style={{ color: meta.color }} aria-hidden />
                                  </div>
                                  <div>
                                    <div className="text-[14.5px] font-semibold text-white">{p.name}</div>
                                    <div className="font-mono text-[10px] text-white/40">{p.hq}</div>
                                  </div>
                                </div>
                                <span
                                  className="inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[9.5px] uppercase tracking-wider"
                                  style={{ borderColor: `${ACCENT_EMERALD}50`, color: ACCENT_EMERALD, background: `${ACCENT_EMERALD}0A` }}
                                >
                                  <BadgeCheck className="h-3 w-3" aria-hidden /> {p.status.replace("_", " ")}
                                </span>
                              </div>

                              <p className="mt-2.5 text-[12.5px] leading-relaxed text-white/65">{p.tagline}</p>

                              <div className="mt-3">
                                <div className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-white/35">Capabilities</div>
                                <div className="mt-1.5 flex flex-wrap gap-1.5">
                                  {p.capabilities.map((c) => (
                                    <span key={c} className="rounded border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10.5px] text-white/65">{c}</span>
                                  ))}
                                </div>
                              </div>

                              <div className="mt-3">
                                <div className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-white/35">Jurisdictions ({p.jurisdictions.length})</div>
                                <div className="mt-1.5 flex flex-wrap gap-1">
                                  {p.jurisdictions.slice(0, 14).map((j) => (
                                    <span key={j} className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] text-white/60">{j}</span>
                                  ))}
                                  {p.jurisdictions.length > 14 && (
                                    <span className="px-1 font-mono text-[10px] text-white/35">+{p.jurisdictions.length - 14}</span>
                                  )}
                                </div>
                              </div>

                              {p.mandatoryIn.length > 0 && (
                                <div className="mt-3 rounded-lg border px-3 py-2" style={{ borderColor: `${ACCENT_AMBER}35`, background: `${ACCENT_AMBER}0A` }}>
                                  <div className="flex items-center gap-1.5 font-mono text-[9.5px] uppercase tracking-wider" style={{ color: ACCENT_AMBER }}>
                                    <AlertTriangle className="h-3 w-3" aria-hidden /> Legally appointed channel
                                  </div>
                                  {p.mandatoryIn.map((m: any) => (
                                    <div key={m.country} className="mt-1 text-[11.5px] leading-snug text-white/70">
                                      <span className="font-mono font-semibold" style={{ color: ACCENT_AMBER }}>{m.country}</span> — {m.scheme}
                                      {m.note && <span className="text-white/45"> · {m.note}</span>}
                                    </div>
                                  ))}
                                </div>
                              )}

                              <details className="group mt-3 border-t border-white/10 pt-2.5">
                                <summary className="cursor-pointer list-none font-mono text-[10.5px] uppercase tracking-[0.14em] text-white/45 transition-colors hover:text-white/75">
                                  Integration contract ({p.integration.endpoints.length} endpoints) · Legal basis
                                </summary>
                                <div className="mt-2.5 space-y-2">
                                  <div className="text-[11px] text-white/55">
                                    <span className="text-white/75">{p.integration.style}</span> · {p.integration.authModel}
                                  </div>
                                  <div className="space-y-1">
                                    {p.integration.endpoints.map((ep: any) => (
                                      <div key={ep.path + ep.verb} className="flex items-start gap-2 font-mono text-[10.5px]">
                                        <span className="w-11 shrink-0 font-semibold" style={{ color: meta.color }}>{ep.verb}</span>
                                        <span className="text-white/70">{ep.path}</span>
                                        <span className="ml-auto shrink-0 pl-2 text-right text-white/35">{ep.purpose}</span>
                                      </div>
                                    ))}
                                  </div>
                                  <ul className="space-y-1">
                                    {p.legalBasis.map((l) => (
                                      <li key={l} className="flex items-start gap-1.5 text-[11px] leading-snug text-white/55">
                                        <Globe2 className="mt-0.5 h-3 w-3 shrink-0 text-white/30" aria-hidden /> {l}
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              </details>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="flex h-40 items-center justify-center text-white/40">Registry unavailable.</div>
                  )}
                </div>
              )}

              {/* ═══ TAB 3 — ORCHESTRATION STUDIO ═══ */}
              {tab === "studio" && (
                <div className="h-full overflow-y-auto px-5 py-5 sm:px-7" style={{ scrollbarWidth: "thin", scrollbarColor: "rgba(255,255,255,0.15) transparent" }}>
                  <div className="space-y-4">
                    {/* Scenario picker */}
                    <section aria-label="Scenario selection">
                      <h3 className="mb-2.5 font-mono text-[11px] uppercase tracking-[0.16em] text-white/60">
                        1 · Pick an end-to-end scenario — {registry?.scenarios.length ?? 7} corridors across all 6 shipping modes
                      </h3>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        {(registry?.scenarios ?? []).map((s) => {
                          const active = selectedScenario?.key === s.key;
                          return (
                            <button
                              key={s.key}
                              onClick={() => { setSelectedScenario(s); setPlan(null); setRun(null); setRevealed(0); }}
                              className={`rounded-xl border p-4 text-left transition-colors ${
                                active ? "bg-white/[0.08]" : "border-white/10 bg-white/[0.03] hover:bg-white/[0.05]"
                              }`}
                              style={active ? { borderColor: `${ACCENT_CYAN}66` } : undefined}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[13.5px] font-semibold text-white">{s.title}</span>
                                {active && <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: ACCENT_CYAN }} aria-hidden />}
                              </div>
                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                <span className="rounded bg-white/[0.07] px-1.5 py-0.5 font-mono text-[10px] text-white/60">{s.origin} → {s.destination}</span>
                                <span className="rounded bg-white/[0.07] px-1.5 py-0.5 font-mono text-[10px] text-white/60">{MODE_LABEL[s.mode] ?? s.mode}</span>
                                {s.financing && <span className="rounded px-1.5 py-0.5 font-mono text-[10px]" style={{ background: `${ACCENT_EMERALD}1A`, color: ACCENT_EMERALD }}>LC financed</span>}
                              </div>
                              <p className="mt-2 text-[11.5px] leading-snug text-white/50">{s.story}</p>
                            </button>
                          );
                        })}
                      </div>

                      {/* Custom corridor builder */}
                      <details className="mt-2.5 rounded-xl border border-white/10 bg-white/[0.03] p-4">
                        <summary className="cursor-pointer list-none font-mono text-[10.5px] uppercase tracking-[0.14em] text-white/45 hover:text-white/75">
                          Or build a custom corridor — any origin × destination × mode
                        </summary>
                        <div className="mt-3 flex flex-wrap items-end gap-3">
                          <label className="text-[11px] text-white/55">
                            <span className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-white/40">Origin (ISO)</span>
                            <input value={customOrigin} onChange={(e) => setCustomOrigin(e.target.value.toUpperCase().slice(0, 2))} maxLength={2}
                              className="w-16 rounded-lg border border-white/15 bg-black/30 px-2.5 py-1.5 font-mono text-[13px] text-white outline-none focus:border-white/35" />
                          </label>
                          <label className="text-[11px] text-white/55">
                            <span className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-white/40">Destination (ISO)</span>
                            <input value={customDest} onChange={(e) => setCustomDest(e.target.value.toUpperCase().slice(0, 2))} maxLength={2}
                              className="w-16 rounded-lg border border-white/15 bg-black/30 px-2.5 py-1.5 font-mono text-[13px] text-white outline-none focus:border-white/35" />
                          </label>
                          <label className="text-[11px] text-white/55">
                            <span className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-white/40">Mode</span>
                            <select value={customMode} onChange={(e) => setCustomMode(e.target.value)}
                              className="rounded-lg border border-white/15 bg-black/30 px-2.5 py-1.5 text-[13px] text-white outline-none focus:border-white/35">
                              {Object.entries(MODE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                            </select>
                          </label>
                          <label className="flex cursor-pointer items-center gap-2 pb-2 text-[12px] text-white/65">
                            <input type="checkbox" checked={customFinancing} onChange={(e) => setCustomFinancing(e.target.checked)} className="h-4 w-4 accent-emerald-400" />
                            Bank-financed (LC)
                          </label>
                          <button
                            onClick={() => { setSelectedScenario(null); generatePlan(null, true); }}
                            className="mb-0.5 inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3.5 py-2 text-[12.5px] font-medium text-white/80 transition-colors hover:bg-white/5"
                          >
                            <Sparkles className="h-3.5 w-3.5" style={{ color: ACCENT_VIOLET }} aria-hidden /> Plan custom corridor
                          </button>
                        </div>
                      </details>
                    </section>

                    {/* Plan + run controls */}
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        onClick={() => generatePlan(selectedScenario)}
                        disabled={!selectedScenario || planLoading}
                        className="inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-[13px] font-semibold text-[#05070f] transition-opacity disabled:cursor-not-allowed disabled:opacity-40"
                        style={{ background: `linear-gradient(135deg, ${ACCENT_CYAN}, ${ACCENT_VIOLET})` }}
                      >
                        {planLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Workflow className="h-4 w-4" aria-hidden />}
                        2 · Generate jurisdiction plan
                      </button>
                      <button
                        onClick={runPoc}
                        disabled={!selectedScenario || runLoading}
                        className="inline-flex items-center gap-2 rounded-lg border px-4 py-2.5 text-[13px] font-semibold text-white transition-colors disabled:cursor-not-allowed disabled:opacity-40"
                        style={{ borderColor: `${ACCENT_EMERALD}55`, background: `${ACCENT_EMERALD}14`, color: ACCENT_EMERALD }}
                      >
                        {runLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" aria-hidden />}
                        3 · Run end-to-end POC
                      </button>
                      {runError && (
                        <span className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-[12px]" style={{ borderColor: `${ACCENT_RED}50`, color: ACCENT_RED, background: `${ACCENT_RED}0A` }}>
                          <AlertTriangle className="h-3.5 w-3.5" aria-hidden /> {runError}
                        </span>
                      )}
                    </div>

                    {/* Plan steps */}
                    {plan && (
                      <section aria-label="Orchestration plan">
                        <h3 className="mb-2.5 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-white/60">
                          <Globe2 className="h-3.5 w-3.5" aria-hidden />
                          Plan — {plan.scenarioTitle ?? `Custom ${plan.plan.input.origin} → ${plan.plan.input.destination}`} · {plan.plan.steps.length} steps · {plan.plan.providersEngaged.length} providers
                        </h3>
                        <div className="space-y-1.5">
                          {plan.plan.steps.map((step) => {
                            const isProvider = step.execution.mode === "PROVIDER_POC";
                            const catColor = isProvider && step.execution.providerKey ? (CATEGORY_META[registry?.providers.find((p) => p.key === step.execution.providerKey)?.category ?? "EBL"]?.color ?? ACCENT_CYAN) : ACCENT_VIOLET;
                            return (
                              <div key={step.seq} className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white/75">{step.gate}</span>
                                  <span className="text-[13.5px] font-semibold text-white">{step.title}</span>
                                  <span className="rounded border border-white/10 px-1.5 py-0.5 font-mono text-[10px] text-white/50">{step.portalName}</span>
                                  <span className="ml-auto inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[9.5px] uppercase" style={{ borderColor: `${catColor}55`, color: catColor }}>
                                    {isProvider ? step.execution.providerName : step.execution.mode === "PLATFORM_NATIVE" ? "SGTX engine" : "Manual · Simple Mode"}
                                  </span>
                                </div>
                                <div className="mt-2 flex flex-wrap items-start gap-x-4 gap-y-1">
                                  <div className="flex items-center gap-1.5 font-mono text-[10.5px] text-white/45">
                                    <Globe2 className="h-3 w-3" aria-hidden /> Jurisdiction <span className="font-semibold text-white/70">{step.jurisdiction.code}</span>
                                  </div>
                                  <div className="text-[11.5px] leading-snug text-white/55">{step.jurisdiction.basis}</div>
                                </div>
                                <div className="mt-2 border-l-2 pl-3 text-[12px] leading-relaxed text-white/65" style={{ borderColor: `${catColor}55` }}>
                                  {step.execution.reason}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </section>
                    )}

                    {/* Run result — animated timeline */}
                    {run && (
                      <section aria-label="POC run timeline">
                        <h3 className="mb-2.5 flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-white/60">
                          <Play className="h-3.5 w-3.5" aria-hidden />
                          Run {run.runId} — {revealed >= run.timeline.length ? "complete" : "executing…"}
                          <span className="text-white/35">
                            {Math.min(revealed, run.timeline.length)}/{run.timeline.length} events
                          </span>
                        </h3>

                        {/* Summary strip */}
                        <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                          {[
                            { label: "Providers engaged", value: String(run.summary.providersEngaged.length) },
                            { label: "Provider calls", value: String(run.summary.providerCalls) },
                            { label: "Artifacts issued", value: String(run.summary.artifactsIssued) },
                            { label: "Portals touched", value: String(run.summary.portalsTouched.length) },
                            { label: "Simulated latency", value: `${(run.summary.simulatedLatencyMs / 1000).toFixed(1)}s` },
                            { label: "Outcome", value: run.summary.outcome },
                          ].map((s) => (
                            <div key={s.label} className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2.5">
                              <div className="font-mono text-[9px] uppercase tracking-[0.12em] text-white/40">{s.label}</div>
                              <div className="mt-1 text-[15px] font-semibold text-white">{s.value}</div>
                            </div>
                          ))}
                        </div>

                        {/* Timeline */}
                        <div
                          ref={timelineRef}
                          className="max-h-[420px] space-y-1.5 overflow-y-auto rounded-xl border border-white/10 bg-black/20 p-3"
                          style={{ scrollbarWidth: "thin", scrollbarColor: "rgba(255,255,255,0.15) transparent" }}
                        >
                          {run.timeline.slice(0, revealed).map((e) => {
                            if (e.kind === "STEP_START" || e.kind === "STEP_COMPLETE") {
                              return (
                                <div key={e.seq} className={`flex items-center gap-2.5 rounded-lg border px-3.5 py-2.5 ${e.kind === "STEP_START" ? "border-white/10 bg-white/[0.04]" : "border-white/5 bg-white/[0.02]"}`}>
                                  <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-white/70">{e.gate}</span>
                                  <span className={`text-[12.5px] ${e.kind === "STEP_START" ? "font-semibold text-white" : "text-white/45"}`}>
                                    {e.kind === "STEP_START" ? e.stepTitle : `${e.stepTitle} — complete`}
                                  </span>
                                  <span className="ml-auto font-mono text-[10px] text-white/35">{e.portalName}</span>
                                  {e.jurisdiction && (
                                    <span className="rounded bg-white/[0.07] px-1.5 py-0.5 font-mono text-[9.5px] text-white/55">{e.jurisdiction.code}</span>
                                  )}
                                </div>
                              );
                            }
                            if (e.kind === "RUN_COMPLETE") {
                              return (
                                <div key={e.seq} className="flex items-center gap-2.5 rounded-lg border px-3.5 py-3" style={{ borderColor: `${ACCENT_EMERALD}44`, background: `${ACCENT_EMERALD}0C` }}>
                                  <CheckCircle2 className="h-4 w-4" style={{ color: ACCENT_EMERALD }} aria-hidden />
                                  <span className="text-[13px] font-medium" style={{ color: ACCENT_EMERALD }}>{e.summary}</span>
                                </div>
                              );
                            }
                            // PROVIDER_CALL
                            const catColor = e.providerKey ? (CATEGORY_META[registry?.providers.find((p) => p.key === e.providerKey)?.category ?? "EBL"]?.color ?? ACCENT_CYAN) : ACCENT_CYAN;
                            return (
                              <div key={e.seq} className="rounded-lg border px-3.5 py-3" style={{ borderColor: `${catColor}33`, background: `${catColor}08` }}>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="rounded px-1.5 py-0.5 font-mono text-[9.5px] font-semibold uppercase" style={{ background: `${catColor}22`, color: catColor }}>
                                    {e.providerName}
                                  </span>
                                  <span className="font-mono text-[11px] text-white/80">{e.call?.op}</span>
                                  <span className="font-mono text-[10px] text-white/35">{e.call?.verb} {e.call?.path}</span>
                                  <span className="ml-auto inline-flex items-center gap-1 font-mono text-[10px] text-white/40">
                                    <Clock className="h-3 w-3" aria-hidden /> {e.call?.latencyMs}ms
                                  </span>
                                </div>
                                <div className="mt-1.5 text-[12px] text-white/65">{e.summary}</div>
                                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                  {Object.entries(e.call?.response ?? {})
                                    .filter(([k]) => k !== "simulated")
                                    .slice(0, 5)
                                    .map(([k, v]) => (
                                      <span key={k} className="rounded bg-black/30 px-2 py-0.5 font-mono text-[10px] text-white/55">
                                        {k}: <span className="text-white/80">{String(v).slice(0, 42)}</span>
                                      </span>
                                    ))}
                                  <span className="rounded border px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider" style={{ borderColor: `${ACCENT_AMBER}44`, color: ACCENT_AMBER }}>
                                    simulated
                                  </span>
                                </div>
                                {e.artifact && (
                                  <button
                                    onClick={() => copyArtifact(e.artifact!.ref, e.artifact!.ref)}
                                    className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-black/20 px-2.5 py-1.5 font-mono text-[10.5px] text-white/70 transition-colors hover:bg-white/5"
                                  >
                                    <FileCheck2 className="h-3 w-3" style={{ color: catColor }} aria-hidden />
                                    {e.artifact.kind}: <span className="text-white">{e.artifact.ref}</span>
                                    {e.artifact.hash && <span className="text-white/35"> · {e.artifact.hash.slice(0, 12)}…</span>}
                                    {copied === e.artifact.ref ? <Check className="h-3 w-3 text-emerald-400" aria-hidden /> : <Copy className="h-3 w-3 text-white/40" aria-hidden />}
                                  </button>
                                )}
                              </div>
                            );
                          })}
                          {revealed < run.timeline.length && (
                            <div className="flex items-center gap-2 px-3.5 py-2 text-white/40">
                              <Loader2 className="h-3.5 w-3.5 animate-spin" /> executing…
                            </div>
                          )}
                        </div>

                        {/* Artifacts panel */}
                        {revealed >= run.timeline.length && run.artifacts.length > 0 && (
                          <div className="mt-3">
                            <h4 className="mb-2 font-mono text-[10.5px] uppercase tracking-[0.14em] text-white/50">
                              Artifacts issued ({run.artifacts.length}) — every artifact carries simulated:true
                            </h4>
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                              {run.artifacts.map((a: any) => {
                                const catColor = ACCENT_CYAN;
                                return (
                                  <div key={a.ref} className="rounded-lg border border-white/10 bg-white/[0.03] p-3">
                                    <div className="flex items-center gap-1.5">
                                      <FileCheck2 className="h-3.5 w-3.5" style={{ color: catColor }} aria-hidden />
                                      <span className="font-mono text-[10px] uppercase tracking-wider" style={{ color: catColor }}>{a.kind}</span>
                                    </div>
                                    <div className="mt-1.5 font-mono text-[12px] font-semibold text-white">{a.ref}</div>
                                    <div className="mt-0.5 text-[11px] text-white/50">{a.label}</div>
                                    {a.hash && (
                                      <div className="mt-1 font-mono text-[9.5px] text-white/35" style={{ wordBreak: "break-all" }}>
                                        sha256 {a.hash.slice(0, 24)}…
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* Portal harmony map */}
                        {revealed >= run.timeline.length && (
                          <div className="mt-3 rounded-xl border border-white/10 bg-white/[0.03] p-4">
                            <div className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-white/50">
                              12-portal harmony map — portals touched by this run
                            </div>
                            <div className="mt-2.5 flex flex-wrap gap-1.5">
                              {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => {
                                const touched = run.summary.portalsTouched.some((p) =>
                                  (n === 1 && (p === "trader-buyer")) ||
                                  (n === 2 && (p === "trader-seller")) ||
                                  (n === 3 && p === "lsp") || (n === 4 && p === "ship") ||
                                  (n === 5 && p === "lab") || (n === 6 && p === "qc") ||
                                  (n === 7 && p === "cbr") || (n === 8 && p === "bank") ||
                                  (n === 9 && p === "bank") || (n === 10 && p === "gov") ||
                                  (n === 11) || (n === 12)
                                );
                                return (
                                  <span
                                    key={n}
                                    className="flex h-7 w-7 items-center justify-center rounded font-mono text-[11px] font-semibold"
                                    style={touched
                                      ? { background: `${ACCENT_CYAN}22`, color: ACCENT_CYAN, border: `1px solid ${ACCENT_CYAN}44` }
                                      : { background: "rgba(255,255,255,0.04)", color: "rgba(255,255,255,0.25)", border: "1px solid rgba(255,255,255,0.06)" }}
                                    title={touched ? `Portal ${n} — active in this run` : `Portal ${n} — supervising`}
                                  >
                                    {n}
                                  </span>
                                );
                              })}
                              <span className="ml-2 self-center text-[11.5px] text-white/45">
                                lit = executing · dim = supervising · evidence stored in TechProviderPocRun
                              </span>
                            </div>
                          </div>
                        )}
                      </section>
                    )}
                  </div>
                </div>
              )}

              {/* ═══ TAB 4 — COVERAGE MATRIX ═══ */}
              {tab === "matrix" && (
                <div className="h-full overflow-y-auto px-5 py-5 sm:px-7" style={{ scrollbarWidth: "thin", scrollbarColor: "rgba(255,255,255,0.15) transparent" }}>
                  {registry ? (
                    <div className="space-y-4">
                      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4 text-[12.5px] leading-relaxed text-white/60">
                        Provider coverage per jurisdiction. Rows marked with a regime chip have a{" "}
                        <span className="text-white/85">mandatory import scheme</span> — the orchestrator routes those steps
                        to the appointed provider automatically. Everything else routes by coverage + preference rules.
                      </div>
                      <div className="overflow-x-auto rounded-xl border border-white/10">
                        <table className="w-full border-collapse text-left">
                          <thead>
                            <tr className="border-b border-white/10 bg-white/[0.04]">
                              <th className="px-3.5 py-3 font-mono text-[10px] uppercase tracking-[0.12em] text-white/50">Jurisdiction</th>
                              <th className="px-3.5 py-3 font-mono text-[10px] uppercase tracking-[0.12em] text-white/50">Mandatory regime</th>
                              {Object.entries(CATEGORY_META).map(([k, m]) => (
                                <th key={k} className="px-3.5 py-3 font-mono text-[10px] uppercase tracking-[0.12em]" style={{ color: m.color }}>{m.shortLabel}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {registry.coverage.map((cell: any) => (
                              <tr key={cell.country} className="border-b border-white/5 transition-colors hover:bg-white/[0.03]">
                                <td className="px-3.5 py-3 font-mono text-[13px] font-semibold text-white">{cell.country}</td>
                                <td className="px-3.5 py-3">
                                  {cell.scheme ? (
                                    <span className="inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[10px]" style={{ borderColor: `${ACCENT_AMBER}50`, color: ACCENT_AMBER, background: `${ACCENT_AMBER}0A` }}>
                                      <AlertTriangle className="h-3 w-3" aria-hidden /> {cell.scheme}
                                    </span>
                                  ) : (
                                    <span className="text-[11px] text-white/30">—</span>
                                  )}
                                </td>
                                {(["ebl", "inspection", "lab", "trucking", "tracking"] as const).map((cat) => (
                                  <td key={cat} className="px-3.5 py-3">
                                    {cell[cat]?.length ? (
                                      <div className="flex flex-wrap gap-1">
                                        {cell[cat].map((name: string) => (
                                          <span key={name} className="rounded bg-white/[0.07] px-1.5 py-0.5 text-[10.5px] text-white/65">{name}</span>
                                        ))}
                                      </div>
                                    ) : (
                                      <span className="text-[11px] text-white/25">manual</span>
                                    )}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <div className="text-[11.5px] text-white/40">
                        "manual" = no external provider coverage in that category — the step runs on SGTX native engines
                        or manually under Simple Mode (the LSP/broker/trucking fallbacks certified in the 12-portal harmony sweep).
                      </div>
                    </div>
                  ) : (
                    <div className="flex h-40 items-center justify-center gap-2 text-white/50">
                      <Loader2 className="h-4 w-4 animate-spin" /> Loading coverage matrix…
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* ─── Footer strip ─── */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 px-5 py-3 sm:px-7">
              <div className="flex flex-wrap items-center gap-3 font-mono text-[10.5px] text-white/40">
                <span className="inline-flex items-center gap-1"><BadgeCheck className="h-3 w-3" style={{ color: ACCENT_EMERALD }} aria-hidden /> 16 providers · 5 categories</span>
                <span className="inline-flex items-center gap-1"><Globe2 className="h-3 w-3" aria-hidden /> {registry?.stats?.jurisdictionCount ?? 40}+ jurisdictions</span>
                <span className="inline-flex items-center gap-1"><ShieldCheck className="h-3 w-3" aria-hidden /> MLETR · ACID · PVoC · Saber · GOEIC · COI · KUCAS · SONCAP</span>
              </div>
              <div className="font-mono text-[10px] text-white/25">
                API: /api/v1/tech-providers · /api/v1/audit/full · adapters go live 1:1
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
