"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — GLOBAL COMMAND PALETTE (Cmd+K / Ctrl+K)
// ═══════════════════════════════════════════════════════════════════════════════
// The fastest way to navigate the entire SGTX cinematic landing page — jump to
// any of the 5 sections, open any of the 12 portals, open any of the 5 surface
// modals, or trigger any common action.
//
// OPEN TRIGGERS:
//   • Cmd+K (Mac) / Ctrl+K (Windows/Linux)  — global keydown listener
//   • `window.dispatchEvent(new CustomEvent("sgtx:open-command-palette"))`
//     — programmatic (e.g. from a nav button)
//
// DISPATCHES (parent task wires listeners in page.tsx + sections):
//   • `sgtx:open-portal`    detail: 1..12  → PortalLauncher selects portal N
//   • `sgtx:open-surface`   detail: "air" | "roro" | "multimodal"
//                                          | "reverse-trade" | "canonical"
//
// VISUAL:
//   • Cinematic modal mirroring portal-launcher.tsx + the surface modals —
//     fixed inset, `bg-[rgba(2,4,12,0.85)] backdrop-blur-2xl`, scale-in
//     animation with ease [0.16, 1, 0.3, 1].
//   • Accent: EMERALD + CYAN BLEND (matches the Canonical Evidence section,
//     §19.134). NO blue or indigo as primary.
//   • Responsive: full-screen mobile, 560px wide centered desktop.
//
// IMPLEMENTATION:
//   • Uses `cmdk` directly (the `Command` primitive) — NOT a custom list.
//   • Search via cmdk's built-in fuzzy filter (case-insensitive).
//   • `useMemo` for the command list (no mutation during render).
//   • Esc to close + body scroll lock + backdrop click to close.
//   • First 9 portals show a `1`–`9` keycap hint (not bound — display only).
// ═══════════════════════════════════════════════════════════════════════════════

import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { Command as CommandPrimitive } from "cmdk";
import {
  Search,
  Layers,
  LayoutGrid,
  Truck,
  ShieldCheck,
  BarChart3,
  ShoppingBag,
  Store,
  Ship,
  FlaskConical,
  ClipboardCheck,
  Building2,
  Landmark,
  Wallet,
  ShieldHalf,
  Network,
  Plane,
  Anchor,
  RotateCcw,
  UserPlus,
  ArrowUp,
  type LucideIcon,
} from "lucide-react";

// ─── Accent system (NO blue/indigo as primary) ─────────────────────────────
// Emerald + cyan blend — matches the Canonical Evidence section.
const ACCENT_EMERALD = "#2E8BE8"; // primary — brand azure (architectural integrity)
const ACCENT_CYAN = "#4FC3E8"; // canonical clarity / hover — brand cyan

// ─── Custom scrollbar (scoped to palette body) ──────────────────────────────
// Injected once with a stable string so React does not re-render the <style>.
const PALETTE_SCROLLBAR_CSS = `
.cp-scroll::-webkit-scrollbar { width: 6px; height: 6px; }
.cp-scroll::-webkit-scrollbar-track { background: transparent; }
.cp-scroll::-webkit-scrollbar-thumb {
  background: linear-gradient(180deg, rgba(79,195,232,0.30), rgba(46,139,232,0.30));
  border-radius: 999px;
}
.cp-scroll::-webkit-scrollbar-thumb:hover {
  background: linear-gradient(180deg, rgba(79,195,232,0.55), rgba(46,139,232,0.55));
}
.cp-scroll {
  scrollbar-width: thin;
  scrollbar-color: rgba(79,195,232,0.30) transparent;
}
`;

// ─── Command model ────────────────────────────────────────────────────────────
interface PaletteCommand {
  id: string;
  label: string;
  icon: LucideIcon;
  hint?: string; // optional keycap hint (display only — NOT bound)
  run: () => void;
}

interface CommandGroupDef {
  heading: string;
  items: PaletteCommand[];
}

