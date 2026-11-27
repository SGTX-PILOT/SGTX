// @ts-nocheck
// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — SAFE JSON BODY PARSER (root-cause fix for stress-test F-2 + F-6)
// ═══════════════════════════════════════════════════════════════════════════════
// PROBLEM (2026-11-11 stress test): 16+ POST routes call `await req.json()`
//   without a try/catch. A malformed or empty body throws a SyntaxError that
//   escapes to the framework's 500 handler. The stress test confirmed
//   /api/v1/auth/login + /api/v1/auth/refresh return 500 on empty body.
//
// FIX: this shared helper wraps req.json() in a try/catch and returns a
//   discriminated union. Callers destructure { data, error } and return a
//   clean 400 when error is set, instead of leaking a 500.
//
// USAGE:
//   import { safeJsonBody } from "@/lib/sgtx/safe-json";
//   const { data, error } = await safeJsonBody(req);
//   if (error) return NextResponse.json({ ok:false, error:"invalid JSON body" }, { status: 400 });
//   // data is typed as Record<string, unknown> | null
// ═══════════════════════════════════════════════════════════════════════════════

export type SafeJsonResult = {
  data: Record<string, unknown> | null;
  error: string | null;
};

/**
 * Safely parse a request body as JSON. Never throws.
 * Returns { data, error } — callers check `error` first.
 */
export async function safeJsonBody(req: Request | Request): Promise<SafeJsonResult> {
  try {
    const text = await req.text();
    if (!text || text.trim().length === 0) {
      return { data: null, error: "empty body" };
    }
    const parsed = JSON.parse(text);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return { data: null, error: "body must be a JSON object" };
    }
    return { data: parsed as Record<string, unknown>, error: null };
  } catch (e) {
    return { data: null, error: `malformed JSON: ${(e as Error).message}` };
  }
}
