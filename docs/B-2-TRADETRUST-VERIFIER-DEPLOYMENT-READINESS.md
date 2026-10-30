# B-2 — TradeTrust Verifier Deployment-Readiness Package

**STATUS: BLOCKED — pending operator infrastructure approval + staging verification.**

| Field | Value |
|---|---|
| Document ID | B-2 |
| Mandate | COO §5 (release-control + staging RC + verifier topology) |
| Source branch | `fix/p0-platform-key-ed25519` (commit `a8599c6`) |
| Verifier image | `sgtx-tradetrust-verifier:rc1` (built from `mini-services/tradetrust-verifier/Dockerfile`) |
| SDK | `@trustvc/trustvc@2.15.4` (pinned, isolated) |
| Operating mode | `SGTX_TRADETRUST_MODE=READ_ONLY_POC` (immutable for this package) |
| Companion document | `docs/B-2-STAGING-ACCEPTANCE-TEST-PLAN.md` |

> **Hold gate.** B-2 is **BLOCKED** until (a) the operator (COO/Release Coordinator) approves the staging infrastructure described in §1 and §8, and (b) every scenario in the companion Staging Acceptance Test Plan passes against the *actually deployed* verifier sidecar and the *actually deployed* SGTX app. No production claim of TradeTrust acceptance may be made while this header reads BLOCKED. Do not merge, do not promote, do not deploy to production.

---

## 1. Verifier sidecar deployment architecture

The TradeTrust verifier is an **isolated Bun HTTP mini-service** (`mini-services/tradetrust-verifier/index.ts`) that hosts the `@trustvc/trustvc@2.15.4` SDK and exposes a single read-only `verifyDocument()` endpoint. It exists as a sidecar because the SDK's transitive dependency tree (`@mattrglobal/node-bbs-signatures` native binary + legacy `jsonld@4` + `core-js@2`) cannot safely coexist with the Next.js/Turbopack bundle. The SGTX app never imports the SDK directly; it calls the sidecar over a private HTTP boundary.

### 1.1 Container topology

```
                ┌──────────────────────────────────────────────────────┐
                │              Staging cluster (single region)          │
                │                                                      │
                │  ┌────────────┐         ┌─────────────────────────┐  │
   443/HTTPS ──▶│  │  SGTX app  │  POST   │ TradeTrust verifier     │  │
                │  │ (Next.js)  │─────────▶│ sidecar (Bun + SDK)     │  │
                │  │ port 3000  │ /verify │  port 3005 (private)    │  │
                │  └────────────┘  +hdr    └───────────┬─────────────┘  │
                │         │                          │ HTTPS egress    │
                │         │                          ▼                 │
                │         │                ┌──────────────────┐        │
                │         │                │ Polygon RPC      │        │
                │         │                │ (chain 137)      │        │
                │         │                └──────────────────┘        │
                │         │                                            │
                │         │                ┌──────────────────┐        │
                │         │                │ DID / JSON-LD    │        │
                │         │                │ context resolvers│        │
                │         │                └──────────────────┘        │
                └─────────┴────────────────────────────────────────────┘
```

### 1.2 Networking

| Item | Value |
|---|---|
| Verifier listen address (container) | `SGTX_TRADETRUST_VERIFIER_HOST=0.0.0.0`, `SGTX_TRADETRUST_VERIFIER_PORT=3005` |
| Verifier exposure | **Internal only.** `expose: ["3005"]`, never `ports: ["3005:3005"]`. Reachable only from the SGTX app container and the reverse proxy. |
| SGTX app → verifier | `${SGTX_TRADETRUST_VERIFIER_URL}` (e.g. `http://verifier:3005` on compose network, or `https://sgtx-verifier.<staging-domain>` behind a TLS-terminating reverse proxy) |
| Public ingress to verifier | **None.** The only public ingress is the SGTX app on 443. |
| CORS | None. The service sets no `Access-Control-Allow-Origin` header; browser cross-origin calls are rejected by the Same-Origin Policy. |
| Transport between app and verifier | HTTP on the private network; HTTPS (TLS) when traversing any public network. See §8. |

### 1.3 Resource sizing (staging baseline)

| Resource | Request | Limit | Rationale |
|---|---|---|---|
| CPU | 250m | 1000m | SDK cold verification + JSON-LD expansion is CPU-bound; one concurrent verify easily spikes a core. |
| Memory | 384Mi | 768Mi | `@trustvc/trustvc` loads `jsonld`, `core-js`, and a small native binary; observed RSS ≈ 220 MiB idle, ≈ 320 MiB under load. |
| Replicas | 2 | 2 | HA minimum; the app preflights `/health` (3s timeout) before each call, so a down replica is routed around by the upstream balancer. |
| Max body size | 512 KiB | 512 KiB | Enforced in-process (`MAX_BODY_BYTES`); the SGTX route additionally caps at 256 KiB. |
| Concurrency | 8 in-flight | 8 | Bun's HTTP server is single-process; tune via horizontal replicas, not threads. |

