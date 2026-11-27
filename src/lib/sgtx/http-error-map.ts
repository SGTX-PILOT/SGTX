// @ts-nocheck
// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — HTTP ERROR MAPPING HELPERS
// Root-cause fix for the "X not found" → 500 pattern found across §2/§3 routes.
//
// PROBLEM (2026-11-15 audit): 6+ routes throw `new Error("TradeClaim not found:
// ABC")` from their lib function, but the catch block unconditionally returns
// 500. Per HTTP semantics, "entity not found" MUST map to 404; "invalid state
// transition" MUST map to 400; only genuine unexpected errors should be 500.
//
// FIX: route handlers use `mapDomainErrorToStatus(err)` to classify the thrown
// error and return the correct status code. This keeps the API contract honest
// and lets API consumers distinguish "doesn't exist" from "server is broken".
//
// USAGE:
//   import { mapDomainError, domainErrorResponse } from "@/lib/sgtx/http-error-map";
//   try { ... } catch (err) {
//     const { status, message } = mapDomainError(err);
//     return NextResponse.json({ error: message }, { status });
//   }
// ═══════════════════════════════════════════════════════════════════════════════

export interface DomainErrorMap {
  status: number;
  message: string;
}

// Patterns → status mapping. Order matters: more specific patterns first.
const NOT_FOUND_PATTERNS = [
  /not found/i,
  /notfound/i,
  /no row/i,
  /no .* exists/i,
  /does not exist/i,
  /no record/i,
];

const INVALID_STATE_PATTERNS = [
  /invalid state/i,
  /invalid transition/i,
  /illegal transition/i,
  /cannot complete/i,
  /cannot review/i,
  /cannot approve/i,
  /cannot reject/i,
  /cannot markpaid/i,
  /cannot ship/i,
  /cannot receive/i,
  /cannot process/i,
  /cannot cancel/i,
  /cannot resolve/i,
  /cannot escalate/i,
  /cannot withdraw/i,
  /cannot pay/i,
  /cannot reimburse/i,
  /cannot waive/i,
  /cannot close/i,
  /cannot accept/i,
  /cannot settle/i,
  /cannot advance/i,
  /cannot disburse/i,
  /cannot repay/i,
  /cannot amend/i,
  /cannot bind/i,
  /cannot issue/i,
  /cannot report/i,
  /cannot file/i,
  /cannot schedule/i,
  /cannot record/i,
  /requires currentstep=/i,
  /must be \w+$/i,
  /already completed/i,
  /already closed/i,
  /already accepted/i,
  /already settled/i,
  /already advanced/i,
  /already exists/i,
  /duplicate/i,
  /case not found/i,
  /invalid actiontype/i,
  /invalid returntype/i,
  /invalid claimtype/i,
  /invalid \w+type/i,
];

const UNAUTHORIZED_PATTERNS = [
  /unauthorized/i,
  /not authorized/i,
  /forbidden/i,
  /permission denied/i,
];

/**
 * Map a thrown Error to an HTTP status code based on its message content.
 * Defaults to 500 for genuinely unexpected errors.
 */
export function mapDomainError(err: unknown): DomainErrorMap {
  const message = err instanceof Error
    ? err.message
    : String(err ?? "internal error");

  for (const p of UNAUTHORIZED_PATTERNS) {
    if (p.test(message)) return { status: 403, message };
  }
  for (const p of INVALID_STATE_PATTERNS) {
    if (p.test(message)) return { status: 400, message };
  }
  for (const p of NOT_FOUND_PATTERNS) {
    if (p.test(message)) return { status: 404, message };
  }

  return { status: 500, message };
}

/**
 * Convenience helper: classify the error and return a NextResponse-style tuple.
 * Callers do: `return domainErrorResponse(err);` from inside a catch block.
 * Returns `{ status, body }` so callers can construct their NextResponse.
 */
export function domainErrorResponse(err: unknown): { status: number; body: { error: string } } {
  const { status, message } = mapDomainError(err);
  return { status, body: { error: message } };
}

/**
 * Validate that an object has all required string fields.
 * Returns the first missing field name, or null if all present.
 */
export function missingRequiredField(
  body: unknown,
  fields: string[],
): string | null {
  if (!body || typeof body !== "object") return fields[0] ?? null;
  const obj = body as Record<string, unknown>;
  for (const f of fields) {
    const v = obj[f];
    if (v === undefined || v === null || v === "") return f;
    if (typeof v !== "string" && !Array.isArray(v)) return f;
  }
  return null;
}
