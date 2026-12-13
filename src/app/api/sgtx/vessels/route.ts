// ═════════════════════════════════════════════════════════════════════════════
// Vessel positions for the tracking map. Public synthetic demo data — no auth.
//   · SYNTHETIC: the scripted demo voyage track stored in the DB.
//   · AIS_LIVE: best-effort live AIS — provisional corroboration only, never
//     an authority (I-15). liveAvailable:false means "no live feed right now".
//
// LIVE FEED RESOLUTION ORDER (works in BOTH environments):
//   1. Sandbox mini-service — the always-on ais-stream WebSocket subscriber.
//      Probes 127.0.0.1:3010/positions first, then the deployed instance at
//      127.0.0.1:3006/vessels (X-SGTX-AIS-Secret shared-secret auth, see
//      mini-services/ais-stream/index.ts). Short 1.2s timeout — in production
//      both probes fail fast (connection refused) and we fall through.
//   2. Production burst path (Vercel — no mini-service): a short-lived
//      wss://stream.aisstream.io subscription collected inside this route
//      handler (src/lib/ais/burst.ts). A fresh cached burst (<45s) is reused;
//      otherwise a new 7s burst runs. This path adds up to ~7s of latency on
//      a cold cache — the front-end treats the live overlay as progressive.
//   3. DB fallback — if the burst yields nothing (no AIS_STREAM_API_KEY,
//      network egress blocked, …), serve the latest-per-MMSI AIS_LIVE rows
//      ingested within the last 15 minutes (written by the
//      /api/sgtx/maintenance/ais-snapshot cron or the Inngest ais/snapshot job).
//
// Worst-case request latency on the cold-burst path is ~9s (7s burst + socket
// connect + DB fallback query); every step fails soft.
// ═════════════════════════════════════════════════════════════════════════════

import { db } from '@/lib/db'
import { collectAisBurst, getCachedBurst, type BurstVessel } from '@/lib/ais/burst'
import { ok } from '@/lib/sgtx/api'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/** Common live-vessel shape returned to the tracking-map client. */
interface AisVessel {
  mmsi: string
  name: string
  lat: number
  lng: number
  speedKn: number | null
  headingDeg: number | null
  destination: string | null
  source: 'AIS_LIVE'
  updatedAt: string
}

/** Fetch a mini-service URL with the shared 1.2s timeout; null on any failure. */
async function fetchMiniService(url: string, withSecret: boolean): Promise<unknown[] | null> {
  try {
    const res = await fetch(url, {
      cache: 'no-store',
      signal: AbortSignal.timeout(1200),
      headers: withSecret
        ? { 'X-SGTX-AIS-Secret': process.env.SGTX_AIS_SHARED_SECRET || 'dev-ais-secret' }
        : undefined,
    })
    if (!res.ok) return null
    const json: unknown = await res.json().catch(() => null)
    if (typeof json !== 'object' || json === null) return null
    const vessels = (json as { vessels?: unknown }).vessels
    return Array.isArray(vessels) ? vessels : null
  } catch {
    return null
  }
}

/**
 * Normalize a mini-service vessel payload. Accepts both key spellings seen
 * across mini-service versions: speedKn|speed, headingDeg|heading|course,
 * sourceTime|timestamp.
 */
function miniServiceVessel(item: Record<string, unknown>): AisVessel | null {
  const mmsiRaw = item.mmsi
  if (typeof mmsiRaw !== 'string' && typeof mmsiRaw !== 'number') return null
  const lat = typeof item.lat === 'number' ? item.lat : NaN
  const lng = typeof item.lng === 'number' ? item.lng : NaN
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
  const speed =
    typeof item.speedKn === 'number'
      ? item.speedKn
      : typeof item.speed === 'number'
        ? item.speed
        : null
  const heading =
    typeof item.headingDeg === 'number'
      ? item.headingDeg
      : typeof item.heading === 'number'
        ? item.heading
        : typeof item.course === 'number'
          ? item.course
          : null
  const tsRaw = item.sourceTime ?? item.timestamp ?? item.updatedAt
  const updatedAt =
    typeof tsRaw === 'string' && Number.isFinite(Date.parse(tsRaw)) ? tsRaw : new Date().toISOString()
  return {
    mmsi: String(mmsiRaw),
    name: typeof item.name === 'string' ? item.name : '',
    lat,
    lng,
    speedKn: speed,
    headingDeg: heading,
    destination: typeof item.destination === 'string' ? item.destination : null,
    source: 'AIS_LIVE',
    updatedAt,
  }
}

function burstVesselToAis(v: BurstVessel): AisVessel {
  return {
    mmsi: v.mmsi,
    name: v.name,
    lat: v.lat,
    lng: v.lng,
    speedKn: v.speedKn,
    headingDeg: v.headingDeg,
    destination: v.destination ?? null,
    source: 'AIS_LIVE',
    updatedAt: v.sourceTime.toISOString(),
  }
}

/** GET /api/sgtx/vessels — synthetic track + best-effort live AIS overlay. */
export async function GET() {
  // 1. Synthetic scripted track (short, ordered oldest → newest). Fail soft —
  //    the demo map still renders the live overlay when the DB hiccups.
  let synthetic: unknown[] = []
  try {
    synthetic = await db.vesselPosition.findMany({
      where: { source: 'SYNTHETIC' },
      orderBy: { sourceTime: 'asc' },
    })
  } catch {
    synthetic = []
  }

  // 2. Live AIS overlay.
  let live: AisVessel[] = []
  let liveAvailable = false

  // 2a. Sandbox mini-service probes.
  const mini =
    (await fetchMiniService('http://127.0.0.1:3010/positions', false)) ??
    (await fetchMiniService('http://127.0.0.1:3006/vessels', true))
  if (mini && mini.length > 0) {
    live = mini
      .map((v) => miniServiceVessel(v as Record<string, unknown>))
      .filter((v): v is AisVessel => v !== null)
    liveAvailable = live.length > 0
  }

  // 2b. Production burst path (Vercel: no mini-service — both probes above
  //     fail with connection refused in ~1ms each).
  if (!liveAvailable) {
    const burst = getCachedBurst() ?? (await collectAisBurst(7000))
    live = burst.vessels.map(burstVesselToAis)
    liveAvailable = live.length > 0
  }

  // 2c. DB fallback — latest position per MMSI from the snapshot table
  //     (fed by the maintenance cron / Inngest job), max 15 minutes old.
  if (!liveAvailable) {
    try {
      const rows = await db.vesselPosition.findMany({
        where: { source: 'AIS_LIVE', ingestedAt: { gt: new Date(Date.now() - 15 * 60 * 1000) } },
        orderBy: { ingestedAt: 'desc' },
        take: 2000,
      })
      const latestPerMmsi = new Map<string, (typeof rows)[number]>()
      for (const row of rows) {
        if (!latestPerMmsi.has(row.mmsi)) latestPerMmsi.set(row.mmsi, row)
      }
      live = Array.from(latestPerMmsi.values()).map((row) => ({
        mmsi: row.mmsi,
        name: row.vesselName ?? '',
        lat: row.lat,
        lng: row.lng,
        speedKn: row.speedKn,
        headingDeg: row.headingDeg,
        destination: row.destination,
        source: 'AIS_LIVE' as const,
        updatedAt: row.sourceTime.toISOString(),
      }))
      liveAvailable = live.length > 0
    } catch {
      live = []
      liveAvailable = false
    }
  }

  return ok({ synthetic, live, liveAvailable })
}