### 1.4 Lifecycle

- **Startup:** service refuses to boot unless all required env vars (§2) are present. A missing config is **loud-fail**, not silent-degraded — the process exits with code 1 and logs `FATAL: ... env var is required. Refusing to start.`
- **Liveness/readiness:** see §9.
- **Failure restart:** `unhandledRejection` and `uncaughtException` are wired to `process.exit(1)` so the container supervisor (k8s Deployment / Fly.io restart policy / Docker `restart: unless-stopped`) restarts the process.
- **Vercel note:** Vercel serverless **cannot** host this sidecar. The SGTX Vercel project points at the external verifier via `SGTX_TRADETRUST_VERIFIER_URL`. If no sidecar is provisioned, the SGTX route's preflight fails and every verify returns HTTP 503 `auditFailure: true` — never VERIFIED. Do not pretend `127.0.0.1:3005` exists on Vercel.

---

## 2. Required environment variables and secret references

All values are provisioned by the operator **out-of-band** and injected at deploy time. No secret is ever baked into the image, committed to the repo, printed, or logged. The table uses `${VAR}` placeholders exclusively.

### 2.1 Verifier sidecar env vars

| Variable | Required | Example / placeholder | Notes |
|---|---|---|---|
| `SGTX_TRADETRUST_VERIFIER_SHARED_SECRET` | **yes** | `${SGTX_TRADETRUST_VERIFIER_SHARED_SECRET}` | Shared-secret auth (§3). Must be byte-identical to the value on the SGTX app side. Operator generates with `openssl rand -hex 32` (≥ 256 bits of entropy). Never logged, never returned in any response body. |
| `TRUSTVC_RPC_PROVIDER_URL` | **yes** | `${TRUSTVC_RPC_PROVIDER_URL}` | Polygon mainnet RPC (§4). Server-side only; caller-supplied URLs are ignored. |
| `TRUSTVC_EXPECTED_CHAIN_ID` | **yes** | `137` | Polygon mainnet (§5). |
| `TRUSTVC_EXPECTED_TOKEN_REGISTRY` | **yes** | `0x0961d9C2dA9a7105fDFC9DC4ec45951C024F88B0` | Canonical SGTX Token Registry (§6). Case-insensitive match; address-format validated. |
| `TRUSTVC_TRUSTED_ISSUER_DIDS` | **yes** | `did:web:trustvc.github.io:did:1` | Comma-separated trusted issuer DIDs (§7). Evaluated by the SGTX policy layer; included here so the sidecar's `/health` exposes the configured count for audit. |
| `SGTX_TRADETRUST_VERIFIER_PORT` | no | `3005` | Default `3005`. |
| `SGTX_TRADETRUST_VERIFIER_HOST` | no | `0.0.0.0` (container) / `127.0.0.1` (dev) | Default `127.0.0.1`. **Must be `0.0.0.0` in a container** or sibling containers cannot reach it. |
| `SGTX_TRADETRUST_MODE` | **yes** | `READ_ONLY_POC` | The mode is fixed to `READ_ONLY_POC` for this entire package. Any other value is a misconfiguration and must block promotion. |

### 2.2 SGTX app env vars (Vercel / app container)

| Variable | Required | Example / placeholder | Notes |
|---|---|---|---|
| `SGTX_TRADETRUST_VERIFIER_URL` | **yes** | `${SGTX_TRADETRUST_VERIFIER_URL}` | Where the app finds the verifier sidecar. `http://verifier:3005` on compose, or `https://sgtx-verifier.<staging-domain>` for an external sidecar. |
| `SGTX_TRADETRUST_VERIFIER_SHARED_SECRET` | **yes** | `${SGTX_TRADETRUST_VERIFIER_SHARED_SECRET}` | **Same value** as the verifier sidecar. Mismatch → 401 → UNRESOLVED. |
| `SGTX_TRADETRUST_MODE` | **yes** | `READ_ONLY_POC` | Read-only PoC enforcement (§12). |
| `TRUSTVC_EXPECTED_CHAIN_ID` | **yes** | `137` | App-side policy also enforces this (defence-in-depth). |
| `TRUSTVC_EXPECTED_TOKEN_REGISTRY` | **yes** | `0x0961d9C2dA9a7105fDFC9DC4ec45951C024F88B0` | App-side policy also enforces. |
| `TRUSTVC_TRUSTED_ISSUER_DIDS` | **yes** | `did:web:trustvc.github.io:did:1` | App-side policy also enforces. |

### 2.3 Secret provisioning procedure

