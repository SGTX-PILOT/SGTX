// @ts-nocheck
// §2 Regulatory Changes — GET all pending changes (pipelineStatus < DEPLOYED, not REJECTED/ROLLED_BACK)
// GET /api/sgtx/regulatory/changes/pending
import { NextResponse } from "next/server";
import { getPendingChanges } from "@/lib/sgtx/regulatory-change";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function GET(_req: Request) {
  try {
    const changes = await getPendingChanges();
    return NextResponse.json({ changes, count: changes.length });
  } catch (err: any) {
    logger.error("[api/sgtx/regulatory/changes/pending] GET failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
