// ═════════════════════════════════════════════════════════════════════════════
// AIS snapshot maintenance — cron/Inngest-callable live-position refresh.
//
// Collects one AIS burst (wss://stream.aisstream.io, ~7s) and persists it as
// AIS_LIVE VesselPosition rows, then prunes AIS_LIVE rows older than 2h.
// The snapshot powers:
//   · the DB fallback path of GET /api/sgtx/vessels (latest-per-MMSI rows
//     ingested within the last 15 minutes), and
//   · the SHIP portal's corridor history.
//
// Triggers in production (Vercel):
//   · Vercel Cron sends an authenticated GET (see vercel.json crons).
//   · The Inngest scheduled function `ais/snapshot` (*/5 * * * *) served at
//     /api/sgtx/inngest calls refreshDbFromBurst() directly.
// In the sandbox nothing schedules it — the route is manually callable and
// harmless (the burst collector fails soft without AIS_STREAM_API_KEY).
// ═════════════════════════════════════════════════════════════════════════════

import { refreshDbFromBurst } from '@/lib/ais/burst'
import { ok } from '@/lib/sgtx/api'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/** GET /api/sgtx/maintenance/ais-snapshot — refresh AIS_LIVE positions. */
export async function GET() {
  const created = await refreshDbFromBurst()
  return ok({ created, at: new Date().toISOString() })
}
