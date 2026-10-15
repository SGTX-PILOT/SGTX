// SGTX Shipping Database Export Script
// ---------------------------------------------------------------------------
// Generates downloadable CSV + JSON files containing:
//   • Shipping Lines (~40 major carriers — covers ~95% of global container capacity)
//   • Container Vessels (~80 sample mega-ships + carrier flagships with IMO + MMSI)
//   • Carrier Alliances (3 active in 2024 — 2M, OCEAN Alliance, THE Alliance)
//   • Container Services (~30 east-west + north-south trade lanes with port rotations)
//
// Output: public/downloads/sgtx-shipping-{lines,vessels,alliances,services}.{csv,json}
// Usage:  bun run scripts/export-shipping-database.ts
//
// IMO + MMSI numbers are PUBLIC vessel identifiers per IMO Resolution A.600(15)
// and ITU-R M.585. They are NOT security-sensitive.
// ---------------------------------------------------------------------------

import {
  SHIPPING_LINES,
  CARRIER_ALLIANCES,
  CONTAINER_VESSELS,
  CONTAINER_SERVICES,
  type ShippingLine,
  type ContainerVessel,
  type CarrierAlliance,
  type ContainerService,
} from "../src/lib/sgtx/reference-data/shipping-lines";
import { writeFileSync, mkdirSync } from "fs";