1. Operator generates the secret locally: `openssl rand -hex 32`.
2. Operator stores it in the secret manager (Vercel env / Fly.io secrets / k8s Secret / Docker Compose `.env` with `chmod 600`).
3. Operator injects the **same value** into both the SGTX app env and the verifier sidecar env.
4. Operator records the rotation epoch in the audit log (§3.4). The value itself is never recorded.
5. The verifier refuses to boot without it; the SGTX adapter returns 401-aware UNRESOLVED if the app-side value is missing or mismatched.

---

## 3. Shared-secret authentication

### 3.1 Mechanism

- The SGTX app sends a header `X-SGTX-Verifier-Secret: ${SGTX_TRADETRUST_VERIFIER_SHARED_SECRET}` on every `POST /verify`.
- The verifier compares the supplied value against its own `SGTX_TRADETRUST_VERIFIER_SHARED_SECRET` using a **constant-time HMAC-self-verify** comparison (SHA-256 of both inputs, then HMAC-sign one and HMAC-verify against the other) — timing-attack resistant.
- On any mismatch (missing header, wrong length, wrong value), the verifier returns `401 Unauthorized` with a generic body `{"error":"Unauthorized."}`. No information about *why* auth failed is leaked.
- Authentication is checked **before** body parsing — an unauthenticated caller cannot cause the verifier to allocate a 512 KiB buffer or invoke the SDK.

### 3.2 Header handling rules

| Rule | Enforcement |
|---|---|
| Header name | `x-sgtx-verifier-secret` (case-insensitive per HTTP/1.1) |
| Header value | Exactly `${SGTX_TRADETRUST_VERIFIER_SHARED_SECRET}`, no quotes, no prefix |
| Never logged | The verifier never echoes the header in logs, responses, or error messages. |
| Never returned | No response body contains the secret or any substring of it. |
| TLS-protected in transit | When the app↔verifier path crosses any public network, TLS is mandatory (§8). |

### 3.3 Mismatch behaviour (fail-closed)

If the app-side and verifier-side secrets differ, the verifier returns 401. The SGTX adapter converts any 401 into:

```
ok: false
errors: ["TrustVC verifier rejected the shared-secret auth header.
          Check that SGTX_TRADETRUST_VERIFIER_SHARED_SECRET is set identically
          on the SGTX route and the verifier mini-service.
          Verification was not attempted — outcome must be UNRESOLVED."]
```

The route's runner then sets `outcome = UNRESOLVED`. **A 401 never produces VERIFIED.** This is exercised by Staging Scenario S3.

### 3.4 Rotation procedure

1. Operator generates a new secret: `openssl rand -hex 32`.
2. Operator stages the new value into **both** the verifier and the SGTX app env (in that order: verifier first, so the new value is accepted once the app rotates).
3. Operator triggers a rolling restart of the verifier replicas (env vars are read at boot).
4. Operator triggers a redeploy / env reload of the SGTX app so it picks up the new value.
5. Operator re-runs Staging Scenarios S1 and S3 to confirm (a) the valid pair still works and (b) the *previous* secret now 401s.
6. Operator records the rotation epoch (timestamp, operator identity, "shared secret rotated — value not recorded") in the audit log.
7. Old secret value is destroyed (removed from any local clipboard, scratch file, or terminal scrollback).

> Rotation window: between step 3 and step 4, the app still holds the *old* secret and the verifier accepts *both* during a rolling restart because each verifier replica boots with the new value but other replicas may still hold the old. To eliminate the window, rotate with a blue/green verifier deployment where the new verifier is reachable at a new URL, switch the app's `SGTX_TRADETRUST_VERIFIER_URL`, then tear down the old verifier.

---

## 4. Server-side RPC configuration

- The verifier reads `TRUSTVC_RPC_PROVIDER_URL` from its own env at startup. **The caller cannot override it.** The SGTX adapter still sends a `rpcProviderUrl` field in the request body for backward compatibility, but the verifier **ignores it** and uses the server-side value exclusively. This prevents a malicious or compromised caller from directing the verifier at an attacker-controlled RPC endpoint.
- The configured URL is echoed back in every verification response inside the `rpc` block:

  ```json
  "rpc": {
    "providerUrl": "${TRUSTVC_RPC_PROVIDER_URL}",
    "expectedChainId": 137,
    "expectedTokenRegistry": "0x0961d9C2dA9a7105fDFC9DC4ec45951C024F88B0"
  }
  ```

  This lets the SGTX policy layer confirm *after the fact* that the call used the expected chain and registry (defence-in-depth on top of the §5/§6 preflight).
