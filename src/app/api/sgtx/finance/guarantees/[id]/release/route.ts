// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
// §5 Guarantees — release (discharge obligation)
// POST /api/sgtx/finance/guarantees/[id]/release
import { NextResponse } from "next/server";
import { releaseGuarantee } from "@/lib/sgtx/guarantee-engine";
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
    const guarantee = await releaseGuarantee(id);
    return NextResponse.json({ guarantee });
  } catch (err: any) {
    logger.error($1{ error: err?.message });
    const { status, message } = mapDomainError(err);
    return NextResponse.json({ error: message }, { status });
  }
}