// ─── Component ────────────────────────────────────────────────────────────────
export function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const openRef = useRef(false);

  // Keep openRef in sync so the global Cmd+K listener can read the current
  // open state without re-subscribing on every open/close transition.
  useEffect(() => {
    openRef.current = open;
  }, [open]);

  // ─── Close helper — clears search so the next open starts fresh ───────────
  // Called from every close path (Esc, backdrop click, item select, Cmd+K
  // toggle). Defining it here avoids calling setState synchronously inside
  // an effect body (react-hooks/set-state-in-effect).
  const closePalette = useCallback(() => {
    setOpen(false);
    setSearch("");
  }, []);

  // ─── Open via Cmd+K / Ctrl+K (toggle) ────────────────────────────────────
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (openRef.current) {
          closePalette();
        } else {
          setOpen(true);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [closePalette]);

  // ─── Open via custom event (programmatic) ────────────────────────────────
  useEffect(() => {
    const handler = () => setOpen(true);
    window.addEventListener("sgtx:open-command-palette", handler);
    return () => window.removeEventListener("sgtx:open-command-palette", handler);
  }, []);

  // ─── Esc to close ─────────────────────────────────────────────────────────
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        closePalette();
      }
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () =>
      window.removeEventListener("keydown", onKey, { capture: true });
  }, [open, closePalette]);

  // ─── Body scroll lock while open ──────────────────────────────────────────
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  // ─── Re-focus input on open (DOM focus only — no setState here) ────────────
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => inputRef.current?.focus(), 60);
    return () => clearTimeout(t);
  }, [open]);

  // ─── Command list (memoized — no mutation during render) ─────────────────
  const groups = useMemo<CommandGroupDef[]>(
    () => {
      const scrollToId = (id: string) =>
        document
          .getElementById(id)
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      const openPortal = (n: number) =>
        window.dispatchEvent(
          new CustomEvent("sgtx:open-portal", { detail: n })
        );
      const openSurface = (kind: string) =>
        window.dispatchEvent(
          new CustomEvent("sgtx:open-surface", { detail: kind })
        );

      return [
        // ── Group 1 — Navigate (5 sections) ─────────────────────────────────
        {
          heading: "Navigate",
          items: [
            {
              id: "nav-pillars",
              label: "Pillars section",
              icon: Layers,
              run: () => scrollToId("pillars"),
            },
            {
              id: "nav-portals",
              label: "Portals section",
              icon: LayoutGrid,
              run: () => scrollToId("portals"),
            },
            {
              id: "nav-freight",
              label: "Freight modes section",
              icon: Truck,
              run: () => scrollToId("freight"),
            },
            {
              id: "nav-canonical",
              label: "Canonical architecture section",
              icon: ShieldCheck,
              run: () => scrollToId("canonical"),
            },
            {
              id: "nav-scale",
              label: "Scale / metrics section",
              icon: BarChart3,
              run: () => scrollToId("scale"),
            },
          ],
        },
        // ── Group 2 — Open Portals (12) ──────────────────────────────────────
        {
          heading: "Open Portals",
          items: [
            { id: "p1", label: "Buyer Portal", icon: ShoppingBag, hint: "1", run: () => openPortal(1) },
            { id: "p2", label: "Seller Portal", icon: Store, hint: "2", run: () => openPortal(2) },
            { id: "p3", label: "LSP Portal", icon: Truck, hint: "3", run: () => openPortal(3) },
            { id: "p4", label: "Shipping Line Portal", icon: Ship, hint: "4", run: () => openPortal(4) },
            { id: "p5", label: "Laboratory Portal", icon: FlaskConical, hint: "5", run: () => openPortal(5) },
            { id: "p6", label: "QC Inspection Portal", icon: ClipboardCheck, hint: "6", run: () => openPortal(6) },
            { id: "p7", label: "Customs Broker Portal", icon: Building2, hint: "7", run: () => openPortal(7) },
            { id: "p8", label: "Financier (Bank) Portal", icon: Landmark, hint: "8", run: () => openPortal(8) },
            { id: "p9", label: "Financier (PFI) Portal", icon: Wallet, hint: "9", run: () => openPortal(9) },
            { id: "p10", label: "Government Portal", icon: ShieldHalf, run: () => openPortal(10) },
            { id: "p11", label: "Admin Portal", icon: ShieldCheck, run: () => openPortal(11) },
            { id: "p12", label: "Marketplace Partner Portal", icon: Network, run: () => openPortal(12) },
          ],
        },
        // ── Group 3 — Open Surfaces (6) ─────────────────────────────────────
        {
          heading: "Open Surfaces",
          items: [
            { id: "s-air", label: "Air Freight Surface", icon: Plane, run: () => openSurface("air") },
            { id: "s-roro", label: "RoRo Surface", icon: Anchor, run: () => openSurface("roro") },
            { id: "s-multimodal", label: "Multi-Modal Surface", icon: Layers, run: () => openSurface("multimodal") },
            { id: "s-reverse", label: "Reverse-Trade Lineage Surface", icon: RotateCcw, run: () => openSurface("reverse-trade") },
            { id: "s-canonical", label: "Canonical Architecture Surface", icon: ShieldCheck, run: () => openSurface("canonical") },
            { id: "s-providers", label: "Provider Network POC Console", icon: Network, run: () => openSurface("providers") },
          ],
        },
        // ── Group 4 — Actions (3) ───────────────────────────────────────────
        {
          heading: "Actions",
          items: [
            {
              id: "a-access",
              label: "Request Access",
              icon: UserPlus,
              run: () => router.push("/join"),
            },
            {
              id: "a-portals",
              label: "Explore the 12 Portals",
              icon: LayoutGrid,
              run: () => openPortal(1),
            },
            {
              id: "a-top",
              label: "Scroll to top",
              icon: ArrowUp,
              run: () => window.scrollTo({ top: 0, behavior: "smooth" }),
            },
          ],
        },
      ];
    },
    [router]
  );

  // ─── Substring filter (case-insensitive) — overrides cmdk's fuzzy match ──
  const filterFn = useCallback(
    (value: string, q: string) => {
      const v = value.toLowerCase().trim();
      const s = q.toLowerCase().trim();
      if (!s) return 1;
      return v.includes(s) ? 1 : 0;
    },
    []
  );

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: PALETTE_SCROLLBAR_CSS }} />
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-[80] bg-[rgba(2,4,12,0.85)] backdrop-blur-2xl flex items-start sm:items-center justify-center p-3 sm:p-6"
            onClick={closePalette}
            role="dialog"
            aria-modal="true"
            aria-label="SGTX command palette"
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0, y: 12 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.97, opacity: 0, y: 8 }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full h-full sm:h-auto sm:w-[560px] sm:max-h-[80vh] rounded-none sm:rounded-2xl border border-border bg-card shadow-2xl flex flex-col overflow-hidden"
            >
              {/* Accent edge — brand cyan→azure→violet top hairline */}
              <div
                className="h-px w-full flex-shrink-0"
                style={{
                  background:
                    "linear-gradient(90deg, transparent, rgba(79,195,232,0.55), rgba(46,139,232,0.55), rgba(122,59,240,0.45), transparent)",
                }}
              />

              <CommandPrimitive
                className="flex-1 flex flex-col bg-transparent text-foreground overflow-hidden min-h-0"
                filter={filterFn}
                loop
              >
                {/* ─── Search input ─────────────────────────────────────────── */}
                <div className="flex h-14 items-center gap-3 px-4 border-b border-border flex-shrink-0">
                  <Search className="w-4 h-4 shrink-0 text-muted-foreground" />
                  <CommandPrimitive.Input
                    ref={inputRef}
                    value={search}
                    onValueChange={setSearch}
                    placeholder="Jump to a section, portal, surface, or action…"
                    className="flex h-14 w-full bg-transparent text-[15px] text-foreground placeholder:text-muted-foreground outline-none border-0"
                  />
                  <kbd className="hidden sm:inline-flex items-center text-[10px] font-mono text-muted-foreground px-1.5 py-0.5 rounded border border-border bg-muted/30">
                    esc
                  </kbd>
                </div>

                {/* ─── Command list ─────────────────────────────────────────── */}
                <CommandPrimitive.List className="cp-scroll flex-1 min-h-0 overflow-y-auto px-2 py-2">
                  <CommandPrimitive.Empty className="py-10 text-center text-[13px] text-muted-foreground">
                    No results for &ldquo;{search}&rdquo;
                  </CommandPrimitive.Empty>

                  {groups.map((group) => (
                    <CommandPrimitive.Group
                      key={group.heading}
                      heading={group.heading}
                      className="p-1
                        [&_[cmdk-group-heading]]:px-2
                        [&_[cmdk-group-heading]]:py-1.5
                        [&_[cmdk-group-heading]]:text-[10px]
                        [&_[cmdk-group-heading]]:font-mono
                        [&_[cmdk-group-heading]]:uppercase
                        [&_[cmdk-group-heading]]:tracking-[0.25em]
                        [&_[cmdk-group-heading]]:text-muted-foreground"
                    >
                      {group.items.map((item) => {
                        const Icon = item.icon;
                        return (
                          <CommandPrimitive.Item
                            key={item.id}
                            value={item.label}
                            onSelect={() => {
                              item.run();
                              closePalette();
                            }}
                            className="group flex items-center gap-3 px-2 py-2.5 rounded-lg cursor-default text-[13px] text-foreground data-[selected=true]:bg-primary/10 data-[selected=true]:text-primary outline-none transition-colors"
                          >
                            <span
                              className="w-6 h-6 rounded-md flex items-center justify-center flex-shrink-0 border"
                              style={{
                                background: "rgba(46,139,232,0.10)",
                                borderColor: "rgba(46,139,232,0.22)",
                              }}
                            >
                              <Icon
                                className="w-3.5 h-3.5"
                                style={{ color: ACCENT_EMERALD }}
                              />
                            </span>
                            <span className="flex-1 min-w-0 truncate">
                              {item.label}
                            </span>
                            {item.hint && (
                              <kbd className="text-[10px] font-mono text-muted-foreground px-1.5 py-0.5 rounded border border-border bg-muted/30">
                                {item.hint}
                              </kbd>
                            )}
                          </CommandPrimitive.Item>
                        );
                      })}
                    </CommandPrimitive.Group>
                  ))}
                </CommandPrimitive.List>
              </CommandPrimitive>

              {/* ─── Hint bar ──────────────────────────────────────────────── */}
              <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-t border-border text-[10px] text-muted-foreground font-mono flex-shrink-0">
                <span className="flex items-center gap-2">
                  <span className="hidden sm:inline">↑↓ navigate</span>
                  <span className="hidden sm:inline">·</span>
                  <span>↵ select</span>
                  <span>·</span>
                  <span>esc close</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{ background: ACCENT_CYAN }}
                  />
                  <span className="tracking-[0.3em]">SGTX</span>
                </span>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
