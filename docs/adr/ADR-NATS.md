# ADR-NATS: Canonical Event Bus

> **⚠️ COO MANDATE §8 CORRECTION (2026-10-30):** This ADR does NOT authorize a
> permanent replacement of NATS. For the PoC phase, the Inngest + DB-backed event
> spine may remain **explicitly documented as a substitution**. For **full SGTX
> architecture conformance**, NATS MUST remain the canonical event bus. Inngest
> may supplement asynchronous workflow scheduling but MUST NOT silently replace
> the canonical NATS event layer. Any proposed amendment to the authoritative
> architecture requires an explicit COO decision. This ADR remains PROPOSED.
>
> **Recommendation corrected:** Option B (Inngest + DB spine) is acceptable for
> the **PoC phase only**. Full conformance requires Option A (real NATS). The
> previous draft's recommendation of Option B as the final position is corrected
> to: Option B is a temporary PoC-phase substitution, NOT a permanent replacement.

---

- **ADR number:** ADR-NATS
- **Status:** PROPOSED — awaiting operator decision
- **Date:** 2026-10-29
- **Branch / commit:** `fix/p0-platform-key-ed25519` (`a8599c6`)
- **COO mandate:** B-4 — Architecture Conformance Decision Records
- **Authoritative pipeline stage:** #11 — NATS EVENT
- **Conformance classification:** P2 divergence (substituted)

---

## 1. Context — current implementation

Stage #11 of the SGTX authoritative pipeline (`… → CRYPTOGRAPHIC SIGNATURE → LOOM → NATS EVENT → AUTHORIZED EXECUTION`) requires a NATS event broker carrying signed, Loom-anchored events from the Governor to downstream execution surfaces. The deployed implementation on `fix/p0-platform-key-ed25519` does **not** use NATS. There is no `nats` package in `package.json`:

```
// package.json (relevant deps)
"@noble/ed25519": "^3.1.0",
"@prisma/adapter-libsql": "7.9.1",
"@prisma/client": "7.9.1",
…
"inngest": "^4.21.1",
```

A repository-wide search for `nats.connect`, `NatsConnection`, `from 'nats'`, or `require('nats')` in `src/` returns **zero matches**. No NATS client is instantiated anywhere.

### 1.1 A module named `feelock-nats` that does not use NATS

`src/lib/sgtx/feelock-nats/index.ts` is named after NATS and its header describes a NATS JetStream KV design, but the persistence strategy comment is explicit that the actual storage is Prisma:

```ts
// src/lib/sgtx/feelock-nats/index.ts (header)
// SGTX v18 §13.4.9 — FeeLock NATS JetStream KV (Turso-persisted)
// …
// Stored in NATS JetStream KV in production:
//   key:   feeflock:{ustn}
//   value: { lock_id, ustn, status, fee_usd, settled_at, version }
//
// PERSISTENCE STRATEGY (IMPL-PERSIST):
//   Prisma `FeeLock` table (Turso in production, SQLite in dev) is the
//   SOURCE OF TRUTH. The in-memory Map is now a CACHE for fast reads —
//   it survives ONLY within the lifetime of a single serverless function
//   instance. On Vercel cold start, the Map is empty and is hydrated
//   lazily from Prisma on the first read (see `getFeeLock`), or eagerly
//   via `warmFeeLockCache()` called from `src/instrumentation.ts`.
```

The first sentence ("Stored in NATS JetStream KV in production") is contradicted by the `PERSISTENCE STRATEGY (IMPL-PERSIST)` block immediately below it. The module name `feelock-nats` is misleading: the module is Prisma-backed, not NATS-backed.

### 1.2 The real queue is Inngest

`src/app/api/inngest/route.ts` is the actual serverless-friendly event/queue surface. It exposes:

