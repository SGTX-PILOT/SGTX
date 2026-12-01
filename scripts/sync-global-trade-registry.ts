// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — Global Trade Registry sync runner (CLI)
// ═══════════════════════════════════════════════════════════════════════════════
// USAGE (bun):
//   bun scripts/sync-global-trade-registry.ts                      # full bootstrap
//   bun scripts/sync-global-trade-registry.ts --source=countries  # one source
//   bun scripts/sync-global-trade-registry.ts --source=wits-tariffs --reporters=EGY,DEU,USA
// Sources: countries | macro | taxes | taxfoundation | curated | treaties | fx | wits-tariffs | wits-trade | all
// ═══════════════════════════════════════════════════════════════════════════════

import { runSourceSync, type SourceKey } from "../src/lib/sgtx/global-trade-registry/fetchers";
import { db } from "../src/lib/db";

function arg(name: string): string | undefined {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.split("=").slice(1).join("=") : undefined;
}

async function main() {
  const raw = (arg("source") ?? "all").toLowerCase();
  const reporters = arg("reporters")?.split(",").map((s) => s.trim().toUpperCase()).filter(Boolean);
  const map: Record<string, SourceKey> = {
    all: "all",
    sources: "sources",
    countries: "world-countries",
    "world-countries": "world-countries",
    macro: "worldbank-indicators",
    "worldbank-indicators": "worldbank-indicators",
    taxes: "vat-rates",
    "vat-rates": "vat-rates",
    taxfoundation: "taxfoundation-vat",
    "taxfoundation-vat": "taxfoundation-vat",
    curated: "curated-vat-baseline",
    "curated-vat-baseline": "curated-vat-baseline",
    treaties: "desta-treaties",
    "desta-treaties": "desta-treaties",
    fx: "frankfurter-fx",
    "frankfurter-fx": "frankfurter-fx",
    tariffs: "wits-tariffs",
    "wits-tariffs": "wits-tariffs",
    needs: "wits-trade",
    "wits-trade": "wits-trade",
  };
  const key = map[raw];
  if (!key) {
    console.error(`Unknown source: ${raw}. Valid: ${Object.keys(map).join(", ")}`);
    process.exit(2);
  }
  console.log(`[GTR-SYNC] source=${key}${reporters?.length ? ` reporters=${reporters.length}` : ""}`);
  const t0 = Date.now();
  const results = await runSourceSync(key, { reporters });
  for (const [k, v] of Object.entries(results)) {
    console.log(
      `[GTR-SYNC] ${k}: status=${v.status} ingested=${v.ingested} updated=${v.updated} skipped=${v.skipped}${v.error ? ` error=${v.error}` : ""}`,
    );
  }
  // summary of the registry after the run
  const counts = {
    countries: await db.globalCountry.count(),
    treaties: await db.tradeTreaty.count(),
    corridorRelations: await db.corridorRelation.count(),
    tariffRules: await db.productTariffRule.count(),
    taxRules: await db.countryTaxRule.count(),
    tradeNeeds: await db.countryTradeNeed.count(),
    sources: await db.openDataSource.count(),
    syncRuns: await db.tradeDataSyncRun.count(),
  };
  console.log("[GTR-SYNC] registry:", JSON.stringify(counts));
  console.log(`[GTR-SYNC] done in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  await db.$disconnect();
  process.exit(0);
}

main().catch((e) => {
  console.error("[GTR-SYNC] FATAL:", e);
  process.exit(1);
});
