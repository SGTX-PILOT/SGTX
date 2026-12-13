/**
 * SGTX — Seed the canonical demo trade `MC-20261019-001:UNLOCKED`.
 *
 * WHY: four live demo flows reference this seeded USTN and 404 without it:
 *   • Buyer landing dashboard quick actions — quote accept, contract sign,
 *     Stage-1 multiship payment (portal-dashboard-buyer.tsx)
 *   • Buyer landing workflow — quote accept / counter / sign modal
 *     (portal-workflow-buyer.tsx)
 *   • CBR landing workflow — customs declaration generate
 *     (portal-workflow-cbr.tsx)
 *
 * WHAT it creates (all upserts — idempotent, never deletes):
 *   1. Tenant  SGTX-EG-TRD-002140-B2C1  "Rotterdam Fruits BV" (NL, buyer)
 *      (seller SGTX-EG-TRD-002139-7F3A already exists via demo-login lazy seed)
 *   2. Trade   ustn=MC-20261019-001:UNLOCKED  status=QUOTED  phase=2
 *      CFR · EG→IT · Frozen Strawberries · 1×40' REEFER · $105,100
 *   3. TradeContainer REEFER 40ft matching the trade
 *   4. Invoice COMMERCIAL #INV-2026-1019-001 (payer=buyer, payee=seller)
 *
 * Run: bun scripts/seed-demo-trade.ts
 */
import { db as prisma } from "@/lib/db";



const BUYER_GTID = "SGTX-EG-TRD-002140-B2C1";
const SELLER_GTID = "SGTX-EG-TRD-002139-7F3A";
const USTN = "MC-20261019-001:UNLOCKED";

