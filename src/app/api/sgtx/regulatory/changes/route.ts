// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// §2 Regulatory Changes — list (GET) + detect/create (POST)
// GET  /api/sgtx/regulatory/changes?changeCategory=X&jurisdictionCode=Y&pipelineStatus=Z&impactSeverity=W
//      → listRegulatoryChanges
// POST /api/sgtx/regulatory/changes  body: DetectChangeInput  → detectRegulatoryChange
import { NextResponse } from "next/server";
import {
  listRegulatoryChanges,
  detectRegulatoryChange,
  isValidChangeCategory,
  isValidChangeType,
} from "@/lib/sgtx/regulatory-change";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const filters: any = {};
    const changeCategory = url.searchParams.get("changeCategory") || undefined;
    const jurisdictionCode =
      url.searchParams.get("jurisdictionCode") || undefined;
    const pipelineStatus = url.searchParams.get("pipelineStatus") || undefined;
    const impactSeverity =
      url.searchParams.get("impactSeverity") || undefined;
    const effectiveDateFrom = url.searchParams.get("effectiveDateFrom");
    const effectiveDateTo = url.searchParams.get("effectiveDateTo");
    if (changeCategory) filters.changeCategory = changeCategory;
    if (jurisdictionCode) filters.jurisdictionCode = jurisdictionCode;
    if (pipelineStatus) filters.pipelineStatus = pipelineStatus;
    if (impactSeverity) filters.impactSeverity = impactSeverity;
    if (effectiveDateFrom) filters.effectiveDateFrom = new Date(effectiveDateFrom);
    if (effectiveDateTo) filters.effectiveDateTo = new Date(effectiveDateTo);
    const changes = await listRegulatoryChanges(filters);
    return NextResponse.json({ changes });
  } catch (err: any) {
    logger.error("[api/sgtx/regulatory/changes] GET failed", {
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
    const govResult = await requireGovernor(req, { action: "sgtx.regulatory.changes", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "invalid body" }, { status: 400 });
    }
    if (!body.changeCategory || !isValidChangeCategory(body.changeCategory)) {
      return NextResponse.json(
        { error: "valid changeCategory required" },
        { status: 400 },
      );
    }
    if (!body.changeType || !isValidChangeType(body.changeType)) {
      return NextResponse.json(
        { error: "valid changeType required" },
        { status: 400 },
      );
    }
    if (!body.title || typeof body.title !== "string") {
      return NextResponse.json({ error: "title required" }, { status: 400 });
    }
    if (!body.jurisdictionCode || typeof body.jurisdictionCode !== "string") {
      return NextResponse.json(
        { error: "jurisdictionCode required" },
        { status: 400 },
      );
    }
    const change = await detectRegulatoryChange(body);
    return NextResponse.json({ change });
  } catch (err: any) {
    logger.error("[api/sgtx/regulatory/changes] POST failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
