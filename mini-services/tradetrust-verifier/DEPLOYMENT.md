# SGTX–TradeTrust Read-Only Verifier Mini-Service — Deployment Guide

## Overview

The `mini-services/tradetrust-verifier/` is an **isolated Bun HTTP
sidecar** that hosts the `@trustvc/trustvc@2.15.4` SDK and exposes a
single read-only `verifyDocument()` endpoint. It exists because the
SDK's transitive dependency tree (native-binary `@mattrglobal/node-bbs-
signatures` + legacy `jsonld@4` + `core-js@2`) cannot safely coexist
with the main SGTX Next.js bundle (Turbopack statically analyzes dynamic
`import()` calls and tries to bundle the native `.node` file, which
fails the build).

This document makes the deployment topology honest. A process listening
on `127.0.0.1:3005` on a developer's machine is **NOT** automatically
available on Vercel production. Each environment has its own deployment
path documented below.

## Hardening (post Final Acceptance Corrections §2)

The mini-service is hardened against unauthorized callers and attacker-
controlled RPC destinations:

- **No wildcard CORS.** The service is a private process boundary. No
  `Access-Control-Allow-Origin: *` header. Browsers cannot call it
  cross-origin. Cross-origin requests are blocked by the Same-Origin
  Policy.
- **Shared-secret authentication.** Both the mini-service and the SGTX
  route read the SAME secret from the env var
  `SGTX_TRADETRUST_VERIFIER_SHARED_SECRET`. The route sends it in the
  `X-SGTX-Verifier-Secret` header; the mini-service compares with a
  constant-time HMAC-self-verify check (timing-attack resistant).
  Unauthenticated callers receive `401 Unauthorized`.
- **Server-side RPC configuration.** The caller-supplied
  `rpcProviderUrl` field is IGNORED. The service reads
  `TRUSTVC_RPC_PROVIDER_URL` from the operator's env at startup. A
  malicious caller cannot direct the verifier at an attacker-controlled
  RPC endpoint.
- **Server-side chain + registry validation.** The mini-service cross-
  checks the document's declared `credentialStatus.tokenNetwork.chainId`
  and `credentialStatus.tokenRegistry` against the operator-configured
  `TRUSTVC_EXPECTED_CHAIN_ID` and `TRUSTVC_EXPECTED_TOKEN_REGISTRY`
  BEFORE invoking the SDK. If they don't match, the SDK is not invoked
  and the service returns `ok: false` with an explicit error.
- **Bounded request size (512 KB).**
- **30s timeout on the SDK call.**
- **Generic client errors** (no internal detail leak).
- **No signer / wallet / registry contract factory / mint / transfer /
  surrender / burn helper.** Only `verifyDocument` is imported from
  `@trustvc/trustvc`.

## Local Development

The mini-service runs alongside the SGTX Next.js dev server on the
developer's machine.

### Prerequisites

- Bun ≥ 1.1 installed on the dev machine
- The SGTX repo cloned locally
- `.env` file at the repo root with the following entries (see
  `.env.example` for the full template):

```
SGTX_TRADETRUST_MODE=READ_ONLY_POC
TRUSTVC_RPC_PROVIDER_URL=https://polygon-bor-rpc.publicnode.com
TRUSTVC_EXPECTED_CHAIN_ID=137
TRUSTVC_EXPECTED_TOKEN_REGISTRY=0x0961d9C2dA9a7105fDFC9DC4ec45951C024F88B0
TRUSTVC_TRUSTED_ISSUER_DIDS=did:web:trustvc.github.io:did:1
SGTX_TRADETRUST_VERIFIER_URL=http://127.0.0.1:3005
SGTX_TRADETRUST_VERIFIER_SHARED_SECRET=<openssl rand -hex 32>
```

### Start the mini-service

```bash
cd mini-services/tradetrust-verifier
bun install           # first time only
bun run dev           # auto-restarts on file changes
```

The service logs:

```
[sgtx-tradetrust-verifier] listening on http://127.0.0.1:3005
  (read-only TrustVC verifier, shared-secret auth, server-side RPC)
```

### Start the SGTX Next.js dev server (separate terminal)

```bash
cd /home/z/my-project   # repo root
bun run dev             # Next.js on port 3000
```

### Health check

```bash
curl http://127.0.0.1:3005/health
# → {"status":"ok","service":"sgtx-tradetrust-verifier",
#    "sdkVersion":"trustvc@2.15.4 (pinned, isolated)",
#    "readOnly":true,"authRequired":true,"serverSideRpc":true,
#    "timestamp":"..."}

