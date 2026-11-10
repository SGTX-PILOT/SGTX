"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — PRO NAVIGATION (institutional light theme · polished)
// ═══════════════════════════════════════════════════════════════════════════════
// Professional sticky header:
//   • Typographic wordmark with a sovereign emerald corner accent
//   • Quiet text links with a refined underline-reveal hover
//   • ⌘K / Ctrl+K command palette badge
//   • Two-tier CTA: ghost "Explore Portals" + solid emerald "Request Access"
//   • Mobile: full-screen drawer with the same hierarchy
// Preserves every behavior of the previous nav: section scroll targets,
// sgtx:open-command-palette event, /join routing.

import { useState, useEffect, useSyncExternalStore } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Menu, X, Command, ArrowRight } from "lucide-react";

interface ProNavProps {
  onExplorePortals: () => void;
  onNavigate: (route: string) => void;
}

const NAV_LINKS = [
  { label: "Film", target: "film" },
  { label: "Why", target: "why" },
  { label: "How", target: "how" },
  { label: "Portals", target: "portals" },
  { label: "Surfaces", target: "capabilities" },
  { label: "Access", target: "access" },
];

// ─── SSR-safe platform detection (⌘ vs Ctrl) ────────────────────────────────
// `navigator.platform` is browser-only. Reading it through useSyncExternalStore
// (server snapshot = null) is the canonical React 19 pattern: no hydration
// mismatch, no setState-in-effect.
function subscribePlatform(): () => void {
  return () => {};
}
function getPlatformSnapshot(): string | null {
  if (typeof navigator === "undefined") return null;
  if (typeof navigator.platform !== "string") return null;
  return navigator.platform;
}
function getPlatformServerSnapshot(): string | null {
  return null;
}

