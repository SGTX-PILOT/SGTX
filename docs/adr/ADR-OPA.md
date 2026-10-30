# ADR-OPA — Open Policy Agent (OPA) / Rego Policy Engine for Pipeline Stage #5

- **ADR number:** ADR-OPA
- **Status:** PROPOSED — awaiting operator decision
- **Date:** 2026-10-29
- **Branch / commit:** `fix/p0-platform-key-ed25519` (`a8599c6`)
- **COO mandate:** B-4 — Architecture Conformance Decision Records
- **Authoritative pipeline stage:** #5 — OPA
- **Conformance classification:** P2 divergence (simulated)

---

## 1. Context — current implementation

Stage #5 of the SGTX authoritative pipeline (`USER INTENT → … → GOVERNOR → OPA → WASMEDGE → …`) requires an Open Policy Agent policy decision point. The deployed implementation on `fix/p0-platform-key-ed25519` does **not** run OPA. There is no `opa` package in `package.json`, no OPA sidecar container, and no Rego evaluation engine anywhere in `src/`.

What exists instead is a **TypeScript shim that presents Rego-looking artifacts but does not execute them**:

### 1.1 Rego-named TypeScript string constants

`src/lib/sgtx/governor/policies.ts` exports an `OPA_POLICIES: OpaPolicyDef[]` array whose entries are named like OPA policy files:

```ts
// src/lib/sgtx/governor/policies.ts:1-8
// SGTX OPA Policy Engine (Blueprint Part 1.2)
// 8 policy categories as .rego source representations + hot-reload support.
// In production these are .rego files in /core/governor/policies/; here we store
// them in the OpaPolicy table for visualization and multisig-gated hot-reload.
```

The eight entries are `permissions.rego`, `fee.rego`, `financing.rego`, `distressed.rego`, `multiship.rego`, `logistics.rego`, `broker.rego`, `reserve.rego`. Each carries a `content` field containing Rego-syntax text (e.g., `package sgtx.fee`, `default allow = false`, `allow { input.fee_rate >= 0.001 }`).

These strings are **never parsed by a Rego engine**. They are stored in the `OpaPolicy` database table "for visualization and multisig-gated hot-reload" (per the file header comment). They are display artifacts, not executable policy.

### 1.2 The actual evaluation is a hand-coded TypeScript function

The Governor's OPA stage is executed by `opaEvaluate()` in `src/lib/sgtx/governor/index.ts`:

```ts
// src/lib/sgtx/governor/index.ts:231
function opaEvaluate(input: any): { verdict: Verdict; conditions: GovernorCondition[] } {
  const actionPerms: Record<string, string[]> = {
    "contract.sign": ["OWNER", "ADMIN", "OPERATOR"],
    "trade.create": ["OWNER", "ADMIN", "OPERATOR"],
    "fee.collect": ["OWNER", "ADMIN"],
    // …
  };
  // … hand-coded RBAC, readiness, reserve-ratio checks …
}
```

This function is registered alongside the simulated Wasm modules in the same `modulePromises` array:

```ts
// src/lib/sgtx/governor/index.ts:433-440
const modulePromises = [
  { name: "constitutional_rules.wasm", fn: () => constitutionalRules(moduleInput) },
  // …
  { name: "opa (rego)", fn: () => opaEvaluate(moduleInput) },
];
```

### 1.3 The drift hazard — the most important finding

The Rego text in `policies.ts` and the TypeScript logic in `opaEvaluate()` are **independent artifacts that can diverge silently**. For example, `fee.rego` (in `policies.ts`) declares the fee bounds `0.001 ≤ fee_rate ≤ 0.025` and `fee_payer == "seller"`, but `opaEvaluate()` in `index.ts` does **not** check fee bounds at all — that check lives in the separate `constitutionalRules()` function (`index.ts:89-100`). An auditor reading `policies.ts` would conclude OPA enforces fee bounds; an auditor reading `index.ts` would conclude the constitutional module enforces them. Both are partially correct, but neither artifact is authoritative.

The Governor header comment is candid about the simulation:

```ts
// src/lib/sgtx/governor/index.ts:2-4
// Simulates the Rust+Axum Governor in TypeScript:
// - OPA (Rego) policy evaluation → business rules, RBAC, dual-mode
// - WasmEdge constitutional modules → fee bounds, jurisdiction, incoterms, dual_mode
```

---

## 2. Blueprint requirement

