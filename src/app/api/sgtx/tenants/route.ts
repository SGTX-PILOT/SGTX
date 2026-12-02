import { NextResponse } from "next/server";
import { db } from "@/lib/db";

// GET /api/sgtx/tenants — all tenants for portal launcher
//
// HARDEN (P0-3): this route is public (used by the landing portal launcher to
// display tenant counts/names) and previously returned FULL Tenant rows —
// including `bankSwift`, `bankAccountNo`, and employee contact fields. That
// was an anonymous bank-account disclosure. It now returns a strict field
// whitelist: identity + public trust metadata only. Nothing financial,
// nothing contact-level, nothing internal.
export async function GET() {
  const tenants = await db.tenant.findMany({
    orderBy: { type: "asc" },
    select: {
      id: true,
      gtid: true,
      legalName: true,
      type: true,
      country: true,
      kybTier: true,
      trustScore: true,
      lifecycleState: true,
      sanctionsCleared: true,
      createdAt: true,
    },
  });
  return NextResponse.json(tenants);
}
