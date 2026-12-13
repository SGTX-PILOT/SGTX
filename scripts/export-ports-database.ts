// SGTX Worldwide Ports Database — Export Script
// Generates downloadable CSV + JSON files from worldwide-ports.ts
// ---------------------------------------------------------------------------
// Output: public/downloads/sgtx-ports-*.{csv,json}
// Usage:  bun run scripts/export-ports-database.ts
// ---------------------------------------------------------------------------

import { WORLDWIDE_PORTS, PORT_STATS, type PortType } from "../src/lib/sgtx/reference-data/worldwide-ports";
import { writeFileSync, mkdirSync } from "fs";

const PRODUCE_TYPES: PortType[] = ["SEAPORT", "AIRPORT", "LAND_PORT", "RIVER_PORT", "DRY_PORT", "OFFSHORE"];

interface CsvRow {
  locode: string;
  name: string;
  country: string;
  country_code: string;
  type: string;
  region: string;
  subregion: string;
  lat: string;
  lon: string;
  timezone: string;
  iata_code: string;
  icao_code: string;
  status: string;
}

function escapeCsv(value: string): string {
  if (value.includes(",") || value.includes('"') || value.includes("\n")) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function entryToCsvRow(entry: typeof WORLDWIDE_PORTS[number]): CsvRow {
  return {
    locode: entry.locode,
    name: entry.name,
    country: entry.country,
    country_code: entry.countryCode,
    type: entry.type,
    region: entry.region,
    subregion: entry.subregion,
    lat: String(entry.lat),
    lon: String(entry.lon),
    timezone: entry.timezone,
    iata_code: entry.iataCode || "",
    icao_code: entry.icaoCode || "",
    status: entry.status || "active",
  };
}

function rowToCsvLine(row: CsvRow): string {
  return [
    escapeCsv(row.locode),
    escapeCsv(row.name),
    escapeCsv(row.country),
    escapeCsv(row.country_code),
    escapeCsv(row.type),
    escapeCsv(row.region),
    escapeCsv(row.subregion),
    escapeCsv(row.lat),
    escapeCsv(row.lon),
    escapeCsv(row.timezone),
    escapeCsv(row.iata_code),
    escapeCsv(row.icao_code),
    escapeCsv(row.status),
  ].join(",");
}

const CSV_HEADER = [
  "locode", "name", "country", "country_code", "type", "region", "subregion",
  "lat", "lon", "timezone", "iata_code", "icao_code", "status",
].join(",");

// Aggregate (all entries)
const allRows = WORLDWIDE_PORTS.map(entryToCsvRow);
const allCsv = [CSV_HEADER, ...allRows.map(rowToCsvLine)].join("\n") + "\n";
const allJson = JSON.stringify(
  {
    generated_at: new Date().toISOString(),
    source: "SGTX Worldwide Ports Database (UN/LOCODE + IATA + WCO)",
    stats: PORT_STATS,
    fields: {
      locode: "UN/LOCODE (5 chars)",
      name: "Port name",
      country: "ISO 3166-1 alpha-2",
      countryCode: "ISO 3166-1 alpha-3",
      type: "SEAPORT | AIRPORT | LAND_PORT | RIVER_PORT | DRY_PORT | OFFSHORE",
      region: "Continent",
      subregion: "UN sub-region",
      lat: "Latitude (decimal degrees)",
      lon: "Longitude (decimal degrees)",
      timezone: "IANA timezone",
      iataCode: "IATA code (airports only)",
      icaoCode: "ICAO code (airports only)",
      status: "active | inactive | restricted",
    },
    entries: WORLDWIDE_PORTS,
  },
  null,
  2
);

mkdirSync("public/downloads", { recursive: true });

writeFileSync("public/downloads/sgtx-ports-all.csv", allCsv);
writeFileSync("public/downloads/sgtx-ports-all.json", allJson);

// Per-type subsets
for (const type of PRODUCE_TYPES) {
  const subset = WORLDWIDE_PORTS.filter(e => e.type === type);
  if (subset.length === 0) continue;
  const rows = subset.map(entryToCsvRow);
  const csv = [CSV_HEADER, ...rows.map(rowToCsvLine)].join("\n") + "\n";
  const label = type.toLowerCase().replace("_", "-");
  const json = JSON.stringify(
    {
      generated_at: new Date().toISOString(),
      type,
      total: subset.length,
      entries: subset,
    },
    null,
    2
  );
  writeFileSync(`public/downloads/sgtx-ports-${label}.csv`, csv);
  writeFileSync(`public/downloads/sgtx-ports-${label}.json`, json);
}

console.log("✓ SGTX Worldwide Ports — exports generated");
console.log("");
console.log(`TOTAL: ${PORT_STATS.total} entries across ${PORT_STATS.countries} countries`);
console.log(`  • SEAPORTs:   ${PORT_STATS.seaports}`);
console.log(`  • AIRPORTs:   ${PORT_STATS.airports}`);
console.log(`  • LAND_PORTs: ${PORT_STATS.landPorts}`);
console.log(`  • RIVER_PORTs: ${PORT_STATS.riverPorts}`);
console.log(`  • DRY_PORTs:   ${PORT_STATS.dryPorts}`);
console.log(`  • OFFSHORE:    ${PORT_STATS.offshore}`);
console.log("");
console.log("Files written to public/downloads/:");
console.log("  • sgtx-ports-all.csv / .json");
for (const type of PRODUCE_TYPES) {
  const subset = WORLDWIDE_PORTS.filter(e => e.type === type);
  if (subset.length === 0) continue;
  const label = type.toLowerCase().replace("_", "-");
  console.log(`  • sgtx-ports-${label}.csv / .json (${subset.length} entries)`);
}
