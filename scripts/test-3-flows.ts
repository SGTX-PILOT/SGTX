// End-to-end test of the 3 core demo flows:
//   Test 1: USTN Generation on Contract Lock
//   Test 2: 3D Three.js container viewer (non-uniform layer stacking)
//   Test 3: ISO 20022 JSON split + pain.001 XML on Pay Stage 1
//
// Run: bun run scripts/test-3-flows.ts
// Hits the live dev server at http://localhost:3000.

import { signToken } from "../src/lib/v1/auth";

const BASE = "http://localhost:3000";
const SELLER_GTID = "SGTX-EG-TRD-002139-7F3A";
const BUYER_GTID = "SGTX-EG-TRD-002140-B2C1";

// Mint a real access JWT signed with the dev SESSION_SECRET
const sellerJwt = signToken({ sub: SELLER_GTID, tenantGtid: SELLER_GTID, role: "SELLER", csrf: "test-csrf-001" });
const buyerJwt = signToken({ sub: BUYER_GTID, tenantGtid: BUYER_GTID, role: "BUYER", csrf: "test-csrf-002" });

function log(label: string, body: any) {
  console.log(`\n────────── ${label} ──────────`);
  console.log(JSON.stringify(body, null, 2).slice(0, 2000));
}

async function jfetch(path: string, opts: RequestInit = {}) {
  const t0 = Date.now();
  const r = await fetch(`${BASE}${path}`, opts);
  const t = Date.now() - t0;
  const txt = await r.text();
  let body: any = txt;
  try { body = JSON.parse(txt); } catch { /* keep raw */ }
  return { status: r.status, body, ms: t, raw: txt };
}

