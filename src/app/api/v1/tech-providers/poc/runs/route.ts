// @ts-nocheck
import { NextRequest, NextResponse } from "next/server";
import { recentRuns } from "@/lib/sgtx/tech-providers/runner";

export const dynamic = "force-dynamic";

// GET /api/v1/tech-providers/poc/runs?limit=8 — Persisted POC run evidence.
// Each run carries the scenario, engaged providers, artifact count and
// duration. Full plan/timeline/artifacts live in the DB row (admin-visible).

export async function GET(req: NextRequest) {
  const limitParam = req.nextUrl.searchParams.get("limit");
  const limit = Math.min(Math.max(parseInt(limitParam ?? "8", 10) || 8, 1), 25);
  const runs = await recentRuns(limit);
  return NextResponse.json({ ok: true, count: runs.length, runs });
}
