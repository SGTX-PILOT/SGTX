"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// /portal — the legacy 246-tab portal experience.
// ═════════════════════════════════════════════════════════════════════════════════
//
// This route preserves the full legacy WorkspaceShell + PortalShell +
// PortalContent experience with all 246 tabs, 6 workspaces, Expert Mode,
// Smart Worklist, Active Trade Context Bar, AI Assistant, and all the
// role-specific screens that were built over months of development.
//
// The cockpit routes (/home, /trades, etc.) are the simplified cockpit
// view. This /portal route is the full-featured view for users who need
// the complete portal experience.

import { use, useMemo, useSyncExternalStore } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { WorkspaceShell } from "@/components/sgtx/WorkspaceShell";
import { PORTAL_MAP, ROLE_TO_PORTAL, type PortalConfig } from "@/lib/sgtx/portal-config";
import { useSession } from "@/lib/cockpit/session";

export default function PortalPage() {
  const search = useSearchParams();
  const router = useRouter();
  const { payload, ready } = useSession();

  // Hydration-safe mount gate: the session lives in cookie/localStorage, so
  // the SERVER always renders "Loading session…" while a logged-in CLIENT
  // can resolve ready=true on its first render → hydration mismatch. Gate
  // both to the loading state until mounted (fixes the console error +
  // eliminates the workspace flash). useSyncExternalStore avoids the
  // setState-in-effect lint error of the classic mounted-flag pattern.
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  // Derive the portal ID from the URL or the JWT role — NO useEffect needed.
  const portalId = useMemo(() => {
    const urlPortalId = search.get("portal_id");
    if (urlPortalId && PORTAL_MAP[urlPortalId]) return urlPortalId;
    const role = (payload as any)?.role || "";
    return ROLE_TO_PORTAL[role] || "trader-buyer";
  }, [search, payload]);

  // NAV AUDIT FIX — ?tab= deep link (TabIndexScreen / Cmd+K bridge). Validated
  // against the resolved portal so an unknown tab id is ignored gracefully.
  const initialTab = useMemo(() => {
    const t = search.get("tab");
    if (!t || !portalId) return undefined;
    return PORTAL_MAP[portalId]?.tabs?.some((x) => x.id === t) ? t : undefined;
  }, [search, portalId]);

  if (!mounted || !ready) {
    return <div className="min-h-screen flex items-center justify-center text-sm text-muted-foreground">Loading session…</div>;
  }
  if (!payload) {
    router.push("/login?next=/portal");
    return null;
  }

  const portal: PortalConfig | null = portalId ? PORTAL_MAP[portalId] : null;

  if (!portal) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-muted-foreground">
        Loading portal…
      </div>
    );
  }

  // Keying the shell on initialTab forces a remount when the ?tab= param
  // changes via same-route navigation (e.g. the TabIndexScreen router.push
  // from /portal → /portal?…&tab=…). Without the key, WorkspaceShell stays
  // mounted and its mount-only deep-link effect never re-runs.
  return <WorkspaceShell key={initialTab || "default"} portal={portal} initialTab={initialTab} />;
}
