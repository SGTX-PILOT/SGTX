import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { PRODUCTION_AUTHORIZED } from "@/lib/sgtx/gov/integration-mode";

export const dynamic = "force-dynamic";

// GET /api/sgtx/integrations — integration health telemetry.
//
// INT-3 GUARD (audit addendum §2, 2026-12-01): while the platform is NOT
// production-authorized, external integration telemetry is SIMULATED demo
// data by construction — no live external connection exists for any provider.
// This guard relabels every row at the API boundary so that no stored data
// state (however it got there) can ever be misrepresented in a portal,
// dashboard, report or API response as an operational external connection.
// The relabelling is removed automatically once PRODUCTION_AUTHORIZED flips
// true with real authorizations in place.
export async function GET() {
  const integrations = await db.integrationHealth.findMany({ orderBy: { category: "asc" } });
  if (PRODUCTION_AUTHORIZED) {
    return NextResponse.json(integrations);
  }
  return NextResponse.json(
    integrations.map((row) => ({
      ...row,
      name: row.name.startsWith("Simulated — ") ? row.name : `Simulated — ${row.name}`,
      status: "SIMULATED",
      lastIncident: "Synthetic demo telemetry — no live external connection (platform not production-authorized)",
    }))
  );
}
