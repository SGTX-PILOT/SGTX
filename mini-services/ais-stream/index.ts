// ═══════════════════════════════════════════════════════════════════════════════
// SGTX AIS Stream Vessel-Tracking Mini-Service
// ═══════════════════════════════════════════════════════════════════════════════
// Subscribes to aisstream.io (wss://stream.aisstream.io/v0/stream) for
// real-time AIS vessel positions and exposes the latest positions via an
// authenticated HTTP JSON endpoint on port 3006.
//
// WHY A MINI-SERVICE (per the audit rec-3 + SGTX mini-service mandate):
//   The AISService class exists in src/lib/sgtx/ais-stream/index.ts but had
//   NO consumer — the library was dead code. A WebSocket subscription
//   needs an always-on process with reconnection logic; embedding it in
//   the Next.js request lifecycle would tie vessel tracking to request
//   scoping. This mini-service holds the subscription open independently
//   and serves the latest snapshot to any SGTX API route or portal view.
//
// ENDPOINTS:
//   GET  /health                  — service status (no auth)
//   GET  /vessels                 — latest positions for all tracked MMSIs (auth)
//   GET  /vessels/:mmsi           — latest position for one vessel (auth)
//   POST /subscribe               — add MMSIs to the tracking set (auth)
//     body: { mmsis: string[] }
//   DELETE /vessels               — clear the tracked set + cache (auth)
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
//   resubscribes with the tracked MMSI set. Positions older than
//   STALE_MS (default 15 min) are flagged stale in the response.
// ═══════════════════════════════════════════════════════════════════════════════

const PORT = 3006;
const AIS_WS_URL = "wss://stream.aisstream.io/v0/stream";
const AIS_API_KEY = process.env.AIS_STREAM_API_KEY || "b64bab18c2aa9c1a943e4f9d55f22f194d2745fe";
const SHARED_SECRET = process.env.SGTX_AIS_SHARED_SECRET || "dev-ais-secret";
const STALE_MS = Number(process.env.AIS_STALE_MS || 15 * 60 * 1000);
const MAX_TRACKED = 500;

// ── Position cache ────────────────────────────────────────────────────────────
interface VesselPosition {
  mmsi: string;
  lat: number;
  lng: number;
  heading?: number;
  speed?: number;
  destination?: string;
  eta?: string;
  timestamp: string;
}
const positions = new Map<string, VesselPosition>();
const trackedMmsis = new Set<string>();

// ── WebSocket subscription with reconnection ────────────────────────────────
let ws: WebSocket | null = null;
let connected = false;
let backoffMs = 1000;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

