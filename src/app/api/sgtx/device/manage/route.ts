import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { manageDevice } from "@/lib/sgtx/governor/constitutional-addons";
import { missingRequiredField } from "@/lib/sgtx/http-error-map";
import { logger } from "@/lib/sgtx/logger";

export async function POST(req: NextRequest) {
  const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
  if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
  const body = _sjd1 as any;
  // Input validation — manageDevice expects { deviceFingerprint, action, newName? }.
  const missing = missingRequiredField(body, ["deviceFingerprint", "action"]);
  if (missing) {
    return NextResponse.json({ ok: false, error: `${missing} required` }, { status: 400 });
  }
  const validActions = ["rename", "revoke", "force_logout", "unblock"];
  if (!validActions.includes(body.action)) {
    return NextResponse.json({ ok: false, error: `action must be one of: ${validActions.join(", ")}` }, { status: 400 });
  }
  try {
    const result = await manageDevice(body);
    if (!result.success) {
      return NextResponse.json({ ok: false, error: "device not found" }, { status: 404 });
    }
    return NextResponse.json({ ok: true, ...result });
  } catch (err: any) {
    logger.error("[api/device/manage] POST failed", { error: err?.message });
    return NextResponse.json({ ok: false, error: err?.message || "internal error" }, { status: 500 });
  }
}
