// SGTX Shipping Database — Export API
// GET /api/sgtx/shipping/export?format=csv|json&entity=lines|vessels|alliances|services|all
//                    &country=DK,FR,LR
// ---------------------------------------------------------------------------
// Streams the SGTX worldwide shipping database (lines + vessels + alliances +
// services) for vessel tracking, POL/POD dropdowns, B/L carrier lookup, and
// port rotation display in any logistics UI.
//
// Query params:
//   format — "csv" (default) or "json"
//   entity — single entity OR "all" (default = all → emits 4 CSV sections in
//            one response for CSV; emits one combined JSON object with 4 keys
//            for JSON)
//            values: lines | vessels | alliances | services | all
//   country — comma-separated ISO 3166-1 alpha-2 filter
//            (by HQ country for lines; by flag state for vessels)
//
// Examples:
//   /api/sgtx/shipping/export                                    → CSV, all 4 sections
//   /api/sgtx/shipping/export?format=json                        → JSON, all 4 sections
//   /api/sgtx/shipping/export?entity=lines&format=csv            → CSV, shipping lines only
//   /api/sgtx/shipping/export?entity=vessels&format=json         → JSON, vessels only
//   /api/sgtx/shipping/export?entity=lines&country=DK,FR,CH      → CSV, lines with HQ in DK/FR/CH
//   /api/sgtx/shipping/export?entity=vessels&country=LR,PA,HK    → CSV, vessels flagged LR/PA/HK
//
// Source data: src/lib/sgtx/reference-data/shipping-lines.ts
// Static copies: /downloads/sgtx-shipping-*.csv + .json + sgtx-vessels.csv/.json
//
// IMO + MMSI numbers are PUBLIC vessel identifiers per IMO Resolution A.600(15)
// and ITU-R M.585. Not security-sensitive.
// ---------------------------------------------------------------------------

import { NextRequest, NextResponse } from "next/server";
import {
  SHIPPING_LINES,
  CARRIER_ALLIANCES,
  CONTAINER_VESSELS,
  CONTAINER_SERVICES,
} from "@/lib/sgtx/reference-data/shipping-lines";

export const dynamic = "force-dynamic";

