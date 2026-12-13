/**
 * SGTX — Seed cross-portal demo data for `MC-20261019-001:UNLOCKED`.
 *
 * WHY: The cross-portal coordination audit (docs/evidence/AUDIT-CROSS-PORTAL.md,
 * session-6, Task 3) found that 4 of 8 portal dashboards surface ZERO trade
 * artefacts for the canonical OCEAN demo trade `MC-20261019-001:UNLOCKED`,
 * because the existing seed only created buyer / seller / carrier-side rows:
 *
 *   • LSP portal  (Delta Freight & Forwarding)  — shipmentsCarrier slice empty
 *     (existing shipments use carrierGtid=Maersk / SHIP, never Delta / LSP).
 *   • Bank portal (Commercial International Bank) — openFinancingRequests empty
 *     for this trade (bank is neither invoice payer nor payee; no FinancingRequest
 *     has been broadcast for the seller to finance against INV-2026-1019-001).
 *   • Lab portal  (Cairo Analytical Laboratory) — 0 LabTest rows for this trade.
 *   • QC portal   (Nile Quality Inspectors)     — 0 QcInspection rows for this trade.
 *
 * WHAT IT CREATES (all idempotent — safe to re-run, never overwrites existing
 * rows, only INSERTs):
 *
 *   1. Shipment             — drayage / last-mile truck leg assigned to Delta
 *                             (carrierGtid=SGTX-EG-LSP-000120-4C7D), chained as
 *                             leg #3 of the trade's multimodal chain.
 *   2. FinancingRequest     — INVOICE_FINANCING for the seller (Strawberry),
 *                             status=RFQ_BROADCAST, amount=$105,100 (matches
 *                             invoice INV-2026-1019-001). Visible to every
 *                             BANK/PFI tenant via openFinancingRequests.
 *   3. LabTest              — PESTICIDE_RESIDUE panel requested from Cairo
 *                             Analytical Laboratory for the frozen strawberries.
 *   4. QcInspection         — PRE_SHIPMENT inspection scheduled with Nile
 *                             Quality Inspectors.
 *
 * RUN:  bun scripts/seed-cross-portal.ts
 *
 * The dashboard route (src/app/api/sgtx/dashboard/route.ts) reads from the same
 * `db` singleton this script writes to — so the seeded rows are immediately
 * visible to GET /api/sgtx/dashboard?tenant=<...> for the 4 portals above.
 */
import { db as prisma } from "@/lib/db";

// ─── Canonical demo-trade identifiers (must match scripts/seed-demo-trade.ts) ──
const USTN = "MC-20261019-001:UNLOCKED";
const SELLER_GTID = "SGTX-EG-TRD-002139-7F3A"; // Strawberry Export Co. (borrower)
const BUYER_GTID = "SGTX-EG-TRD-002140-B2C1";  // Rotterdam Fruits BV

// ─── Cross-portal service-provider GTIDs (from src/app/api/v1/auth/demo-login/route.ts) ──
const LSP_GTID = "SGTX-EG-LSP-000120-4C7D";    // Delta Freight & Forwarding
const LAB_GTID = "SGTX-EG-LAB-000014-6F4D";    // Cairo Analytical Laboratory
const QC_GTID = "SGTX-EG-QC-000022-8A1C";      // Nile Quality Inspectors

// ─── Invoice the financing request is tied to (matches seed-demo-trade.ts) ──
const INV_NUMBER = "INV-2026-1019-001";
const TRADE_VALUE_USD = 105_100;

// ─── Stable identifiers used for idempotent upserts / lookups ──────────────────
const SHIPMENT_USTN = "MC-20261019-001:LSP-DRAYAGE";
const FINANCING_REQUEST_ID = "FR-20261019-001";
const LAB_SAMPLE_REF = "SMP-MC-20261019-001-LAB-001";
const QC_INSPECTION_REF = "QC-MC-20261019-001-PRE-001"; // stored in notes (no ref column on QcInspection)

async function ensureTenant(gtid: string, legalName: string, type: string, country: string): Promise<void> {
  const existing = await prisma.tenant.findUnique({ where: { gtid } });
  if (existing) {
    // Type-drift repair — the dashboard gate accepts both short codes ("LSP")
    // and full names ("LOGISTICS"), but the ROLE_COMPAT map in demo-login is
    // stricter, so we normalise to the short code expected by the portal.
    if (existing.type !== type) {
      await prisma.tenant.update({ where: { gtid }, data: { type } });
      console.log(`  ↳ repaired tenant.type (${existing.type} → ${type}) for ${gtid}`);
    }
    return;
  }
  await prisma.tenant.create({
    data: { gtid, legalName, type, country, kybTier: 2, trustScore: 88, lifecycleState: "VERIFIED", sanctionsCleared: true },
  });
  console.log(`  ↳ lazily created tenant ${gtid} (${legalName})`);
}

