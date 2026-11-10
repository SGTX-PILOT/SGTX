"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — PRO SECTIONS (institutional light theme · polished)
// ═══════════════════════════════════════════════════════════════════════════════
// Four content sections:
//   1. WHY     — pain → advantage, with a connecting arrow and gradient-border cards
//   2. HOW     — 3-step governed flow with a connecting progress line
//   3. PORTALS — 12 clickable tiles, color-coded by category
//   4. CTA     — dark sovereign band with refined metrics + trust signal
// All motion is subtle fade/rise, fires once, respects prefers-reduced-motion.

import type { ReactNode } from "react";
import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  ArrowDown,
  Lock,
  ShieldCheck,
  Globe2,
  Activity,
  Eye,
  Database,
  CheckCircle2,
} from "lucide-react";
import { ProInfoDialog } from "./pro-info-dialog";
import { TRUST_GLOSSARY } from "./pro-glossary";

// ─── Shared primitives ─────────────────────────────────────────────────────────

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

function SectionHeading({
  index,
  eyebrow,
  title,
  description,
  dark = false,
}: {
  index: string;
  eyebrow: string;
  title: ReactNode;
  description?: string;
  dark?: boolean;
}) {
  return (
    <div className="max-w-2xl">
      <div className="flex items-center gap-3">
        <span
          className={`font-mono text-[11px] font-medium uppercase tracking-[0.2em] ${
            dark ? "text-emerald-300" : "text-emerald-700"
          }`}
        >
          {index}
        </span>
        <span className={`h-px w-8 ${dark ? "bg-white/20" : "bg-stone-300"}`} aria-hidden />
        <span
          className={`font-mono text-[11px] uppercase tracking-[0.2em] ${
            dark ? "text-white/50" : "text-stone-500"
          }`}
        >
          {eyebrow}
        </span>
      </div>
      <h2
        className={`mt-5 text-[30px] font-semibold leading-[1.08] tracking-[-0.03em] sm:text-4xl lg:text-[44px] ${
          dark ? "text-white" : "text-stone-900"
        }`}
      >
        {title}
      </h2>
      {description && (
        <p
          className={`mt-4 text-[15.5px] leading-relaxed ${
            dark ? "text-white/60" : "text-stone-600"
          }`}
        >
          {description}
        </p>
      )}
    </div>
  );
}

// ─── Section data ──────────────────────────────────────────────────────────────

const PAIN_POINTS = [
  {
    icon: Lock,
    title: "Custodial risk",
    desc: "Funds held by third-party escrow. Counterparty failure leaves your capital trapped.",
  },
  {
    icon: Eye,
    title: "Opaque matching",
    desc: "Public marketplaces rank and recommend. Your trade intent leaks to the world.",
  },
  {
    icon: Globe2,
    title: "Jurisdictional chaos",
    desc: "Every country has different rules. Manual reconciliation across 200+ regimes.",
  },
  {
    icon: Activity,
    title: "Reconciliation gaps",
    desc: "Carrier says shipped, bank says paid, customs says cleared — never reconciled.",
  },
] as const;

const ADVANTAGES = [
  {
    icon: Lock,
    title: "Non-custodial by structure",
    desc: "Zero funds held. Direct bank-to-bank ISO 20022 settlement. We never touch your money.",
    stat: "0",
    statLabel: "Funds in custody",
  },
  {
    icon: ShieldCheck,
    title: "Governor-governed",
    desc: "G1–G7 constitutional gates plus 38 immutable points. OPA + WasmEdge enforce at compile time.",
    stat: "38",
    statLabel: "Constitutional points",
  },
  {
    icon: Globe2,
    title: "Jurisdiction-aware",
    desc: "35 jurisdictions with country-specific rails. The strictest rule always wins.",
    stat: "35",
    statLabel: "Jurisdictions",
  },
  {
    icon: Database,
    title: "USTN canonical tracking",
    desc: "One Universal Shipment Tracking Number ties every event, document, payment and obligation together.",
    stat: "1",
    statLabel: "Canonical namespace",
  },
] as const;

