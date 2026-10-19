// 7.2 — Nafeza: submit declaration, request certificate, certify
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { submitNafezaDeclaration, requestNafezaCertificate, certifyNafezaDeclaration } from "@/lib/sgtx/government";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const govResult = await requireGovernor(req, { action: "sgtx.government.nafeza", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const { action } = body;
    if (action === "certificate") {
      const result = await requestNafezaCertificate({ declarationId: body.declarationId, type: body.type, labReportRef: body.labReportRef, ustn: body.ustn });
      if (!result.ok) return NextResponse.json({ error: result.reason }, { status: 400 });
      return NextResponse.json(result);
    }
    if (action === "certify") {
      const result = await certifyNafezaDeclaration({ declarationId: body.declarationId, brokerGtid: body.brokerGtid, ustn: body.ustn });
      if (!result.ok) return NextResponse.json({ error: result.reason }, { status: 400 });
      return NextResponse.json(result);
    }
    // Default: submit declaration. Validate required fields before calling the
    // engine so callers get a 400 with actionable context instead of a 500
    // from `input.goods.map(...)` / `input.transport.*` on undefined payloads.
    const missing: string[] = [];
    if (!body.ustn) missing.push("ustn");
    if (!body.traderGtid) missing.push("traderGtid");
    if (!body.acid) missing.push("acid");
    if (!body.invoiceNumber) missing.push("invoiceNumber");
    if (typeof body.invoiceValue !== "number") missing.push("invoiceValue");
    if (!body.etaUuid) missing.push("etaUuid");
    if (!Array.isArray(body.goods) || body.goods.length === 0) missing.push("goods (non-empty array)");
    if (!Array.isArray(body.certificateRequests)) missing.push("certificateRequests (array, may be empty)");
    if (!body.transport || !body.transport.incoterm) missing.push("transport.incoterm");
    if (missing.length > 0) {
      return NextResponse.json(
        { error: "Missing required fields", missing, hint: "POST /api/sgtx/government/nafeza expects: { ustn, traderGtid, brokerGtid?, acid, invoiceNumber, invoiceValue, etaUuid, goods[], certificateRequests[], transport{incoterm,portOfLoading,portOfDischarge,vesselName} }. action:'certificate'|'certify' take different fields." },
        { status: 400 },
      );
    }
    const result = await submitNafezaDeclaration(body);
    if (!result.ok) return NextResponse.json({ error: result.reason, fallback: (result as any).fallback }, { status: 400 });
    return NextResponse.json(result);
  } catch (e: any) { logger.error("[government/nafeza]", e); return NextResponse.json({ error: e.message }, { status: 500 }); }
}
