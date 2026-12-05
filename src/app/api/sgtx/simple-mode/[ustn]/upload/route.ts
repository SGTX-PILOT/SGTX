// @ts-nocheck
import { NextRequest, NextResponse } from "next/server";
import { submitDocument, getWorkflowState, SimpleModeError } from "@/lib/sgtx/simple-mode/engine";
import { getSimpleCaller, checkRateLimit, SIMPLE_MODE_HEADERS } from "@/lib/sgtx/simple-mode/api-helpers";
import { SIMPLE_UPLOAD_MAX_BYTES } from "@/lib/sgtx/simple-mode/definition";

export const dynamic = "force-dynamic";

// POST /api/sgtx/simple-mode/[ustn]/upload  (multipart/form-data)
// The responsible party uploads one document for the CURRENT step.
//   form fields: stepKey, docType, documentNumber, note?
//   file (optional): PDF/PNG/JPEG/WEBP/TXT/JSON — hashed (SHA-256), stored
//   inline when ≤1MB so parties can re-download it from the activity feed.

export async function POST(req: NextRequest, ctx: { params: Promise<{ ustn: string }> }) {
  try {
    const { ustn } = await ctx.params;
    const callerGtid = getSimpleCaller(req);
    if (!callerGtid) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401, headers: SIMPLE_MODE_HEADERS });
    }
    const rl = checkRateLimit(callerGtid);
    if (!rl.allowed) {
      return NextResponse.json({ error: "RATE_LIMIT_EXCEEDED", retry_after_seconds: rl.retryAfterSec }, { status: 429, headers: SIMPLE_MODE_HEADERS });
    }

    const contentType = req.headers.get("content-type") || "";
    let stepKey = "", docType = "", documentNumber = "", note = "";
    let fileName: string | undefined;
    let fileMime: string | undefined;
    let fileBytes: Uint8Array | undefined;

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      stepKey = String(form.get("stepKey") || "");
      docType = String(form.get("docType") || "");
      documentNumber = String(form.get("documentNumber") || "");
      note = String(form.get("note") || "");
      const file = form.get("file");
      if (file && typeof file !== "string") {
        if (file.size > SIMPLE_UPLOAD_MAX_BYTES * 4) {
          return NextResponse.json(
            { error: "FILE_TOO_LARGE", message: `File exceeds the ${Math.round((SIMPLE_UPLOAD_MAX_BYTES * 4) / 1024)}KB limit` },
            { status: 413, headers: SIMPLE_MODE_HEADERS },
          );
        }
        fileName = file.name;
        fileMime = file.type || "application/octet-stream";
        fileBytes = new Uint8Array(await file.arrayBuffer());
      }
    } else {
      const body = await req.json().catch(() => ({}));
      stepKey = body?.stepKey || "";
      docType = body?.docType || "";
      documentNumber = body?.documentNumber || "";
      note = body?.note || "";
    }

    if (!stepKey || !docType) {
      return NextResponse.json({ error: "MISSING_FIELDS", message: "stepKey and docType are required" }, { status: 400, headers: SIMPLE_MODE_HEADERS });
    }

    await submitDocument(
      { gtid: callerGtid },
      { ustn, stepKey, docType, documentNumber, note: note || undefined, fileName, fileMime, fileBytes },
    );

    const state = await getWorkflowState(ustn, callerGtid);
    const currentStep = state.steps.find((s) => s.isCurrent);
    return NextResponse.json(
      {
        ok: true,
        message: `${state.workflow.completedSteps}/10 steps complete. Current step: ${currentStep ? currentStep.title : "workflow finished"}.`,
        state,
      },
      { headers: SIMPLE_MODE_HEADERS },
    );
  } catch (e: any) {
    if (e instanceof SimpleModeError) {
      return NextResponse.json({ error: e.code, message: e.message }, { status: e.status, headers: SIMPLE_MODE_HEADERS });
    }
    return NextResponse.json({ error: "INTERNAL_ERROR", message: e?.message }, { status: 500, headers: SIMPLE_MODE_HEADERS });
  }
}
