// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
// §5 Transport Documents — surrender a document (ISSUED → SURRENDERED).
// POST /api/sgtx/transport/documents/[id]/surrender  body: { surrenderedBy }
//
// LOG-BASELINE FIX (2026-11-11, Master Logistics Baseline §17.1): the
// requireGovernor import was DEAD — the route never invoked it, and
// surrenderDocument took no actor. Any caller could flip ISSUED →
// SURRENDERED. Now: Governor gate + actor attribution + carrier/holder
// authority verification inside the lib (see transport-documents/index.ts).
import { NextResponse } from "next/server";
import { surrenderDocument } from "@/lib/sgtx/transport-documents";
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
    if (!body?.surrenderedBy && !body?.actorGtid) {
      return NextResponse.json(
        { error: "surrenderedBy required — surrender must be actor-attributed (baseline §17.1)" },
        { status: 400 },
      );
    }
    // Governor gate (was a dead import before this fix).
    const govResult = await requireGovernor(req, {
      action: "sgtx.transport.documents.id.surrender",
      actorGtid: body?.actorGtid || body?.surrenderedBy,
      resourceUstn: body?.ustn,
      payload: body,
    });
    if (govResult) return govResult;
    // On a successful Governor decision the caller passed the governance
    // gate — the lib still independently verifies carrier/holder authority.
    const result = await surrenderDocument(
      id,
      String(body?.surrenderedBy || body?.actorGtid),
      { authorizedBy: "GOVERNOR" },
    );
    if (result && result.ok === false) {
      const status =
        result.error === "DOCUMENT_NOT_FOUND"
          ? 404
          : result.error === "SURRENDER_AUTHORITY_DENIED"
            ? 403
            : 400;
      return NextResponse.json(
        { error: result.error, detail: result },
        { status },
      );
    }
    return NextResponse.json({ document: result });
  } catch (err: any) {
    logger.error("[api/transport/documents/[id]/surrender] POST failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
