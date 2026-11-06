// @ts-nocheck
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";

export const dynamic = "force-dynamic";

// POST /api/v1/settlement/approve — Settlement approval (v18 §5.8.2 + §13.1.1 Stage 3)
//
// v18 §5.8.2: "POST /v1/settlement/approve — settlement approval (ustn)"
// v18 §13.1.1 Stage 3: Buyer Approval (one click or voice) — Smart Inbox item "Approve settlement for USTN..."
//
// Auth: Bearer JWT — caller must be the buyer on the trade
// Rate limit: 5 req/min per caller (irreversible action)
// Governor gate: G1U38 (settlement instruction signed by Governor, Ed25519)

interface CallerPayload { gtid?: string; tenantGtid?: string; role?: string; activeTraderMode?: string; }
function getCaller(req: NextRequest): CallerPayload | null {
  const raw = req.headers.get("x-sgtx-payload");
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

const RATE_LIMIT_MAX = 5;
const RATE_LIMIT_WINDOW_MS = 60_000;
const rateBuckets: Map<string, { count: number; resetAt: number }> = new Map();
let gcCounter = 0;
function checkRateLimit(key: string) {
  if (++gcCounter >= 50) { gcCounter = 0; const now = Date.now(); for (const [k, v] of rateBuckets) if (v.resetAt <= now) rateBuckets.delete(k); }
  const now = Date.now();
  const existing = rateBuckets.get(key);
  if (!existing || now > existing.resetAt) { const resetAt = now + RATE_LIMIT_WINDOW_MS; rateBuckets.set(key, { count: 1, resetAt }); return { allowed: true, remaining: RATE_LIMIT_MAX - 1, resetAt }; }
  if (existing.count >= RATE_LIMIT_MAX) { return { allowed: false, remaining: 0, resetAt: existing.resetAt }; }
  existing.count += 1;
  return { allowed: true, remaining: RATE_LIMIT_MAX - existing.count, resetAt: existing.resetAt };
}

export async function POST(req: NextRequest) {
  try {
    const caller = getCaller(req);
    if (!caller?.gtid) return NextResponse.json({ error: "Authentication required" }, { status: 401, headers: { "X-SGTX-Version": "v18.0" } });
    const rl = checkRateLimit(caller.gtid);
    if (!rl.allowed) return NextResponse.json({ error: "RATE_LIMIT_EXCEEDED", retry_after_seconds: Math.ceil((rl.resetAt - Date.now()) / 1000) }, { status: 429, headers: { "Retry-After": String(Math.ceil((rl.resetAt - Date.now()) / 1000)), "X-SGTX-Version": "v18.0" } });

    // F-09: previously generated a fake `settlement_hash_sha256` + wrote a GovernorDecision
    // row WITHOUT persisting the Settlement record — callers received a 200 with a fabricated
    // settlement_id for an operation that never happened. Disabled pending complete
    // authorization + persistence workflow design.
    return NextResponse.json(
      { ok: false, error: "NOT_IMPLEMENTED", endpoint: "/api/v1/settlement/approve", reason: "Financially consequential operation — requires complete authorization + persistence workflow design before enabling. Do not treat any prior {ok:true} response as successful execution.", tracked_as: "F-07-stub-route" },
      { status: 501, headers: { "Cache-Control": "no-store, max-age=0", "X-SGTX-Version": "v18.0", "X-RateLimit-Remaining": String(rl.remaining) } }
    );
  } catch (e: any) {
    logger.error("[v1/settlement/approve] error:", { error: e?.message || String(e) });
    return NextResponse.json({ error: "Settlement approval failed" }, { status: 503, headers: { "X-SGTX-Version": "v18.0" } });
  }
}
