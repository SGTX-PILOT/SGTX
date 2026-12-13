import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { db } from "@/lib/db";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
// POST /api/sgtx/inbox/snooze — Snooze a Smart Inbox item for N hours (blueprint 12A.1.1.5)
// Body: { inboxId: string, hours: number }
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const { inboxId, hours } = _sjd1 as any;
    if (!inboxId || !hours) {
      return NextResponse.json({ error: "inboxId and hours required" }, { status: 400 });
    }
    const snoozedUntil = new Date(Date.now() + Number(hours) * 60 * 60 * 1000);
    const item = await db.inboxItem.update({
      where: { id: inboxId },
      data: { snoozedUntil },
    });
    return NextResponse.json({ ok: true, item });
  } catch (e: any) {
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