- **Recommended staging RPC:** a paid endpoint with an API key (Alchemy / Infura / QuickNode) for rate-limit headroom. The public `polygon-bor-rpc.publicnode.com` is acceptable for dev but rate-limited and must not be used for staging acceptance.
- The API key portion of the RPC URL is itself a secret: it is stored in `TRUSTVC_RPC_PROVIDER_URL` as a query string (`?apikey=...`) and is **never logged** in full. The verifier's `/health` does not echo the URL. The response `rpc.providerUrl` echoes the configured URL verbatim — operators should ensure the staging RPC URL does not contain a sensitive API key that should not be returned to the caller; if it does, front the RPC with a proxy that injects the key and expose the proxy URL (without key) to the verifier. **Action item for the operator before B-2 unblock:** confirm the staging RPC URL is safe to echo or refactor to inject the key at a private proxy.
- The verifier invokes the SDK with `{ rpcProviderUrl: RPC_PROVIDER_URL }` — read-only `eth_call`s against the Token Registry and DID resolution. **No `eth_sendTransaction`, no wallet, no signer** is ever constructed.

---

## 5. Chain ID validation

### 5.1 Expected value

- `TRUSTVC_EXPECTED_CHAIN_ID = 137` (Polygon mainnet).
- Any other chain ID (e.g. 80001 Mumbai testnet, 1 Ethereum mainnet) is **rejected**.

### 5.2 Validation logic (verifier side, pre-SDK)

The verifier reads `document.credentialStatus.tokenNetwork.chainId` and refuses to invoke the SDK if it does not match:

```
declaredChain = Number(document.credentialStatus.tokenNetwork.chainId)
if (!Number.isSafeInteger(declaredChain) || declaredChain !== 137) → reject
```

- The rejection returns `ok: false`, `errors: ["Server-side chain/registry validation failed: Document declares chain <X>; expected 137. The SDK was not invoked."]`, and `checks: []`. The SDK is **never invoked** for a wrong-chain document.
- If `credentialStatus` is an array, the verifier selects the entry whose `type === "TransferableRecords"` and validates that one.

### 5.3 Validation logic (policy side, post-SDK)

The SGTX policy (`src/lib/sgtx/tradetrust/policy.ts`) independently re-derives the declared chain ID from the fragment set and rejects if it differs from `TRUSTVC_EXPECTED_CHAIN_ID`. This is the second layer of defence: even if a future SDK change were to swallow the verifier's preflight, the policy still rejects.

### 5.4 Wrong-chain handling at the route layer

| Source of wrong chain | Behaviour |
|---|---|
| Document declares chain ≠ 137 | Verifier preflight rejects (SDK not invoked). Policy also rejects. Route returns 422 REJECTED. |
| RPC endpoint actually serves a different chain (misconfigured `TRUSTVC_RPC_PROVIDER_URL`) | SDK fragments report mismatched network → policy rejects → UNRESOLVED or REJECTED per fragment status. Never VERIFIED. |
| Caller tries to pass `rpcProviderUrl` in the body | Ignored. No effect. |

Staging Scenario S4 exercises the wrong-chain case.

---

## 6. Token Registry validation

### 6.1 Expected value

- `TRUSTVC_EXPECTED_TOKEN_REGISTRY = 0x0961d9C2dA9a7105fDFC9DC4ec45951C024F88B0` (Polygon mainnet).
- Comparison is **case-insensitive** (checksummed vs lowercase) but the address must be a valid 20-byte hex (`^0x[0-9a-fA-F]{40}$`).

### 6.2 Validation logic (verifier side, pre-SDK)

```
if (!ADDRESS_PATTERN.test(status.tokenRegistry)) → reject ("not a 0x-prefixed 20-byte address")
if (status.tokenRegistry.toLowerCase() !== EXPECTED_TOKEN_REGISTRY.toLowerCase()) → reject
```

- As with chain ID, the SDK is **not invoked** on a wrong-registry document. The verifier returns `ok: false` with `errors: ["Server-side chain/registry validation failed: Document declares registry <X>; expected 0x0961...88B0. The SDK was not invoked."]`.
- The registry address is the **canonical SGTX Token Registry**. Any document claiming a different registry is, by definition, not an SGTX-issued TransferableRecord and is rejected.

### 6.3 Validation logic (policy side, post-SDK)

The policy re-extracts the registry address from the fragment set and rejects if it differs from `TRUSTVC_EXPECTED_TOKEN_REGISTRY`.

### 6.4 Registry mutation

**None.** The verifier imports only `verifyDocument` from `@trustvc/trustvc`. No `TokenRegistry__factory`, no signer, no `mint` / `transfer` / `surrender` / `burn` helper exists in the mini-service code path. The Token Registry contract is read exclusively via `eth_call` (read-only). Staging Scenario S8 confirms this end-to-end.

---

## 7. Trusted issuer configuration

### 7.1 Expected value

- `TRUSTVC_TRUSTED_ISSUER_DIDS = did:web:trustvc.github.io:did:1`
- Comma-separated list (one entry for the PoC; the schema supports more).