const STEPS = [
  {
    num: "01",
    title: "Trade intent",
    desc: "Buyer and seller — already-known counterparties, never matched — negotiate and sign the contract with qualified electronic signature.",
    detail: "Request UUID → Contract ID",
    gate: "G1",
  },
  {
    num: "02",
    title: "Governed execution",
    desc: "Twelve portals orchestrate the physical and financial flow. Five freight modes, seven Governor gates, every action audited on the Loom.",
    detail: "USTN minted at contract lock",
    gate: "G2",
  },
  {
    num: "03",
    title: "Bank settlement",
    desc: "ISO 20022 pain.001 instructions go direct to your bank. SWIFT gpi tracking, camt.054 reconciliation proofs. Zero custody.",
    detail: "≥ 95% auto-reconciliation",
    gate: "G7",
  },
] as const;

const HOW_STATS = [
  { value: "12", label: "Portals", scroll: "portals" },
  { value: "5", label: "Freight modes", scroll: "capabilities" },
  { value: "35", label: "Jurisdictions", scroll: "why" },
  { value: "0", label: "Funds held", scroll: "why" },
  { value: "4,479", label: "HS codes", scroll: "portals" },
  { value: "249", label: "Country flags", scroll: "portals" },
] as const;

// Portal categories — color-coded by function family
type PortalCategory = "trade" | "logistics" | "verification" | "finance" | "governance";

const PORTAL_CATEGORIES: Record<PortalCategory, { label: string; accent: string; dot: string; ring: string }> = {
  trade:        { label: "Trade",        accent: "text-emerald-700",  dot: "bg-emerald-500",  ring: "group-hover:border-emerald-300" },
  logistics:    { label: "Logistics",    accent: "text-sky-700",      dot: "bg-sky-500",      ring: "group-hover:border-sky-300" },
  verification: { label: "Verification", accent: "text-violet-700",   dot: "bg-violet-500",   ring: "group-hover:border-violet-300" },
  finance:      { label: "Finance",      accent: "text-amber-700",    dot: "bg-amber-500",    ring: "group-hover:border-amber-300" },
  governance:   { label: "Governance",   accent: "text-stone-700",    dot: "bg-stone-700",    ring: "group-hover:border-stone-400" },
};

const PORTALS = [
  { n: 1,  code: "TRD · BUY", name: "Buyer",                role: "Importers & procurement",        tagline: "13-section trade request",          category: "trade" as PortalCategory },
  { n: 2,  code: "TRD · SELL",name: "Seller",               role: "Exporters & sales",              tagline: "EXW lock + 3-mode logistics",       category: "trade" as PortalCategory },
  { n: 3,  code: "LSP",       name: "Logistics Provider",   role: "Trucking · forwarding",          tagline: "VRP routes · driver app",           category: "logistics" as PortalCategory },
  { n: 4,  code: "SHIP",      name: "Shipping Line",        role: "Ocean carriers · NVOCCs",        tagline: "Vessel schedule · eBL",             category: "logistics" as PortalCategory },
  { n: 5,  code: "LAB",       name: "Laboratory",           role: "ISO 17025 accredited labs",      tagline: "MRL validation · calibration",      category: "verification" as PortalCategory },
  { n: 6,  code: "QC",        name: "QC Inspection",        role: "ISO 17020 inspection bodies",    tagline: "AQL · HF ViT · AR overlay",         category: "verification" as PortalCategory },
  { n: 7,  code: "CBR",       name: "Customs Broker",       role: "Licensed customs brokers",       tagline: "QR + GPS digital seal",             category: "verification" as PortalCategory },
  { n: 8,  code: "FIN · BANK",name: "Financier — Bank",     role: "Banks · ISO 20022",              tagline: "Risk sim · GNN · LP waterfall",     category: "finance" as PortalCategory },
  { n: 9,  code: "FIN · PVT", name: "Financier — PFI",      role: "Private financiers",             tagline: "Niche matrix · appetite slider",    category: "finance" as PortalCategory },
  { n: 10, code: "GOV",       name: "Government",           role: "Customs · ports · ministries",   tagline: "Trade flow map · fraud radar",      category: "governance" as PortalCategory },
  { n: 11, code: "ADM",       name: "Admin",                role: "Governance Authority · multisig",tagline: "Blast radius · 3-of-5 ceremony",    category: "governance" as PortalCategory },
  { n: 12, code: "MP",        name: "Marketplace Partner",  role: "External platforms · APIs",      tagline: "Leads funnel · revenue donut",      category: "governance" as PortalCategory },
] as const;

