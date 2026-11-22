#!/usr/bin/env bun
// SGTX — Seed all 4,479 HS codes from hs-code-database.ts into the DB
// Uses batched raw SQL for speed (avoids Prisma transaction limits).
// Idempotent: INSERT OR REPLACE.
import { db } from "@/lib/db";
import { HS_CODE_DATABASE } from "@/lib/sgtx/ai/hs-code-database";

async function main() {
  const total = HS_CODE_DATABASE.length;
  console.log(`[seed-hs-codes] ${total} HS codes to seed…`);
  const BATCH = 200;
  let inserted = 0;
  for (let i = 0; i < total; i += BATCH) {
    const batch = HS_CODE_DATABASE.slice(i, i + BATCH);
    // Build a multi-row INSERT OR REPLACE
    const values = batch.map(e => {
      const id = `hs_${e.hs.replace(/[^0-9]/g, "")}`;
      const kw = JSON.stringify(e.keywords).replace(/'/g, "''");
      const desc = e.description.replace(/'/g, "''");
      const cat = e.category.replace(/'/g, "''");
      return `('${id}','${e.hs}','${desc}',${e.chapter},${e.section},'${cat}','${kw}','${e.unit}',${e.dutyRateGeneral ?? "NULL"},datetime('now'))`;
    });
    const sql = `INSERT OR REPLACE INTO "HsCode" (id, hs, description, chapter, section, category, keywords, unit, "dutyRateGeneral", "createdAt") VALUES ${values.join(",")}`;
    await db.$executeRawUnsafe(sql);
    inserted += batch.length;
    if (inserted % 1000 === 0 || inserted === total) console.log(`[seed-hs-codes]   ${inserted}/${total}`);
  }
  const count = await db.$queryRaw`SELECT COUNT(*) as n FROM HsCode`;
  console.log(`[seed-hs-codes] ✓ done — ${count[0].n} HS codes in DB`);
}

main().catch(e => { console.error(e); process.exit(1); });
