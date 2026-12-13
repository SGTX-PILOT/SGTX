// ═══════════════════════════════════════════════════════════════════════════════
// SGTX AIS Stream Vessel-Tracking Mini-Service
// ═══════════════════════════════════════════════════════════════════════════════
// Subscribes to aisstream.io (wss://stream.aisstream.io/v0/stream) for
// real-time AIS vessel positions and exposes the latest positions via an
// authenticated HTTP JSON endpoint on port 3010 (AIS_SERVICE_PORT env override).
//
// LIVE PROTOCOL (verified 2026-11-18 with the operator-provided API key):
//   1. Subscription schema (from aisstream.io docs + live probe):
//        { "APIKey": "…",
//          "BoundingBoxes": [[[lat,lng],[lat,lat]], …],   // REQUIRED
//          "FilterMessageTypes": ["PositionReport"] }
//      The field is `APIKey` (NOT "Apikey") and MMSI filters via
//      `FiltersShipMMSI` are UNRELIABLE (aisstream issue #23: accepted but
//      deliver zero messages). Region bounding boxes deliver a live firehose.
//   2. Message schema (verified live):
//        { "MessageType": "PositionReport",
//          "MetaData": { "MMSI", "MMSI_String", "ShipName", "latitude",
//                         "longitude", "time_utc" },
//          "Message":  { "PositionReport": { "UserID", "Sog", "Cog",
//                         "TrueHeading", … } } }
//   3. Architecture: subscribe to the SGTX DE↔EG trade-corridor boxes and
//      cache EVERY vessel we see — the SHIP portal gets a live radar of
//      real maritime traffic on the corridor the platform trades on.
//      The old per-MMSI subscription is kept as a "watched vessels" overlay
//      (POST /subscribe adds highlighted MMSIs).
//
// ENDPOINTS:
//   GET  /health                  — service status (no auth)
//   GET  /positions               — open corridor snapshot for the sandbox map
//                                    overlay (no auth; consumed server-side by
//                                    /api/sgtx/vessels → { vessels: [...] })
//   GET  /vessels                 — latest positions for all corridor vessels
//                                    (auth; `watched:true` marks subscribed MMSIs)
//   GET  /vessels/:mmsi           — latest position for one vessel (auth)
//   POST /subscribe               — add MMSIs to the watched set (auth)
//     body: { mmsis: string[] }
//   DELETE /vessels               — clear the watched set + cache (auth)
//
// AUTH:
//   Service-level shared-secret header `X-SGTX-AIS-Secret`. Only the SGTX
//   Next.js process holds the secret (env var SGTX_AIS_SHARED_SECRET on
//   both sides; dev default "dev-ais-secret"). Unauthenticated callers
//   receive 401. No wildcard CORS — the service is a private process
//   boundary.
//
// RECONNECTION:
//   The AIS Stream WebSocket drops periodically (free tier ~5 min idle).
//   The service reconnects with capped exponential backoff (1s → 30s) and
//   resubscribes with the corridor boxes. Positions older than STALE_MS
//   (default 15 min) are flagged stale in the response.
// ═══════════════════════════════════════════════════════════════════════════════

const PORT = Number(process.env.AIS_SERVICE_PORT || 3010);
const AIS_WS_URL = "wss://stream.aisstream.io/v0/stream";
const AIS_API_KEY = process.env.AIS_STREAM_API_KEY || "";
const SHARED_SECRET = process.env.SGTX_AIS_SHARED_SECRET || "dev-ais-secret";
const STALE_MS = Number(process.env.AIS_STALE_MS || 15 * 60 * 1000);
const MAX_CACHED = Number(process.env.AIS_MAX_CACHED || 2000);

// ── Corridor subscription boxes (SGTX DE↔EG trade corridor) ───────────────────
// Default boxes: North Sea/German Bight (Hamburg–Bremerhaven approaches, where
// SGTX demo export cargoes originate), Gibraltar/Alboran (Med entry), Central +
// Eastern Mediterranean, Suez Canal / Northern Red Sea (Egyptian customs side).
// Override via AIS_REGION_BOXES env (JSON array of [lat,lng] corner pairs).
const DEFAULT_REGION_BOXES: number[][][] = [
  [[53.0, 3.0], [58.5, 12.0]],   // North Sea / German Bight / Skagerrak
  [[35.0, -6.0], [38.5, 5.5]],   // Gibraltar / Alboran Sea
  [[31.0, 10.0], [37.5, 36.0]],  // Central + Eastern Mediterranean
  [[27.0, 32.0], [31.5, 34.8]],  // Suez Canal / Northern Red Sea
];
function regionBoxes(): number[][][] {
  const raw = process.env.AIS_REGION_BOXES;
  if (!raw) return DEFAULT_REGION_BOXES;
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length) return parsed as number[][][];
  } catch { /* fall back to defaults */ }
  return DEFAULT_REGION_BOXES;
}

