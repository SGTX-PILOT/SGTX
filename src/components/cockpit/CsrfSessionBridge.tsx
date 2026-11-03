"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// CSRF SESSION BRIDGE — closes the "window.__SGTX_CSRF__ is read but never set" gap
// ═══════════════════════════════════════════════════════════════════════════════
//
// CONTEXT (audit finding): the middleware CSRF wall requires every mutating
// request to echo the session JWT's `csrf` claim in `X-CSRF-Token`. The
// modern code paths use `fetchWithAuth` (src/lib/cockpit/session.ts) which
// does this automatically. However, 5 landing files read
// `window.__SGTX_CSRF__` and fall back to hardcoded demo values
// ("test-csrf-002" / "test-csrf-cbr") that NEVER match a real JWT → those
// calls always failed with 403 "CSRF token missing or invalid".
//
// This bridge is mounted once in the root providers. It syncs the live
// session onto the window globals so ALL legacy readers receive the real,
// rotating CSRF token:
//   window.__SGTX_CSRF__    → payload.csrf      (X-CSRF-Token source)
//   window.__SGTX_SESSION__ → { tenantGtid, role, email, scope }
//
// On sign-out (or expiry) the globals are cleared so stale tokens can never
// be replayed by legacy code paths.

import { useEffect } from "react";
import { useSession } from "@/lib/cockpit/session";

export function CsrfSessionBridge() {
  const { token, payload, ready } = useSession();

  useEffect(() => {
    if (typeof window === "undefined") return;

    if (ready && token && payload?.csrf) {
      (window as any).__SGTX_CSRF__ = payload.csrf;
      (window as any).__SGTX_SESSION__ = {
        tenantGtid: payload.tenantGtid ?? null,
        role: payload.role ?? null,
        email: payload.email ?? null,
        scope: payload.scope ?? null,
      };
    } else if (ready && !token) {
      // Signed out / expired — purge the bridge.
      try {
        delete (window as any).__SGTX_CSRF__;
        delete (window as any).__SGTX_SESSION__;
      } catch {
        (window as any).__SGTX_CSRF__ = undefined;
        (window as any).__SGTX_SESSION__ = undefined;
      }
    }
  }, [ready, token, payload]);

  return null; // headless bridge — renders nothing
}
