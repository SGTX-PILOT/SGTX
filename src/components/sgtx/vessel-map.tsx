'use client'

/**
 * SGTX Vessel Tracking Map — premium dark Leaflet chart with LIVE AIS overlay.
 *
 * ── Data sources ────────────────────────────────────────────────────────────
 *  1. GET /api/sgtx/vessels (refetched every 20s) → { synthetic, live, liveAvailable }
 *  2. Real-time socket via connectAis() (ais-stream mini-service, gateway
 *     convention: io({ path: '/', query: { XTransformPort: '3010' } }))
 *  Vessels are deduped by MMSI — live AIS always wins over the synthetic track.
 *
 * ── SSR safety ──────────────────────────────────────────────────────────────
 *  Leaflet needs `window`. The default export mounts a skeleton on the server
 *  and swaps in the real map after the first client commit.
 *
 * AIS data is provisional corroboration only — the carrier remains the
 * authority (I-15).
 */

import 'leaflet/dist/leaflet.css'

import L from 'leaflet'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { MapContainer, Marker, Popup, TileLayer } from 'react-leaflet'
import { connectAis, type AisVessel } from '@/lib/ais/client'
import { cn } from '@/lib/utils'

/* ═══ Types ═════════════════════════════════════════════════════════════════ */

export interface VesselMapProps {
  initialVessels?: AisVessel[]
  height?: string
  showSyntheticTrack?: boolean
  className?: string
}

interface VesselsApiResponse {
  synthetic?: AisVessel[]
  live?: AisVessel[]
  liveAvailable?: boolean
}

/**
 * /api/sgtx/vessels wraps its payload as { ok, data } (src/lib/sgtx/api.ts `ok()`).
 * Unwrap defensively so both the wrapped and a bare shape work.
 *
 * Synthetic rows carry `vesselName` (DB column) while the map expects `name`
 * (AisVessel) — normalize so popups show "MSC FIONA", not just the MMSI.
 */
function parseVesselsPayload(json: unknown): VesselsApiResponse {
  if (typeof json !== 'object' || json === null) return {}
  const raw = json as VesselsApiResponse & { data?: VesselsApiResponse }
  const payload = raw.data ?? raw
  if (typeof payload !== 'object' || payload === null) return {}
  const normalize = (v: AisVessel & { vesselName?: string; sourceTime?: string | number; ingestedAt?: string }): AisVessel => ({
    ...v,
    name: v.name?.trim() ? v.name : v.vesselName,
    // Synthetic DB rows carry sourceTime/ingestedAt — map onto updatedAt so
    // recency sorting and the 30s pulse window work for the demo track.
    updatedAt: v.updatedAt ?? v.sourceTime ?? v.ingestedAt,
  })
  return {
    synthetic: Array.isArray(payload.synthetic) ? payload.synthetic.map(normalize) : undefined,
    live: Array.isArray(payload.live) ? payload.live.map(normalize) : undefined,
    liveAvailable: payload.liveAvailable,
  }
}

const MAX_MARKERS = 400
const PULSE_WINDOW_MS = 30_000
const LIVE_COLOR = '#c05a2e' // terracotta
const SYNTH_COLOR = '#6b8f85' // sovereign teal

/* ═══ Helpers ═══════════════════════════════════════════════════════════════ */

function mmsiKey(v: AisVessel): string {
  return String(v.mmsi)
}

function tsOf(v: AisVessel): number {
  if (typeof v.updatedAt === 'number') return v.updatedAt
  if (typeof v.updatedAt === 'string') {
    const t = Date.parse(v.updatedAt)
    return Number.isNaN(t) ? 0 : t
  }
  return 0
}

function isPlottable(v: AisVessel): boolean {
  return Number.isFinite(v.lat) && Number.isFinite(v.lng)
}

