// SGTX AIS Stream Vessel Tracking — Live positions via AISStream.io WebSocket
// Replaces mock vessel-tracking data with real AIS data.
//
// ARCHITECTURE (CCL-003 v2 — 2026-11-02):
//   AISStream.io has NO public REST API. It is WebSocket-only
//   (wss://stream.aisstream.io/v0/stream). The previous REST client hit a
//   phantom endpoint (api.aisstream.io/v1/lastposition) that never returned
//   data — every getVesselPosition() call silently failed to null.
//
//   This module now runs a lazily-started singleton collector:
//     1. ONE persistent WebSocket connection authenticated with
//        AIS_STREAM_API_KEY (env, git-ignored, never in source)
//     2. Subscribes once to all MMSIs in the curated vessel DB
//        (public/downloads/sgtx-vessels.json — 88 vessels, IMO↔MMSI pairs)
//     3. Streams PositionReport / ShipStaticMessage into an in-memory live map
//     4. getVesselPosition(imoOrMmsi) reads the live map — O(1), and briefly
//        waits (~8s) for a first fix if the collector just connected
//     5. Auto-reconnects with capped exponential backoff (5s → 60s)
//
//   Callers (trackVesselWithAIS) overlay the live fix on the simulation
//   fallback — a missing key or unreachable stream degrades gracefully.

import fs from "fs";
import path from "path";
import { logger } from "@/lib/sgtx/logger";

const AIS_WS_URL = "wss://stream.aisstream.io/v0/stream";
const VESSEL_DB_PATH = "public/downloads/sgtx-vessels.json";

/** Max staleness for a cached position fix before it is considered stale (ms). */
const FIX_TTL_MS = 15 * 60 * 1000;
/** How long getVesselPosition waits for a first fix after connect (ms). */
const FIRST_FIX_WAIT_MS = 8_000;
/** Silence window that triggers a forced reconnect (ms). */
const SILENCE_RECONNECT_MS = 5 * 60 * 1000;

export interface VesselPosition {
  mmsi: number;
  imo: string;
  shipName: string;
  latitude: number;
  longitude: number;
  course: number;
  speed: number;
  heading: number;
  timestamp: string;
  shipType: string;
  destination: string;
  navStatus: string;
}

export interface VesselInArea {
  mmsi: number;
  imo: string;
  shipName: string;
  latitude: number;
  longitude: number;
  speed: number;
  course: number;
}

// ─── Curated vessel DB: IMO ↔ MMSI mapping ────────────────────────────────────

interface VesselDbEntry { imo: number; mmsi: number; name: string; shipType?: string }

let vesselDbLoaded = false;
const imoToMmsi = new Map<string, number>();
const mmsiToImo = new Map<number, string>();
const dbShipNames = new Map<number, string>();
const subscribedMmsis: string[] = [];

function loadVesselDb(): void {
  if (vesselDbLoaded) return;
  vesselDbLoaded = true;
  try {
    const file = path.join(/*turbopackIgnore: true*/ process.cwd(), VESSEL_DB_PATH);
    const raw = JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ file, "utf-8")) as { entries?: VesselDbEntry[] };
    for (const e of raw.entries ?? []) {
      if (!e?.mmsi || !e?.imo) continue;
      imoToMmsi.set(String(e.imo), e.mmsi);
      mmsiToImo.set(e.mmsi, String(e.imo));
      dbShipNames.set(e.mmsi, e.name);
      subscribedMmsis.push(String(e.mmsi));
    }
  } catch (e) {
    logger.warn("ais-vessel-tracking: vessel DB load failed", { error: String(e) });
  }
}

// ─── Live position store ──────────────────────────────────────────────────────

interface LiveFix extends VesselPosition { receivedAt: number }

// ─── Singleton collector (hot-reload safe) ────────────────────────────────────

type CollectorState = "idle" | "connecting" | "connected" | "backoff" | "disabled";

class AISCollector {
  private ws: WebSocket | null = null;
  private state: CollectorState = "idle";
  private backoffMs = 5_000;
  private lastMessageAt = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private silenceTimer: ReturnType<typeof setInterval> | null = null;
  readonly liveByMmsi = new Map<number, LiveFix>();