function subscribeNow(): void {
  if (!trackedMmsis.size) return; // nothing to track yet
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
    console.info(`[ais-stream] connected — subscribing to ${trackedMmsis.size} MMSIs`);
    ws?.send(
      JSON.stringify({
        Apikey: AIS_API_KEY,
        ShipMmsis: Array.from(trackedMmsis),
        FilterMessageTypes: ["PositionReport"],
      }),
    );
  };

  ws.onmessage = (event: MessageEvent) => {
    try {
      const data = JSON.parse(String(event.data));
      if (data?.MessageType === "PositionReport") {
        const pos = data.PositionReport;
        const mmsi = String(data.ShipID || pos?.UserID || "");
        if (!mmsi) return;
        positions.set(mmsi, {
          mmsi,
          lat: Number(pos.Latitude),
          lng: Number(pos.Longitude),
          heading: pos.TrueHeading != null ? Number(pos.TrueHeading) : undefined,
          speed: pos.Sog != null ? Number(pos.Sog) : undefined,
          timestamp: new Date().toISOString(),
        });
        // Keep the cache bounded
        if (positions.size > MAX_TRACKED) {
          const oldest = [...positions.entries()].sort(
            (a, b) => Date.parse(a[1].timestamp) - Date.parse(b[1].timestamp),
          )[0];
          if (oldest) positions.delete(oldest[0]);
        }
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
  if (!trackedMmsis.size) return; // idle — nothing to reconnect to
  reconnectTimer = setTimeout(() => {
    console.info(`[ais-stream] reconnecting (backoff ${backoffMs}ms)…`);
    subscribeNow();
    backoffMs = Math.min(backoffMs * 2, 30_000);
  }, backoffMs);
}

// ── HTTP server ──────────────────────────────────────────────────────────────
function json(res: any, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(body));
}

function authorized(req: any): boolean {
  // Bun.serve fetch handlers receive a standard `Request` — its `headers`
  // is a Headers instance, which requires .get() (bracket indexing a plain
  // Node-http req.headers object returned undefined → 401 for every call).
  const provided = typeof req.headers?.get === "function"
    ? req.headers.get("x-sgtx-ais-secret")
    : req.headers?.["x-sgtx-ais-secret"];
  return provided === SHARED_SECRET;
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
        tracked: trackedMmsis.size,
        cached: positions.size,
        staleMs: STALE_MS,
        ts: new Date().toISOString(),
      });
    }

    // ── auth gate for everything else ──────────────────────────────────
    if (!authorized(req)) {
      return Response.json({ error: "unauthorized" }, { status: 401 });
    }

    // ── GET /vessels — all tracked positions ───────────────────────────
    if (req.method === "GET" && url.pathname === "/vessels") {
      const now = Date.now();
      const rows = Array.from(positions.values()).map((p) => ({
        ...p,
        stale: now - Date.parse(p.timestamp) > STALE_MS,
      }));
      return Response.json({ count: rows.length, connected, vessels: rows });
    }

    // ── GET /vessels/:mmsi — single vessel ──────────────────────────────
    const mmsiMatch = url.pathname.match(/^\/vessels\/(\d+)$/);
    if (req.method === "GET" && mmsiMatch) {
      const mmsi = mmsiMatch[1];
      const p = positions.get(mmsi);
      if (!p) return Response.json({ error: "not tracked", mmsi }, { status: 404 });
      return Response.json({ ...p, stale: Date.now() - Date.parse(p.timestamp) > STALE_MS });
    }

    // ── POST /subscribe — add MMSIs to the tracking set ─────────────────
    if (req.method === "POST" && url.pathname === "/subscribe") {
      const body = await req.json().catch(() => null);
      const mmsis: unknown = (body as any)?.mmsis;
      if (!Array.isArray(mmsis) || !mmsis.every((m) => typeof m === "string" && /^\d{9}$/.test(m))) {
        return Response.json(
          { error: "mmsis must be an array of 9-digit MMSI strings" },
          { status: 400 },
        );
      }
      const before = trackedMmsis.size;
      for (const m of mmsis as string[]) {
        if (trackedMmsis.size >= MAX_TRACKED && !trackedMmsis.has(m)) break;
        trackedMmsis.add(m);
      }
      const added = trackedMmsis.size - before;
      // (Re)subscribe when new MMSIs were added and we're not connected
      if (added > 0) {
        if (connected && ws) {
          ws.send(JSON.stringify({ Apikey: AIS_API_KEY, ShipMmsis: Array.from(trackedMmsis), FilterMessageTypes: ["PositionReport"] }));
        } else {
          if (reconnectTimer) clearTimeout(reconnectTimer);
          backoffMs = 1000;
          subscribeNow();
        }
      }
      return Response.json({ ok: true, added, tracked: trackedMmsis.size });
    }

    // ── DELETE /vessels — clear tracking ────────────────────────────────
    if (req.method === "DELETE" && url.pathname === "/vessels") {
      trackedMmsis.clear();
      positions.clear();
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (ws) {
        try { ws.close(); } catch { /* already closed */ }
        ws = null;
        connected = false;
      }
      return Response.json({ ok: true, cleared: true });
    }

    return Response.json({ error: "not found" }, { status: 404 });
  },
});

console.info(`[ais-stream] mini-service listening on :${PORT}`);
console.info(`[ais-stream] AIS key loaded: ${AIS_API_KEY.slice(0, 8)}… (${AIS_API_KEY.length} chars)`);
console.info(`[ais-stream] awaiting POST /subscribe to begin tracking (0 MMSIs tracked now)`);

// Graceful shutdown
process.on("SIGINT", () => {
  if (ws) try { ws.close(); } catch {}
  server.stop();
  process.exit(0);
});
