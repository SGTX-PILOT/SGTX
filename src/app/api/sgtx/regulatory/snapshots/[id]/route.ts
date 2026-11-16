// @ts-nocheck
// §5 Snapshot Versions — GET by DB id OR by versionId (RSV-…)
// GET /api/sgtx/regulatory/snapshots/[id]
import { NextResponse } from "next/server";
import { getSnapshotVersion } from "@/lib/sgtx/snapshot-versioning";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    if (!id) {
      return NextResponse.json({ error: "id required" }, { status: 400 });
    }
    const version = await getSnapshotVersion(id);
    if (!version) {
      return NextResponse.json(
        { error: "version not found" },
        { status: 404 },
      );
    }
    return NextResponse.json({ version });
  } catch (err: any) {
    logger.error("[api/sgtx/regulatory/snapshots/[id]] GET failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
