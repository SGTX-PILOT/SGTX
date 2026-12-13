// ═════════════════════════════════════════════════════════════════════════════
// SGTX — server-side AIS burst collector (production live-feed path)
// ═════════════════════════════════════════════════════════════════════════════
// The sandbox dev environment runs the ais-stream mini-service (an always-on
// WebSocket subscriber exposing cached positions over HTTP). On Vercel there
// is NO mini-service — serverless functions cannot hold long-lived sockets.
// This module gives the Next.js route handlers a self-contained fallback:
// open wss://stream.aisstream.io/v0/stream, subscribe to the SGTX trade-
// corridor bounding boxes, collect PositionReport frames for a few seconds
// (a "burst"), then close the socket and return the latest snapshot.
//
// Protocol (aisstream.io, VERIFIED live — matches mini-services/ais-stream):
//   subscribe: { APIKey, BoundingBoxes: [[[south,west],[north,east]], …],
//                FilterMessageTypes: ['PositionReport', 'ShipStaticData'] }
//   frames:    { MessageType: 'PositionReport',
//                MetaData: { MMSI, MMSI_String, ShipName, latitude, longitude,
//                            time_utc },
//                Message: { PositionReport: { UserID, Sog, Cog, TrueHeading, … } } }
//              ShipStaticData frames additionally carry
//                Message.ShipStaticData.Destination (voyage destination port).
//   (Both the MetaData.latitude/longitude and the PositionReport.Latitude/
//    Longitude spellings are accepted — the stream has used both.)
//
// Runtime constraints (Vercel node runtime / Next route handlers):
//   · Native global WebSocket (Node 22+/Bun). If `WebSocket` is undefined
//     (older Node), the collector degrades gracefully to an empty burst —
//     it NEVER throws.
//   · Hard cap of 12s per burst so a route handler stays well inside the
//     serverless budget; the default 7s burst keeps the worst-case vessels
//     request at roughly 7s + connect time (~9s with the DB fallback path).
// ═════════════════════════════════════════════════════════════════════════════

import type { Prisma } from '@prisma/client'

const AIS_WS_URL = 'wss://stream.aisstream.io/v0/stream'

/** SGTX DE↔EG trade-corridor boxes (south,west → north,east). */
const CORRIDOR_BOXES: number[][][] = [
  [[30, -6], [46, 36]],    // Mediterranean (Gibraltar → Levant)
  [[11, 32], [32, 44]],    // Red Sea / Suez / Gulf of Aden approaches
  [[48, -6], [62, 10]],    // North Sea / English Channel / German Bight
]

/** Default burst window (ms) — long enough for a dense corridor snapshot. */
export const DEFAULT_BURST_MS = 7_000
/** Absolute ceiling for any single burst (ms). */
const HARD_CAP_MS = 12_000
/** Cache freshness window (ms) — a cached burst younger than this is served
 *  to concurrent requests instead of opening a second socket. */
const DEFAULT_FRESH_MS = 45_000

export interface BurstVessel {
  mmsi: string
  name: string
  lat: number
  lng: number
  speedKn: number
  headingDeg: number
  destination?: string
  sourceTime: Date
}

export interface BurstResult {
  vessels: BurstVessel[]
  received: number
}

interface BurstCache {
  vessels: BurstVessel[]
  received: number
  at: number
}

// ── Module-level cache (survives dev HMR via globalThis, single per process) ──
interface BurstGlobals {
  __sgtxAisCache?: BurstCache
  __sgtxAisInFlight?: Promise<BurstResult> | null
}
const g = globalThis as typeof globalThis & BurstGlobals

export function isFresh(maxAgeMs: number = DEFAULT_FRESH_MS): boolean {
  const cache = g.__sgtxAisCache
  return !!cache && Date.now() - cache.at <= maxAgeMs
}

/** Latest cached burst if still fresh, else null. */
export function getCachedBurst(maxAgeMs: number = DEFAULT_FRESH_MS): BurstResult | null {
  const cache = g.__sgtxAisCache
  if (!cache || Date.now() - cache.at > maxAgeMs) return null
  return { vessels: cache.vessels, received: cache.received }
}

