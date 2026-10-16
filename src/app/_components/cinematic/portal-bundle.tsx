"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// PORTAL BUNDLE — lazy-loaded per-portal (NOT all-at-once)
// ═══════════════════════════════════════════════════════════════════════════════
// PERFORMANCE FIX: Previously, this file statically imported ALL 24 portal
// components (~14,200 LOC) at once, causing the PortalLauncher to be "very slow"
// when opened. Now each portal's dashboard + workflow is lazy-loaded via
// next/dynamic — only the SELECTED portal's component loads on demand.
//
// When the user selects "Buyer Portal", only portal-dashboard-buyer.tsx loads.
// The other 23 components stay unloaded until their portals are selected.
// Once loaded, React caches the component so switching back is instant.
// ═══════════════════════════════════════════════════════════════════════════════

import dynamic from "next/dynamic";
import type { ComponentType } from "react";

// Loading spinner shown while a portal component loads
const PortalLoading = () => (
  <div className="flex items-center justify-center h-full min-h-[400px] text-slate-500 text-[12px]">
    <div className="flex flex-col items-center gap-3">
      <div className="w-6 h-6 border-2 border-white/10 border-t-cyan-400 rounded-full animate-spin" />
      <span>Loading portal…</span>
    </div>
  </div>
);

const lazy = (loader: () => Promise<{ default: ComponentType }>) =>
  dynamic(loader, { ssr: false, loading: () => <PortalLoading /> });

export interface PortalBundleEntry {
  dashboard: ComponentType;
  workflow: ComponentType;
}

export const PORTAL_BUNDLE: Record<number, PortalBundleEntry> = {
  1: {
    dashboard: lazy(() => import("../landing/portal-dashboard-buyer")),
    workflow: lazy(() => import("../landing/portal-workflow-buyer")),
  },
  2: {
    dashboard: lazy(() => import("../landing/portal-dashboard-seller")),
    workflow: lazy(() => import("../landing/portal-workflow-seller")),
  },
  3: {
    dashboard: lazy(() => import("../landing/portal-dashboard-lsp")),
    workflow: lazy(() => import("../landing/portal-workflow-lsp")),
  },
  4: {
    dashboard: lazy(() => import("../landing/portal-dashboard-ship")),
    workflow: lazy(() => import("../landing/portal-workflow-ship")),
  },
  5: {
    dashboard: lazy(() => import("../landing/portal-dashboard-lab")),
    workflow: lazy(() => import("../landing/portal-workflow-lab")),
  },
  6: {
    dashboard: lazy(() => import("../landing/portal-dashboard-qc")),
    workflow: lazy(() => import("../landing/portal-workflow-qc")),
  },
  7: {
    dashboard: lazy(() => import("../landing/portal-dashboard-cbr")),
    workflow: lazy(() => import("../landing/portal-workflow-cbr")),
  },
  8: {
    dashboard: lazy(() => import("../landing/portal-dashboard-fin")),
    workflow: lazy(() => import("../landing/portal-workflow-fin")),
  },
  9: {
    dashboard: lazy(() => import("../landing/portal-dashboard-pfi")),
    workflow: lazy(() => import("../landing/portal-workflow-pfi")),
  },
  10: {
    dashboard: lazy(() => import("../landing/portal-dashboard-gov")),
    workflow: lazy(() => import("../landing/portal-workflow-gov")),
  },
  11: {
    dashboard: lazy(() => import("../landing/portal-dashboard-adm")),
    workflow: lazy(() => import("../landing/portal-workflow-adm")),
  },
  12: {
    dashboard: lazy(() => import("../landing/portal-dashboard-mp")),
    workflow: lazy(() => import("../landing/portal-workflow-mp")),
  },
};
