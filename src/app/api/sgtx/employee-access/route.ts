import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

// PUT /api/sgtx/employee-access
// Body: { employeeId, portalId, restrictMode, allowedTabs[], deniedTabs[] }
// Admin sets what an employee can see within a portal
export async function PUT(req: NextRequest) {
  try {
    const callerGtid = req.headers.get("x-tenant-gtid");
    if (!callerGtid) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

    const body = await req.json();
    const { employeeId, portalId, restrictMode = "ALL", allowedTabs = [], deniedTabs = [] } = body;

    if (!employeeId || !portalId) {
      return NextResponse.json({ error: "employeeId and portalId required" }, { status: 400 });
    }

    // Verify the employee belongs to the caller's tenant (or caller is platform admin)
    const emp = await db.employee.findUnique({
      where: { id: employeeId },
      select: { tenantGtid: true, fullName: true },
    });
    if (!emp) return NextResponse.json({ error: "Employee not found" }, { status: 404 });

    if (callerGtid !== emp.tenantGtid) {
      const caller = await db.tenant.findUnique({ where: { gtid: callerGtid }, select: { type: true } });
      if (caller?.type !== "ADM") return NextResponse.json({ error: "Not authorized for this employee" }, { status: 403 });
    }

    const config = await db.employeePortalAccess.upsert({
      where: { employeeId_portalId: { employeeId, portalId } },
      create: {
        employeeId, tenantGtid: emp.tenantGtid, portalId,
        restrictMode,
        allowedTabs: JSON.stringify(allowedTabs),
        deniedTabs: JSON.stringify(deniedTabs),
      },
      update: {
        restrictMode,
        allowedTabs: JSON.stringify(allowedTabs),
        deniedTabs: JSON.stringify(deniedTabs),
      },
    });

    return NextResponse.json({
      ok: true,
      employee: emp.fullName,
      portalId,
      restrictMode,
      allowedTabs,
      deniedTabs,
    });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

// GET /api/sgtx/employee-access?employeeId=X&portalId=Y
// Returns the access config for a specific employee+portal
export async function GET(req: NextRequest) {
  try {
    const callerGtid = req.headers.get("x-tenant-gtid");
    if (!callerGtid) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

    const employeeId = req.nextUrl.searchParams.get("employeeId");
    const portalId = req.nextUrl.searchParams.get("portalId");
    if (!employeeId || !portalId) {
      return NextResponse.json({ error: "employeeId and portalId required" }, { status: 400 });
    }

    const config = await db.employeePortalAccess.findUnique({
      where: { employeeId_portalId: { employeeId, portalId } },
    });

    if (!config) {
      return NextResponse.json({ restrictMode: "ALL", allowedTabs: [], deniedTabs: [] });
    }

    // Defensive parse: a legacy row with malformed JSON must degrade to the
    // safe default (ALL) instead of 500-ing the whole portal shell.
    const parseTabs = (raw: string | null | undefined): string[] => {
      try {
        const v = JSON.parse(raw ?? "[]");
        return Array.isArray(v) ? v.map(String) : [];
      } catch {
        return [];
      }
    };

    return NextResponse.json({
      restrictMode: config.restrictMode,
      allowedTabs: parseTabs(config.allowedTabs),
      deniedTabs: parseTabs(config.deniedTabs),
    });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
