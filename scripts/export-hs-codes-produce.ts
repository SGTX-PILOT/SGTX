// SGTX HS Code Produce Export Script
// ---------------------------------------------------------------------------
// Generates downloadable CSV + JSON files containing all HS codes for:
//   • Chapter 07 — Edible vegetables and certain roots/tubers (fresh/frozen)
//   • Chapter 08 — Edible fruits and nuts (fresh/dried/frozen)
//   • Chapter 09 — Coffee, tea, maté and spices (dried plant products)
//   • Chapter 10 — Cereals (grains — wheat, rye, barley, oats, maize, rice)
//   • Chapter 11 — Products of the milling industry (flour, meal, groats)
//   • Chapter 12 — Oil seeds and oleaginous fruits (oilseeds, soya beans)
//
// Output: public/downloads/sgtx-hs-codes-{produce,all}.csv + .json
// Usage:  bun run scripts/export-hs-codes-produce.ts
// ---------------------------------------------------------------------------

import { HS_CODE_DATABASE, type HsCodeEntry } from "../src/lib/sgtx/ai/hs-code-database";
import { writeFileSync, mkdirSync } from "fs";

const PRODUCE_CHAPTERS = [7, 8, 9, 10, 11, 12] as const;

interface CsvRow {
  hs_code: string;
  description: string;
  chapter: number;
  section: number;
  category: string;
  keywords: string;
  unit: string;
  duty_rate_general_pct: string;
}