  get status(): CollectorState { return this.state; }

  start(): void {
    if (this.state === "connected" || this.state === "connecting") return;
    const key = process.env.AIS_STREAM_API_KEY;
    if (!key) { this.state = "disabled"; return; }
    loadVesselDb();
    if (subscribedMmsis.length === 0) { this.state = "disabled"; return; }
    this.connect(key);
  }

  private connect(key: string): void {
    this.state = "connecting";
    let ws: WebSocket;
    try {
      ws = new WebSocket(AIS_WS_URL);
    } catch (e) {
      logger.warn("ais-vessel-tracking: WS constructor failed", { error: String(e) });
      return this.scheduleReconnect();
    }
    this.ws = ws;

    // Hard timeout: if SubscriptionConfirmation never arrives, retry.
    const handshakeTimer = setTimeout(() => {
      if (this.state === "connecting") {
        try { ws.close(); } catch { /* noop */ }
      }
    }, 12_000);

    ws.onopen = () => {
      // AISStream subscription contract (verified live 2026-11-02):
      //   * ShipMMSIs requires capitalisation "MMSIs" AND FilterShipMMSI: true
      //   * A BoundingBoxes array is required even for MMSI-only filtering —
      //     a world box [[-90,-180],[90,180]] effectively means "all areas".
      //   Without these three together the server confirms the subscription
      //   but never delivers any message (silent no-op).
      ws.send(JSON.stringify({
        Apikey: key,
        BoundingBoxes: [[[-90, -180], [90, 180]]],
        FilterShipMMSI: true,
        ShipMMSIs: subscribedMmsis,
      }));
    };

    ws.onmessage = (ev: MessageEvent) => {
      this.lastMessageAt = Date.now();
      let d: any;
      try { d = JSON.parse(String(ev.data)); } catch { return; }
      const t = d?.MessageType as string | undefined;
      if (t === "SubscriptionConfirmation") {
        clearTimeout(handshakeTimer);
        this.state = "connected";
        this.backoffMs = 5_000; // reset backoff on healthy connect
        this.startSilenceWatch();
        logger.info("ais-vessel-tracking: subscribed to " + subscribedMmsis.length + " vessels");
        return;
      }
      if (!t) return;
      // AISStream wire format (verified live 2026-11-02):
      //   { MetaData: {MMSI, ShipName, latitude, longitude, time_utc},
      //     MessageType: "PositionReport",
      //     Message: { PositionReport: {...payload...} } }
      // The payload is nested under Message.<TypeName> — NOT top-level.
      const payload = d?.Message?.[t] ?? d?.[t];
      if (!payload) return;
      if (t.includes("PositionReport")) {
        this.onPosition(d, payload);
      } else if (t === "ShipStaticData" || t === "ShipStaticMessage" || t === "StaticDataReport") {
        this.onStatic(d, payload);
      }
    };

    ws.onerror = () => { /* handled by onclose */ };

    ws.onclose = () => {
      clearTimeout(handshakeTimer);
      this.stopSilenceWatch();
      this.ws = null;
      if (this.state !== "disabled") this.scheduleReconnect();
    };
  }

  private onPosition(d: any, p: any): void {
    if (!p) return;
    const mmsi = Number(d?.MetaData?.MMSI ?? p.UserID ?? 0);
    if (!mmsi) return;
    const meta = d.MetaData ?? {};
    const prev = this.liveByMmsi.get(mmsi);
    const fix: LiveFix = {
      mmsi,
      imo: mmsiToImo.get(mmsi) ?? String(meta.MMSI ?? mmsi),
      shipName: (meta.ShipName || "").trim() || prev?.shipName || dbShipNames.get(mmsi) || "Unknown",
      latitude: Number(p.Latitude),
      longitude: Number(p.Longitude),
      course: Number(p.Cog) || 0,
      speed: Number(p.Sog) || 0,
      heading: Number(p.TrueHeading) > 360 ? 0 : Number(p.TrueHeading) || 0,
      timestamp: meta.time_utc ? String(meta.time_utc) : new Date().toISOString(),
      shipType: prev?.shipType ?? "Cargo",
      destination: prev?.destination ?? "",
      navStatus: navStatusText(p.NavigationalStatus ?? -1),
      receivedAt: Date.now(),
    };
    this.liveByMmsi.set(mmsi, fix);
  }

