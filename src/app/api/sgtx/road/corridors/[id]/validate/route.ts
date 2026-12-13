// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
// POST /api/sgtx/road/corridors/{id}/validate — validate corridor
import { NextRequest, NextResponse } from "next/server";
import { validateCorridor } from "@/lib/sgtx/road-corridor";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    if (!id) {
      return NextResponse.json({ error: "corridor id required" }, { status: 400 });
    }
    const result = await validateCorridor(id);
    return NextResponse.json(result);
  } catch (err: any) {
    logger.error("[api/road/corridors/[id]/validate] POST failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