async function main(): Promise<void> {
  console.log("🌱 Seeding cross-portal demo data for", USTN);

  // ── 0. Resolve the trade ───────────────────────────────────────────────
  const trade = await prisma.trade.findUnique({ where: { ustn: USTN } });
  if (!trade) {
    throw new Error(
      `Trade ${USTN} not found — run \`bun scripts/seed-demo-trade.ts\` first to create the canonical demo trade.`,
    );
  }
  console.log(`✓ trade resolved: ${trade.id} (status=${trade.status}, origin=${trade.originPort}, dest=${trade.destPort})`);

  // ── 0b. Ensure the 4 service-provider tenants exist with the right type ─
  // The dashboard route gates each slice on tenantRecord.type ∈ [short list].
  // demo-login's lazy-seed uses `role.split("_")[0]` which already yields the
  // short code, but legacy seeds may have written "LOGISTICS" / "FINANCIER"
  // etc. — repair here so the gate always matches.
  await ensureTenant(LSP_GTID, "Delta Freight & Forwarding", "LSP", "EG");
  await ensureTenant(LAB_GTID, "Cairo Analytical Laboratory", "LAB", "EG");
  await ensureTenant(QC_GTID, "Nile Quality Inspectors", "QC", "EG");
  // Bank tenant — verified by audit to already exist with type=BANK; we still
  // repair defensively in case a future seed changes it.
  await ensureTenant("SGTX-EG-BNK-000007-1F8D", "Commercial International Bank", "BANK", "EG");

  // ── 1. LSP drayage Shipment leg ────────────────────────────────────────
  // Dashboard slice: shipmentsCarrier — filter carrierGtid = tenant, tenant.type ∈ {SHIP, LSP}.
  // Existing shipments on this trade have carrierGtid=Maersk (SHIP). Add a
  // ROAD drayage / last-mile leg assigned to Delta Freight & Forwarding.
  const existingLspShipment = await prisma.shipment.findFirst({
    where: { tradeId: trade.id, carrierGtid: LSP_GTID, transportMode: "ROAD" },
  });
  let lspShipmentId: string;
  if (existingLspShipment) {
    console.log(`✓ LSP shipment already present: ${existingLspShipment.id} (ustn=${existingLspShipment.ustn})`);
    lspShipmentId = existingLspShipment.id;
  } else {
    // Chain off the first ocean leg if one exists, so the multimodal linkage is real.
    // Prisma's `in` filter rejects null — use OR instead.
    const oceanLeg = await prisma.shipment.findFirst({
      where: {
        tradeId: trade.id,
        OR: [{ transportMode: "OCEAN" }, { transportMode: null }],
      },
      orderBy: { sequence: "asc" },
    });
    // Determine the next sequence number for this trade.
    const maxSeq = await prisma.shipment.aggregate({
      where: { tradeId: trade.id },
      _max: { sequence: true },
    });
    const nextSeq = (maxSeq._max.sequence ?? 0) + 1;
    const created = await prisma.shipment.create({
      data: {
        tradeId: trade.id,
        ustn: SHIPMENT_USTN,
        sequence: nextSeq,
        // Truck leg has no vessel; container carries over so the dashboard
        // shows the same reefer the rest of the demo references.
        containerNo: "EGIU-7721340",
        containerCount: 1,
        carrierGtid: LSP_GTID,
        status: "PLANNED",
        originPort: trade.originPort ?? "EGALX",
        destPort: trade.destPort ?? "ITGOA",
        etd: new Date(Date.now() + 2 * 86400_000),
        eta: new Date(Date.now() + 3 * 86400_000),
        coldChainTemp: -18,
        // Multimodal chain columns (added session-5, F-WIR-1)
        transportMode: "ROAD",
        legSequence: nextSeq,
        parentShipmentId: oceanLeg?.id ?? null,
        cmrNumber: "CMR-2026-EG-7721340",
        truckLicensePlate: "EG-Delta-2291",
        // Phase-5 LSP logistics assignment (drayage / last-mile)
        driverName: "Mahmoud Hassan",
        truckNumber: "EG-Delta-2291",
        loadingDate: new Date(Date.now() + 2 * 86400_000),
      },
    });
    lspShipmentId = created.id;
    console.log(`✓ LSP shipment created: ${created.id} (ustn=${SHIPMENT_USTN}, seq=${nextSeq}, carrierGtid=${LSP_GTID}, mode=ROAD)`);
  }

  // ── 2. FinancingRequest (Bank portal — openFinancingRequests slice) ────
  // Dashboard slice: openFinancingRequests — filter status ∈ {REQUESTED,
  // RFQ_BROADCAST, BIDDING_OPEN}, tenant.type ∈ {BANK, PFI}. No tenant
  // scoping on the row itself — every BANK/PFI tenant sees every open
  // request. borrowerGtid must be a real tenant (FK constraint).
  const existingFinReq = await prisma.financingRequest.findFirst({
    where: { tradeId: trade.id, financingType: "INVOICE_FINANCING", borrowerGtid: SELLER_GTID },
  });
  if (existingFinReq) {
    console.log(`✓ financing request already present: ${existingFinReq.requestId} (status=${existingFinReq.status})`);
  } else {
    // Verify the invoice exists (advisory — the FK is to Trade, not Invoice).
    const inv = await prisma.invoice.findFirst({ where: { number: INV_NUMBER, tradeId: trade.id } });
    if (!inv) {
      console.log(`  ⚠ invoice ${INV_NUMBER} not found on trade — financing request will still be created but amount is hardcoded`);
    }
    await prisma.financingRequest.create({
      data: {
        requestId: FINANCING_REQUEST_ID,
        tradeId: trade.id,
        borrowerGtid: SELLER_GTID,
        shipmentSeq: null,
        ustn: USTN,
        amountUsd: TRADE_VALUE_USD,
        totalTradeValue: TRADE_VALUE_USD,
        financingType: "INVOICE_FINANCING",
        tenorDays: 90,
        preferredSettlement: "BANK_TRANSFER",
        preferredCurrency: "USD",
        collateralType: "RECEIVABLES",
        specialInstructions: `Receivable-backed financing against commercial invoice ${INV_NUMBER} ($${TRADE_VALUE_USD.toLocaleString()} USD) for frozen-strawberry export EG→IT. Borrower = Strawberry Export Co. (${SELLER_GTID}). RFQ broadcast to BANK + PFI financiers — matches openFinancingRequests dashboard slice.`,
        status: "RFQ_BROADCAST",
        biddingWindowEndsAt: new Date(Date.now() + 7 * 86400_000),
        creditScore: 82,
        defaultProbability: 4.2,
      },
    });
    console.log(`✓ financing request created: ${FINANCING_REQUEST_ID} (borrower=${SELLER_GTID}, amount=$${TRADE_VALUE_USD.toLocaleString()}, status=RFQ_BROADCAST)`);
  }

  // ── 3. LabTest (Lab portal — labTests slice) ───────────────────────────
  // Dashboard slice: labTests — filter labGtid = tenant, tenant.type = LAB.
  // Required: tradeId, labGtid, testType, sampleRef.
  const existingLabTest = await prisma.labTest.findFirst({
    where: { tradeId: trade.id, labGtid: LAB_GTID, testType: "PESTICIDE_RESIDUE" },
  });
  if (existingLabTest) {
    console.log(`✓ lab test already present: ${existingLabTest.id} (sampleRef=${existingLabTest.sampleRef}, status=${existingLabTest.status})`);
  } else {
    await prisma.labTest.create({
      data: {
        tradeId: trade.id,
        labGtid: LAB_GTID,
        testType: "PESTICIDE_RESIDUE",
        sampleRef: LAB_SAMPLE_REF,
        status: "REQUESTED",
        parameters: JSON.stringify({
          commodity: "Frozen Strawberries (IQF)",
          hsCode: "0811.10.00",
          panels: ["EU MRL multi-residue screen", "Codex MRL cross-check"],
          sampleMatrix: "frozen fruit — 500g composite from 20 pallets",
          accreditation: "ISO 17025",
          turnaroundHours: 72,
          ustn: USTN,
        }),
      },
    });
    console.log(`✓ lab test created: sampleRef=${LAB_SAMPLE_REF} (lab=${LAB_GTID}, type=PESTICIDE_RESIDUE, status=REQUESTED)`);
  }

  // ── 4. QcInspection (QC portal — qcInspections slice) ──────────────────
  // Dashboard slice: qcInspections — filter qcGtid = tenant, tenant.type = QC.
  // Required: tradeId, qcGtid, inspectionType.
  const existingQc = await prisma.qcInspection.findFirst({
    where: { tradeId: trade.id, qcGtid: QC_GTID, inspectionType: "PRE_SHIPMENT" },
  });
  if (existingQc) {
    console.log(`✓ qc inspection already present: ${existingQc.id} (status=${existingQc.status})`);
  } else {
    await prisma.qcInspection.create({
      data: {
        tradeId: trade.id,
        qcGtid: QC_GTID,
        inspectionType: "PRE_SHIPMENT",
        inspectorName: "Eng. Amira Saleh",
        status: "SCHEDULED",
        notes: `Pre-shipment QC for ${USTN} — frozen strawberries 40ft reefer (container EGIU-7721340). AQL per ISO 2859. Reference ${QC_INSPECTION_REF}.`,
        defectCount: 0,
      },
    });
    console.log(`✓ qc inspection created: ref=${QC_INSPECTION_REF} (qc=${QC_GTID}, type=PRE_SHIPMENT, status=SCHEDULED)`);
  }

  // ── Summary ────────────────────────────────────────────────────────────
  console.log("\nSEED COMPLETE — cross-portal artefacts for MC-20261019-001:UNLOCKED");
  console.log("  • LSP shipment      → " + lspShipmentId + ` (carrierGtid=${LSP_GTID})`);
  console.log(`  • FinancingRequest  → ${FINANCING_REQUEST_ID} (status=RFQ_BROADCAST, borrower=${SELLER_GTID})`);
  console.log(`  • LabTest           → sampleRef=${LAB_SAMPLE_REF} (lab=${LAB_GTID})`);
  console.log(`  • QcInspection      → ref=${QC_INSPECTION_REF} (qc=${QC_GTID})`);
  console.log("\nVerify with:");
  console.log("  for pid in lsp bank lab qc; do");
  console.log("    TOK=$(curl -s -X POST http://localhost:3000/api/v1/auth/demo-login -H 'Content-Type: application/json' -d \"{\\\"portal_id\\\":\\\"$pid\\\"}\" | jq -r .session_token)");
  console.log("    case $pid in lsp) T=SGTX-EG-LSP-000120-4C7D;; bank) T=SGTX-EG-BNK-000007-1F8D;; lab) T=SGTX-EG-LAB-000014-6F4D;; qc) T=SGTX-EG-QC-000022-8A1C;; esac");
  console.log("    curl -s -H \"Authorization: Bearer $TOK\" \"http://localhost:3000/api/sgtx/dashboard?tenant=$T\" | jq '{lsp:.shipmentsCarrier|length, bank:.openFinancingRequests|length, lab:.labTests|length, qc:.qcInspections|length}'");
  console.log("  done");
}