function timeAgo(ts: number): string {
  const s = Math.max(0, Math.round((Date.now() - ts) / 1000))
  if (s < 5) return 'just now'
  if (s < 60) return `${s}s ago`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ago`
  return `${Math.floor(m / 60)}h ago`
}

/* ═══ Self-contained chart CSS (scoped under .sgtx-vessel-map) ══════════════ */

const CHART_CSS = `
.sgtx-vessel-map .leaflet-container { background: #0a1110; font: inherit; }
.sgtx-vessel-marker { background: transparent; border: none; }
.sgtx-vessel-icon {
  position: relative; width: 22px; height: 22px;
  display: flex; align-items: center; justify-content: center;
}
.sgtx-vessel-icon svg { filter: drop-shadow(0 1px 3px rgba(0,0,0,.65)); transition: transform .5s linear; }
.sgtx-vessel-pulse {
  position: absolute; inset: 2px; border-radius: 9999px;
  background: var(--vp); opacity: .4;
  animation: sgtx-vessel-ping 1.8s cubic-bezier(0,0,.2,1) infinite;
}
@keyframes sgtx-vessel-ping {
  0% { transform: scale(.5); opacity: .55; }
  80%, 100% { transform: scale(2); opacity: 0; }
}
.sgtx-vessel-map .leaflet-popup-content-wrapper, .sgtx-vessel-map .leaflet-popup-tip {
  background: rgba(13, 22, 19, .94);
  color: #e8e4da;
  border: 1px solid rgba(107, 143, 133, .35);
  box-shadow: 0 14px 36px rgba(0, 0, 0, .55);
  backdrop-filter: blur(10px);
  border-radius: 12px;
}
.sgtx-vessel-map .leaflet-popup-content { margin: 10px 13px; line-height: 1.5; font-size: 12px; }
.sgtx-vessel-map .leaflet-container a.leaflet-popup-close-button { color: #93aaa1; }
.sgtx-vessel-map .leaflet-control-attribution {
  background: rgba(10, 16, 14, .72) !important;
  color: #75887f !important;
  font-size: 9px !important;
  backdrop-filter: blur(6px);
}
.sgtx-vessel-map .leaflet-control-attribution a { color: #8fa79e !important; }
.sgtx-vessel-map .leaflet-bar {
  border: none !important;
  border-radius: 10px;
  overflow: hidden;
  box-shadow: 0 6px 18px rgba(0, 0, 0, .5);
}
.sgtx-vessel-map .leaflet-bar a {
  background: rgba(16, 26, 22, .92) !important;
  color: #d9d4c7 !important;
  border-color: rgba(107, 143, 133, .28) !important;
}
.sgtx-vessel-map .leaflet-bar a:hover { background: rgba(37, 68, 65, .95) !important; }
`

/* ═══ Marker icon factory (cached per source + 10° heading bucket) ══════════ */

function shipSvg(color: string, rotationDeg: number): string {
  return (
    `<svg width="16" height="16" viewBox="0 0 24 24" style="transform: rotate(${rotationDeg}deg)" ` +
    `xmlns="http://www.w3.org/2000/svg">` +
    `<path d="M12 2.5 L16.3 15.8 L12 13.4 L7.7 15.8 Z" fill="${color}" ` +
    `stroke="rgba(255,255,255,.78)" stroke-width="1.2" stroke-linejoin="round"/></svg>`
  )
}

function vesselIcon(source: string | undefined, headingDeg: number | undefined, pulse: boolean, cache: Map<string, L.DivIcon>): L.DivIcon {
  const isLive = source === 'AIS_LIVE'
  const bucket = Math.round((((headingDeg ?? 0) % 360) + 360) % 360 / 10) * 10
  const key = `${isLive ? 'L' : 'S'}-${bucket}-${pulse ? 1 : 0}`
  const cached = cache.get(key)
  if (cached) return cached

  const color = isLive ? LIVE_COLOR : SYNTH_COLOR
  const icon = L.divIcon({
    className: 'sgtx-vessel-marker',
    html:
      `<div class="sgtx-vessel-icon" style="--vp:${color}">` +
      (pulse ? `<span class="sgtx-vessel-pulse"></span>` : '') +
      shipSvg(color, bucket) +
      `</div>`,
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    popupAnchor: [0, -12],
  })
  cache.set(key, icon)
  return icon
}

/* ═══ Popup content ═════════════════════════════════════════════════════════ */

function VesselPopup({ vessel }: { vessel: AisVessel }) {
  const isLive = vessel.source === 'AIS_LIVE'
  const ts = tsOf(vessel)
  return (
    <div className="min-w-[200px] space-y-1.5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-[13px] font-semibold text-[#f2efe8]">
            {vessel.name?.trim() || `MMSI ${vessel.mmsi}`}
          </div>
          <div className="text-[9.5px] font-medium uppercase tracking-[0.14em] text-[#8fa79e]">
            MMSI {String(vessel.mmsi)}
          </div>
        </div>
        <span
          className={cn(
            'rounded-full border px-2 py-0.5 text-[8.5px] font-bold uppercase tracking-[0.12em]',
            isLive
              ? 'border-[#c05a2e]/50 bg-[#c05a2e]/15 text-[#e08c5f]'
              : 'border-[#6b8f85]/50 bg-[#6b8f85]/15 text-[#9fc0b6]',
          )}
        >
          {isLive ? 'Live AIS' : 'Synthetic'}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 text-[11px] text-[#c9c4b6]">
        <span>
          Speed <span className="font-semibold text-[#e8e4da]">{(vessel.speedKn ?? 0).toFixed(1)} kn</span>
        </span>
        <span>
          Heading{' '}
          <span className="font-semibold text-[#e8e4da]">
            {vessel.headingDeg != null ? `${Math.round(vessel.headingDeg)}°` : '—'}
          </span>
        </span>
        <span className="col-span-2">
          Position{' '}
          <span className="font-mono font-semibold text-[#e8e4da]">
            {vessel.lat.toFixed(4)}, {vessel.lng.toFixed(4)}
          </span>
        </span>
        {vessel.destination ? (
          <span className="col-span-2">
            Destination <span className="font-semibold text-[#e8e4da]">{vessel.destination}</span>
          </span>
        ) : null}
      </div>
      {ts > 0 ? (
        <div className="text-[9.5px] uppercase tracking-wider text-[#75887f]">
          Updated {timeAgo(ts)}
        </div>
      ) : null}
    </div>
  )
}

/* ═══ Inner map (client-only — rendered after mount) ════════════════════════ */

function VesselMapInner({ initialVessels, height = '480px', showSyntheticTrack = true, className }: VesselMapProps) {
  const [syntheticList, setSyntheticList] = useState<AisVessel[]>(() => initialVessels ?? [])
  const [liveMap, setLiveMap] = useState<Map<string, AisVessel>>(() => new Map())
  const [socketConnected, setSocketConnected] = useState(false)
  const [apiLiveAvailable, setApiLiveAvailable] = useState<boolean | null>(null)
  const iconCache = useRef<Map<string, L.DivIcon>>(new Map())

  const mergeLive = (incoming: AisVessel[]) => {
    setLiveMap((prev) => {
      const next = new Map(prev)
      for (const v of incoming) {
        if (!isPlottable(v)) continue
        next.set(mmsiKey(v), { ...v, source: 'AIS_LIVE' })
      }
      return next
    })
  }

  /* Poll /api/sgtx/vessels every 20s (synthetic track + server-side liveness). */
  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        const res = await fetch('/api/sgtx/vessels', { cache: 'no-store' })
        if (!res.ok) return
        const data = parseVesselsPayload(await res.json())
        if (cancelled) return
        if (Array.isArray(data.synthetic)) setSyntheticList(data.synthetic)
        if (Array.isArray(data.live) && data.live.length > 0) mergeLive(data.live)
        if (typeof data.liveAvailable === 'boolean') setApiLiveAvailable(data.liveAvailable)
      } catch {
        /* API offline — live socket + initial vessels still work */
      }
    }
    void load()
    const timer = setInterval(load, 20_000)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [])

  /* Real-time AIS socket (gateway convention — see @/lib/ais/client). */
  useEffect(() => {
    const disconnect = connectAis(
      (vessels) => mergeLive(vessels),
      (status) => setSocketConnected(status.connected),
    )
    return disconnect
  }, [])

  /* Merge + dedupe (live wins over synthetic), cap the LIVE overlay at 400 —
   * the synthetic demo track (MSC FIONA) always stays visible even when the
   * live feed saturates the marker budget. */
  const now = Date.now()
  const merged = useMemo(() => {
    const byMmsi = new Map<string, AisVessel>()
    if (showSyntheticTrack) {
      for (const v of syntheticList) {
        if (!isPlottable(v)) continue
        byMmsi.set(mmsiKey(v), { ...v, source: v.source ?? 'SYNTHETIC' })
      }
    }
    for (const v of liveMap.values()) byMmsi.set(mmsiKey(v), v)
    const all = Array.from(byMmsi.values()).sort((a, b) => tsOf(b) - tsOf(a))
    const synthCount = Math.max(0, all.length - liveMap.size)
    const liveBudget = Math.max(0, MAX_MARKERS - synthCount)
    const synth = all.filter((v) => v.source !== 'AIS_LIVE')
    const live = all.filter((v) => v.source === 'AIS_LIVE').slice(0, liveBudget)
    return { all: [...synth, ...live], liveCount: liveMap.size, synthCount }
  }, [syntheticList, liveMap, showSyntheticTrack])

  const liveOffline = merged.liveCount === 0 && apiLiveAvailable !== true

  return (
    <div className={cn('sgtx-vessel-map relative isolate w-full', className)} style={{ height }}>
      <MapContainer
        center={[34, 20]}
        zoom={5}
        minZoom={3}
        maxZoom={12}
        scrollWheelZoom
        worldCopyJump
        style={{ height: '100%', width: '100%' }}
        className="h-full w-full overflow-hidden rounded-xl border border-border/60"
        attributionControl
      >
        <TileLayer
          url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'
          subdomains="abcd"
        />
        {merged.all.map((v) => (
          <Marker
            key={mmsiKey(v)}
            position={[v.lat, v.lng]}
            icon={vesselIcon(v.source, v.headingDeg, tsOf(v) > 0 && now - tsOf(v) < PULSE_WINDOW_MS, iconCache.current)}
          >
            <Popup>
              <VesselPopup vessel={v} />
            </Popup>
          </Marker>
        ))}
      </MapContainer>

      {/* ── Overlay: title, counts, legend (top-left) ── */}
      <div className="glass pointer-events-auto absolute left-3 top-3 z-[1000] w-[212px] rounded-xl p-3 shadow-[0_10px_30px_rgba(0,0,0,.45)]">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#d9d4c7]">
            Live AIS Traffic
          </span>
          {socketConnected ? (
            <span className="flex items-center gap-1.5 text-[9px] font-bold tracking-[0.22em] text-[#e08c5f]">
              <span className="relative flex size-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#c05a2e] opacity-60" />
                <span className="relative inline-flex size-2 rounded-full bg-[#c05a2e]" />
              </span>
              LIVE
            </span>
          ) : (
            <span className="text-[9px] font-bold tracking-[0.22em] text-[#75887f]">OFFLINE</span>
          )}
        </div>

        <div className="mt-2.5 grid grid-cols-2 gap-2">
          <div className="rounded-lg border border-[#c05a2e]/25 bg-[#c05a2e]/10 px-2 py-1.5">
            <div className="text-[16px] font-bold leading-none text-[#e08c5f] tabular-nums">
              {merged.liveCount}
            </div>
            <div className="mt-0.5 text-[8.5px] font-semibold uppercase tracking-[0.14em] text-[#9ab0a8]">
              Live vessels
            </div>
          </div>
          <div className="rounded-lg border border-[#6b8f85]/25 bg-[#6b8f85]/10 px-2 py-1.5">
            <div className="text-[16px] font-bold leading-none text-[#9fc0b6] tabular-nums">
              {merged.synthCount}
            </div>
            <div className="mt-0.5 text-[8.5px] font-semibold uppercase tracking-[0.14em] text-[#9ab0a8]">
              Synthetic
            </div>
          </div>
        </div>

        <div className="mt-2.5 space-y-1 border-t border-border/40 pt-2 text-[9.5px] text-[#9ab0a8]">
          <div className="flex items-center gap-1.5">
            <span className="size-2 flex-none rotate-45" style={{ background: LIVE_COLOR }} />
            Live AIS · aisstream.io
          </div>
          <div className="flex items-center gap-1.5">
            <span className="size-2 flex-none rotate-45" style={{ background: SYNTH_COLOR }} />
            Synthetic track (demo)
          </div>
        </div>
      </div>

      {/* ── Overlay: data-authority notice (top-right) ── */}
      <div className="glass pointer-events-auto absolute right-3 top-3 z-[1000] max-w-[250px] rounded-lg px-3 py-2 shadow-[0_10px_30px_rgba(0,0,0,.45)]">
        <p className="text-[9.5px] leading-relaxed text-[#9ab0a8]">
          AIS data is provisional corroboration only — carrier remains authority (I-15)
        </p>
      </div>

      {/* ── Overlay: live-offline chip (bottom-center) ── */}
      {liveOffline ? (
        <div className="pointer-events-auto absolute bottom-8 left-1/2 z-[1000] -translate-x-1/2 rounded-full border border-amber-500/40 bg-amber-500/15 px-3 py-1 text-[10px] font-semibold tracking-wide text-amber-300 shadow-[0_6px_20px_rgba(0,0,0,.4)] backdrop-blur-sm">
          Live feed offline — showing synthetic track
        </div>
      ) : null}

      <style>{CHART_CSS}</style>
    </div>
  )
}

/* ═══ Default export — SSR-safe mount gate ══════════════════════════════════ */

const emptySubscribe = () => () => {}

/** true only after hydration on the client (Leaflet requires `window`). */
function useIsClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  )
}

function VesselMap(props: VesselMapProps) {
  const mounted = useIsClient()
  const height = props.height ?? '480px'

  if (!mounted) {
    return (
      <div
        className={cn(
          'sgtx-vessel-map relative isolate w-full overflow-hidden rounded-xl border border-border/60 bg-[#0d1613]',
          props.className,
        )}
        style={{ height }}
        aria-label="Vessel tracking map loading"
      >
        <div className="absolute inset-0 animate-pulse bg-gradient-to-br from-[#16221e] via-[#0d1613] to-[#1a1411]" />
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-[10px] font-semibold uppercase tracking-[0.32em] text-[#5f7a70]">
            Loading chart…
          </span>
        </div>
      </div>
    )
  }

  return <VesselMapInner {...props} />
}

export default VesselMap
export { VesselMap }
