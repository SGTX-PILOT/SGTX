// SGTX — Phase 0 step 0.13 Readiness Assessment endpoint (blueprint gap R1)
// Returns the 4-artefact readiness assessment for a tenant:
//   Trust Passport init, TRI init, sandbox available, onboarding-skippable + banner
import { NextResponse } from "next/server";
import { assessReadiness } from "@/lib/sgtx/readiness";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const tenantGtid =
    url.searchParams.get("gtid") ||
    // default to the first tenant for demo convenience
    "SGTX-EG-TRD-0001-AB";

  try {
    const assessment = await assessReadiness(tenantGtid);
    return NextResponse.json(assessment, {
      status: assessment.overall === "READY" ? 200 : 200, // advisory — always 200
    });
  } catch (e) {
    return NextResponse.json(
      {
        ok: false,
        error: (e as Error).message,
        tenantGtid,
      },
      { status: 500 },
    );
  }
}
