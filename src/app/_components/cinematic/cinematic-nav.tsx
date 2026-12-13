"use client";

import { useState, useEffect, useSyncExternalStore } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Zap, Menu, X, Command } from "lucide-react";
// Only logo: sgtx-the-logo.png (from uploaded Gemini_Generated_Image_gyi1i8gyi1i8gyi1.jpg)
// All other logos deleted. This is the SOLE logo for the entire platform.

interface CinematicNavProps {
  onExplorePortals: () => void;
  onNavigate: (route: string) => void;
}

const NAV_LINKS = [
  { label: "Why", target: "why" },
  { label: "How", target: "how" },
  { label: "Access", target: "access" },
];

// ─── SSR-safe platform detection ─────────────────────────────────────
// `navigator.platform` is only available in the browser. Using
// `useSyncExternalStore` with a no-op `subscribe` is the canonical
// React pattern for reading browser-only values without causing
// hydration mismatches or "setState in effect" lint violations.
// The server snapshot returns `null` (we default to the Mac glyph ⌘
// server-side and re-render after hydration with the actual value).
function subscribePlatform(): () => void {
  // No external source to subscribe to — the platform string is
  // constant for the lifetime of the page. Returning a no-op keeps
  // useSyncExternalStore happy.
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

export function CinematicNav({ onExplorePortals, onNavigate }: CinematicNavProps) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  // `null` on the server + first client render (matches the server
  // snapshot exactly → no hydration mismatch). After mount,
  // `useSyncExternalStore` re-reads the client snapshot and returns
  // the real platform string (e.g. "MacIntel", "Win32", "Linux x86_64").
  const platform = useSyncExternalStore(
    subscribePlatform,
    getPlatformSnapshot,
    getPlatformServerSnapshot,
  );
  // Default to Mac (⌘) until the client snapshot lands — this keeps
  // the SSR HTML and the first client render identical.
  const isMac = platform === null ? true : platform.toLowerCase().includes("mac");

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const openCommandPalette = () => {
    if (typeof window === "undefined") return;
    // The Command Palette (Task 2-a) listens for this event and opens
    // itself — same path as the Cmd+K / Ctrl+K keydown it already binds.
    // Toast feedback (Task 2-c) also catches this event and shows a
    // transient hint toast.
    window.dispatchEvent(new CustomEvent("sgtx:open-command-palette"));
  };

  // ⌘ on Mac, "Ctrl" on Windows/Linux — matches the actual shortcut
  // the Command Palette listens for in its keydown handler.
  const ariaLabel = isMac ? "Open command palette (Cmd+K)" : "Open command palette (Ctrl+K)";

  const scrollTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
    setMobileOpen(false);
  };

  return (
    <>
      <motion.header
        initial={{ y: -80, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
        className={`fixed top-0 left-0 right-0 z-50 transition-all duration-500 ${
          scrolled
            ? "backdrop-blur-2xl bg-[rgba(3,6,15,0.75)] border-b border-white/[0.06]"
            : "bg-transparent border-b border-transparent"
        }`}
      >
        <div className="max-w-[1400px] mx-auto px-5 lg:px-8 h-16 lg:h-[68px] flex items-center justify-between">
          {/* Logo — EXACT from uploaded Gemini design (icon + SGTX text) */}
          <button onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} className="flex items-center hover:opacity-90 transition-opacity">
            <img src="/brand/jozour-sgtx-lockup-transparent.png" alt="SGTX — Sovereign Governed Trade Execution" className="h-10 lg:h-12 w-auto" style={{ filter: "drop-shadow(0 0 6px rgba(192,90,46,0.25))" }} />
          </button>

          {/* Desktop nav */}
          <nav className="hidden md:flex items-center gap-1" aria-label="Section navigation">
            {NAV_LINKS.map((link) => (
              <button key={link.target} onClick={() => scrollTo(link.target)}
                className="px-3.5 py-2 text-[13px] font-medium text-slate-300 hover:text-white rounded-full hover:bg-white/[0.06] transition-all">
                {link.label}
              </button>
            ))}
          </nav>

          {/* Actions */}
          <div className="flex items-center gap-2">
            <button onClick={onExplorePortals}
              className="hidden sm:flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-medium text-slate-200 rounded-full border border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.08] hover:border-white/[0.15] transition-all">
              Explore Portals
            </button>
            {/* ⌘K / Ctrl+K keyboard shortcut hint badge — opens the global
                Command Palette (Task 2-a). Hidden on mobile (the hamburger
                menu + hamburger drawer cover navigation there). The badge
                is a small pill that visually communicates the shortcut AND
                functions as a click target. */}
            <button
              type="button"
              onClick={openCommandPalette}
              aria-label={ariaLabel}
              title={isMac ? "Open command palette (Cmd+K)" : "Open command palette (Ctrl+K)"}
              className="hidden md:inline-flex items-center gap-1 h-8 px-2.5 rounded-full border border-white/[0.10] bg-white/[0.03] text-slate-300 hover:text-white hover:bg-white/[0.10] hover:border-emerald-400/40 hover:scale-[1.04] active:scale-[0.98] transition-all duration-200"
            >
              {isMac ? (
                // ⌘ glyph rendered with a Command icon for visual polish
                <Command className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
              ) : (
                <span className="text-[10px] font-semibold tracking-wide text-slate-400" aria-hidden="true">Ctrl</span>
              )}
              <span className="text-[12px] font-semibold tracking-wide text-slate-200" aria-hidden="true">
                K
              </span>
              <span className="sr-only">{isMac ? "Command K" : "Control K"}</span>
            </button>
            <button onClick={() => onNavigate("/join")}
              className="flex items-center gap-1.5 px-4 py-2 text-[13px] font-semibold text-white rounded-full transition-all hover:shadow-lg hover:shadow-blue-500/30"
              style={{ background: "linear-gradient(135deg, #3b82f6, #8b5cf6)" }}>
              <Zap className="w-3.5 h-3.5" /> Request Access
            </button>
            <button onClick={() => setMobileOpen(true)} className="md:hidden p-2 text-slate-200" aria-label="Open menu">
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>
      </motion.header>

      {/* Mobile drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] md:hidden bg-[rgba(3,6,15,0.96)] backdrop-blur-2xl flex flex-col"
          >
            <div className="h-16 flex items-center justify-between px-5 border-b border-white/[0.06]">
              <img src="/brand/jozour-sgtx-lockup-transparent.png" alt="SGTX — Sovereign Governed Trade Execution" className="h-9 w-auto" style={{ filter: "drop-shadow(0 0 6px rgba(192,90,46,0.25))" }} />
              <button onClick={() => setMobileOpen(false)} className="p-2 text-slate-300" aria-label="Close menu">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 flex flex-col gap-1 p-5">
              {NAV_LINKS.map((link) => (
                <button key={link.target} onClick={() => scrollTo(link.target)}
                  className="text-left px-4 py-3.5 text-lg font-medium text-slate-200 hover:text-white hover:bg-white/[0.05] rounded-xl transition-all">
                  {link.label}
                </button>
              ))}
              {/* Mobile gets a full-width Command Palette launcher pill so
                  tablet users still have a touch target (the desktop ⌘K
                  hint badge is hidden on mobile widths). */}
              <button
                onClick={() => { openCommandPalette(); setMobileOpen(false); }}
                className="mt-2 text-left px-4 py-3.5 text-lg font-semibold text-white rounded-xl border border-white/[0.08] bg-white/[0.04] flex items-center justify-between"
              >
                <span>Command Palette</span>
                <span className="text-xs font-mono text-slate-300">
                  {isMac ? "⌘K" : "Ctrl K"}
                </span>
              </button>
              <button onClick={() => { onExplorePortals(); setMobileOpen(false); }}
                className="mt-2 text-left px-4 py-3.5 text-lg font-semibold text-white rounded-xl"
                style={{ background: "linear-gradient(135deg, rgba(59,130,246,0.25), rgba(139,92,246,0.25))" }}>
                Explore Portals →
              </button>
              <button onClick={() => { onNavigate("/join"); setMobileOpen(false); }}
                className="mt-2 text-left px-4 py-3.5 text-lg font-semibold text-white rounded-xl"
                style={{ background: "linear-gradient(135deg, #3b82f6, #8b5cf6)" }}>
                Request Access
              </button>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
