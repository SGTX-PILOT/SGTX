// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// §5 Transport Documents — list (GET) + create (POST)
// GET  /api/sgtx/transport/documents?ustn=X&graphId=Y&legId=Z&documentType=W&status=V&issuerGtid=U
// POST /api/sgtx/transport/documents  body: CreateDocInput
import { NextResponse } from "next/server";
import {
  listTransportDocuments,
  createTransportDocument,
} from "@/lib/sgtx/transport-documents";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const filters: any = {};
    const ustn = url.searchParams.get("ustn") || undefined;
    const graphId = url.searchParams.get("graphId") || undefined;
    const legId = url.searchParams.get("legId") || undefined;
    const documentType = url.searchParams.get("documentType") || undefined;
    const status = url.searchParams.get("status") || undefined;
    const issuerGtid = url.searchParams.get("issuerGtid") || undefined;
    if (ustn) filters.ustn = ustn;
    if (graphId) filters.graphId = graphId;
    if (legId) filters.legId = legId;
    if (documentType) filters.documentType = documentType;
    if (status) filters.status = status;
    if (issuerGtid) filters.issuerGtid = issuerGtid;
    const documents = await listTransportDocuments(filters);
    return NextResponse.json({ documents });
  } catch (err: any) {
    logger.error("[api/transport/documents] GET failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

export async function POST(req: Request) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.transport.documents", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "invalid body" }, { status: 400 });
    }
    if (!body.documentType) {
      return NextResponse.json(
        { error: "documentType required" },
        { status: 400 },
      );
    }
    const document = await createTransportDocument(body);
    if (document && document.ok === false) {
      return NextResponse.json(
        { error: document.error || "createTransportDocument failed" },
        { status: 400 },
      );
    }
    return NextResponse.json({ document });
  } catch (err: any) {
    logger.error("[api/transport/documents] POST failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
