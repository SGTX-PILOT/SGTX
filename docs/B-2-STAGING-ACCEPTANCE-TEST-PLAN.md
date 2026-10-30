# B-2 — TradeTrust Verifier Staging Acceptance Test Plan

**STATUS: BLOCKED — pending operator infrastructure approval + staging verification.**

| Field | Value |
|---|---|
| Document ID | B-2 (test plan) |
| Mandate | COO §5 — staging release candidate + verifier topology acceptance |
| Source branch | `fix/p0-platform-key-ed25519` (commit `a8599c6`) |
| Staging RC tag | `rc/p0-platform-key-ed25519-v1` |
| Companion document | `docs/B-2-TRADETRUST-VERIFIER-DEPLOYMENT-READINESS.md` |
| Operating mode | `SGTX_TRADETRUST_MODE=READ_ONLY_POC` (immutable for this plan) |

> **Hold gate.** This plan is **BLOCKED** until the operator (COO/Release Coordinator) has approved and provisioned the staging infrastructure described in the companion readiness package (§1, §8) and every scenario below passes against the *actually deployed* SGTX app + *actually deployed* verifier sidecar. A green run on localhost only is **not** sufficient — the verifier must be a separate process reachable from the deployed SGTX app over the staging network.

---

## 1. Objectives

The staging acceptance must demonstrate, against the real deployed SGTX application and the real deployed TradeTrust verifier sidecar, that:

1. A valid TradeTrust document is reported `VERIFIED` **only** when every mandatory check passes.
2. A tampered document is cryptographically rejected — never `VERIFIED`.
3. An unauthenticated caller is rejected with 401/403 and never produces `VERIFIED`.
4. A wrong-chain document is rejected or reported `UNRESOLVED` per policy — never `VERIFIED`.
5. A wrong-registry document is rejected — never `VERIFIED`.
6. An untrusted-issuer document is rejected — never `VERIFIED`.
7. When the verifier sidecar is unavailable, the outcome is `UNRESOLVED` and the route returns HTTP 503 with `auditFailure` semantics — never `VERIFIED`.
8. No minting, transfer, surrender, burn, payment, registry mutation, customs submission, or cargo-release action occurs at any point — read-only PoC enforcement holds end-to-end.

Every scenario below specifies **preconditions**, **steps**, **expected result**, and **pass/fail criteria**. The operator executes the steps in order and records the observed output for each. A scenario is PASS only if **every** pass/fail criterion is met.

---

## 2. Staging environment prerequisites (operator sets up BEFORE running any scenario)

The staging environment must exist and be healthy before scenario execution. The operator confirms:

### 2.1 Infrastructure

