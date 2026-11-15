// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
// §6 Insurance — close lifecycle
// POST /api/sgtx/finance/insurance/[id]/close
import { NextResponse } from "next/server";
import { closeLifecycle } from "@/lib/sgtx/insurance-lifecycle";
import { logger } from "@/lib/sgtx/logger";
import { mapDomainError } from "@/lib/sgtx/http-error-map";

export const dynamic = "force-dynamic";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    if (!id) {
      return NextResponse.json({ error: "id required" }, { status: 400 });
    }
    const lifecycle = await closeLifecycle(id);
    return NextResponse.json({ lifecycle });
  } catch (err: any) {
    logger.error("[api/finance/insurance/[id]/close] POST failed", {
      error: err?.message,
    });
    const { status, message } = mapDomainError(err);
    return NextResponse.json({ error: message }, { status });
  }
}
