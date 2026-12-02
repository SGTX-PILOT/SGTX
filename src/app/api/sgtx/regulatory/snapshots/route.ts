// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// §5 Snapshot Versions — list (GET) + create (POST)
// GET  /api/sgtx/regulatory/snapshots?jurisdictionCode=X&changeId=Y&status=Z
//      → listSnapshotVersions
// POST /api/sgtx/regulatory/snapshots  body: CreateSnapshotInput  → createSnapshotVersion
import { NextResponse } from "next/server";
import {
  listSnapshotVersions,
  createSnapshotVersion,
} from "@/lib/sgtx/snapshot-versioning";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const filters: any = {};
    const jurisdictionCode =
      url.searchParams.get("jurisdictionCode") || undefined;
    const changeId = url.searchParams.get("changeId") || undefined;
    const status = url.searchParams.get("status") || undefined;
    if (jurisdictionCode) filters.jurisdictionCode = jurisdictionCode;
    if (changeId) filters.changeId = changeId;
    if (status) filters.status = status;
    const versions = await listSnapshotVersions(filters);
    return NextResponse.json({ versions });
  } catch (err: any) {
    logger.error("[api/sgtx/regulatory/snapshots] GET failed", {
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
    const govResult = await requireGovernor(req, { action: "sgtx.regulatory.snapshots", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "invalid body" }, { status: 400 });
    }
    if (!body.jurisdictionCode || typeof body.jurisdictionCode !== "string") {
      return NextResponse.json(
        { error: "jurisdictionCode required" },
        { status: 400 },
      );
    }
    const version = await createSnapshotVersion(body);
    return NextResponse.json({ version });
  } catch (err: any) {
    logger.error("[api/sgtx/regulatory/snapshots] POST failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
