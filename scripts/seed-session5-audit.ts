// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — SESSION-5 AUDIT DATA ACTIVATION SEED
// ═══════════════════════════════════════════════════════════════════════════════
// PURPOSE: Activate the portals that the session-5 audit found to be demo
// dead-ends, WITHOUT deleting or modifying any existing data semantics:
//
//   1. SHIP portal  — the canonical demo trade (MC-20261019-001:UNLOCKED) had
//      ZERO shipments, so the carrier portal could not see it. Adds two
//      Maersk-carried ocean shipments (one ARRIVED → CRA button demoable,
//      one IN_TRANSIT → vessels/tracking/B-L demoable).
//   2. LSP portal   — 0 shipments had carrierGtid = Delta Freight, so the LSP
//      assignments screen was an honest-empty dead-end. Assigns the locked
//      multi-shipment MC-20261023-001 leg #1 (SGTX-EG-26-F3A-21) to Delta
//      Freight with driver/truck fields for the dispatch planner.
//   3. BANK/PFI     — FinancingRequest FR-DEMO-001 (borrower = demo seller)
//      was stuck in REQUESTED with an expired bidding window, invisible to
//      financier portals. Unsticks to BIDDING_OPEN with a fresh 7-day window.
//   4. ROAD MVP     — seeds one reusable corridor (Cairo → Tripoli via
//      Sallum), a reefer tractor + driver, and one PLANNED road shipment so
//      the LSP Road Corridor tab (fixed this session) has data to drive.
//
// ALL operations are INSERT or UPDATE. NO DELETE. Idempotent: re-running is a
// no-op (existence checks before every write).
// ═══════════════════════════════════════════════════════════════════════════════
import { Database } from "bun:sqlite";

