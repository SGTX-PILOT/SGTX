"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — PRO NAVIGATION (sovereign navy theme · polished)
// ═══════════════════════════════════════════════════════════════════════════════
// Professional sticky header:
//   • SGTX brand icon wordmark with the Sovereign Trade mono label
//   • Quiet text links with a refined underline-reveal hover
//   • ⌘K / Ctrl+K command palette badge
//   • Two-tier CTA: ghost "Explore Portals" + electric-blue "Request Access"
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
            ? "border-b border-white/10 bg-[#04060F]/85 backdrop-blur-xl shadow-[0_8px_24px_-12px_rgba(0,0,0,0.6)]"
            : "border-b border-transparent bg-[#04060F]/40 backdrop-blur-md"
        }`}
      >
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6 lg:px-8">
          {/* Wordmark — SGTX brand icon + wordmark + mono label */}
          <button
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            className="pro-focus group flex items-center gap-2.5 rounded-lg"
            aria-label="SGTX — back to top"
          >
            <img
              src="/brand/sgtx-icon-dark.png"
              alt=""
              aria-hidden
              className="h-9 w-9 object-contain"
            />
            <span className="text-[16px] font-semibold tracking-[0.02em] text-white">
              SGTX
            </span>
            <span
              aria-hidden
              className="hidden font-mono text-[9px] font-medium uppercase tracking-[0.22em] text-[#7A8CA6] sm:inline"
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
                className="pro-link pro-focus rounded-sm text-[13.5px] font-medium text-[#9FB0C0] transition-colors hover:text-white"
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
              className="pro-focus hidden h-8 items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.03] px-2.5 text-[#7A8CA6] transition-all hover:border-[#5FCBFF]/40 hover:text-[#9FB0C0] md:inline-flex"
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
              className="pro-focus hidden items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.03] px-4 py-2 text-[13.5px] font-medium text-slate-200 transition-all hover:border-[#5FCBFF]/40 hover:bg-white/[0.06] sm:inline-flex"
            >
              Explore Portals
            </button>

            <button
              onClick={() => onNavigate("/join")}
              className="pro-focus group inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#1E5BD6] to-[#3FA9FF] px-4 py-2 text-[13.5px] font-semibold text-white shadow-[0_0_24px_rgba(63,169,255,0.35)] transition-all hover:to-[#5FCBFF] hover:shadow-[0_0_24px_rgba(63,169,255,0.4)]"
            >
              Request Access
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </button>

            <button
              onClick={() => setMobileOpen(true)}
              className="pro-focus rounded-lg p-2 text-slate-200 transition-colors hover:bg-white/10 md:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>
        </div>
      </motion.header>

      {/* Mobile drawer — full-screen navy, slide-in */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="fixed inset-0 z-[60] flex flex-col bg-[#04060F] md:hidden"
          >
            <motion.div
              initial={{ y: -16, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -16, opacity: 0 }}
              transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
              className="flex h-16 items-center justify-between border-b border-white/10 px-6"
            >
              <div className="flex items-center gap-2.5">
                <img
                  src="/brand/sgtx-icon-dark.png"
                  alt=""
                  aria-hidden
                  className="h-8 w-8 object-contain"
                />
                <span className="text-[16px] font-semibold tracking-[0.02em] text-white">
                  SGTX
                </span>
              </div>
              <button
                onClick={() => setMobileOpen(false)}
                className="pro-focus rounded-lg p-2 text-[#9FB0C0] transition-colors hover:bg-white/10"
                aria-label="Close menu"
              >
                <X className="h-5 w-5" />
              </button>
            </motion.div>
            <nav className="flex flex-1 flex-col gap-1 overflow-y-auto p-6" aria-label="Mobile navigation">
              <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#5A6B85]">
                Sections
              </div>
              {NAV_LINKS.map((link, i) => (
                <motion.button
                  key={link.target}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.05 + i * 0.04, duration: 0.3 }}
                  onClick={() => scrollTo(link.target)}
                  className="flex items-center justify-between rounded-lg px-4 py-3.5 text-left text-[17px] font-medium text-slate-100 transition-colors hover:bg-white/[0.06]"
                >
                  <span>{link.label}</span>
                  <span className="font-mono text-[11px] text-[#47566E]">
                    0{i + 1}
                  </span>
                </motion.button>
              ))}

              <div className="mt-6 font-mono text-[10px] uppercase tracking-[0.22em] text-[#5A6B85]">
                Quick actions
              </div>
              <button
                onClick={() => {
                  openCommandPalette();
                  setMobileOpen(false);
                }}
                className="mt-1 flex items-center justify-between rounded-lg border border-white/10 px-4 py-3.5 text-left text-[17px] font-medium text-slate-100 transition-colors hover:bg-white/[0.06]"
              >
                <span>Command Palette</span>
                <span className="font-mono text-xs text-[#7A8CA6]">
                  {isMac ? "⌘K" : "Ctrl K"}
                </span>
              </button>
              <button
                onClick={() => {
                  onExplorePortals();
                  setMobileOpen(false);
                }}
                className="mt-2 flex items-center justify-between rounded-lg border border-white/10 px-4 py-3.5 text-left text-[17px] font-medium text-slate-100 transition-colors hover:bg-white/[0.06]"
              >
                <span>Explore Portals</span>
                <ArrowRight className="h-4 w-4 text-[#5A6B85]" aria-hidden="true" />
              </button>
              <button
                onClick={() => {
                  onNavigate("/join");
                  setMobileOpen(false);
                }}
                className="pro-focus mt-2 flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[#1E5BD6] to-[#3FA9FF] px-4 py-3.5 text-center text-[17px] font-semibold text-white shadow-[0_0_24px_rgba(63,169,255,0.35)] transition-all hover:to-[#5FCBFF] hover:shadow-[0_0_28px_rgba(63,169,255,0.45)]"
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
