"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// GLOBAL PORTAL/SURFACE EVENTS BRIDGE (navigation audit fix).
//
// The CommandPalette (Cmd+K, mounted globally in the root layout) dispatches
// `sgtx:open-portal` (detail: portal number 1-12) and `sgtx:open-surface`
// (detail: "air" | "roro" | "multimodal" | "reverse-trade" | "canonical" |
// "providers"). Previously ONLY the landing page ("/") listened for these
// events — on every other route the commands fired into the void (dead
// navigation). This bridge, mounted in the root layout, closes that gap:
//
//   • On "/"          → the landing page's own listeners open the launcher
//                       modal / surface modal directly (bridge stays idle).
//   • On any "/" path → sgtx:open-portal routes to the REAL portal workspace
//                       /portal?portal_id=…, and sgtx:open-surface deep-links
//                       to /?surface=… which the landing page opens on mount.
// ═══════════════════════════════════════════════════════════════════════════════

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { PORTALS } from "@/lib/sgtx/portal-config";

const SURFACE_KEYS = new Set([
  "air",
  "roro",
  "multimodal",
  "reverse-trade",
  "canonical",
  "providers",
]);

export function PortalEventsBridge() {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (pathname === "/") return; // landing page handles its own events

    const onOpenPortal = (e: Event) => {
      const n = (e as CustomEvent<number>).detail;
      if (typeof n !== "number" || n < 1 || n > PORTALS.length) return;
      const portal = PORTALS[n - 1];
      if (portal) router.push(`/portal?portal_id=${encodeURIComponent(portal.id)}`);
    };

    const onOpenSurface = (e: Event) => {
      const kind = (e as CustomEvent<string>).detail;
      if (typeof kind !== "string" || !SURFACE_KEYS.has(kind)) return;
      router.push(`/?surface=${encodeURIComponent(kind)}`);
    };

    window.addEventListener("sgtx:open-portal", onOpenPortal);
    window.addEventListener("sgtx:open-surface", onOpenSurface);
    return () => {
      window.removeEventListener("sgtx:open-portal", onOpenPortal);
      window.removeEventListener("sgtx:open-surface", onOpenSurface);
    };
  }, [pathname, router]);

  return null;
}
