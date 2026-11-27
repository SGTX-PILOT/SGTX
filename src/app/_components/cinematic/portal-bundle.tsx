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
//
// CRITICAL FIX (2026-10-17): Each portal component uses a NAMED export, not a
// default export. The previous `lazy(() => import(...))` form expected a
// default export, so React received `undefined` and the PortalLauncher
// crashed with "Element type is invalid. Received a promise that returns
// something other than a class or function." We now wrap each import in a
// `.then(m => ({ default: m.NamedExport }))` so React's lazy loader sees a
// valid default-exported component. This unblocks all 12 portals.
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

// `lazy` now accepts a loader that resolves to a module with a NAMED export,
// then re-shapes it into the { default: Component } shape that next/dynamic
// expects. This is the minimum change needed to support named-export modules
// without touching all 24 portal files.
const lazy = <T,>(loader: () => Promise<any>, named: string): ComponentType =>
  dynamic(() => loader().then((m) => ({ default: m[named] as ComponentType })), {
    ssr: false,
    loading: () => <PortalLoading />,
  });

export interface PortalBundleEntry {
  dashboard: ComponentType;
  workflow: ComponentType;
}

export const PORTAL_BUNDLE: Record<number, PortalBundleEntry> = {
  1: {
    dashboard: lazy(() => import("../landing/portal-dashboard-buyer"), "BuyerPortalDashboard"),
    workflow: lazy(() => import("../landing/portal-workflow-buyer"), "BuyerPortalWorkflow"),
  },
  2: {
    dashboard: lazy(() => import("../landing/portal-dashboard-seller"), "SellerPortalDashboard"),
    workflow: lazy(() => import("../landing/portal-workflow-seller"), "SellerPortalWorkflow"),
  },
  3: {
    dashboard: lazy(() => import("../landing/portal-dashboard-lsp"), "LspPortalDashboard"),
    workflow: lazy(() => import("../landing/portal-workflow-lsp"), "LspPortalWorkflow"),
  },
  4: {
    dashboard: lazy(() => import("../landing/portal-dashboard-ship"), "ShipPortalDashboard"),
    workflow: lazy(() => import("../landing/portal-workflow-ship"), "ShipPortalWorkflow"),
  },
  5: {
    dashboard: lazy(() => import("../landing/portal-dashboard-lab"), "LabPortalDashboard"),
    workflow: lazy(() => import("../landing/portal-workflow-lab"), "LabPortalWorkflow"),
  },
  6: {
    dashboard: lazy(() => import("../landing/portal-dashboard-qc"), "QcPortalDashboard"),
    workflow: lazy(() => import("../landing/portal-workflow-qc"), "QcPortalWorkflow"),
  },
  7: {
    dashboard: lazy(() => import("../landing/portal-dashboard-cbr"), "CbrPortalDashboard"),
    workflow: lazy(() => import("../landing/portal-workflow-cbr"), "CbrPortalWorkflow"),
  },
  8: {
    dashboard: lazy(() => import("../landing/portal-dashboard-fin"), "FinPortalDashboard"),
    workflow: lazy(() => import("../landing/portal-workflow-fin"), "FinPortalWorkflow"),
  },
  9: {
    dashboard: lazy(() => import("../landing/portal-dashboard-pfi"), "PfiPortalDashboard"),
    workflow: lazy(() => import("../landing/portal-workflow-pfi"), "PfiPortalWorkflow"),
  },
  10: {
    dashboard: lazy(() => import("../landing/portal-dashboard-gov"), "GovPortalDashboard"),
    workflow: lazy(() => import("../landing/portal-workflow-gov"), "GovPortalWorkflow"),
  },
  11: {
    dashboard: lazy(() => import("../landing/portal-dashboard-adm"), "AdmPortalDashboard"),
    workflow: lazy(() => import("../landing/portal-workflow-adm"), "AdmPortalWorkflow"),
  },
  12: {
    dashboard: lazy(() => import("../landing/portal-dashboard-mp"), "MpPortalDashboard"),
    workflow: lazy(() => import("../landing/portal-workflow-mp"), "MpPortalWorkflow"),
  },
};