async function main() {
  // =========================================================================
  // TEST 1: USTN Generation on Contract Lock (multi-shipment)
  // =========================================================================
  console.log("\n████████████████████████████████████████████████████████████████████████");
  console.log("██ TEST 1: USTN Generation on Contract Lock (multi-shipment)        ██");
  console.log("████████████████████████████████████████████████████████████████████████");

  // Step 1a: Create the master contract with 3 shipments
  const createResp = await jfetch("/api/sgtx/contract/multi-shipment/create", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${sellerJwt}`,
      "X-CSRF-Token": "test-csrf-001",
    },
    body: JSON.stringify({
      buyer_gtid: BUYER_GTID,
      seller_gtid: SELLER_GTID,
      shipment_count: 3,
      origin_country: "EG",
      dest_country: "NL",
      origin_port: "EGALX",
      dest_port: "NLRTM",
      commodity: "Frozen Strawberries",
      commodity_hs: "0810.10",
      incoterm: "CIF",
      currency: "USD",
      trade_value_usd: 300000,
      container_count: 3,
    }),
  });
  log("Step 1a — Create multi-shipment master contract", createResp.body);

  const shipments = (createResp.body as any)?.shipments || [];
  const firstShipmentId = shipments[0]?.shipment_id;
  console.log(`\n→ HTTP ${createResp.status} in ${createResp.ms}ms`);
  console.log(`→ master_contract_id: ${(createResp.body as any)?.master_contract_id}`);
  console.log(`→ first shipment_id: ${firstShipmentId}`);

  if (!firstShipmentId) {
    console.log("\n✗ FAILED — could not create master contract. Aborting Test 1.");
  } else {
    // Step 1b: Lock shipment #1 → this is where the USTN is generated
    const lockResp = await jfetch(`/api/sgtx/contract/multi-shipment/${firstShipmentId}/lock`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${sellerJwt}`,
        "X-CSRF-Token": "test-csrf-001",
      },
      body: JSON.stringify({ shipment_value_usd: 100000, currency: "USD" }),
    });
    log("Step 1b — Lock shipment #1 (Contract Lock)", lockResp.body);

    const ustn = (lockResp.body as any)?.ustn;
    console.log(`\n→ HTTP ${lockResp.status} in ${lockResp.ms}ms`);
    console.log(`→ Generated USTN: ${ustn}`);

    // Validate the USTN format: SGTX-{COUNTRY}-{YY}-{TRADER}-{SEQ}
    const ustnRegex = /^SGTX-([A-Z]{2})-(\d{2})-([A-Z0-9]{3,4})-(\d{1,6})$/;
    const m = ustn ? String(ustn).toUpperCase().match(ustnRegex) : null;
    if (m) {
      console.log(`\n✓ PASS — USTN format valid: SGTX-COUNTRY-YY-TRADER-SEQ`);
      console.log(`  • Country: ${m[1]} (expected EG)`);
      console.log(`  • Year:   ${m[2]} (expected 26 = 2026)`);
      console.log(`  • Trader: ${m[3]} (expected F3A from seller GTID ${SELLER_GTID})`);
      console.log(`  • Seq:    ${m[4]} (multi-shipment prefix=2 + shipment sequence=1 → "21")`);
    } else {
      console.log(`\n✗ FAIL — USTN does not match v18 §5.1 format. Got: ${ustn}`);
    }

    // Step 1c: Verify the USTN via the public verify endpoint
    const verifyResp = await jfetch(`/api/sgtx/ustn/verify?ustn=${ustn}`);
    log("Step 1c — Public USTN verify endpoint", verifyResp.body);
    console.log(`→ HTTP ${verifyResp.status} in ${verifyResp.ms}ms`);
  }

  // =========================================================================
  // TEST 2: 3D Three.js Container Viewer (non-uniform layer stacking)
  // =========================================================================
  console.log("\n\n████████████████████████████████████████████████████████████████████████");
  console.log("██ TEST 2: 3D Three.js Container Viewer (non-uniform layer stacking) ██");
  console.log("████████████████████████████████████████████████████████████████████████");

  // Step 2a: Hit the container-3d endpoint without a packing plan — should 404
  const emptyResp = await jfetch(`/api/sgtx/packing/container-3d?ustn=SGTX-EG-26-F3A-21`);
  log("Step 2a — container-3d endpoint (no packing plan in DB yet)", emptyResp.body);
  console.log(`→ HTTP ${emptyResp.status} in ${emptyResp.ms}ms`);
  if (emptyResp.status === 404) {
    console.log("→ Note: No packing plan exists in DB — the endpoint requires one to be created via");
    console.log("  POST /api/sgtx/packing-plan/lock or persistNonUniformPlan() in");
    console.log("  src/lib/sgtx/packing/non-uniform-stacking.ts");
  }

  // Step 2b: Try the non-uniform-stacking optimizer + validate endpoints
  const nuResp = await jfetch(`/api/sgtx/packing/non-uniform/optimise`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${sellerJwt}`, "X-CSRF-Token": "test-csrf-001" },
    body: JSON.stringify({
      ustn: "SGTX-EG-26-F3A-21",
      container: { maxLengthMm: 12032, maxWidthMm: 2352, maxHeightMm: 2393, maxPayloadKg: 28000 },
      items: [{
        sku: "STRAW-500G",
        name: "Frozen Strawberries 500g",
        cartonDimensionsMm: { length: 400, width: 300, height: 200 },
        cartonGrossWeightKg: 12,
        unitsPerCarton: 24,
        availableCartons: 111,
      }],
      palletDimensionsMm: { length: 1200, width: 800, height: 150 },
      palletMaxLayers: 12,
      palletMaxHeightMm: 2100,
      palletMaxWeightKg: 1500,
    }),
  });
  log("Step 2b — Non-uniform layer optimizer", nuResp.body);
  console.log(`→ HTTP ${nuResp.status} in ${nuResp.ms}ms`);

  // Step 2c: Try the regular packing/calculate endpoint
  const calcResp = await jfetch(`/api/sgtx/packing/calculate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ustn: "SGTX-EG-26-F3A-21",
      commodity_hs: "0810.10",
      cartons: 111,
      carton_dimensions_mm: { length: 400, width: 300, height: 200 },
      carton_weight_kg: 12,
      pallet_type: "EUR",
      container_type: "40ST",
    }),
  });
  log("Step 2c — Packing calculate endpoint", calcResp.body);
  console.log(`→ HTTP ${calcResp.status} in ${calcResp.ms}ms`);

  console.log("\n→ Findings from code exploration (concurrent Task agent):");
  console.log("  • The /api/sgtx/packing/container-3d endpoint returns JSON data");
  console.log("    (containerDimensions + pallets[] with positions + layerBreakdown STRING)");
  console.log("  • There is NO React component that imports @react-three/fiber to render");
  console.log("    pallets as 3D boxes. The only Three.js usage is in");
  console.log("    src/app/_components/reflection-pool.tsx (decorative landing page)");
  console.log("  • The ContainerPackingVisualizer in seller-add-ons.tsx is pure CSS 3D");
  console.log("    with hard-coded mock data — it renders pallets as solid rectangles,");
  console.log("    NO individual layer rendering");
  console.log("  • layerBreakdown is a STRING like \"11×10 + 1×1\" — not a structured array");
  console.log("    so even if a 3D viewer existed, it would need to parse the string");

  // =========================================================================
  // TEST 3: ISO 20022 JSON split + pain.001 XML on Pay Stage 1
  // =========================================================================
  console.log("\n\n████████████████████████████████████████████████████████████████████████");
  console.log("██ TEST 3: ISO 20022 JSON split + pain.001 XML on Pay Stage 1         ██");
  console.log("████████████████████████████████████████████████████████████████████████");

  // Step 3a: Call Pay Stage 1 (the actual endpoint used by the "Pay Stage 1" button
  // for multi-shipment trades)
  const ustn = "SGTX-EG-26-F3A-21";
  const payResp = await jfetch(`/api/sgtx/payment/multiship/stage1`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${buyerJwt}`, "X-CSRF-Token": "test-csrf-002" },
    body: JSON.stringify({
      ustn,
      payer_gtid: BUYER_GTID,
      total_amount: 1500,
      currency: "EGP",
      splits: [
        { payee_gtid: "EG-CUSTOMS", amount: 750, currency: "EGP", purpose: "Customs duty" },
        { payee_gtid: "EG-PORT", amount: 450, currency: "EGP", purpose: "Port handling" },
        { payee_gtid: "SGTX-PLATFORM", amount: 300, currency: "EGP", purpose: "SGTX fee 1.5%" },
      ],
    }),
  });
  log("Step 3a — Pay Stage 1 (multi-shipment) dispatch", payResp.body);
  console.log(`→ HTTP ${payResp.status} in ${payResp.ms}ms`);

  // Step 3b: Generate the pain.001 XML directly via /settlement/pain001.
  // SettlementLeg field names per src/lib/sgtx/direct-bank-settlement/index.ts:
  //   end_to_end_id, uetr?, beneficiary_id, beneficiary_name, amount, currency,
  //   rmt_inf, leg_id (used for leg_id.split to derive leg name)
  const pain001Resp = await jfetch(`/api/sgtx/settlement/pain001`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ustn,
      stage: 1,
      payerGtid: BUYER_GTID,
      fundingCurrency: "EGP",
      bankGtid: "EG-CBE-NBE",
      bankName: "National Bank of Egypt",
      legs: [
        { leg_id: `${ustn}-CUSTOMS`, end_to_end_id: `${ustn}-CUSTOMS`, uetr: crypto.randomUUID(), beneficiary_id: "EG-CUSTOMS", beneficiary_name: "Egypt Customs Authority", amount: 750, currency: "EGP", rmt_inf: `STAGE1|${ustn}|LEG=CUSTOMS|ACID=12345678` },
        { leg_id: `${ustn}-PORT`, end_to_end_id: `${ustn}-PORT`, uetr: crypto.randomUUID(), beneficiary_id: "EG-PORT", beneficiary_name: "Alexandria Port Authority", amount: 450, currency: "EGP", rmt_inf: `STAGE1|${ustn}|LEG=PORT|THC+HANDLING` },
        { leg_id: `${ustn}-SGTX-FEE`, end_to_end_id: `${ustn}-SGTX-FEE`, uetr: crypto.randomUUID(), beneficiary_id: "SGTX-PLATFORM", beneficiary_name: "SGTX Platform Fee Account", amount: 300, currency: "EGP", rmt_inf: `STAGE1|${ustn}|LEG=SGTX-FEE|1.5PCT` },
      ],
      totalAmount: 1500,
    }),
  });
  console.log(`\n→ HTTP ${pain001Resp.status} in ${pain001Resp.ms}ms`);
  console.log("────────── Step 3b — pain.001 XML output (first 3000 chars) ──────────");
  console.log((pain001Resp.body as any)?.xml?.slice(0, 3000) || JSON.stringify(pain001Resp.body, null, 2).slice(0, 3000));

  // Inspect the multi-leg manifest endpoint too
  const manifestResp = await jfetch(`/api/v1/payment/manifest/dispatch`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ustn, stage: 1 }),
  });
  console.log(`\n→ Manifest dispatch HTTP ${manifestResp.status} in ${manifestResp.ms}ms`);
  log("Step 3c — payment/manifest/dispatch (JSON multi-leg manifest)", manifestResp.body);

  // Summary
  console.log("\n\n████████████████████████████████████████████████████████████████████████");
  console.log("██ SUMMARY                                                          ██");
  console.log("████████████████████████████████████████████████████████████████████████");
}

main().catch(e => {
  console.error("FATAL:", e);
  process.exit(1);
});
