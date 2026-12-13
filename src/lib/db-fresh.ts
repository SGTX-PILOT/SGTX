import { PrismaClient } from "@prisma/client";
import { PrismaLibSql } from "@prisma/adapter-libsql";
// ═══════════════════════════════════════════════════════════════════════════════
// (2026-12-06 (f) ROOT-CAUSE FIX) Connection resolution is now IMPORTED from
// src/lib/db.ts — the CERT-32 certified resolver. This file previously
// DUPLICATED it, and the copy had drifted: its bare-TURSO_AUTH_TOKEN branch
// ran BEFORE the file: check, so a Turso token in the dev environment
// (restore-env.sh merges TURSO_AUTH_TOKEN into .env as a REQUIRED_CRED)
// silently flipped this "fresh" client — and every route importing it
// (auth/onboarding flows, /api/v1/status probes) — to the PRODUCTION Turso
// database, violating the certified policy ("local dev must NEVER touch
// production data", src/lib/db.ts header). Observed live as Prisma 401s from
// the /api/v1/status freshDb probes (2026-12-06 15:28 UTC) AFTER db.ts had
// received its Priority-3 dev-isolation fix — the duplicated copy had not.
// One certified implementation; resolver drift is now impossible by
// construction. Regression-locked in tests/security/cert-32-fixes.test.ts.
//
// CERT-32 P0 FIX (historical): the hardcoded Turso JWT fallback was removed
// from both clients — see src/lib/db.ts for the full remediation note.
// ═══════════════════════════════════════════════════════════════════════════════
import { resolveDbConfig } from "./db";

function createFreshPrismaClient(): PrismaClient {
  const config = resolveDbConfig();
  // Prisma 7 with driverAdapters REQUIRES an adapter for every PrismaClient
  // instance. We use the PrismaLibSql adapter for both modes — for local
  // SQLite (dev), the @libsql/client supports `file:` URLs directly; for
  // Turso (prod), we pass the libsql:// URL + authToken.
  const adapter = new PrismaLibSql(
    config.mode === "turso"
      ? { url: config.url!, authToken: config.authToken! }
      : { url: config.url! },
  );
  return new PrismaClient({ adapter, log: ["error", "warn"] });
}

const globalForFresh = globalThis as unknown as {
  __sgtxFreshDb: PrismaClient | undefined;
};

let _freshDb: PrismaClient | null = null;

function getFreshDb(): PrismaClient {
  if (_freshDb) return _freshDb;
  if (process.env.NODE_ENV === "production") {
    if (!globalForFresh.__sgtxFreshDb) {
      globalForFresh.__sgtxFreshDb = createFreshPrismaClient();
    }
    _freshDb = globalForFresh.__sgtxFreshDb;
  } else {
    _freshDb = createFreshPrismaClient();
  }
  return _freshDb;
}

export const freshDb = new Proxy({} as PrismaClient, {
  get(_target, prop, receiver) {
    const client = getFreshDb();
    const value = Reflect.get(client, prop, receiver);
    return typeof value === "function" ? value.bind(client) : value;
  },
});
