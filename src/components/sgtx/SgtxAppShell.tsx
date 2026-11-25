"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX APP SHELL 2026 — the renovated unified application shell
// (operator directive Part D, D4 + D5)
// ═══════════════════════════════════════════════════════════════════════════════
//
// One coherent shell for every cockpit route (/home, /trades, /operations,
// /money, /trust, /network, /admin). Mounted via a single flag-gated
// delegation in CockpitShell.tsx — so all 10 cockpit routes inherit the
// renovation without per-page edits, and route parity + permission parity +
// the existing session/i18n/RTL contracts are preserved exactly.
//
// Design:
//  - Sovereign institutional palette (deep navy ink + metallic gold accent +
//    restrained cyan for data) via the tokens appended to globals.css.
//  - Logical-property utilities throughout (ps-/pe-/ms-/me-/start-/end-) so
//    Arabic RTL mirrors automatically (Law #6 preserved).
//  - Sticky top bar (h-14) with workspace nav pills, ⌘K search trigger, inbox
//    (with live badge), theme toggle, the 2026/Legacy renovation switch, user
//    menu, and a mobile hamburger.
//  - Compact active-trade context chip when a USTN is threaded.
//  - Sticky footer (flex-col + flex-1 main — sits at the viewport bottom on
//    short pages, pushed down naturally on long pages).
//  - WCAG 2.2 AA: keyboard-navigable, focus-visible rings, aria labels on
//    icon-only buttons, ≥44px touch targets on mobile, reduced-motion honored.
//
// Data contracts preserved: GET /api/sgtx/dashboard?tenant= (inbox count),
// the session JWT via useSession, the locale via useCockpitLocale. No new API,
// no middleware/route-registry change, no security-sensitive code touched.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSession, signOut, fetchWithAuth } from "@/lib/cockpit/session";
import { useCockpitLocale } from "@/lib/cockpit/use-locale";
import { useAppStore } from "@/store/app-store";
import { useTheme } from "@/components/sgtx/ThemeProvider";
import { useUiRenovation } from "@/lib/ui/use-ui-renovation";
import { SgtxLogo } from "@/components/sgtx/SgtxLogo";
import { cn } from "@/lib/utils";
import {
  Home, Briefcase, Activity, DollarSign, ShieldCheck, Network, Settings,
  LogOut, Menu, X, Bell, Search, Sun, Moon, Inbox, ChevronDown, Command,
} from "lucide-react";

const NAV_ITEMS = [
  { href: "/home", key: "nav.home" as const, icon: Home },
  { href: "/trades", key: "nav.trades" as const, icon: Briefcase },
  { href: "/operations", key: "nav.operations" as const, icon: Activity },
  { href: "/money", key: "nav.money" as const, icon: DollarSign },
  { href: "/trust", key: "nav.trust" as const, icon: ShieldCheck },
  { href: "/network", key: "nav.network" as const, icon: Network },
] as const;

const ADMIN_ITEM = { href: "/admin", key: "nav.admin" as const, icon: Settings } as const;

interface AppShellProps {
  children: React.ReactNode;
  roleLabel?: string;
  tenantName?: string;
  showAdmin?: boolean;
}

