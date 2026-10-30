# ADR-WasmEdge: Constitutional Execution Runtime

> **⚠️ COO MANDATE §8 CORRECTION (2026-10-30):** This ADR does NOT authorize a
> permanent replacement of WasmEdge. For the PoC phase, the in-process TypeScript
> simulation may remain **explicitly documented as a simulation**. For **full SGTX
> architecture conformance**, WasmEdge MUST be implemented as the actual
> constitutional execution runtime. Any proposed amendment to the authoritative
> architecture requires an explicit COO decision. This ADR remains PROPOSED.
>
> **Recommendation corrected:** Option B (retain in-process TS) is acceptable for
> the **PoC phase only**. Full conformance requires Option A (real WasmEdge). The
> previous draft's recommendation of Option B as the final position is corrected
> to: Option B is a temporary PoC-phase deviation, NOT a permanent substitution.

---

- **ADR number:** ADR-WasmEdge
- **Status:** PROPOSED — awaiting operator decision
- **Date:** 2026-10-29
- **Branch / commit:** `fix/p0-platform-key-ed25519` (`a8599c6`)
- **COO mandate:** B-4 — Architecture Conformance Decision Records
- **Authoritative pipeline stage:** #6 — WASMEDGE CONSTITUTIONAL ENGINE
- **Conformance classification:** P2 divergence (simulated)

---

## 1. Context — current implementation

Stage #6 of the SGTX authoritative pipeline (`… → OPA → WASMEDGE CONSTITUTIONAL ENGINE → AI / COMPLIANCE …`) requires a WasmEdge WebAssembly runtime hosting signed, immutable constitutional modules. The deployed implementation on `fix/p0-platform-key-ed25519` does **not** run WasmEdge. There is no `wasmedge` package in `package.json`, no `.wasm` bytecode anywhere in the repository, and no Wasm runtime invocation.

What exists instead is a **TypeScript shim that registers named `.wasm` modules but invokes plain TypeScript functions**:

### 1.1 Registered modules with `.wasm` names — but TypeScript bodies

`src/lib/sgtx/governor/index.ts` registers seven constitutional modules inside the Governor's evaluation pipeline:

```ts
// src/lib/sgtx/governor/index.ts:433-440
const modulePromises = [
  { name: "constitutional_rules.wasm", fn: () => constitutionalRules(moduleInput) },
  { name: "jurisdiction_matrix.wasm", fn: () => jurisdictionMatrix(moduleInput) },
  { name: "incoterms_engine.wasm",    fn: () => incotermsEngine(moduleInput) },
  { name: "fee_gate.wasm",            fn: () => feeGate(moduleInput) },
  { name: "dual_mode_gate.wasm",      fn: () => dualModeGate(moduleInput) },
  { name: "reserve_rules.wasm",       fn: () => reserveRules(moduleInput) },
  { name: "distressed_country_gate.wasm", fn: () => distressedCountryGate(moduleInput) },
  { name: "opa (rego)",               fn: () => opaEvaluate(moduleInput) },
];
```

Each `fn` is a TypeScript closure. For example, `constitutional_rules.wasm` resolves to:

```ts
// src/lib/sgtx/governor/index.ts:89-100
function constitutionalRules(input: any): { verdict: Verdict; conditions: GovernorCondition[] } {
  // Fee bounds check (0.1% - 2.5%)
  if (input.feeRate != null) {
    if (input.feeRate < 0.001 || input.feeRate > 0.025) {
      return { verdict: "DENY", conditions: [{ condition_id: "fee_out_of_bounds", … }] };
    }
  }
  // A5 prohibition — no autonomous execution
  if (input.autonomous === true) {
    return { verdict: "DENY", conditions: [{ condition_id: "a5_violation", label: "A5 FORBIDDEN: Autonomous execution blocked at WASM compile time.", status: "unmet" }] };
  }
  return { verdict: "ALLOW", conditions };
}
```

The Governor header is candid that this is a simulation:

```ts
// src/lib/sgtx/governor/index.ts:2-5
// Simulates the Rust+Axum Governor in TypeScript:
// - OPA (Rego) policy evaluation → business rules, RBAC, dual-mode
// - WasmEdge constitutional modules → fee bounds, jurisdiction, incoterms, dual_mode
```

### 1.2 Hashed module registry — but the hash is over the *name string*, not bytecode

`src/lib/sgtx/governor/wasm-modules.ts` maintains a `WasmModule` registry with `hash`, `signedBy`, `loadedAt`, `status`, and `history` fields that *look* like a real Wasm module registry. The hash computation is:

```ts
// src/lib/sgtx/governor/wasm-modules.ts (INITIAL_MODULES)
hash: "sha256:" + createHash("sha256").update("sgtx-constitutional_rules-v1.0.0-immutable").digest("hex"),
```

