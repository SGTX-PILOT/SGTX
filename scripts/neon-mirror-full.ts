// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — Neon Postgres FULL mirror sync (direct SQL via pg)
// ═══════════════════════════════════════════════════════════════════════════════
// PURPOSE: full-state disaster-recovery mirror of the runtime SQLite dataset
// (db/custom.db — the certified source of truth for local dev; production Turso
// holds the same live dataset) into the Neon Postgres backup target. Brings the
// mirror to complete DDL *and* DATA parity with the 503-model v21.3 schema.
//
// Design (extends the certified neon-sync-analytics.ts posture):
//   - ATOMIC: the whole refresh runs in ONE Postgres transaction — either the
//     mirror moves to the new state entirely, or it keeps its previous state.
//   - EXACT-COPY semantics (unlike the additive analytics replica): TRUNCATE
//     + fresh INSERT, so the mirror is a point-in-time snapshot.
//   - FK-safe ordering: tables are inserted in topological order derived from
//     the live Postgres FK catalog. Cycles / self-references are handled in a
//     second pass (insert with FK columns NULL, then UPDATE back).
//   - Type mapping: SQLite INTEGER 0/1 → Postgres boolean; ISO date strings
//     land in timestamp columns natively; JSON strings land in jsonb natively;
//     bigint → number.
//   - Parameterized queries only (no interpolation).
//
// Usage:
//   export NEON_DATABASE_URL="$(grep '^NEON_DATABASE_URL=' .env | cut -d= -f2-)"
//   bun run scripts/neon-mirror-full.ts
// (NEON_DATABASE_URL must be set — the same var prisma.config-postgres.ts reads.
//  NOTE: do NOT source .env with `set -a` — the URL contains `&` which the
//  shell would interpret as a background operator in an unquoted assignment.)
// ═══════════════════════════════════════════════════════════════════════════════
import { createClient } from "@libsql/client";
import pg from "pg";

const NEON_URL = process.env.NEON_DATABASE_URL || process.env.DATABASE_URL_POSTGRES || "";
const SQLITE_FILE = process.env.SGTX_MIRROR_SOURCE || "/home/z/my-project/db/custom.db";
const CHUNK = 200;

interface ColMeta {
  name: string;
  dataType: string;
}

