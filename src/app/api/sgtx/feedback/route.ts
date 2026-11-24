import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { requireSameTenant } from "@/lib/sgtx/governor/assert-tenant-access";
import { db } from "@/lib/db";

// GET /api/sgtx/feedback — List feedback tickets (blueprint 12A.8)
export async function GET(req: NextRequest) {
  const tenantGtid = req.nextUrl.searchParams.get("tenantGtid");
  const tickets = await db.feedbackTicket.findMany({
    where: tenantGtid ? { tenantGtid } : undefined,
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  return NextResponse.json({ tickets });
}

// POST /api/sgtx/feedback — Submit feedback (Bug/Feature/Help)
export async function POST(req: NextRequest) {
  const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const { tenantGtid, type, subject, description, priority, url, userAgent } = _sjd1 as any;
    const idor = requireSameTenant(req, tenantGtid); if (idor) return idor;
  if (!tenantGtid || !type || !subject) return NextResponse.json({ error: "tenantGtid, type, subject required" }, { status: 400 });
  const ticket = await db.feedbackTicket.create({
    data: {
      tenantGtid,
      type, // BUG | FEATURE | HELP
      subject,
      description: description || "",
      priority: priority || "NORMAL",
      url: url || null,
      userAgent: userAgent || null,
      status: "OPEN",
    },
  });
  // Smart Inbox to support team
  await db.inboxItem.create({
    data: {
      tenantGtid: "SGTX-EG-GOV-000001-9A0B",
      category: "GENERAL",
      priority: type === "BUG" ? 70 : 50,
      title: `${type} ticket: ${subject}`,
      description: `${description || ""} From: ${tenantGtid}`,
      ctaLabel: "Review",
    },
  });
  return NextResponse.json({ ok: true, ticket });
}
