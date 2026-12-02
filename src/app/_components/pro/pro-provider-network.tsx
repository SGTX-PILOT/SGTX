"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — PRO SECTION: TECHNOLOGY PROVIDER NETWORK (v21.4 TPIF)
// ═══════════════════════════════════════════════════════════════════════════════
// Landing section for the Technology Provider Integration Framework: 16
// providers across 5 categories (eBL, Inspection, Lab, Trucking, Tracking),
// none live-integrated yet, all POC-ready with simulated adapters. The CTA
// opens the Provider Network POC Console (cinematic surface) where the full
// jurisdiction-driven end-to-end orchestration is demonstrated live.
//
// Mirrors the other pro-sections: Reveal animations, SectionHeading, muted
// cards with accent dots, light theme, English-only.
// ═══════════════════════════════════════════════════════════════════════════════

import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, FileCheck2, FlaskConical, Microscope, Truck, Radar, BadgeCheck } from "lucide-react";
import type { ReactNode } from "react";

// ─── Section data (mirrors src/lib/sgtx/tech-providers/registry.ts) ─────────

const CATEGORIES = [
  {
    icon: FileCheck2,
    accent: "text-cyan-600",
    dot: "bg-cyan-500",
    title: "eBL & Transferable Documents",
    providers: ["TradeTrust", "Enigio trace:original", "CargoX Ultra", "Bolero", "WaveBL", "essDOCS"],
    note: "MLETR-aligned issuance, title transfer and surrender",
  },
  {
    icon: Microscope,
    accent: "text-amber-600",
    dot: "bg-amber-500",
    title: "Inspection & Conformity",
    providers: ["SGS", "Bureau Veritas", "Intertek", "Cotecna"],
    note: "Appointed bodies for PVoC, Saber, GOEIC and COI regimes",
  },
  {
    icon: FlaskConical,
    accent: "text-emerald-600",
    dot: "bg-emerald-500",
    title: "Laboratory Testing",
    providers: ["Eurofins", "Mérieux NutriSciences"],
    note: "ISO 17025 pesticide, mycotoxin and microbiology panels",
  },
  {
    icon: Truck,
    accent: "text-rose-600",
    dot: "bg-rose-500",
    title: "Trucking & Visibility",
    providers: ["Trella", "Trucknet Africa", "project44", "Vizion API"],
    note: "Verified carriers with GPS + ePOD; multimodal milestone events",
  },
] as const;

const JURISDICTION_HIGHLIGHTS = [
  { code: "EG", label: "Egypt — NAFEZA ACID", via: "CargoX BDT" },
  { code: "SG", label: "Singapore — MLETR", via: "TradeTrust" },
  { code: "SA", label: "Saudi Arabia — Saber", via: "Bureau Veritas" },
  { code: "KE", label: "Kenya — KEBS PVoC", via: "SGS" },
  { code: "EU", label: "EU — eIDAS seals", via: "Enigio" },
  { code: "AE", label: "UAE — MENA road", via: "Trella" },
] as const;

// ─── Primitives (matching pro-sections.tsx) ──────────────────────────────────