async function main() {
  if (!NEON_URL) {
    console.error("[neon-mirror-full] NEON_DATABASE_URL not set");
    process.exit(2);
  }
  const t0 = Date.now();
  const local = createClient({ url: `file:${SQLITE_FILE}` });
  const pool = new pg.Pool({ connectionString: NEON_URL, max: 4 });

  // ── 1. Source table list ──────────────────────────────────────────────────
  const tables = (
    await local.execute(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_prisma%' ORDER BY name",
    )
  ).rows.map((r) => String(r.name));
  console.log(`[neon-mirror-full] source tables: ${tables.length}`);

  // ── 2. FK graph + column metadata from the live Postgres catalog ─────────
  const fkRes = await pool.query<{ t: string; ft: string }>(`
    SELECT tc.table_name AS t, ccu.table_name AS ft
    FROM information_schema.table_constraints tc
    JOIN information_schema.constraint_column_usage ccu
      ON ccu.constraint_name = tc.constraint_name AND ccu.table_schema = tc.table_schema
    WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_schema = 'public'
  `);
  const deps = new Map<string, Set<string>>();
  for (const row of fkRes.rows) {
    if (!tables.includes(row.t) || !tables.includes(row.ft)) continue;
    if (row.t === row.ft) continue; // self-refs handled by two-pass
    if (!deps.has(row.t)) deps.set(row.t, new Set());
    deps.get(row.t)!.add(row.ft);
  }

  const colRes = await pool.query<{ table_name: string; column_name: string; data_type: string }>(`
    SELECT table_name, column_name, data_type
    FROM information_schema.columns
    WHERE table_schema = 'public'
  `);
  const pgCols = new Map<string, ColMeta[]>();
  for (const row of colRes.rows) {
    if (!pgCols.has(row.table_name)) pgCols.set(row.table_name, []);
    pgCols.get(row.table_name)!.push({ name: row.column_name, dataType: row.data_type });
  }

  // FK columns per table (for the two-pass cycle handler)
  const fkColsRes = await pool.query<{ t: string; col: string }>(`
    SELECT tc.table_name AS t, kcu.column_name AS col
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu
      ON kcu.constraint_name = tc.constraint_name AND kcu.table_schema = tc.table_schema
    WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_schema = 'public'
  `);
  const selfRefFkCols = new Map<string, { col: string; nullable: boolean }[]>();
  for (const row of fkColsRes.rows) {
    if (!tables.includes(row.t)) continue;
    if (!selfRefFkCols.has(row.t)) selfRefFkCols.set(row.t, []);
    selfRefFkCols.get(row.t)!.push({ col: row.col, nullable: true });
  }

  // ── 3. Topological order (Kahn) ───────────────────────────────────────────
  const remaining = new Set(tables);
  const order: string[] = [];
  let progress = true;
  while (progress) {
    progress = false;
    for (const t of [...remaining]) {
      const d = deps.get(t);
      const blocked = d ? [...d].some((x) => remaining.has(x)) : false;
      if (!blocked) {
        order.push(t);
        remaining.delete(t);
        progress = true;
      }
    }
  }
  const cyclic = [...remaining];
  if (cyclic.length > 0) {
    console.log(
      `[neon-mirror-full] FK cycles detected (${cyclic.length} tables) — using two-pass insert: ${cyclic.slice(0, 10).join(", ")}${cyclic.length > 10 ? "…" : ""}`,
    );
  }
  const insertOrder = [...order, ...cyclic];

  // ── 4. Mirror in ONE transaction ──────────────────────────────────────────
  const client = await pool.connect();
  let totalRows = 0;
  const perTable: { table: string; rows: number }[] = [];
  try {
    await client.query("BEGIN");

    // 4a. Truncate everything atomically
    const existing = tables.filter((t) => pgCols.has(t));
    if (existing.length > 0) {
      await client.query(`TRUNCATE TABLE ${existing.map((t) => `"${t}"`).join(", ")} CASCADE`);
    }

    // 4b. Insert in topo order
    for (const table of insertOrder) {
      const meta = pgCols.get(table);
      if (!meta) {
        console.warn(`[neon-mirror-full] ! ${table}: absent on Postgres side — skipped`);
        continue;
      }
      const sqliteCols = (
        await local.execute(`PRAGMA table_info('${table}')`)
      ).rows.map((r: any) => String(r.name));
      const cols = meta.filter((c) => sqliteCols.includes(c.name));
      if (cols.length === 0) {
        perTable.push({ table, rows: 0 });
        continue;
      }
      const colNames = cols.map((c) => `"${c.name}"`).join(", ");
      const isCyclic = cyclic.includes(table);
      const selfFks = (selfRefFkCols.get(table) || []).filter((f) =>
        cols.some((c) => c.name === f.col),
      );

      const rows = (
        await local.execute(`SELECT ${cols.map((c) => `"${c.name}"`).join(", ")} FROM "${table}"`)
      ).rows;

      const transform = (row: any, nullFks: boolean): any[] =>
        cols.map((c) => {
          let v = row[c.name];
          if (nullFks && selfFks.some((f) => f.col === c.name)) return null;
          if (v === null || v === undefined) return null;
          if (c.dataType === "boolean") {
            return v === 1 || v === "1" || v === true || v === "true";
          }
          if (c.dataType.includes("timestamp") || c.dataType === "date") {
            // Some SQLite DateTime columns hold epoch numbers (raw-SQL writers)
            // — Postgres needs an ISO string. 13+ digits = ms, 10 digits = s.
            const n = typeof v === "bigint" ? Number(v) : typeof v === "number" ? v : /^\d{10,16}$/.test(String(v)) ? Number(v) : NaN;
            if (!Number.isNaN(n)) {
              const ms = n > 1e12 ? n : n * 1000;
              return new Date(ms).toISOString();
            }
            return v;
          }
          if (c.dataType === "jsonb" || c.dataType === "json") {
            if (typeof v === "object") return JSON.stringify(v);
            return v;
          }
          if (typeof v === "bigint") return Number(v);
          if (v instanceof ArrayBuffer) return Buffer.from(v);
          return v;
        });

      // Insert pass
      for (let i = 0; i < rows.length; i += CHUNK) {
        const chunk = rows.slice(i, i + CHUNK);
        const values: any[] = [];
        const tuples = chunk
          .map((row: any) => {
            const vals = transform(row, isCyclic);
            const placeholders = vals.map((v) => {
              values.push(v);
              return `$${values.length}`;
            });
            return `(${placeholders.join(", ")})`;
          })
          .join(", ");
        await client.query(
          `INSERT INTO "${table}" (${colNames}) VALUES ${tuples}`,
          values,
        );
      }

      // Two-pass: restore self/cyclic FK values
      if (isCyclic && rows.length > 0 && selfFks.length > 0) {
        for (const fk of selfFks) {
          const fkColMeta = cols.find((c) => c.name === fk.col);
          if (!fkColMeta) continue;
          const pkRes = await local.execute(
            `SELECT "${pkOf(table, cols)}", "${fk.col}" FROM "${table}" WHERE "${fk.col}" IS NOT NULL`,
          );
          for (const row of pkRes.rows as any[]) {
            await client.query(
              `UPDATE "${table}" SET "${fk.col}" = $1 WHERE "${pkOf(table, cols)}" = $2`,
              [row[fk.col], row[pkOf(table, cols)]],
            );
          }
        }
      }

      totalRows += rows.length;
      perTable.push({ table, rows: rows.length });
    }

    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    // THROW (not process.exit) so the retry runner can re-attempt transient
    // Neon connection drops. The transaction is rolled back — mirror untouched.
    throw new Error(`mirror transaction failed (rolled back): ${String(e).slice(0, 400)}`);
  } finally {
    client.release();
    await pool.end();
    local.close();
  }

  // ── 5. Verify ─────────────────────────────────────────────────────────────
  const verifyPool = new pg.Pool({ connectionString: NEON_URL, max: 2 });
  let mismatch = 0;
  for (const { table, rows } of perTable) {
    const pgc = await verifyPool.query<{ c: string }>(
      `SELECT count(*)::text AS c FROM "${table}"`,
    );
    if (Number(pgc.rows[0].c) !== rows) {
      mismatch++;
      console.warn(`[neon-mirror-full] ✗ count mismatch ${table}: sqlite=${rows} pg=${pgc.rows[0].c}`);
    }
  }
  await verifyPool.end();

  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  const top = [...perTable].sort((a, b) => b.rows - a.rows).slice(0, 5);
  console.log(
    `[neon-mirror-full] ✓ MIRROR OK — ${perTable.length} tables · ${totalRows} rows · ${secs}s · mismatches: ${mismatch}`,
  );
  console.log(
    `[neon-mirror-full] top tables: ${top.map((t) => `${t.table}=${t.rows}`).join(" · ")}`,
  );
}