const db = new Database("/home/z/my-project/db/custom.db");
const now = new Date();
const nowIso = now.toISOString();
const cuid = (p: string) =>
  `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;

const MAERSK = "SGTX-EG-SHP-000031-9E8F"; // SHIP demo tenant (Maersk Levant Line)
const LSP = "SGTX-EG-LSP-000120-4C7D"; // LSP demo tenant (Delta Freight & Forwarding)
const TRADE1 = "MC-20261019-001:UNLOCKED"; // canonical demo trade (QUOTE_ACCEPTED)
const ROAD_USTN = "SGTX-EG-26-F3A-21"; // locked leg of MC-20261023-001

const changes: string[] = [];

try {
  db.exec("BEGIN");

  // ── 1. SHIP portal: two Maersk ocean shipments on the canonical trade ──────
  const trade1 = db
    .query("SELECT id FROM Trade WHERE ustn = ?")
    .get(TRADE1) as { id: string } | null;
  if (!trade1) throw new Error("canonical trade not found — aborting");
  const existingShipments = db
    .query("SELECT COUNT(*) c FROM Shipment WHERE tradeId = ?")
    .get(trade1.id) as { c: number };
  if (existingShipments.c === 0) {
    const etd1 = new Date(now.getTime() - 12 * 86400_000).toISOString(); // departed 12d ago
    const eta1 = new Date(now.getTime() - 6 * 3600_000).toISOString(); // arrived 6h ago
    const eta2 = new Date(now.getTime() + 5 * 86400_000).toISOString(); // arrives in 5d
    db.run(
      `INSERT INTO Shipment (id, tradeId, ustn, sequence, vesselName, vesselImo, containerNo, containerCount, carrierGtid, status, originPort, destPort, etd, eta, departedAt, arrivedAt, coldChainTemp, lat, lng, createdAt)
       VALUES (?, ?, ?, 1, 'MAERSK LEVANT', '9773171', 'MSKU7849201', 1, ?, 'ARRIVED', 'EGALX', 'ITGOA', ?, ?, ?, ?, -18.5, 44.40, 8.93, ?)`,
      [cuid("cmw5ship1"), trade1.id, TRADE1, MAERSK, etd1, eta1, etd1, eta1, nowIso],
    );
    db.run(
      `INSERT INTO Shipment (id, tradeId, ustn, sequence, vesselName, vesselImo, containerNo, containerCount, carrierGtid, status, originPort, destPort, etd, eta, departedAt, coldChainTemp, lat, lng, createdAt)
       VALUES (?, ?, ?, 2, 'MAERSK TANJONG', '9448574', 'MSKU7849202', 1, ?, 'IN_TRANSIT', 'EGALX', 'ITGOA', ?, ?, ?, -18.0, 34.51, 20.12, ?)`,
      [cuid("cmw5ship2"), trade1.id, TRADE1, MAERSK, etd1, eta2, etd1, nowIso],
    );
    changes.push("SHIP: +2 Maersk ocean shipments on MC-20261019-001 (ARRIVED + IN_TRANSIT)");
  } else {
    changes.push(`SHIP: skipped (${existingShipments.c} shipments already exist on canonical trade)`);
  }

  // ── 2. LSP portal: assign the locked MC-20261023 leg to Delta Freight ──────
  const roadLeg = db
    .query("SELECT id, carrierGtid FROM Shipment WHERE ustn = ?")
    .get(ROAD_USTN) as { id: string; carrierGtid: string | null } | null;
  if (roadLeg && !roadLeg.carrierGtid) {
    db.run(
      `UPDATE Shipment SET carrierGtid = ?, driverName = 'Hassan Fahmy', truckNumber = 'EG 12345 K', loadingDate = ? WHERE id = ?`,
      [LSP, nowIso, roadLeg.id],
    );
    changes.push("LSP: assigned SGTX-EG-26-F3A-21 to Delta Freight (driver + truck set)");
  } else if (roadLeg) {
    changes.push(`LSP: skipped (carrier already ${roadLeg.carrierGtid})`);
  } else {
    changes.push("LSP: SGTX-EG-26-F3A-21 not found (no action)");
  }

  // ── 3. BANK/PFI: unstick FR-DEMO-001 ───────────────────────────────────────
  const fr = db
    .query("SELECT id, status FROM FinancingRequest WHERE requestId = 'FR-DEMO-001'")
    .get() as { id: string; status: string } | null;
  if (fr && fr.status === "REQUESTED") {
    db.run(
      `UPDATE FinancingRequest SET status = 'BIDDING_OPEN', biddingWindowEndsAt = ?, updatedAt = ? WHERE id = ?`,
      [new Date(now.getTime() + 7 * 86400_000).toISOString(), nowIso, fr.id],
    );
    changes.push("FIN: FR-DEMO-001 REQUESTED -> BIDDING_OPEN (window +7d)");
  } else if (fr) {
    changes.push(`FIN: skipped (FR-DEMO-001 status ${fr.status})`);
  } else {
    changes.push("FIN: FR-DEMO-001 not found (no action)");
  }

  // ── 4. ROAD MVP: reusable corridor + vehicle + driver + shipment ────────────
  const corridor = db
    .query("SELECT id FROM RoadCorridor WHERE corridorCode = 'REG-EG-LY-001'")
    .get() as { id: string } | null;
  let corridorId = corridor?.id;
  if (!corridorId) {
    corridorId = cuid("cmw5cor1");
    db.run(
      `INSERT INTO RoadCorridor (id, ustn, corridorCode, routeVersion, originCountry, destinationCountry, transitCountries, status, totalDistanceKm, estimatedTransitHours, createdAt, updatedAt)
       VALUES (?, 'CORRIDOR-POOL', 'REG-EG-LY-001', 1, 'EG', 'LY', '[]', 'ACTIVE', 1930, 31, ?, ?)`,
      [corridorId, nowIso, nowIso],
    );
    db.run(
      `INSERT INTO RoadLeg (id, corridorId, sequence, originLocation, destinationLocation, borderCrossing, distanceKm, estimatedHours, transportMode, status, createdAt)
       VALUES (?, ?, 1, 'Cairo Fresh Produce Hub, EG', 'Sallum Border Terminal, EG', 'Sallum / As Salloum', 730, 10, 'ROAD', 'ACTIVE', ?)`,
      [cuid("cmw5leg1"), corridorId, nowIso],
    );
    db.run(
      `INSERT INTO RoadLeg (id, corridorId, sequence, originLocation, destinationLocation, borderCrossing, distanceKm, estimatedHours, transportMode, status, createdAt)
       VALUES (?, ?, 2, 'Musaid Border Post, LY', 'Tripoli Central Market, LY', 'Musaid / Emsaed', 1200, 21, 'ROAD', 'ACTIVE', ?)`,
      [cuid("cmw5leg2"), corridorId, nowIso],
    );
    changes.push("ROAD: corridor REG-EG-LY-001 (Cairo -> Sallum -> Musaid -> Tripoli, 2 legs)");
  } else {
    changes.push("ROAD: corridor already exists");
  }

  const vehicle = db
    .query("SELECT id FROM RoadVehicle WHERE vehicleRegistration = 'EG 12345 K'")
    .get() as { id: string } | null;
  let vehicleId = vehicle?.id;
  if (!vehicleId) {
    vehicleId = cuid("cmw5veh1");
    db.run(
      `INSERT INTO RoadVehicle (id, vehicleRegistration, vehicleType, capacityKg, insurancePolicyNumber, insuranceValidUntil, roadworthinessValidUntil, dgCapability, reeferCapability, ownerGtid, createdAt)
       VALUES (?, 'EG 12345 K', 'TRACTOR', 26000, 'EG-INS-8844210', ?, ?, 0, 1, ?, ?)`,
      [
        vehicleId,
        new Date(now.getTime() + 300 * 86400_000).toISOString(),
        new Date(now.getTime() + 180 * 86400_000).toISOString(),
        LSP,
        nowIso,
      ],
    );
    changes.push("ROAD: reefer tractor EG 12345 K (26t, reefer capable)");
  }

  const driver = db
    .query("SELECT id FROM RoadDriver WHERE fullName = 'Hassan Fahmy'")
    .get() as { id: string } | null;
  let driverId = driver?.id;
  if (!driverId) {
    driverId = cuid("cmw5drv1");
    db.run(
      `INSERT INTO RoadDriver (id, fullName, passportNumber, licenseNumber, licenseValidUntil, visaCountries, dgAuthorization, internationalLicense, ownerGtid, createdAt)
       VALUES (?, 'Hassan Fahmy', 'A03411822', 'EG-DL-7781204', ?, '["EG","LY"]', 0, 1, ?, ?)`,
      [driverId, new Date(now.getTime() + 700 * 86400_000).toISOString(), LSP, nowIso],
    );
    changes.push("ROAD: driver Hassan Fahmy (EG/LY visas, intl license)");
  }

  const roadShipment = db
    .query("SELECT id FROM RoadShipment WHERE ustn = ?")
    .get(ROAD_USTN) as { id: string } | null;
  if (!roadShipment) {
    db.run(
      `INSERT INTO RoadShipment (id, ustn, corridorId, carrierGtid, vehicleId, driverId, shipperGtid, consigneeGtid, grossWeightKg, cargoDescription, incoterm, status, createdAt)
       VALUES (?, ?, ?, ?, ?, ?, 'SGTX-EG-TRD-002139-7F3A', 'SGTX-EG-TRD-002140-B2C1', 22800, 'Frozen Strawberries (IQF) reefer container -18C', 'DAP', 'PLANNED', ?)`,
      [cuid("cmw5rsh1"), ROAD_USTN, corridorId, LSP, vehicleId, driverId, nowIso],
    );
    changes.push(`ROAD: road shipment on ${ROAD_USTN} (PLANNED, Delta Freight carrier)`);
  } else {
    changes.push("ROAD: road shipment already exists");
  }

  db.exec("COMMIT");
  console.log("OK session-5 audit data activation committed:");
  for (const c of changes) console.log("  + " + c);
} catch (e) {
  db.exec("ROLLBACK");
  console.error("X rolled back:", (e as Error).message);
  process.exit(1);
} finally {
  db.close();
}