The SHA-256 is computed over the **string** `"sgtx-constitutional_rules-v1.0.0-immutable"` — i.e., the concatenation of the module name and version. There is no `.wasm` bytecode to hash. Two different bytecode blobs compiled from the same name+version would produce the same "hash". The `sizeBytes` field (e.g., `184320`) is a hardcoded cosmetic constant.

The file's header describes a hot-reload procedure involving NATS, IPFS/OCI mirrors, and Ed25519 signature verification — none of which is wired up (there is no NATS package; see ADR-NATS):

```ts
// src/lib/sgtx/governor/wasm-modules.ts:9-22
// Hot-reload of WASM modules via NATS subject `constitutional.modules.update`.
// …
// Hot-reload procedure (Part 1.3.5):
//   1. Publish new module bundle hash on NATS `constitutional.modules.update`
//   2. Subscriber downloads the bundle from the IPFS/OCI mirror
//   3. Verify Ed25519 signature against Platform Governance Authority key
//   4. Verify SHA256 matches the announced hash
//   …
```

### 1.3 The A5 "compile-time" guarantee is actually a runtime check — the most important finding

The `constitutionalRules()` function (§1.1) returns DENY when `input.autonomous === true` with the label **"A5 FORBIDDEN: Autonomous execution blocked at WASM compile time."** This label is misleading. In a real WasmEdge deployment, the A5 prohibition would be a **compile-time guarantee**: the constitutional module's bytecode would simply not export any function capable of autonomous execution, so the question "is this autonomous?" could not even be posed to the module. A compromised Governor process could not bypass it because the function would not exist in the module's export table.

In the current TypeScript simulation, the A5 check is a **runtime `if` branch** inside the Governor's own process. A compromise of the Governor process (e.g., monkey-patching `constitutionalRules` at runtime, or replacing the `modulePromises` array) would bypass it. The label claims a compile-time guarantee that the implementation does not provide.

### 1.4 The 50ms timeout is a `Promise.race`, not a WasmEdge hard timeout

```ts
// src/lib/sgtx/governor/index.ts:421-427
const MODULE_TIMEOUT_MS = 50;
function withTimeout<T>(promise: Promise<T>, moduleName: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error(`Constitutional module ${moduleName} exceeded ${MODULE_TIMEOUT_MS}ms hard timeout — treated as DENY`)), MODULE_TIMEOUT_MS)
    ),
  ]);
}
```

`modules/distressed-country-gate.ts:246` documents this as a timeout that "mirrors WasmEdge hard timeout behaviour". It is a JavaScript `Promise.race` — fail-closed, but enforced by the same Node.js event loop that runs the Governor, not by an external sandbox.

---

## 2. Blueprint requirement

Stage #6 mandates **WasmEdge as a real WebAssembly runtime** hosting seven constitutional modules (`constitutional_rules.wasm`, `jurisdiction_matrix.wasm`, `incoterms_engine.wasm`, `fee_gate.wasm`, `distressed_country_gate.wasm`, `dual_mode_gate.wasm`, `reserve_rules.wasm`). Conformance matrix row #6 (`docs/ARCHITECTURE-CONFORMANCE.md`) classifies the current state as **Simulated (in-process TS named `.wasm`)** — a P2 divergence.

---

## 3. Security and governance consequences

| Dimension | Option A — real WasmEdge | Option B — retain in-process TS |
|---|---|---|
| Sandbox isolation | ✅ A compromised Governor process cannot tamper with module bytecode or bypass exports — wasm runs in its own memory space. | ❌ Modules are TypeScript in the Governor's own process; a runtime compromise (monkey-patch, prototype pollution) can bypass any check. |
| A5 autonomous-execution prohibition | ✅ Compile-time: the wasm module simply does not export an autonomous-execution function. The guarantee is structural, not conditional. | ❌ Runtime `if (input.autonomous === true) return DENY` (`index.ts:96-98`). The label claims "WASM compile time" — this is **not** what the implementation provides. |
| Module immutability | ✅ Bytecode is fixed; `hash` in the registry is over actual bytes; signature verification is meaningful. | ❌ `hash` is over the name string (`wasm-modules.ts` INITIAL_MODULES). Two different bytecode blobs with the same name+version produce the same hash. |
| Reproducibility of verdicts | ✅ Same `.wasm` + same input → same output, forever, across machines. | ⚠️ Same TypeScript + same input → same output, but the executed code is the live Next.js bundle, which changes per deploy. |
| Tamper-evident hot-reload | ✅ Ed25519-signed bytecode bundles; signature verification is real. | ❌ Hot-reload procedure described in `wasm-modules.ts:9-22` is documentation only — no NATS subject, no IPFS/OCI mirror, no signature verification code path. |
| Fail-closed on timeout | ✅ WasmEdge host enforces hard timeout outside the guest. | ⚠️ `Promise.race` in `index.ts:421-427` fails closed but is enforced inside the same Node event loop as the Governor. |

