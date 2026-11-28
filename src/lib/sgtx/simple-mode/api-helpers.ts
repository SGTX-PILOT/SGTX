import { NextRequest } from "next/server";

// ── Caller identity from the proxy-injected headers ────────────────────────────────
// The proxy (src/proxy.ts) verifies the JWT and injects x-sgtx-payload (JSON with
// a `gtid` alias) + x-tenant-gtid on every authenticated request. Demo-scoped
// sessions carry the demo tenant GTID the same way.

export function getSimpleCaller(req: NextRequest): string | null {
  const raw = req.headers.get("x-sgtx-payload");
  if (raw) {
    try {
      const p = JSON.parse(raw);
      const gtid = p.gtid || p.tenantGtid || p.sub;
      if (typeof gtid === "string" && gtid) return gtid;
    } catch {
      /* fall through */
    }
  }
  const tenantGtid = req.headers.get("x-tenant-gtid");
  if (tenantGtid) return tenantGtid;
  return null;
}

// ── Lightweight per-tenant rate limiting (same pattern as the v1 inbox route) ───────

const RATE_LIMIT_MAX = 120;
const RATE_LIMIT_WINDOW_MS = 60_000;
const buckets = new Map<string, { count: number; resetAt: number }>();
let gcCounter = 0;

export function checkRateLimit(key: string): { allowed: boolean; retryAfterSec: number } {
  if (++gcCounter >= 50) {
    gcCounter = 0;
    const now = Date.now();
    for (const [k, v] of buckets) if (v.resetAt <= now) buckets.delete(k);
  }
  const now = Date.now();
  const existing = buckets.get(key);
  if (!existing || now > existing.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return { allowed: true, retryAfterSec: 0 };
  }
  if (existing.count >= RATE_LIMIT_MAX) {
    return { allowed: false, retryAfterSec: Math.ceil((existing.resetAt - now) / 1000) };
  }
  existing.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}

export const SIMPLE_MODE_HEADERS = {
  "X-SGTX-Feature": "simple-mode",
  "Cache-Control": "no-store",
};
