// SGTX — Part G v6.3 carry-over smoke suite (deterministic, PDF-aligned)
// Verifies: mandate-every-paying-side gate, Mode C per-container pricing,
// direct negotiation, learned route-correction factors (+ multi-stop /
// cross-container routing), predictive dispatch consolidation, and the
// RFQ object-recipient fix.
// Run: bun scripts/smoke-partg-carryovers.ts

import { verifyPayerMandate } from "../src/lib/sgtx/bank-mandate";
import {
  normalizeModeCPricing,
  modeCTotalFor,
} from "../src/lib/sgtx/logistics-quote-v2";
import {
  openDirectNegotiation,
  counterDirectOffer,
  acceptDirectOffer,
  isValidCounterReason,
  nextActingSide,
} from "../src/lib/sgtx/logistics-direct-negotiation";
import {
  laneKeyFor,
  ratioFor,
  ewmaFactor,
  recordRouteActual,
  computeRouteCorrectionFactor,
  applyRouteCorrection,
  orderMultiStopRoute,
  planCrossContainerRouting,
} from "../src/lib/sgtx/route-correction";
import {
  windowsOverlap,
  equipmentCompatible,
  consolidationSavingsPct,
  proposeDispatchConsolidation,
  decideDispatchConsolidation,
} from "../src/lib/sgtx/dispatch-consolidation";
import { listDirectNegotiations } from "../src/lib/sgtx/logistics-direct-negotiation";
import { createRfqHeader } from "../src/lib/sgtx/logistics-rfq";

let pass = 0;
let fail = 0;
function check(name: string, cond: boolean, detail?: any) {
  if (cond) {
    pass++;
    console.log(`  ✓ ${name}`);
  } else {
    fail++;
    console.log(`  ✗ ${name}${detail !== undefined ? " — " + JSON.stringify(detail) : ""}`);
  }
}

