"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// COCKPIT-Phase 0: Client-side session helper for the new App Router routes.
// ═══════════════════════════════════════════════════════════════════════════════
//
// The legacy SPA kept session in a Zustand store (persisted in localStorage).
// The new App Router routes are server-routable but most pages still need
// client-side data fetching (TanStack Query) and the JWT for API calls.
//
// This module is a thin wrapper that:
//   * reads the session JWT from the `sgtx-session` cookie OR localStorage
//     (the legacy SPA stored it in localStorage; the new /login route will
//     set the cookie)
//   * exposes the decoded payload (sub, tenantGtid, role, scope, exp)
//   * exposes a `fetchWithAuth` helper that attaches the JWT as a Bearer
//     header and the CSRF token (from the JWT `csrf` claim) for mutations
//   * exposes `signOut()` which clears the cookie + localStorage
//
// IMPORTANT: this is NOT the source of truth. The middleware is. The
// middleware re-verifies the JWT on every request and injects
// `x-tenant-gtid` / `x-employee-id` / `x-role` headers. This client helper
// is for client-side fetches only.

import { useEffect, useSyncExternalStore } from "react";

interface SessionPayload {
  sub: string;
  email?: string;
  tenantGtid?: string;
  role?: string;
  mfaVerified?: boolean;
  csrf?: string;
  scope?: string[];
  exp?: number;
}

interface SessionState {
  token: string | null;
  payload: SessionPayload | null;
  ready: boolean; // false during the first render (cookie not yet read)
}

function getCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(
    new RegExp("(?:^|; )" + name.replace(/([.$?*|{}()[\]\\/+^])/g, "\\$1") + "=([^;]*)"),
  );
  return match ? decodeURIComponent(match[1]) : null;
}

function setCookie(name: string, value: string, maxAgeSeconds: number): void {
  if (typeof document === "undefined") return;
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie =
    `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAgeSeconds}; SameSite=Lax${secure}`;
}

function clearCookie(name: string): void {
  if (typeof document === "undefined") return;
  document.cookie = `${name}=; Path=/; Max-Age=0; SameSite=Lax`;
}

function decodeJwt(token: string): SessionPayload | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const payload = parts[1];
    const json = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
    return JSON.parse(json) as SessionPayload;
  } catch {
    return null;
  }
}

// Singleton state shared across hooks.
let _state: SessionState = { token: null, payload: null, ready: false };
const _listeners = new Set<() => void>();

function notify() {
  for (const l of _listeners) l();
}

function setState(s: SessionState) {
  _state = s;
  notify();
}

function refreshFromStorage(): void {
  if (typeof document === "undefined") return;
  const cookieToken = getCookie("sgtx-session");
  const lsToken =
    typeof window !== "undefined"
      ? window.localStorage.getItem("sgtx-session-token")
      : null;
  const token = cookieToken || lsToken;
  if (!token) {
    setState({ token: null, payload: null, ready: true });
    return;
  }
  const payload = decodeJwt(token);
  if (!payload) {
    setState({ token: null, payload: null, ready: true });
    return;
  }
  if (payload.exp && Date.now() > payload.exp * 1000) {
    clearCookie("sgtx-session");
    if (typeof window !== "undefined") {
      window.localStorage.removeItem("sgtx-session-token");
    }
    setState({ token: null, payload: null, ready: true });
    return;
  }
  setState({ token, payload, ready: true });
}

// HYDRATION-SAFE INITIALIZATION:
// The initial `refreshFromStorage()` used to run in a module-load microtask
// (`Promise.resolve().then(...)`), which resolved BEFORE React hydration —
// flipping `ready` to true so the first client render produced the full
// CockpitShell while the server HTML still contained the "Loading session…"
// gate. That caused a hydration mismatch on every cockpit route. The useSession
// hook below already calls refreshFromStorage() inside useEffect (post-
// hydration), which re-renders with the session afterwards — the correct,
// React-blessed sequencing. Non-hook callers (getSessionSnapshot /
// demo-session's ensureSession) either run from event handlers (after mount)
// or explicitly call refreshSession() first, which still re-reads storage
// on demand.

export function setSession(token: string, maxAgeSeconds = 60 * 60): void {
  setCookie("sgtx-session", token, maxAgeSeconds);
  if (typeof window !== "undefined") {
    window.localStorage.setItem("sgtx-session-token", token);
  }
  const payload = decodeJwt(token);
  setState({ token, payload, ready: true });
}

export function signOut(): void {
  clearCookie("sgtx-session");
  if (typeof window !== "undefined") {
    window.localStorage.removeItem("sgtx-session-token");
  }
  setState({ token: null, payload: null, ready: true });
}

// ── useSyncExternalStore wiring (HYDRATION-SAFE, root-cause fix) ────────────────────
// Why not plain useState + module singleton: with streaming SSR + selective
// hydration, an earlier-hydrated component's useEffect can call
// refreshFromStorage() and mutate the singleton BEFORE later components
// hydrate — their hydration render then produced the "logged-in" tree while
// the server HTML still contained the "Loading session…" gate → hydration
// mismatch on every cockpit route. useSyncExternalStore guarantees the
// hydration render uses getServerSnapshot and only switches to the live
// client snapshot AFTER hydration completes (React schedules that update).

const SERVER_SNAPSHOT: SessionState = { token: null, payload: null, ready: false };

function subscribeSession(onChange: () => void): () => void {
  _listeners.add(onChange);
  return () => {
    _listeners.delete(onChange);
  };
}

export function useSession(): SessionState {
  const state = useSyncExternalStore(subscribeSession, getLiveSnapshot, getServerSessionSnapshot);
  // Kick the initial storage read once per component (idempotent — setState
  // no-ops when the snapshot is identical).
  useEffect(() => {
    refreshFromStorage();
  }, []);
  return state;
}

function getLiveSnapshot(): SessionState {
  return _state;
}

function getServerSessionSnapshot(): SessionState {
  return SERVER_SNAPSHOT;
}

export function fetchWithAuth(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const token = _state.token;
  const headers = new Headers(init.headers || {});
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const method = (init.method || "GET").toUpperCase();
  const isMutation = ["POST", "PUT", "PATCH", "DELETE"].includes(method);
  if (isMutation && _state.payload?.csrf) {
    headers.set("X-CSRF-Token", _state.payload.csrf);
  }
  return fetch(input, { ...init, headers, credentials: "same-origin" });
}

export const refreshSession = refreshFromStorage;

export function useRequireAuth(): { ready: boolean; authenticated: boolean } {
  const { ready, token } = useSession();
  useEffect(() => {
    if (ready && !token && typeof window !== "undefined") {
      const dest = window.location.pathname + window.location.search;
      window.location.href = `/login?next=${encodeURIComponent(dest)}`;
    }
  }, [ready, token]);
  return { ready, authenticated: !!token };
}

// ═══════════════════════════════════════════════════════════════════════════════
// NON-HOOK ACCESSORS — let plain functions (event handlers, helpers) read the
// singleton session state without mounting a component. Used by the landing
// demo-session bootstrap to detect "already authenticated" without a hook.
// ═══════════════════════════════════════════════════════════════════════════════
export function getSessionSnapshot(): { token: string | null; payload: SessionPayload | null } {
  return { token: _state.token, payload: _state.payload };
}

export function getCsrfToken(): string | null {
  return _state.payload?.csrf ?? null;
}
