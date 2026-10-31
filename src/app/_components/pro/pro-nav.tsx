"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — PRO NAVIGATION (institutional light theme)
// ═══════════════════════════════════════════════════════════════════════════════
// Professional sticky header: typographic wordmark, quiet text links, a single
// emerald primary action. Preserves every behavior of the previous cinematic
// nav — section scroll targets, ⌘K command-palette event, and /join routing.

import { useState, useEffect, useSyncExternalStore } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Menu, X, Command, ArrowRight } from "lucide-react";

interface ProNavProps {
  onExplorePortals: () => void;
  onNavigate: (route: string) => void;
}

const NAV_LINKS = [
  { label: "Why", target: "why" },
  { label: "How", target: "how" },
  { label: "Portals", target: "portals" },
  { label: "Access", target: "access" },
];

// ─── SSR-safe platform detection (⌘ vs Ctrl) ────────────────────────────────
// `navigator.platform` is browser-only. Reading it through
// useSyncExternalStore (server snapshot = null) is the canonical React 19
// pattern: no hydration mismatch, no setState-in-effect.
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

  const openCommandPalette = () => {
    if (typeof window === "undefined") return;
    // The global Command Palette (layout.tsx) listens for this event —
    // same path as its own Cmd+K / Ctrl+K keydown binding.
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
        className={`fixed inset-x-0 top-0 z-50 transition-[background-color,border-color,backdrop-filter] duration-300 ${
          scrolled
            ? "border-b border-stone-200/80 bg-white/85 backdrop-blur-xl"
            : "border-b border-transparent bg-transparent"
        }`}
      >
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6 lg:px-8">
          {/* Wordmark — typographic mark (PNG brand logo lives on the dark footer) */}
          <button
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            className="flex items-center gap-2.5 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-600"
            aria-label="SGTX — back to top"
          >
            <span
              aria-hidden
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-stone-900 font-mono text-[13px] font-semibold text-white"
            >
              S
            </span>
            <span className="text-[16px] font-semibold tracking-[-0.01em] text-stone-900">
              SGTX
            </span>
          </button>

          {/* Desktop links — quiet text links */}
          <nav className="hidden items-center gap-7 md:flex" aria-label="Section navigation">
            {NAV_LINKS.map((link) => (
              <button
                key={link.target}
                onClick={() => scrollTo(link.target)}
                className="rounded text-[13.5px] font-medium text-stone-600 transition-colors hover:text-stone-900 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-600"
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
              className="hidden h-8 items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 text-stone-500 transition-all hover:border-stone-300 hover:text-stone-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 md:inline-flex"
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
              className="hidden items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-4 py-2 text-[13.5px] font-medium text-stone-700 transition-all hover:border-stone-300 hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 sm:inline-flex"
            >
              Explore Portals
            </button>

            <button
              onClick={() => onNavigate("/join")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-[13.5px] font-semibold text-white shadow-[0_1px_2px_rgba(6,95,70,0.25)] transition-colors hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
            >
              Request Access
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-stone-700 hover:bg-stone-100 md:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>
        </div>
      </motion.header>

      {/* Mobile drawer — light */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="fixed inset-0 z-[60] flex flex-col bg-white md:hidden"
          >
            <div className="flex h-16 items-center justify-between border-b border-stone-200 px-6">
              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-stone-900 font-mono text-[13px] font-semibold text-white"
                >
                  S
                </span>
                <span className="text-[16px] font-semibold tracking-[-0.01em] text-stone-900">
                  SGTX
                </span>
              </div>
              <button
                onClick={() => setMobileOpen(false)}
                className="rounded-lg p-2 text-stone-600 hover:bg-stone-100"
                aria-label="Close menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex flex-1 flex-col gap-1 p-6" aria-label="Mobile navigation">
              {NAV_LINKS.map((link) => (
                <button
                  key={link.target}
                  onClick={() => scrollTo(link.target)}
                  className="rounded-lg px-4 py-3.5 text-left text-[17px] font-medium text-stone-800 transition-colors hover:bg-stone-50"
                >
                  {link.label}
                </button>
              ))}
              <button
                onClick={() => {
                  openCommandPalette();
                  setMobileOpen(false);
                }}
                className="mt-3 flex items-center justify-between rounded-lg border border-stone-200 px-4 py-3.5 text-left text-[17px] font-medium text-stone-800"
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
                className="mt-2 rounded-lg border border-stone-200 px-4 py-3.5 text-left text-[17px] font-medium text-stone-800"
              >
                Explore Portals →
              </button>
              <button
                onClick={() => {
                  onNavigate("/join");
                  setMobileOpen(false);
                }}
                className="mt-2 rounded-lg bg-emerald-700 px-4 py-3.5 text-left text-[17px] font-semibold text-white"
              >
                Request Access
              </button>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
