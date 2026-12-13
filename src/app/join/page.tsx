"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// /join route — SGTX Registration (SGTX BRAND 2026 — azure/navy token theme)
// ═══════════════════════════════════════════════════════════════════════════════
// Two registration surfaces:
//   • /join                      — the shared canonical RegistrationGateway
//                                  (v18 §4.3, all entity types)
//   • /join?portal={key}         — an INDIVIDUAL portal onboarding wizard
//                                  (blueprint directive 2026-12-13; Exporter
//                                  first — ?portal=exporter). Unknown keys
//                                  fall back to the shared gateway.
//
// Re-skinned to the unified brand token system (canvas painted by the root
// layout): official SgtxLogo + SgtxWordmark header + "Sign in" link, a
// glass-panel wizard container, and a footer with trust badges.
// ═══════════════════════════════════════════════════════════════════════════════

import { Suspense } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCockpitLocale } from "@/lib/cockpit/use-locale";
import { CheckCircle2 } from "lucide-react";
import { SgtxLogo, SgtxWordmark } from "@/components/sgtx/SgtxLogo";
import { getPortalWizard } from "@/lib/sgtx/identity/wizards/registry";

// Lazy-load to keep the /join route bundle small (Phase 6: route-level code splitting).
const RegistrationGateway = dynamic(
  () => import("@/components/sgtx/RegistrationGateway").then((m) => m.RegistrationGateway),
  {
    ssr: false,
    loading: () => (
      <div
        className="flex-1 flex items-center justify-center text-sm text-muted-foreground py-20"
        role="status"
        aria-live="polite"
      >
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
          Loading sovereign onboarding…
        </div>
      </div>
    ),
  },
);

// Lazy-load the individual portal wizard engine (client-only: RHF + crypto + localStorage).
const PortalWizard = dynamic(
  () => import("@/components/sgtx/wizards/PortalWizard").then((m) => m.PortalWizard),
  {
    ssr: false,
    loading: () => (
      <div
        className="flex items-center justify-center text-sm text-muted-foreground py-20"
        role="status"
        aria-live="polite"
      >
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
          Loading portal wizard…
        </div>
      </div>
    ),
  },
);

const TRUST_BADGES = [
  { label: "Ed25519", sub: "Signatures" },
  { label: "WasmEdge + OPA", sub: "Policy Engine" },
  { label: "Loom", sub: "Audit Ledger" },
  { label: "24/7", sub: "Governed" },
];

