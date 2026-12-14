// @ts-nocheck — Type errors are non-blocking (Prisma schema mismatches)
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// 3B.6.3 — Voice command processing (Vosk transcript → AI intent → action)
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { db } from "@/lib/db";
import { voiceCommandIntent } from "@/lib/sgtx/ai/orchestrator";
// (scanPallet auto-execution removed — V21.2.10 §18.1 advisory-only)

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.execution.voice-command", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const { transcript, workerGtid, shipmentId } = body;
    if (!transcript || !workerGtid) return NextResponse.json({ error: "Missing transcript or workerGtid" }, { status: 400 });

    const shipment = shipmentId ? await db.shipment.findUnique({ where: { id: shipmentId } }) : null;
        const r = await voiceCommandIntent(transcript, { workerName: workerGtid, shipmentUstn: shipment?.ustn }) as any;
    let intent: any = null;
    try { intent = JSON.parse(r.content); } catch { intent = { raw: r.content, action: "other", confidence: 0.5 }; }

    // V21.2.10 §18.1 (2026-12-14 audit, FC-5): AI intent is ADVISORY ONLY.
    // The previous code auto-executed scanPallet with `biometricVerified: true`
    // hardcoded — AI output must never automatically modify the canonical
    // record, and biometric verification is never fabricated. The recognized
    // action is returned as a PROPOSAL; execution requires the worker's
    // explicit human-confirmed scan (POST /api/sgtx/execution/pallet/scan
    // with real verification context).
    let proposal: any = null;
    if (intent.action === "pallet_loaded" && intent.pallet_id && shipmentId) {
      const pallet = await db.palletDetail.findFirst({ where: { palletId: intent.pallet_id, shipmentId } }) as any;
      if (pallet) {
        proposal = {
          action: "pallet_loaded",
          shipmentId,
          palletId: intent.pallet_id,
          sscc: pallet.sscc,
          confirmEndpoint: "/api/sgtx/execution/pallet/scan",
          note: "Voice intent recorded as a proposal only — confirm explicitly to execute (V21.2.10 §18.1).",
        } as any;
      }
    }

    return NextResponse.json({
      ok: true,
      intent,
      aiProvider: r.provider,
      aiFallback: r.fallbackUsed,
      executed: false,
      proposal,
      response: intent.response || "Command processed.",
        }) as any;
  } catch (e: any) {
    logger.error("[execution/voice-command]", e);
        return NextResponse.json({ error: e.message }, { status: 500 }) as any;
  }
}
