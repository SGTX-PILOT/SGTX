import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

// GET /api/sgtx/employee-access/list?tenant=GTID
// Lists all employees for the tenant (admin views + manages their access)
export async function GET(req: NextRequest) {
  try {
    const callerGtid = req.headers.get("x-tenant-gtid");
    if (!callerGtid) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

    const tenant = req.nextUrl.searchParams.get("tenant") || callerGtid;
    // Only the tenant's own admin or platform admin can list employees
    if (callerGtid !== tenant) {
      const caller = await db.tenant.findUnique({ where: { gtid: callerGtid }, select: { type: true } });
      if (caller?.type !== "ADM") return NextResponse.json({ error: "Not authorized" }, { status: 403 });
    }

    const employees = await db.employee.findMany({
      where: { tenantGtid: tenant },
      select: {
        id: true, fullName: true, email: true, role: true, isActive: true,
        avatarColor: true, lastLoginAt: true, tenantGtid: true,
      },
      orderBy: { fullName: "asc" },
    });

    // Attach access configs for each employee
    const withAccess = await Promise.all(employees.map(async (emp) => {
      const access = await db.employeePortalAccess.findMany({
        where: { employeeId: emp.id },
        select: { portalId: true, allowedTabs: true, deniedTabs: true, restrictMode: true },
      });
      return { ...emp, portalAccess: access };
    }));

    return NextResponse.json({ count: withAccess.length, employees: withAccess });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