  private onStatic(d: any, s: any): void {
    if (!s) return;
    const mmsi = Number(d?.MetaData?.MMSI ?? s.UserID ?? 0);
    if (!mmsi) return;
    const prev = this.liveByMmsi.get(mmsi);
    const meta = d.MetaData ?? {};
    this.liveByMmsi.set(mmsi, {
      mmsi,
      imo: mmsiToImo.get(mmsi) ?? String(mmsi),
      shipName: (String(s.Name ?? "")).trim() || (meta.ShipName || "").trim() || prev?.shipName || dbShipNames.get(mmsi) || "Unknown",
      latitude: prev?.latitude ?? Number(meta.latitude ?? 0),
      longitude: prev?.longitude ?? 0,
      course: prev?.course ?? 0,
      speed: prev?.speed ?? 0,
      heading: prev?.heading ?? 0,
      timestamp: prev?.timestamp ?? new Date().toISOString(),
      shipType: shipTypeText(s.ShipType ?? 0),
      destination: (String(s.Destination ?? "")).trim() || prev?.destination || "",
      navStatus: prev?.navStatus ?? "Under way",
      receivedAt: Date.now(),
    });
  }

  private startSilenceWatch(): void {
    this.stopSilenceWatch();
    this.silenceTimer = setInterval(() => {
      if (this.lastMessageAt && Date.now() - this.lastMessageAt > SILENCE_RECONNECT_MS) {
        logger.warn("ais-vessel-tracking: silent stream, forcing reconnect");
        try { this.ws?.close(); } catch { /* noop */ }
      }
    }, 60_000);
  }

  private stopSilenceWatch(): void {
    if (this.silenceTimer) { clearInterval(this.silenceTimer); this.silenceTimer = null; }
  }

  private scheduleReconnect(): void {
    if (this.state === "disabled") return;
    this.state = "backoff";
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      const key = process.env.AIS_STREAM_API_KEY;
      if (!key) { this.state = "disabled"; return; }
      this.connect(key);
    }, this.backoffMs);
    this.backoffMs = Math.min(this.backoffMs * 2, 60_000);
  }
}

function getCollector(): AISCollector {
  const g = globalThis as unknown as { __sgtxAisCollector?: AISCollector };
  if (!g.__sgtxAisCollector) g.__sgtxAisCollector = new AISCollector();
  return g.__sgtxAisCollector;
}

// ─── Public API ───────────────────────────────────────────────────────────────

/** Resolve an IMO (7-digit) or MMSI (9-digit) identifier to an MMSI. */
function resolveMmsi(imoOrMmsi: string): number {
  loadVesselDb();
  const raw = String(imoOrMmsi || "").trim();
  const byImo = imoToMmsi.get(raw);
  if (byImo) return byImo;
  const n = Number(raw);
  if (Number.isFinite(n) && n >= 200000000 && n <= 799999999) return n; // valid MID range
  return 0;
}

/**
 * Get the live position of a vessel by IMO or MMSI.
 * Returns null when the key is missing, the stream is unreachable, or the
 * vessel has not transmitted a fresh fix (callers fall back to simulation).
 */
export async function getVesselPosition(imoOrMmsi: string): Promise<VesselPosition | null> {
  if (!process.env.AIS_STREAM_API_KEY) return null;
  const collector = getCollector();
  collector.start();
  const mmsi = resolveMmsi(imoOrMmsi);
  if (!mmsi) return null;

  const fresh = (f?: LiveFix) => (f && Date.now() - f.receivedAt < FIX_TTL_MS ? f : undefined);

  // Fast path: cached fix
  const cached = fresh(collector.liveByMmsi.get(mmsi));
  if (cached) return cached;

  // Slow path: collector just connected — wait briefly for a first fix
  const deadline = Date.now() + FIRST_FIX_WAIT_MS;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 500));
    const f = fresh(collector.liveByMmsi.get(mmsi));
    if (f) return f;
  }
  return null;
}

