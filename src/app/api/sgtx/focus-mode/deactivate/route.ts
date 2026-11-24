// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { requireSameTenant } from "@/lib/sgtx/governor/assert-tenant-access";
import { NextRequest, NextResponse } from "next/server";
import { deactivateFocusMode } from "@/lib/sgtx/focus-mode";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

// POST /api/sgtx/focus-mode/deactivate — end the current focus window.
// Body: { tenantGtid, deactivatedBy? }
//   → { ok }
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const idor = requireSameTenant(req, body?.tenantGtid); if (idor) return idor;
  if (!body.tenantGtid) {
    return NextResponse.json({ error: "tenantGtid required" }, { status: 400 });
  }
  try {
    const result = await deactivateFocusMode(body.tenantGtid, body.deactivatedBy || "system");
    return NextResponse.json({ ...result });
  } catch (e: any) {
    logger.error("[api/focus-mode/deactivate] failed:", e?.message || e);
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