async function main() {
  const USTN = `SMOKE-CARRY-${Date.now()}`;

  console.log("\n=== 1. Payer mandate (reconciliation #3) ===");
  const sellerMandate = await verifyPayerMandate("SGTX-EG-TRD-002139-7F3A", "EGP");
  check("demo seller holds verified EGP mandate", sellerMandate.ok, sellerMandate);
  const unknownMandate = await verifyPayerMandate("SGTX-XX-TRD-DOES-NOT-EXIST", "USD");
  check("unknown payer fails honestly", !unknownMandate.ok && unknownMandate.missing.length > 0, unknownMandate);

  console.log("\n=== 2. Mode C per-container pricing (reconciliation #8) ===");
  check("total = unit × count (790 × 3 = 2370.00)", modeCTotalFor(790, 3) === 2370.00);
  const perContainer = normalizeModeCPricing("PER_CONTAINER", 790, 0, 3);
  check(
    "PER_CONTAINER stores unit AND total separately",
    perContainer.ok === true && perContainer.unitPrice === 790 && perContainer.totalCost === 2370.00,
    perContainer,
  );
  const missingUnit = normalizeModeCPricing("PER_CONTAINER", null, 0, 3);
  check(
    "PER_CONTAINER without unitPrice is rejected (never silently total-ized)",
    missingUnit.ok === false && missingUnit.error === "UNIT_PRICE_REQUIRED",
    missingUnit,
  );
  const totalQuote = normalizeModeCPricing(null, null, 1250, 2);
  check(
    "TOTAL pricing unchanged (default legacy path)",
    totalQuote.ok === true && totalQuote.pricingUnit === "TOTAL" && totalQuote.totalCost === 1250,
    totalQuote,
  );

  console.log("\n=== 3. Direct negotiation with providers ===");
  check("counter reason ≥ 20 chars gate", isValidCounterReason("Fuel surcharge applies on this lane") && !isValidCounterReason("too low"));
  check("alternating turns", nextActingSide([]) === "SELLER" && nextActingSide([{ side: "SELLER" }]) === "PROVIDER" && nextActingSide([{ side: "SELLER" }, { side: "PROVIDER" }]) === "SELLER");
  const badOpen = await openDirectNegotiation({
    serviceType: "OCEAN",
    sellerGtid: "SGTX-EG-TRD-002139-7F3A",
    providerGtid: "SGTX-EG-TRD-002139-7F3A", // self
    openingPrice: 100,
  });
  check("self-negotiation rejected", badOpen.ok === false && badOpen.error === "DIRECT_SELF_NEGOTIATION", badOpen);
  const dn = await openDirectNegotiation({
    ustn: USTN,
    serviceType: "OCEAN",
    category: "OCEAN",
    sellerGtid: "SGTX-EG-TRD-002139-7F3A",
    providerGtid: "SGTX-EG-SHP-000031-9E8F",
    openingPrice: 2370,
    currency: "USD",
    note: "Cairo→Hamburg 3×40HC",
  });
  check("open → OPEN with round 1 (seller offer)", dn.status === "OPEN" && dn.roundCount === 1, dn.negotiationId);
  const wrongTurn = await counterDirectOffer(dn.negotiationId, "SELLER", 2200, "Seller cannot counter own opening offer immediately");
  check("not-your-turn gate", wrongTurn.ok === false && wrongTurn.error === "NOT_YOUR_TURN", wrongTurn);
  const badReason = await counterDirectOffer(dn.negotiationId, "PROVIDER", 2200, "no");
  check("counter reason ≥ 20 chars enforced", badReason.ok === false && badReason.error === "COUNTER_REASON_REQUIRED", badReason);
  const counter = await counterDirectOffer(dn.negotiationId, "PROVIDER", 2200, "Bunker adjustment and peak-season surcharge make 2370 unworkable");
  check("provider counter → COUNTERED round 2", counter.status === "COUNTERED" && counter.roundCount === 2, counter.negotiationId);
  const sellerCounter = await counterDirectOffer(dn.negotiationId, "SELLER", 2280, "Splitting the difference — includes free 2-day detention at destination");
  check("seller counter round 3", sellerCounter.roundCount === 3, sellerCounter.negotiationId);
  const wrongAccepter = await acceptDirectOffer(dn.negotiationId, "SGTX-ZZ-ADM-000001-A1B2");
  check("only the offer counterparty may accept", wrongAccepter.ok === false && wrongAccepter.error === "ACCEPTER_MISMATCH", wrongAccepter);
  const accepted = await acceptDirectOffer(dn.negotiationId, "SGTX-EG-SHP-000031-9E8F");
  check(
    "accept → AGREED + quotation minted (LQ2-DIRECT-*)",
    accepted.status === "AGREED" && !!accepted.agreedQuoteId && accepted.agreedQuoteId.startsWith("LQ2-DIRECT-"),
    accepted.agreedQuoteId,
  );
  const afterTerminal = await counterDirectOffer(dn.negotiationId, "PROVIDER", 2100, "Trying to continue a closed thread anyway");
  check("terminal thread rejects further rounds", afterTerminal.ok === false && afterTerminal.error === "NEGOTIATION_TERMINATED", afterTerminal);
  const listed = await listDirectNegotiations({ ustn: USTN });
  check("thread listed with parsed rounds", listed.length === 1 && listed[0].roundsParsed.length === 3, listed.length);

  console.log("\n=== 4. Learned route-correction factors ===");
  check("lane key normalizes (Cairo→Hamburg = CAIRO-HAMBU)", laneKeyFor("Cairo, EG", "Hamburg, DE") === "CAIRO-HAMBU", laneKeyFor("Cairo, EG", "Hamburg, DE"));
  check("ratio guards (planned ≤ 0 → null)", ratioFor(0, 10) === null && ratioFor(240, 264) === 1.1);
  check("EWMA clamps at 2.0", ewmaFactor([5, 5, 5]) === 2.0);
  // Seed three observations on the lane: planned 240h, actuals 264/272/256.
  for (const actual of [264, 272, 256]) {
    await recordRouteActual({
      origin: "Cairo, EG",
      destination: "Hamburg, DE",
      mode: "OCEAN",
      ustn: USTN,
      plannedHours: 240,
      actualHours: actual,
    });
  }
  const factor = await computeRouteCorrectionFactor("CAIRO-HAMBU");
  check(
    "learned factor > 1 from 3 slow observations",
    factor.observationCount >= 3 && factor.factor > 1 && factor.provenance === "SIMULATED_LEARNED" && !factor.insufficientData,
    factor,
  );
  const corrected = await applyRouteCorrection("CAIRO-HAMBU", 240);
  check(
    "planned 240h corrected upward with provenance + advisory flag",
    corrected.correctedHours > 240 && corrected.advisory === true && corrected.provenance === "SIMULATED_LEARNED" && corrected.plannedHours === 240,
    corrected,
  );
  const emptyLane = await computeRouteCorrectionFactor(laneKeyFor("Nowhere", "Nowhere2"));
  check("unobserved lane stays at factor 1.0 (insufficient data)", emptyLane.factor === 1 && emptyLane.insufficientData === true, emptyLane);

  console.log("\n=== 5. Multi-stop ordering + cross-container routing ===");
  const giza = { lat: 30.0131, lng: 31.2089, label: "Giza depot" };
  const route = orderMultiStopRoute(giza, [
    { lat: 31.2001, lng: 29.9187, label: "Alexandria port", containerId: "CONT-A" },
    { lat: 30.8318, lng: 30.9117, label: "Tanta cross-dock", containerId: "CONT-B" },
    { lat: 24.0889, lng: 32.8999, label: "Aswan far south", containerId: "CONT-C" }, // ~600km leg — must warn
  ]);
  check("deterministic nearest-neighbour ordering (Tanta before Alexandria)", route.orderedStops[0].label === "Tanta cross-dock", route.orderedStops.map((s: any) => s.label));
  check("total km computed", route.totalKm > 0, route.totalKm);
  check("500km+ legs warn explicitly", route.warnings.length >= 1, route.warnings);
  const crossPlan = planCrossContainerRouting(giza, [
    { containerId: "CONT-A", lat: 31.2001, lng: 29.9187, equipment: "40HC" },
    { containerId: "CONT-B", lat: 31.21, lng: 29.92, equipment: "40HC" }, // ~1km from A
    { containerId: "CONT-D", lat: 27.0, lng: 33.9, equipment: "40HC" }, // far away (Hurghada side)
  ]);
  check("nearby containers group; far one stays single", crossPlan.groups.length === 1 && crossPlan.groups[0].containerIds.includes("CONT-A") && crossPlan.singles.includes("CONT-D"), crossPlan);

  console.log("\n=== 6. Predictive dispatch consolidation ===");
  const now = Date.now();
  const iso = (offsetHours: number) => new Date(now + offsetHours * 3600 * 1000).toISOString();
  check("window overlap ≥ 2h", windowsOverlap({ start: iso(1), end: iso(9) }, { start: iso(5), end: iso(11) }) && !windowsOverlap({ start: iso(1), end: iso(3) }, { start: iso(6), end: iso(9) }));
  check("reefer never rides with dry; DG never merges", !equipmentCompatible({ reefer: true }, { reefer: false }) && !equipmentCompatible({ dangerousGoods: true }, {}));
  check("savings arithmetic (3→1 = 66.67%)", consolidationSavingsPct(3, 1) === 66.67 && consolidationSavingsPct(2, 2) === 0);
  const noDispatches = await proposeDispatchConsolidation([]);
  check("fewer than 2 dispatches rejected", noDispatches.ok === false && noDispatches.error === "NOT_ENOUGH_DISPATCHES", noDispatches);
  const proposalRun = await proposeDispatchConsolidation([
    { dispatchId: "DSP-1", ustn: USTN, origin: "Cairo, EG", destination: "Hamburg, DE", pickup: { lat: 30.01, lng: 31.2 }, windowStart: iso(24), windowEnd: iso(48), equipment: "40HC" },
    { dispatchId: "DSP-2", ustn: USTN, origin: "Cairo, EG", destination: "Hamburg, DE", pickup: { lat: 30.02, lng: 31.19 }, windowStart: iso(26), windowEnd: iso(50), equipment: "40HC" },
    { dispatchId: "DSP-3", ustn: USTN, origin: "Cairo, EG", destination: "Hamburg, DE", pickup: { lat: 30.03, lng: 31.21 }, windowStart: iso(28), windowEnd: iso(52), equipment: "40HC" },
    // Incompatible: different destination lane (no consolidation)
    { dispatchId: "DSP-4", ustn: USTN, origin: "Cairo, EG", destination: "Rotterdam, NL", pickup: { lat: 30.01, lng: 31.2 }, windowStart: iso(24), windowEnd: iso(48), equipment: "40HC" },
    // Incompatible: reefer
    { dispatchId: "DSP-5", ustn: USTN, origin: "Cairo, EG", destination: "Hamburg, DE", pickup: { lat: 30.01, lng: 31.2 }, windowStart: iso(24), windowEnd: iso(48), equipment: "40HC", reefer: true },
  ]);
  check("one 3-into-1 proposal on the shared lane", proposalRun.ok === true && proposalRun.proposals.length === 1, proposalRun.proposals?.length);
  const p0 = proposalRun.proposals?.[0];
  check(
    "proposal: 3→1 vehicles, 66.67% advisory savings, PROPOSED status",
    !!p0 && p0.vehicleCountBefore === 3 && p0.vehicleCountAfter === 1 && p0.estSavingsPct === 66.67 && p0.status === "PROPOSED",
    p0 && { before: p0.vehicleCountBefore, after: p0.vehicleCountAfter, pct: p0.estSavingsPct },
  );
  const badDismiss = await decideDispatchConsolidation(p0.proposalId, "DISMISSED", undefined, "nope");
  check("dismissal needs reason ≥ 20 chars", badDismiss.ok === false && badDismiss.error === "DISMISSAL_REASON_REQUIRED", badDismiss);
  const acceptedProposal = await decideDispatchConsolidation(p0.proposalId, "ACCEPTED", "SGTX-EG-TRD-002139-7F3A");
  check("human ACCEPT recorded", acceptedProposal.status === "ACCEPTED" && !!acceptedProposal.decidedAt, acceptedProposal.status);
  const redecide = await decideDispatchConsolidation(p0.proposalId, "DISMISSED", undefined, "Changed our mind after acceptance somehow");
  check("already-decided proposal is immutable", redecide.ok === false && redecide.error === "ALREADY_DECIDED", redecide);

  console.log("\n=== 7. RFQ object-recipient fix ===");
  const rfq = await createRfqHeader({
    ustn: USTN,
    distributionMode: "DIRECTED",
    categories: ["ROAD"],
    recipients: [
      { tenantGtid: "SGTX-EG-LSP-000120-4C7D", displayName: "Delta Freight & Forwarding" },
      "SGTX-EG-LSP-000999-TEST" as any, // plain string also accepted
      { tenantGtid: "SGTX-EG-LSP-000120-4C7D", displayName: "Delta Freight (dupe)" }, // dedupe
    ],
    pickupAddress: "Giza depot, Egypt",
    pickupLat: 30.0131,
    pickupLng: 31.2089,
  });
  const parsed = JSON.parse(rfq.recipients || "[]");
  check(
    "recipients stored as {providerGtid, displayName} — no [object Object]",
    Array.isArray(parsed) && parsed.length === 2 && parsed[0].providerGtid === "SGTX-EG-LSP-000120-4C7D" && parsed[0].displayName === "Delta Freight & Forwarding" && parsed[1].providerGtid === "SGTX-EG-LSP-000999-TEST",
    parsed,
  );

  console.log(`\n=== RESULT: ${pass} passed, ${fail} failed ===`);
  process.exit(fail > 0 ? 1 : 0);
}

main().catch((e) => {
  console.error("smoke-partg-carryovers crashed:", e);
  process.exit(1);
});
