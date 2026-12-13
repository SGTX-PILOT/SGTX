// ═════════════════════════════════════════════════════════════════════════════
// Inngest v4 serve endpoint for the SGTX AIS snapshot pipeline.
//
//   GET  → Inngest registration/introspection payload (what the Inngest Cloud
//          UI / `inngest dev` probes to discover this app's functions).
//   POST → signed Inngest job executions (signature verified against the
//          signing key — INNGEST_SIGNING_KEY / INNGEST_SIGNKEY env var).
//   PUT  → Inngest Cloud sync (function registration handshake).
//
// Registered function:
//   ais/snapshot (cron */5 * * * *) — collects an AIS burst and persists
//   AIS_LIVE VesselPosition rows via refreshDbFromBurst() (see
//   src/lib/ais/burst.ts), keeping the DB fallback of
//   GET /api/sgtx/vessels fresh every 5 minutes.
//
// Registration in production: point the Inngest Cloud app at
//   https://<deployment>/api/sgtx/inngest
// (Inngest must be able to reach this URL unauthenticated — signature
// verification happens inside the SDK handler. NOTE: src/proxy.ts middleware
// currently JWT-gates /api/sgtx/* — this path must be added to PUBLIC_ROUTES
// for Inngest Cloud registration to succeed.)
//
// In the sandbox dev environment NOTHING calls this endpoint — it is harmless
// (a plain GET just returns the serve landing JSON).
// ═════════════════════════════════════════════════════════════════════════════

import { Inngest } from 'inngest'
import { serve } from 'inngest/next'

import { refreshDbFromBurst } from '@/lib/ais/burst'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const signingKey = process.env.INNGEST_SIGNING_KEY || process.env.INNGEST_SIGNKEY

const inngest = new Inngest({
  id: process.env.INNGEST_APP_ID || 'sgtx',
  // Standard Inngest env var is INNGEST_SIGNING_KEY; INNGEST_SIGNKEY is
  // accepted as an alias.
  signingKey,
  // Without a signing key the SDK's serve handler hard-fails in cloud mode
  // ("In cloud mode but no signing key found"). The sandbox has no key —
  // serve in dev mode there (plain GET then returns the landing payload).
  // Vercel production sets INNGEST_SIGNING_KEY → cloud mode + signatures.
  isDev: !signingKey && !process.env.VERCEL ? true : undefined,
})

/** Every 5 minutes: burst-collect AIS corridor positions → VesselPosition. */
const aisSnapshotJob = inngest.createFunction(
  {
    id: 'ais/snapshot',
    name: 'AIS corridor snapshot (burst → VesselPosition)',
    triggers: [{ cron: '*/5 * * * *' }],
  },
  async () => {
    const created = await refreshDbFromBurst()
    return { created }
  },
)

export const { GET, POST, PUT } = serve({
  client: inngest,
  functions: [aisSnapshotJob],
})
