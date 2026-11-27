// SGTX — count tables:rows of a SQLite DB using the same rules as backup-db.sh
// Usage: bun scripts/count-db.cjs <path-to-db>
import { createClient } from '@libsql/client';
const dbPath = process.argv[2];
if (!dbPath) { console.error('usage: bun scripts/count-db.cjs <db>'); process.exit(1); }
const c = createClient({ url: 'file:' + dbPath });
const t = await c.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_prisma_%'");
let n = 0;
for (const r of t.rows) {
  try { n += Number((await c.execute('SELECT COUNT(*) AS n FROM "' + r.name + '"')).rows[0].n); } catch {}
}
console.log(t.rows.length + ':' + n);
c.close();
