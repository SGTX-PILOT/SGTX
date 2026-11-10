#!/usr/bin/env node
// SGTX — read-only Turso cloud DB state diagnostic.
// Usage: TURSO_AUTH_TOKEN=... node scripts/turso-check.mjs
// Non-destructive: executes SELECT queries only. Never writes.
import { createClient } from '@libsql/client';
const token = process.env.TURSO_AUTH_TOKEN;
const host = process.env.TURSO_HOST || 'sgtx-fortleem.aws-us-east-1.turso.io';
if (!token) { console.error('TURSO_AUTH_TOKEN env var required'); process.exit(2); }
const c = createClient({ url: `libsql://${host}`, authToken: token });
const q = async (sql) => { try { return (await c.execute(sql)).rows; } catch (e) { return [{ error: e.message }]; } };
console.log(`# Turso cloud DB state (read-only) — host: ${host}`);
console.log('total tables:', JSON.stringify(await q("SELECT COUNT(*) as n FROM sqlite_master WHERE type='table'")));
console.log('Tenant count:', JSON.stringify(await q("SELECT COUNT(*) as n FROM Tenant")));
console.log('USTN table present:', JSON.stringify(await q("SELECT name FROM sqlite_master WHERE type='table' AND name='UniversalShipmentTrackingNumber'")));
console.log('Trade table present:', JSON.stringify(await q("SELECT name FROM sqlite_master WHERE type='table' AND name='Trade'")));
