"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — PRO SECTIONS (institutional light theme)
// ═══════════════════════════════════════════════════════════════════════════════
// Four content sections: Why SGTX (pain → advantage), How it works (3-step
// governed flow), The Platform (12 clickable portal tiles), and the final CTA
// (dark sovereign band). All motion is subtle fade/rise, fires once, and
// respects prefers-reduced-motion.

import type { ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  Lock,
  ShieldCheck,
  Globe2,
  Activity,
  Eye,
  Database,
} from "lucide-react";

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
  },
  {
    num: "02",
    title: "Governed execution",
    desc: "Twelve portals orchestrate the physical and financial flow. Five freight modes, seven Governor gates, every action audited on the Loom.",
    detail: "USTN minted at contract lock",
  },
  {
    num: "03",
    title: "Bank settlement",
    desc: "ISO 20022 pain.001 instructions go direct to your bank. SWIFT gpi tracking, camt.054 reconciliation proofs. Zero custody.",
    detail: "≥ 95% auto-reconciliation",
  },
] as const;

const HOW_STATS = [
  { value: "12", label: "Portals" },
  { value: "5", label: "Freight modes" },
  { value: "35", label: "Jurisdictions" },
  { value: "0", label: "Funds held" },
  { value: "4,479", label: "HS codes" },
  { value: "249", label: "Country flags" },
] as const;

const PORTALS = [
  { n: 1, code: "TRD · BUY", name: "Buyer", role: "Importers & procurement", tagline: "13-section trade request" },
  { n: 2, code: "TRD · SELL", name: "Seller", role: "Exporters & sales", tagline: "EXW lock + 3-mode logistics" },
  { n: 3, code: "LSP", name: "Logistics Provider", role: "Trucking · forwarding · warehousing", tagline: "VRP routes · driver app" },
  { n: 4, code: "SHIP", name: "Shipping Line", role: "Ocean carriers · NVOCCs", tagline: "Vessel schedule · eBL" },
  { n: 5, code: "LAB", name: "Laboratory", role: "ISO 17025 accredited labs", tagline: "MRL validation · calibration" },
  { n: 6, code: "QC", name: "QC Inspection", role: "ISO 17020 inspection bodies", tagline: "AQL · HF ViT · AR overlay" },
  { n: 7, code: "CBR", name: "Customs Broker", role: "Licensed customs brokers", tagline: "QR + GPS digital seal" },
  { n: 8, code: "FIN · BANK", name: "Financier — Bank", role: "Banks · ISO 20022", tagline: "Risk sim · GNN · LP waterfall" },
  { n: 9, code: "FIN · PVT", name: "Financier — PFI", role: "Private financiers", tagline: "Niche matrix · appetite slider" },
  { n: 10, code: "GOV", name: "Government", role: "Customs · ports · ministries", tagline: "Trade flow map · fraud radar" },
  { n: 11, code: "ADM", name: "Admin", role: "Governance Authority · multisig", tagline: "Blast radius · 3-of-5 ceremony" },
  { n: 12, code: "MP", name: "Marketplace Partner", role: "External platforms · APIs", tagline: "Leads funnel · revenue donut" },
] as const;

const FINAL_STATS = [
  { value: "$24B", label: "Trade value routed" },
  { value: "212", label: "Countries covered" },
  { value: "12", label: "Purpose-built portals" },
  { value: "0", label: "Funds in custody" },
] as const;

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 1 — WHY SGTX (pain → advantage)
// ═══════════════════════════════════════════════════════════════════════════════