// ── Position cache ────────────────────────────────────────────────────────────
interface VesselPosition {
  mmsi: string;
  name?: string;
  lat: number;
  lng: number;
  heading?: number;
  speed?: number;
  course?: number;
  timestamp: string;
}
const positions = new Map<string, VesselPosition>();
const watchedMmsis = new Set<string>();

// ── WebSocket subscription with reconnection ────────────────────────────────
let ws: WebSocket | null = null;
let connected = false;
let backoffMs = 1000;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let msgsReceived = 0;

function buildSubscriptionMessage(): Record<string, unknown> {
  return {
    APIKey: AIS_API_KEY,
    // region bounding boxes — the live corridor radar
    BoundingBoxes: regionBoxes(),
    FilterMessageTypes: ["PositionReport"],
  };
}

function subscribeNow(): void {
  try {
    ws = new WebSocket(AIS_WS_URL);
  } catch (err) {
    console.error("[ais-stream] WebSocket constructor failed:", err);
    scheduleReconnect();
    return;
  }

  ws.onopen = () => {
    connected = true;
    backoffMs = 1000; // reset backoff on success
    console.info(`[ais-stream] connected — subscribing to ${regionBoxes().length} corridor boxes`);
    ws?.send(JSON.stringify(buildSubscriptionMessage()));
  };

  ws.onmessage = (event: MessageEvent) => {
    msgsReceived++;
    try {
      const data = JSON.parse(String(event.data));
      if (data?.MessageType !== "PositionReport") return;
      // Verified live schema: MetaData carries the identity + position;
      // Message.PositionReport carries the dynamic report fields.
      const md = data.MetaData || {};
      const pr = (data.Message || {}).PositionReport || {};
      const mmsi = String(md.MMSI_String ?? md.MMSI ?? pr.UserID ?? "");
      if (!mmsi || !Number.isFinite(Number(md.latitude)) || !Number.isFinite(Number(md.longitude))) return;
      positions.set(mmsi, {
        mmsi,
        name: typeof md.ShipName === "string" ? md.ShipName.trim() : undefined,
        lat: Number(md.latitude),
        lng: Number(md.longitude),
        heading: Number.isFinite(Number(pr.TrueHeading)) && pr.TrueHeading !== 511 ? Number(pr.TrueHeading) : undefined, // 511 = "not available"
        speed: Number.isFinite(Number(pr.Sog)) ? Number(pr.Sog) : undefined,
        course: Number.isFinite(Number(pr.Cog)) && pr.Cog !== 360 ? Number(pr.Cog) : undefined,
        timestamp: new Date().toISOString(),
      });
      // Keep the cache bounded (evict the stalest entry)
      if (positions.size > MAX_CACHED) {
        let oldestKey: string | null = null;
        let oldestTs = Infinity;
        for (const [k, v] of positions) {
          const ts = Date.parse(v.timestamp);
          if (ts < oldestTs) { oldestTs = ts; oldestKey = k; }
        }
        if (oldestKey) positions.delete(oldestKey);
      }
    } catch {
      /* ignore malformed frames */
    }
  };

  ws.onerror = () => {
    connected = false;
  };

  ws.onclose = () => {
    connected = false;
    scheduleReconnect();
  };
}

function scheduleReconnect(): void {
  if (reconnectTimer) clearTimeout(reconnectTimer);
  reconnectTimer = setTimeout(() => {
    console.info(`[ais-stream] reconnecting (backoff ${backoffMs}ms)…`);
    subscribeNow();
    backoffMs = Math.min(backoffMs * 2, 30_000);
  }, backoffMs);
}

// ── HTTP server ──────────────────────────────────────────────────────────────
function authorized(req: any): boolean {
  // Bun.serve fetch handlers receive a standard `Request` — its `headers`
  // is a Headers instance, which requires .get().
  const provided = typeof req.headers?.get === "function"
    ? req.headers.get("x-sgtx-ais-secret")
    : req.headers?.["x-sgtx-ais-secret"];
  return provided === SHARED_SECRET;
}

function staleCheck(p: VesselPosition): boolean {
  return Date.now() - Date.parse(p.timestamp) > STALE_MS;
}