**Key risk if Option B is chosen:** the A5 "compile-time" claim in `index.ts:97` is false advertising. An auditor reading the label would conclude the platform has a structural autonomous-execution prohibition; in reality it is a runtime `if` branch. This must be corrected regardless of which option is chosen.

---

## 4. Operational complexity

| Dimension | Option A — real WasmEdge | Option B — in-process TS |
|---|---|---|
| New runtime | +1 WasmEdge host process (or embedded `wasmedge-quickjs`/`wasmtime` Node binding). | None. |
| Module authoring | Constitutional logic must be rewritten in a wasm-compilable language: Rust, AssemblyScript, or TinyGo. The current TS implementations in `index.ts:89-280` are reference logic, not compilable as-is. | None — current TS is the implementation. |
| Build pipeline | `cargo build --target wasm32-wasip2` (or equivalent) + bytecode signing + registry upload. | None. |
| Latency budget | WasmEdge cold start ~5-15ms per module; warm ~0.1-1ms. With 7 modules per Governor decision, adds ~5-50ms to the critical path (within the 50ms module timeout budget per module, but aggregate budget needs revisiting). | <1ms per module (in-process TS). |
| Skill requirement | Rust/AssemblyScript + WasmEdge ops. | TypeScript (already on team). |
| Serverless fit | Embedded Wasmtime/WasmEdge Node binding fits serverless; sidecar does not. Cold-start cost is real. | Native fit. |

---

## 5. Resilience and failure-mode analysis

| Failure mode | Option A | Option B |
|---|---|---|
| Runtime crash | Wasm trap → Governor catches, returns DENY + constitutional violation. Existing `withTimeout`/catch logic in `index.ts:447-453` applies. | TS exception → same catch path (`index.ts:447-453`). Same fail-closed behaviour. |
| Bytecode tampering | Detected by hash + signature verification at load time; tampered module refuses to load → Governor DENYs all decisions until restored. | N/A — no bytecode to tamper with; risk is Governor-process tampering instead. |
| Timeout | WasmEdge host enforces hard timeout from outside the guest; cannot be circumvented by a buggy/slow module. | `Promise.race` enforces timeout from within the same event loop; a module that blocks the event loop (e.g., synchronous infinite loop) would **also** block the timeout timer. This is a real resilience gap. |
| Memory exhaustion | Wasm guest is memory-capped by the host; a misbehaving module cannot OOM the Governor. | A TS module that allocates unboundedly can OOM the Node process. |
| Hot-reload corruption | Signed bundle + hash verification prevents loading a poisoned module. | No real hot-reload exists; the documented procedure in `wasm-modules.ts:9-22` is aspirational. |

---

## 6. Deployment and infrastructure implications

**Option A (sidecar):** WasmEdge as a sidecar process communicating over stdin/stdout or a local socket. Incompatible with Vercel serverless. Forces containerised deployment.

**Option A (embedded):** `wasmedge-quickjs`, `wasmtime-node`, or `@wasmer/wasm` Node bindings run wasm in-process. Fits serverless but adds ~10-20MB to the deployment and a cold-start cost. Module bytecode loaded from disk at boot.

**Option B:** no infrastructure change. The Governor continues to run inside the Next.js route handler. Mandatory changes are documentation/label corrections (§8).

---

## 7. Data integrity and event-ordering implications

WasmEdge, like OPA, is a synchronous, request-scoped decision point. It does not own state, emit events, or participate in event ordering. Neither option changes the Loom hash chain or the canonical transaction-state machine.

One integrity concern specific to WasmEdge: the `GovernorDecision.moduleVersions` field (returned in `GovernorResponse`, `index.ts` GovernorResponse interface) currently records the **name+version string** for each module (e.g., `constitutional_rules: v1.0.0-immutable`). If Option A is chosen, this field should instead record the **bytecode hash** so each Loom-anchored decision is reproducible against the exact bytecode that produced it. The current `moduleVersions` cannot provide this because the "hash" in `wasm-modules.ts` is over the name string.

---

## 8. Migration and rollback approach

### Option A (if chosen)

1. Pick a wasm target language (Rust recommended for the constitutional modules given the A5 compile-time guarantee requirement).
2. Port each of the 7 TS functions in `index.ts:89-280` to Rust, preserving exact verdict semantics. Use the TS implementations as the executable spec.
3. Compile to `wasm32-wasip2`; sign the bytecode with the Platform Governance Authority Ed25519 key (the same key remediated on this branch, `src/lib/sgtx/crypto/platform-key.ts`).
4. Replace `fn: () => constitutionalRules(moduleInput)` with `fn: () => wasmedge.invoke("constitutional_rules.wasm", moduleInput)`.
5. Shadow-run for 2 weeks: invoke both the TS and wasm versions, log verdict mismatches to `GovernorDecision.auditNotes`.
6. Cutover when mismatch rate is 0% for 14 consecutive days.
7. Rollback: revert the `fn` bindings to the TS closures. The TS implementations are kept in git history as the executable spec.