function Reveal({
  children,
  delay = 0,
  className,
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      initial={{ opacity: 0, y: reduce ? 0 : 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.55, delay, ease: [0.16, 1, 0.3, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

// ─── The section ─────────────────────────────────────────────────────────────

export function ProProviderNetwork({ onOpenConsole }: { onOpenConsole: () => void }) {
  return (
    <section id="providers" className="relative py-20 lg:py-28" aria-label="Technology provider network">
      <div className="mx-auto max-w-6xl px-6 lg:px-8">
        <Reveal>
          <div className="max-w-2xl">
            <div className="flex items-center gap-3">
              <span className="font-mono text-[11px] font-medium uppercase tracking-[0.2em] text-primary">
                05
              </span>
              <span className="h-px w-8 bg-foreground/25" aria-hidden />
              <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
                Provider network
              </span>
            </div>
            <h2 className="mt-5 text-[30px] font-semibold leading-[1.08] tracking-[-0.03em] sm:text-4xl lg:text-[44px] text-foreground">
              Built for the world&rsquo;s
              <br />
              trade technology providers.
            </h2>
            <p className="mt-4 text-[15.5px] leading-relaxed text-muted-foreground">
              SGTX orchestrates eBill-of-Lading platforms, inspection bodies, laboratory networks,
              trucking marketplaces and visibility networks — selected automatically by the legal
              regime that governs each step of each portal user&rsquo;s jurisdiction. Not integrated
              yet: every provider runs a faithful POC adapter today, ready to go live 1:1.
            </p>
          </div>
        </Reveal>

        {/* Category cards */}
        <div className="mt-10 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:gap-4">
          {CATEGORIES.map((cat, i) => (
            <Reveal key={cat.title} delay={Math.min(i * 0.06, 0.25)} className="h-full">
              <div className="flex h-full flex-col rounded-xl border border-border bg-card/60 p-5 backdrop-blur-sm">
                <div className="flex items-center gap-2.5">
                  <cat.icon className={`h-4.5 w-4.5 ${cat.accent}`} aria-hidden />
                  <span className={`h-1.5 w-1.5 rounded-full ${cat.dot}`} aria-hidden />
                  <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                    {cat.providers.length} providers
                  </span>
                </div>
                <h3 className="mt-3 text-[15px] font-semibold text-foreground">{cat.title}</h3>
                <ul className="mt-3 space-y-1.5">
                  {cat.providers.map((p) => (
                    <li key={p} className="flex items-center gap-1.5 text-[13px] text-foreground/85">
                      <span className={`h-1 w-1 rounded-full ${cat.dot}`} aria-hidden />
                      {p}
                    </li>
                  ))}
                </ul>
                <p className="mt-auto border-t border-border/60 pt-3 text-[12px] leading-snug text-muted-foreground">
                  {cat.note}
                </p>
              </div>
            </Reveal>
          ))}
        </div>

        {/* Jurisdiction highlight strip */}
        <Reveal delay={0.12}>
          <div className="mt-6 overflow-hidden rounded-xl border border-border bg-muted/50">
            <div className="flex items-center gap-2 border-b border-border/70 px-5 py-3">
              <Radar className="h-3.5 w-3.5 text-primary" aria-hidden />
              <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">
                Jurisdiction-driven routing — examples
              </span>
            </div>
            <div className="grid grid-cols-2 divide-border/60 sm:grid-cols-3 lg:grid-cols-6 lg:divide-x">
              {JURISDICTION_HIGHLIGHTS.map((j) => (
                <div key={j.code} className="px-5 py-4">
                  <div className="font-mono text-[11px] font-semibold text-foreground">{j.code}</div>
                  <div className="mt-1 text-[12px] font-medium leading-tight text-foreground/80">{j.label}</div>
                  <div className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                    <BadgeCheck className="h-3 w-3 text-primary/70" aria-hidden />
                    via {j.via}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Reveal>

        {/* CTA */}
        <Reveal delay={0.18}>
          <div className="mt-10 flex flex-col items-center gap-3">
            <button
              onClick={onOpenConsole}
              className="pro-focus group inline-flex items-center gap-2 rounded-lg bg-primary px-6 py-3 text-[14px] font-semibold text-primary-foreground shadow-sm transition-all hover:bg-primary/90"
            >
              Open the Provider POC Console
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
            </button>
            <p className="max-w-xl text-center text-[12.5px] leading-relaxed text-muted-foreground">
              Live executive audit, provider registry, jurisdiction orchestration studio and the
              coverage matrix — run any of 7 end-to-end scenarios across Sea FCL/LCL, Air, Land,
              Rail and Multimodal, or build a custom corridor.
            </p>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
