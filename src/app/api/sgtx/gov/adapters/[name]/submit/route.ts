import { logger } from "@/lib/sgtx/logger";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { getCaller } from "@/lib/sgtx/auth/caller";
// POST /api/sgtx/gov/adapters/[name]/submit — submit a request to a gov adapter
//   (with idempotency check + queueing + retry)
//
// Body: {
//   requestId: string,  // UUID for idempotency
//   ustn: string,
//   operation: string,  // declaration.submit | certificate.request | aci.create | einvoice.submit
//   payload: any
// }
//
// Returns: GovResponse { ok, requestId, status, reference, retryCount, ... }
import { NextRequest, NextResponse } from "next/server";
import {
  submitGovRequest,
  GOV_ADAPTER_NAMES,
  GovRequest,
} from "@/lib/sgtx/gov/adapter-auth";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ name: string }> },
) {
  try {
    const { name } = await params;
    const upper = name.toUpperCase();
    if (!GOV_ADAPTER_NAMES.includes(upper as never)) {
      return NextResponse.json(
        {
          error: `Unknown government adapter "${name}". Valid: ${GOV_ADAPTER_NAMES.join(", ")}`,
        },
        { status: 404 },
      );
    }

    const body = await req.json().catch(() => ({}));
    const { requestId, ustn, operation, payload } = body || {};

    // H-02.7 (corrective v1): requireGovernor was IMPORTED but never INVOKED —
    // the route executed adapter submissions with no Governor enforcement.
    // Authentication + Governor are now enforced before any adapter submission.
    const caller = getCaller(req);
    if (!caller.isAuthenticated) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 },
      );
    }
    const govResult = await requireGovernor(req, {
      action: `sgtx.gov.adapters.${lowerName(upper)}.submit`,
      actorGtid: body?.actorGtid || body?.signerGtid || caller.tenantGtid || undefined,
      resourceUstn: ustn || undefined,
      payload: body,
    });
    if (govResult) return govResult;

    const missing: string[] = [];
    if (!requestId) missing.push("requestId");
    if (!ustn) missing.push("ustn");
    if (!operation) missing.push("operation");
    if (missing.length > 0) {
      return NextResponse.json(
        { error: `Missing required fields: ${missing.join(", ")}` },
        { status: 400 },
      );
    }

    const govRequest: GovRequest = {
      requestId: String(requestId),
      ustn: String(ustn),
      operation: String(operation),
      payload: payload ?? {},
    };

    const response = await submitGovRequest(upper, govRequest);

    // Corrective v1 (§6/Amendment 2): CARGOX/NAFEZA adapters fail closed at the
    // service layer; surface the blocked outcome as a structured unavailable
    // response (503) — containment, not implementation.
    const status = response.ok ? 200 : 502;
    return NextResponse.json(response, { status });
  } catch (e: any) {
    logger.error("[gov/adapters/[name]/submit]", e);
    return NextResponse.json(
      { error: e?.message ?? "Failed to submit government request" },
      { status: 500 },
    );
  }
}

function lowerName(upper: string): string {
  return upper.toLowerCase();
}
