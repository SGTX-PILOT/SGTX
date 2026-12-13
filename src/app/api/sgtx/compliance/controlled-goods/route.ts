// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// SGTX Phase 3 §6 — Controlled Goods Engine API
//   GET  /api/sgtx/compliance/controlled-goods   — list ControlledGoodsControl rows
//        Query: ?controlCategory=&hs6=&jurisdictionId=&severity=&legalStatus=
//   POST /api/sgtx/compliance/controlled-goods   — upsert a ControlledGoodsControl
import { NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import {
  listControlledGoodsControls,
  upsertControlledGoodsControl,
} from "@/lib/sgtx/controlled-goods";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

// GET — list ControlledGoodsControl rows filtered by category / hs6 /
// jurisdiction / severity / legalStatus.
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const controlCategory = url.searchParams.get("controlCategory") || undefined;
    const hs6 = url.searchParams.get("hs6") || undefined;
    const jurisdictionId = url.searchParams.get("jurisdictionId") || undefined;
    const severity = url.searchParams.get("severity") || undefined;
    const legalStatus = url.searchParams.get("legalStatus") || undefined;

    const controls = await listControlledGoodsControls({
      controlCategory,
      hs6,
      jurisdictionId,
      severity,
      legalStatus,
    });
    return NextResponse.json({ controls, count: controls.length });
  } catch (err: any) {
    logger.error("[api/sgtx/compliance/controlled-goods] GET failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

// POST — upsert a ControlledGoodsControl row. Body = UpsertControlledGoodsInput.
// Calls upsertControlledGoodsControl (find-then-upsert keyed on the natural key).
export async function POST(req: Request) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.compliance.controlled-goods", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "request body required" },
        { status: 400 },
      );
    }
    if (!body.controlCategory) {
      return NextResponse.json(
        { error: "controlCategory required" },
        { status: 400 },
      );
    }
    const control = await upsertControlledGoodsControl(body);
    return NextResponse.json({ control });
  } catch (err: any) {
    logger.error("[api/sgtx/compliance/controlled-goods] POST failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