export function SgtxAppShell({ children, roleLabel, tenantName, showAdmin }: AppShellProps) {
  const pathname = usePathname() || "/";
  const [mobileOpen, setMobileOpen] = useState(false);
  const [inboxOpen, setInboxOpen] = useState(false);
  const [userMenu, setUserMenu] = useState(false);
  const { payload } = useSession();
  const { t, dir } = useCockpitLocale();
  const { theme, toggleTheme } = useTheme();
  const { toggle: toggleRenovation } = useUiRenovation();
  const activeUstnContext = useAppStore((s) => s.activeUstnContext);
  const setUstnContext = useAppStore((s) => s.setUstnContext);
  const tenantGtid = payload?.tenantGtid;

  const items = showAdmin ? [...NAV_ITEMS, ADMIN_ITEM] : NAV_ITEMS;

  // ── Smart Inbox count (same contract as CockpitShell) ──────────────────────
  const inboxQuery = useQuery({
    queryKey: ["cockpit-inbox-count", tenantGtid],
    queryFn: async () => {
      if (!tenantGtid) return { count: 0, items: [] as any[] };
      try {
        const res = await fetchWithAuth(`/api/sgtx/dashboard?tenant=${encodeURIComponent(tenantGtid)}`);
        if (!res.ok) return { count: 0, items: [] as any[] };
        const d = await res.json();
        const items = d.inboxItems || d.inbox || [];
        return { count: items.length, items };
      } catch {
        return { count: 0, items: [] as any[] };
      }
    },
    enabled: !!tenantGtid,
    retry: false,
    staleTime: 30_000,
  });

  const inboxCount = inboxQuery.data?.count || 0;
  const inboxItems = inboxQuery.data?.items || [];

  const openPalette = () => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("sgtx:open-command-palette"));
    }
  };

  return (
    <div dir={dir} className="sgtx-shell-root relative min-h-screen flex flex-col">
      {/* ── Top bar ─────────────────────────────────────────────────────────── */}
      <header className="sgtx-shell-bar sticky top-0 z-40">
        <div className="flex items-center h-14 px-3 sm:px-4 gap-2 sm:gap-3 max-w-[1400px] mx-auto w-full">
          {/* Brand */}
          <Link href="/home" className="flex items-center gap-2 flex-shrink-0" aria-label="SGTX home">
            <SgtxLogo size={26} variant="icon" animated={false} glow={false} />
            <span className="font-[family-name:var(--font-display)] font-bold text-sm text-[var(--sgtx-ink)] hidden sm:block">SGTX</span>
          </Link>

          <div className="sgtx-divider w-px h-5 hidden md:block" />

          {/* Workspace nav (desktop) */}
          <nav className="hidden md:flex items-center gap-0.5" aria-label="Workspace navigation">
            {items.map((item) => {
              const active = pathname === item.href || pathname.startsWith(item.href + "/");
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  data-active={active}
                  className="sgtx-nav-pill"
                >
                  <Icon className="size-4 flex-shrink-0" />
                  <span className="hidden lg:inline">{t(item.key)}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex-1" />

          {/* Search trigger */}
          <button
            onClick={openPalette}
            className="hidden sm:inline-flex items-center gap-2 h-8 ps-3 pe-2 rounded-md border border-[var(--sgtx-hairline)] bg-[var(--sgtx-surface-raised)] text-[var(--sgtx-ink-faint)] hover:text-[var(--sgtx-ink)] hover:border-[var(--sgtx-hairline-strong)] transition-colors text-xs"
            aria-label="Open command palette"
          >
            <Search className="size-3.5" />
            <span className="hidden md:inline">{t("common.search") || "Search"}</span>
            <kbd className="hidden md:inline-flex items-center gap-0.5 ms-2 px-1.5 py-0.5 rounded border border-[var(--sgtx-hairline)] text-[10px] font-mono">
              <Command className="size-2.5" />K
            </kbd>
          </button>

          {/* Inbox */}
          <button
            onClick={() => setInboxOpen(true)}
            className="relative inline-flex items-center justify-center size-9 rounded-md text-[var(--sgtx-ink-soft)] hover:text-[var(--sgtx-ink)] hover:bg-[var(--sgtx-surface-sunken)] transition-colors"
            aria-label={`Inbox (${inboxCount} unread)`}
          >
            <Bell className="size-4" />
            {inboxCount > 0 && (
              <span className="absolute top-1 end-1 min-w-4 h-4 px-1 rounded-full bg-[var(--sgtx-rose)] text-white text-[10px] font-semibold flex items-center justify-center font-mono">
                {inboxCount > 99 ? "99+" : inboxCount}
              </span>
            )}
          </button>

          {/* Theme toggle */}
          <button
            onClick={toggleTheme}
            className="inline-flex items-center justify-center size-9 rounded-md text-[var(--sgtx-ink-soft)] hover:text-[var(--sgtx-ink)] hover:bg-[var(--sgtx-surface-sunken)] transition-colors"
            aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
          >
            {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </button>

          {/* 2026 / Legacy renovation switch */}
          <button
            onClick={toggleRenovation}
            className="sgtx-renovation-toggle"
            data-on="true"
            aria-label="Toggle renovated UI"
            title="Toggle between the 2026 renovated shell and the legacy shell"
          >
            2026
          </button>

          {/* User menu */}
          <div className="relative">
            <button
              onClick={() => setUserMenu((v) => !v)}
              className="inline-flex items-center gap-2 h-9 ps-2 pe-2 rounded-md hover:bg-[var(--sgtx-surface-sunken)] transition-colors"
              aria-label="User menu"
              aria-expanded={userMenu}
            >
              <span className="size-7 rounded-full bg-gradient-to-br from-[var(--sgtx-gold-bright)] to-[var(--sgtx-cyan)] flex items-center justify-center text-white text-xs font-bold">
                {(tenantName || roleLabel || "U").charAt(0).toUpperCase()}
              </span>
              <span className="hidden sm:block text-xs font-medium text-[var(--sgtx-ink)] max-w-[120px] truncate">
                {tenantName || roleLabel || "Operator"}
              </span>
              <ChevronDown className="size-3 text-[var(--sgtx-ink-faint)] hidden sm:block" />
            </button>
            {userMenu && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setUserMenu(false)} aria-hidden="true" />
                <div className="absolute end-0 mt-1 w-56 sgtx-card-raised shadow-[var(--sgtx-shadow-raised)] z-50 overflow-hidden">
                  <div className="px-3 py-2.5 border-b border-[var(--sgtx-hairline)]">
                    <div className="text-xs sgtx-label-caps">{roleLabel || "Operator"}</div>
                    <div className="text-sm font-medium text-[var(--sgtx-ink)] truncate">{tenantName || payload?.sub || "—"}</div>
                    {payload?.tenantGtid && (
                      <div className="text-[11px] text-[var(--sgtx-ink-faint)] font-mono mt-0.5 truncate">{payload.tenantGtid}</div>
                    )}
                  </div>
                  <Link href="/trust" onClick={() => setUserMenu(false)} className="flex items-center gap-2 px-3 h-9 text-sm text-[var(--sgtx-ink-soft)] hover:text-[var(--sgtx-ink)] hover:bg-[var(--sgtx-surface-sunken)] transition-colors">
                    <ShieldCheck className="size-4" /> {t("nav.trust")}
                  </Link>
                  <Link href="/portal" onClick={() => setUserMenu(false)} className="flex items-center gap-2 px-3 h-9 text-sm text-[var(--sgtx-ink-soft)] hover:text-[var(--sgtx-ink)] hover:bg-[var(--sgtx-surface-sunken)] transition-colors">
                    <Briefcase className="size-4" /> Full Portal View
                  </Link>
                  <button onClick={() => { setUserMenu(false); signOut(); }} className="w-full flex items-center gap-2 px-3 h-9 text-sm text-[var(--sgtx-rose)] hover:bg-[var(--sgtx-surface-sunken)] transition-colors border-t border-[var(--sgtx-hairline)]">
                    <LogOut className="size-4" /> {t("common.signOut") || "Sign out"}
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Mobile hamburger */}
          <button
            onClick={() => setMobileOpen(true)}
            className="md:hidden inline-flex items-center justify-center size-9 rounded-md text-[var(--sgtx-ink-soft)] hover:text-[var(--sgtx-ink)] hover:bg-[var(--sgtx-surface-sunken)] transition-colors"
            aria-label="Open navigation menu"
          >
            <Menu className="size-5" />
          </button>
        </div>

        {/* Active trade context chip */}
        {activeUstnContext && (
          <div className="border-t border-[var(--sgtx-hairline)] bg-[var(--sgtx-surface-sunken)]/50">
            <div className="flex items-center gap-2 h-9 px-3 sm:px-4 max-w-[1400px] mx-auto w-full text-xs">
              <span className="sgtx-label-caps">Active Trade</span>
              <span className="font-mono font-medium text-[var(--sgtx-ink)]">{activeUstnContext}</span>
              <button
                onClick={() => setUstnContext(null)}
                className="ms-auto inline-flex items-center gap-1 text-[var(--sgtx-ink-faint)] hover:text-[var(--sgtx-rose)] transition-colors"
                aria-label="Clear active trade context"
              >
                <X className="size-3" /> Clear
              </button>
            </div>
          </div>
        )}
      </header>

      {/* ── Main content ────────────────────────────────────────────────────── */}
      <main className="flex-1 w-full max-w-[1400px] mx-auto px-3 sm:px-6 py-5 sm:py-6">
        {children}
      </main>

      {/* ── Footer (sticky to bottom via flex-col + flex-1 main) ─────────────── */}
      <footer className="border-t border-[var(--sgtx-hairline)] bg-[var(--sgtx-surface-raised)]/50">
        <div className="max-w-[1400px] mx-auto w-full px-4 py-3 flex items-center justify-between text-xs text-[var(--sgtx-ink-faint)]">
          <span>SGTX — Sovereign Governed Trade Execution</span>
          <span className="font-mono">UI 2026 · R1</span>
        </div>
      </footer>

      {/* ── Mobile nav drawer ───────────────────────────────────────────────── */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div className="absolute inset-0 bg-[var(--sgtx-ink)]/40 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <div className="absolute inset-y-0 start-0 w-72 sgtx-shell-root sgtx-shell-rail flex flex-col">
            <div className="flex items-center justify-between h-14 px-3 border-b border-[var(--sgtx-hairline)] flex-shrink-0">
              <Link href="/home" onClick={() => setMobileOpen(false)} className="flex items-center gap-2">
                <SgtxLogo size={24} variant="icon" animated={false} glow={false} />
                <span className="font-[family-name:var(--font-display)] font-bold text-sm text-[var(--sgtx-ink)]">SGTX</span>
              </Link>
              <button onClick={() => setMobileOpen(false)} className="size-9 inline-flex items-center justify-center rounded-md text-[var(--sgtx-ink-soft)] hover:bg-[var(--sgtx-surface-sunken)]" aria-label="Close menu">
                <X className="size-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-2 space-y-0.5">
              {items.map((item) => {
                const active = pathname === item.href || pathname.startsWith(item.href + "/");
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-3 px-3 h-11 rounded-md text-sm font-medium transition-colors",
                      active ? "bg-[var(--sgtx-surface-sunken)] text-[var(--sgtx-ink)]" : "text-[var(--sgtx-ink-soft)] hover:text-[var(--sgtx-ink)] hover:bg-[var(--sgtx-surface-sunken)]",
                    )}
                  >
                    <Icon className="size-4 flex-shrink-0" />
                    {t(item.key)}
                  </Link>
                );
              })}
            </nav>
          </div>
        </div>
      )}

      {/* ── Inbox drawer (simplified slide-over) ─────────────────────────────── */}
      {inboxOpen && (
        <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Inbox">
          <div className="absolute inset-0 bg-[var(--sgtx-ink)]/40 backdrop-blur-sm" onClick={() => setInboxOpen(false)} />
          <div className="absolute inset-y-0 end-0 w-full max-w-md sgtx-shell-root sgtx-shell-rail flex flex-col">
            <div className="flex items-center justify-between h-14 px-4 border-b border-[var(--sgtx-hairline)] flex-shrink-0">
              <div className="flex items-center gap-2">
                <Inbox className="size-4 text-[var(--sgtx-ink-soft)]" />
                <span className="font-semibold text-sm text-[var(--sgtx-ink)]">{t("nav.inbox") || "Inbox"}</span>
                {inboxCount > 0 && <span className="text-xs text-[var(--sgtx-ink-faint)]">({inboxCount})</span>}
              </div>
              <button onClick={() => setInboxOpen(false)} className="size-9 inline-flex items-center justify-center rounded-md text-[var(--sgtx-ink-soft)] hover:bg-[var(--sgtx-surface-sunken)]" aria-label="Close inbox">
                <X className="size-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {inboxItems.length === 0 ? (
                <div className="text-center py-16 text-[var(--sgtx-ink-faint)] text-sm">
                  <Bell className="size-8 mx-auto mb-3 opacity-40" />
                  No pending notifications
                </div>
              ) : (
                inboxItems.slice(0, 50).map((item: any, i: number) => (
                  <div key={item.id || i} className="sgtx-card-sunken p-3">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-sm font-medium text-[var(--sgtx-ink)] truncate">{item.title || item.subject || item.type || "Notification"}</span>
                      {item.priority === "high" && <span className="sgtx-status-dot bg-[var(--sgtx-rose)] flex-shrink-0" />}
                    </div>
                    {item.body && <p className="text-xs text-[var(--sgtx-ink-soft)] line-clamp-2">{item.body}</p>}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default SgtxAppShell;
