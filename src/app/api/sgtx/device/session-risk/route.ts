import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { evaluateSessionRisk } from "@/lib/sgtx/governor/constitutional-addons";
import { missingRequiredField } from "@/lib/sgtx/http-error-map";
import { logger } from "@/lib/sgtx/logger";

export async function POST(req: NextRequest) {
  const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
  if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
  const body = _sjd1 as any;
  // Input validation — evaluateSessionRisk expects { tenantGtid, deviceFingerprint, ipAddress, countryCode }.
  const missing = missingRequiredField(body, ["tenantGtid", "deviceFingerprint", "ipAddress", "countryCode"]);
  if (missing) {
    return NextResponse.json({ ok: false, error: `${missing} required` }, { status: 400 });
  }
  try {
    const result = await evaluateSessionRisk(body);
    return NextResponse.json({ ok: true, ...result });
  } catch (err: any) {
    logger.error("[api/device/session-risk] POST failed", { error: err?.message });
    return NextResponse.json({ ok: false, error: err?.message || "internal error" }, { status: 500 });
  }
}
