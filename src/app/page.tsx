"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — PROFESSIONAL LANDING PAGE (v5 — SGTX BRAND 2026 light)
// ═══════════════════════════════════════════════════════════════════════════════
// Simple, professional, billion-dollar-grade: typographic hero with a
// settlement-terminal data card, clean brand design system (light theme,
// token-driven — see globals.css :root), zero WebGL/aurora/carousel
// graphics. Data IS the design.
//
// Sections:
//   1. HERO      — slogan + settlement terminal card + stats strip
//   2. WHY       — 4 pain points → 4 SGTX advantages (stat cards)
//   3. HOW       — 3-step governed flow + platform stat strip
//   4. PORTALS   — 12 clickable portal tiles → Portal Launcher
//   5. ACCESS    — tinted CTA band + final metrics
//
// All deeper features (12 portals, 5 freight modes, cinematic surfaces,
// canonical architecture) remain accessible via:
//   • PortalLauncher modal — "Explore the 12 Portals" or any portal tile
//   • Command Palette — Cmd+K (⌘K badge in the nav)
//   • Custom events — sgtx:open-portal / sgtx:open-surface
// ═══════════════════════════════════════════════════════════════════════════════

import { useState, useCallback, useEffect } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { ProNav } from "./_components/pro/pro-nav";
import { ProHero } from "./_components/pro/pro-hero";
import { ProWhy, ProHow, ProPortals, ProCTA } from "./_components/pro/pro-sections";
import { ProCapabilities } from "./_components/pro/pro-capabilities";
import { ProProviderNetwork } from "./_components/pro/pro-provider-network";
import { ProGlobalTrade } from "./_components/pro/pro-global-trade";
import { ProFilm } from "./_components/pro/pro-film";
import { ProFooter } from "./_components/pro/pro-footer";

// ── PERFORMANCE: Lazy-load PortalLauncher ─────────────────────────────────
// PortalLauncher statically imports ALL 24 portal components (12 dashboards +
// 12 workflows = ~10K LOC). Lazy-loading keeps the portal bundle in a separate
// chunk that only loads when the user actually opens the launcher.
const PortalLauncher = dynamic(
  () => import("./_components/cinematic/portal-launcher").then((m) => m.PortalLauncher),
  {
    ssr: false,
    loading: () => null,
  }
);

// ── PERFORMANCE: Lazy-load the 5 surface modals ───────────────────────────
// Each surface modal is a large component (600-1600 LOC). They load on-demand
// when the user opens a surface via Cmd+K → "Open Surfaces" or custom events.
const AirFreightSurface = dynamic(() => import("./_components/cinematic/air-freight-surface").then((m) => m.AirFreightSurface), { ssr: false, loading: () => null });
const RoRoSurface = dynamic(() => import("./_components/cinematic/roro-surface").then((m) => m.RoRoSurface), { ssr: false, loading: () => null });
const MultiModalSurface = dynamic(() => import("./_components/cinematic/multimodal-surface").then((m) => m.MultiModalSurface), { ssr: false, loading: () => null });
const ReverseTradeSurface = dynamic(() => import("./_components/cinematic/reverse-trade-surface").then((m) => m.ReverseTradeSurface), { ssr: false, loading: () => null });
const CanonicalArchitectureSurface = dynamic(() => import("./_components/cinematic/canonical-architecture-surface").then((m) => m.CanonicalArchitectureSurface), { ssr: false, loading: () => null });
const ProviderNetworkSurface = dynamic(() => import("./_components/cinematic/provider-network-surface").then((m) => m.ProviderNetworkSurface), { ssr: false, loading: () => null });

export default function LandingPage() {
  const router = useRouter();
  const navigate = useCallback((route: string) => router.push(route), [router]);

  const [launcherOpen, setLauncherOpen] = useState(false);
  const [activePortal, setActivePortal] = useState<number>(1);
  const [openSurface, setOpenSurface] = useState<
    "air" | "roro" | "multimodal" | "reverse-trade" | "canonical" | "providers" | null
  >(null);

  const openPortal = useCallback((n: number) => {
    setActivePortal(n);
    setLauncherOpen(true);
  }, []);
  const openLauncher = useCallback(() => {
    setLauncherOpen(true);
  }, []);

  // Listen for sgtx:open-portal custom events from the Command Palette (Cmd+K)
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<number>).detail;
      if (typeof detail === "number" && detail >= 1 && detail <= 12) {
        openPortal(detail);
      }
    };
    window.addEventListener("sgtx:open-portal", handler);
    return () => window.removeEventListener("sgtx:open-portal", handler);
  }, [openPortal]);

  // Listen for sgtx:open-surface custom events from the Command Palette (Cmd+K)
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      if (detail === "air" || detail === "roro" || detail === "multimodal" || detail === "reverse-trade" || detail === "canonical" || detail === "providers") {
        setOpenSurface(detail);
      }
    };
    window.addEventListener("sgtx:open-surface", handler);
    return () => window.removeEventListener("sgtx:open-surface", handler);
  }, []);

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-hidden font-sans text-foreground">
      {/* Sticky professional nav — wordmark, section links, ⌘K, primary CTA */}
      <ProNav onExplorePortals={openLauncher} onNavigate={navigate} />

      {/* Main scroll content — 6 concise sections */}
      <main className="flex flex-1 flex-col">
        <ProHero onNavigate={navigate} onExplorePortals={openLauncher} />
        <ProFilm />
        <ProWhy />
        <ProHow onOpenLauncher={openLauncher} />
        <ProPortals onOpenPortal={openPortal} onOpenLauncher={openLauncher} />
        <ProProviderNetwork onOpenConsole={() => setOpenSurface("providers")} />
        <ProCapabilities onOpenSurface={(k) => setOpenSurface(k)} />
        <ProGlobalTrade />
        <ProCTA onNavigate={navigate} onOpenLauncher={openLauncher} />
      </main>

      {/* Sticky footer — tinted brand band */}
      <ProFooter onNavigate={navigate} />

      {/* Portal launcher overlay (accessible via portal tiles, "Explore the
          12 Portals", or Cmd+K) */}
      <PortalLauncher
        open={launcherOpen}
        activePortal={activePortal}
        onSelectPortal={setActivePortal}
        onClose={() => setLauncherOpen(false)}
      />

      {/* 5 surface modals + provider POC console (lazy-loaded, accessible via section CTA or Cmd+K → "Open Surfaces") */}
      <AirFreightSurface open={openSurface === "air"} onClose={() => setOpenSurface(null)} />
      <RoRoSurface open={openSurface === "roro"} onClose={() => setOpenSurface(null)} />
      <MultiModalSurface open={openSurface === "multimodal"} onClose={() => setOpenSurface(null)} />
      <ReverseTradeSurface open={openSurface === "reverse-trade"} onClose={() => setOpenSurface(null)} />
      <CanonicalArchitectureSurface open={openSurface === "canonical"} onClose={() => setOpenSurface(null)} />
      <ProviderNetworkSurface open={openSurface === "providers"} onClose={() => setOpenSurface(null)} />
    </div>
  );
}
