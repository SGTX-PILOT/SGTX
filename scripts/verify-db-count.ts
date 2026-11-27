// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — DB COUNT VERIFIER (same counting rules as backup-db.sh)
// Usage: bun run scripts/verify-db-count.ts [path-to-db]
// ═══════════════════════════════════════════════════════════════════════════════
import { createClient } from '@libsql/client';

const dbPath = process.argv[2] ?? 'db/custom.db';
const c = createClient({ url: `file:${dbPath}` });
const t = await c.execute(
  "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_prisma_%'"
);
let rows = 0;
for (const r of t.rows) {
  try {
    rows += Number((await c.execute(`SELECT COUNT(*) AS n FROM "${r.name}"`)).rows[0].n);
  } catch {}
}
console.log(`TABLES: ${t.rows.length} | ROWS: ${rows}  (${dbPath})`);
c.close();