function escapeCsv(value: string): string {
  if (value.includes(",") || value.includes('"') || value.includes("\n")) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

// ── CSV headers per entity ───────────────────────────────────────────────────
const LINE_HEADER = [
  "id", "name", "short_name", "scac", "country", "hq", "founded",
  "teu_capacity", "fleet_size", "website", "alliance", "alliance_role",
  "tracking_url", "logo", "notes", "parent",
].join(",");

const VESSEL_HEADER = [
  "imo", "mmsi", "name", "call_sign", "flag", "ship_type",
  "dwt", "gt", "teu_capacity", "length_m", "beam_m", "draught_m",
  "built", "builder", "owner", "service", "home_port",
].join(",");

const ALLIANCE_HEADER = [
  "id", "name", "founded", "members",
  "teu_capacity", "share_of_global_pct", "status", "dissolved_year",
].join(",");

const SERVICE_HEADER = [
  "id", "name", "trade", "direction", "carriers", "ports",
  "transit_days", "frequency", "vessels",
].join(",");

// ── Row formatters per entity ────────────────────────────────────────────────
function lineToCsv(l: (typeof SHIPPING_LINES)[number]): string {
  return [
    escapeCsv(l.id), escapeCsv(l.name), escapeCsv(l.shortName || ""),
    escapeCsv(l.scac), escapeCsv(l.country), escapeCsv(l.hq || ""),
    escapeCsv(String(l.founded || "")), escapeCsv(String(l.teuCapacity || 0)),
    escapeCsv(String(l.fleetSize || 0)), escapeCsv(l.website || ""),
    escapeCsv(l.alliance || ""), escapeCsv(l.allianceRole || ""),
    escapeCsv(l.trackingUrl || ""), escapeCsv(l.logo || ""),
    escapeCsv(l.notes || ""), escapeCsv(l.parent || ""),
  ].join(",");
}

function vesselToCsv(v: (typeof CONTAINER_VESSELS)[number]): string {
  return [
    escapeCsv(String(v.imo)), escapeCsv(String(v.mmsi)), escapeCsv(v.name),
    escapeCsv(v.callSign || ""), escapeCsv(v.flag), escapeCsv(v.shipType),
    escapeCsv(String(v.dwt)), escapeCsv(String(v.gt)),
    escapeCsv(String(v.teuCapacity)), escapeCsv(String(v.length)),
    escapeCsv(String(v.beam)), escapeCsv(String(v.draught)),
    escapeCsv(String(v.built)), escapeCsv(v.builder || ""),
    escapeCsv(v.owner), escapeCsv(v.service || ""),
    escapeCsv(v.homePort || ""),
  ].join(",");
}

function allianceToCsv(a: (typeof CARRIER_ALLIANCES)[number]): string {
  return [
    escapeCsv(a.id), escapeCsv(a.name), escapeCsv(String(a.founded)),
    escapeCsv(a.members.join("; ")), escapeCsv(String(a.teuCapacity)),
    escapeCsv(String(a.shareOfGlobal)), escapeCsv(a.status),
    escapeCsv(a.dissolvedYear != null ? String(a.dissolvedYear) : ""),
  ].join(",");
}

function serviceToCsv(s: (typeof CONTAINER_SERVICES)[number]): string {
  return [
    escapeCsv(s.id), escapeCsv(s.name), escapeCsv(s.trade),
    escapeCsv(s.direction || ""), escapeCsv(s.carriers.join("; ")),
    escapeCsv(s.ports.join("; ")), escapeCsv(String(s.transitDays)),
    escapeCsv(s.frequency), escapeCsv(s.vessels.join("; ")),
  ].join(",");
}

// ── Filters ──────────────────────────────────────────────────────────────────
function parseCountries(param: string | null): Set<string> | null {
  if (!param) return null;
  const set = new Set(
    param.split(",")
      .map((c) => c.trim().toUpperCase())
      .filter((c) => c.length === 2)
  );
  return set.size > 0 ? set : null;
}

function filterLines(lines: typeof SHIPPING_LINES, countries: Set<string> | null) {
  if (!countries) return lines;
  return lines.filter((l) => countries.has(l.country.toUpperCase()));
}

function filterVessels(vessels: typeof CONTAINER_VESSELS, countries: Set<string> | null) {
  if (!countries) return vessels;
  return vessels.filter((v) => countries.has(v.flag.toUpperCase()));
}

// ── Combined CSV builder (entity=all) ────────────────────────────────────────
function buildCombinedCsv(
  lines: typeof SHIPPING_LINES,
  vessels: typeof CONTAINER_VESSELS,
  alliances: typeof CARRIER_ALLIANCES,
  services: typeof CONTAINER_SERVICES,
): string {
  const sections: string[] = [];
  sections.push("# SHIPPING LINES");
  sections.push(LINE_HEADER);
  sections.push(...lines.map(lineToCsv));
  sections.push("");
  sections.push("# CONTAINER VESSELS");
  sections.push(VESSEL_HEADER);
  sections.push(...vessels.map(vesselToCsv));
  sections.push("");
  sections.push("# CARRIER ALLIANCES");
  sections.push(ALLIANCE_HEADER);
  sections.push(...alliances.map(allianceToCsv));
  sections.push("");
  sections.push("# CONTAINER SERVICES");
  sections.push(SERVICE_HEADER);
  sections.push(...services.map(serviceToCsv));
  return sections.join("\n") + "\n";
}

// ── JSON metadata + combined JSON object (entity=all) ────────────────────────
const COMMON_FIELDS_DOC = {
  shipping_lines: {
    id: "Internal carrierCode (e.g. 'MAEU' for Maersk)",
    name: "Full legal carrier name",
    shortName: "Marketing brand name",
    scac: "Standard Carrier Alpha Code (B/L identification)",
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
  container_vessels: {
    imo: "IMO 7-digit number — public vessel identifier (IMO Resolution A.600(15))",
    mmsi: "Maritime Mobile Service Identity — 9-digit public (ITU-R M.585)",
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
  carrier_alliances: {
    id: "Alliance code — '2M', 'OCEAN', or 'THE'",
    name: "Full alliance name",
    founded: "Year alliance formed",
    members: "Array of carrier IDs participating",
    teuCapacity: "Combined alliance capacity (TEU)",
    shareOfGlobal: "Share of global container capacity (%)",
    status: "'active' or 'dissolved'",
    dissolvedYear: "Optional year dissolved",
  },
  container_services: {
    id: "Service identifier (e.g. 'FE1', 'AE1', 'TP1')",
    name: "Human-readable service name",
    trade: "Trade lane category",
    direction: "Eastbound / Westbound / Bidirectional / Round-the-world",
    carriers: "Participating carrier IDs",
    ports: "Ordered array of UN/LOCODEs in rotation",
    transitDays: "Average port-to-port transit (days)",
    frequency: "Weekly / Bi-weekly / Every 10 days",
    vessels: "Participating vessel IMO numbers (as strings)",
  },
};

export function GET(req: NextRequest) {
  const url = new URL(req.url);
  const format = (url.searchParams.get("format") || "csv").toLowerCase();
  const entity = (url.searchParams.get("entity") || "all").toLowerCase();
  const countryParam = url.searchParams.get("country");
  const countries = parseCountries(countryParam);

  const filteredLines = filterLines(SHIPPING_LINES, countries);
  const filteredVessels = filterVessels(CONTAINER_VESSELS, countries);
  const filteredAlliances = CARRIER_ALLIANCES;
  const filteredServices = CONTAINER_SERVICES;

  const generatedAt = new Date().toISOString();
  const source = "SGTX Worldwide Shipping Lines, Vessels, Alliances, and Services Database";

  // ── JSON output ───────────────────────────────────────────────────────────
  if (format === "json") {
    const payload: Record<string, unknown> = {
      generated_at: generatedAt,
      source,
      filter: {
        entity,
        country: countryParam || undefined,
      },
      fields: COMMON_FIELDS_DOC,
      disclaimer:
        "IMO + MMSI numbers are PUBLIC vessel identifiers per IMO Resolution A.600(15) and ITU-R M.585. " +
        "They are explicitly intended for open dissemination (vessel tracking, AIS broadcasts, port state " +
        "control inspections). TEU capacity figures are indicative fleet-wide totals from public Alphaliner " +
        "rankings, not legal vessel register data.",
    };

    if (entity === "all" || entity === "lines") {
      payload.shipping_lines = filteredLines;
      payload.shipping_lines_count = filteredLines.length;
    }
    if (entity === "all" || entity === "vessels") {
      payload.container_vessels = filteredVessels;
      payload.container_vessels_count = filteredVessels.length;
    }
    if (entity === "all" || entity === "alliances") {
      payload.carrier_alliances = filteredAlliances;
      payload.carrier_alliances_count = filteredAlliances.length;
    }
    if (entity === "all" || entity === "services") {
      payload.container_services = filteredServices;
      payload.container_services_count = filteredServices.length;
    }

    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": "public, max-age=86400, s-maxage=86400",
        "Access-Control-Allow-Origin": "*",
      },
    });
  }

  // ── CSV output (default) ───────────────────────────────────────────────────
  let csvContent: string;
  let filename: string;

  switch (entity) {
    case "lines":
      csvContent = [LINE_HEADER, ...filteredLines.map(lineToCsv)].join("\n") + "\n";
      filename = "sgtx-shipping-lines.csv";
      break;
    case "vessels":
      csvContent = [VESSEL_HEADER, ...filteredVessels.map(vesselToCsv)].join("\n") + "\n";
      filename = "sgtx-vessels.csv";
      break;
    case "alliances":
      csvContent = [ALLIANCE_HEADER, ...filteredAlliances.map(allianceToCsv)].join("\n") + "\n";
      filename = "sgtx-shipping-alliances.csv";
      break;
    case "services":
      csvContent = [SERVICE_HEADER, ...filteredServices.map(serviceToCsv)].join("\n") + "\n";
      filename = "sgtx-shipping-services.csv";
      break;
    case "all":
    default:
      csvContent = buildCombinedCsv(filteredLines, filteredVessels, filteredAlliances, filteredServices);
      filename = "sgtx-shipping-database.csv";
      break;
  }

  return new NextResponse(csvContent, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "public, max-age=86400, s-maxage=86400",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
