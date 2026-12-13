// Seed a PackingPlan + PalletDetail with the non-uniform layer pattern
// "11 layers of 10 + 1 layer of 1" so the 3D Container Viewer has real data
// to render when called via GET /api/sgtx/packing/container-3d?ustn=SGTX-EG-26-F3A-21
//
// Run: bun run scripts/seed-packing-plan.ts
import { db } from "../src/lib/db";

const USTN = "SGTX-EG-26-F3A-21";
const SELLER_GTID = "SGTX-EG-TRD-002139-7F3A";

async function main() {
  // Find the trade by the per-shipment USTN via Shipment → Trade
  const shipment = await db.shipment.findFirst({
    where: { ustn: USTN },
    include: { trade: true },
  });
  if (!shipment) {
    console.error(`✗ No shipment found for USTN ${USTN}. Run scripts/seed-tenants.ts + scripts/test-3-flows.ts first.`);
    process.exit(1);
  }
  const tradeId = shipment.trade?.id;
  const tradeMasterContract = shipment.trade?.masterContractId;
  console.log(`✓ Found shipment ${shipment.id} (sequence ${shipment.sequence}) for master contract ${tradeMasterContract}`);

  // 11 layers of 10 cartons + 1 cap layer of 1 carton = 111 total cartons.
  // Carton dims 240×400×180mm on EUR pallet 1200×800 → 5×2 = 10 cartons per layer.
  // 11 × 180mm = 1980mm + 150mm deck = 2130mm ≤ 2293mm container max ✓
  // 12 × 180mm = 2160mm + 150mm deck = 2310mm > 2293mm — doesn't fit, so the
  // 12th layer (cap) starts a NEW pallet (newPallet:true).
  const layerPatterns = JSON.stringify([
    { cartonsPerLayer: 10, layersCount: 11, layerHeightMm: 180, orientation: "standard", product: "Frozen Strawberries 500g" },
    { cartonsPerLayer: 1,  layersCount: 1,  layerHeightMm: 180, orientation: "centered",  product: "Frozen Strawberries 500g", newPallet: true },
  ]);
  const totalCartons = 111;
  const cartonNetKg = 0.5;
  const cartonTareKg = 0.05;
  const totalNetKg = +(totalCartons * cartonNetKg).toFixed(2);
  const totalGrossKg = +(totalCartons * (cartonNetKg + cartonTareKg)).toFixed(2);
  const palletHeightMm = 150 + 11 * 180; // 2130 — first pallet
  const palletWeightKg = totalGrossKg;   // both pallets together

  // Upsert the PackingPlan (idempotent — re-running the seed is safe)
  const existing = await db.packingPlan.findFirst({
    where: { ustn: USTN },
    include: { pallets: true },
  });
  if (existing) {
    console.log(`✓ PackingPlan already exists for ${USTN} (${existing.pallets.length} pallets). Updating layer patterns.`);
    await db.palletDetail.deleteMany({ where: { packingPlanId: existing.id } });
    await db.packingPlan.update({
      where: { id: existing.id },
      data: {
        layerPatterns,
        totalCartons,
        totalPallets: 2,
        totalNetKg,
        totalGrossKg,
        status: "LOCKED",
        locked: true,
        lockedAt: new Date(),
        loomHash: "sha256:seed-packing-plan-" + Date.now(),
      },
    });
    // Create 2 pallets: P-001 with 11 layers of 10, P-002 with 1 layer of 1
    await db.palletDetail.createMany({
      data: [
        {
          tradeId: tradeId || null,
          ustn: USTN,
          shipmentId: shipment.id,
          packingPlanId: existing.id,
          palletId: "P-001",
          sscc: "0000000" + Math.random().toString().slice(2, 8) + "1",
          sequence: 1,
          layerIndex: 1,
          layerPatterns: JSON.stringify([{ cartonsPerLayer: 10, layersCount: 11, layerHeightMm: 180, orientation: "standard", product: "Frozen Strawberries 500g" }]),
          totalCartons: 110,
          totalWeightKg: +(110 * (cartonNetKg + cartonTareKg)).toFixed(2),
          product: "Frozen Strawberries 500g",
          commodityHs: "0810.10",
          lotNumber: "LOT-2026-001",
          netWeightKg: +(110 * cartonNetKg).toFixed(2),
          grossWeightKg: +(110 * (cartonNetKg + cartonTareKg)).toFixed(2),
          originCountry: "EG",
          treatmentStatus: "cold_chain_maintained",
        },
        {
          tradeId: tradeId || null,
          ustn: USTN,
          shipmentId: shipment.id,
          packingPlanId: existing.id,
          palletId: "P-002",
          sscc: "0000000" + Math.random().toString().slice(2, 8) + "2",
          sequence: 2,
          layerIndex: 1,
          layerPatterns: JSON.stringify([{ cartonsPerLayer: 1, layersCount: 1, layerHeightMm: 180, orientation: "centered", product: "Frozen Strawberries 500g", newPallet: true }]),
          totalCartons: 1,
          totalWeightKg: +((cartonNetKg + cartonTareKg)).toFixed(2),
          product: "Frozen Strawberries 500g",
          commodityHs: "0810.10",
          lotNumber: "LOT-2026-001",
          netWeightKg: cartonNetKg,
          grossWeightKg: +(cartonNetKg + cartonTareKg).toFixed(2),
          originCountry: "EG",
          treatmentStatus: "cold_chain_maintained",
        },
      ],
    });
    console.log(`✓ Seeded 2 pallets (P-001 with 11×10, P-002 with 1×1 cap).`);
  } else {
    const plan = await db.packingPlan.create({
      data: {
        planId: `PP-${USTN}-001`,
        tradeId: tradeId || null,
        ustn: USTN,
        sellerGtid: SELLER_GTID,
        status: "LOCKED",
        planData: JSON.stringify({ total_cartons: totalCartons, layer_pattern: "11×10 + 1×1 centered", commodity: "Frozen Strawberries 500g", cartonDimensionsMm: { length: 240, width: 400, height: 180 } }),
        layerPatterns,
        totalCartons,
        totalPallets: 2,
        totalNetKg,
        totalGrossKg,
        carbonFootprintKg: 0,
        loomHash: "sha256:seed-packing-plan-" + Date.now(),
        locked: true,
        lockedAt: new Date(),
      },
    });
    await db.palletDetail.createMany({
      data: [
        {
          tradeId: tradeId || null,
          ustn: USTN,
          shipmentId: shipment.id,
          packingPlanId: plan.id,
          palletId: "P-001",
          sscc: "0000000" + Math.random().toString().slice(2, 8) + "1",
          sequence: 1,
          layerIndex: 1,
          layerPatterns: JSON.stringify([{ cartonsPerLayer: 10, layersCount: 11, layerHeightMm: 180, orientation: "standard", product: "Frozen Strawberries 500g" }]),
          totalCartons: 110,
          totalWeightKg: +(110 * (cartonNetKg + cartonTareKg)).toFixed(2),
          product: "Frozen Strawberries 500g",
          commodityHs: "0810.10",
          lotNumber: "LOT-2026-001",
          netWeightKg: +(110 * cartonNetKg).toFixed(2),
          grossWeightKg: +(110 * (cartonNetKg + cartonTareKg)).toFixed(2),
          originCountry: "EG",
          treatmentStatus: "cold_chain_maintained",
        },
        {
          tradeId: tradeId || null,
          ustn: USTN,
          shipmentId: shipment.id,
          packingPlanId: plan.id,
          palletId: "P-002",
          sscc: "0000000" + Math.random().toString().slice(2, 8) + "2",
          sequence: 2,
          layerIndex: 1,
          layerPatterns: JSON.stringify([{ cartonsPerLayer: 1, layersCount: 1, layerHeightMm: 180, orientation: "centered", product: "Frozen Strawberries 500g", newPallet: true }]),
          totalCartons: 1,
          totalWeightKg: +(cartonNetKg + cartonTareKg).toFixed(2),
          product: "Frozen Strawberries 500g",
          commodityHs: "0810.10",
          lotNumber: "LOT-2026-001",
          netWeightKg: cartonNetKg,
          grossWeightKg: +(cartonNetKg + cartonTareKg).toFixed(2),
          originCountry: "EG",
          treatmentStatus: "cold_chain_maintained",
        },
      ],
    });
    console.log(`✓ Created PackingPlan ${plan.id} with 2 pallets (P-001 + P-002).`);
  }

  // Verify
  const finalPlan = await db.packingPlan.findFirst({
    where: { ustn: USTN },
    include: { pallets: true },
  });
  console.log(`\nFinal state:`);
  console.log(`  Plan ID:     ${finalPlan?.id}`);
  console.log(`  Status:      ${finalPlan?.status}`);
  console.log(`  Total cartons: ${finalPlan?.totalCartons}`);
  console.log(`  Layer pattern (plan): ${finalPlan?.layerPatterns}`);
  console.log(`  Pallets: ${finalPlan?.pallets.length}`);
  for (const p of finalPlan?.pallets || []) {
    console.log(`    • ${p.palletId} (sscc=${p.sscc.slice(0, 14)}…, cartons=${p.totalCartons}, layers=${p.layerPatterns})`);
  }
}

main().catch(e => { console.error("SEED FAILED:", e); process.exit(1); });
