# Vercel Migration Path — Bare-Metal + Caddy (prod domain go-live plan)

**Status (2026-11-17):** `sgtx.vercel.app` returns **HTTP 402 DEPLOYMENT_DISABLED** (billing suspension).
The platform code, build, and API are all production-ready — only the hosting plan is past due.
This document is the audit-recommended Option B migration path so go-live is not blocked on the invoice.

## Option A — Pay the Vercel invoice

1. Vercel dashboard → Billing → settle the outstanding balance.
2. The project auto-resumes: prod domain `sgtx.vercel.app` + all deployments return to 200.
3. No code changes needed. Fastest path (minutes).

## Option B — Migrate the prod domain to bare-metal + Caddy

The repo already ships a standalone-server path. Steps for a single Linux host:

### 1. Build the standalone server

```bash
bun run build            # emits .next/standalone/server.js
```

`package.json` already carries the start script:

```json
"start": "NODE_ENV=production bun .next/standalone/server.js 2>&1 | tee server.log"
```

### 2. Front it with Caddy (the sandbox gateway pattern the repo already uses)

```Caddyfile
sgtx.vercel.app {
    reverse_proxy 127.0.0.1:3000
}
```

- TLS: Caddy auto-provisions Let's Encrypt certs for the domain (needs DNS A/AAAA record pointing at the host).
- WebSockets: `reverse_proxy` passes them through natively (needed for the mini-services + Inngest real-time).

### 3. Run the side-car mini-services

```bash
cd mini-services/ais-stream        && bun run start &   # :3006 vessel tracking
cd mini-services/tradetrust-verifier && bun run start & # :3005 TrustVC verify
```

Under the single-port constraint, route them via the gateway query param
(`/api/...?XTransformPort=3006`) exactly as the sandbox does.

### 4. Systemd units (keep-alive)

```ini
# /etc/systemd/system/sgtx-web.service
[Unit]
Description=SGTX Next.js standalone
After=network.target

[Service]
WorkingDirectory=/opt/sgtx
ExecStart=/usr/bin/bun .next/standalone/server.js
Environment=NODE_ENV=production
Restart=always

[Install]
WantedBy=multi-user.target
```

### 5. Cut over DNS

1. Lower TTL on the `sgtx.vercel.app` record (or the custom apex domain) 24h ahead.
2. Point the A record at the bare-metal host.
3. Caddy serves TLS; the Vercel project can then be paused/archived.

## Why the migration is low-risk

- The app is a standard Next.js 16 App Router server — the standalone server is the same runtime Vercel runs.
- No Vercel-specific features are load-bearing: cron jobs run through Inngest (`/api/inngest` discovery + external Inngest Cloud), not Vercel Cron; storage is Turso/SQLite/Neon, not Vercel Blob; auth is JWT cookie + CSRF middleware, not Vercel Edge middleware.
- The pre-push git guard, demo-login gating (`SGTX_ENABLE_DEMO_LOGIN`), and `VERCEL_ENV` checks all degrade safely outside Vercel (`NODE_ENV=production` path already tested).

## Recommendation

**Pay the invoice first (Option A)** — it is the fastest unblock and the deployment pipeline is already proven.
Keep this document as the contingency plan if the account stays suspended.