function JoinContent() {
  const { t, dir } = useCockpitLocale();
  const searchParams = useSearchParams();
  const wizard = getPortalWizard(searchParams.get("portal"));

  return (
    <div dir={dir} className="relative min-h-screen text-foreground overflow-x-hidden">
      {/* Backdrop (.bg-space blue-tinted canvas + .grid-overlay hairline grid) is
          painted once by the root layout for every route — no route-level layers. */}

      <div className="relative min-h-screen flex flex-col">
        {/* ═══ Top nav ═══ */}
        <header className="px-4 sm:px-6 pt-6">
          <div className="max-w-7xl mx-auto flex items-center justify-between">
            <Link
              href="/"
              className="flex items-center gap-2.5 group"
            >
              {/* Official brand mark + wordmark (Brand 2026) */}
              <SgtxLogo size={36} animated={false} />
              <SgtxWordmark className="h-5" />
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-[12px] font-medium bg-card border border-border text-foreground hover:border-primary/50 hover:bg-secondary/60 transition shadow-sm"
            >
              {t("join.alreadyOnboarded")}
            </Link>
          </div>
        </header>

        {/* ═══ Hero strip ═══ */}
        <section className="px-4 sm:px-6 pt-8 pb-4">
          <div className="max-w-3xl mx-auto text-center animate-fade-up">
            {wizard ? (
              <div
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold text-white mb-4"
                style={{ background: wizard.gradient }}
              >
                <span className="status-dot" aria-hidden />
                {wizard.name} · Portal #{wizard.portalNumber} · {wizard.totalSteps} Steps
              </div>
            ) : (
              <div className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] bg-secondary/60 border border-border text-muted-foreground backdrop-blur-sm mb-4">
                <span className="status-dot" aria-hidden />
                Sovereign Onboarding · 6 Steps · ~4 Minutes
              </div>
            )}
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-foreground leading-tight">
              {wizard ? (
                <>
                  Join the{" "}
                  <span style={{ color: wizard.accent }}>
                    {wizard.heroTitle.replace(/^Join SGTX as an?\s*/, "")}
                  </span>{" "}
                  Trade Operating System
                </>
              ) : (
                <>
                  Join the{" "}
                  <span className="text-primary">Sovereign</span>{" "}
                  Trade Operating System
                </>
              )}
            </h1>
            <p className="mt-3 text-sm text-muted-foreground max-w-xl mx-auto">
              {wizard
                ? wizard.heroSubtitle
                : "Tell us about your entity. We'll issue your GTID, generate your Ed25519 keypair, and route you to a sovereign sandbox portal — all in one sitting."}
            </p>
          </div>
        </section>

        {/* ═══ Registration wizard (wrapped in glass) ═══ */}
        <main className="flex-1 px-4 sm:px-6 pb-8">
          <div className="max-w-5xl mx-auto">
            <div className="glass-panel rounded-2xl p-4 sm:p-6 lg:p-8 animate-scale-in">
              {wizard ? (
                <PortalWizard definition={wizard} />
              ) : (
                <RegistrationGateway />
              )}
            </div>
          </div>
        </main>

        {/* ═══ Footer ═══ */}
        <footer className="px-4 sm:px-6 pb-6 pt-4 mt-auto">
          <div className="max-w-7xl mx-auto">
            <div className="h-px bg-gradient-to-r from-transparent via-primary/40 to-transparent mb-4" />
            <div className="flex flex-wrap items-center justify-center gap-2 mb-3">
              {TRUST_BADGES.map((b) => (
                <span key={b.label} className="inline-flex flex-wrap max-w-full items-center gap-1.5 rounded-full px-3 py-1.5 text-[10px] bg-secondary/60 border border-border text-muted-foreground backdrop-blur-sm">
                  <CheckCircle2 className="w-3 h-3 text-primary" aria-hidden />
                  <span className="font-semibold text-foreground/80">{b.label}</span>
                  <span className="text-muted-foreground">· {b.sub}</span>
                </span>
              ))}
            </div>
            <div className="flex flex-col sm:flex-row items-center justify-between gap-2 text-[10px] text-muted-foreground">
              <span>SGTX · Sovereign Governed Trade Execution · {t("footer.nonCustodial")}</span>
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center rounded-full px-2 py-1 text-[10px] bg-secondary/60 border border-border text-muted-foreground backdrop-blur-sm whitespace-nowrap">ISO 27001</span>
                <span className="inline-flex items-center rounded-full px-2 py-1 text-[10px] bg-secondary/60 border border-border text-muted-foreground backdrop-blur-sm whitespace-nowrap">GDPR Ready</span>
                <span className="inline-flex items-center rounded-full px-2 py-1 text-[10px] bg-secondary/60 border border-border text-muted-foreground backdrop-blur-sm whitespace-nowrap">FATF Aligned</span>
                <span className="inline-flex items-center rounded-full px-2 py-1 text-[10px] bg-secondary/60 border border-border text-muted-foreground backdrop-blur-sm whitespace-nowrap">Privacy by Design</span>
              </div>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}

export default function JoinPage() {
  // useSearchParams requires a Suspense boundary for prerendering.
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-sm text-muted-foreground" role="status" aria-live="polite">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
            Loading registration…
          </div>
        </div>
      }
    >
      <JoinContent />
    </Suspense>
  );
}