```ts
// src/app/api/inngest/route.ts (GET discovery endpoint)
export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "sgtx-inngest",
    jobs: [
      { name: "cron/late-fee-check",            schedule: "0 * * *" },      // hourly
      { name: "cron/deferred-expiry-check",     schedule: "0 */6 * * *" }, // every 6h
      { name: "cron/stuck-trade-alert",         schedule: "0 */12 * * *" },// every 12h
      { name: "cron/worldwide-routes-sync",     schedule: "0 0 * * 0" },   // weekly
      { name: "cron/governor-audit",            schedule: "0 0 * * 0" },   // weekly
    ],
  });
}
```

Production env configures `INNGEST_SIGNING_KEY` and `INNGEST_EVENT_KEY` (per `docs/ARCHITECTURE-CONFORMANCE.md` row #11). The POST handler verifies the `x-inngest-signature` header in production.

### 1.3 The event spine is DB-backed, not broker-backed

The Loom-equivalent event spine lives in `src/lib/sgtx/event-spine/index.ts` and persists CanonicalEvents to the database (Prisma). Each event carries `previousEventHash`, `eventHash` (SHA-256 of canonical payload), `parentEventId` (causality), and an idempotency key — satisfying §12-18 of the canonical event specification. There is no broker between the Governor writing the event and the database persisting it; the database IS the spine.

### 1.4 Cross-reference: the WasmEdge hot-reload procedure references a NATS subject that does not exist

`src/lib/sgtx/governor/wasm-modules.ts:9` documents: *"Hot-reload of WASM modules via NATS subject `constitutional.modules.update`."* The procedure (steps 1-8) assumes a NATS subscriber. Since no NATS broker exists, this procedure is aspirational documentation. This is a cross-cutting consequence of the NATS divergence (see ADR-WasmEdge §1.2).

---

## 2. Blueprint requirement

Stage #11 mandates **NATS as the event broker** between the Loom hash chain and authorized execution. Conformance matrix row #11 (`docs/ARCHITECTURE-CONFORMANCE.md`) classifies the current state as **Not implemented as NATS** — a P2 divergence. The actual implementation substitutes Inngest (for cron-driven serverless jobs) + a DB-backed canonical event spine (for tamper-evident ordered events).

---

## 3. Security and governance consequences

| Dimension | Option A — real NATS | Option B — Inngest + DB event spine |
|---|---|---|
| Event integrity / tamper-evidence | ✅ NATS itself does NOT tamper-proof; integrity still depends on the Loom hash chain in the event payload. NATS is a transport, not a notary. | ✅ The DB event spine already provides tamper-evidence via `previousEventHash` + `eventHash` (§12-18). Substituting NATS would not strengthen this. |
| Authentication / authorization | ✅ NATS native mTLS + JWT credentials; per-subject authorization. | ✅ Inngest signing-key verification (`inngest/route.ts` POST handler); DB access via Prisma with existing tenant isolation. |
| At-least-once delivery | ✅ JetStream durable consumers provide at-least-once with ack/redelivery. | ⚠️ DB writes are atomic (single-row) but there is no redelivery mechanism if a downstream consumer crashes after persist. Inngest provides redelivery for its own jobs only. |
| Subject-based access control | ✅ NATS subject ACLs (e.g., `sgtx.trade.>` vs `sgtx.finance.>`). | ❌ No subject-level ACLs; access is route-level in the Next.js API layer. |
| Audit trail | ✅ NATS advisory logs + JetStream stream metadata. | ✅ Every event is a DB row with `GovernorDecision.loomHash` + `signature` + `previousHash` — stronger audit than NATS alone. |

**Key point:** NATS is a **transport**, not a tamper-evidence layer. The integrity guarantee the blueprint cares about (Stage #10 Loom) is already provided by the DB event spine. The substitution therefore loses transport-level features (pub/sub fan-out, subject routing, redelivery) but does **not** lose integrity or ordering guarantees.

---

## 4. Operational complexity

| Dimension | Option A — real NATS | Option B — Inngest + DB spine |
|---|---|---|
| New service to run | +1 NATS broker process (or NATS JetStream managed service). Persistent broker does not fit Vercel serverless. | None. Inngest is a hosted SaaS (or self-hosted Inngest server); DB is already deployed (Turso). |
| Client library | `nats` npm package + connection lifecycle management. | `inngest` already in `package.json`; Prisma already in use. |
| Subject taxonomy design | Must design and enforce a subject namespace (`sgtx.trade.created.>`, `sgtx.fee.locked.>`, etc.). | No subject taxonomy; events are DB rows queried by type. |
| Consumer management | Each consumer needs a durable subscription, ack model, max-deliveries config. | Inngest manages job dispatch; DB queries are pull-based. |
| Monitoring | NATS server metrics, stream lag, consumer pending counts. | Inngest dashboard; DB query latency. |
| Serverless fit | ❌ Persistent broker incompatible with Vercel; forces containerised deployment. | ✅ Native serverless fit. |
| Cost | Broker hosting + egress + storage. | Inngest SaaS tier + existing DB. |

---

## 5. Resilience and failure-mode analysis

| Failure mode | Option A | Option B |
|---|---|---|
| Broker unavailable | NATS down → events cannot be published → Governor decisions queue or fail. Requires a DLQ and a broker HA strategy (cluster of ≥3). | Inngest SaaS outage → cron jobs skip; DB write path is unaffected (events still persist to the spine). Governor decisions are NOT blocked by Inngest. |
| Event loss | JetStream durable streams persist to disk; loss requires simultaneous broker + disk failure. | DB is the source of truth; loss requires DB failure (mitigated by Turso replication). |
| Duplicate delivery | At-least-once → consumers must be idempotent. The spine's idempotency key (§18) handles this. | DB writes are idempotent via the same idempotency key; Inngest retries may re-invoke a job — handlers must be idempotent (currently the case for the 5 cron jobs in `inngest/route.ts`). |
| Out-of-order delivery | NATS preserves per-subject ordering for a single publisher; cross-subject ordering is not guaranteed. | DB spine preserves insertion order via `previousEventHash` chain (§17). Stronger ordering guarantee than NATS. |
| Consumer crash mid-processing | Redelivery via JetStream ack-timeout. | Inngest redelivery for its jobs; DB-spine consumers are synchronous within the Governor request. |
| Cold-start latency | N/A for broker. | Inngest function cold start ~200-500ms; acceptable for cron jobs, not for synchronous Governor decisions. |

---

## 6. Deployment and infrastructure implications

**Option A:** requires a persistent NATS broker. On Vercel/serverless this is impossible without an external managed NATS (Synadia Cloud, NGINX NATS, self-hosted on Fly.io/ECS). Adds a new TLS surface, a new credential distribution path (NATS user JWTs), and a new HA requirement (broker cluster). Forces the event-publish path out of the Next.js route handler and into a separate worker process.

**Option B:** no infrastructure change. Inngest is already configured (`INNGEST_SIGNING_KEY`, `INNGEST_EVENT_KEY`); the DB event spine is already deployed. The only mandatory change is renaming `feelock-nats` and correcting cross-references (§8).

---

## 7. Data integrity and event-ordering implications (critical for NATS)

This is the section where the NATS divergence has the most material consequences — and where the substitution is, counter-intuitively, **stronger** than the blueprint requirement.

### 7.1 Ordering

The blueprint §17 requires out-of-order event preservation: *"No 'latest event wins' — out-of-order preserved."* The DB event spine implements this directly: each CanonicalEvent row carries `previousEventHash` and is append-only. There is no "latest wins" update path.

NATS, by contrast, is a transport that does not inherently preserve cross-subject ordering. A NATS-based implementation would still need an out-of-band persistence layer (JetStream KV or a DB) to satisfy §17. In other words: **the DB event spine is required for ordering regardless of whether NATS is the transport.** The substitution removes NATS as the transport but keeps the persistence layer that actually provides the ordering guarantee.

### 7.2 Tamper-evidence (Stage #10 Loom)

The Loom hash chain is computed over the canonical event payload, not over the transport. Whether the event travels via NATS or is written directly to the DB, the `eventHash` and `previousEventHash` fields provide the same tamper-evidence. The Governor's `loom-verifier.ts` and `customs-gateway/loom-customs.ts` consume the chain from the DB.

### 7.3 Idempotency (§18)

The idempotency key is part of the CanonicalEvent schema, not the transport. Duplicate deliveries (whether from NATS redelivery or Inngest retry) are deduplicated at the DB layer.

### 7.4 What is actually lost

- **Pub/sub fan-out:** NATS allows multiple subscribers to the same subject. The current DB-spine + Inngest model is point-to-point (each event has one consumer: the Governor's downstream execution path). If a future requirement adds a second consumer (e.g., a real-time analytics subscriber), the DB-spine model would need a polling listener or a CDC stream (e.g., Turso native CDC, or a Postgres LISTEN/NOTIFY). This is a real gap but not a current requirement.
- **Subject-based routing:** NATS subjects provide a hierarchical routing namespace. The DB spine uses query predicates (`WHERE type = 'trade.created'`). Functionally equivalent for current consumers.
- **Cross-service decoupling:** NATS allows the Governor and the executor to be separate processes. In the current model, the Governor writes the event and the executor reads it within the same Next.js request lifecycle (for synchronous mutations) or via Inngest cron (for async). This coupling is acceptable for the PoC.

---

## 8. Migration and rollback approach

### Option A (if chosen)

1. Deploy a NATS broker (Synadia Cloud managed, or self-hosted HA cluster of ≥3 nodes).
2. Add `nats` npm package; implement a `NatsConnection` singleton with reconnect/backoff.
3. Design the subject taxonomy: `sgtx.governor.decision.{gtid}`, `sgtx.fee.lock.{ustn}`, `sgtx.cargo.release.{ustn}`, `sgtx.customs.submitted.{ustn}`, etc.
4. Migrate event publishers: replace direct DB writes in the Governor with `nc.publish(subject, canonicalEvent)`; the DB persists the event as part of the same transaction (publish-then-persist, or persist-then-publish — must pick one and document the ordering).
5. Implement consumers: a worker process subscribes to `sgtx.>` and drives AUTHORIZED EXECUTION (Stage #12).
6. Shadow-run for 2 weeks: publish to NATS AND persist to DB; verify consumer sees the same events.
7. Cutover: switch AUTHORIZED EXECUTION to consume from NATS instead of DB polling.
8. Rollback: flip consumer back to DB polling; publishers can continue dual-publishing indefinitely.

### Option B (if chosen) — mandatory remediation

1. **Rename `feelock-nats`.** Rename `src/lib/sgtx/feelock-nats/` to `src/lib/sgtx/feelock/` (or `feelock-persist/`). Update all import paths. The `feelock-nats` name implies a NATS-backed module that does not exist.
2. **Correct the `feelock-nats/index.ts` header.** Remove the "Stored in NATS JetStream KV in production" line; replace with "Persistence: Prisma `FeeLock` table (Turso/SQLite) — see ADR-NATS." Keep the §13.4.9 state-machine reference.
3. **Correct the `wasm-modules.ts` NATS reference.** Update `src/lib/sgtx/governor/wasm-modules.ts:9` hot-reload procedure: replace "NATS subject `constitutional.modules.update`" with "Inngest event `constitutional.modules.update`" (or document the procedure as aspirational pending ADR-WasmEdge Option A deployment).
4. **Document the event-layer architecture.** Add a section to `docs/ARCHITECTURE-CONFORMANCE.md` row #11 stating: "Event layer = Inngest (cron-driven async jobs) + DB-backed canonical event spine (synchronous tamper-evident ordered events). No NATS broker. Approved via ADR-NATS."
5. Update `docs/ARCHITECTURE-CONFORMANCE.md` row #11 from "Not implemented as NATS" to "Approved substitution (ADR-NATS): Inngest + DB event spine".
6. Rollback: revert the rename + import paths. Functionally a no-op (the executed logic never changed).

---

## 9. Recommendation (corrected per COO mandate §8)

**Recommend Option A — deploy a real NATS broker as the canonical event bus — as the full-conformance target, with a time-boxed PoC-phase deviation.**

**A permanent replacement of NATS is NOT an available approval option.** Per the COO's explicit instruction: "NATS must remain the canonical event bus. Inngest may supplement asynchronous workflow scheduling but must not silently replace the canonical NATS event layer." No version of Option B that permanently substitutes Inngest + DB-spine for NATS is presented for approval.

### What is being recommended

1. **PoC phase (interim, time-boxed):** the Inngest + DB-backed event spine may continue operating as an **explicitly documented, temporary deviation** — clearly labelled a simulation/substitution of the canonical NATS layer, never represented as the approved final architecture. The mandatory corrections below must be completed during this phase.
2. **Full conformance (the only terminal state):** a real NATS broker (managed or self-hosted HA) is deployed and remains the canonical event bus. Inngest may then be retained **solely** as a supplementary asynchronous workflow scheduler (cron, durable jobs) layered on top of the NATS event backbone — not as a replacement for it.

### Justification

1. **The authoritative architecture is not negotiable through this ADR.** Blueprint v18 Stage #11 specifies NATS as the canonical event bus. Per COO mandate §8, any amendment to the authoritative architecture requires an explicit COO decision — this ADR does not carry that decision and does not propose one.
2. **Integrity vs. transport.** The DB spine's append-only, hash-chained ordering (§12-18) provides strong data integrity today; that fact supports the *safety* of the interim deviation, not its *permanence*. The canonical bus requirement is architectural, not merely an integrity requirement.
3. **Serverless constraint is a deployment property, not an architecture amendment.** The Vercel serverless deployment model makes a persistent NATS broker inconvenient — that is a real operational cost that justifies a *phased* migration, not a permanent substitution.
4. **No execution path is unlocked by the deviation.** Stage #12 (AUTHORIZED EXECUTION) gates all mutations independently of the transport. The interim deviation does not create an authorization bypass.

### Mandatory corrections during the PoC-phase deviation

- Rename the `feelock-nats` module to remove the misleading NATS client implication (non-negotiable).
- Correct the `feelock-nats/index.ts` header claim ("Stored in NATS JetStream KV") to state Prisma `FeeLock` is the source of truth.
- Correct the `wasm-modules.ts:9` NATS-subject reference.
- Update `docs/ARCHITECTURE-CONFORMANCE.md` row #11 to read: "NATS: NOT IMPLEMENTED — Inngest + DB-backed spine operating as an explicitly documented TEMPORARY PoC-phase deviation; canonical NATS deployment required for full conformance."
- Every externally visible surface (API responses, UI, docs) must label the event layer as a deviation, not as NATS.

### Migration path to full conformance (Option A)

- Phase 1: deploy a NATS broker (managed or self-hosted HA) alongside the app (containerised deployment required — the Vercel serverless constraint must be resolved by the operator, e.g., a dedicated event service).
- Phase 2: dual-write events to both the DB spine and NATS; consumers migrate incrementally. The DB spine remains the tamper-evident record (Loom anchor); NATS becomes the canonical distribution bus.
- Phase 3: Inngest retains only supplementary workflow scheduling (cron/durable jobs) and is explicitly documented as supplementary.
- Rollback: at any phase, disabling the NATS publisher reverts to the DB-spine-only deviation — no data loss (the spine is append-only).

---

## 10. Explicit decision required from the operator

**The decision requested is NOT "approve the Inngest substitution."** The only decisions available are:

1. **Timeline decision:** authorize the timeline and infrastructure for Option A (real NATS deployment) — i.e., approve the PoC-phase deviation's duration and the migration plan above. The deviation ends when Phase 3 completes.
2. **Immediate-conformance decision:** direct that the NATS broker be deployed now, shortening or eliminating the PoC-phase deviation.

**Not offered for approval:** permanent architectural substitution of NATS by Inngest + DB-backed event spine. That would require an explicit amendment to the authoritative SGTX architecture (Blueprint v18), which only the COO can grant — and this ADR explicitly does not request it.

**DECISION REQUIRED:** Does the operator (a) approve the Option A migration plan and its timeline (PoC-phase deviation with mandatory corrections, terminated by real NATS deployment), or (b) direct immediate NATS deployment? A permanent Inngest substitution is not among the available options.