Stage #5 of the authoritative pipeline mandates **OPA (Open Policy Agent) as a real Rego policy engine**. Conformance matrix row #5 (`docs/ARCHITECTURE-CONFORMANCE.md`) classifies the current state as **Simulated (in-process TS named `.rego`)** — a P2 divergence that must be resolved by either deploying real OPA or accepting the in-process implementation via ADR.

---

## 3. Security and governance consequences

| Dimension | Option A — real OPA + Rego | Option B — retain in-process TS |
|---|---|---|
| Policy/data separation | ✅ Policies are data, not code; cannot be patched at runtime except via OPA's own APIs. | ❌ Policies are TypeScript in the application bundle; a code deploy silently changes policy. |
| Auditor readability | ✅ Rego is a domain-specific policy language; non-engineer compliance staff can author/review. | ⚠️ Policies are split between `policies.ts` (display Rego) and `opaEvaluate()` (executed TS); auditors must read both and reconcile drift. |
| Fail-closed semantics | ✅ OPA `default allow = false` is a language-level guarantee. | ✅ Already enforced — `opaEvaluate()` returns DENY on insufficient role (`index.ts:242-246`) and on reserve ratio < 110% (`index.ts:264-272`). Governor DENY cannot be overridden by AI (`index.ts:331`). |
| Tamper resistance | ✅ Rego bundle can be signed and verified by OPA's bundle signing. | ❌ Policies ride in the Next.js bundle; integrity depends on deploy pipeline. |
| Hot-reload governance | ✅ OPA bundle API supports signed, versioned hot-reload. | ⚠️ `policies.ts` header claims "multisig-gated hot-reload" but the executed logic in `opaEvaluate()` is not hot-reloadable — only the display Rego is. |

**Key risk if Option B is chosen without remediation:** the `policies.ts` ↔ `opaEvaluate()` drift (§1.3) means an external auditor reviewing the Rego strings would form an inaccurate picture of enforced policy. This is a documentation-integrity hazard, not an execution-safety hazard (the Governor is fail-closed either way).

---

## 4. Operational complexity

| Dimension | Option A — real OPA | Option B — in-process TS |
|---|---|---|
| New service to run | +1 sidecar (OPA server, port 8181) OR embedded `@open-policy-agent/opa` WASM bundle in-process. | None. |
| New packaging artifact | Rego bundle (.tar.gz of `.rego` files) with signature. | None. |
| Latency budget | Sidecar: ~2-5ms per query over localhost; embedded WASM: ~1-3ms. | <0.5ms (in-process TS). |
| Health monitoring | OPA process health + bundle freshness + decision log shipping. | None beyond Governor's own health. |
| Skill requirement | Rego proficiency for policy authors. | TypeScript proficiency (already on team). |
| Serverless fit | Sidecar does **not** fit Vercel/serverless; embedded WASM bundle does. | Native fit. |

---

## 5. Resilience and failure-mode analysis

| Failure mode | Option A | Option B |
|---|---|---|
| Policy engine unavailable | OPA sidecar down → Governor must fail-closed (DENY) with a timeout. Requires explicit circuit breaker. | N/A — engine is in-process; cannot fail independently of the Governor. |
| Malformed policy | OPA rejects at bundle load time; Governor refuses to start with stale bundle. | Syntax error in `policies.ts` is a build-time TypeScript error (if typed) — but `policies.ts` is a free-form string field, so malformed Rego compiles fine and is silently never executed. |
| Timeout behaviour | OPA query timeout → Governor DENY + constitutional violation logged (existing 50ms `withTimeout` in `index.ts:421` applies). | 50ms `withTimeout` already applies (`index.ts:421-427`); fail-closed on timeout. |
| Drift between displayed and executed policy | Eliminated — Rego IS the executed logic. | **Persists unless remediated** (see §8). |

---

## 6. Deployment and infrastructure implications

**Option A (sidecar):** requires a long-running OPA process alongside the Next.js app. Incompatible with Vercel serverless; would force a containerised deployment (Fly.io, Railway, ECS). Adds a new TLS surface (localhost:8181) and a bundle-distribution path (signed `.tar.gz` from a CI artifact bucket).

**Option A (embedded):** the `@open-policy-agent/opa` package compiles Rego to WASM and runs it in-process via `node:vm`. This fits serverless. Bundle size adds ~5-10MB to the deployment. No new process, no new port.

**Option B:** no infrastructure change. The Governor continues to run inside the Next.js route handler. The only mandatory change is documentation/naming (§8).

---

## 7. Data integrity and event-ordering implications

