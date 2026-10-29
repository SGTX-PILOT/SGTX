# SGTX Architecture Conformance Matrix — Blueprint v18.0 vs Deployed Implementation

**Branch:** `fix/p0-platform-key-ed25519` (commit `a8599c6`)
**Date:** 2026-10-29
**Scope:** P0 platform-key remediation audit — architecture conformance assessment per COO mandate §3.

## Blueprint pipeline (authoritative)

```
USER INTENT → SGTX API GATEWAY → BUSINESS SERVICE → GOVERNOR → OPA →
WASMEDGE CONSTITUTIONAL ENGINE → AI / COMPLIANCE CONSULTATION →
HUMAN AUTHORIZATION WHERE REQUIRED → CRYPTOGRAPHIC SIGNATURE → LOOM →
NATS EVENT → AUTHORIZED EXECUTION
```

## Conformance matrix

| # | Blueprint stage | Implementation status | Evidence | Gap / action |
|---|---|---|---|---|
| 1 | USER INTENT | **Real** | Next.js App Router pages + API routes accept user input | — |
| 2 | SGTX API GATEWAY | **Real** | `src/app/api/**` — Next.js route handlers enforce auth, CSRF, rate limits, tenant scope | — |
| 3 | BUSINESS SERVICE | **Real** | `src/lib/sgtx/**` service modules (trade, finance, customs, transport, etc.) | — |
| 4 | GOVERNOR | **Real (in-process)** | `src/lib/sgtx/governor/` — 20+ gate modules (`gates-*.ts`), `index.ts` decision pipeline. **AI DENY cannot override Governor DENY** (code-verified, `index.ts:331`). Governor decisions audited in `GovernorDecision` table with `loomHash` + `signature` + `previousHash`. | In-process (not a separate microservice) — acceptable for PoC; blueprint does not mandate a separate process. |
| 5 | OPA | **Simulated (in-process TS named `.rego`)** | `src/lib/sgtx/governor/policies.ts` defines `permissions.rego`, `fee.rego`, `financing.rego`, `distressed.rego`, `multiship.rego` — these are TypeScript policy objects **named** like OPA/Rego policies, evaluated in-process by the Governor. No OPA server, no Rego engine. | **P2 divergence.** Either (a) deploy a real OPA sidecar + author Rego policies, or (b) formally accept the in-process implementation as the architectural decision with a documented ADR. Do not imply OPA is running. |
| 6 | WASMEDGE | **Simulated (in-process TS named `.wasm`)** | `governor/index.ts:433-435` registers `constitutional_rules.wasm`, `jurisdiction_matrix.wasm`, `incoterms_engine.wasm` — TypeScript functions invoked via `fn: () => ...`. `governor/wasm-modules.ts` hashes module names (`sha256("sgtx-<name>-<version>")`). `modules/distressed-country-gate.ts:246` documents a 50 ms timeout that "mirrors WasmEdge hard timeout behaviour". No WasmEdge runtime, no `.wasm` bytecode. | **P2 divergence.** Same as OPA: either deploy a real WasmEdge runtime + compile the constitutional modules to Wasm, or formally accept the in-process TS implementation via ADR. The `.wasm` naming is misleading. |
| 7 | AI / COMPLIANCE CONSULTATION | **Real** | `src/lib/sgtx/ai/` (brain, consensus-vote, compliance-gate, customs-pricing, etc.). Production env configures GEMINI / GROQ / NVIDIA / OPENROUTER / HUGGINGFACE API keys. Multi-provider consensus voting. AI is **advisory only** — cannot override Governor DENY (`index.ts:331`). | — |
| 8 | HUMAN AUTHORIZATION | **Real** | `app/api/sgtx/platform/break-glass/activate/route.ts` (break-glass DENY), `app/api/sgtx/auth/legal-recovery/route.ts` + `[id]/route.ts` (legal-recovery multisig). Both write GovernorDecisions with signatures. | — |
| 9 | CRYPTOGRAPHIC SIGNATURE | **Real (post-remediation)** | `src/lib/sgtx/crypto/platform-key.ts` — REAL Ed25519 (RFC 8032) via Node crypto (sync) + @noble/ed25519 (async). Public key published at `/api/sgtx/trust-passport/public-key`. **Before this PR:** sync path was `SHA-256(data+secret)` mislabelled `ed25519:` (P0 defect — now fixed). | Fixed on this branch. Deployment precondition: prod `SGTX_PLATFORM_KEY` must be a 32-byte hex seed. |
| 10 | LOOM | **Real (DB-backed hash chain)** | `src/lib/sgtx/event-spine/` implements §12-18 CanonicalEvent spine: `previousEventHash`, `eventHash` (SHA-256 of canonical payload), §15 causality (`parentEventId`), §17 out-of-order preservation, §18 idempotency key. `governor/loom-verifier.ts` + `customs-gateway/loom-customs.ts` consume it. | Functionally equivalent to Loom evidence persistence. No separate "Loom" service — the event-spine IS the Loom. Acceptable. |
| 11 | NATS EVENT | **Not implemented as NATS** | No `nats` package in `package.json`. No `nats.connect` / `NatsConnection` anywhere in `src/`. Event modules (`feelock-nats`, `trade-events`) are **DB-backed** (Prisma persist). **Inngest** (`src/app/api/inngest/route.ts`) is the real serverless-friendly queue — configured in prod env (`INNGEST_SIGNING_KEY`, `INNGEST_EVENT_KEY`). | **P2 divergence.** Blueprint specifies NATS. Actual implementation substitutes Inngest (serverless-friendly) + DB-backed event spine. Either (a) deploy a real NATS broker + migrate event publishers, or (b) formally accept Inngest + event-spine as the event-layer ADR. |
| 12 | AUTHORIZED EXECUTION | **Real (gated by Governor)** | All 1,008 mutation routes enforce `requireGovernor()` (commit `a308468` — Governor enforcement 100% coverage). Read-only TradeTrust PoC enforces `execution.transactionsSent=false`, `releaseAuthorized=false`, `cargoReleaseAuthorization=NOT_GRANTED`. | — |
| 13 | GTID | **Real** | `src/lib/sgtx/identity/gtid.ts` — Global Trade Identity. | — |
| 14 | USTN | **Real** | `src/lib/sgtx/ustn/` — canonical trade/shipment namespace. External TradeTrust identifiers mapped to USTN, never substituted. | — |
| 15 | Tenant isolation | **Real** | JWT-derived `tenantGtid` (no header fallback — `x-tenant-gtid` ignored). Verified by A9 test (forged header → audit attributes to JWT identity). | — |
| 16 | Canonical transaction-state | **Real** | Event-spine CanonicalEvent with `status: RECORDED | PROVISIONAL | SUPERSEDED | REJECTED`. No "latest event wins" — out-of-order preserved (§17). | — |

## Summary

- **Real:** 13 of 16 stages (1-4, 7-10, 12-16) — including the post-remediation cryptographic signature.
- **Simulated / substituted:** 3 of 16 — OPA (#5, in-process TS named `.rego`), WasmEdge (#6, in-process TS named `.wasm`), NATS (#11, substituted with Inngest + DB event spine).
- **No bypass:** the Governor, GTID, USTN, tenant isolation, Loom evidence chain, and canonical transaction-state mechanisms are NOT bypassed or replaced by the simulated stages. The simulations sit INSIDE the Governor pipeline (OPA + WasmEdge) and the event layer (NATS → Inngest). No execution path mutates a registry, submits customs, sends a payment, or releases cargo merely because a document is cryptographically verified.

## Required decisions (operator)

1. **OPA + WasmEdge (P2):** Either deploy real engines or formally accept the in-process TS implementations via an Architectural Decision Record. The `.rego` / `.wasm` naming must be reconciled with the actual runtime — either rename to remove the implication, or back it with the real engine.
2. **NATS (P2):** Either deploy a real NATS broker or formally accept Inngest + DB event spine as the event-layer ADR.

Neither blocks the platform-key remediation or the TradeTrust read-only PoC. Both are pre-production-authorization architectural decisions.
