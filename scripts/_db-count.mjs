import { createClient } from '@libsql/client';
const file = process.argv[2];
const db = createClient({ url: `file:${file}` });
const tables = await db.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name");
let total = 0; const stats = [];
for (const row of tables.rows) {
  const t = Object.values(row)[0];
  const c = await db.execute(`SELECT COUNT(*) as c FROM "${t}"`);
  const n = Number(Object.values(c.rows[0])[0]);
  total += n; if (n > 0) stats.push(`${t}:${n}`);
}
const integ = await db.execute("PRAGMA integrity_check");
console.log(`LOCAL tables=${tables.rows.length} rows=${total} integrity=${integ.rows.map(r=>Object.values(r)[0]).join('')}`);