OPA is a synchronous, request-scoped decision point — it does not own state, emit events, or participate in ordering. Neither option changes the Loom hash chain (`src/lib/sgtx/event-spine/`), the canonical transaction-state machine, or the NATS/Inngest event layer (see ADR-NATS).

The one integrity concern: if Option A is chosen, every Governor decision should record the **OPA bundle revision hash** in the `GovernorDecision` audit row, so the Loom-anchored decision is reproducible against the exact policy version that produced it. Option B should record the application bundle hash (already implied by deploy metadata).

---

## 8. Migration and rollback approach

### Option A (if chosen)

1. Author real `.rego` files from the `content` strings already in `policies.ts` — the Rego syntax is already correct, this is largely a file-move.
2. Stand up OPA (sidecar or embedded) and load the bundle.
3. Replace the body of `opaEvaluate()` with an OPA SDK call: `opa.evaluate(input)`.
4. Run shadow mode for 2 weeks: call OPA, compare verdict to the legacy TS function, log mismatches to `GovernorDecision.auditNotes`.
5. Cutover when mismatch rate is 0%.
6. Rollback: revert `opaEvaluate()` to the TS body (kept in git history). The `policies.ts` Rego strings remain as the source of truth either way.

### Option B (if chosen) — mandatory remediation

1. **Reconcile the drift.** Either:
   - **B-rename:** delete the `content` Rego strings from `policies.ts`, rename the file to `policy-registry.ts`, rename each entry from `permissions.rego` → `permissions.policy.ts`. The Governor's executed logic (`opaEvaluate()`) becomes the single source of truth. **OR**
   - **B-execute:** keep the Rego strings as the source of truth and replace `opaEvaluate()`'s body with an embedded Rego evaluator call so the displayed policy IS the executed policy. (This converges with Option A-embedded.)
2. Add a header banner to the chosen file: `// SIMULATED OPA — no Rego engine; policies evaluated in-process by TypeScript. See ADR-OPA.`
3. Update `docs/ARCHITECTURE-CONFORMANCE.md` row #5 from "Simulated" to "Approved deviation (ADR-OPA)".
4. Rollback: revert the rename; the executed logic never changed.

---

## 9. Recommendation

**Recommend Option B (retain in-process TypeScript) with the mandatory remediation in §8.**

### Justification

1. **The Governor is already fail-closed.** `opaEvaluate()` returns DENY on insufficient role and on reserve-ratio breach; AI cannot override a Governor DENY (`index.ts:331`); the 50ms hard timeout fail-closes on slowness. The security posture does not depend on OPA being a separate engine.
2. **Serverless fit.** The platform is deployed on Vercel/serverless. A real OPA sidecar would force a containerised redeployment — a disproportionate cost for the PoC phase.
3. **The drift is the real risk, not the simulation.** Option B with the §8 remediation eliminates the drift hazard (the displayed policy matches the executed policy) at near-zero operational cost. Option A-embedded would also eliminate drift but adds ~5-10MB to the bundle and a Rego toolchain dependency for marginal gain at current scale.
4. **No execution path is unlocked by this decision.** Per `docs/ARCHITECTURE-CONFORMANCE.md` §"No bypass", the simulated OPA sits INSIDE the Governor pipeline and does not gate any mutation directly — Stage #12 (AUTHORIZED EXECUTION) does. A P2 architecture deviation here does not create a production-safety hole.
5. **Upgrade path preserved.** The Rego syntax in `policies.ts` is already correct. If a future audit or production-authorization gate mandates real OPA, the migration is a file-move + `opaEvaluate()` body swap (§8 Option A steps 1-3).

### Mandatory conditions attached to the recommendation

- The `policies.ts` ↔ `opaEvaluate()` drift **must** be reconciled (§8 remediation step 1) before this ADR is marked ACCEPTED. Accepting the deviation without reconciling the drift leaves an auditor-facing integrity defect.
- The `.rego` naming **must not** appear in any external-facing UI or API response (e.g., trust passport, admin policy viewer) without a clear "SIMULATED — not executed by a Rego engine" annotation.
- This ADR must be revisited before any production authorization of real payment/customs/cargo-release mutations that depend on a Stage #5 policy check.

---

## 10. Explicit decision required from the operator

**DECISION REQUIRED:** Does the operator (a) approve Option B — retain the in-process TypeScript OPA implementation as a documented architectural deviation, conditional on reconciling the `policies.ts` Rego strings with the `opaEvaluate()` executed logic so displayed policy and executed policy cannot drift — or (b) direct deployment of real OPA (sidecar or embedded Rego evaluator) per Option A before any further production-authorization milestones?
