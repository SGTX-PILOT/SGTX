import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
export async function GET(req: NextRequest, { params }: { params: Promise<{ tenantId: string }> }) {
  try {
    const { tenantId } = await params;
    // IDOR fix (task 5-b): the middleware injects `x-tenant-gtid` from the
    // verified session JWT. The path param must match it — otherwise any
    // valid JWT could read any tenant's KYC status. Platform admins
    // (ADMIN / SGTX_ADMIN / PLATFORM_ADMIN) may legitimately inspect tenants
    // (the admin Registration Queue depends on this pattern).
    const callerGtid = req.headers.get("x-tenant-gtid");
    const callerRole = req.headers.get("x-role");
    const isAdmin = callerRole === "ADMIN" || callerRole === "SGTX_ADMIN" || callerRole === "PLATFORM_ADMIN";
    if (callerGtid !== tenantId && !isAdmin) {
      return NextResponse.json({ error: "Cross-tenant access denied", code: "TENANT_SCOPE_VIOLATION" }, { status: 403 });
    }
    const tenant = await db.tenant.findUnique({ where: { gtid: tenantId }, select: { gtid: true, kybTier: true, lifecycleState: true, sanctionsCleared: true } });
    if (!tenant) return NextResponse.json({ error: "Tenant not found" }, { status: 404 });
    const kycStatus = tenant.lifecycleState === "VERIFIED" ? "VERIFIED" : tenant.kybTier >= 2 ? "PENDING" : "REJECTED";
    return NextResponse.json({ ok: true, tenantGtid: tenant.gtid, kybTier: tenant.kybTier, lifecycleState: tenant.lifecycleState, sanctionsCleared: tenant.sanctionsCleared, kycStatus });
  } catch (e: any) { return NextResponse.json({ error: e.message }, { status: 500 }); }
}