// ── Frame parsing ─────────────────────────────────────────────────────────────

function num(value: unknown): number | null {
  const n = typeof value === 'string' ? Number(value) : typeof value === 'number' ? value : NaN
  return Number.isFinite(n) ? n : null
}

function parseSourceTime(value: unknown): Date {
  if (typeof value === 'string') {
    const t = Date.parse(value)
    if (Number.isFinite(t)) return new Date(t)
  }
  return new Date()
}

interface ParsedFrame {
  mmsi: string
  name: string
  lat?: number
  lng?: number
  speedKn?: number
  headingDeg?: number
  destination?: string
  sourceTime: Date
}

/** Accepts PositionReport and ShipStaticData frames; returns null for
 *  anything unusable. Never throws. */
function parseAisFrame(raw: unknown): ParsedFrame | null {
  if (typeof raw !== 'object' || raw === null) return null
  const frame = raw as Record<string, unknown>
  const md = (frame.MetaData ?? {}) as Record<string, unknown>
  const message = (frame.Message ?? {}) as Record<string, unknown>
  const type = frame.MessageType

  const mmsi = String(md.MMSI_String ?? md.MMSI ?? '')
  if (!/^\d{6,9}$/.test(mmsi)) return null
  const name = typeof md.ShipName === 'string' ? md.ShipName.trim() : ''
  const sourceTime = parseSourceTime(md.time_utc)

  if (type === 'PositionReport') {
    const pr = (message.PositionReport ?? {}) as Record<string, unknown>
    // Position: MetaData carries it on the live stream; PositionReport
    // Latitude/Longitude is the alternate documented spelling.
    const lat = num(md.latitude) ?? num(pr.Latitude)
    const lng = num(md.longitude) ?? num(pr.Longitude)
    if (lat === null || lng === null) return null
    // 511 = "not available" for TrueHeading; 360 = n/a for Cog.
    const trueHeading = num(pr.TrueHeading)
    const cog = num(pr.Cog)
    const headingDeg =
      trueHeading !== null && trueHeading !== 511
        ? trueHeading
        : cog !== null && cog !== 360
          ? cog
          : 0
    return {
      mmsi,
      name,
      lat,
      lng,
      speedKn: num(pr.Sog) ?? 0,
      headingDeg,
      sourceTime,
    }
  }

  if (type === 'ShipStaticData') {
    const ssd = (message.ShipStaticData ?? {}) as Record<string, unknown>
    const destination =
      typeof ssd.Destination === 'string' && ssd.Destination.trim() ? ssd.Destination.trim() : undefined
    if (!destination) return null
    return { mmsi, name, destination, sourceTime }
  }

  return null
}

// ── Burst collection ──────────────────────────────────────────────────────────

/**
 * Run one AIS WebSocket burst. Raw implementation — callers go through
 * `collectAisBurst` (cache + concurrency guard).
 *
 * Resolves after `durationMs` (hard-capped at 12s), or earlier if the socket
 * closes. Never rejects.
 */
