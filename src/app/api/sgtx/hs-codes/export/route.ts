// SGTX HS Code Database — Export API
// GET /api/sgtx/hs-codes/export?format=csv|json&chapter=7,8,10,11&category=Frozen
// ---------------------------------------------------------------------------
// Streams the full HS Code database for fresh, frozen, fruits, vegetables and
// grains (and any other subset requested via query params).
//
// Query params:
//   format   — "csv" (default) or "json"
//   chapter  — comma-separated chapter numbers (e.g. "7,8,10,11"); default = all produce
//   category — exact category substring match (e.g. "Frozen", "Fruit", "Cereals")
//   section  — section number (1-21) to filter by
//
// Examples:
//   /api/sgtx/hs-codes/export                                   → CSV, all 4479 entries
//   /api/sgtx/hs-codes/export?format=json                       → JSON, all entries
//   /api/sgtx/hs-codes/export?chapter=7,8                      → CSV, vegetables + fruits
//   /api/sgtx/hs-codes/export?format=json&chapter=10            → JSON, cereals/grains only
//   /api/sgtx/hs-codes/export?format=json&category=Frozen      → JSON, only frozen items
//
// Source data: src/lib/sgtx/ai/hs-code-database.ts (WCO HS 2022, 4,479 entries)
// Static copies: /downloads/sgtx-hs-codes-*.csv and .json (pre-generated)
// ---------------------------------------------------------------------------

import { NextRequest, NextResponse } from "next/server";
import { HS_CODE_DATABASE, type HsCodeEntry } from "@/lib/sgtx/ai/hs-code-database";

export const dynamic = "force-dynamic";

const CSV_HEADER = [
  "hs_code",
  "description",
  "chapter",
  "section",
  "category",
  "keywords",
  "unit",
  "duty_rate_general_pct",
].join(",");

function escapeCsv(value: string): string {
  if (value.includes(",") || value.includes('"') || value.includes("\n")) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function entryToCsvLine(entry: HsCodeEntry): string {
  return [
    escapeCsv(entry.hs),
    escapeCsv(entry.description),
    escapeCsv(String(entry.chapter)),
    escapeCsv(String(entry.section)),
    escapeCsv(entry.category),
    escapeCsv(entry.keywords.join("; ")),
    escapeCsv(entry.unit),
    escapeCsv(entry.dutyRateGeneral != null ? String(entry.dutyRateGeneral) : ""),
  ].join(",");
}

export function GET(req: NextRequest) {
  const url = new URL(req.url);
  const format = (url.searchParams.get("format") || "csv").toLowerCase();
  const chapterParam = url.searchParams.get("chapter");
  const categoryParam = url.searchParams.get("category");
  const sectionParam = url.searchParams.get("section");

  // Filter by chapter (comma-separated list)
  let entries = HS_CODE_DATABASE;
  if (chapterParam) {
    const chapters = chapterParam
      .split(",")
      .map((c) => parseInt(c.trim(), 10))
      .filter((n) => !isNaN(n) && n >= 1 && n <= 97);
    if (chapters.length > 0) {
      entries = entries.filter((e) => chapters.includes(e.chapter));
    }
  }

  // Filter by section (1-21)
  if (sectionParam) {
    const section = parseInt(sectionParam, 10);
    if (!isNaN(section) && section >= 1 && section <= 21) {
      entries = entries.filter((e) => e.section === section);
    }
  }

  // Filter by category (substring match, case-insensitive)
  if (categoryParam) {
    const cat = categoryParam.toLowerCase();
    entries = entries.filter((e) =>
      e.category.toLowerCase().includes(cat)
    );
  }

  // Default scope (no params) = produce subset (chapters 7,8,9,10,11,12)
  if (!chapterParam && !categoryParam && !sectionParam) {
    const PRODUCE = [7, 8, 9, 10, 11, 12];
    entries = entries.filter((e) => PRODUCE.includes(e.chapter));
  }

  if (format === "json") {
    const payload = {
      generated_at: new Date().toISOString(),
      source: "SGTX HS Code Database (WCO HS 2022)",
      filter: {
        chapter: chapterParam || "7,8,9,10,11,12 (produce default)",
        section: sectionParam || undefined,
        category: categoryParam || undefined,
      },
      total_entries: entries.length,
      fields: {
        hs: "6-digit HS code (WCO HS 2022)",
        description: "Official WCO HS 2022 description",
        chapter: "HS chapter number (1-97)",
        section: "HS section number (1-21)",
        category: "Human-readable category label",
        keywords: "Array of lowercase search terms",
        unit: "Statistical unit (kg, m², m³, p/st, l, m, t, no, kwh, etc.)",
        dutyRateGeneral: "Indicative WTO MFN ad valorem % (rounded, not legal tariff)",
      },
      disclaimer:
        "Duty rates are indicative averages for grounding AI reasoning, not legal tariff schedules. Actual applied rates vary by country and FTA.",
      entries,
    };
    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": "public, max-age=86400, s-maxage=86400",
        "Access-Control-Allow-Origin": "*",
      },
    });
  }

  // CSV format (default)
  const csvLines = [CSV_HEADER, ...entries.map(entryToCsvLine)].join("\n") + "\n";
  return new NextResponse(csvLines, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="sgtx-hs-codes.csv"',
      "Cache-Control": "public, max-age=86400, s-maxage=86400",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
