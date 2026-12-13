import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { initiatePasskeyRecovery } from "@/lib/sgtx/governor/constitutional-addons";
import { missingRequiredField } from "@/lib/sgtx/http-error-map";
import { logger } from "@/lib/sgtx/logger";

export async function POST(req: NextRequest) {
  const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
  if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
  const body = _sjd1 as any;
  // Input validation — initiatePasskeyRecovery expects { tenantGtid, notarisedIdHash,
  //   employmentProofHash, signatory1Gtid, signatory2Gtid }.
  const missing = missingRequiredField(body, [
    "tenantGtid",
    "notarisedIdHash",
    "employmentProofHash",
    "signatory1Gtid",
    "signatory2Gtid",
  ]);
  if (missing) {
    return NextResponse.json({ ok: false, error: `${missing} required` }, { status: 400 });
  }
  try {
    const result = await initiatePasskeyRecovery(body);
    return NextResponse.json({ ok: true, ...result });
  } catch (err: any) {
    logger.error("[api/device/passkey-recovery] POST failed", { error: err?.message });
    return NextResponse.json({ ok: false, error: err?.message || "internal error" }, { status: 500 });
  }
}
