// @ts-nocheck
import { NextRequest, NextResponse } from "next/server";
import { confirmStep, getWorkflowState, SimpleModeError } from "@/lib/sgtx/simple-mode/engine";
import { getSimpleCaller, checkRateLimit, SIMPLE_MODE_HEADERS } from "@/lib/sgtx/simple-mode/api-helpers";

export const dynamic = "force-dynamic";

// POST /api/sgtx/simple-mode/[ustn]/confirm
// The responsible party confirms a milestone step (cargo pickup, port arrival).
//   body: { stepKey, reference?, note? }

export async function POST(req: NextRequest, ctx: { params: Promise<{ ustn: string }> }) {
  try {
    const { ustn } = await ctx.params;
    const callerGtid = getSimpleCaller(req);
    if (!callerGtid) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401, headers: SIMPLE_MODE_HEADERS });
    }
    const rl = checkRateLimit(callerGtid);
    if (!rl.allowed) {
      return NextResponse.json({ error: "RATE_LIMIT_EXCEEDED", retry_after_seconds: rl.retryAfterSec }, { status: 429, headers: SIMPLE_MODE_HEADERS });
    }

    const body = await req.json().catch(() => ({}));
    const stepKey = String(body?.stepKey || "");
    if (!stepKey) {
      return NextResponse.json({ error: "MISSING_FIELDS", message: "stepKey is required" }, { status: 400, headers: SIMPLE_MODE_HEADERS });
    }

    await confirmStep({ gtid: callerGtid }, {
      ustn,
      stepKey,
      reference: body?.reference ? String(body.reference) : undefined,
      note: body?.note ? String(body.note) : undefined,
    });

    const state = await getWorkflowState(ustn, callerGtid);
    const currentStep = state.steps.find((s) => s.isCurrent);
    return NextResponse.json(
      {
        ok: true,
        message: `Milestone confirmed. ${state.workflow.completedSteps}/10 steps complete. Current step: ${currentStep ? currentStep.title : "workflow finished"}.`,
        state,
      },
      { headers: SIMPLE_MODE_HEADERS },
    );
  } catch (e: any) {
    if (e instanceof SimpleModeError) {
      return NextResponse.json({ error: e.code, message: e.message }, { status: e.status, headers: SIMPLE_MODE_HEADERS });
    }
    return NextResponse.json({ error: "INTERNAL_ERROR", message: e?.message }, { status: 500, headers: SIMPLE_MODE_HEADERS });
  }
}
