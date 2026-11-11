// SGTX — Schema Guard runtime endpoint
// Returns the live schema-completeness diff (Prisma models ↔ SQLite tables).
// Used by patrols, CI, and the stress-test harness to verify no partial
// deletion has occurred. Delegates to the shared in-process lib so the
// boot-time check (instrumentation.ts) and this endpoint stay in sync.
import { NextResponse } from "next/server";
import { runSchemaGuard } from "@/lib/sgtx/schema-guard";

export const dynamic = "force-dynamic";

export async function GET() {
  const guard = await runSchemaGuard();
  const status = guard.ok ? 200 : 503;
  return NextResponse.json(
    {
      ok: guard.ok,
      status: guard.ok ? "HEALTHY" : "DEGRADED",
      ...guard,
    },
    { status }
  );
}
