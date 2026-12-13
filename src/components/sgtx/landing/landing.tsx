"use client";

import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  CheckCheck,
  FileCheck,
  Handshake,
  Landmark,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useAppStore } from "@/store/app-store";
import {
  PhaseIndicator,
  StatusBadge,
  SyntheticChip,
} from "@/components/sgtx/ui-kit";
import { PORTAL_ORDER, PORTALS } from "@/components/sgtx/shell/nav-config";

// PORTAL-WIZARDS — every portal has its individual onboarding wizard
// (/join?portal={key}); the grid cards link each role straight to its wizard.
const PORTAL_WIZARD_KEYS: Record<(typeof PORTAL_ORDER)[number], string> = {
  BUYER: "trader-buyer",
  SELLER: "trader-seller",
  LAB: "lab",
  QC: "qc",
  LSP: "lsp",
  SHIP: "ship",
  CBR: "cbr",
  BANK: "bank",
  PFI: "pfi",
  GOV: "gov",
  ADM: "admin",
  MP: "marketplace-partner",
};

/* ═══════════════════════════════════════════════════════════════════════════
   Landing — institutional, governed, premium. Always rendered dark.
   ═══════════════════════════════════════════════════════════════════════════ */

const FLOAT_STATS = [
  "1 governed trade context",
  "Dual-route payment coordination",
  "USTN single reference",
  "Deterministic reconciliation",
];

const HOW_IT_WORKS = [
  {
    icon: Handshake,
    title: "Agree terms",
    body: "Commercial obligations and agreed evidence locked into one governed context per trade.",
  },
  {
    icon: FileCheck,
    title: "Prepare & verify evidence",
    body: "Documents are versioned at source. Lab and QC evidence is recorded verbatim, never overwritten.",
  },
  {
    icon: CheckCheck,
    title: "Reconcile deterministically",
    body: "Exact rule codes with severity and field paths — no probabilistic matching, every finding auditable.",
  },
  {
    icon: Landmark,
    title: "Coordinate payments",
    body: "Bank-led or licensed-PSP-led routes. SGTX assembles payable data but never initiates or holds funds.",
  },
];

const TRUST_POINTS = [
  "Non-custodial by design",
  "Source systems stay authoritative",
  "Every event auditable",
  "Preparation and controlled proof of concept — not production-authorized",
];

