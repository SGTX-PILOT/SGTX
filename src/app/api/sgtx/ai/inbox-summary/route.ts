import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { db } from "@/lib/db";
import { generateInboxSummary } from "@/lib/sgtx/ai/orchestrator";

// POST /api/sgtx/ai/inbox-summary  { tenant: GTID }
export async function POST(req: NextRequest) {
  const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const { tenant } = _sjd1 as any;
  if (!tenant) return NextResponse.json({ error: "tenant required" }, { status: 400 });

  const [tenantRec, inbox] = await Promise.all([
    db.tenant.findUnique({ where: { gtid: tenant } }),
    db.inboxItem.findMany({ where: { tenantGtid: tenant, dismissed: false }, orderBy: { priority: "desc" }, take: 8 }),
  ]);

  const result = await generateInboxSummary(inbox, tenantRec?.legalName || "User");
  return NextResponse.json(result);
}
