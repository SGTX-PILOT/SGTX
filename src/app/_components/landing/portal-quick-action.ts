"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// Landing Quick-Action Wiring — honest outcomes for portal dashboard strips
// ═══════════════════════════════════════════════════════════════════════════════
//
// AUDIT FIX (dead quick-action strips): landing portal dashboards shipped
// quick-action buttons that either toasted "demo dashboard, would trigger
// workflow" or had no onClick at all — implying work that never happened.
//
// This helper gives every such button a REAL, honest outcome:
//   1. ensureSession(portalId) — reuse the visitor's session or mint a
//      demo-scoped session via POST /api/v1/auth/demo-login.
//   2. fetchWithAuth GET /api/sgtx/dashboard?tenant=<gtid> — a real, cheap
//      authenticated round-trip (Bearer + CSRF come from the live JWT).
//   3. Toast the REAL HTTP result + row count. No fake success.
//   4. Primary actions (first action of a strip) additionally open the full
//      workspace at /portal after the live check succeeds.
//
// Shared by: portal-dashboard-ship/lsp/seller/lab/qc/gov/fin/mp/pfi.

import { toast } from "sonner";
import { fetchWithAuth } from "@/lib/cockpit/session";
import { ensureSession } from "@/lib/cockpit/demo-session";

export interface PortalQuickActionOptions {
  /** demo-login portal id, e.g. "ship", "lsp", "trader-seller", "lab" */
  portalId: string;
  /** action label used in toasts */
  label: string;
  /** primary/first action of a dashboard — opens the full portal workspace */
  primary?: boolean;
  /** explicit destination for primary actions (defaults to /portal) */
  navigateTo?: string;
}

/** Count rows across every array field of the dashboard payload. */
function countDashboardRows(data: unknown): number {
  if (!data || typeof data !== "object") return 0;
  return Object.values(data as Record<string, unknown>)
    .filter(Array.isArray)
    .reduce((n, a) => n + (a as unknown[]).length, 0);
}

function extractErrorMessage(data: unknown): string {
  if (data && typeof data === "object" && "error" in data) {
    const err = (data as Record<string, unknown>).error;
    if (typeof err === "string" && err.length > 0) return err;
  }
  return "dashboard API error";
}

export async function firePortalQuickAction(opts: PortalQuickActionOptions): Promise<void> {
  const { portalId, label, primary, navigateTo } = opts;
  const tid = toast.loading(`${label} — establishing session…`);
  try {
    // 1. Session: reuse the visitor's, or mint a demo session for this portal.
    const session = await ensureSession(portalId);
    if (!session.ok || !session.tenantGtid) {
      toast.dismiss(tid);
      toast.error(`${label}: auth required — ${session.reason ?? "no session"}`);
      return;
    }

    // 2. Real authenticated round-trip against the live dashboard API.
    const res = await fetchWithAuth(
      `/api/sgtx/dashboard?tenant=${encodeURIComponent(session.tenantGtid)}`
    );
    const data: unknown = await res.json().catch(() => null);
    toast.dismiss(tid);

    if (!res.ok) {
      toast.error(`${label}: HTTP ${res.status} — ${extractErrorMessage(data)}`);
      return;
    }

    // 3. Honest toast with the real HTTP result + row count.
    const rows = countDashboardRows(data);
    if (primary) {
      toast(`Opened full portal workspace — live API OK (HTTP ${res.status}, ${rows} rows). ${label} continues there.`);
      // FIX (session-6): navigate with the explicit portal_id so the /portal
      // route renders THIS portal's workspace (URL wins over JWT role —
      // belt-and-braces with ensureSession's portal-mismatch re-mint).
      window.location.href = navigateTo ?? `/portal?portal_id=${encodeURIComponent(portalId)}`;
    } else {
      toast.success(`Live API OK (HTTP ${res.status}, ${rows} rows) — ${label} workspace opens in the full portal.`);
    }
  } catch (e: unknown) {
    toast.dismiss(tid);
    const msg = e instanceof Error ? e.message : String(e);
    toast.error(`${label}: network error — ${msg}`);
  }
}
