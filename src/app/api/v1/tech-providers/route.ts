// @ts-nocheck
import { NextRequest, NextResponse } from "next/server";
import { TECH_PROVIDERS, PROVIDER_CATEGORIES, providerStats } from "@/lib/sgtx/tech-providers/registry";
import { POC_SCENARIOS, coverageMatrix } from "@/lib/sgtx/tech-providers/orchestrator";

export const dynamic = "force-dynamic";

// GET /api/v1/tech-providers — Public TPIF registry read (v21.4).
//
// Returns the full technology-provider registry, category metadata, stats,
// the canned POC scenarios and the jurisdiction coverage matrix. Public on
// purpose: technology providers evaluating integration use this endpoint as
// the machine-readable integration prospectus.
//
// Rate-limited 100 req/min/IP (in-memory) — same policy as /api/v1/status.

const RATE_LIMIT_MAX = 100;
const RATE_LIMIT_WINDOW_MS = 60_000;
const buckets: Map<string, { count: number; resetAt: number }> = new Map();

function ip(req: NextRequest): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  return req.headers.get("x-real-ip") || "unknown";
}

export async function GET(req: NextRequest) {
  const key = ip(req);
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || now > b.resetAt) buckets.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
  else if (++b.count > RATE_LIMIT_MAX) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  return NextResponse.json({
    version: "v21.4-TPIF",
    notice:
      "All providers are POC-READY with simulated adapters — none is live-integrated yet. Every POC artifact is marked simulated:true.",
    categories: PROVIDER_CATEGORIES,
    providers: TECH_PROVIDERS,
    stats: providerStats(),
    scenarios: POC_SCENARIOS,
    coverage: coverageMatrix(),
  });
}
