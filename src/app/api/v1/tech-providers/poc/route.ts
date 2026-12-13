// @ts-nocheck
import { NextRequest, NextResponse } from "next/server";
import { runPoc } from "@/lib/sgtx/tech-providers/runner";
import { getScenario } from "@/lib/sgtx/tech-providers/orchestrator";
import { logger } from "@/lib/sgtx/logger";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// POST /api/v1/tech-providers/poc — Run an end-to-end POC orchestration.
//
// Body:
//   { scenarioKey: "EG-CITRUS-SEA-FCL" }
//   — or —
//   { custom: { origin, destination, mode, financing?, commodity?, viewerRole? } }
//
// Executes the full plan: every PROVIDER_POC op runs through its simulated
// adapter (realistic request/response + artifact + latency class), native and
// manual steps are recorded as lifecycle events, and the complete timeline +
// artifact set is persisted to TechProviderPocRun as auditable evidence.
//
// Rate-limited 12 runs/min/IP (POC runs are heavier than reads).

const RATE_LIMIT_MAX = 12;
const RATE_LIMIT_WINDOW_MS = 60_000;
const buckets: Map<string, { count: number; resetAt: number }> = new Map();

function ip(req: NextRequest): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  return req.headers.get("x-real-ip") || "unknown";
}

export async function POST(req: NextRequest) {
  const key = ip(req);
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || now > b.resetAt) buckets.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
  else if (++b.count > RATE_LIMIT_MAX) {
    return NextResponse.json(
      { error: "POC run rate limit reached (12/min). Wait a moment and try again." },
      { status: 429 },
    );
  }

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!body?.scenarioKey && !body?.custom) {
    return NextResponse.json({ error: "Provide scenarioKey or custom" }, { status: 400 });
  }
  if (body?.scenarioKey && !getScenario(String(body.scenarioKey))) {
    return NextResponse.json({ error: `Unknown scenario: ${body.scenarioKey}` }, { status: 404 });
  }

  try {
    const result = await runPoc({
      scenarioKey: body.scenarioKey ? String(body.scenarioKey) : undefined,
      custom: body.custom,
    });
    if (!result.ok) {
      return NextResponse.json({ error: result.reason }, { status: 400 });
    }
    return NextResponse.json({ ok: true, result: result.result });
  } catch (e: any) {
    logger.error?.(`[tpif] POC run failed: ${e?.message ?? e}`);
    return NextResponse.json({ error: "POC run failed", detail: e?.message ?? String(e) }, { status: 500 });
  }
}
