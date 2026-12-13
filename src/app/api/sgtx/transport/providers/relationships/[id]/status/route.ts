// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// §2 Provider Relationship — update relationship status
// POST /api/sgtx/transport/providers/relationships/[id]/status  body: { newStatus }
import { NextResponse } from "next/server";
import { updateProviderRelationshipStatus } from "@/lib/sgtx/provider-relationship";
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
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.transport.providers.relationships.id.status", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!body?.newStatus) {
      return NextResponse.json(
        { error: "newStatus required" },
        { status: 400 },
      );
    }
    const result = await updateProviderRelationshipStatus(id, body.newStatus);
    if (result && result.ok === false) {
      return NextResponse.json(
        { error: result.error || "update failed" },
        { status: 400 },
      );
    }
    return NextResponse.json({ relationship: result });
  } catch (err: any) {
    logger.error(
      "[api/transport/providers/relationships/[id]/status] POST failed",
      { error: err?.message },
    );
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