function escapeCsv(value: string): string {
  // RFC 4180 — wrap in quotes if value contains comma, quote, or newline; double any quotes.
  if (value.includes(",") || value.includes('"') || value.includes("\n")) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

// ── Shipping Lines CSV ───────────────────────────────────────────────────────
const LINE_HEADER = [
  "id",
  "name",
  "short_name",
  "scac",
  "country",
  "hq",
  "founded",
  "teu_capacity",
  "fleet_size",
  "website",
  "alliance",
  "alliance_role",
  "tracking_url",
  "logo",
  "notes",
  "parent",
].join(",");

function lineToCsv(l: ShippingLine): string {
  return [
    escapeCsv(l.id),
    escapeCsv(l.name),
    escapeCsv(l.shortName || ""),
    escapeCsv(l.scac),
    escapeCsv(l.country),
    escapeCsv(l.hq || ""),
    escapeCsv(String(l.founded || "")),
    escapeCsv(String(l.teuCapacity || 0)),
    escapeCsv(String(l.fleetSize || 0)),
    escapeCsv(l.website || ""),
    escapeCsv(l.alliance || ""),
    escapeCsv(l.allianceRole || ""),
    escapeCsv(l.trackingUrl || ""),
    escapeCsv(l.logo || ""),
    escapeCsv(l.notes || ""),
    escapeCsv(l.parent || ""),
  ].join(",");
}

// ── Container Vessels CSV ────────────────────────────────────────────────────
const VESSEL_HEADER = [
  "imo",
  "mmsi",
  "name",
  "call_sign",
  "flag",
  "ship_type",
  "dwt",
  "gt",
  "teu_capacity",
  "length_m",
  "beam_m",
  "draught_m",
  "built",
  "builder",
  "owner",
  "service",
  "home_port",
].join(",");

function vesselToCsv(v: ContainerVessel): string {
  return [
    escapeCsv(String(v.imo)),
    escapeCsv(String(v.mmsi)),
    escapeCsv(v.name),
    escapeCsv(v.callSign || ""),
    escapeCsv(v.flag),
    escapeCsv(v.shipType),
    escapeCsv(String(v.dwt)),
    escapeCsv(String(v.gt)),
    escapeCsv(String(v.teuCapacity)),
    escapeCsv(String(v.length)),
    escapeCsv(String(v.beam)),
    escapeCsv(String(v.draught)),
    escapeCsv(String(v.built)),
    escapeCsv(v.builder || ""),
    escapeCsv(v.owner),
    escapeCsv(v.service || ""),
    escapeCsv(v.homePort || ""),
  ].join(",");
}

// ── Alliances CSV ────────────────────────────────────────────────────────────
const ALLIANCE_HEADER = [
  "id",
  "name",
  "founded",
  "members",
  "teu_capacity",
  "share_of_global_pct",
  "status",
  "dissolved_year",
].join(",");

function allianceToCsv(a: CarrierAlliance): string {
  return [
    escapeCsv(a.id),
    escapeCsv(a.name),
    escapeCsv(String(a.founded)),
    escapeCsv(a.members.join("; ")),
    escapeCsv(String(a.teuCapacity)),
    escapeCsv(String(a.shareOfGlobal)),
    escapeCsv(a.status),
    escapeCsv(a.dissolvedYear != null ? String(a.dissolvedYear) : ""),
  ].join(",");
}

// ── Services CSV ──────────────────────────────────────────────────────────────
const SERVICE_HEADER = [
  "id",
  "name",
  "trade",
  "direction",
  "carriers",
  "ports",
  "transit_days",
  "frequency",
  "vessels",
].join(",");

function serviceToCsv(s: ContainerService): string {
  return [
    escapeCsv(s.id),
    escapeCsv(s.name),
    escapeCsv(s.trade),
    escapeCsv(s.direction || ""),
    escapeCsv(s.carriers.join("; ")),
    escapeCsv(s.ports.join("; ")),
    escapeCsv(String(s.transitDays)),
    escapeCsv(s.frequency),
    escapeCsv(s.vessels.join("; ")),
  ].join(",");
}

// ── Assemble CSV / JSON content for each entity ────────────────────────────
const linesCsv = [LINE_HEADER, ...SHIPPING_LINES.map(lineToCsv)].join("\n") + "\n";
const vesselsCsv = [VESSEL_HEADER, ...CONTAINER_VESSELS.map(vesselToCsv)].join("\n") + "\n";
const alliancesCsv = [ALLIANCE_HEADER, ...CARRIER_ALLIANCES.map(allianceToCsv)].join("\n") + "\n";
const servicesCsv = [SERVICE_HEADER, ...CONTAINER_SERVICES.map(serviceToCsv)].join("\n") + "\n";

const generatedAt = new Date().toISOString();
const source = "SGTX Worldwide Shipping Lines, Vessels, Alliances, and Services Database";

const linesJson = JSON.stringify(
  {
    generated_at: generatedAt,
    source,
    total_entries: SHIPPING_LINES.length,
    fields: {
      id: "Internal carrierCode (matches SCAC-ish key, e.g. 'MAEU' for Maersk)",
      name: "Full legal carrier name",
      shortName: "Marketing brand name",
      scac: "Standard Carrier Alpha Code (B/L identification per IATA/US DOT)",
      country: "ISO 3166-1 alpha-2 HQ country",
      hq: "Headquarters city + country",
      founded: "Year founded",
      teuCapacity: "Total container fleet capacity (TEU)",
      fleetSize: "Number of container vessels in service",
      website: "Public website URL",
      alliance: "Alliance code if member — 2M / OCEAN Alliance / THE Alliance",
      allianceRole: "Alliance role — 'founding' or 'member'",
      trackingUrl: "Vessel-tracking URL template ({imo} placeholder)",
      logo: "Optional logo URL",
      notes: "Optional notes about the carrier",
      parent: "Parent carrier ID for subsidiary brands",
    },
    disclaimer:
      "IMO + MMSI numbers are PUBLIC vessel identifiers per IMO Resolution A.600(15) and ITU-R M.585. " +
      "TEU capacity figures are indicative fleet-wide totals from public Alphaliner rankings, " +
      "not legal vessel register data.",
    entries: SHIPPING_LINES,
  },
  null,
  2
);

const vesselsJson = JSON.stringify(
  {
    generated_at: generatedAt,
    source,
    total_entries: CONTAINER_VESSELS.length,
    fields: {
      imo: "IMO 7-digit number — public vessel identifier per IMO Resolution A.600(15)",
      mmsi: "Maritime Mobile Service Identity — 9-digit public per ITU-R M.585",
      name: "Vessel name (e.g. 'MSC Gülsün')",
      callSign: "International radio call sign",
      flag: "ISO 3166-1 alpha-2 flag state",
      shipType: "CONTAINER | REEFER | RO-RO | MULTI-PURPOSE | BULK",
      dwt: "Deadweight tonnage",
      gt: "Gross tonnage",
      teuCapacity: "Container capacity (TEU)",
      length: "Length overall (m)",
      beam: "Beam (m)",
      draught: "Design draught (m)",
      built: "Year built",
      builder: "Optional shipyard",
      owner: "Operating carrier ID",
      service: "Current service ID",
      homePort: "Optional UN/LOCODE home port",
    },
    disclaimer:
      "IMO + MMSI numbers are PUBLIC vessel identifiers explicitly intended for open dissemination " +
      "(vessel tracking, AIS broadcasts, port state control inspections). Not security-sensitive.",
    entries: CONTAINER_VESSELS,
  },
  null,
  2
);

const alliancesJson = JSON.stringify(
  {
    generated_at: generatedAt,
    source,
    total_entries: CARRIER_ALLIANCES.length,
    fields: {
      id: "Alliance code — '2M', 'OCEAN', or 'THE'",
      name: "Full alliance name",
      founded: "Year alliance formed",
      members: "Array of carrier IDs participating",
      teuCapacity: "Combined alliance capacity (TEU)",
      shareOfGlobal: "Share of global container capacity (%)",
      status: "'active' or 'dissolved'",
      dissolvedYear: "Optional year dissolved",
    },
    entries: CARRIER_ALLIANCES,
  },
  null,
  2
);

const servicesJson = JSON.stringify(
  {
    generated_at: generatedAt,
    source,
    total_entries: CONTAINER_SERVICES.length,
    fields: {
      id: "Service identifier (e.g. 'FE1', 'AE1', 'TP1', 'TA1')",
      name: "Human-readable service name",
      trade: "Trade lane category — East-West / North-South / Intra-Asia / etc.",
      direction: "Eastbound / Westbound / Bidirectional / Round-the-world",
      carriers: "Participating carrier IDs",
      ports: "Ordered array of UN/LOCODEs in rotation",
      transitDays: "Average port-to-port transit time (days)",
      frequency: "Weekly / Bi-weekly / Every 10 days",
      vessels: "Participating vessel IMO numbers (as strings)",
    },
    entries: CONTAINER_SERVICES,
  },
  null,
  2
);

// ── Write all files to public/downloads/ ────────────────────────────────────
mkdirSync("public/downloads", { recursive: true });

writeFileSync("public/downloads/sgtx-shipping-lines.csv", linesCsv);
writeFileSync("public/downloads/sgtx-shipping-lines.json", linesJson);
writeFileSync("public/downloads/sgtx-vessels.csv", vesselsCsv);
writeFileSync("public/downloads/sgtx-vessels.json", vesselsJson);
writeFileSync("public/downloads/sgtx-shipping-alliances.csv", alliancesCsv);
writeFileSync("public/downloads/sgtx-shipping-alliances.json", alliancesJson);
writeFileSync("public/downloads/sgtx-shipping-services.csv", servicesCsv);
writeFileSync("public/downloads/sgtx-shipping-services.json", servicesJson);

// ── Report ──────────────────────────────────────────────────────────────────
console.log("✓ SGTX Shipping Database — exports generated");
console.log("");
console.log("SHIPPING LINES:");
console.log(`  Total lines: ${SHIPPING_LINES.length}`);
console.log("    • public/downloads/sgtx-shipping-lines.csv");
console.log("    • public/downloads/sgtx-shipping-lines.json");
console.log("");
console.log("CONTAINER VESSELS:");
console.log(`  Total vessels: ${CONTAINER_VESSELS.length}`);
console.log("    • public/downloads/sgtx-vessels.csv");
console.log("    • public/downloads/sgtx-vessels.json");
console.log("");
console.log("CARRIER ALLIANCES:");
console.log(`  Total alliances: ${CARRIER_ALLIANCES.length}`);
console.log("    • public/downloads/sgtx-shipping-alliances.csv");
console.log("    • public/downloads/sgtx-shipping-alliances.json");
console.log("");
console.log("CONTAINER SERVICES:");
console.log(`  Total services: ${CONTAINER_SERVICES.length}`);
console.log("    • public/downloads/sgtx-shipping-services.csv");
console.log("    • public/downloads/sgtx-shipping-services.json");
console.log("");
console.log("Usage from the deployed site:");
console.log("  • https://sgtx.vercel.app/downloads/sgtx-shipping-lines.csv");
console.log("  • https://sgtx.vercel.app/downloads/sgtx-vessels.json");
console.log("  • https://sgtx.vercel.app/api/sgtx/shipping/export?format=json&entity=lines");
console.log("  ... etc");
