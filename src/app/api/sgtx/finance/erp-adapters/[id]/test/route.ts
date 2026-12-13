// @ts-nocheck
// §8 ERP Adapters — test-connection
// POST /api/sgtx/finance/erp-adapters/[id]/test
//
// GAP-FIX: finance-screens.tsx (ERP adapter test runner, line ~3795) calls
// this endpoint, but the route never existed — every test row 404'd and
// reported failure even for healthy adapters. The lib function
// `testConnection(id)` existed the whole time; this route wires it up.
import { NextResponse } from "next/server";
import { testConnection, getErpAdapter } from "@/lib/sgtx/erp-adapter";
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

    // 404 honestly when the adapter itself doesn't exist.
    const adapter = await getErpAdapter(id);
    if (!adapter) {
      return NextResponse.json(
        { error: `ERP adapter ${id} not found` },
        { status: 404 },
      );
    }

    const result = await testConnection(id);
    return NextResponse.json({ ok: !!result?.ok, adapter: result, adapterId: id });
  } catch (err: any) {
    logger.error("[api/finance/erp-adapters/[id]/test] POST failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
