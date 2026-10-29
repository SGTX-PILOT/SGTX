# SGTX TradeTrust Read-Only Verifier — Container Image
#
# Hosts the @trustvc/trustvc@2.15.4 SDK in an isolated Bun process.
# Read-only: imports no signer, no wallet, no registry mutation helper.
#
# Approved staging topology (see docs/RELEASE-GOVERNANCE.md §4):
#   - Run as a long-lived process (NOT serverless — the SDK has native-binary deps).
#   - Bind to 127.0.0.1 OR a private network; front with a TLS-terminating reverse proxy.
#   - No wildcard CORS — the service is a private process boundary.
#   - Shared-secret auth (X-SGTX-Verifier-Secret header, constant-time compared).
#
# Required env vars (provisioned by the operator, NOT baked into the image):
#   SGTX_TRADETRUST_VERIFIER_SHARED_SECRET  — shared with the SGTX app route
#   TRUSTVC_RPC_PROVIDER_URL                — operator-controlled Polygon RPC
#   TRUSTVC_EXPECTED_CHAIN_ID               — 137 (Polygon mainnet)
#   TRUSTVC_EXPECTED_TOKEN_REGISTRY         — 0x0961d9C2dA9a7105fDFC9DC4ec45951C024F88B0
#   TRUSTVC_TRUSTED_ISSUER_DIDS             — did:web:trustvc.github.io:did:1
#   SGTX_TRADETRUST_VERIFIER_PORT (optional, default 3005)
#   SGTX_TRADETRUST_VERIFIER_HOST (optional, default 127.0.0.1)
#
# Build:  docker build -t sgtx-tradetrust-verifier:rc1 -f mini-services/tradetrust-verifier/Dockerfile .
# Run:    docker run -d --rm -p 3005:3005 --env-file verifier.env sgtx-tradetrust-verifier:rc1

FROM oven/bun:1.3.14-slim AS base

WORKDIR /app

# Copy the mini-service source + the patches it depends on.
COPY mini-services/tradetrust-verifier/package.json mini-services/tradetrust-verifier/bun.lock ./mini-services/tradetrust-verifier/
COPY patches/ ./patches/

WORKDIR /app/mini-services/tradetrust-verifier

# Install deps (frozen lockfile). The patchedDependencies in package.json
# point at ../../patches/* which the COPY above placed correctly.
RUN bun install --frozen-lockfile

COPY mini-services/tradetrust-verifier/index.ts ./index.ts

# Non-root user for defence-in-depth.
RUN chown -R bun:bun /app
USER bun

# Healthcheck: the service exposes GET /health.
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD bun -e "fetch('http://127.0.0.1:'+ (process.env.SGTX_TRADETRUST_VERIFIER_PORT || '3005') +'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

EXPOSE 3005

# The service refuses to start without the required env vars (FATAL on boot),
# so missing config is loud-fail, not silent-degraded.
CMD ["bun", "index.ts"]
