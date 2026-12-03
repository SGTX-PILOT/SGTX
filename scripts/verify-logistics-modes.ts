// Blueprint Part 9 verification — logistics modes functional check.
// Pure in-process run of the §9 mode-feasibility core + §13 equipment taxonomy.
// No DB writes; read-only. bun scripts/verify-logistics-modes.ts

import {
  assessModeFeasibility,
  FEASIBILITY_MODE_CATALOGUE,
} from "@/lib/sgtx/mode-feasibility";
import {
  EQUIPMENT_TYPES,
  matchEquipmentForCargo,
} from "@/lib/sgtx/equipment-taxonomy";

let pass = 0;
let fail = 0;
const ok = (m: string) => { pass++; console.log(`  PASS: ${m}`); };
const bad = (m: string, d?: unknown) => { fail++; console.log(`  FAIL: ${m}`, d ?? ""); };

async function main() {
  console.log("=== Blueprint Part 9 — logistics modes verification ===\n");

  // ── §9 mode catalogue: exactly the 10 blueprint modes ──
  console.log("→ §9 mode catalogue (10 modes)");
  const expected = [
    "ROAD", "OCEAN_FCL", "OCEAN_LCL", "AIR", "RAIL",
    "RORO", "FERRY", "BARGE", "MULTIMODAL_COMBINATION", "PARCEL_COURIER",
  ];
  const codes = FEASIBILITY_MODE_CATALOGUE.map((m) => m.code);
  for (const c of expected) codes.includes(c) ? ok(`mode ${c}`) : bad(`mode ${c} missing`);
  codes.length === 10 ? ok("exactly 10 modes") : bad("mode count", codes.length);

  // ── R1 geography: landlocked destination blocks ocean-only ──
  console.log("→ §9 R1 geography (landlocked blocks ocean)");
  const landlocked = assessModeFeasibility({
    origin: "EG",
    destination: "CH", // landlocked
    weightKg: 5_000,
    volumeM3: 20,
    readyDate: "2026-12-10",
    latestDeliveryDate: "2026-12-30",
  });
  const oceanFcl = landlocked.modeVerdicts.find((m) => m.mode === "OCEAN_FCL");
  if (oceanFcl?.verdict === "NOT_FEASIBLE") ok("OCEAN_FCL NOT_FEASIBLE for landlocked destination");
  else bad("landlocked ocean verdict", oceanFcl?.verdict);
  const road = landlocked.modeVerdicts.find((m) => m.mode === "ROAD");
  if (road?.verdict === "FEASIBLE" || road?.verdict === "CONDITIONAL") ok(`ROAD remains viable (${road?.verdict})`);
  else bad("road for landlocked", road?.verdict);

  // ── R2 weight: heaviest piece > 26t blocks AIR ──
  console.log("→ §9 R2 weight (heavy piece blocks AIR)");
  const heavy = assessModeFeasibility({
    origin: "EG",
    destination: "DE",
    weightKg: 60_000,
    pieceMaxKg: 32_000,
    volumeM3: 40,
    readyDate: "2026-12-10",
    latestDeliveryDate: "2026-12-30",
  });
  const air = heavy.modeVerdicts.find((m) => m.mode === "AIR");
  if (air?.verdict === "NOT_FEASIBLE") ok("AIR NOT_FEASIBLE for 32t piece");
  else bad("air heavy piece verdict", air?.verdict);
  const rail = heavy.modeVerdicts.find((m) => m.mode === "RAIL");
  if (rail?.verdict === "FEASIBLE" || rail?.verdict === "CONDITIONAL") ok(`RAIL viable for heavy cargo (${rail?.verdict})`);
  else bad("rail heavy", rail?.verdict);

  // ── R3 DG: explosives forbid AIR, never block ocean ──
  console.log("→ §9 R3 DG (class 1 forbids AIR)");
  const dg = assessModeFeasibility({
    origin: "EG",
    destination: "NL",
    weightKg: 8_000,
    volumeM3: 25,
    isDangerousGoods: true,
    dgClass: "1",
    readyDate: "2026-12-10",
    latestDeliveryDate: "2027-01-10",
  });
  const dgAir = dg.modeVerdicts.find((m) => m.mode === "AIR");
  if (dgAir?.verdict === "NOT_FEASIBLE") ok("AIR NOT_FEASIBLE for class 1 DG");
  else bad("DG air verdict", dgAir?.verdict);
  const dgOcean = dg.modeVerdicts.find((m) => m.mode === "OCEAN_FCL");
  if (dgOcean?.verdict === "FEASIBLE" || dgOcean?.verdict === "CONDITIONAL") ok(`OCEAN_FCL not blocked by DG (${dgOcean?.verdict})`);
  else bad("DG ocean verdict", dgOcean?.verdict);

  // ── R4 temperature: reefer conditions on every mode ──
  console.log("→ §9 R4 temperature (reefer conditions)");
  const reeferCase = assessModeFeasibility({
    origin: "EG",
    destination: "GB",
    weightKg: 12_000,
    volumeM3: 45,
    temperatureControlled: true,
    setPointC: 2,
    readyDate: "2026-12-10",
    latestDeliveryDate: "2027-01-05",
  });
  const rOcean = reeferCase.modeVerdicts.find((m) => m.mode === "OCEAN_FCL");
  if (rOcean?.verdict === "CONDITIONAL" && rOcean?.conditions?.length) ok("OCEAN_FCL CONDITIONAL with reefer conditions");
  else bad("reefer ocean", rOcean);

  // ── Overall verdict exists ──
  console.log("→ §9 overall verdict");
  if (landlocked.overallVerdict) ok(`overall verdict emitted (${landlocked.overallVerdict})`);
  else bad("no overall verdict");

  // ── §13 equipment taxonomy: 38 types + matcher ──
  console.log("→ §13 equipment taxonomy");
  EQUIPMENT_TYPES.length === 38 ? ok("38 canonical equipment types") : bad("equipment count", EQUIPMENT_TYPES.length);
  const reefer = matchEquipmentForCargo({ weightKg: 18_000, volumeM3: 55, temperatureControlled: true });
  if (reefer && JSON.stringify(reefer).includes("REEFER")) ok("cargo matcher → reefer for temperature-controlled cargo");
  else bad("reefer match", reefer);
  const tank = matchEquipmentForCargo({ weightKg: 20_000, isDangerousGoods: true, isLiquid: true });
  if (tank && JSON.stringify(tank).includes("TANK")) ok("cargo matcher → ISO tank for DG liquid");
  else bad("tank match", tank);

  console.log(`\n=== RESULT: ${pass} passed, ${fail} failed ===`);
  if (fail > 0) process.exit(1);
}

main().catch((e) => { console.error("verify crashed:", e); process.exit(1); });
