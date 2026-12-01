// ═══════════════════════════════════════════════════════════════════════════════
// AUDIT Part 5 — Database reconciliation (READ-ONLY)
// Full table inventory + row counts + PK inventories for divergent tables +
// schema (column) comparison: LOCAL vs TURSO (both SQLite) vs NEON (Postgres).
// ═══════════════════════════════════════════════════════════════════════════════
import { createClient } from "@libsql/client";
import fs from "fs";
import pg from "pg";

const tursoToken = fs.readFileSync("/tmp/turso-token", "utf8").trim();
const local = createClient({ url: "file:db/custom.db" });
const turso = createClient({ url: "libsql://sgtx-fortleem.aws-us-east-1.turso.io", authToken: tursoToken });

const APP_TABLES = "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%'";

async function tableList(c: any) {
  const r = await c.execute(APP_TABLES);
  return r.rows.map((x: any) => String(x.name)).sort();
}

async function rowCounts(c: any, tables: string[]) {
  const out = new Map<string, number>();
  for (let i = 0; i < tables.length; i += 40) {
    const batch = tables.slice(i, i + 40);
    const stmts = batch.map((t) => ({ sql: `SELECT '${t}' t, COUNT(*) n FROM "${t}"` }));
    try {
      const res = await c.batch(stmts, "read");
      for (const r of res) {
        const rows = (r as any).rows || [];
        for (const row of rows) out.set(String(row.t), Number(row.n));
      }
    } catch (e) {
      // fall back to individual queries for problem tables
      for (const t of batch) {
        try { const r = await c.execute(`SELECT COUNT(*) n FROM "${t}"`); out.set(t, Number(r.rows[0].n)); }
        catch { out.set(t, -1); }
      }
    }
  }
  return out;
}

async function schemaOf(c: any, table: string) {
  const r = await c.execute(`PRAGMA table_info("${table}")`);
  return r.rows.map((x: any) => `${x.name}:${x.type}${x.pk ? "#pk" : ""}${x.notnull ? "!nn" : ""}`).sort();
}

// ── 1. Table inventory ──
const lt = await tableList(local);
const tt = await tableList(turso);
const onlyLocalTables = lt.filter((x) => !tt.includes(x));
const onlyTursoTables = tt.filter((x) => !lt.includes(x));
console.log(`table inventory: local=${lt.length} turso=${tt.length} | only-local=${onlyLocalTables.length} | only-turso=${onlyTursoTables.length}`);
if (onlyLocalTables.length) console.log("  only local:", onlyLocalTables.slice(0, 20));
if (onlyTursoTables.length) console.log("  only turso:", onlyTursoTables.slice(0, 20));

// ── 2. Row counts ──
const common = lt.filter((x) => tt.includes(x));
console.log(`\nrow-count comparison across ${common.length} common tables…`);
const lc = await rowCounts(local, common);
const tc = await rowCounts(turso, common);
const divergent: { table: string; local: number; turso: number }[] = [];
let identical = 0;
for (const t of common) {
  const a = lc.get(t) ?? -1, b = tc.get(t) ?? -1;
  if (a === b) identical++;
  else divergent.push({ table: t, local: a, turso: b });
}
console.log(`identical row counts: ${identical}/${common.length}`);
console.log(`divergent: ${divergent.length}`);
for (const d of divergent.sort((a, b) => Math.abs(b.local - b.turso) - Math.abs(a.local - a.turso)).slice(0, 40)) {
  console.log(`  ${d.table}: local=${d.local} turso=${d.turso} (Δ${d.local - d.turso})`);
}

// ── 3. PK inventory for the 10 most-divergent + critical tables ──
const critical = ["Tenant", "Trade", "GovernorDecision", "Document", "InboxItem", "Shipment"];
const toCheck = [...new Set([...critical, ...divergent.slice(0, 10).map((d) => d.table)])];
console.log(`\nPK-inventory comparison for ${toCheck.length} tables…`);
for (const t of toCheck) {
  try {
    const pkCol = t === "GovernorDecision" ? "decisionId" : "id";
    const la = await local.execute(`SELECT COUNT(DISTINCT "${pkCol}") n, COUNT(*) total FROM "${t}"`);
    const ta = await turso.execute(`SELECT COUNT(DISTINCT "${pkCol}") n, COUNT(*) total FROM "${t}"`);
    const ln = Number(la.rows[0].n), tn = Number(ta.rows[0].n);
    const dupL = Number(la.rows[0].total) - ln, dupT = Number(ta.rows[0].total) - tn;
    let note = "";
    if (ln !== tn) {
      // sample which PKs are missing on each side (top 5)
      const lset = new Set((await local.execute(`SELECT "${pkCol}" k FROM "${t}" LIMIT 200000`)).rows.map((x: any) => String(x.k)));
      const tset = new Set((await turso.execute(`SELECT "${pkCol}" k FROM "${t}" LIMIT 200000`)).rows.map((x: any) => String(x.k)));
      const onlyL = [...lset].filter((x) => !tset.has(x)).length;
      const onlyT = [...tset].filter((x) => !lset.has(x)).length;
      note = ` | pk-set diff: only-local=${onlyL} only-turso=${onlyT}`;
    }
    console.log(`  ${t}: local-pk=${ln} (dup:${dupL}) turso-pk=${tn} (dup:${dupT})${note}`);
  } catch (e) { console.log(`  ${t}: pk check failed ${(e as Error).message.slice(0, 60)}`); }
}

// ── 4. Schema comparison (all common tables, columns) ──
console.log(`\nschema (column) comparison across all ${common.length} tables…`);
let schemaDiff = 0;
const schemaDiffs: string[] = [];
for (const t of common) {
  const ls = await schemaOf(local, t);
  const ts = await schemaOf(turso, t);
  if (JSON.stringify(ls) !== JSON.stringify(ts)) {
    schemaDiff++;
    if (schemaDiffs.length < 15) schemaDiffs.push(`${t}: local=[${ls.join(",")}] turso=[${ts.join(",")}]`);
  }
}
console.log(`tables with schema differences: ${schemaDiff}/${common.length}`);
schemaDiffs.forEach((s) => console.log("  ✗", s.slice(0, 220)));

// ── 5. Neon ──
try {
  const np = new pg.Client({ connectionString: "postgresql://neondb_owner:npg_stcwgyL3NIq8@ep-wild-pine-b8unlh9n.c-14.us-east-1.aws.neon.tech/neondb?sslmode=require", connectionTimeoutMillis: 30000 });
  await np.connect();
  const nr = await np.query("SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE'");
  const neonTables = nr.rows.map((x: any) => String(x.table_name)).sort();
  const onlyNeon = neonTables.filter((x: any) => !lt.includes(x));
  const missingNeon = lt.filter((x) => !neonTables.includes(x));
  console.log(`\nNEON: tables=${neonTables.length} | only-neon=${onlyNeon.length} | missing-vs-local=${missingNeon.length}`);
  if (onlyNeon.length) console.log("  only neon:", onlyNeon.slice(0, 10));
  if (missingNeon.length) console.log("  missing in neon:", missingNeon.slice(0, 10));
  // row counts for critical tables in Neon
  for (const t of critical) {
    try {
      const r = await np.query(`SELECT COUNT(*) n FROM "${t}"`);
      console.log(`  ${t}: neon=${r.rows[0].n} (local=${lc.get(t)} turso=${tc.get(t)})`);
    } catch { console.log(`  ${t}: neon count failed`); }
  }
  await np.end();
} catch (e) { console.log("NEON check failed:", String(e).slice(0, 100)); }
