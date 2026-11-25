"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// UI 2026 RENOVATION — feature-flag hook (operator directive Part D, D6)
// ═══════════════════════════════════════════════════════════════════════════════
//
// A localStorage-backed, cross-component SHARED toggle that switches the
// cockpit between the legacy shell (CockpitShell) and the renovated unified
// shell (SgtxAppShell). Default ON so the renovation is the presented
// experience; a "Toggle renovated UI" switch in SgtxAppShell lets the reviewer
// compare before/after without a deploy.
//
// Implementation: useSyncExternalStore over a shared localStorage key. This is
// the correct pattern for a flag read by multiple components (CockpitShell,
// home/page.tsx, SgtxAppShell) — a single source of truth, all instances
// re-render together when toggled, and React handles the SSR/client diff
// without a hydration mismatch (getServerSnapshot returns the default `true`;
// after hydration the real localStorage value applies via a suppressed re-render).

import { useSyncExternalStore, useCallback } from "react";

const STORAGE_KEY = "sgtx.ui.renovation";
const CHANGE_EVENT = "sgtx-ui-renovation-change";

function getSnapshot(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== "false";
  } catch {
    return true;
  }
}

function getServerSnapshot(): boolean {
  // SSR + first client render: default ON (renovated). After hydration,
  // useSyncExternalStore re-renders with the real localStorage value.
  return true;
}

export interface UiRenovationState {
  renovated: boolean;
  setRenovated: (v: boolean) => void;
  toggle: () => void;
}

export function useUiRenovation(): UiRenovationState {
  const subscribe = useCallback((cb: () => void) => {
    if (typeof window === "undefined") return () => {};
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY || e.key === null) cb();
    };
    const onCustom = () => cb();
    window.addEventListener("storage", onStorage);
    window.addEventListener(CHANGE_EVENT, onCustom);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(CHANGE_EVENT, onCustom);
    };
  }, []);

  const renovated = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const setRenovated = useCallback((v: boolean) => {
    try {
      localStorage.setItem(STORAGE_KEY, String(v));
    } catch {
      /* ignore */
    }
    // Same-tab notification (the `storage` event only fires in OTHER tabs).
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event(CHANGE_EVENT));
    }
  }, []);

  const toggle = useCallback(() => setRenovated(!getSnapshot()), [setRenovated]);

  return { renovated, setRenovated, toggle };
}
