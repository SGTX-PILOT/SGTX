// Additive-only Turso schema sync: local (schema-synced) → Turso production.
// CREATEs missing tables, ALTERs missing columns. NEVER drops anything.
import { createClient } from "@libsql/client";
import fs from "node:fs";

const env = {};
fs.readFileSync(".env", "utf8").split("\n").filter(l => l.includes("=") && !l.startsWith("#")).forEach(l => {
  const [k, ...v] = l.split("="); env[k] = v.join("=");
});

const local = createClient({ url: "file:db/custom.db" });
const turso = createClient({ url: env.TURSO_LIBSQL_URL, authToken: env.TURSO_AUTH_TOKEN });

// 1. Local DDL
const localTables = (await local.execute("SELECT name, sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_prisma%'")).rows;
const localMap = new Map(localTables.map(r => [r.name, r.sql]));
const localCols = new Map();
for (const r of localTables) {
  const info = (await local.execute(`PRAGMA table_info("${r.name}")`)).rows;
  localCols.set(r.name, info.map(c => ({ name: c.name, type: c.type, dflt: c.dflt_value, notnull: c.notnull })));
}

// 2. Turso state
const tursoTables = new Set((await turso.execute("SELECT name FROM sqlite_master WHERE type='table'")).rows.map(r => r.name));
const tursoCols = new Map();
for (const t of tursoTables) {
  if (t.startsWith("sqlite_") || t.startsWith("_prisma")) continue;
  const info = (await turso.execute(`PRAGMA table_info("${t}")`)).rows;
  tursoCols.set(t, new Set(info.map(c => c.name)));
}

let created = 0, altered = 0, skipped = 0;
// 3. Missing tables → CREATE from local DDL
for (const [name, sql] of localMap) {
  if (tursoTables.has(name)) continue;
  try { await turso.execute(sql); created++; console.log("CREATE", name); }
  catch (e) { console.log("CREATE FAIL", name, e.message.slice(0, 80)); }
}
// 4. Missing columns → ALTER ADD
for (const [name, cols] of localCols) {
  if (!tursoTables.has(name)) continue; // created above or absent
  const tset = tursoCols.get(name);
  if (!tset) continue;
  for (const c of cols) {
    if (tset.has(c.name)) continue;
    const dflt = c.dflt != null ? ` DEFAULT ${typeof c.dflt === "string" && !/^-?\d/.test(c.dflt) ? JSON.stringify(c.dflt) : c.dflt}` : "";
    const nn = c.notnull ? " NOT NULL" : "";
    const type = c.type || "TEXT";
    try { await turso.execute(`ALTER TABLE "${name}" ADD COLUMN "${c.name}" ${type}${dflt}${nn}`); altered++; console.log("ALTER", name, "+", c.name); }
    catch (e) { skipped++; console.log("ALTER FAIL", name, c.name, e.message.slice(0, 60)); }
  }
}
console.log(`\nDONE — created: ${created} tables, altered: ${altered} columns, failed: ${skipped}`);
