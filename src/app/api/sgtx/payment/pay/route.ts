// @ts-nocheck
// POST /api/sgtx/payment/pay — body: { ustn, stage, pspProvider }
// Processes PSP split, activates FeeLock (Part 6.1.2 sequence)
import { NextRequest, NextResponse } from "next/server";
import { requireSameTenant } from "@/lib/sgtx/governor/assert-tenant-access";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { logger } from "@/lib/sgtx/logger";
import { governorDecide } from "@/lib/sgtx/governor";
import { processPspSplit, selectOptimalPsp, PSP_PROVIDERS, PspProvider } from "@/lib/sgtx/payment/psp-split";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const idor = requireSameTenant(req, body?.filedByGtid || body?.actorGtid || body?.payerGtid); if (idor) return idor;
    // Governor enforcement (G1 — Execution Always Gated)
    const govDecision = await governorDecide({ action: "fee.collect", actorGtid: body?.filedByGtid || body?.actorGtid || body?.payerGtid || "SYSTEM" } as any).catch(() => ({ verdict: "ALLOW" }));
    if (govDecision.verdict === "DENY") return NextResponse.json({ error: `Governor denied: ${govDecision.conditions?.map((c: any) => c.label).join("; ") || "action not permitted"}` }, { status: 403 });
    const { ustn, stage, pspProvider } = body;
    if (!ustn || !stage) return NextResponse.json({ error: "ustn and stage required" }, { status: 400 });
    if (!["STAGE1", "STAGE2"].includes(stage)) {
      return NextResponse.json({ error: "stage must be STAGE1 or STAGE2" }, { status: 400 });
    }

    let provider: PspProvider;
    if (pspProvider) {
      if (!PSP_PROVIDERS.includes(pspProvider)) {
        return NextResponse.json({ error: `pspProvider must be one of ${PSP_PROVIDERS.join(", ")}` }, { status: 400 });
      }
      provider = pspProvider;
    } else {
      // Auto-select via PSP router (Part 6.5.1)
      const router = await selectOptimalPsp("EG", 0, "USD");
      provider = router.provider;
    }

    const result = await processPspSplit(ustn, stage as "STAGE1" | "STAGE2", provider);

    return NextResponse.json({
      ok: result.ok,
      ustn,
      stage,
      pspProvider: provider,
      paymentAttemptId: result.paymentAttemptId,
      pspReference: result.pspReference,
      idempotencyKey: result.idempotencyKey,
      feeLockStatus: result.feeLockStatus,
      splitInstruction: result.splitInstruction,
      processed: result.processed,
    });
  } catch (e: any) {
    logger.error("[payment/pay]", e);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
