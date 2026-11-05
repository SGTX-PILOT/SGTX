"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// DEMO SESSION BOOTSTRAP — makes the landing-page workflow demos real
// ═══════════════════════════════════════════════════════════════════════════════
//
// CONTEXT (audit finding): the landing buyer workflow POSTs a real trade
// request, but anonymous visitors have no session → 401; logged-in users sent
// a stale/hardcoded CSRF value → 403. Ten of twelve landing workflow demos
// "worked" only by faking success against a read-only dashboard GET.
//
// This helper guarantees a usable session before a demo mutation:
//   1. If the visitor already has a session (cookie/localStorage) → use it.
//   2. Otherwise → mint a demo-scoped session via POST /api/v1/auth/demo-login
//      (dev/preview only; 404 in production unless opted in) and store it via
//      setSession so every subsequent fetchWithAuth call is authenticated.
//
// FIX (session-6, PFI complaint — "I don't see the private financier"):
//   The old logic reused ANY existing session regardless of which portal the
//   visitor requested. After opening the Buyer portal, every subsequent
//   portal's quick action re-used the sticky BUYER session → firePortalQuickAction
//   fetched the BUYER dashboard and navigated to the BUYER workspace. The
//   Private Financier (and every non-first portal) never actually opened.
//
//   Now: ensureSession(portalId) compares the existing session's role against
//   the requested portal. On mismatch it mints a FRESH demo session for the
//   requested portal, replacing the sticky one. First-portal users keep their
//   session; portal switchers get the right workspace every time.
//
// The demo-login response shape (verified in route):
//   { session_token, csrf_token, expires_at, employee, tenant, scope }
//
// After a successful bootstrap the CsrfSessionBridge (root providers)
// publishes window.__SGTX_CSRF__ automatically for legacy readers.

import { setSession, getSessionSnapshot, refreshSession } from "./session";

// Role → portal-id map (mirrors DEMO_PORTAL_TENANTS in
// src/app/api/v1/auth/demo-login/route.ts and ROLE_TO_PORTAL in
// src/app/portal/page.tsx — kept in sync manually; all three must agree).
const ROLE_TO_PORTAL: Record<string, string> = {
  TRADER_BUYER: "trader-buyer",
  TRADER_SELLER: "trader-seller",
  LSP: "lsp",
  CARRIER: "ship",
  LAB: "lab",
  QC: "qc",
  CUSTOMS_BROKER: "cbr",
  BANK: "bank",
  PRIVATE_FINANCIER: "pfi",
  REGULATOR: "gov",
  PLATFORM_ADMIN: "admin",
  MARKETPLACE_PARTNER: "marketplace-partner",
};

export interface DemoSessionInfo {
  ok: boolean;
  tenantGtid: string | null;
  role: string | null;
  minted: boolean; // true when a NEW demo session was minted
  reason?: string;
}

/** Mint a demo session for the given portal (dev/preview only). */
async function mintDemoSession(portalId: string): Promise<DemoSessionInfo> {
  try {
    const res = await fetch("/api/v1/auth/demo-login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ portal_id: portalId }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.session_token) {
      return {
        ok: false,
        tenantGtid: null,
        role: null,
        minted: false,
        reason: data?.error || `demo-login HTTP ${res.status}`,
      };
    }
    setSession(data.session_token, 60 * 60);
    return {
      ok: true,
      tenantGtid: data?.tenant?.gtid ?? null,
      role: data?.employee?.role ?? null,
      minted: true,
    };
  } catch (e: any) {
    return {
      ok: false,
      tenantGtid: null,
      role: null,
      minted: false,
      reason: e?.message || "network error",
    };
  }
}

/**
 * Ensure a session FOR THE REQUESTED PORTAL exists.
 *
 * - No session → mint one for `portalId`.
 * - Existing session whose role belongs to a DIFFERENT portal → mint a fresh
 *   session for `portalId` (replaces the sticky one). This is what makes
 *   every portal's "Open Interactive Dashboard" land in the right workspace.
 * - Existing session that already belongs to `portalId` (or whose role is
 *   unknown — e.g. a real production login) → keep it.
 */
export async function ensureSession(portalId: string): Promise<DemoSessionInfo> {
  refreshSession();
  const existing = getSessionSnapshot();
  if (existing.token && existing.payload) {
    const sessionPortal = existing.payload.role ? ROLE_TO_PORTAL[existing.payload.role] : undefined;
    if (sessionPortal === undefined || sessionPortal === portalId) {
      // Unknown role (real login) or already the right portal → reuse.
      return {
        ok: true,
        tenantGtid: existing.payload.tenantGtid ?? null,
        role: existing.payload.role ?? null,
        minted: false,
      };
    }
    // Sticky session for a DIFFERENT portal → re-mint for the requested one.
    return mintDemoSession(portalId);
  }

  // Anonymous visitor → mint a demo session for this portal.
  return mintDemoSession(portalId);
}
