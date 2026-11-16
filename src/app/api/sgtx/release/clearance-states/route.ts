// SGTX — 8-state container clearance assessment (Master Logistics Baseline §6).
// GET /api/sgtx/release/clearance-states?ustn=...&containerNo=...
//   → the 8 independent clearance states (one never implies another):
//     GOVERNMENT_FINANCIAL_CLEARANCE, SGTX_FINANCIAL_CLEARANCE,
//     PROVIDER_FINANCIAL_CLEARANCE, CARRIER_RELEASE_AUTHORIZATION,
//     CUSTOMS_RELEASE_CLEARANCE, TERMINAL_RELEASE_ELIGIBILITY,
//     PHYSICAL_GATE_OUT_CONFIRMED, CUSTODY_TRANSFER_CONFIRMED.
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { assessContainerClearanceStates } from "@/lib/sgtx/release";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const ustn = req.nextUrl.searchParams.get("ustn");
    const containerNo = req.nextUrl.searchParams.get("containerNo");
    if (!ustn || !containerNo) {
      return NextResponse.json({ error: "ustn and containerNo query parameters required" }, { status: 400 });
    }
    const assessment = await assessContainerClearanceStates({ ustn, containerNo });
    if (!assessment) {
      return NextResponse.json({ error: "USTN_NOT_FOUND or CONTAINER_NOT_FOUND_FOR_USTN" }, { status: 404 });
    }
    return NextResponse.json(assessment);
  } catch (e: any) {
    logger.error("[api/release/clearance-states] GET failed", { error: e?.message });
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
