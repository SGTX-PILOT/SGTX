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

interface AppState {
  screen: Screen;
  session: SessionUser | null;
  selectedCaseId: string | null;
  activeNav: string;
  commandOpen: boolean;
  setScreen: (s: Screen) => void;
  login: (u: SessionUser) => void;
  logout: () => void;
  selectCase: (id: string | null) => void;
  setActiveNav: (nav: string) => void;
  setCommandOpen: (b: boolean) => void;
}

/**
 * Global SPA state. `session` + `screen` persist to localStorage
 * (key "sgtx-session") so a returning participant resumes in their portal.
 * Ephemeral state (selected case, nav, palette) is never persisted.
 */
export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      screen: "landing",
      session: null,
      selectedCaseId: null,
      activeNav: "home",
      commandOpen: false,

      setScreen: (s) => set({ screen: s }),

      login: (u) => set({ session: u, screen: "app", selectedCaseId: null, activeNav: "home" }),

      logout: () =>
        set({ session: null, screen: "landing", selectedCaseId: null, activeNav: "home" }),

      selectCase: (id) => set({ selectedCaseId: id }),

      setActiveNav: (nav) => set({ activeNav: nav }),

      setCommandOpen: (b) => set({ commandOpen: b }),
    }),
    {
      name: "sgtx-session",
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ session: s.session, screen: s.screen }),
    },
  ),
);
