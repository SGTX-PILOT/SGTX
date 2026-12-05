import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { freshDb as db } from "@/lib/db-fresh";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
// POST /api/sgtx/employee — Direct employee creation (admin shortcut)
// Body: { tenantGtid, fullName, email, role, allowRoleSwitching? }
//
// This is the direct-creation counterpart to /api/sgtx/employee/invite
// (which also sends a simulated invitation email). PortalContent.tsx uses
// it as a resilience fallback when the invite endpoint is unavailable.
// The body contract is identical to /employee/invite so callers can swap
// between the two without changes.
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, {
      action: "sgtx.employee.create",
      actorGtid: body?.actorGtid || body?.signerGtid,
      resourceUstn: body?.ustn,
      payload: body,
    });
    if (govResult) return govResult;

    const { tenantGtid, fullName, email, role, allowRoleSwitching } = body;

    if (!tenantGtid || !fullName || !email || !role) {
      return NextResponse.json(
        { error: "tenantGtid, fullName, email, role required" },
        { status: 400 },
      );
    }

    const validRoles = ["OWNER", "ADMIN", "OPERATOR", "DRIVER", "INSPECTOR", "ANALYST", "OFFICER"];
    if (!validRoles.includes(role)) {
      return NextResponse.json(
        { error: `role must be one of: ${validRoles.join(", ")}` },
        { status: 400 },
      );
    }

    const tenant = await db.tenant.findUnique({ where: { gtid: tenantGtid } });
    if (!tenant) return NextResponse.json({ error: "Tenant not found" }, { status: 404 });

    const existing = await db.employee.findFirst({ where: { tenantGtid, email } });
    if (existing) {
      return NextResponse.json(
        { error: "Employee with this email already exists" },
        { status: 409 },
      );
    }

    const colors = ["#475569", "#7b3fa0", "#0f9d58", "#d4321a", "#c2410c", "#1a6fb0", "#ca8a04"];
    const avatarColor = colors[Math.floor(Math.random() * colors.length)];
    const employee = await db.employee.create({
      data: {
        tenantGtid,
        fullName,
        email,
        role,
        allowRoleSwitching: Boolean(allowRoleSwitching),
        avatarColor,
        // Employee has no `status` column — the equivalent is isActive (default true).
        isActive: true,
      },
    });

    return NextResponse.json({ ok: true, id: employee.id, employee });
  } catch (e: any) {
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}
