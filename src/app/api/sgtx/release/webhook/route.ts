// 8.3.2 + 8.9 — Release Webhook (push to terminal) + Revocation
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { pushReleaseReadyWebhook, revokeReleaseAuthorisation } from "@/lib/sgtx/release";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.release.webhook", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (body.action === "revoke") {
      const result = await revokeReleaseAuthorisation({ ustn: body.ustn, containerNo: body.containerNo, reason: body.reason });
      if (!result.ok) return NextResponse.json({ error: result.reason }, { status: 400 });
      return NextResponse.json({ ok: true, revokedCount: result.revokedCount, message: "Release authorisations revoked. Next query will return HOLD." });
    }
    // Default: push webhook
    // API-AUDIT FIX 2026-11-11: new Date(undefined/invalid) threw "Invalid time
    // value" (500). Validate honestly → 400 with a plain-language reason.
    const validUntilTs = body.validUntil ? new Date(body.validUntil) : null;
    if (!validUntilTs || isNaN(validUntilTs.getTime())) {
      return NextResponse.json(
        { error: "validUntil is required and must be a valid ISO-8601 timestamp." },
        { status: 400 },
      );
    }
    const result = await pushReleaseReadyWebhook({ ustn: body.ustn, containerNo: body.containerNo, authorisationId: body.authorisationId, validUntil: validUntilTs, terminalGtid: body.terminalGtid });
    return NextResponse.json(result);
  } catch (e: any) { logger.error("[release/webhook]", e); return NextResponse.json({ error: e.message }, { status: 500 }); }
}