const server = Bun.serve({
  port: PORT,
  async fetch(req) {
    const url = new URL(req.url);

    // ── GET /health (no auth — liveness probe) ──────────────────────────
    if (req.method === "GET" && url.pathname === "/health") {
      return Response.json({
        ok: true,
        service: "sgtx-ais-stream",
        connected,
        watched: watchedMmsis.size,
        cached: positions.size,
        msgsReceived,
        corridorBoxes: regionBoxes().length,
        staleMs: STALE_MS,
        ts: new Date().toISOString(),
      });
    }

    // ── GET /positions — open corridor snapshot (no auth). Sandbox map ─
    //    overlay path: /api/sgtx/vessels probes this endpoint server-side
    //    (127.0.0.1:3010/positions) and normalizes the payload. The vessels
    //    array shape matches the app normalizer (speedKn|speed,
    //    headingDeg|heading|course, sourceTime|timestamp all accepted).
    if (req.method === "GET" && url.pathname === "/positions") {
      const limit = Math.min(Number(url.searchParams.get("limit") || 0) || 400, 2000);
      const rows = Array.from(positions.values())
        .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))
        .slice(0, limit)
        .map((p) => ({
          mmsi: p.mmsi,
          name: p.name ?? "",
          lat: p.lat,
          lng: p.lng,
          speedKn: p.speed ?? null,
          headingDeg: p.heading ?? p.course ?? null,
          sourceTime: p.timestamp,
          timestamp: p.timestamp,
          watched: watchedMmsis.has(p.mmsi),
          stale: staleCheck(p),
        }));
      return Response.json({ count: positions.size, connected, vessels: rows });
    }

    // ── auth gate for everything else ──────────────────────────────────
    if (!authorized(req)) {
      return Response.json({ error: "unauthorized" }, { status: 401 });
    }

    // ── GET /vessels — all corridor vessel positions ────────────────────
    if (req.method === "GET" && url.pathname === "/vessels") {
      const limit = Math.min(Number(url.searchParams.get("limit") || 0) || 400, 2000);
      const rows = Array.from(positions.values())
        .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))
        .slice(0, limit)
        .map((p) => ({ ...p, watched: watchedMmsis.has(p.mmsi), stale: staleCheck(p) }));
      return Response.json({ count: positions.size, returned: rows.length, connected, vessels: rows });
    }

    // ── GET /vessels/:mmsi — single vessel ──────────────────────────────
    const mmsiMatch = url.pathname.match(/^\/vessels\/(\d+)$/);
    if (req.method === "GET" && mmsiMatch) {
      const mmsi = mmsiMatch[1];
      const p = positions.get(mmsi);
      if (!p) return Response.json({ error: "not in current corridor feed", mmsi }, { status: 404 });
      return Response.json({ ...p, watched: watchedMmsis.has(mmsi), stale: staleCheck(p) });
    }

    // ── POST /subscribe — add MMSIs to the watched set ──────────────────
    if (req.method === "POST" && url.pathname === "/subscribe") {
      const body = await req.json().catch(() => null);
      const mmsis: unknown = (body as any)?.mmsis;
      if (!Array.isArray(mmsis) || !mmsis.every((m) => typeof m === "string" && /^\d{9}$/.test(m))) {
        return Response.json(
          { error: "mmsis must be an array of 9-digit MMSI strings" },
          { status: 400 },
        );
      }
      const before = watchedMmsis.size;
      for (const m of mmsis as string[]) watchedMmsis.add(m);
      return Response.json({
        ok: true,
        added: watchedMmsis.size - before,
        watched: watchedMmsis.size,
        note: "watched MMSIs are highlighted in GET /vessels; the live feed streams the corridor boxes",
      });
    }

    // ── DELETE /vessels — clear watched set + cache ──────────────────────
    if (req.method === "DELETE" && url.pathname === "/vessels") {
      watchedMmsis.clear();
      positions.clear();
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (ws) {
        try { ws.close(); } catch { /* already closed */ }
        ws = null;
        connected = false;
        backoffMs = 1000;
      }
      return Response.json({ ok: true, cleared: true });
    }

    return Response.json({ error: "not found" }, { status: 404 });
  },
});

console.info(`[ais-stream] mini-service listening on :${PORT}`);
console.info(`[ais-stream] AIS key loaded: ${AIS_API_KEY ? AIS_API_KEY.slice(0, 8) + "… (" + AIS_API_KEY.length + " chars)" : "MISSING — set AIS_STREAM_API_KEY"}`);

// Connect immediately — the corridor feed is always-on (not gated on
// someone POSTing MMSIs first). This closes the "idle dark asset" gap.
if (AIS_API_KEY) {
  subscribeNow();
} else {
  console.warn("[ais-stream] no AIS_STREAM_API_KEY — awaiting env restart; feed stays offline");
}

// Graceful shutdown
process.on("SIGINT", () => {
  if (ws) try { ws.close(); } catch {}
  server.stop();
  process.exit(0);
});