async function runBurst(durationMs: number): Promise<BurstResult> {
  const dur = Math.min(Math.max(durationMs, 1_000), HARD_CAP_MS)
  const apiKey = process.env.AIS_STREAM_API_KEY || ''

  // No key or no native WebSocket (old Node) → graceful empty burst.
  if (!apiKey || typeof WebSocket === 'undefined') {
    return { vessels: [], received: 0 }
  }

  return await new Promise<BurstResult>((resolve) => {
    const byMmsi = new Map<string, BurstVessel>()
    const destinations = new Map<string, string>()
    let received = 0
    let settled = false
    let ws: WebSocket | null = null

    const finish = () => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      try {
        ws?.close()
      } catch {
        /* already closed */
      }
      // Merge ShipStaticData destinations into the position snapshot.
      const vessels = Array.from(byMmsi.values())
      for (const v of vessels) {
        const dest = destinations.get(v.mmsi)
        if (dest) v.destination = dest
      }
      resolve({ vessels, received })
    }

    const timer = setTimeout(finish, dur)

    try {
      ws = new WebSocket(AIS_WS_URL)
      ws.onopen = () => {
        try {
          // VERIFIED aisstream.io protocol (same as mini-services/ais-stream,
          // live-probed 2026-11-18): top-level BoundingBoxes +
          // FilterMessageTypes. The earlier `{ APIs: [{ APIName: 'AISAPI', … }] }`
          // shape was NOT recognized by aisstream.io — the socket opened but
          // zero frames arrived (production live count stayed 0).
          ws?.send(
            JSON.stringify({
              APIKey: apiKey,
              BoundingBoxes: CORRIDOR_BOXES,
              FilterMessageTypes: ['PositionReport', 'ShipStaticData'],
            }),
          )
        } catch {
          /* send failure → the timer/close handler still resolves us */
        }
      }
      ws.onmessage = (event: MessageEvent) => {
        received++
        try {
          const parsed = parseAisFrame(JSON.parse(String(event.data)))
          if (!parsed) return
          if (parsed.destination) {
            destinations.set(parsed.mmsi, parsed.destination)
            const existing = byMmsi.get(parsed.mmsi)
            if (existing) existing.destination = parsed.destination
            return
          }
          if (parsed.lat === undefined || parsed.lng === undefined) return
          byMmsi.set(parsed.mmsi, {
            mmsi: parsed.mmsi,
            name: parsed.name,
            lat: parsed.lat,
            lng: parsed.lng,
            speedKn: parsed.speedKn ?? 0,
            headingDeg: parsed.headingDeg ?? 0,
            destination: destinations.get(parsed.mmsi),
            sourceTime: parsed.sourceTime,
          })
        } catch {
          /* ignore malformed frames */
        }
      }
      ws.onerror = () => {
        /* onclose follows; the timer is the backstop */
      }
      ws.onclose = () => finish()
    } catch {
      finish()
    }
  })
}

/**
 * Collect a burst of live AIS positions. Concurrent callers share the
 * in-flight burst instead of opening extra sockets; the result is cached
 * (see `getCachedBurst`). Never throws.
 */
export async function collectAisBurst(durationMs: number = DEFAULT_BURST_MS): Promise<BurstResult> {
  if (g.__sgtxAisInFlight) return g.__sgtxAisInFlight
  const run = runBurst(durationMs)
    .then((result) => {
      g.__sgtxAisCache = { vessels: result.vessels, received: result.received, at: Date.now() }
      return result
    })
    .catch(() => ({ vessels: [], received: 0 }) as BurstResult)
    .finally(() => {
      if (g.__sgtxAisInFlight === run) g.__sgtxAisInFlight = null
    })
  g.__sgtxAisInFlight = run
  return run
}

// ── DB persistence (cron / Inngest snapshot path) ─────────────────────────────

/**
 * Collect one burst and persist it as AIS_LIVE VesselPosition rows, then
 * prune AIS_LIVE rows older than 2 hours (keeps the snapshot table bounded).
 * Returns the number of rows created; never throws.
 */
export async function refreshDbFromBurst(): Promise<number> {
  let created = 0
  const { db } = await import('@/lib/db')

  try {
    const burst = await collectAisBurst(DEFAULT_BURST_MS)
    if (burst.vessels.length > 0) {
      const now = new Date()
      const rows: Prisma.VesselPositionCreateManyInput[] = burst.vessels.map((v) => ({
        mmsi: v.mmsi,
        vesselName: v.name || null,
        imo: null,
        lat: v.lat,
        lng: v.lng,
        speedKn: v.speedKn,
        headingDeg: v.headingDeg,
        destination: v.destination ?? null,
        source: 'AIS_LIVE',
        sourceTime: v.sourceTime,
        ingestedAt: now,
      }))
      const res = await db.vesselPosition.createMany({ data: rows })
      created = res.count
    }
  } catch {
    /* DB write failure must not break the caller — return what we have */
  }

  try {
    await db.vesselPosition.deleteMany({
      where: { source: 'AIS_LIVE', ingestedAt: { lt: new Date(Date.now() - 2 * 60 * 60 * 1000) } },
    })
  } catch {
    /* prune failure is non-fatal (next run retries) */
  }

  return created
}