export function ProNav({ onExplorePortals, onNavigate }: ProNavProps) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const platform = useSyncExternalStore(
    subscribePlatform,
    getPlatformSnapshot,
    getPlatformServerSnapshot,
  );
  // Default to Mac (⌘) until the client snapshot lands — keeps SSR HTML and
  // the first client render identical (no hydration mismatch).
  const isMac = platform === null ? true : platform.toLowerCase().includes("mac");

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Lock body scroll when the mobile drawer is open
  useEffect(() => {
    if (typeof document === "undefined") return;
    document.body.style.overflow = mobileOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);

  const openCommandPalette = () => {
    if (typeof window === "undefined") return;
    window.dispatchEvent(new CustomEvent("sgtx:open-command-palette"));
  };

  const ariaLabel = isMac ? "Open command palette (Cmd+K)" : "Open command palette (Ctrl+K)";

  const scrollTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
    setMobileOpen(false);
  };

  return (
    <>
      <motion.header
        initial={{ y: -64, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
        className={`fixed inset-x-0 top-0 z-50 transition-[background-color,border-color,backdrop-filter,box-shadow] duration-300 ${
          scrolled
            ? "border-b border-stone-200/80 bg-white/85 backdrop-blur-xl shadow-[0_1px_0_rgba(28,25,23,0.04),0_8px_24px_-12px_rgba(28,25,23,0.12)]"
            : "border-b border-transparent bg-white/40 backdrop-blur-md"
        }`}
      >
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6 lg:px-8">
          {/* Wordmark — typographic mark with sovereign emerald corner accent */}
          <button
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            className="pro-focus group flex items-center gap-2.5 rounded-lg"
            aria-label="SGTX — back to top"
          >
            <span
              aria-hidden
              className="relative flex h-8 w-8 items-center justify-center overflow-hidden rounded-lg bg-stone-900 font-mono text-[13px] font-semibold text-white shadow-[0_1px_2px_rgba(28,25,23,0.25)] transition-transform duration-300 group-hover:scale-[1.04]"
            >
              S
              <span
                aria-hidden
                className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-white"
              />
            </span>
            <span className="text-[16px] font-semibold tracking-[-0.01em] text-stone-900">
              SGTX
            </span>
            <span
              aria-hidden
              className="hidden font-mono text-[9px] font-medium uppercase tracking-[0.22em] text-stone-400 sm:inline"
            >
              Sovereign Trade
            </span>
          </button>

          {/* Desktop links — quiet text links with underline reveal */}
          <nav className="hidden items-center gap-7 md:flex" aria-label="Section navigation">
            {NAV_LINKS.map((link) => (
              <button
                key={link.target}
                onClick={() => scrollTo(link.target)}
                className="pro-link pro-focus rounded-sm text-[13.5px] font-medium text-stone-600 transition-colors hover:text-stone-900"
              >
                {link.label}
              </button>
            ))}
          </nav>

          {/* Actions */}
          <div className="flex items-center gap-2">
            {/* ⌘K / Ctrl+K command palette badge */}
            <button
              type="button"
              onClick={openCommandPalette}
              aria-label={ariaLabel}
              title={isMac ? "Open command palette (Cmd+K)" : "Open command palette (Ctrl+K)"}
              className="pro-focus hidden h-8 items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 text-stone-500 transition-all hover:border-stone-300 hover:text-stone-700 hover:shadow-[0_1px_2px_rgba(28,25,23,0.06)] md:inline-flex"
            >
              {isMac ? (
                <Command className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <span className="text-[10px] font-semibold tracking-wide" aria-hidden="true">
                  Ctrl
                </span>
              )}
              <span className="text-[12px] font-semibold tracking-wide" aria-hidden="true">
                K
              </span>
              <span className="sr-only">{isMac ? "Command K" : "Control K"}</span>
            </button>

            <button
              onClick={onExplorePortals}
              className="pro-focus hidden items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-4 py-2 text-[13.5px] font-medium text-stone-700 transition-all hover:border-stone-300 hover:bg-stone-50 hover:shadow-[0_1px_2px_rgba(28,25,23,0.06)] sm:inline-flex"
            >
              Explore Portals
            </button>

            <button
              onClick={() => onNavigate("/join")}
              className="pro-focus group inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-[13.5px] font-semibold text-white shadow-[0_1px_2px_rgba(6,95,70,0.25),0_4px_12px_-4px_rgba(6,95,70,0.18)] transition-all hover:bg-emerald-800 hover:shadow-[0_1px_2px_rgba(6,95,70,0.3),0_8px_20px_-6px_rgba(6,95,70,0.32)]"
            >
              Request Access
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </button>

            <button
              onClick={() => setMobileOpen(true)}
              className="pro-focus rounded-lg p-2 text-stone-700 transition-colors hover:bg-stone-100 md:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>
        </div>
      </motion.header>

      {/* Mobile drawer — full-screen light, slide-in */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="fixed inset-0 z-[60] flex flex-col bg-white md:hidden"
          >
            <motion.div
              initial={{ y: -16, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -16, opacity: 0 }}
              transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
              className="flex h-16 items-center justify-between border-b border-stone-200 px-6"
            >
              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden
                  className="relative flex h-8 w-8 items-center justify-center rounded-lg bg-stone-900 font-mono text-[13px] font-semibold text-white"
                >
                  S
                  <span
                    aria-hidden
                    className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-white"
                  />
                </span>
                <span className="text-[16px] font-semibold tracking-[-0.01em] text-stone-900">
                  SGTX
                </span>
              </div>
              <button
                onClick={() => setMobileOpen(false)}
                className="pro-focus rounded-lg p-2 text-stone-600 transition-colors hover:bg-stone-100"
                aria-label="Close menu"
              >
                <X className="h-5 w-5" />
              </button>
            </motion.div>
            <nav className="flex flex-1 flex-col gap-1 overflow-y-auto p-6" aria-label="Mobile navigation">
              <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-stone-400">
                Sections
              </div>
              {NAV_LINKS.map((link, i) => (
                <motion.button
                  key={link.target}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.05 + i * 0.04, duration: 0.3 }}
                  onClick={() => scrollTo(link.target)}
                  className="flex items-center justify-between rounded-lg px-4 py-3.5 text-left text-[17px] font-medium text-stone-800 transition-colors hover:bg-stone-50"
                >
                  <span>{link.label}</span>
                  <span className="font-mono text-[11px] text-stone-300">
                    0{i + 1}
                  </span>
                </motion.button>
              ))}

              <div className="mt-6 font-mono text-[10px] uppercase tracking-[0.22em] text-stone-400">
                Quick actions
              </div>
              <button
                onClick={() => {
                  openCommandPalette();
                  setMobileOpen(false);
                }}
                className="mt-1 flex items-center justify-between rounded-lg border border-stone-200 px-4 py-3.5 text-left text-[17px] font-medium text-stone-800 transition-colors hover:bg-stone-50"
              >
                <span>Command Palette</span>
                <span className="font-mono text-xs text-stone-500">
                  {isMac ? "⌘K" : "Ctrl K"}
                </span>
              </button>
              <button
                onClick={() => {
                  onExplorePortals();
                  setMobileOpen(false);
                }}
                className="mt-2 flex items-center justify-between rounded-lg border border-stone-200 px-4 py-3.5 text-left text-[17px] font-medium text-stone-800 transition-colors hover:bg-stone-50"
              >
                <span>Explore Portals</span>
                <ArrowRight className="h-4 w-4 text-stone-400" aria-hidden="true" />
              </button>
              <button
                onClick={() => {
                  onNavigate("/join");
                  setMobileOpen(false);
                }}
                className="pro-focus mt-2 flex items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-3.5 text-center text-[17px] font-semibold text-white shadow-[0_4px_12px_-4px_rgba(6,95,70,0.3)]"
              >
                Request Access
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