### Option B (if chosen) — mandatory remediation

1. **Fix the A5 label.** In `index.ts:97`, change the condition label from `"A5 FORBIDDEN: Autonomous execution blocked at WASM compile time."` to `"A5 FORBIDDEN: Autonomous execution blocked at runtime by Governor policy (compile-time enforcement not yet deployed — see ADR-WasmEdge)."`. This is the single most important correction.
2. **Fix the hash semantics.** Either (i) rename `WasmModule.hash` to `WasmModule.nameHash` and add a comment that no bytecode exists, or (ii) compute the hash over the TypeScript source of the function (via `fn.toString()`) so the registry at least reflects executed-code identity.
3. **Fix the registry header.** Update `wasm-modules.ts:1-30` to state explicitly that the NATS/IPFS/Ed25519 hot-reload procedure is **aspirational documentation**, not implemented. Reference ADR-WasmEdge and ADR-NATS.
4. **Fix the timeout comment.** In `modules/distressed-country-gate.ts:246` and `index.ts:421-427`, annotate that the 50ms timeout is a `Promise.race`, not a WasmEdge host-enforced hard timeout, and document the event-loop-blocking gap (§5).
5. Update `docs/ARCHITECTURE-CONFORMANCE.md` row #6 from "Simulated" to "Approved deviation (ADR-WasmEdge)".
6. Rollback: revert the label/comment changes. Executed logic is unchanged.

---

## 9. Recommendation

**Recommend Option B (retain in-process TypeScript) for the PoC phase, with the mandatory remediation in §8 and an explicit production-authorization upgrade trigger.**

### Justification

1. **The simulation is fail-closed and behaviourally correct.** All seven modules return DENY on their respective violation conditions; the 50ms timeout fail-closes; the Governor DENY cannot be overridden by AI (`index.ts:331`). The security posture for the PoC and the read-only TradeTrust PoC is adequate.
2. **No execution path is unlocked by the simulation.** Per `docs/ARCHITECTURE-CONFORMANCE.md` §"No bypass", Stage #12 (AUTHORIZED EXECUTION) gates all mutations independently. The WasmEdge simulation sits inside the Governor; a defect here does not directly authorise a payment, customs submission, or cargo release.
3. **The A5 compile-time guarantee is the real loss — but it is not yet required for read-only operation.** The TradeTrust PoC explicitly enforces `execution.transactionsSent=false`, `releaseAuthorized=false`, `cargoReleaseAuthorization=NOT_GRANTED` (conformance row #12). No autonomous execution is possible today regardless of the A5 enforcement layer. The compile-time guarantee becomes mandatory only when the platform authorises real mutations.
4. **Cost is disproportionate for the PoC phase.** Porting 7 modules to Rust + compiling to wasm + signing + standing up the runtime is a multi-week effort. It is not justified while the platform is in read-only PoC.
5. **Upgrade path preserved.** The TypeScript implementations in `index.ts:89-280` are an executable spec. A future wasm port has a deterministic reference to validate against.

### Mandatory conditions attached to the recommendation

- The A5 label correction (§8 step 1) is **non-negotiable**. The current label is materially false; it must be corrected before this ADR is marked ACCEPTED, regardless of which option is chosen.
- The `wasm-modules.ts` hash semantics (§8 step 2) and hot-reload procedure documentation (§8 step 3) must be corrected to remove the implication that bytecode-level integrity is enforced.
- **Production-authorization upgrade trigger:** before any production authorization of real payment/customs/cargo-release mutations (i.e., before Stage #12 transitions from `transactionsSent=false` to `transactionsSent=true` for any real trade), Option A MUST be deployed. The A5 compile-time guarantee is a precondition for autonomous-execution-risk acceptance.

---

## 10. Explicit decision required from the operator

**DECISION REQUIRED:** Does the operator (a) approve Option B — retain the in-process TypeScript WasmEdge simulation as a documented architectural deviation for the PoC phase, conditional on (i) correcting the materially false A5 "compile-time" label in `index.ts:97`, (ii) correcting the `wasm-modules.ts` hash semantics and hot-reload documentation, and (iii) accepting that Option A deployment becomes a **mandatory precondition** before any production authorization of real autonomous-execution-capable mutations — or (b) direct immediate deployment of real WasmEdge (embedded runtime or sidecar) per Option A before the platform exits read-only PoC status?