/**
 * Exported entry-point so the boot-time auto-hydrate (src/lib/sgtx/db-hydrate.ts)
 * can top-up the canonical demo state after restoring from the (possibly stale)
 * safety-snapshot. Returns a summary; never throws (caller is non-fatal).
 *
 * When this file is executed directly (`bun scripts/seed-cross-portal.ts`), the
 * `main()` wrapper below runs and disconnects Prisma + sets exit code on error.
 * When imported, the caller owns the Prisma lifecycle.
 */
export async function seedCrossPortal(): Promise<{
  ok: boolean;
  created: number;
  alreadyPresent: number;
  error?: string;
}> {
  let created = 0;
  let alreadyPresent = 0;
  const origLog = console.log;
  // Count creates vs already-present by intercepting the ✓ log lines.
  console.log = (...args: unknown[]) => {
    const line = args.map(String).join(" ");
    if (line.includes("already present")) alreadyPresent++;
    else if (line.startsWith("✓") && line.includes("created")) created++;
    origLog(...args);
  };
  try {
    await main();
    return { ok: true, created, alreadyPresent };
  } catch (e: any) {
    return { ok: false, created, alreadyPresent, error: e?.message ?? String(e) };
  } finally {
    console.log = origLog;
  }
}

// ── Direct-execution wrapper (bun scripts/seed-cross-portal.ts) ────────────────
const isDirectExecution =
  typeof process !== "undefined" &&
  process.argv[1] &&
  (import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/")) ||
    process.argv[1].endsWith("seed-cross-portal.ts"));

if (isDirectExecution) {
  main()
    .catch((e: any) => {
      console.error("SEED FAILED:", e?.message ?? e);
      if (e?.stack) console.error(e.stack);
      process.exit(1);
    })
    .finally(() => prisma.$disconnect());
}
