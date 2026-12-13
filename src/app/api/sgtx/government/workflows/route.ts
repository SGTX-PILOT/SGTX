// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// SGTX Phase 4 §5 — Multi-Agency Workflows API
//   GET  /api/sgtx/government/workflows — list MultiAgencyWorkflow rows
//        Query: ?jurisdictionCode=&operationType=&transportMode=&active=true
//   POST /api/sgtx/government/workflows — upsert a workflow
//        Body = CreateWorkflowInput (name + jurisdictionCode required).
import { NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { listWorkflows, upsertWorkflow } from "@/lib/sgtx/multi-agency";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

// GET — list workflows filtered by jurisdiction / operationType / transportMode / active.
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const jurisdictionCode = url.searchParams.get("jurisdictionCode") || undefined;
    const operationType = url.searchParams.get("operationType") || undefined;
    const transportMode = url.searchParams.get("transportMode") || undefined;
    // ?active=true → only active workflows; ?active=false → only inactive.
    // Omit → all.
    const activeRaw = url.searchParams.get("active");
    let active: boolean | undefined;
    if (activeRaw === "true") active = true;
    else if (activeRaw === "false") active = false;

    const workflows = await listWorkflows({
      jurisdictionCode,
      operationType,
      transportMode,
      active,
    });
    return NextResponse.json({ workflows, count: workflows.length });
  } catch (err: any) {
    logger.error("[api/sgtx/government/workflows] GET failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

// POST — upsert a workflow. Body = CreateWorkflowInput.
// The engine finds an existing workflow by (name, jurisdictionCode) and
// updates it; otherwise creates a new one.
export async function POST(req: Request) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.government.workflows", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "request body required" },
        { status: 400 },
      );
    }
    if (!body.name) {
      return NextResponse.json(
        { error: "name required" },
        { status: 400 },
      );
    }
    if (!body.jurisdictionCode) {
      return NextResponse.json(
        { error: "jurisdictionCode required" },
        { status: 400 },
      );
    }
    const workflow = await upsertWorkflow(body);
    return NextResponse.json({ workflow });
  } catch (err: any) {
    logger.error("[api/sgtx/government/workflows] POST failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