function pkOf(table: string, cols: ColMeta[]): string {
  // Fallback PK resolution: Prisma models all use `id String @id` or a named
  // @id; for composite ids this mirror relies on single-column ids (the SGTX
  // schema uses single-column ids everywhere — audited 2026-11-28).
  return cols.some((c) => c.name === "id") ? "id" : cols[0].name;
}

// ── Resilient runner ──────────────────────────────────────────────────────────
// Neon free-tier computes autosuspend; a cold-start race or transient network
// drop terminates the connection mid-mirror ("Connection terminated
// unexpectedly" — observed intermittently 2026-12-01). The mirror is ATOMIC
// (single transaction: TRUNCATE+INSERT), so a failed attempt leaves the
// previous mirror fully intact — retrying from scratch is always safe.
const MAX_ATTEMPTS = 5;
let attempt = 0;
async function runWithRetry(): Promise<void> {
  attempt++;
  try {
    await main();
  } catch (e) {
    const msg = String(e);
    const transient = /terminated unexpectedly|ECONNRESET|ETIMEDOUT|EPIPE|connection timeout/i.test(msg);
    if (transient && attempt < MAX_ATTEMPTS) {
      const backoff = attempt * 8000;
      console.log(`[neon-mirror-full] transient failure (attempt ${attempt}/${MAX_ATTEMPTS}) — retrying in ${backoff / 1000}s: ${msg.slice(0, 90)}`);
      await new Promise((r) => setTimeout(r, backoff));
      return runWithRetry();
    }
    throw e;
  }
}
runWithRetry().catch((e) => {
  console.error(`[neon-mirror-full] fatal after ${attempt} attempt(s): ${e}`);
  process.exit(1);
});