curl http://localhost:3000/api/sgtx/tradetrust/verify
# → Public GET documentation (no auth required)
```

### Manual verification call

```bash
# 1. Get an access JWT (use the demo-login endpoint in dev)
TOKEN=$(curl -sS -X POST http://localhost:3000/api/v1/auth/demo-login \
  -H 'content-type: application/json' \
  -d '{"portal_id":"trader-buyer"}' | jq -r .session_token)

# 2. Submit a document for verification
curl -sS -X POST http://localhost:3000/api/sgtx/tradetrust/verify \
  -H "authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' \
  -d '{"ustn":"SGTX-EG-26-F3A-1","documentFormat":"W3C_VC","document":{...}}'
```

## Continuous Integration (CI)

The mini-service is **NOT** started in CI. CI runs only:

- `bun run lint` — ESLint
- `bunx tsc --noEmit` — TypeScript type-check
- `bun run test:ci` — Vitest unit + integration tests

The integration tests under `tests/integration/tradetrust-remediation.test.ts`
include a "prerequisites" block that gracefully skips the live-SDK
smoke test if the verifier is unreachable. CI therefore exercises
only the policy-level + auth-level tests; the live-SDK smoke test
is a dev-only check.

## Vercel Production (NOT automatic)

**Vercel serverless functions cannot run a separate Bun process.** The
mini-service pattern requires a long-running sidecar that Vercel's
serverless model doesn't support natively.

### Option A: External sidecar container (recommended for production)

Deploy the mini-service as a separate long-running container on
Render, Railway, Fly.io, AWS ECS, Google Cloud Run, or any container
host. Configure the container with the same env vars as local dev
(see above), but with production-strength values:

- A uniquely-generated `SGTX_TRADETRUST_VERIFIER_SHARED_SECRET` (NOT
  the dev default).
- A production RPC endpoint (Alchemy/Infura/QuickNode with API key,
  not the public `polygon-bor-rpc.publicnode.com` which is rate-
  limited).
- The same `TRUSTVC_EXPECTED_CHAIN_ID` and
  `TRUSTVC_EXPECTED_TOKEN_REGISTRY` configured for the production
  token-registry contract.
- **Bind address: `SGTX_TRADETRUST_VERIFIER_HOST=0.0.0.0`** so the
  service is reachable from outside the container's localhost network
  namespace. (The default `127.0.0.1` is correct for local dev but
  WRONG for a container — it would make the service unreachable from
  the SGTX app in a separate container.)
- **TLS termination at the reverse proxy.** The mini-service itself
  listens on plain HTTP. For external access, put it behind a TLS-
  terminating reverse proxy (Caddy, Nginx, Traefik, AWS ALB, Cloud
  Run's managed TLS). The proxy forwards HTTPS requests to the
  container's HTTP port. The shared-secret header is forwarded end-
  to-end (the header is already required by the mini-service; TLS
  protects the secret in transit).

  Minimal Caddy config (production):

  ```
  # /etc/caddy/Caddyfile
  verifier.example.com {
    reverse_proxy localhost:3005
    # Caddy auto-provisions Let's Encrypt TLS for verifier.example.com.
    # The shared-secret header is forwarded untouched by default.
  }
  ```

- **Network exposure restriction.** Do NOT publish the mini-service's
  port directly to the public internet. Use the container host's
  private network or a Docker Compose internal network. Only the
  reverse-proxy's HTTPS port (443) should be public; the mini-service
  HTTP port (3005) should be reachable only from the SGTX app and
  the reverse proxy.

Then set the following Vercel env vars on the SGTX Vercel project:

```
SGTX_TRADETRUST_VERIFIER_URL=https://your-verifier-container.example.com
SGTX_TRADETRUST_VERIFIER_SHARED_SECRET=<same secret as the container>
TRUSTVC_RPC_PROVIDER_URL=<production RPC URL>
TRUSTVC_EXPECTED_CHAIN_ID=137
TRUSTVC_EXPECTED_TOKEN_REGISTRY=0x0961d9C2dA9a7105fDFC9DC4ec45951C024F88B0
TRUSTVC_TRUSTED_ISSUER_DIDS=did:web:trustvc.github.io:did:1
SGTX_TRADETRUST_MODE=READ_ONLY_POC
```

### Option B: HTTP 503 until a sidecar is provisioned

If no sidecar is provisioned, the SGTX route's adapter preflight
(`/health` check) fails, and the route returns HTTP 503 with
`auditFailure: true` for any verification request. The route does
NOT silently fall back to a stub or claim VERIFIED. This is the
fail-closed behavior mandated by SGTX §2.

**Do NOT pretend that `127.0.0.1:3005` is available on Vercel.** It
isn't — Vercel serverless runs in a sandboxed container that cannot
bind to localhost ports on the user's machine.

## Docker

The included `Dockerfile` builds the main SGTX app. For a self-
contained deployment that includes the verifier, use Docker Compose
with two services:

```yaml
# docker-compose.yml (example — not included in repo by default)
services:
  sgtx-app:
    build: .
    ports: ["3000:3000"]
    environment:
      # Reach the verifier via the compose-network hostname `verifier`
      - SGTX_TRADETRUST_VERIFIER_URL=http://verifier:3005
      - SGTX_TRADETRUST_VERIFIER_SHARED_SECRET=${SHARED_SECRET}
      # ... other SGTX env vars
    depends_on:
      - verifier

  verifier:
    build:
      context: ./mini-services/tradetrust-verifier
    # No port published — only accessible within the compose network
    # (the `verifier` hostname is resolved by Docker's internal DNS).
    expose: ["3005"]  # internal only — NOT `ports: ["3005:3005"]`
    environment:
      # CRITICAL: bind to 0.0.0.0 inside the container so the SGTX app
      # container can reach it via the `verifier` hostname. The default
      # 127.0.0.1 would only bind to the container's own loopback and
      # make the service unreachable from sibling containers.
      - SGTX_TRADETRUST_VERIFIER_HOST=0.0.0.0
      - SGTX_TRADETRUST_VERIFIER_PORT=3005
      - SGTX_TRADETRUST_VERIFIER_SHARED_SECRET=${SHARED_SECRET}
      - TRUSTVC_RPC_PROVIDER_URL=https://polygon-bor-rpc.publicnode.com
      - TRUSTVC_EXPECTED_CHAIN_ID=137
      - TRUSTVC_EXPECTED_TOKEN_REGISTRY=0x0961d9C2dA9a7105fDFC9DC4ec45951C024F88B0
      - TRUSTVC_TRUSTED_ISSUER_DIDS=did:web:trustvc.github.io:did:1
