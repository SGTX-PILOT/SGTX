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
//
// (2026-12-13 PROD FIX) POSTGRES SUPPORT: this client unconditionally built
// a PrismaLibSql adapter, which CRASHES on Vercel (SGTX_DB_TARGET=postgres +
// NEON_DATABASE_URL): "The Driver Adapter @prisma/adapter-libsql, based on
// sqlite, is not compatible with the provider postgres specified in the
// Prisma schema" (500 on /api/v1/onboarding/start — reproduced live). The
// postgres branch now mirrors src/lib/db.ts exactly: pg adapter via the
// bundler-portable createRequire helper.
// ═══════════════════════════════════════════════════════════════════════════════
import { resolveDbConfig, getNodeRequire } from "./db";

function createFreshPrismaClient(): PrismaClient {
  const config = resolveDbConfig();

  // POSTGRES (Neon) — mirror of src/lib/db.ts: PrismaPg adapter with a
  // pool config the adapter owns (see the Bun instanceof note in db.ts).
  if (config.mode === "postgres") {
    const { PrismaPg } = getNodeRequire()("@prisma/adapter-pg") as typeof import("@prisma/adapter-pg");
    const adapter = new PrismaPg({
      connectionString: config.url!,
      ssl: { rejectUnauthorized: false },
      max: 5,
    });
    return new PrismaClient({ adapter, log: ["error", "warn"] });
  }

  // Prisma 7 with driverAdapters REQUIRES an adapter for every PrismaClient
  // instance. We use the PrismaLibSql adapter for both remaining modes — for
  // local SQLite (dev), the @libsql/client supports `file:` URLs directly; for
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