### 7.2 Validation logic (policy side)

The trusted-issuer allowlist is enforced by the SGTX policy (`src/lib/sgtx/tradetrust/policy.ts`), not the verifier sidecar. The sidecar returns raw fragments; the policy evaluates:

1. Extract `document.issuer.id` (or `document.issuer` if it's a string).
2. Resolve the issuer's DID document via the SDK's DID resolution (over the server-side RPC + HTTPS to the DID resolver).
3. Confirm the issuer's DID is in `TRUSTVC_TRUSTED_ISSUER_DIDS`.
4. Confirm the document's proof was signed by a key authorized in the issuer's DID document.
5. If any of those fail → REJECTED, never VERIFIED.

### 7.3 Untrusted-issuer handling

If the issuer DID is not in the allowlist, the policy sets `outcome = REJECTED` with an explicit error listing the actual issuer DID (for audit) and the reason `untrusted-issuer`. Staging Scenario S6 exercises this.

### 7.4 Allowlist rotation

Adding a trusted issuer requires:
1. Operator updates `TRUSTVC_TRUSTED_ISSUER_DIDS` on **both** the verifier (so `/health` reports the new count) and the SGTX app (so the policy accepts it).
2. Rolling restart of both.
3. Re-run Staging Scenarios S1 and S6.

Removing a trusted issuer is the same procedure with the shorter list; previously-verified documents issued by the removed DID become REJECTED on the next verification call. No retroactive mutation occurs — the read-only verifier does not touch the Token Registry.

---

## 8. Network access and TLS requirements

### 8.1 Egress allowlist (verifier sidecar)

The verifier makes outbound calls **only** to the destinations required for read-only verification. All other egress must be denied by the network policy.

| Destination | Port | Protocol | Purpose |
|---|---|---|---|
| Polygon RPC (`${TRUSTVC_RPC_PROVIDER_URL}`) | 443 | HTTPS | `eth_call` against the Token Registry, `eth_chainId`, event logs. |
| DID resolution endpoints (e.g. `https://w3id.org`, `https://trustvc.github.io`) | 443 | HTTPS | JSON-LD context + DID document resolution. Operator must enumerate the resolver set in use. |
| (Optional) metrics sink | 443 | HTTPS | If a metrics exporter is enabled (§9). |

**All other egress is denied.** No outbound to anywhere else — no package mirrors, no telemetry, no public IP scanning.

### 8.2 Egress allowlist (SGTX app)

The SGTX app's outbound to the verifier is constrained to `${SGTX_TRADETRUST_VERIFIER_URL}` on its configured port (443 if behind a reverse proxy, 3005 if on a private compose network). No other SGTX-side outbound is required for TradeTrust.

### 8.3 Ingress

| To | From | Port | Notes |
|---|---|---|---|
| SGTX app | Public (staging domain) | 443 | The only public ingress in the whole topology. |
| Verifier | SGTX app only | 3005 (private) | `expose`, not `ports`. Denied from anywhere else. |
| Verifier | Reverse proxy only (if used) | 3005 | For TLS termination in front of the verifier. |

No ingress to the verifier from the public internet. No ingress to either service from any IP outside the staging cluster except the operator's bastion.

### 8.4 TLS requirements

| Path | TLS | Enforcement |
|---|---|---|
| Public → SGTX app | **Mandatory TLS 1.2+**, HSTS, auto-renewed cert | Vercel managed TLS / Caddy auto-Let's-Encrypt / cluster ingress. |
| SGTX app → verifier (private network) | Optional (HTTP acceptable on a trusted compose / VPC network) | If the path traverses any public network, TLS is **mandatory**. |
| Verifier → Polygon RPC | **Mandatory TLS** | The RPC URL must be `https://`. A plaintext `http://` RPC URL is a misconfiguration and the verifier should be considered unsafe. |
| Verifier → DID / JSON-LD resolvers | **Mandatory TLS** | The SDK fetches contexts and DID documents over HTTPS only; verify no `http://` context URLs are present in any accepted document. |
| Reverse proxy (if used) in front of verifier | **Mandatory TLS 1.2+** | Caddy/Nginx/Traefik terminates TLS and forwards plain HTTP to the verifier container. The shared-secret header is forwarded untouched. |

### 8.5 No-wildcard-CORS guarantee

The verifier sets no `Access-Control-Allow-Origin` header on any response. `OPTIONS` requests receive `204` with no CORS headers, so a browser's preflight will fail — which is the intended behaviour. The service is **server-to-server only**. A browser making a cross-origin call to the verifier must be blocked. Staging Scenario S3 confirms an unauthenticated/origin-mismatched request is rejected.

---

## 9. Health-check and monitoring endpoints

### 9.1 `GET /health` (unauthenticated)

- **Path:** `GET /health` or `GET /`.
- **Auth:** none (the endpoint returns no sensitive data).
- **Response (200):**

  ```json
  {
    "status": "ok",
    "service": "sgtx-tradetrust-verifier",
    "sdkVersion": "trustvc@2.15.4 (pinned, isolated)",
    "readOnly": true,
    "authRequired": true,
    "serverSideRpc": true,
    "timestamp": "2026-10-29T12:00:00.000Z"
  }
  ```

- **Failure modes:**
  - Process not listening → connection refused (liveness fail).
  - Process hung → 5s timeout → liveness fail.
  - Missing env vars at boot → process exited → connection refused → liveness fail.

### 9.2 Readiness / liveness probes

| Probe | Endpoint | Interval | Timeout | Threshold |
|---|---|---|---|---|
| Liveness | `GET /health` | 30s | 5s | fail 3 → restart |
| Readiness | `GET /health` | 10s | 3s | fail 2 → remove from SGTX app's upstream pool |
| Startup | `GET /health` | 5s | 5s | 10s initial grace period before first probe (allows SDK warm-up) |

The Dockerfile ships a `HEALTHCHECK` matching these values. The SGTX app additionally preflights `/health` (3s timeout) **before** every `/verify` call, so a down or slow verifier is detected before the document is sent.

### 9.3 Metrics

The verifier does **not** expose a Prometheus endpoint in the rc1 image. Observability is via structured stderr logs (§11) captured by the container runtime. If metrics are required for staging acceptance, the operator may front the verifier with a reverse proxy that exports request-count / latency histograms; the verifier itself is intentionally minimal.

Recommended minimum metric set (if added later):
- `sgtx_tradetrust_verifier_requests_total{outcome}` — counter (verified / rejected / unresolved / auth_failed / error)
- `sgtx_tradetrust_verifier_request_duration_seconds` — histogram
- `sgtx_tradetrust_verifier_sdk_errors_total` — counter

No metric label may include the document USTN, issuer DID, or any caller identifier beyond a coarse `outcome`.

---

## 10. Timeout, retry, rate-limit, and failure behavior

### 10.1 Timeouts

| Boundary | Value | Enforcement |
|---|---|---|
| SGTX app → verifier `/health` preflight | 3 000 ms | `AbortSignal.timeout(3000)` in the adapter |
| SGTX app → verifier `/verify` | 30 000 ms | `VERIFIER_TIMEOUT_MS = 30_000` in the adapter |
| Verifier internal SDK call | 30 000 ms (matches the outer HTTP timeout; the SDK inherits the abort signal) | If the SDK exceeds this, the adapter times out first and returns UNRESOLVED |
| Verifier read-body | bounded by Node's stream backpressure + 512 KiB limit | A slow-loris client is detected when the body size cap is exceeded; otherwise the outer 30s timeout applies |
| Polygon RPC (inside SDK) | governed by the SDK's own RPC client; operator should configure the RPC provider's timeout at the provider level | If the RPC hangs, the SDK call exceeds 30s → adapter returns UNRESOLVED |

### 10.2 Retry policy

| Layer | Retries | Backoff |
|---|---|---|
| SGTX app → verifier | **0 retries.** A failed verify is reported as UNRESOLVED. | n/a |
| Verifier → Polygon RPC (inside SDK) | governed by the SDK; operator must audit `@trustvc/trustvc@2.15.4` retry behaviour. For staging, assume the SDK retries idempotent `eth_call`s once. | operator to confirm |
| Verifier boot | restart policy of the container supervisor (k8s `restartPolicy: Always`, Docker `restart: unless-stopped`, Fly.io auto-restart) | exponential backoff by the supervisor |

**No application-level retry on `/verify`.** A verification that times out or fails must surface as UNRESOLVED, not be silently retried — retrying could mask a genuine outage and lead to flaky VERIFIED outcomes. The operator may add idempotent retry *only* at the SDK-to-RPC layer (read-only `eth_call`), never at the app-to-verifier layer.

### 10.3 Rate limits

| Scope | Limit | Enforcement |
|---|---|---|
| SGTX route → caller | 12 requests / minute / actor (in-memory, per-process; Redis for prod) | `checkRateLimit()` in `route.ts` |
| Verifier → caller (app) | no explicit in-process rate limit; bounded by concurrency (8 in-flight) + replicas (2) | If the app flood-calls, the verifier queues; the 30s timeout then surfaces UNRESOLVED for the overflow |
| Verifier → Polygon RPC | governed by the RPC provider's plan limits | Operator must provision a paid RPC for staging; a rate-limited RPC surfaces as UNRESOLVED |

### 10.4 Failure behaviour (fail-closed contract)

The verifier and the SGTX policy together implement a **fail-closed** contract: on any error, uncertainty, or timeout, the outcome is `UNRESOLVED` or `REJECTED`, **never VERIFIED**.

| Failure | Outcome |
|---|---|
| Verifier unreachable (network, down, hung) | Adapter preflight fails → `ok:false` → route outcome `UNRESOLVED`. HTTP 503 `auditFailure:true`. |
| Verifier returns 401 (auth mismatch) | Adapter → `ok:false` with explicit 401 message → `UNRESOLVED`. |
| Verifier returns non-2xx (other) | Adapter → `ok:false` → `UNRESOLVED`. |
| Verifier returns 2xx but body malformed | Adapter → `ok:false` → `UNRESOLVED`. |
| Verifier SDK throws (RPC failure, DID resolution failure, malformed proof) | Verifier catches, returns `ok:false` with the error message → adapter propagates → `UNRESOLVED`. |
| Verifier SDK returns no fragments (empty array / not an array) | Verifier returns `ok:false` → `UNRESOLVED`. |
| Document declares wrong chain / registry | Verifier preflight rejects (SDK not invoked) → policy also rejects → `REJECTED`. |
| Document issuer not in trusted allowlist | Policy rejects → `REJECTED`. |
| Fragment status INVALID / ERROR for any mandatory check | Policy rejects → `REJECTED`. |
| All mandatory checks VALID + issuer trusted + chain/registry match | `VERIFIED`. This is the **only** path to VERIFIED. |

Staging Scenario S7 exercises the verifier-unavailable case.

---

## 11. Log redaction and audit evidence

### 11.1 What the verifier logs (stderr, captured by the container runtime)

| Event | Logged fields | Redacted |
|---|---|---|
| Boot | listen address, host, port, SDK version, "shared-secret auth, server-side RPC" | The secret value itself is **never** logged. |
| Health request | nothing (no per-request log for `/health`) | n/a |
| Auth failure (401) | `"auth failed"` (no header value, no caller IP beyond what the proxy already logs) | Header value, document content. |
| Chain/registry preflight rejection | the declared chain ID and registry address (these are document metadata, not PII) + the expected values | full document body, caller identity |
| SDK success (fragments returned) | fragment count + per-fragment `type`/`name`/`status`/`reasonCode` | full document body, proof bytes, subject PII |
| SDK error (threw) | the error `message` + the first 5 lines of the stack | full document body, RPC API key |
| Unhandled rejection / uncaught exception | the error + stack | full document body |

### 11.2 What the verifier NEVER logs

- The shared secret (`SGTX_TRADETRUST_VERIFIER_SHARED_SECRET`) — not the value, not a prefix, not a hash that could be reversed.
- The RPC URL's API key portion (if present).
- The full document body — only sanitised metadata (USTN, issuer DID, registry address, chain ID, fragment count).
- The proof bytes or signature values (treat as sensitive — they are caller-provided crypto material).
- The `credentialSubject` PII (names, addresses, amounts).
- The `X-SGTX-Verifier-Secret` header value.
- Any caller JWT or session token.

### 11.3 What the SGTX route logs (Activity audit row)

The route writes an audit row to the `Activity` table for every attempt (success or failure). The actor is the verified JWT's `tenantGtid` — never the untrusted `x-tenant-gtid` header. Fields:

- `actorGtid` — from the verified JWT.
- `ustn` — the request's SGTX identifier.
- `outcome` — `VERIFIED` | `REJECTED` | `UNRESOLVED`.
- `issuerDid` — from the document (audit).
- `tokenRegistryAddress` — from the document (audit).
- `declaredChainId`, `expectedChainId` — both, for audit comparison.
- `fragmentCount` — number of SDK fragments.
- `errors[]` — sanitised error list.
- `sdkVersion` — the verifier's reported SDK version.
- `auditFailure` — true if the audit write itself failed (in which case the route returns HTTP 503, never 200).

The audit row **never** contains the full document body, the proof, the credential subject, or the shared secret.

### 11.4 Audit trail integrity

- Audit rows are append-only (no UPDATE / DELETE on the `Activity` table for verification events).
- The COO / Release Coordinator can review the audit trail at any time.
- A failed audit write (DB unavailable) flips the response to HTTP 503 `auditFailure: true` — a non-auditable verification is **never** reported as 200.

---

## 12. Rollback and service-disable procedures

### 12.1 Disable the verifier without affecting the SGTX app

The SGTX app continues to run with the verifier disabled — verification calls return HTTP 503 `auditFailure: true` and outcome `UNRESOLVED`. The app's other endpoints are unaffected.

**Procedure (disable):**
1. Operator sets `SGTX_TRADETRUST_VERIFIER_URL` on the SGTX app to an empty value **or** points it at a deliberately-unreachable sentinel (e.g. `http://127.0.0.1:9`).
2. Operator redeploys the SGTX app so the env change takes effect.
3. Operator scales the verifier replicas to 0 (k8s `kubectl scale deploy/sgtx-verifier --replicas=0`; Fly.io `fly scale count 0`; Docker Compose `docker compose stop verifier`).
4. Operator confirms via a single verify call: expected HTTP 503 with `auditFailure: true` and outcome `UNRESOLVED`.
5. Operator records the disable event in the audit log.

**No code change is required.** The SGTX adapter's preflight (`/health` 3s timeout) auto-detects the missing verifier and returns the fail-closed envelope.

### 12.2 Rollback the verifier to a prior image

**Procedure:**
1. Operator identifies the previous known-good verifier image tag (e.g. `sgtx-tradetrust-verifier:rc0`).
2. Operator updates the deployment manifest to reference `rc0`.
3. Operator `kubectl rollout restart deploy/sgtx-verifier` (or the platform equivalent).
4. Operator waits for the rollout to complete + `/health` to return 200 on all replicas.
5. Operator re-runs Staging Scenarios S1, S2, S3, S7 to confirm the rolled-back image is functional and fail-closed behaviour is intact.
6. Operator records the rollback in the audit log (image tag before → after, operator identity, reason).

### 12.3 Rollback the SGTX app to a prior commit

The Release Coordinator's rollback anchor for the SGTX app is the previous known-good `main` commit `a7720eb` (per `docs/RELEASE-GOVERNANCE.md` §3). Procedure per the Release Governance doc:

1. RC creates a revert PR (or a fresh branch from `a7720eb`) targeting `main`.
2. RC follows the standard merge procedure (§2.2 of RELEASE-GOVERNANCE) — no `--no-verify`, green CI required.
3. RC verifies the production deployment post-merge (health 200, TradeTrust verify fail-closed behaviour intact).
4. RC records the rollback in the audit log.

### 12.4 Read-only PoC enforcement (invariant)

Regardless of enable/disable state, the following invariants hold for the entire B-2 package and must be re-verified on every change:

| Invariant | Enforcement |
|---|---|
| `SGTX_TRADETRUST_MODE = READ_ONLY_POC` | Operator-provisioned env; any other value blocks promotion. |
| No minting, transfer, surrender, burn, or registry mutation helper is imported | The verifier imports only `verifyDocument` from `@trustvc/trustvc`. The SGTX adapter imports no signer/wallet. The route's `execution.transactionsSent` is always `false` and `execution.releaseAuthorized` is always `false`. |
| No payment, customs submission, or cargo-release action | The route performs no such action; the runner's state model has those fields hard-set to NOT_CHECKED / UNRESOLVED / false. |
| No state mutation in the SGTX Governor, Loom, OPA, or canonical state model | The verify endpoint does not invoke any of those services for mutation. |
| No retroactive mutation of past audit rows | The `Activity` table is append-only for verification events. |

Staging Scenario S8 verifies these invariants end-to-end.

---

## Appendix A — Pre-promotion operator checklist (BLOCK release until all boxes ticked)

- [ ] Operator has approved the staging infrastructure topology (§1, §8).
- [ ] `${SGTX_TRADETRUST_VERIFIER_SHARED_SECRET}` generated with ≥ 256 bits of entropy and provisioned to **both** the verifier sidecar and the SGTX app (§2, §3).
- [ ] `${TRUSTVC_RPC_PROVIDER_URL}` is a paid Polygon mainnet RPC endpoint (not the public node) and the URL is safe to echo in the verifier response (§4).
- [ ] `TRUSTVC_EXPECTED_CHAIN_ID=137`, `TRUSTVC_EXPECTED_TOKEN_REGISTRY=0x0961...88B0`, `TRUSTVC_TRUSTED_ISSUER_DIDS=did:web:trustvc.github.io:did:1` set on **both** sides (§5, §6, §7).
- [ ] `SGTX_TRADETRUST_MODE=READ_ONLY_POC` set on both sides (§12.4).
- [ ] Network policy denies all egress except §8.1 allowlist; ingress to verifier is internal-only.
- [ ] TLS terminates correctly on all public paths (§8.4).
- [ ] `/health` returns 200 with `readOnly:true, authRequired:true, serverSideRpc:true` (§9).
- [ ] All 8 scenarios in `docs/B-2-STAGING-ACCEPTANCE-TEST-PLAN.md` pass against the **actually deployed** verifier and SGTX app.
- [ ] Audit trail reviewed by the COO for at least one VERIFIED, one REJECTED, and one UNRESOLVED outcome (§11).
- [ ] Rollback procedure (§12) rehearsed in staging at least once.
- [ ] This document's header is updated from BLOCKED to READY only after every box above is ticked and signed off by the COO.

---

*End of B-2 deployment-readiness package. Companion: `docs/B-2-STAGING-ACCEPTANCE-TEST-PLAN.md`.*
