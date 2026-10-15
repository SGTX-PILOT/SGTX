// SGTX Worldwide Ports — Export API
// GET /api/sgtx/ports/export?format=csv|json&country=EG,SA,AE&type=SEAPORT,AIRPORT&region=Africa
// ---------------------------------------------------------------------------

import { NextRequest, NextResponse } from "next/server";
import { WORLDWIDE_PORTS, type PortType } from "@/lib/sgtx/reference-data/worldwide-ports";

export const dynamic = "force-dynamic";

const CSV_HEADER = "locode,name,country,country_code,type,region,subregion,lat,lon,timezone,iata_code,icao_code,status";

function escapeCsv(value: string): string {
  if (value.includes(",") || value.includes('"') || value.includes("\n")) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function entryToCsvLine(entry: typeof WORLDWIDE_PORTS[number]): string {
  return [
    escapeCsv(entry.locode),
    escapeCsv(entry.name),
    escapeCsv(entry.country),
    escapeCsv(entry.countryCode),
    escapeCsv(entry.type),
    escapeCsv(entry.region),
    escapeCsv(entry.subregion),
    escapeCsv(String(entry.lat)),
    escapeCsv(String(entry.lon)),
    escapeCsv(entry.timezone),
    escapeCsv(entry.iataCode || ""),
    escapeCsv(entry.icaoCode || ""),
    escapeCsv(entry.status || "active"),
  ].join(",");
}

export function GET(req: NextRequest) {
  const url = new URL(req.url);
  const format = (url.searchParams.get("format") || "csv").toLowerCase();
  const countryParam = url.searchParams.get("country");
  const typeParam = url.searchParams.get("type");
  const regionParam = url.searchParams.get("region");

  let entries = WORLDWIDE_PORTS;

  if (countryParam) {
    const countries = countryParam.split(",").map(c => c.trim().toUpperCase());
    entries = entries.filter(e => countries.includes(e.country));
  }
  if (typeParam) {
    const types = typeParam.split(",").map(t => t.trim().toUpperCase() as PortType);
    entries = entries.filter(e => types.includes(e.type));
  }
  if (regionParam) {
    const region = regionParam.toLowerCase();
    entries = entries.filter(e => e.region.toLowerCase().includes(region));
  }

  if (format === "json") {
    return NextResponse.json({
      generated_at: new Date().toISOString(),
      source: "SGTX Worldwide Ports Database (UN/LOCODE + IATA + WCO)",
      filter: { country: countryParam, type: typeParam, region: regionParam },
      total_entries: entries.length,
      entries,
    }, {
      headers: {
        "Cache-Control": "public, max-age=86400, s-maxage=86400",
        "Access-Control-Allow-Origin": "*",
      },
    });
  }

  const csvLines = [CSV_HEADER, ...entries.map(entryToCsvLine)].join("\n") + "\n";
  return new NextResponse(csvLines, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="sgtx-ports.csv"',
      "Cache-Control": "public, max-age=86400, s-maxage=86400",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
