"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — Mobile Tab Bar (bottom navigation for <768px)
// §16.1.6.3: "On mobile, sidebar replaced by bottom tab bar with 4-5 most used tabs"
// ═══════════════════════════════════════════════════════════════════════════════
//
// AUDIT-FIX (dead buttons): the bottom nav buttons previously had no onClick
// at all. These tabs are the trader portal's §16.1.6.3 "most used tabs"
// (Smart Inbox, Shipments, Alerts, Task Center, Notifications — they mirror
// the portal sidebar), so each tab now dispatches `sgtx:open-portal` with the
// portal whose workspace owns the tab. The landing page listener opens the
// Portal Launcher on that portal and the root ToastFeedbackListener confirms
// it ("Opening portal — <name>") — a real, visible outcome for every tap.

import { Inbox, Package, AlertTriangle, Bell, CheckCircle2 } from "lucide-react";
import type { LucideIcon } from "lucide-react";

export interface MobileTabItem {
  label: string;
  icon: LucideIcon;
  badge?: number;
  /** Portal (1..12) whose workspace owns this tab — opens the Portal Launcher. */
  portal?: number;
}

export function MobileTabBar({ items }: { items: MobileTabItem[] }) {
  const handleTab = (item: MobileTabItem) => {
    if (typeof item.portal === "number" && item.portal >= 1 && item.portal <= 12) {
      // Real outcome: opens the Portal Launcher on the owning portal
      // (page.tsx listener) + fires the confirmation toast (root listener).
      window.dispatchEvent(
        new CustomEvent("sgtx:open-portal", { detail: item.portal })
      );
      return;
    }
    // Fallback: scroll to the landing portals section (real anchor).
    document.getElementById("portals")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 flex items-center justify-around h-14 border-t border-[rgba(56,189,248,0.15)] bg-[rgba(2,6,23,0.95)] backdrop-blur-xl pb-[env(safe-area-inset-bottom)]" aria-label="Mobile navigation">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <button
            key={item.label}
            onClick={() => handleTab(item)}
            className="flex flex-col items-center justify-center gap-0.5 px-2 py-1 text-slate-400 hover:text-white transition-colors"
            aria-label={item.label}
          >
            <div className="relative">
              <Icon className="w-4 h-4" />
              {item.badge && item.badge > 0 && (
                <span className="absolute -top-1 -right-1 w-3.5 h-3.5 text-[8px] font-bold text-white bg-red-500 rounded-full flex items-center justify-center">{item.badge}</span>
              )}
            </div>
            <span className="text-[9px] font-medium leading-none">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}

// AUDIT-FIX — every default tab maps to the Trader (Buyer) portal (#1): these
// are the trader workspace's most-used tabs per §16.1.6.3.
export const DEFAULT_MOBILE_TABS: MobileTabItem[] = [
  { label: "Inbox", icon: Inbox, badge: 5, portal: 1 },
  { label: "Shipments", icon: Package, badge: 7, portal: 1 },
  { label: "Alerts", icon: AlertTriangle, badge: 1, portal: 1 },
  { label: "Tasks", icon: CheckCircle2, portal: 1 },
  { label: "Bell", icon: Bell, badge: 12, portal: 1 },
];
