"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// §1.1 + §19 + §24.7 — CANONICAL EVIDENCE SECTION (concise cinematic)
// ═══════════════════════════════════════════════════════════════════════════════
// Closes the 4 P0 gaps identified by Task BLUEPRINT-GAP-SCAN-2:
//   • GAP-2-01 (§24.7)               — 13 Engineering Reports A-M + 13 Final Test questions
//   • GAP-2-02 (§19.134 + §19.134.1) — 13-layer Final Canonical Architecture + 13-component Convergence Formula
//   • GAP-2-03 (§19.135)             — Canonical Transaction Hierarchy
//   • GAP-2-04 (§1.1)                — 10-term Success Condition Equality chain
//
// Compact section: a 4-card preview grid + single "Open Surface" button that
// launches the CanonicalArchitectureSurface modal. Mirrors the visual rhythm
// of the Reverse-Trade launcher inside transport-modes-section.tsx.
//
// Accent: EMERALD + CYAN BLEND (architectural integrity + canonical clarity).
// NO blue or indigo as primary.
// ═══════════════════════════════════════════════════════════════════════════════

import { useState, useCallback, useEffect } from "react";
import { motion } from "framer-motion";
import {
  Layers,
  GitBranch,
  ShieldCheck,
  FileCheck,
  ExternalLink,
} from "lucide-react";
import { CanonicalArchitectureSurface } from "./canonical-architecture-surface";

interface EvidenceCard {
  id: string;
  blueprintRef: string;
  title: string;
  summary: string;
  count: string;
  countLabel: string;
  icon: typeof Layers;
  accent: string;
  accentSoft: string;
}

const EVIDENCE_CARDS: EvidenceCard[] = [
  {
    id: "architecture",
    blueprintRef: "§19.134",
    title: "Canonical Architecture",
    summary:
      "13-layer flow from Commercial Ecosystem → SGTX Execution API → Obligation + Authority Engines → Transaction Twin → Settlement Orchestration → Bank Settlement Gateway → Payment Rail, then Event Spine + State Vector + Evidence Layer + Institutional Output.",
    count: "13",
    countLabel: "layers",
    icon: Layers,
    accent: "#10b981",
    accentSoft: "rgba(46,139,232,0.14)",
  },
  {
    id: "hierarchy",
    blueprintRef: "§19.135",
    title: "Transaction Hierarchy",
    summary:
      "TRADE → CONTRACT → OBLIGATION GRAPH with 6 obligation types (Commercial / Document / Logistics / Customs / Compliance / Financial) → SETTLEMENT INSTRUCTIONS (1..n) → LEGS. Plus 9 correlated event classes.",
    count: "6",
    countLabel: "obligation types",
    icon: GitBranch,
    accent: "#06b6d4",
    accentSoft: "rgba(6,182,212,0.14)",
  },
  {
    id: "success",
    blueprintRef: "§1.1",
    title: "Success Condition",
    summary:
      "Ten terms that must semantically converge before any production declaration: Business Workflow = API Model = Database Model = Event Model = Governor Rules = Policy Engine = External Authority = Reconciliation = UI State = Test Assertions.",
    count: "10",
    countLabel: "convergence terms",
    icon: ShieldCheck,
    accent: "#34d399",
    accentSoft: "rgba(52,211,153,0.14)",
  },
  {
    id: "reports",
    blueprintRef: "§24.7",
    title: "Engineering Evidence",
    summary:
      "Thirteen engineering reports A–M (Architecture Change, Contradiction Matrix, Database Migration, API Migration, State Machine, Financing Exposure, ERR, Dependency Graph, Reconciliation, Closure, Test, Security, Regression) + 13 final architectural-test yes/no questions.",
    count: "13+13",
    countLabel: "reports + test questions",
    icon: FileCheck,
    accent: "#22d3ee",
    accentSoft: "rgba(34,211,238,0.14)",
  },
];