```

**Key points:**

- The verifier container MUST set `SGTX_TRADETRUST_VERIFIER_HOST=0.0.0.0`.
  The default `127.0.0.1` is correct for local dev but WRONG for a
  container — it would make the service unreachable from sibling
  containers (the SGTX app cannot reach the verifier's localhost).
- The verifier's port is `expose`-d (internal-only), NOT `ports`-ed
  (which would publish to the host). The SGTX app reaches it via the
  compose-network hostname `verifier:3005`.
- For external access (e.g., a separately-hosted SGTX app reaching a
  separately-hosted verifier), put the verifier behind a TLS-
  terminating reverse proxy (see Option A above). Do NOT publish the
  HTTP port directly — the shared secret should be the ONLY thing
  protecting the service when the network boundary fails.
- A connectivity test (`H6`) is included in
  `tests/integration/tradetrust-remediation.test.ts` — it sets a custom
  `SGTX_TRADETRUST_VERIFIER_URL` and verifies the SGTX route's adapter
  reaches the verifier through that URL. Run it against a deployed
  verifier to confirm end-to-end connectivity.

## Verifying the Deployment

After deployment, verify the hardening by running the negative tests
in `tests/integration/tradetrust-remediation.test.ts` against the
deployed verifier:

```bash
SGTX_TRADETRUST_VERIFIER_URL=https://your-verifier.example.com \
SGTX_TRADETRUST_VERIFIER_SHARED_SECRET=<the real secret> \
bun run vitest run tests/integration/tradetrust-remediation.test.ts -t "mini-service hardening"
```

The hardening tests (H1–H5) verify:
- H1: No shared-secret → 401
- H2: Wrong shared-secret → 401
- H3: Caller-supplied bogus RPC URL ignored (server-side RPC used)
- H4: Document declaring wrong chain → server-side preflight rejects
- H5: Document declaring wrong registry → server-side preflight rejects
