// @ts-nocheck
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSimpleCaller, SIMPLE_MODE_HEADERS } from "@/lib/sgtx/simple-mode/api-helpers";

export const dynamic = "force-dynamic";

// GET /api/sgtx/simple-mode/[ustn]/attachment/[eventId]
// Streams back a stored document file (inline base64 on the DOC_UPLOADED event)
// so any workflow party can re-download the uploaded artefact.

export async function GET(req: NextRequest, ctx: { params: Promise<{ ustn: string; eventId: string }> }) {
  try {
    const { ustn, eventId } = await ctx.params;
    const callerGtid = getSimpleCaller(req);
    if (!callerGtid) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401, headers: SIMPLE_MODE_HEADERS });
    }

    const wf = await db.simpleWorkflow.findUnique({ where: { ustn }, select: { id: true, exporterGtid: true, importerGtid: true, brokerGtid: true, logisticsGtid: true, truckingGtid: true } });
    if (!wf) {
      return NextResponse.json({ error: "WORKFLOW_NOT_FOUND" }, { status: 404, headers: SIMPLE_MODE_HEADERS });
    }

    // Party check — only workflow parties may fetch attachments.
    const isParty =
      callerGtid === wf.exporterGtid || callerGtid === wf.importerGtid ||
      callerGtid === wf.brokerGtid || callerGtid === wf.logisticsGtid || callerGtid === wf.truckingGtid;
    if (!isParty) {
      return NextResponse.json({ error: "NOT_AUTHORIZED", message: "Only workflow parties can download attachments" }, { status: 403, headers: SIMPLE_MODE_HEADERS });
    }

    const ev = await db.simpleWorkflowEvent.findFirst({
      where: { id: eventId, workflowId: wf.id, action: "DOC_UPLOADED" },
      select: { fileName: true, fileMime: true, fileBase64: true, documentNumber: true, docType: true },
    });
    if (!ev || !ev.fileBase64) {
      return NextResponse.json({ error: "ATTACHMENT_NOT_STORED", message: "This document was registered without an inline file copy" }, { status: 404, headers: SIMPLE_MODE_HEADERS });
    }

    const bytes = Buffer.from(ev.fileBase64, "base64");
    const safeName = (ev.fileName || `${ev.docType}-${ev.documentNumber || "document"}`).replace(/[^\w.\- ]/g, "_");
    return new NextResponse(new Uint8Array(bytes), {
      status: 200,
      headers: {
        ...SIMPLE_MODE_HEADERS,
        "Content-Type": ev.fileMime || "application/octet-stream",
        "Content-Disposition": `attachment; filename="${safeName}"`,
        "Content-Length": String(bytes.length),
      },
    });
  } catch (e: any) {
    return NextResponse.json({ error: "INTERNAL_ERROR", message: e?.message }, { status: 500, headers: SIMPLE_MODE_HEADERS });
  }
}