export function Landing() {
  const setScreen = useAppStore((s) => s.setScreen);

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-[#0d1613] text-[#edebe3]">
      {/* Backdrop: gradient mesh + blueprint grid */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(60% 45% at 15% 0%, rgba(37,68,65,.55) 0%, transparent 60%), radial-gradient(50% 40% at 100% 20%, rgba(192,90,46,.22) 0%, transparent 70%), radial-gradient(70% 60% at 50% 110%, rgba(58,92,80,.35) 0%, transparent 70%)",
        }}
      />
      <div aria-hidden className="grid-pattern pointer-events-none absolute inset-0 opacity-60" />

      {/* ── Nav ─────────────────────────────────────────────────────────── */}
      <header className="relative z-10 sticky top-0 glass border-x-0 border-t-0">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4">
          <a href="#top" className="flex min-w-0 items-center gap-3">
            <Image
              src="/brand/sgtx-logo-lockup.png"
              alt="SGTX — operated by JOZOUR"
              width={160}
              height={32}
              className="h-8 w-auto"
              priority
            />
            <span className="hidden font-display text-sm font-bold tracking-[0.18em] sm:inline">
              SGTX
            </span>
          </a>
          <nav className="hidden items-center gap-6 text-sm text-[#a9bbb4] md:flex">
            <a href="#how" className="transition-colors hover:text-[#edebe3]">How it works</a>
            <a href="#portals" className="transition-colors hover:text-[#edebe3]">Portals</a>
            <a href="#trust" className="transition-colors hover:text-[#edebe3]">Trust</a>
          </nav>
          <Button
            size="lg"
            className="h-11 rounded-xl bg-[#c05a2e] text-[#fbf7ef] hover:bg-[#b85433]"
            onClick={() => setScreen("auth")}
          >
            Enter Demo
            <ArrowRight className="size-4" aria-hidden />
          </Button>
        </div>
      </header>

      {/* ── Hero ────────────────────────────────────────────────────────── */}
      <section id="top" className="relative z-10 mx-auto w-full max-w-6xl px-4 pt-16 pb-20 md:pt-24 md:pb-28">
        <div className="grid items-center gap-12 lg:grid-cols-[1.05fr_.95fr]">
          <div className="min-w-0">
            <div className="mb-5 flex flex-wrap items-center gap-3">
              <SyntheticChip />
              <Badge
                variant="outline"
                className="border-[#3a5c50]/60 bg-[#3a5c50]/20 text-[#a9bbb4]"
              >
                Blueprint v21.2.10 · L1 Synthetic MVP
              </Badge>
            </div>
            <h1 className="font-display text-4xl leading-[1.05] font-extrabold tracking-tight sm:text-5xl lg:text-6xl">
              The coordination layer for{" "}
              <span className="text-gradient-brand">multi-party trade</span>.
            </h1>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-[#a9bbb4] sm:text-lg">
              SGTX connects commercial obligations, documents, quality evidence,
              logistics, customs references and trade payable context in one
              governed transaction context — provider-neutral, non-custodial,
              every event auditable.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Button
                size="lg"
                className="h-11 rounded-xl px-6"
                onClick={() => setScreen("auth")}
              >
                Launch the Demo
                <ArrowRight className="size-4" aria-hidden />
              </Button>
              <a href="#how">
                <Button size="lg" variant="outline" className="h-11 rounded-xl px-6">
                  How it works
                </Button>
              </a>
            </div>
            <p className="mt-6 font-mono text-xs leading-relaxed text-[#6b8f85]">
              Running example — Egypt → Germany frozen strawberries · HS 0811.10 ·
              invoice USD 45,000 · USTN SGTX-EG-26-F3A-1
            </p>
          </div>

          {/* Product mock: one governed trade context */}
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: "easeOut" }}
            className="relative min-w-0"
          >
            <div className="glass relative rounded-2xl p-5 shadow-lift">
              <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-4">
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold tracking-[0.18em] text-[#6b8f85] uppercase">
                    Universal Single Trade Number
                  </p>
                  <p className="mt-1 font-mono text-lg font-medium text-[#edebe3]">
                    SGTX-EG-26-F3A-1
                  </p>
                </div>
                <StatusBadge status="ACTIVE" />
              </div>
              <dl className="mt-4 space-y-2.5 text-sm">
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-[#a9bbb4]">Parties</dt>
                  <dd className="truncate text-right font-medium">
                    Rhein Fresh <span className="text-[#c05a2e]">→</span> Delta Frozen Foods
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-[#a9bbb4]">Commodity</dt>
                  <dd className="truncate text-right">Frozen strawberries, IQF grade A</dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-[#a9bbb4]">Value</dt>
                  <dd className="font-mono text-right">USD 45,000.00</dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-[#a9bbb4]">Route</dt>
                  <dd className="text-right">EGDAM Damietta → DEHAM Hamburg</dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt className="shrink-0 text-[#a9bbb4]">Obligations</dt>
                  <dd className="flex flex-wrap justify-end gap-1.5">
                    <StatusBadge status="SATISFIED_RECORDED" compact />
                    <StatusBadge status="DUE" compact />
                    <StatusBadge status="REVIEW_REQUIRED" compact />
                  </dd>
                </div>
              </dl>
              <div className="mt-5 rounded-xl border border-white/10 bg-black/20 p-3">
                <p className="mb-2 text-[10px] font-semibold tracking-[0.18em] text-[#6b8f85] uppercase">
                  Workflow phase
                </p>
                <PhaseIndicator phase={6} className="[&_ol]:text-[#a9bbb4]" />
              </div>
              <p className="mt-4 border-t border-white/10 pt-3 text-[11px] leading-relaxed text-[#6b8f85]">
                SGTX assembles non-submittable payable data only. Payment orders
                are created solely by the provider simulators (§13).
              </p>
            </div>

            {/* Floating stat chips */}
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {FLOAT_STATS.map((stat, i) => (
                <motion.div
                  key={stat}
                  animate={{ y: [0, -8, 0] }}
                  transition={{ duration: 6, repeat: Infinity, ease: "easeInOut", delay: i * 0.9 }}
                  className="glass flex items-center gap-2.5 rounded-xl px-3.5 py-3 text-xs font-medium text-[#edebe3]"
                >
                  <span className="status-dot" data-tone="success" aria-hidden />
                  {stat}
                </motion.div>
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      {/* ── How SGTX works ──────────────────────────────────────────────── */}
      <section id="how" className="relative z-10 border-t border-white/10 bg-black/20">
        <div className="mx-auto max-w-6xl px-4 py-16 md:py-20">
          <p className="text-xs font-semibold tracking-[0.2em] text-[#c05a2e] uppercase">
            How SGTX works
          </p>
          <h2 className="mt-3 font-display text-2xl font-bold sm:text-3xl">
            One governed context. Four deterministic steps.
          </h2>
          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {HOW_IT_WORKS.map((step, i) => (
              <motion.div
                key={step.title}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-40px" }}
                transition={{ duration: 0.4, delay: i * 0.08 }}
                className="glass card-hover rounded-2xl p-5"
              >
                <span className="grid size-10 place-items-center rounded-xl bg-[#254441]/60 text-[#edebe3]">
                  <step.icon className="size-5" aria-hidden />
                </span>
                <p className="mt-4 font-mono text-[10px] text-[#6b8f85]">
                  STEP {i + 1}
                </p>
                <h3 className="mt-1 font-display text-base font-bold">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#a9bbb4]">{step.body}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Portals grid ────────────────────────────────────────────────── */}
      <section id="portals" className="relative z-10">
        <div className="mx-auto max-w-6xl px-4 py-16 md:py-20">
          <p className="text-xs font-semibold tracking-[0.2em] text-[#c05a2e] uppercase">
            Portals
          </p>
          <h2 className="mt-3 font-display text-2xl font-bold sm:text-3xl">
            Twelve participant roles, one shared record.
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#a9bbb4]">
            Each portal sees only what its role requires (§3.2). A participant
            signs into its own workspace; nobody sees the whole board.
          </p>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {PORTAL_ORDER.map((p) => {
              const meta = PORTALS[p];
              return (
                <div
                  key={p}
                  className="card-hover flex flex-col rounded-2xl border border-white/10 bg-black/25 p-4"
                >
                  <span
                    className="grid size-9 place-items-center rounded-lg"
                    style={{ backgroundColor: `${meta.color}66`, color: "#edebe3" }}
                  >
                    <meta.icon className="size-4.5" aria-hidden />
                  </span>
                  <h3 className="mt-3 font-display text-sm font-bold">{meta.label}</h3>
                  <p className="mt-1.5 flex-1 text-xs leading-relaxed text-[#a9bbb4]">{meta.blurb}</p>
                  <Link
                    href={`/join?portal=${PORTAL_WIZARD_KEYS[p]}`}
                    className="mt-3 inline-flex items-center gap-1 self-start rounded-full border border-[#c05a2e]/40 bg-[#c05a2e]/10 px-3 py-1.5 text-[11px] font-semibold text-[#edebe3] transition-colors hover:bg-[#c05a2e]/25"
                  >
                    Join this portal
                    <span aria-hidden>→</span>
                  </Link>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── Trust strip ─────────────────────────────────────────────────── */}
      <section id="trust" className="relative z-10 border-t border-white/10 bg-black/20">
        <div className="mx-auto max-w-6xl px-4 py-12">
          <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
            <span className="flex items-center gap-2 text-sm font-semibold text-[#edebe3]">
              <ShieldCheck className="size-5 text-[#c05a2e]" aria-hidden />
              Trust architecture
            </span>
            {TRUST_POINTS.map((point) => (
              <span key={point} className="flex items-center gap-2 text-sm text-[#a9bbb4]">
                <span className="status-dot" data-tone="info" aria-hidden />
                {point}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* ── Footer (sticky bottom via mt-auto) ──────────────────────────── */}
      <footer className="relative z-10 mt-auto border-t border-white/10 bg-[#0a120f]">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 md:flex-row md:items-start md:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              <Image
                src="/brand/jozour-sgtx-lockup.png"
                alt="JOZOUR SGTX"
                width={140}
                height={28}
                className="h-7 w-auto"
              />
            </div>
            <p className="mt-4 max-w-md text-xs leading-relaxed text-[#6b8f85]">
              © 2026 JOZOUR, LLC — SGTX is operated by JOZOUR. Synthetic
              demonstration data only. No real parties, payments or networks.
            </p>
            <p className="mt-2 max-w-md text-xs leading-relaxed text-[#6b8f85]">
              Preparation and controlled proof of concept — not
              production-authorized.
            </p>
          </div>
          <nav className="flex flex-col gap-2 text-sm text-[#a9bbb4]">
            <a href="#how" className="transition-colors hover:text-[#edebe3]">How it works</a>
            <a href="#portals" className="transition-colors hover:text-[#edebe3]">Portals</a>
            <a href="#trust" className="transition-colors hover:text-[#edebe3]">Trust</a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