export function ProWhy() {
  return (
    <section id="why" className="bg-stone-50 py-20 lg:py-28" aria-label="Why SGTX exists">
      <div className="mx-auto max-w-6xl px-6 lg:px-8">
        <Reveal>
          <SectionHeading
            index="01"
            eyebrow="Why SGTX exists"
            title={
              <>
                Global trade is fragmented.
                <br />
                SGTX makes it converge.
              </>
            }
            description="Four structural failures in cross-border commerce — and the four constitutional answers built into SGTX."
          />
        </Reveal>

        <div className="mt-14 grid gap-10 lg:mt-16 lg:grid-cols-2 lg:gap-12">
          {/* Left — the pain (flat, quiet rows) */}
          <div>
            <div className="font-mono text-[10.5px] uppercase tracking-[0.2em] text-stone-500">
              The pain
            </div>
            <div className="mt-4">
              {PAIN_POINTS.map((p, i) => {
                const Icon = p.icon;
                return (
                  <Reveal key={p.title} delay={i * 0.06}>
                    <div className="flex items-start gap-4 border-t border-stone-200 py-5 last:border-b">
                      <Icon className="mt-0.5 h-[18px] w-[18px] shrink-0 text-rose-700/80" aria-hidden="true" />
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

          {/* Right — the SGTX advantage (2×2 stat cards) */}
          <div>
            <div className="font-mono text-[10.5px] uppercase tracking-[0.2em] text-stone-500">
              The SGTX advantage
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {ADVANTAGES.map((a, i) => {
                const Icon = a.icon;
                return (
                  <Reveal key={a.title} delay={i * 0.06} className="h-full">
                    <div className="flex h-full flex-col rounded-xl border border-stone-200 bg-white p-5 transition-shadow hover:shadow-[0_8px_24px_-12px_rgba(28,25,23,0.15)]">
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-emerald-100 bg-emerald-50">
                        <Icon className="h-[18px] w-[18px] text-emerald-700" aria-hidden="true" />
                      </div>
                      <h3 className="mt-4 text-[14.5px] font-semibold text-stone-900">{a.title}</h3>
                      <p className="mt-1.5 flex-1 text-[13px] leading-relaxed text-stone-600">
                        {a.desc}
                      </p>
                      <div className="mt-5 flex items-baseline gap-2 border-t border-stone-100 pt-4">
                        <span className="text-[22px] font-semibold tabular-nums tracking-[-0.02em] text-stone-900">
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
// SECTION 2 — HOW IT WORKS (3-step governed flow)
// ═══════════════════════════════════════════════════════════════════════════════

export function ProHow({ onOpenLauncher }: { onOpenLauncher: () => void }) {
  return (
    <section id="how" className="bg-white py-20 lg:py-28" aria-label="How it works">
      <div className="mx-auto max-w-6xl px-6 lg:px-8">
        <Reveal>
          <SectionHeading
            index="02"
            eyebrow="How it works"
            title={
              <>
                From intent to settlement.
                <br />
                Three governed transitions.
              </>
            }
            description="Every trade follows one canonical flow. The Governor gates each transition — and nothing moves without a verified proof."
          />
        </Reveal>

        <div className="mt-14 grid gap-4 md:grid-cols-3 lg:mt-16 lg:gap-5">
          {STEPS.map((step, i) => (
            <Reveal key={step.num} delay={i * 0.1} className="h-full">
              <div className="flex h-full flex-col rounded-xl border border-stone-200 bg-white p-6 transition-shadow hover:shadow-[0_8px_24px_-12px_rgba(28,25,23,0.15)] lg:p-7">
                <div className="flex items-baseline justify-between">
                  <span className="font-mono text-[40px] font-medium leading-none tracking-[-0.02em] text-stone-200">
                    {step.num}
                  </span>
                  <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-emerald-700">
                    Gate {["G1", "G2", "G7"][i]}
                  </span>
                </div>
                <h3 className="mt-6 text-[17px] font-semibold text-stone-900">{step.title}</h3>
                <p className="mt-2 flex-1 text-[13.5px] leading-relaxed text-stone-600">
                  {step.desc}
                </p>
                <div className="mt-6 inline-flex w-fit items-center rounded-md border border-stone-200 bg-stone-50 px-2.5 py-1 font-mono text-[11px] text-stone-600">
                  {step.detail}
                </div>
              </div>
            </Reveal>
          ))}
        </div>

        {/* Compact platform stat strip */}
        <Reveal delay={0.15}>
          <div className="mt-10 rounded-xl border border-stone-200 bg-stone-50 px-2 py-6">
            <div className="grid grid-cols-3 md:grid-cols-6">
              {HOW_STATS.map((s) => (
                <div key={s.label} className="px-2 text-center">
                  <div className="text-[19px] font-semibold tabular-nums tracking-[-0.01em] text-stone-900">
                    {s.value}
                  </div>
                  <div className="mt-1 font-mono text-[9.5px] uppercase tracking-[0.12em] text-stone-500">
                    {s.label}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Reveal>

        <Reveal delay={0.2}>
          <div className="mt-8 flex justify-center">
            <button
              onClick={onOpenLauncher}
              className="group inline-flex items-center gap-2 rounded-lg border border-stone-400 bg-white px-5 py-2.5 text-[13.5px] font-semibold text-stone-900 transition-all hover:border-stone-500 hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
            >
              Explore all 12 portals
              <ArrowRight
                className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </button>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 3 — THE PLATFORM (12 clickable portal tiles)
// ═══════════════════════════════════════════════════════════════════════════════

export function ProPortals({
  onOpenPortal,
  onOpenLauncher,
}: {
  onOpenPortal: (n: number) => void;
  onOpenLauncher: () => void;
}) {
  return (
    <section id="portals" className="bg-stone-50 py-20 lg:py-28" aria-label="The platform">
      <div className="mx-auto max-w-6xl px-6 lg:px-8">
        <Reveal>
          <SectionHeading
            index="03"
            eyebrow="The platform"
            title={
              <>
                Twelve portals.
                <br />
                One platform.
              </>
            }
            description="Every actor in the trade — buyer, seller, carrier, lab, customs, bank — gets a purpose-built portal. One USTN ties them all together. Open any portal to inspect it."
          />
        </Reveal>

        <div className="mt-14 grid grid-cols-2 gap-3 md:grid-cols-3 lg:mt-16 lg:grid-cols-4 lg:gap-4">
          {PORTALS.map((p, i) => (
            <Reveal key={p.n} delay={Math.min(i * 0.04, 0.3)} className="h-full">
              <button
                onClick={() => onOpenPortal(p.n)}
                className="group flex h-full w-full flex-col rounded-xl border border-stone-200 bg-white p-4 text-left transition-all hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-[0_10px_28px_-12px_rgba(6,95,70,0.18)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 lg:p-5"
                aria-label={`Open ${p.name} portal`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-stone-500 transition-colors group-hover:text-emerald-700">
                    {p.code}
                  </span>
                  <span className="font-mono text-[10px] text-stone-300">
                    {String(p.n).padStart(2, "0")}
                  </span>
                </div>
                <h3 className="mt-3 text-[15px] font-semibold text-stone-900">{p.name}</h3>
                <p className="mb-4 mt-0.5 text-[12px] leading-snug text-stone-500">{p.role}</p>
                <p className="mt-auto border-t border-stone-100 pt-3 font-mono text-[10.5px] leading-snug text-stone-500">
                  {p.tagline}
                </p>
              </button>
            </Reveal>
          ))}
        </div>

        <Reveal delay={0.15}>
          <div className="mt-10 flex justify-center">
            <button
              onClick={onOpenLauncher}
              className="group inline-flex items-center gap-2 rounded-lg bg-stone-900 px-6 py-3 text-[14px] font-semibold text-white transition-all hover:bg-stone-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
            >
              Open the Portal Launcher
              <ArrowRight
                className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
                aria-hidden="true"
              />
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
  return (
    <section
      id="access"
      className="relative overflow-hidden bg-[#0A1B15] py-20 text-white lg:py-28"
      aria-label="Request access"
    >
      {/* Barely-there emerald radial — the only decoration on the page */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 60% 50% at 50% 0%, rgba(16,185,129,0.07) 0%, transparent 70%)",
        }}
      />

      <div className="relative mx-auto max-w-3xl px-6 text-center lg:px-8">
        <Reveal>
          <div className="inline-flex items-center gap-2.5 rounded-full border border-emerald-400/20 bg-emerald-400/[0.06] px-3.5 py-1.5">
            <span
              aria-hidden
              className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400"
            />
            <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-emerald-300">
              Production · Non-custodial · Constitutionally bound
            </span>
          </div>
        </Reveal>

        <Reveal delay={0.08}>
          <h2 className="mt-8 text-[30px] font-semibold leading-[1.12] tracking-[-0.03em] sm:text-4xl lg:text-[44px]">
            Trade without counterparties.
            <br />
            Settle without custody.
            <br />
            <span className="text-emerald-300">Govern without doubt.</span>
          </h2>
        </Reveal>

        <Reveal delay={0.16}>
          <p className="mx-auto mt-5 max-w-xl text-[15px] leading-relaxed text-white/60">
            Request access to the constitutional operating system for global
            trade. One GTID, one USTN, zero custody, twelve purpose-built
            portals.
          </p>
        </Reveal>

        <Reveal delay={0.24}>
          <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
            <button
              onClick={() => onNavigate("/join")}
              className="group inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-7 py-3 text-[14.5px] font-semibold text-[#052019] transition-all hover:bg-emerald-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-300"
            >
              Request Access
              <ArrowRight
                className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </button>
            <button
              onClick={onOpenLauncher}
              className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-7 py-3 text-[14.5px] font-semibold text-white transition-all hover:border-white/30 hover:bg-white/[0.06] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-300"
            >
              Explore the 12 Portals
            </button>
          </div>
        </Reveal>

        {/* Final metrics */}
        <Reveal delay={0.3}>
          <div className="mt-14 grid grid-cols-2 gap-px border-y border-white/10 bg-white/10 md:grid-cols-4">
            {FINAL_STATS.map((m) => (
              <div key={m.label} className="bg-[#0A1B15] px-4 py-7">
                <div
                  className={`text-[26px] font-semibold tabular-nums tracking-[-0.02em] ${
                    m.value === "0" ? "text-emerald-300" : "text-white"
                  }`}
                >
                  {m.value}
                </div>
                <div className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-white/40">
                  {m.label}
                </div>
              </div>
            ))}
          </div>
        </Reveal>

        <Reveal delay={0.36}>
          <p className="mt-12 font-mono text-[10px] uppercase tracking-[0.3em] text-white/35">
            Air-gap capable · Open source · Self-hostable · 3-of-5 multisig governed
          </p>
        </Reveal>
      </div>
    </section>
  );
}