export function CanonicalEvidenceSection() {
  const [open, setOpen] = useState(false);
  // Open the surface AND dispatch `sgtx:open-surface` so the global toast
  // listener fires the "Opening surface" toast. The Command Palette dispatches
  // the SAME event when a user picks "Canonical Architecture Surface" via
  // Cmd+K — the listener below catches it and opens this surface.
  const openSurface = useCallback(() => {
    setOpen(true);
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("sgtx:open-surface", { detail: "canonical" })
      );
    }
  }, []);
  const closeSurface = useCallback(() => setOpen(false), []);

  // ── Command Palette integration ────────────────────────────────────────
  // Listen for `sgtx:open-surface` events with detail = 'canonical' so the
  // Command Palette can open this surface via Cmd+K → "Canonical Architecture".
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      if (detail === "canonical") {
        setOpen((prev) => (prev ? prev : true));
      }
    };
    window.addEventListener("sgtx:open-surface", handler);
    return () => window.removeEventListener("sgtx:open-surface", handler);
  }, []);

  return (
    <section id="canonical" className="relative py-24 lg:py-32 px-5 lg:px-8">
      <div
        className="absolute inset-0 pointer-events-none"
        aria-hidden
        style={{
          background:
            "radial-gradient(ellipse 60% 40% at 50% 40%, rgba(46,139,232,0.06) 0%, transparent 70%)",
        }}
      />

      <div className="max-w-[1400px] mx-auto relative">
        {/* Label */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-100px" }}
          transition={{ duration: 0.6 }}
          className="flex items-center gap-3 mb-8"
        >
          <span className="text-[11px] font-mono text-emerald-400 uppercase tracking-[0.3em]">
            § 19 · Canonical Architecture &amp; Engineering Evidence
          </span>
          <div className="flex-1 h-px bg-gradient-to-r from-white/10 to-transparent" />
        </motion.div>

        {/* Heading */}
        <motion.h2
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.6 }}
          className="text-[clamp(1.75rem,4.5vw,3.25rem)] font-bold leading-[1.1] tracking-[-0.02em] text-white max-w-3xl mb-4"
        >
          13 layers. 6 obligations. 10 terms. 13 reports.
          <span
            className="bg-clip-text text-transparent"
            style={{
              backgroundImage: "linear-gradient(120deg,#10b981,#06b6d4)",
            }}
          >
            {" "}
            One convergence.
          </span>
        </motion.h2>
        <motion.p
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.6, delay: 0.15 }}
          className="max-w-2xl text-[14px] lg:text-[15px] text-slate-400 leading-relaxed mb-10"
        >
          The canonical architectural authority for transaction state, finality,
          event history, reversals, reconciliation, exceptions, recovery, evidence,
          financial exposure, bank-side settlement, multi-party settlement,
          document authenticity, jurisdictional authority, AI governance, USTN
          correlation, and post-closure behaviour. Open the surface to inspect the
          layered flow, the convergence formula, and the engineering evidence
          package required by §24.7.
        </motion.p>

        {/* 4-card preview grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-10">
          {EVIDENCE_CARDS.map((card, i) => {
            const Icon = card.icon;
            return (
              <motion.div
                key={card.id}
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-60px" }}
                transition={{ duration: 0.5, delay: i * 0.1 }}
                className="group relative p-5 rounded-2xl border border-white/[0.06] bg-white/[0.02] backdrop-blur-sm overflow-hidden hover:border-white/[0.12] transition-all"
              >
                <div
                  className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none"
                  style={{
                    background: `radial-gradient(circle at 50% 0%, ${card.accentSoft} 0%, transparent 65%)`,
                  }}
                />
                <div className="relative">
                  <div className="flex items-start justify-between mb-4">
                    <div
                      className="w-11 h-11 rounded-xl flex items-center justify-center"
                      style={{
                        background: card.accentSoft,
                        border: `1px solid ${card.accent}30`,
                      }}
                    >
                      <Icon
                        className="w-5 h-5"
                        style={{ color: card.accent }}
                      />
                    </div>
                    <div className="text-right">
                      <div
                        className="text-[20px] font-bold leading-none"
                        style={{ color: card.accent }}
                      >
                        {card.count}
                      </div>
                      <div className="text-[8px] text-slate-500 uppercase tracking-wider mt-1">
                        {card.countLabel}
                      </div>
                    </div>
                  </div>
                  <div className="text-[9px] font-mono text-slate-500 uppercase tracking-wider mb-1">
                    {card.blueprintRef}
                  </div>
                  <h3 className="text-[15px] font-semibold text-white mb-2">
                    {card.title}
                  </h3>
                  <p className="text-[12px] text-slate-400 leading-relaxed">
                    {card.summary}
                  </p>
                </div>
              </motion.div>
            );
          })}
        </div>

        {/* Single Open Surface launcher — mirrors Reverse-Trade launcher pattern */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.6, delay: 0.2 }}
          className="rounded-2xl border border-emerald-500/15 bg-gradient-to-r from-emerald-950/20 via-transparent to-cyan-950/15 p-5 flex flex-col lg:flex-row lg:items-center gap-4"
        >
          <div className="flex items-start gap-3 flex-1">
            <div
              className="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0"
              style={{
                background: "rgba(46,139,232,0.14)",
                border: "1px solid rgba(46,139,232,0.30)",
              }}
            >
              <Layers className="w-5 h-5" style={{ color: "#34d399" }} />
            </div>
            <div>
              <h3 className="text-[15px] font-bold text-white mb-1">
                Open the Canonical Architecture Surface
              </h3>
              <p className="text-[12px] text-slate-400 leading-relaxed">
                Four tabs: the 13-layer canonical flow + 13-component convergence
                formula, the transaction hierarchy with 6 obligation types, the
                10-term success-condition equality, and the 13 engineering reports
                A–M plus the 13-question final architectural test.
              </p>
            </div>
          </div>
          <button
            onClick={openSurface}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-[12px] font-semibold text-white bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/30 transition-colors flex-shrink-0"
          >
            <ExternalLink className="w-3.5 h-3.5" /> Open Canonical Surface
          </button>
        </motion.div>
      </div>

      {/* Mount the surface modal */}
      <CanonicalArchitectureSurface open={open} onClose={closeSurface} />
    </section>
  );
}
