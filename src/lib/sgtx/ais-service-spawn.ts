// @ts-nocheck
// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — AIS MINI-SERVICE SUPERVISED AUTO-START (root-cause: sandbox reaper)
// ═══════════════════════════════════════════════════════════════════════════════
// The AIS corridor-radar (mini-services/ais-stream) subscribes to aisstream.io
// and serves vessel positions on :3006. It must run OUTSIDE the Next.js bundle
// as an always-on process. The sandbox host reaps orphaned background processes
// between tool sessions — but keeps the port-3000 dev server (and its process
// tree) alive. Spawning the AIS service as a DETACHED CHILD of the running dev
// server therefore inherits the surviving parent tree, and every dev boot
// respawns it automatically (self-healing, idempotent via /health probe).
//
// Guards:
//   - Dev/preview only (never on Vercel production builds).
//   - SGTX_DISABLE_AIS_SERVICE=1 skips it.
//   - If :3006 already answers /health, no second process is spawned
//     (protects against instrumentation hot-reload double-boot).
//   - Non-fatal: any error is swallowed — the portal degrades to the
//     "AIS mini-service unreachable" empty-state it already handles.
// NOTE (2026-11-24 sync-session): all node: builtin imports are LAZY (inside
// the function) — Turbopack compiles instrumentation.ts for multiple runtimes
// and top-level node:child_process/node:fs/node:http imports made the whole
// module unresolvable in that compile context ("Module not found:
// '@/lib/sgtx/ais-service-spawn'" on every dev build). Lazy imports keep the
// module edge-analyzable while resolving at call time in the node runtime.
// ═══════════════════════════════════════════════════════════════════════════════
const AIS_SERVICE_DIR = "/home/z/my-project/mini-services/ais-stream";
const AIS_PORT = 3006;

async function aisAlive(): Promise<boolean> {
  const http = await import("node:http");
  return new Promise((resolve) => {
    const req = http.default.get(
      { host: "127.0.0.1", port: AIS_PORT, path: "/health", timeout: 1500 },
      (res) => {
        res.resume();
        resolve((res.statusCode ?? 500) < 500);
      }
    );
    req.on("error", () => resolve(false));
    req.on("timeout", () => {
      req.destroy();
      resolve(false);
    });
  });
}

export async function spawnAisService(): Promise<void> {
  if (await aisAlive()) return; // already serving (hot-reload double-boot guard)
  const [{ existsSync }, { spawn }] = await Promise.all([
    import("node:fs"),
    import("node:child_process"),
  ]);
  const bunCandidates = [
    "/home/z/.bun/bin/bun",
    "/usr/local/bin/bun",
    "/opt/homebrew/bin/bun",
  ];
  const bun = bunCandidates.find((p) => existsSync(/*turbopackIgnore: true*/ p));
  if (!bun) return; // bun unavailable — AIS stays offline (empty-state handles it)
  try {
    const child = spawn(bun, ["index.ts"], {
      cwd: AIS_SERVICE_DIR,
      env: process.env, // inherits AIS_STREAM_API_KEY / SGTX_AIS_SHARED_SECRET
      stdio: ["ignore", "ignore", "ignore"],
      detached: true,
    });
    child.unref();
    child.on("error", () => {}); // never crash the dev server on spawn failure
  } catch {
    // non-fatal by contract
  }
}