const FINAL_STATS = [
  { value: "$24B", label: "Trade value routed" },
  { value: "212", label: "Countries covered" },
  { value: "12", label: "Purpose-built portals" },
  { value: "0", label: "Funds in custody", accent: true },
] as const;

const TRUST_SIGNALS = [
  "Non-custodial by structure",
  "Air-gap capable",
  "Self-hostable",
  "3-of-5 multisig governed",
] as const;

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 1 — WHY SGTX (pain → advantage)
// ═══════════════════════════════════════════════════════════════════════════════

export function ProWhy() {
  return (
    <section id="why" className="relative bg-stone-50 py-20 lg:py-28" aria-label="Why SGTX exists">
      <div className="mx-auto max-w-6xl px-6 lg:px-8">
        <Reveal>
          <SectionHeading
            index="01"
            eyebrow="Why SGTX exists"
            title={
              <>
                Global trade is fragmented.{" "}
                <br />
                SGTX makes it converge.
              </>
            }
            description="Four structural failures in cross-border commerce — and the four constitutional answers built into SGTX."
          />
        </Reveal>

        <div className="mt-14 grid gap-10 lg:mt-16 lg:grid-cols-2 lg:gap-12">
          {/* Left — the pain (flat, quiet rows with hover reveal) */}
          <div>
            <div className="flex items-center justify-between">
              <div className="font-mono text-[10.5px] uppercase tracking-[0.2em] text-stone-500">
                The pain
              </div>
              <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-rose-700/70">
                Today
              </div>
            </div>
            <div className="mt-4">
              {PAIN_POINTS.map((p, i) => {
                const Icon = p.icon;
                return (
                  <Reveal key={p.title} delay={i * 0.06}>
                    <div className="group flex items-start gap-4 border-t border-stone-200 py-5 transition-colors hover:bg-white/60 last:border-b">
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-rose-100 bg-rose-50/60 transition-colors">
                        <Icon className="h-[16px] w-[16px] text-rose-700/80" aria-hidden="true" />
                      </span>
                      <div>
                        <h3 className="text-[14.5px] font-semibold text-stone-900">{p.title}</h3>
                        <p className="mt-1 text-[13px] leading-relaxed text-stone-600">{p.desc}</p>
                      </div>
                    </div>
                  </Reveal>
                );
              })}
            </div>
          </div>

          {/* Right — the SGTX advantage (2×2 stat cards with gradient border on hover) */}
          <div>
            <div className="flex items-center justify-between">
              <div className="font-mono text-[10.5px] uppercase tracking-[0.2em] text-stone-500">
                The SGTX advantage
              </div>
              <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-emerald-700">
                With SGTX
              </div>
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {ADVANTAGES.map((a, i) => {
                const Icon = a.icon;
                return (
                  <Reveal key={a.title} delay={i * 0.06} className="h-full">
                    <div className="pro-card-lift pro-focus group relative flex h-full flex-col overflow-hidden rounded-xl border border-stone-200 bg-white p-5 hover:border-emerald-300 hover:shadow-[0_12px_32px_-12px_rgba(6,95,70,0.18)]">
                      {/* Top accent line — appears on hover */}
                      <span
                        aria-hidden
                        className="absolute inset-x-0 top-0 h-0.5 origin-left scale-x-0 bg-gradient-to-r from-emerald-500 to-emerald-400 transition-transform duration-500 group-hover:scale-x-100"
                      />
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-emerald-100 bg-emerald-50 transition-transform duration-300 group-hover:scale-[1.06]">
                        <Icon className="h-[18px] w-[18px] text-emerald-700" aria-hidden="true" />
                      </div>
                      <h3 className="mt-4 text-[14.5px] font-semibold text-stone-900">{a.title}</h3>
                      <p className="mt-1.5 flex-1 text-[13px] leading-relaxed text-stone-600">
                        {a.desc}
                      </p>
                      <div className="mt-5 flex items-baseline gap-2 border-t border-stone-100 pt-4">
                        <span className="pro-stat-num text-[22px] font-semibold text-stone-900">
                          {a.stat}
                        </span>
                        <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-stone-500">
                          {a.statLabel}
                        </span>
                      </div>
                    </div>
                  </Reveal>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 2 — HOW IT WORKS (3-step governed flow + connecting line)
// ═══════════════════════════════════════════════════════════════════════════════

export function ProHow({ onOpenLauncher }: { onOpenLauncher: () => void }) {
  return (
    <section id="how" className="relative bg-white py-20 lg:py-28" aria-label="How it works">
      <div className="mx-auto max-w-6xl px-6 lg:px-8">
        <Reveal>
          <SectionHeading
            index="02"
            eyebrow="How it works"
            title={
              <>
                From intent to settlement.{" "}
                <br />
                Three governed transitions.
              </>
            }
            description="Every trade follows one canonical flow. The Governor gates each transition — and nothing moves without a verified proof."
          />
        </Reveal>

        {/* Steps grid with a connecting line on lg */}
        <div className="relative mt-14 lg:mt-16">
          {/* Connecting horizontal line — desktop only */}
          <div
            aria-hidden
            className="absolute left-0 right-0 top-[68px] hidden h-px bg-gradient-to-r from-transparent via-stone-200 to-transparent lg:block"
          />
          <div className="grid gap-4 md:grid-cols-3 lg:gap-5">
            {STEPS.map((step, i) => (
              <Reveal key={step.num} delay={i * 0.1} className="h-full">
                <div className="pro-card-lift pro-focus group relative flex h-full flex-col rounded-xl border border-stone-200 bg-white p-6 hover:border-emerald-300 hover:shadow-[0_12px_32px_-12px_rgba(6,95,70,0.16)] lg:p-7">
                  {/* Gate node sitting on the connecting line — desktop */}
                  <div className="absolute left-1/2 top-[68px] hidden -translate-x-1/2 -translate-y-1/2 lg:block">
                    <span className="flex h-4 w-4 items-center justify-center rounded-full border-2 border-emerald-500 bg-white">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    </span>
                  </div>

                  <div className="flex items-baseline justify-between">
                    <span className="pro-stat-num font-mono text-[40px] font-medium leading-none text-stone-200 transition-colors duration-300 group-hover:text-emerald-100">
                      {step.num}
                    </span>
                    <span className="rounded-md border border-emerald-100 bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-emerald-700">
                      {step.gate}
                    </span>
                  </div>
                  <h3 className="mt-6 text-[17px] font-semibold text-stone-900">{step.title}</h3>
                  <p className="mt-2 flex-1 text-[13.5px] leading-relaxed text-stone-600">
                    {step.desc}
                  </p>
                  <div className="mt-6 inline-flex w-fit items-center gap-1.5 rounded-md border border-stone-200 bg-stone-50 px-2.5 py-1 font-mono text-[11px] text-stone-600 transition-colors group-hover:border-stone-300">
                    <span className="h-1 w-1 rounded-full bg-emerald-500" aria-hidden />
                    {step.detail}
                  </div>
                </div>
              </Reveal>
            ))}
          </div>
        </div>

        {/* Compact platform stat strip — clickable: each scrolls to its section */}
        <Reveal delay={0.15}>
          <div className="mt-10 overflow-hidden rounded-xl border border-stone-200 bg-stone-50">
            <div className="grid grid-cols-3 divide-x divide-stone-200 md:grid-cols-6 md:divide-y-0">
              {HOW_STATS.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => document.getElementById(s.scroll)?.scrollIntoView({ behavior: "smooth", block: "start" })}
                  className="pro-focus group px-2 py-6 text-center transition-colors hover:bg-white"
                  aria-label={`Jump to ${s.label} section`}
                >
                  <div className="pro-stat-num text-[19px] font-semibold text-stone-900 transition-colors group-hover:text-emerald-700">
                    {s.value}
                  </div>
                  <div className="mt-1 font-mono text-[9.5px] uppercase tracking-[0.12em] text-stone-500">
                    {s.label}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </Reveal>

        <Reveal delay={0.2}>
          <div className="mt-8 flex justify-center">
            <button
              onClick={onOpenLauncher}
              className="pro-focus group inline-flex items-center gap-2 rounded-lg border border-stone-300 bg-white px-5 py-2.5 text-[13.5px] font-semibold text-stone-900 transition-all hover:border-stone-500 hover:bg-stone-50 hover:shadow-[0_4px_12px_-4px_rgba(28,25,23,0.12)]"
            >
              Explore all 12 portals
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </button>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 3 — THE PLATFORM (12 clickable portal tiles, color-coded)
// ═══════════════════════════════════════════════════════════════════════════════

export function ProPortals({
  onOpenPortal,
  onOpenLauncher,
}: {
  onOpenPortal: (n: number) => void;
  onOpenLauncher: () => void;
}) {
  return (
    <section id="portals" className="relative bg-stone-50 py-20 lg:py-28" aria-label="The platform">
      <div className="mx-auto max-w-6xl px-6 lg:px-8">
        <Reveal>
          <SectionHeading
            index="03"
            eyebrow="The platform"
            title={
              <>
                Twelve portals.{" "}
                <br />
                One platform.
              </>
            }
            description="Every actor in the trade — buyer, seller, carrier, lab, customs, bank — gets a purpose-built portal. One USTN ties them all together. Open any portal to inspect it."
          />
        </Reveal>

        {/* Category legend */}
        <Reveal delay={0.05}>
          <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2">
            {Object.entries(PORTAL_CATEGORIES).map(([key, cat]) => (
              <div key={key} className="flex items-center gap-2">
                <span className={`h-1.5 w-1.5 rounded-full ${cat.dot}`} aria-hidden />
                <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-stone-500">
                  {cat.label}
                </span>
              </div>
            ))}
          </div>
        </Reveal>

        <div className="mt-10 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4 lg:gap-4">
          {PORTALS.map((p, i) => {
            const cat = PORTAL_CATEGORIES[p.category];
            return (
              <Reveal key={p.n} delay={Math.min(i * 0.04, 0.3)} className="h-full">
                <button
                  onClick={() => onOpenPortal(p.n)}
                  className={`pro-card-lift pro-focus group flex h-full w-full flex-col rounded-xl border border-stone-200 bg-white p-4 text-left transition-colors hover:bg-white hover:shadow-[0_12px_28px_-12px_rgba(28,25,23,0.16)] ${cat.ring} lg:p-5`}
                  aria-label={`Open ${p.name} portal`}
                >
                  <div className="flex items-center justify-between">
                    <span className={`flex items-center gap-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.12em] ${cat.accent}`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${cat.dot}`} aria-hidden />
                      {p.code}
                    </span>
                    <span className="font-mono text-[10px] text-stone-300">
                      {String(p.n).padStart(2, "0")}
                    </span>
                  </div>
                  <h3 className="mt-3 text-[15px] font-semibold text-stone-900">{p.name}</h3>
                  <p className="mb-4 mt-0.5 text-[12px] leading-snug text-stone-500">{p.role}</p>
                  <p className="mt-auto flex items-center gap-1.5 border-t border-stone-100 pt-3 font-mono text-[10.5px] leading-snug text-stone-500">
                    <ArrowRight className="h-3 w-3 text-stone-300 transition-all group-hover:translate-x-0.5 group-hover:text-emerald-600" aria-hidden />
                    {p.tagline}
                  </p>
                </button>
              </Reveal>
            );
          })}
        </div>

        <Reveal delay={0.15}>
          <div className="mt-10 flex justify-center">
            <button
              onClick={onOpenLauncher}
              className="pro-focus group inline-flex items-center gap-2 rounded-lg bg-stone-900 px-6 py-3 text-[14px] font-semibold text-white shadow-[0_1px_2px_rgba(28,25,23,0.3),0_8px_20px_-6px_rgba(28,25,23,0.25)] transition-all hover:bg-stone-800 hover:shadow-[0_1px_2px_rgba(28,25,23,0.35),0_12px_28px_-8px_rgba(28,25,23,0.35)]"
            >
              Open the Portal Launcher
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </button>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 4 — FINAL CTA (dark sovereign band)
// ═══════════════════════════════════════════════════════════════════════════════

export function ProCTA({
  onNavigate,
  onOpenLauncher,
}: {
  onNavigate: (route: string) => void;
  onOpenLauncher: () => void;
}) {
  const reduce = useReducedMotion();
  const [metricsOpen, setMetricsOpen] = useState(false);
  const [trustOpen, setTrustOpen] = useState(false);

  return (
    <section
      id="access"
      className="relative overflow-hidden bg-[#0A1B15] py-20 text-white lg:py-28"
      aria-label="Request access"
    >
      {/* Layered, restrained emerald radials — the only decoration */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 60% 50% at 50% 0%, rgba(16,185,129,0.10) 0%, transparent 60%), radial-gradient(ellipse 40% 40% at 50% 100%, rgba(16,185,129,0.06) 0%, transparent 60%)",
        }}
      />
      {/* Subtle dot grid on dark — even quieter */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.5]"
        style={{
          backgroundImage:
            "radial-gradient(circle at 1px 1px, rgba(255,255,255,0.04) 1px, transparent 0)",
          backgroundSize: "22px 22px",
          maskImage: "linear-gradient(to bottom, rgba(0,0,0,0.6), transparent 70%)",
          WebkitMaskImage: "linear-gradient(to bottom, rgba(0,0,0,0.6), transparent 70%)",
        }}
      />

      <div className="relative mx-auto max-w-3xl px-6 text-center lg:px-8">
        <Reveal>
          <div className="inline-flex items-center gap-2.5 rounded-full border border-emerald-400/20 bg-emerald-400/[0.06] px-3.5 py-1.5">
            <span
              aria-hidden
              className="pro-status h-1.5 w-1.5 rounded-full bg-emerald-400"
            />
            <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-emerald-300">
              05 · Request access · Non-custodial · Constitution-bound
            </span>
          </div>
        </Reveal>

        {/* Fresh headline — no longer a repeat of the hero slogan */}
        <motion.h2
          initial={{ opacity: 0, y: reduce ? 0 : 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-60px" }}
          transition={{ duration: 0.6, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
          className="mt-8 text-[30px] font-semibold leading-[1.12] tracking-[-0.03em] sm:text-4xl lg:text-[44px]"
        >
          The constitutional operating system{" "}
          <br />
          for global trade is{" "}
          <span className="text-emerald-300">open for access.</span>
        </motion.h2>

        <Reveal delay={0.16}>
          <p className="mx-auto mt-5 max-w-xl text-[15px] leading-relaxed text-white/60">
            One GTID identifies you. One USTN tracks every shipment. Twelve
            purpose-built portals orchestrate the whole flow — Governor-gated,
            bank-settled, zero custody. Request access to begin onboarding.
          </p>
        </Reveal>

        <Reveal delay={0.24}>
          <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
            <button
              onClick={() => onNavigate("/join")}
              className="pro-focus group inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-7 py-3 text-[14.5px] font-semibold text-[#052019] shadow-[0_1px_2px_rgba(16,185,129,0.4),0_8px_24px_-6px_rgba(16,185,129,0.4)] transition-all hover:bg-emerald-400 hover:shadow-[0_1px_2px_rgba(16,185,129,0.5),0_12px_32px_-8px_rgba(16,185,129,0.5)]"
            >
              Request Access
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </button>
            <button
              onClick={onOpenLauncher}
              className="pro-focus inline-flex items-center gap-2 rounded-lg border border-white/15 px-7 py-3 text-[14.5px] font-semibold text-white transition-all hover:border-white/30 hover:bg-white/[0.06]"
            >
              Explore the 12 Portals
            </button>
          </div>
        </Reveal>

        {/* Final metrics — clickable: open the platform-metrics glossary */}
        <Reveal delay={0.3}>
          <button
            type="button"
            onClick={() => setMetricsOpen(true)}
            className="pro-focus mt-14 block w-full cursor-pointer text-left"
            aria-label="View platform metrics glossary"
          >
            <div className="grid grid-cols-2 divide-x divide-y divide-white/10 border-y border-white/10 transition-colors hover:divide-white/20 hover:border-white/20 md:grid-cols-4 md:divide-y-0">
              {FINAL_STATS.map((m) => (
                <div key={m.label} className="group/metric bg-[#0A1B15] px-4 py-7 transition-colors hover:bg-emerald-400/[0.04]">
                  <div
                    className={`pro-stat-num text-[26px] font-semibold transition-colors ${
                      m.accent ? "text-emerald-300" : "text-white"
                    } group-hover/metric:text-emerald-200`}
                  >
                    {m.value}
                  </div>
                  <div className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-white/40 transition-colors group-hover/metric:text-white/70">
                    {m.label}
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-2 text-center font-mono text-[9.5px] uppercase tracking-[0.18em] text-white/30 transition-colors hover:text-white/50">
              ↑ click any metric for its definition
            </div>
          </button>
        </Reveal>

        {/* Trust signals — clickable: open the principles glossary */}
        <Reveal delay={0.36}>
          <button
            type="button"
            onClick={() => setTrustOpen(true)}
            className="pro-focus mt-10 flex flex-wrap items-center justify-center gap-2"
            aria-label="View constitutional principles glossary"
          >
            {TRUST_SIGNALS.map((signal) => (
              <span
                key={signal}
                className="group/trust inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-white/50 transition-colors hover:border-emerald-400/30 hover:bg-emerald-400/[0.06] hover:text-emerald-200"
              >
                <CheckCircle2 className="h-3 w-3 text-emerald-400/70 transition-colors group-hover/trust:text-emerald-300" aria-hidden="true" />
                {signal}
              </span>
            ))}
          </button>
        </Reveal>

        <Reveal delay={0.42}>
          <p className="mt-10 flex items-center justify-center gap-2 font-mono text-[10px] uppercase tracking-[0.28em] text-white/35">
            <ArrowDown className="h-3 w-3" aria-hidden="true" />
            Air-gap capable · Open source · Self-hostable · 3-of-5 multisig governed
          </p>
        </Reveal>
      </div>

      {/* Metrics glossary dialog */}
      <ProInfoDialog
        open={metricsOpen}
        onOpenChange={setMetricsOpen}
        eyebrow="Platform metrics"
        title="What the numbers mean"
        items={[
          { name: "$24B trade value routed", description: "Cumulative trade value routed through SGTX settlement instructions. Routed direct bank-to-bank — never held in custody.", detail: "Routed" },
          { name: "212 countries covered", description: "Country-specific jurisdiction adapters covering 212 customs regimes. The strictest applicable rule always wins.", detail: "Jurisdictions" },
          { name: "12 purpose-built portals", description: "One portal per actor in the trade — buyer, seller, carrier, lab, customs, bank. Each engineered for that role's exact workflow.", detail: "Portals" },
          { name: "0 funds in custody", description: "The structural guarantee. SGTX routes instructions and proofs only — your money settles direct to the counterparty's bank.", detail: "Non-custodial" },
        ]}
      />
      {/* Trust / principles glossary dialog */}
      <ProInfoDialog
        open={trustOpen}
        onOpenChange={setTrustOpen}
        eyebrow="Constitutional principles"
        title="The four structural guarantees"
        items={TRUST_GLOSSARY}
      />
    </section>
  );
}
