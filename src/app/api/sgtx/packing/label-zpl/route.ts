// 5.11 — Label Print Workflow (ZPL + PDF)
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { generateZplLabel, generateLabelPdf, requestLabelReprint } from "@/lib/sgtx/packing";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.packing.label-zpl", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const { action, sscc, palletId, productName, netWeightKg, grossWeightKg, ustn, lotNumber, coldTreatmentCert, language, template, reason, requestedBy } = body;

    if (action === "reprint") {
      const result = await requestLabelReprint({ palletId, reason, requestedBy });
      if (!result.ok) return NextResponse.json({ error: result.reason }, { status: 400 });
      return NextResponse.json(result);
    }

    const format = body.format || "zpl";
    if (format === "pdf") {
      const pdf = generateLabelPdf({ sscc, palletId, productName, netWeightKg: +netWeightKg, grossWeightKg: +grossWeightKg, ustn, template });
      return new NextResponse(pdf, { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="label-${palletId}.pdf"` } });
    }
    // ZPL default
    const zpl = generateZplLabel({ sscc, palletId, productName, netWeightKg: +netWeightKg, grossWeightKg: +grossWeightKg, ustn, lotNumber, coldTreatmentCert, language, template });
    return new NextResponse(zpl, { headers: { "Content-Type": "application/x-zpl", "Content-Disposition": `attachment; filename="label-${palletId}.zpl"` } });
  } catch (e: any) { logger.error("[packing/label]", e); return NextResponse.json({ error: e.message }, { status: 500 }); }
}
