// @ts-nocheck
// GET/POST /api/sgtx/fees/estimate/versions — versioned FEE_ESTIMATE artifact
// =============================================================================
// Workflow PDF Part C (Fee model): "The fee shown at quote time is a versioned
// FEE_ESTIMATE. The binding amount is the Fee Decision at lock."
//
//   POST { ustn }  → creates the NEXT version (v1, v2, …) — never overwrites;
//                    constitutionally clamped to 0.03%–1.50% of CFB.
//   GET  ?ustn=    → lists all versions (audit trail) + the binding Fee
//                    Decision once the FeeLock is ACTIVE (null before lock —
//                    the UI must then label the estimate as non-binding).
//
// Governor-gated on POST (a fee estimate version is a material record).
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { createFeeEstimate, listFeeEstimates, getBindingFeeDecision } from "@/lib/sgtx/fee-engine/fee-estimate";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const govResult = await requireGovernor(req, { action: "sgtx.fee.estimate.create", payload: await req.clone().json().catch(() => ({})) });
    if (govResult) return govResult;
    const body = await req.json().catch(() => ({}));
    const ustn = body?.ustn;
    if (!ustn) {
      return NextResponse.json({ error: "ustn required" }, { status: 400 });
    }
    const estimate = await createFeeEstimate(ustn, body?.basis);
    if (!estimate) {
      return NextResponse.json({ error: "Fee engine could not produce an estimate for this USTN" }, { status: 404 });
    }
    return NextResponse.json({ ok: true, estimate });
  } catch (e: any) {
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

export async function GET(req: NextRequest) {
  try {
    const ustn = req.nextUrl.searchParams.get("ustn");
    if (!ustn) {
      return NextResponse.json({ error: "ustn required" }, { status: 400 });
    }
    const [versions, binding] = await Promise.all([
      listFeeEstimates(ustn),
      getBindingFeeDecision(ustn),
    ]);
    return NextResponse.json({
      ok: true,
      ustn,
      versions,
      latestVersion: versions[0]?.version ?? null,
      bindingFeeDecision: binding, // null until FeeLock ACTIVE — estimate is then advisory only
    });
  } catch (e: any) {
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