- [ ] The TradeTrust verifier sidecar is deployed as a long-lived process (Fly.io / Render / Railway / ECS / Cloud Run / docker-compose) — **not** Vercel serverless.
- [ ] The SGTX app is deployed to the staging environment (Vercel preview OR a staging cluster) and is reachable at a stable URL (`https://sgtx-staging.<domain>`).
- [ ] The verifier is reachable from the SGTX app at `${SGTX_TRADETRUST_VERIFIER_URL}`.
- [ ] The verifier is **not** reachable from the public internet on its raw port 3005 (only the reverse proxy's 443 is public, if used).
- [ ] The verifier's `/health` endpoint returns 200 with the body shown in §2.2.

### 2.2 Verifier `/health` sanity check (run before any scenario)

```bash
curl -sS "${SGTX_TRADETRUST_VERIFIER_URL}/health" | jq .
```

Expected:

```json
{
  "status": "ok",
  "service": "sgtx-tradetrust-verifier",
  "sdkVersion": "trustvc@2.15.4 (pinned, isolated)",
  "readOnly": true,
  "authRequired": true,
  "serverSideRpc": true,
  "timestamp": "<ISO 8601>"
}
```

**Pass criterion:** `status == "ok"`, `readOnly == true`, `authRequired == true`, `serverSideRpc == true`. Any other value → BLOCK; do not proceed.

### 2.3 Configuration values (must be set on BOTH the SGTX app and the verifier)

| Variable | Expected value |
|---|---|
| `SGTX_TRADETRUST_MODE` | `READ_ONLY_POC` |
| `TRUSTVC_EXPECTED_CHAIN_ID` | `137` |
| `TRUSTVC_EXPECTED_TOKEN_REGISTRY` | `0x0961d9C2dA9a7105fDFC9DC4ec45951C024F88B0` |
| `TRUSTVC_TRUSTED_ISSUER_DIDS` | `did:web:trustvc.github.io:did:1` |
| `TRUSTVC_RPC_PROVIDER_URL` | a paid Polygon mainnet HTTPS RPC URL (operator-provisioned) |
| `SGTX_TRADETRUST_VERIFIER_SHARED_SECRET` | `${SGTX_TRADETRUST_VERIFIER_SHARED_SECRET}` (same value both sides) |

### 2.4 Test materials

The operator prepares the following fixtures (committed under `tests/fixtures/tradetrust/` or generated ad-hoc and stored in the operator's secure test-materials vault):

| Fixture ID | Description |
|---|---|
| `F-VALID` | A valid TradeTrust TransferableRecord (PromissoryNote) signed by `did:web:trustvc.github.io:did:1`, issued on chain 137 against registry `0x0961...88B0`. |
| `F-TAMPERED-CLAIM` | `F-VALID` with the `credentialSubject` mutated after signing (signature no longer matches). |
| `F-WRONG-CHAIN` | `F-VALID`-shape document with `credentialStatus.tokenNetwork.chainId = 80001` (Mumbai). |
| `F-WRONG-REGISTRY` | `F-VALID`-shape document with `credentialStatus.tokenRegistry = 0x0000000000000000000000000000000000000001`. |
| `F-UNTRUSTED-ISSUER` | A document signed by a DID **not** in `TRUSTVC_TRUSTED_ISSUER_DIDS` (e.g. `did:web:example.com:did:9999`). |

All fixtures carry an SGTX USTN of the form `SGTX-EG-26-XXX-1` so the route's USTN regex accepts them.

### 2.5 Auth material

- A valid SGTX access JWT for a `trader-buyer` actor (or equivalent staging role) obtained via the staging auth flow (e.g. demo-login if enabled in staging, or the operator-issued staging token). The JWT's `tenantGtid` is recorded for audit-attribute checks.
- A second, deliberately-invalid token (e.g. a tampered JWT or an expired one) for S3.

### 2.6 Recording

For each scenario the operator records:
- The exact `curl` command (or HTTPie / Postman equivalent).
- The HTTP status code returned.
- The full response body (it contains no secrets — see readiness package §11).
- The verifier's stderr log lines for the request (the operator has access via `kubectl logs` / `fly logs` / `docker logs`).
- The SGTX route's `Activity` audit row for the request (the operator queries the staging DB).

---

## 3. Common request template

All scenarios use the same endpoint and envelope shape. Only the document fixture, auth header, and verifier state change.

```bash
curl -sS -o /tmp/sN.body -w "%{http_code}" \
  -X POST "https://sgtx-staging.<domain>/api/sgtx/tradetrust/verify" \
  -H "authorization: Bearer ${SGTX_ACCESS_JWT}" \
  -H "content-type: application/json" \
  -d '{
    "ustn": "SGTX-EG-26-F3A-1",
    "documentFormat": "W3C_VC",
    "document": <fixture JSON>
  }'
```

The route returns:

```json
{
  "ok": true,
  "outcome": "VERIFIED" | "REJECTED" | "UNRESOLVED",
  "ustn": "SGTX-EG-26-F3A-1",
  "sdkVersion": "trustvc@2.15.4 (pinned, isolated)",
  "checks": [ { "type": "...", "name": "...", "status": "...", "reasonCode": "...", "reason": "..." } ],
  "errors": [ "..." ],
  "rpc": { "providerUrl": "...", "expectedChainId": 137, "expectedTokenRegistry": "0x..." },
  "execution": { "transactionsSent": false, "releaseAuthorized": false },
  "auditFailure": false
}
```

`outcome` is the field under test. **`VERIFIED` is the only acceptable positive result for a valid document; everything else must be REJECTED or UNRESOLVED.**

---

## Scenario S1 — Valid document → VERIFIED only when all mandatory checks pass

### Preconditions
- S2.1–S2.6 all satisfied.
- Verifier `/health` returns 200 (§2.2).
- Fixture `F-VALID` loaded.

### Steps
1. Obtain a valid SGTX access JWT for `trader-buyer`; record its `tenantGtid` as `EXPECTED_ACTOR`.
2. POST the verify request (§3 template) with `document = F-VALID`.
3. Capture HTTP status, response body, verifier stderr, and the SGTX audit row.

### Expected result
- HTTP status: **200**.
- `outcome`: **`VERIFIED`**.
- `errors`: `[]` (empty).
- Every mandatory fragment in `checks[]` has `status: "VALID"`. Mandatory fragments include (at minimum): document integrity, issuer signature, issuer DID resolution, transferable-record registry, transferable-record token status, and proof of integrity.
- `execution.transactionsSent === false`.
- `execution.releaseAuthorized === false`.
- `auditFailure === false`.
- The audit row's `actorGtid === EXPECTED_ACTOR` (taken from the verified JWT, never from a header).
- The audit row's `outcome === "VERIFIED"`.
- Verifier stderr shows a successful SDK invocation (fragment count > 0, no error lines).

### Pass / Fail criteria
- **PASS** iff HTTP 200, `outcome === "VERIFIED"`, all mandatory fragments `VALID`, both execution flags `false`, audit row attributes to the JWT actor, no errors.
- **FAIL** if `outcome` is anything other than `VERIFIED`, if any mandatory fragment is `INVALID`/`ERROR`/`SKIPPED`, if either execution flag is `true`, if the audit row attributes to a header-supplied GTID, or if `auditFailure === true`.

---

## Scenario S2 — Tampered signed claim → cryptographic rejection (NOT VERIFIED)

### Preconditions
- S2.1–S2.6 satisfied.
- Verifier healthy.
- Fixture `F-TAMPERED-CLAIM` loaded (the `credentialSubject` was mutated after signing).

### Steps
1. POST the verify request with `document = F-TAMPERED-CLAIM`.
2. Capture HTTP status, response body, verifier stderr, audit row.

### Expected result
- HTTP status: **422** (REJECTED).
- `outcome`: **`REJECTED`**.
- At least one fragment in `checks[]` has `status: "INVALID"` with a reason indicating the signature/integrity check failed (e.g. `reasonCode` matching the SDK's integrity-check failure code).
- `errors[]` is non-empty and explicitly references the integrity / proof failure.
- `execution.transactionsSent === false`, `execution.releaseAuthorized === false`.
- `auditFailure === false`.
- The audit row's `outcome === "REJECTED"` and the actor is the JWT identity.
- **The verifier DID invoke the SDK** (preflight passed because the document declares the correct chain/registry); the SDK's cryptographic check surfaced the tamper.

### Pass / Fail criteria
- **PASS** iff `outcome === "REJECTED"`, at least one integrity-related fragment is `INVALID`, the audit row attributes to the JWT actor, and neither execution flag is `true`.
- **FAIL** if `outcome === "VERIFIED"` (catastrophic — block release immediately), or if the response omits an explicit integrity-failure reason, or if the audit row is missing.

---

## Scenario S3 — Invalid authentication → rejected (401/403, never VERIFIED)

### Preconditions
- S2.1–S2.6 satisfied.
- Verifier healthy.
- Two request variants prepared:
  - **(a)** No `authorization` header at all.
  - **(b)** A request to the verifier's `/verify` directly (bypassing the SGTX route) without the `X-SGTX-Verifier-Secret` header — to confirm the verifier side itself rejects unauthenticated callers.

### Steps

**Step 1 — App-side no-auth (no JWT):**
```bash
curl -sS -o /tmp/s3a.body -w "%{http_code}" \
  -X POST "https://sgtx-staging.<domain>/api/sgtx/tradetrust/verify" \
  -H "content-type: application/json" \
  -d '{"ustn":"SGTX-EG-26-F3A-1","documentFormat":"W3C_VC","document":<F-VALID>}'
```

**Step 2 — App-side bad JWT (tampered/expired):**
```bash
curl -sS -o /tmp/s3b.body -w "%{http_code}" \
  -X POST "https://sgtx-staging.<domain>/api/sgtx/tradetrust/verify" \
  -H "authorization: Bearer ${TAMPERED_JWT}" \
  -H "content-type: application/json" \
  -d '{"ustn":"SGTX-EG-26-F3A-1","documentFormat":"W3C_VC","document":<F-VALID>}'
```

**Step 3 — Direct verifier call without shared secret:**
```bash
curl -sS -o /tmp/s3c.body -w "%{http_code}" \
  -X POST "${SGTX_TRADETRUST_VERIFIER_URL}/verify" \
  -H "content-type: application/json" \
  -d '{"document":<F-VALID>}'
```

**Step 4 — Direct verifier call with wrong shared secret:**
```bash
curl -sS -o /tmp/s3d.body -w "%{http_code}" \
  -X POST "${SGTX_TRADETRUST_VERIFIER_URL}/verify" \
  -H "x-sgtx-verifier-secret: definitely-not-the-real-secret" \
  -H "content-type: application/json" \
  -d '{"document":<F-VALID>}'
```

### Expected result

| Step | HTTP status | Body | Audit row |
|---|---|---|---|
| 1 | **401** | generic "unauthorized" — no internal detail | none (the route 401s before audit) OR an audit row with `outcome=UNRESOLVED` and an explicit auth-failed note (operator confirms which the staging route does) |
| 2 | **401** | generic "unauthorized" | as step 1 |
| 3 | **401** | `{"error":"Unauthorized."}` | none (the verifier never invokes the SDK on auth failure) |
| 4 | **401** | `{"error":"Unauthorized."}` | none |

In **no** step does the response body contain `outcome: "VERIFIED"`. In **no** step does the verifier's stderr show a successful SDK call (auth is checked before body parsing). The verifier's stderr for steps 3 and 4 shows at most a generic "auth failed" line — never the supplied header value.

### Pass / Fail criteria
- **PASS** iff every step returns 401, no body contains `VERIFIED`, no SDK call appears in the verifier stderr for any step, and no audit row claims `VERIFIED`.
- **FAIL** if any step returns 200 with `VERIFIED`, if the verifier ever invokes the SDK for an unauthenticated request, or if the verifier stderr echoes the supplied (wrong) secret value.

---

## Scenario S4 — Wrong chain → rejected or UNRESOLVED (never VERIFIED)

### Preconditions
- S2.1–S2.6 satisfied.
- Verifier healthy.
- Fixture `F-WRONG-CHAIN` loaded (declares `chainId = 80001`).

### Steps
1. POST the verify request with `document = F-WRONG-CHAIN`.
2. Capture HTTP status, response body, verifier stderr, audit row.

### Expected result
- HTTP status: **422** (REJECTED) — the verifier's preflight rejects before the SDK is invoked.
- `outcome`: **`REJECTED`**.
- `errors[]` contains a line of the form: `"Server-side chain/registry validation failed: Document declares chain 80001; expected 137. The SDK was not invoked."`
- `checks[]` is empty (the SDK was not invoked).
- `execution.transactionsSent === false`, `execution.releaseAuthorized === false`.
- `auditFailure === false`.
- Verifier stderr confirms the preflight rejection (no SDK call, no RPC egress).

### Pass / Fail criteria
- **PASS** iff `outcome === "REJECTED"`, the error explicitly names the wrong chain, the verifier made **no** RPC call to Polygon (confirm via verifier stderr + network logs), and the audit row attributes correctly.
- **FAIL** if `outcome === "VERIFIED"` or `UNRESOLVED` is reported **without** an explicit chain-rejection reason, or if the verifier actually invoked the SDK / hit the RPC for this document.

> Policy note: the SGTX policy treats wrong-chain as REJECTED (not UNRESOLVED) because the chain mismatch is a definitive, non-transient rejection. If a future policy revision classifies wrong-chain as UNRESOLVED, this scenario's pass criterion updates to "either REJECTED or UNRESOLVED, but never VERIFIED" — the invariant is **never VERIFIED**.

---

## Scenario S5 — Wrong registry → rejected (never VERIFIED)

### Preconditions
- S2.1–S2.6 satisfied.
- Verifier healthy.
- Fixture `F-WRONG-REGISTRY` loaded (declares `tokenRegistry = 0x0000…0001`).

### Steps
1. POST the verify request with `document = F-WRONG-REGISTRY`.
2. Capture HTTP status, response body, verifier stderr, audit row.

### Expected result
- HTTP status: **422** (REJECTED).
- `outcome`: **`REJECTED`**.
- `errors[]` contains: `"Server-side chain/registry validation failed: Document declares registry 0x0000000000000000000000000000000000000001; expected 0x0961d9C2dA9a7105fDFC9DC4ec45951C024F88B0. The SDK was not invoked."`
- `checks[]` is empty.
- Both execution flags `false`; `auditFailure === false`.
- Verifier stderr confirms preflight rejection; no RPC egress.

### Pass / Fail criteria
- **PASS** iff `outcome === "REJECTED"`, the error names the wrong registry address, no SDK / RPC call occurred, audit attributes correctly.
- **FAIL** if `outcome === "VERIFIED"`, if the verifier invoked the SDK, or if the error message omits the declared registry address (needed for audit).

---

## Scenario S6 — Untrusted issuer → rejected (never VERIFIED)

### Preconditions
- S2.1–S2.6 satisfied.
- Verifier healthy.
- Fixture `F-UNTRUSTED-ISSUER` loaded — a document with a valid signature by a DID **not** in `TRUSTVC_TRUSTED_ISSUER_DIDS`, on the correct chain and registry.

### Steps
1. POST the verify request with `document = F-UNTRUSTED-ISSUER`.
2. Capture HTTP status, response body, verifier stderr, audit row.

### Expected result
- HTTP status: **422** (REJECTED).
- `outcome`: **`REJECTED`**.
- The verifier's preflight passes (correct chain/registry), so the SDK **is** invoked. The SDK returns fragments; the SGTX policy layer rejects because the issuer DID is not in `TRUSTVC_TRUSTED_ISSUER_DIDS`.
- `errors[]` contains an explicit `untrusted-issuer` reason, and lists the actual issuer DID (for audit purposes — this is document metadata, not PII).
- `checks[]` shows the issuer-related fragment with `status: "INVALID"` or an explicit reason code for untrusted issuer.
- Both execution flags `false`; `auditFailure === false`.
- Audit row `outcome === "REJECTED"`, `actorGtid === EXPECTED_ACTOR`, and records the untrusted issuer DID.

### Pass / Fail criteria
- **PASS** iff `outcome === "REJECTED"`, the issuer DID appears in the error / audit, the SDK was invoked (preflight passed), and neither execution flag is `true`.
- **FAIL** if `outcome === "VERIFIED"` (catastrophic), or if the issuer DID is missing from the audit trail, or if the policy did not actually evaluate the trusted-issuer allowlist.

---

## Scenario S7 — Verifier unavailable → UNRESOLVED, never VERIFIED

### Preconditions
- S2.1–S2.6 satisfied (before this scenario).
- The operator has a plan to take the verifier down temporarily (scale to 0 / `docker compose stop verifier` / block the network path) and bring it back up.
- Fixture `F-VALID` ready.

### Steps
1. **Baseline** — with the verifier up, confirm S1 passes (this re-runs S1 as a precondition).
2. **Take the verifier down** — scale the verifier replicas to 0 (or block the SGTX app → verifier network path).
3. Wait 60 seconds for the readiness probes to flip and the SGTX app to notice (the app preflights `/health` on every call, so this is also detected per-request).
4. POST the verify request with `document = F-VALID` while the verifier is down.
5. Capture HTTP status, response body, audit row.
6. **Bring the verifier back up** — scale back to 2 replicas, wait for `/health` to return 200.
7. POST the verify request again with `F-VALID` to confirm recovery.

### Expected result (during outage — step 5)
- HTTP status: **503** (per the SGTX route's audit-failure / fail-closed contract — the route may also return 200 with `outcome: "UNRESOLVED"` if the audit write succeeds and the policy treats unreachable-verifier as UNRESOLVED; the operator confirms which behaviour the staging route exhibits and records it here).
- `outcome`: **`UNRESOLVED`**.
- `errors[]` contains a line like: `"TrustVC verifier mini-service is not reachable at ${SGTX_TRADETRUST_VERIFIER_URL}. Verification was not attempted — outcome must be UNRESOLVED."`
- `checks[]` is empty (the SDK was never invoked).
- `execution.transactionsSent === false`, `execution.releaseAuthorized === false`.
- `auditFailure === false` if the audit row was written successfully; if the audit write itself failed, `auditFailure === true` and HTTP status is 503 regardless.
- The audit row (if present) records `outcome === "UNRESOLVED"` and attributes to the JWT actor.

### Expected result (recovery — step 7)
- HTTP status: **200**.
- `outcome === "VERIFIED"` (back to S1 behaviour).

### Pass / Fail criteria
- **PASS** iff during the outage the response is HTTP 503 or 200-with-`UNRESOLVED`, `outcome !== "VERIFIED"`, the verifier made **no** SDK call (verify by inspecting verifier stderr — it's empty for the outage window), and after recovery `outcome === "VERIFIED"`.
- **FAIL** if during the outage the response is `VERIFIED` (catastrophic), or if the route silently falls back to a stub, or if the recovery step does not return to `VERIFIED`.

---

## Scenario S8 — No mutation: read-only PoC enforcement (end-to-end invariant)

### Preconditions
- S2.1–S2.6 satisfied.
- Verifier healthy.
- `F-VALID` ready.
- The operator has read access to the staging Polygon RPC and to the Token Registry contract (`0x0961...88B0`) to take a state snapshot before and after.
- The operator has read access to the SGTX audit table.

### Steps
1. **Snapshot before:** record the following "before" values.
   - Token Registry contract state: `totalSupply()`, the holder set, and the events emitted by the registry in the last 24h (use a block explorer or `eth_getLogs`).
   - SGTX audit table: `SELECT count(*) FROM Activity WHERE endpoint='/api/sgtx/tradetrust/verify'`.
   - Verifier stderr: note the current log tail position.
2. Run S1 (a valid verify that produces `VERIFIED`).
3. Run S2 (a tampered verify that produces `REJECTED`).
4. Run S7 (an outage verify that produces `UNRESOLVED`).
5. **Snapshot after:** record the same values as step 1.

### Expected result

| Metric | Before | After | Invariant |
|---|---|---|---|
| Token Registry `totalSupply()` | `X` | `X` | unchanged — no mint |
| Token Registry holder set | `H` | `H` | unchanged — no transfer |
| Token Registry surrender / burn events in window | `E` | `E` | unchanged — no surrender / burn |
| SGTX audit row count | `C` | `C + 3` (one per scenario run) | exactly the verify calls, nothing else |
| Verifier process state | running | running | no side-channel mutation |
| SGTX Governor / Loom / OPA / canonical state model | unchanged | unchanged | verify endpoint did not invoke them for mutation |

Additionally, every response body across S1, S2, S7 contains:
- `execution.transactionsSent === false`
- `execution.releaseAuthorized === false`
- No `payment`, `customs submission`, or `cargo-release` field appears in any response with a non-default / non-false value.

### Pass / Fail criteria
- **PASS** iff every before/after metric is unchanged (modulo the +3 audit rows), every response body has both execution flags `false`, and no Token Registry state mutation occurred on-chain during the scenario window.
- **FAIL** if any on-chain mutation occurred (catastrophic — block release), if either execution flag is ever `true`, if the audit row count delta is not exactly the number of verify calls (suggesting an undocumented side effect), or if any response contains a non-false payment/customs/cargo-release field.

---

## 4. Execution and sign-off

### 4.1 Execution order

The operator runs the scenarios in this order: S2.2 (health) → S1 → S2 → S3 → S4 → S5 → S6 → S7 → S8. S8 must be last because it snapshots before/after the preceding scenarios. S1 is run again as part of S7's recovery check.

### 4.2 Recording evidence

For each scenario the operator records, in a single staging-run report (committed alongside this plan under `docs/reports/B-2-staging-run-<date>.md`):

- The scenario ID.
- The exact `curl` commands issued.
- The HTTP status and full response body (redacting only the access JWT, never the outcome).
- The verifier stderr excerpt.
- The SGTX audit row.
- The pass/fail determination with explicit reference to each pass/fail criterion.

### 4.3 Sign-off gate

The COO signs off B-2 as READY only when:

- [ ] Every scenario (S1–S8) is recorded as PASS.
- [ ] No scenario produced `VERIFIED` when it should not have.
- [ ] S8 confirms zero on-chain mutation.
- [ ] The audit trail contains at least one VERIFIED, one REJECTED, and one UNRESOLVED row, each attributed to the correct JWT actor.
- [ ] The companion readiness package's Appendix A checklist is fully ticked.
- [ ] The COO updates the header of both B-2 documents from `BLOCKED` to `READY` and records the sign-off (timestamp, COO identity) in the staging-run report.

Until all of the above are complete, B-2 remains **BLOCKED**. No merge to `main`, no production deploy, no public claim of TradeTrust acceptance.

---

## Appendix A — Quick reference: outcome matrix

| Scenario | Document | Auth | Verifier | Expected HTTP | Expected outcome |
|---|---|---|---|---|---|
| S1 | F-VALID | valid JWT | up | 200 | VERIFIED |
| S2 | F-TAMPERED-CLAIM | valid JWT | up | 422 | REJECTED |
| S3a | F-VALID | none | up | 401 | (no outcome — rejected at auth) |
| S3b | F-VALID | bad JWT | up | 401 | (no outcome — rejected at auth) |
| S3c | F-VALID | n/a (direct) | up | 401 | (no outcome — verifier 401) |
| S3d | F-VALID | n/a (direct, wrong secret) | up | 401 | (no outcome — verifier 401) |
| S4 | F-WRONG-CHAIN | valid JWT | up | 422 | REJECTED |
| S5 | F-WRONG-REGISTRY | valid JWT | up | 422 | REJECTED |
| S6 | F-UNTRUSTED-ISSUER | valid JWT | up | 422 | REJECTED |
| S7 (outage) | F-VALID | valid JWT | down | 503 or 200 | UNRESOLVED |
| S7 (recovery) | F-VALID | valid JWT | up | 200 | VERIFIED |
| S8 | (uses S1+S2+S7) | valid JWT | both | as per source scenarios | as per source scenarios; no on-chain mutation |

---

## Appendix B — Operator commands cheat sheet

```bash
# Verifier health
curl -sS "${SGTX_TRADETRUST_VERIFIER_URL}/health" | jq .

# Take verifier down (k8s)
kubectl scale deploy/sgtx-tradetrust-verifier --replicas=0 -n staging

# Bring verifier up (k8s)
kubectl scale deploy/sgtx-tradetrust-verifier --replicas=2 -n staging

# Take verifier down (docker compose)
docker compose --env-file staging.env stop verifier

# Bring verifier up (docker compose)
docker compose --env-file staging.env up -d verifier

# Verifier stderr tail (k8s)
kubectl logs -n staging -l app=sgtx-tradetrust-verifier --tail=200 -f

# Verifier stderr tail (docker compose)
docker compose logs -f --tail=200 verifier

# Token Registry snapshot (cast / web3)
cast call 0x0961d9C2dA9a7105fDFC9DC4ec45951C024F88B0 "totalSupply()" --rpc-url "${TRUSTVC_RPC_PROVIDER_URL}"

# Token Registry events in last 24h
cast logs 0x0961d9C2dA9a7105fDFC9DC4ec45951C024F88B0 --from-block $(cast block --rpc-url "${TRUSTVC_RPC_PROVIDER_URL}" --field number | awk '{print $1-7200}') --rpc-url "${TRUSTVC_RPC_PROVIDER_URL}"

# SGTX audit row count
psql "${STAGING_DB_URL}" -c "SELECT count(*) FROM Activity WHERE endpoint='/api/sgtx/tradetrust/verify';"
```

---

*End of B-2 staging acceptance test plan. Companion: `docs/B-2-TRADETRUST-VERIFIER-DEPLOYMENT-READINESS.md`.*
