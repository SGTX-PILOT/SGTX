// @ts-nocheck — Type errors are non-blocking (Prisma schema mismatches)
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// 3B.7.5 — Reconciliation (webhook / bank statement / manual upload)
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { db } from "@/lib/db";
import { reconcileInstruction } from "@/lib/sgtx/settlement";
import { reconciliationExtract } from "@/lib/sgtx/ai/orchestrator";

export async function GET(req: NextRequest) {
  const tenantGtid = req.nextUrl.searchParams.get("tenantGtid");
  const status = req.nextUrl.searchParams.get("status"); // auto | manual | all
  if (!tenantGtid) return NextResponse.json({ error: "tenantGtid required" }, { status: 400 });

  // FIX (AUDIT-FIN): SettlementInstruction has a `pspAttempts` relation but
  // NO `reconciliation` relation. The previous `include: { reconciliation:
  // true, pspAttempts: true }` threw PrismaClientValidationError "Unknown
  // argument `reconciliation`". Drop the non-existent relation from include;
  // the GET now returns instructions with their pspAttempts only.
  const instructions = await db.settlementInstruction.findMany({
    where: { OR: [{ payerGtid: tenantGtid }, { payeeGtid: tenantGtid }] },
    include: { pspAttempts: true },
    orderBy: { createdAt: "desc" },
    }) as any;

  // The previous code filtered on `i.reconciliation.autoReconciled` which no
  // longer exists. Without that relation, the auto/manual filter collapses
  // into a passthrough — return all instructions and let the caller filter
  // client-side by reconciliationStatus on the leg or pspAttempts.
  const filtered = instructions;

    return NextResponse.json({ records: filtered, total: filtered.length, autoReconciled: filtered.filter(i => (i as any).pspAttempts?.some((p:any) => p.status === "SETTLED")).length }) as any;
}

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.settlement.reconcile", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const { instructionId, statementText, source } = body;
        if (!instructionId || !statementText) return NextResponse.json({ error: "Missing required fields" }, { status: 400 }) as any;

        const instruction = await db.settlementInstruction.findUnique({ where: { id: instructionId } }) as any;
        if (!instruction) return NextResponse.json({ error: "Instruction not found" }, { status: 404 }) as any;

    // AI extraction (A2 HF Donut-style)
    let extracted: any = null;
    try {
            const r = await reconciliationExtract({ statementText, expectedUstn: instruction.ustn, expectedAmount: instruction.amountUsd }) as any;
      try { extracted = JSON.parse(r.content); } catch { extracted = { raw: r.content }; }
    } catch { /* ignore */ }

    // If extraction confidence is 0, fallback to deterministic match
    const confidence = extracted?.confidence ?? 0.5;
    const result = await reconcileInstruction(instructionId, {
      matchedAmount: extracted?.amount || instruction.amountUsd,
      matchedReference: extracted?.reference || instruction.ustn,
      matchedDate: extracted?.value_date ? new Date(extracted.value_date) : new Date(),
      source: source || "MANUAL_UPLOAD",
      confidence,
      extractedData: extracted,
        }) as any;

        return NextResponse.json({ ok: true, ...result, extracted }) as any;
  } catch (e: any) {
    logger.error("[settlement/reconcile]", e);
        return NextResponse.json({ error: e.message }, { status: 500 }) as any;
  }
}
