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
// The demo-login response shape (verified in route):
//   { session_token, csrf_token, expires_at, employee, tenant, scope }
//
// After a successful bootstrap the CsrfSessionBridge (root providers)
// publishes window.__SGTX_CSRF__ automatically for legacy readers.

import { setSession, getSessionSnapshot, refreshSession } from "./session";

export interface DemoSessionInfo {
  ok: boolean;
  tenantGtid: string | null;
  role: string | null;
  minted: boolean; // true when a NEW demo session was minted
  reason?: string;
}

/** Ensure ANY usable session exists; mint a demo session if not. */
export async function ensureSession(portalId: string): Promise<DemoSessionInfo> {
  refreshSession();
  const existing = getSessionSnapshot();
  if (existing.token && existing.payload) {
    return {
      ok: true,
      tenantGtid: existing.payload.tenantGtid ?? null,
      role: existing.payload.role ?? null,
      minted: false,
    };
  }

  // Anonymous visitor → mint a demo session for this portal.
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
