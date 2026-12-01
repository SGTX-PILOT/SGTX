import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { getCaller } from "@/lib/sgtx/auth/caller";
import { db } from "@/lib/db";

// GET /api/sgtx/tasks — List tasks for a tenant (blueprint 12A.10)
export async function GET(req: NextRequest) {
  const tenantGtid = req.nextUrl.searchParams.get("tenantGtid");
  const status = req.nextUrl.searchParams.get("status");
  if (!tenantGtid) return NextResponse.json({ error: "tenantGtid required" }, { status: 400 });
  const tasks = await db.task.findMany({
    where: {
      tenantGtid,
      ...(status ? { status } : {}),
    },
    orderBy: { priority: "desc" },
    take: 50,
  });
  return NextResponse.json({ tasks });
}

// POST /api/sgtx/tasks — Create a task OR perform an action (blueprint 12A.10)
//   Body with action=complete : marks task as DONE
//   Body with action=escalate : bumps escalation_level (0→1→2→3→4)
//   Body without action        : create new task
export async function POST(req: NextRequest) {
  // P0 SECURITY FIX (Task 6-D): IDOR — the `complete` + `escalate` actions
  // previously fetched/updated the task by body-supplied taskId alone, so an
  // authenticated tenant could complete or escalate another tenant's task
  // (altering its status, escalation level, completedAt). Now scoped to the
  // caller's tenantGtid via post-fetch ownership check on Task.tenantGtid.
  const caller = getCaller(req);
  if (!caller.isAuthenticated || !caller.tenantGtid) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }
  const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.tasks", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
  const action = body.action;

  if (action === "complete") {
    const { taskId } = body;
    if (!taskId) return NextResponse.json({ error: "taskId required" }, { status: 400 });
    const existing = await db.task.findUnique({ where: { id: taskId } });
    if (!existing || existing.tenantGtid !== caller.tenantGtid) {
      return NextResponse.json({ error: "task not found" }, { status: 404 });
    }
    const task = await db.task.update({
      where: { id: taskId },
      data: { status: "DONE", completedAt: new Date() },
    });
    return NextResponse.json({ ok: true, task });
  }

  if (action === "escalate") {
    const { taskId } = body;
    if (!taskId) return NextResponse.json({ error: "taskId required" }, { status: 400 });
    const existing = await db.task.findUnique({ where: { id: taskId } });
    if (!existing || existing.tenantGtid !== caller.tenantGtid) return NextResponse.json({ error: "task not found" }, { status: 404 });
    const nextLevel = Math.min((existing.escalationLevel || 0) + 1, 4);
    const status = nextLevel >= 3 ? "ESCALATED" : existing.status;
    const task = await db.task.update({
      where: { id: taskId },
      data: { escalationLevel: nextLevel, status },
    });
    return NextResponse.json({ ok: true, task });
  }

  const { tenantGtid, tradeId, title, description, priority, dueDate, assignedToGtid } = body;
  if (!tenantGtid || !title) return NextResponse.json({ error: "tenantGtid and title required" }, { status: 400 });
  // P0 SECURITY FIX (Task 6-D): a non-admin caller can only create tasks for
  // their OWN tenant — otherwise they could inject a task into another
  // tenant's worklist (and the subsequent list-by-tenant query would surface
  // it as if it were the victim's). Pin to caller.tenantGtid.
  const effectiveTenantGtid =
    caller.role === "ADMIN" || caller.role === "PLATFORM_ADMIN" || caller.role === "OWNER"
      ? tenantGtid
      : caller.tenantGtid;
  const task = await db.task.create({
    data: {
      tenantGtid: effectiveTenantGtid,
      tradeId: tradeId || null,
      title,
      description: description || null,
      priority: priority || 50,
      dueDate: dueDate ? new Date(dueDate) : null,
      assignedToGtid: assignedToGtid || null,
      status: "OPEN",
    },
  });
  return NextResponse.json({ ok: true, task });
}
