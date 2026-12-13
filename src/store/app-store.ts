"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

/** Portal families (mirrors prisma Tenant.portalType + nav-config). */
export type PortalType =
  | "BUYER"
  | "SELLER"
  | "LAB"
  | "QC"
  | "LSP"
  | "SHIP"
  | "CBR"
  | "BANK"
  | "PFI"
  | "GOV"
  | "ADM"
  | "MP";

/** Demo session — synthetic identity of the signed-in participant. */
export interface SessionUser {
  userId: string;
  tenantId: string;
  tenantName: string;
  gtid: string;
  portalType: PortalType;
  userName: string;
  jobTitle: string;
}

export type Screen = "landing" | "auth" | "app";

/**
 * Workspace ids from src/lib/sgtx/workspace-config.ts (home/trades/ops/
 * money/trust/admin). Typed as a loose string here to avoid a store ↔
 * config import cycle; the canonical union lives in workspace-config.ts.
 */
export type WorkspaceId = string;

/** Trader mode for TRD tenants (BUY/SELL/DUAL) — Part 12G / dualMode portals. */
export type TraderMode = "BUY" | "SELL" | "DUAL" | null;

interface AppState {
  // ── L1 Synthetic MVP state (case cockpit generation) ──────────────────
  screen: Screen;
  session: SessionUser | null;
  selectedCaseId: string | null;
  activeNav: string;
  commandOpen: boolean;

  // ── Portal-generation state (247-tab WorkspaceShell/PortalShell) ──────
  // Restored 2026-12-13 (portal-audit session): the case-cockpit refactor
  // of this store dropped the fields below while the full portal experience
  // (WorkspaceShell → PortalShell → PortalContent, ~40 components) still
  // consumed them — /portal crashed with "Cannot read properties of
  // undefined (reading 'accent')" (WORKSPACE_MAP[activeWorkspace]). Both
  // generations now share this one store.
  activeTenantGtid: string | null;
  activeWorkspace: WorkspaceId;
  activeSubTab: string | null;
  activeUstn: string | null;
  activeUstnContext: string | null;
  traderMode: TraderMode;
  expertMode: boolean;
  worklistOpen: boolean;
  view: string | null; // cockpit surface ("trades" | "operations" | …)

  // ── L1 setters ────────────────────────────────────────────────────────
  setScreen: (s: Screen) => void;
  login: (u: SessionUser) => void;
  logout: () => void;
  selectCase: (id: string | null) => void;
  setActiveNav: (nav: string) => void;
  setCommandOpen: (b: boolean) => void;

  // ── Portal-generation setters ─────────────────────────────────────────
  enterPortal: (portalId: string, tenantGtid?: string) => void;
  setWorkspace: (ws: WorkspaceId) => void;
  setSubTab: (tabId: string | null) => void;
  setUstnContext: (ustn: string | null) => void;
  openTcc: (ustn: string) => void; // opens the Trade Command Center for a USTN
  closeTcc: () => void;
  setTraderMode: (m: TraderMode) => void;
  setExpertMode: (b: boolean) => void;
  setWorklistOpen: (b: boolean) => void;
  setView: (v: string | null) => void;
}

/**
 * Global SPA state. `session` + `screen` persist to localStorage
 * (key "sgtx-session") so a returning participant resumes in their portal.
 * Ephemeral state (selected case, nav, palette, workspace, TCC drawer) is
 * never persisted.
 */
export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      screen: "landing",
      session: null,
      selectedCaseId: null,
      activeNav: "home",
      commandOpen: false,

      activeTenantGtid: null,
      activeWorkspace: "home",
      activeSubTab: null,
      activeUstn: null,
      activeUstnContext: null,
      traderMode: null,
      expertMode: false,
      worklistOpen: false,
      view: null,

      setScreen: (s) => set({ screen: s }),

      login: (u) =>
        set({ session: u, screen: "app", selectedCaseId: null, activeNav: "home" }),

      logout: () =>
        set({
          session: null,
          screen: "landing",
          selectedCaseId: null,
          activeNav: "home",
          // also drop the portal-generation context on logout (never keep
          // one tenant's workspace state for the next participant)
          activeTenantGtid: null,
          activeSubTab: null,
          activeUstn: null,
          activeUstnContext: null,
          view: null,
        }),

      selectCase: (id) => set({ selectedCaseId: id }),

      setActiveNav: (nav) => set({ activeNav: nav }),

      setCommandOpen: (b) => set({ commandOpen: b }),

      enterPortal: (portalId, tenantGtid) =>
        set({
          activeWorkspace: "home",
          activeSubTab: null,
          ...(tenantGtid ? { activeTenantGtid: tenantGtid } : {}),
        }),

      setWorkspace: (ws) => set({ activeWorkspace: ws, activeSubTab: null }),

      setSubTab: (tabId) => set({ activeSubTab: tabId }),

      setUstnContext: (ustn) =>
        set({ activeUstn: ustn, activeUstnContext: ustn }),

      openTcc: (ustn) => set({ activeUstn: ustn, activeUstnContext: ustn }),

      closeTcc: () => set({ activeUstn: null }),

      setTraderMode: (m) => set({ traderMode: m }),

      setExpertMode: (b) => set({ expertMode: b }),

      setWorklistOpen: (b) => set({ worklistOpen: b }),

      setView: (v) => set({ view: v }),
    }),
    {
      name: "sgtx-session",
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ session: s.session, screen: s.screen }),
    },
  ),
);