/** Get all tracked vessels currently inside a geographic bounding box. */
export function getVesselsInArea(latMin: number, latMax: number, lonMin: number, lonMax: number): VesselInArea[] {
  const collector = getCollector();
  const out: VesselInArea[] = [];
  const now = Date.now();
  for (const f of collector.liveByMmsi.values()) {
    if (now - f.receivedAt > FIX_TTL_MS) continue;
    if (f.latitude >= latMin && f.latitude <= latMax && f.longitude >= lonMin && f.longitude <= lonMax) {
      out.push({
        mmsi: f.mmsi,
        imo: f.imo,
        shipName: f.shipName,
        latitude: f.latitude,
        longitude: f.longitude,
        speed: f.speed,
        course: f.course,
      });
    }
  }
  return out;
}

/** Collector health snapshot (for debug/diagnostics — no secrets). */
export function getAisCollectorStatus(): {
  state: string;
  trackedVessels: number;
  subscribed: number;
  configured: boolean;
} {
  loadVesselDb();
  const collector = getCollector();
  return {
    state: collector.status,
    trackedVessels: collector.liveByMmsi.size,
    subscribed: subscribedMmsis.length,
    configured: Boolean(process.env.AIS_STREAM_API_KEY),
  };
}

// ─── AIS code tables (ITU-R M.1371) ───────────────────────────────────────────

function navStatusText(code: number): string {
  const table: Record<number, string> = {
    0: "Under way using engine", 1: "At anchor", 2: "Not under command",
    3: "Restricted manoeuvrability", 4: "Constrained by draught", 5: "Moored",
    6: "Aground", 7: "Engaged in fishing", 8: "Under way sailing",
    15: "Undefined",
  };
  return table[code] ?? "Unknown";
}

function shipTypeText(code: number): string {
  if (code >= 80 && code <= 89) return "Tanker";
  if (code >= 70 && code <= 79) return "Cargo";
  if (code >= 60 && code <= 69) return "Passenger";
  if (code >= 50 && code <= 59) return "Special craft";
  if (code >= 40 && code <= 49) return "High-speed craft";
  if (code >= 30 && code <= 39) return "Fishing / special";
  if (code === 0) return "Unavailable";
  return "Other";
}

// ─── Port helpers (bbox over the live map) ────────────────────────────────────

const PORT_COORDS: Record<string, { lat: number; lon: number }> = {
  "EGALX": { lat: 31.2, lon: 29.87 },   // Alexandria
  "EGDAM": { lat: 31.42, lon: 31.7 },   // Damietta
  "EGPSD": { lat: 31.27, lon: 32.3 },   // Port Said
  "DEHAM": { lat: 53.55, lon: 9.93 },   // Hamburg
  "NLRTM": { lat: 51.95, lon: 4.13 },   // Rotterdam
  "ITGOA": { lat: 44.4, lon: 8.93 },    // Genoa
  "SAJED": { lat: 21.48, lon: 39.19 },  // Jeddah
  "AEJEA": { lat: 25.0, lon: 55.05 },   // Jebel Ali
  "CNSHA": { lat: 31.22, lon: 121.48 }, // Shanghai
  "USNYC": { lat: 40.7, lon: -74.0 },   // New York
  "JPTYO": { lat: 35.68, lon: 139.77 }, // Tokyo
  "SGSIN": { lat: 1.27, lon: 103.85 },  // Singapore
};

/** Get tracked vessels near a port by UN/LOCODE. */
export function getVesselsNearPortCode(portCode: string, radiusKm: number = 50): VesselInArea[] {
  const coords = PORT_COORDS[portCode.toUpperCase()];
  if (!coords) return [];
  const latDelta = radiusKm / 111;
  const lonDelta = radiusKm / (111 * Math.cos((coords.lat * Math.PI) / 180));
  return getVesselsInArea(coords.lat - latDelta, coords.lat + latDelta, coords.lon - lonDelta, coords.lon + lonDelta);
}