function escapeCsv(value: string): string {
  // Escape CSV value per RFC 4180: wrap in quotes if it contains comma, quote,
  // or newline; double any embedded quotes.
  if (value.includes(",") || value.includes('"') || value.includes("\n")) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function entryToCsvRow(entry: HsCodeEntry): CsvRow {
  return {
    hs_code: entry.hs,
    description: entry.description,
    chapter: entry.chapter,
    section: entry.section,
    category: entry.category,
    keywords: entry.keywords.join("; "),
    unit: entry.unit,
    duty_rate_general_pct: entry.dutyRateGeneral != null ? String(entry.dutyRateGeneral) : "",
  };
}

function rowToCsvLine(row: CsvRow): string {
  return [
    escapeCsv(row.hs_code),
    escapeCsv(row.description),
    escapeCsv(String(row.chapter)),
    escapeCsv(String(row.section)),
    escapeCsv(row.category),
    escapeCsv(row.keywords),
    escapeCsv(row.unit),
    escapeCsv(row.duty_rate_general_pct),
  ].join(",");
}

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

// ── Produce subset (chapters 7, 8, 9, 10, 11, 12) ──────────────────────────
const produceEntries = HS_CODE_DATABASE.filter((e) =>
  (PRODUCE_CHAPTERS as readonly number[]).includes(e.chapter)
);

const produceRows = produceEntries.map(entryToCsvRow);
const produceCsv = [CSV_HEADER, ...produceRows.map(rowToCsvLine)].join("\n") + "\n";
const produceJson = JSON.stringify(
  {
    generated_at: new Date().toISOString(),
    source: "SGTX HS Code Database (WCO HS 2022)",
    chapters_included: [...PRODUCE_CHAPTERS],
    chapter_labels: {
      7: "Edible vegetables and certain roots and tubers (fresh/frozen)",
      8: "Edible fruit and nuts; peel of citrus fruit or melons (fresh/dried/frozen)",
      9: "Coffee, tea, maté and spices",
      10: "Cereals (grains — wheat, rye, barley, oats, maize, rice, etc.)",
      11: "Products of the milling industry; malt and starch; inulin; wheat gluten",
      12: "Oil seeds and oleaginous fruits; miscellaneous grains, seeds and fruit",
    },
    total_entries: produceEntries.length,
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
    entries: produceEntries,
  },
  null,
  2
);

// ── Full database export (all 21 sections, all 97 chapters) ──────────────────
const allRows = HS_CODE_DATABASE.map(entryToCsvRow);
const allCsv = [CSV_HEADER, ...allRows.map(rowToCsvLine)].join("\n") + "\n";
const allJson = JSON.stringify(
  {
    generated_at: new Date().toISOString(),
    source: "SGTX HS Code Database (WCO HS 2022)",
    chapters_included: "all 21 HS sections, all 97 chapters",
    total_entries: HS_CODE_DATABASE.length,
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
    entries: HS_CODE_DATABASE,
  },
  null,
  2
);

// ── Per-chapter subsets (for finer-grained downloads) ──────────────────────
const perChapterExports = PRODUCE_CHAPTERS.map((chapter) => {
  const entries = HS_CODE_DATABASE.filter((e) => e.chapter === chapter);
  const rows = entries.map(entryToCsvRow);
  const csv = [CSV_HEADER, ...rows.map(rowToCsvLine)].join("\n") + "\n";
  const json = JSON.stringify(
    {
      generated_at: new Date().toISOString(),
      source: "SGTX HS Code Database (WCO HS 2022)",
      chapter,
      total_entries: entries.length,
      entries,
    },
    null,
    2
  );
  return { chapter, entries, csv, json };
});

// ── Write all files to public/downloads/ ────────────────────────────────────
mkdirSync("public/downloads", { recursive: true });

const chapterLabels: Record<number, string> = {
  7: "vegetables-fresh-frozen",
  8: "fruits-nuts-fresh-dried-frozen",
  9: "coffee-tea-spices",
  10: "cereals-grains",
  11: "milling-flour-starch",
  12: "oilseeds-misc-grains",
};

writeFileSync("public/downloads/sgtx-hs-codes-produce.csv", produceCsv);
writeFileSync("public/downloads/sgtx-hs-codes-produce.json", produceJson);
writeFileSync("public/downloads/sgtx-hs-codes-all.csv", allCsv);
writeFileSync("public/downloads/sgtx-hs-codes-all.json", allJson);

for (const { chapter, csv, json } of perChapterExports) {
  const label = chapterLabels[chapter];
  if (label) {
    writeFileSync(`public/downloads/sgtx-hs-codes-ch${chapter}-${label}.csv`, csv);
    writeFileSync(`public/downloads/sgtx-hs-codes-ch${chapter}-${label}.json`, json);
  }
}

// ── Report ──────────────────────────────────────────────────────────────────
console.log("✓ SGTX HS Code Database — exports generated");
console.log("");
console.log("PRODUCE SUBSET (chapters 7, 8, 9, 10, 11, 12):");
console.log(`  Total produce entries: ${produceEntries.length}`);
console.log("  Files written:");
console.log("    • public/downloads/sgtx-hs-codes-produce.csv");
console.log("    • public/downloads/sgtx-hs-codes-produce.json");
console.log("");
console.log("FULL DATABASE (all 21 sections, all 97 chapters):");
console.log(`  Total entries: ${HS_CODE_DATABASE.length}`);
console.log("  Files written:");
console.log("    • public/downloads/sgtx-hs-codes-all.csv");
console.log("    • public/downloads/sgtx-hs-codes-all.json");
console.log("");
console.log("PER-CHAPTER SUBSETS:");
for (const { chapter, entries } of perChapterExports) {
  const label = chapterLabels[chapter];
  console.log(
    `  Chapter ${chapter} (${label}): ${entries.length} entries → sgtx-hs-codes-ch${chapter}-${label}.{{csv,json}}`
  );
}
console.log("");
console.log("Usage from the deployed site:");
console.log("  • https://sgtx.vercel.app/downloads/sgtx-hs-codes-produce.csv");
console.log("  • https://sgtx.vercel.app/downloads/sgtx-hs-codes-produce.json");
console.log("  • https://sgtx.vercel.app/downloads/sgtx-hs-codes-ch10-cereals-grains.csv");
console.log("  ... etc");
