// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
// §17.1 Telex Release — two-step, carrier-authoritative (Master Logistics Baseline).
// POST /api/sgtx/transport/documents/[id]/telex-release
//   body: { action: "request" | "confirm", actorGtid }
//
// STEP 1 (request): the shipper/holder requests telex release — records the
//   request in the payload audit trail; the document stays ISSUED. No release.
// STEP 2 (confirm): ONLY the issuing carrier (or a Governor-authorized party)
//   confirms — this is the authoritative action that transitions
//   ISSUED → SURRENDERED with telex markers. AI, a customer click or an
//   unverified message cannot complete telex release (baseline §17.1).
import { NextResponse } from "next/server";
import { requestTelexRelease, confirmTelexRelease } from "@/lib/sgtx/transport-documents";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    if (!id) {
      return NextResponse.json({ error: "id required" }, { status: 400 });
    }
    const { safeJsonBody } = await import("@/lib/sgtx/safe-json");
    const { data: body, error } = await safeJsonBody(req);
    if (error) return NextResponse.json({ error: `invalid body: ${error}` }, { status: 400 });
    const actor = String(body?.actorGtid || body?.requestedBy || body?.confirmedBy || "");
    if (!actor) {
      return NextResponse.json(
        { error: "actorGtid required — telex release must be actor-attributed (baseline §17.1)" },
        { status: 400 },
      );
    }
    const action = body?.action === "confirm" ? "confirm" : "request";

    // Governor gate for BOTH steps (request is a commercial action; confirm
    // is the authoritative carrier action — double-gated).
    const govResult = await requireGovernor(req, {
      action: `sgtx.transport.documents.id.telex-release.${action}`,
      actorGtid: actor,
      resourceUstn: body?.ustn,
      payload: body,
    });
    if (govResult) return govResult;

    if (action === "request") {
      const result = await requestTelexRelease(id, actor);
      if (result && result.ok === false) {
        const status =
          result.error === "DOCUMENT_NOT_FOUND"
            ? 404
            : result.error === "TELEX_REQUEST_AUTHORITY_DENIED"
              ? 403
              : 400;
        return NextResponse.json({ error: result.error, detail: result }, { status });
      }
      return NextResponse.json({
        document: result,
        note: "telex release REQUESTED — awaiting carrier confirmation (the authoritative step)",
      });
    }

    // confirm — carrier-authoritative
    const result = await confirmTelexRelease(id, actor, { authorizedBy: "GOVERNOR" });
    if (result && result.ok === false) {
      const status =
        result.error === "DOCUMENT_NOT_FOUND"
          ? 404
          : result.error === "TELEX_CONFIRM_AUTHORITY_DENIED"
            ? 403
            : 400;
      return NextResponse.json({ error: result.error, detail: result }, { status });
    }
    return NextResponse.json({
      document: result,
      note: "telex release CONFIRMED by carrier-authoritative actor — document SURRENDERED",
    });
  } catch (err: any) {
    logger.error("[api/transport/documents/[id]/telex-release] POST failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