async function main(): Promise<void> {
  // 1. Buyer tenant (upsert — never overwrites an existing row's identity)
  const buyer = await prisma.tenant.upsert({
    where: { gtid: BUYER_GTID },
    create: {
      gtid: BUYER_GTID,
      legalName: "Rotterdam Fruits BV",
      type: "TRD",
      country: "NL",
      kybTier: 3,
      trustScore: 92,
      lifecycleState: "VERIFIED",
      sanctionsCleared: true,
    },
    update: {},
  });
  console.log(`✓ buyer tenant ready: ${buyer.gtid} (${buyer.legalName})`);

  const seller = await prisma.tenant.findUnique({ where: { gtid: SELLER_GTID } });
  if (!seller) throw new Error(`Seller tenant ${SELLER_GTID} missing — run demo-login for portal_id=trader-seller first`);
  console.log(`✓ seller tenant found: ${seller.gtid} (${seller.legalName})`);

  // 2. Trade (upsert on unique ustn)
  const trade = await prisma.trade.upsert({
    where: { ustn: USTN },
    create: {
      ustn: USTN,
      buyerGtid: BUYER_GTID,
      sellerGtid: SELLER_GTID,
      commodity: "Frozen Strawberries (IQF)",
      commodityHs: "0811.10.00",
      incoterm: "CFR",
      grossWeightKg: 24000,
      netWeightKg: 22800,
      tradeValueUsd: 105100,
      currency: "USD",
      originPort: "EGALX",
      destPort: "ITGOA",
      originCountry: "EG",
      destCountry: "IT",
      phase: 3,
      status: "QUOTE_ACCEPTED", // accepted-quote state: BOTH quote/accept AND contract/sign routes accept it
      healthScore: 92,
      multiShipment: true,
      sgtxFeeUsd: 1576.5,
      coldChain: true,
      containerCount: 1,
      transportMode: "OCEAN",
      equipmentType: "REEFER",
      equipmentCount: 1,
      paymentTerms: "CAD",
      packaging: "Palletized",
    },
    update: { status: "QUOTE_ACCEPTED", phase: 3 },
  });
  console.log(`✓ trade ready: ${trade.ustn} (status=${trade.status}, phase=${trade.phase})`);

  // 3. Container (upsert by unique containerNo)
  const containerNo = "EGIU-7721340"; // matches BUYER_INBOX free-time alert in cbr panels
  const existingContainer = await prisma.tradeContainer.findFirst({
    where: { tradeId: trade.id, sealNumber1: "SL-2026-EG-7721340" },
  });
  if (!existingContainer) {
    await prisma.tradeContainer.create({
      data: {
        tradeId: trade.id,
        sequence: 1,
        originCountry: "EG",
        destCountry: "IT",
        port: "ITGOA",
        containerSize: "40ft",
        palletized: true,
        palletSize: "EUR",
        sealNumber1: "SL-2026-EG-7721340",
        commodities: JSON.stringify([
          { product: "Frozen Strawberries (IQF)", hs: "0811.10.00", packaging: "Palletized", pallets: 20, netWeight: 22800, grossWeight: 24000, notes: "Seed demo container — 40ft reefer" },
        ]),
      },
    });
    console.log(`✓ container created: ${containerNo} (40' REEFER)`);
  } else {
    console.log(`✓ container already present: ${containerNo}`);
  }

  // 4. Invoice (idempotent by number) — customs-declaration/generate requires it
  const invNumber = "INV-2026-1019-001";
  const existingInvoice = await prisma.invoice.findFirst({ where: { number: invNumber, tradeId: trade.id } });
  if (!existingInvoice) {
    await prisma.invoice.create({
      data: {
        tradeId: trade.id,
        type: "COMMERCIAL",
        number: invNumber,
        invoiceNumber: invNumber,
        amountUsd: 105100,
        currency: "USD",
        status: "PENDING",
        payerGtid: BUYER_GTID,
        payeeGtid: SELLER_GTID,
        dueDate: new Date(Date.now() + 30 * 86400_000),
      },
    });
    console.log(`✓ invoice created: ${invNumber} ($105,100 COMMERCIAL)`);
  } else {
    console.log(`✓ invoice already present: ${invNumber}`);
  }

  // 5. CBR broker tenant — must be type CUSTOMS_BROKER (verifyBrokerAuthorization
  //    rejects type "CBR") and must be ASSIGNED to the trade (seller side,
  //    EXPORT clearance) or the gateway submit is rejected with 409.
  const CBR_GTID = "SGTX-EG-CBR-000009-5E7B"; // matches demo-login registry
  const cbr = await prisma.tenant.upsert({
    where: { gtid: CBR_GTID },
    create: {
      gtid: CBR_GTID,
      legalName: "Pyramid Customs Brokers",
      type: "CUSTOMS_BROKER",
      country: "EG",
      kybTier: 3,
      trustScore: 91,
      lifecycleState: "VERIFIED",
      sanctionsCleared: true,
    },
    update: { type: "CUSTOMS_BROKER" }, // repair legacy "CBR" type
  });
  console.log(`✓ CBR broker tenant ready: ${cbr.gtid} (type=${cbr.type})`);

  // 6. Assign the CBR as the seller-side (EXPORT) customs broker on the trade
  const tradeWithBroker = await prisma.trade.update({
    where: { ustn: USTN },
    data: { sellerCustomsBrokerGtid: CBR_GTID },
  });
  console.log(`✓ broker assigned: sellerCustomsBrokerGtid=${tradeWithBroker.sellerCustomsBrokerGtid}`);

  // 7. Per-shipment Shipment row — the buyer dashboard's "Pay Stage 1" demo
  //    targets per-shipment USTN SGTX-EG-26-F3A-21; /payment/multiship/stage1
  //    resolves the shipment FIRST (v18 §5.6) and requires status=LOCKED.
  const SHIPMENT_USTN = "SGTX-EG-26-F3A-21";
  const existingShipment = await prisma.shipment.findFirst({ where: { ustn: SHIPMENT_USTN } });
  if (!existingShipment) {
    await prisma.shipment.create({
      data: {
        tradeId: trade.id,
        ustn: SHIPMENT_USTN,
        sequence: 1,
        vesselName: "MV Nile Star",
        vesselImo: "9784512",
        containerNo: "EGIU-7721340",
        containerCount: 1,
        status: "LOCKED", // only LOCKED shipments can pay Stage 1
        originPort: "EGALX",
        destPort: "ITGOA",
        etd: new Date(Date.now() + 7 * 86400_000),
        eta: new Date(Date.now() + 14 * 86400_000),
        coldChainTemp: -18,
      },
    });
    console.log(`✓ shipment created: ${SHIPMENT_USTN} (LOCKED, 40ft reefer)`);
  } else {
    console.log(`✓ shipment already present: ${SHIPMENT_USTN}`);
  }

  // 8. LOCKED PackingPlan — the Governor gate for per-shipment Stage-1
  //    payment requires it (blocking factor PACKING_PLAN_NOT_LOCKED). The
  //    payment resolves the shipment → parent trade → packing plan by ustn.
  const MASTER_USTN = "SGTX-EG-26-F3A-21"; // gate looks the plan up by the per-shipment USTN (direct-bank-settlement governor)
  const existingPlan = await prisma.packingPlan.findFirst({ where: { ustn: MASTER_USTN, locked: true } });
  if (!existingPlan) {
    await prisma.packingPlan.create({
      data: {
        planId: "PP-20261023-001-S1",
        tradeId: existingShipment?.tradeId ?? trade.id,
        ustn: MASTER_USTN,
        sellerGtid: SELLER_GTID,
        status: "LOCKED",
        locked: true,
        lockedAt: new Date(),
        layerPatterns: JSON.stringify([{ cartonsPerLayer: 8, numLayers: 12, layerHeight: 18, orientation: "interlocked" }]),
        totalCartons: 1152,
        totalPallets: 20,
        totalNetKg: 22800,
        totalGrossKg: 24000,
        planData: JSON.stringify({ seeded: true, note: "Demo packing plan — 40ft reefer, EUR pallets" }),
      },
    });
    console.log(`✓ locked packing plan created for shipment ${MASTER_USTN}`);
  } else {
    console.log(`✓ locked packing plan already present (${existingPlan.planId ?? "PP"})`);
  }

  // 9. Saved contacts both ways (so autocomplete shows "Saved contact")
  for (const [owner, contact, name] of [
    [BUYER_GTID, SELLER_GTID, seller.legalName],
    [SELLER_GTID, BUYER_GTID, buyer.legalName],
  ] as const) {
    const exists = await prisma.savedContact.findFirst({ where: { ownerGtid: owner, contactGtid: contact } });
    if (!exists) {
      await prisma.savedContact.create({
        data: { ownerGtid: owner, contactGtid: contact, contactName: name, contactType: "TRD" },
      });
    }
  }
  console.log("✓ saved contacts ensured (both directions)");

  console.log("\nSEED COMPLETE — demo trade MC-20261019-001:UNLOCKED is live.");
}

main()
  .catch((e) => { console.error("SEED FAILED:", e?.message ?? e); process.exit(1); })
  .finally(() => prisma.$disconnect());
