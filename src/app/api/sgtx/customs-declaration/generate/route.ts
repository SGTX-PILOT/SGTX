import { logger } from "@/lib/sgtx/logger";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { requireSameTenant } from "@/lib/sgtx/governor/assert-tenant-access";
// SGTX Part 5.7 — Customs Declaration Generation.
//
// POST /api/sgtx/customs-declaration/generate
// Body: { ustn, tradeId }
//
// Auto-generates a Nafeza SAD (Single Administrative Document) from the
// Trade + Invoice + PackingPlan:
//   1. Fetches Trade (with buyer, seller, containers, latest invoice, packing plan).
//   2. Creates a `CustomsDeclaration` row (regime=EXPORT, status=DRAFT).
//   3. Generates the SAD XML using `generateSadXml` from
//      src/lib/sgtx/gov/nafeza.ts.
//   4. Returns { ok, declarationId, sadXml }.
//
// In production the platform would then submit the SAD via
// `submitDeclaration` (Part 7) and request certificates (phyto, COO, etc.).

import { NextRequest, NextResponse } from "next/server";
import { createHash } from "crypto";
import { db } from "@/lib/db";
import { generateSadXml } from "@/lib/sgtx/gov/nafeza";
// GATEWAY-FIX: use the customs-gateway lib's canonical §CREATE so the
// declaration row carries its extras (ustn, jurisdiction, adapterId,
// payloadHash) serialised in etaXml. The previous raw db.customsDeclaration
// create left extras empty → rowToDeclaration() defaulted jurisdiction="" →
// submitDeclaration() failed with "No adapter registered for jurisdiction ."
import { createDeclaration } from "@/lib/sgtx/customs-gateway";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const idor = requireSameTenant(req, body?.brokerGtid || body?.actorGtid || body?.signerGtid); if (idor) return idor;
    const govResult = await requireGovernor(req, { action: "sgtx.customs-declaration.generate", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const { ustn, tradeId } = body as { ustn?: string; tradeId?: string };
    // BROKER-FIX: the declaration must carry the filing broker's GTID —
    // submitDeclaration() runs verifyBrokerAuthorization() which rejects
    // declarations with brokerGtid=null ("Broker GTID is missing on the
    // declaration"). The CBR workflow files AS a broker, so the brokerGtid
    // (explicit) or actorGtid (caller) is recorded on the declaration row.

    if (!ustn) {
      return NextResponse.json({ error: "ustn required" }, { status: 400 });
    }

    // 1. Fetch the Trade + invoice + packing plan
    const trade = await db.trade.findUnique({
      where: { ustn },
      include: {
        buyer: true,
        seller: true,
        containers: true,
        invoices: { orderBy: { createdAt: "desc" }, take: 1 },
        customsDecls: true,
      },
    });
    if (!trade) {
      return NextResponse.json({ error: `Trade ${ustn} not found` }, { status: 404 });
    }
    const resolvedTradeId = tradeId || trade.id;

    const packingPlan = await db.packingPlan.findFirst({
      where: { ustn, locked: true },
      orderBy: { lockedAt: "desc" },
    });

    const invoice = trade.invoices[0];
    if (!invoice) {
      return NextResponse.json(
        {
          error:
            "No invoice found for this trade. Generate an invoice first via /api/sgtx/invoice/generate.",
        },
        { status: 400 },
      );
    }

    // 2. Create the CustomsDeclaration row
    const declarationNo = `SAD-${new Date()
      .toISOString()
      .slice(0, 10)
      .replace(/-/g, "")}-${String(trade.customsDecls.length + 1).padStart(3, "0")}`;
    const regime = "EXPORT";

    // Broker attribution: explicit brokerGtid → caller actorGtid → caller's
    // tenant (from middleware x-tenant-gtid header). P0 FIX (session-6,
    // AUDIT-CROSS-PORTAL): previously fell back to null, which left 4 of 9
    // declarations unattributed → invisible to the CBR dashboard filter.
    // Now always attributes to the caller's tenant so the CBR dashboard slice
    // surfaces every declaration the broker's session filed.
    const callerTenantGtid = req.headers.get("x-tenant-gtid");
    const brokerGtid = body?.brokerGtid || body?.actorGtid || body?.signerGtid || callerTenantGtid || null;
    // Jurisdiction: EXPORT regime files in the ORIGIN country's gateway.
    const jurisdiction = (trade.originCountry || trade.seller?.country || "EG").toUpperCase();

    // Canonical gateway §CREATE — persists extras (ustn, jurisdiction,
    // adapterId, payloadHash) in etaXml so the lifecycle + submission gates
    // can resolve the country adapter.
    const gwDecl = await createDeclaration(ustn, jurisdiction, brokerGtid || "");
    if (!gwDecl?.id) {
      return NextResponse.json(
        { error: `Gateway declaration create failed for ${ustn} (${jurisdiction})` },
        { status: 500 },
      );
    }
    // Overlay the SAD filing metadata the gateway §CREATE doesn't set.
    const declaration = await db.customsDeclaration.update({
      where: { id: gwDecl.id },
      data: { declarationNo, regime, tradeId: resolvedTradeId },
    });

    // 3. Build the trade data structure for SAD generation
    const containerNos = trade.containers.map((c) => c.id).filter(Boolean);
    const sadTradeData = {
      ustn,
      declarationType: regime === "EXPORT" ? "EX" : "IM",
      customsOffice: trade.originPort || "EGALX",
      exporter: {
        name: trade.seller?.legalName || "SGTX Seller",
        country: trade.seller?.country || trade.originCountry,
        taxId: trade.seller?.gtid
          ? createHash("sha256").update(trade.seller.gtid).digest("hex").slice(0, 10).toUpperCase()
          : "",
      },
      importer: {
        name: trade.buyer?.legalName || "SGTX Buyer",
        country: trade.buyer?.country || trade.destCountry,
        taxId: trade.buyer?.gtid
          ? createHash("sha256").update(trade.buyer.gtid).digest("hex").slice(0, 10).toUpperCase()
          : "",
      },
      // P0 FIX (session-6, AUDIT-SHIPPING-MODES): read transportMode from the
      // Trade row instead of hard-coding "SEA". Normalize OCEAN→SEA (SAD uses
      // the legacy SEA label). Default to SEA only when the trade has no mode
      // set (backward-compat for legacy null-mode trades).
      transportMode: ({ OCEAN: "SEA", AIR: "AIR", ROAD: "ROAD", RAIL: "RAIL", RORO: "RORO", MULTIMODAL: "MULTIMODAL" } as Record<string, string>)[(trade.transportMode || "SEA").toUpperCase()] || "SEA",
      containers: containerNos,
      billOfLading: "",
      totalValue: invoice.amountUsd,
      incoterm: trade.incoterm,
      currency: invoice.currency || trade.currency || "USD",
      items: [
        {
          hsCode: trade.commodityHs || "",
          description: trade.commodity,
          quantity: packingPlan?.totalNetKg ?? trade.netWeightKg,
          unit: "KGM",
          grossWeightKg: packingPlan?.totalGrossKg ?? trade.grossWeightKg,
          netWeightKg: packingPlan?.totalNetKg ?? trade.netWeightKg,
          originCountry: trade.originCountry,
          value: trade.tradeValueUsd,
          currency: invoice.currency || trade.currency || "USD",
        },
      ],
    };

    const sadXml = generateSadXml(sadTradeData);
    const sadHash = createHash("sha256").update(sadXml).digest("hex");

    // 4. Persist the SAD document in its DEDICATED columns. Never write it to
    // etaXml — that column holds the gateway lifecycle extras JSON (ustn,
    // jurisdiction, adapterId, payloadHash); overwriting it previously broke
    // adapter resolution at submission ("No adapter registered for jurisdiction").
    await db.customsDeclaration.update({
      where: { id: declaration.id },
      data: { sadXml, sadHash, nafezaStatus: "DRAFT_GENERATED" },
    });

    // 5. Activity log
    await db.activity.create({
      data: {
        tradeId: resolvedTradeId,
        actorGtid: trade.sellerGtid,
        action: "CUSTOMS_DECLARATION_GENERATED",
        type: "SUCCESS",
        description: `Customs declaration ${declarationNo} generated for ${ustn}. Regime: ${regime}. SAD XML ${sadXml.length} bytes, sha256:${sadHash.slice(0, 16)}…. Linked to invoice ${invoice.number}.`,
        metadata: JSON.stringify({
          declarationId: declaration.id,
          declarationNo,
          regime,
          sadHash,
          invoiceId: invoice.id,
          packingPlanId: packingPlan?.id ?? null,
        }),
      },
    });

    return NextResponse.json({
      ok: true,
      declarationId: declaration.id,
      declarationNo,
      regime,
      sadXml,
      sadHash,
    });
  } catch (e: any) {
    logger.error("[customs-declaration/generate] error:", e);
    return NextResponse.json(
      { error: e.message || "Unknown error" },
      { status: 500 },
    );
  }
}
