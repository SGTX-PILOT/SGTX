# ADR-OPA: Open Policy Agent (OPA) / Rego Policy Engine

**Status:** PROPOSED — awaiting explicit COO decision
**Date:** 2026-10-30 (corrected per COO mandate §7 + §8)
**Supersedes:** prior ADR-OPA draft (commit `06760bd`) which described an unverified `@open-policy-agent/opa` + `node:vm` approach

---

## Context — Current Implementation

The SGTX Governor pipeline (Stage #5) requires OPA (Open Policy Agent) as the policy decision mechanism. The **current implementation is a simulation**: in-process TypeScript policy objects **named** like OPA/Rego policies but evaluated by hand-coded TypeScript.

**Source evidence:**
- `src/lib/sgtx/governor/policies.ts` — defines `permissions.rego`, `fee.rego`, `financing.rego`, `distressed.rego`, `multiship.rego` as TypeScript string constants. These strings are **never parsed by a Rego engine**.
- `src/lib/sgtx/governor/index.ts:231` — `opaEvaluate()` is a hand-coded TypeScript function, not an OPA/Rego evaluation.
- `src/lib/sgtx/governor/index.ts:433-440` — registered as `"opa (rego)"` in the pipeline module manifest.
- `src/lib/sgtx/governor/index.ts:331` — AI DENY cannot override Governor DENY (correct invariant, preserved).

**No OPA server, no Rego engine, no WebAssembly policy module exists.** The `.rego` naming is misleading — the displayed Rego strings and the executed TypeScript logic can drift without detection.

---

## Blueprint Requirement

The authoritative SGTX architecture pipeline (Blueprint v18) mandates:
```
... → GOVERNOR → OPA → WASMEDGE → ...
```

For **full SGTX architecture conformance**, OPA/Rego must be implemented as the **actual policy decision mechanism** — not simulated. This ADR does NOT authorize a permanent replacement of OPA (per COO mandate §8).

---

## Validated OPA Integration Proof of Concept (COO mandate §7)

A minimal isolated PoC was executed to validate the exact supported OPA integration approach, package, version, build process, and runtime.

### PoC environment
- OPA binary: **v1.4.2** (official `opa_linux_amd64` from `openpolicyagent.org`)
- Rego syntax: **Rego v1** (OPA 1.x — `if` keyword mandatory)
- Platform: Node.js v24.22.1, Linux x86_64

### PoC steps + results

| Step | Command | Result |
|------|---------|--------|
| 1. Install OPA | Download `opa_linux_amd64` v1.4.2 | ✅ `opa version` → Version: 1.4.2, Go 1.24.2 |
| 2. Write Rego policy | `package sgtx.example` with `default allow := false` + `allow if { input.role == "admin"; input.action == "read" }` | ✅ valid Rego v1 |
| 3. Compile to Wasm | `opa build -t wasm -e sgtx/example/allow example.rego -o bundle.tar.gz` | ✅ bundle.tar.gz (55KB), policy.wasm (139,165 bytes) extracted |
| 4. CLI evaluation (reference) | `opa eval -d example.rego -i input.json 'data.sgtx.example.allow'` | ✅ admin+read → `true`; user+read → `false`; admin+write → `false` |
| 5. JS SDK check | `npm install @open-policy-agent/opa` | ✅ installed v2.0.0 — but **exports `OPAClient` (HTTP client for OPA server), NOT `loadPolicy` (in-process Wasm)** |
| 6. In-process Wasm eval | `WebAssembly.instantiate(policy.wasm)` | ⚠️ requires OPA host import functions (`env` module: `opa_builtin`, `opa_malloc`, etc.) — raw instantiation fails without the import object |

### PoC conclusion

**The validated OPA integration approaches are:**

1. **OPA server sidecar (standard deployment model):** Deploy OPA as a server process. The SGTX app sends policy decision requests via REST API (`POST /v1/data/<path>` with input JSON). The `@open-policy-agent/opa` v2.0.0 SDK is an HTTP client for this model. This is the **officially supported** integration.

2. **Compiled Wasm + custom host (in-process):** Compile Rego policies to Wasm via `opa build -t wasm -e <entrypoint>`. Load the Wasm module in Node.js via the WebAssembly API, providing the required OPA host import functions. This requires a custom host implementation (the `@open-policy-agent/opa` v2.0.0 SDK does NOT provide in-process Wasm evaluation; the older v1.x `loadPolicy` API is no longer in v2.0.0).

**NOT validated / NOT supported:**
- `@open-policy-agent/opa` + `node:vm` — the v2.0.0 SDK does not use `node:vm`; it is an HTTP client. Describing it as an in-process Wasm evaluator is incorrect.
- Any approach that claims in-process Rego evaluation without either (a) an OPA server or (b) a custom Wasm host providing OPA's import functions.

---

## Option A — Deploy Real OPA

### A1: OPA Server Sidecar (recommended for full conformance)
- Deploy OPA v1.4.2+ as a sidecar container alongside the SGTX app.
- Author Rego policies in `.rego` files (Rego v1 syntax).
- SGTX app sends decision requests via `POST /v1/data/sgtx/<path>` with input JSON.
- Use `@open-policy-agent/opa` v2.0.0 SDK as the HTTP client, OR direct HTTP calls.
- OPA evaluates the Rego policies and returns structured JSON decisions.

### A2: Compiled Wasm + Custom Host (in-process)
- Compile Rego to Wasm: `opa build -t wasm -e <entrypoint> policy.rego -o bundle.tar.gz`
- Extract `policy.wasm` from the bundle.
- Implement a Node.js Wasm host that provides OPA's import functions (`opa_builtin`, `opa_malloc`, `opa_free`, `opa_print`, `opa_value_parse`, `opa_value_dump`, etc.).
- Load + evaluate the Wasm module via `WebAssembly.instantiate(wasmBytes, importObject)`.
- This eliminates the network hop but requires maintaining the host import implementation.

### Security and governance consequences
- **A1:** Policy decisions are enforced by a real Rego engine — no drift between displayed policy and executed policy. Network dependency (sidecar must be reachable). Decision latency adds a network round-trip (~1-5ms).
- **A2:** Same enforcement guarantee. No network dependency. Host import implementation must be correct + audited.

### Operational complexity
- **A1:** Medium — deploy + configure OPA sidecar, manage policy bundles, monitor OPA health.
- **A2:** High — implement + maintain the Wasm host import layer; version-track OPA Wasm ABI changes.

### Resilience and failure-mode analysis
- **A1:** If the OPA sidecar is unreachable, the Governor must fail-closed (DENY). Circuit breaker + retry policy needed.
- **A2:** In-process — no external dependency. Wasm module failure is caught by the host.

### Deployment and infrastructure implications
- **A1:** Additional container (OPA sidecar), resource allocation, network policy (app → sidecar only).
- **A2:** No additional infrastructure. Wasm module bundled with the app.

### Data integrity and event-ordering implications
- Policy decisions are synchronous in the Governor pipeline. Both options preserve ordering.

### Migration and rollback approach
- Migrate one policy at a time from in-process TS to Rego. Keep the TS simulation as a fallback during migration. Rollback = revert to TS simulation.

---

## Option B — Retain In-Process TypeScript (PoC Phase Only)

Retain the current in-process TypeScript policy implementation as an **explicitly documented simulation** for the PoC phase.

### Mandatory remediation (if Option B is chosen for PoC)
1. Reconcile the `policies.ts` Rego display-strings ↔ `opaEvaluate()` executed-logic drift: either delete the display strings and rename to `policies.ts` (remove `.rego` naming), OR execute via a real Rego evaluator.
2. Ban un-annotated `.rego` naming in external-facing UI/logs.
3. Document explicitly: "OPA is simulated. Policy decisions are TypeScript, not Rego. Full architecture conformance requires Option A."

### Limitation
Option B is **PoC-phase only**. Per COO mandate §8, full SGTX architecture conformance requires real OPA/Rego. Option B does NOT satisfy full conformance.

---

## Recommendation

**For the PoC phase:** Option B is acceptable as an explicitly documented simulation.

**For full SGTX architecture conformance:** Option A1 (OPA server sidecar) is recommended. The PoC validated that:
- OPA v1.4.2 compiles Rego to Wasm correctly.
- OPA CLI evaluates Rego policies correctly.
- The `@open-policy-agent/opa` v2.0.0 SDK is an HTTP client for the server model.
- In-process Wasm evaluation (A2) is technically possible but requires a custom host implementation that is NOT provided by the current official SDK.

**Upgrade trigger:** Option A1 becomes a mandatory precondition before production authorization of any autonomous-execution-capable mutation (Stage #12 transitioning from `transactionsSent=false` to `true`).

---


---

## Appendix — Repository Rego Policy Inventory (COO correction F)

A complete inventory of the Rego policies in the repository, their parse/compile status under a real OPA engine (v1.4.2), and their runtime-loading status.

### Inventory table

| # | File (core/governor/policies/) | Package | Size | `opa check` (Rego v1) | `opa check --v0-compatible` | Loaded at runtime? |
|---|-------------------------------|---------|------|----------------------|------------------------------|--------------------|
| 1 | `permissions.rego` | `sgtx.permissions` | 8,662 B | ❌ 21 errors (`if` keyword required) | ❌ fails | **NO** |
| 2 | `fee.rego` | `sgtx.fee` | 5,150 B | ❌ (`if` keyword required) | ✅ parses | **NO** |
| 3 | `financing.rego` | `sgtx.financing` | 6,119 B | ❌ 25 errors (`if` keyword required) | ❌ fails | **NO** |
| 4 | `distressed.rego` | `sgtx.distressed` | 5,006 B | ❌ (`not` keyword syntax error, line 102) | ❌ fails | **NO** |
| 5 | `multiship.rego` | `sgtx.multiship` | 4,066 B | ❌ (`if` keyword required) | ✅ parses | **NO** |
| 6 | `logistics.rego` | `sgtx.logistics` | 4,887 B | ❌ (`not` keyword syntax error, line 82) | ❌ fails | **NO** |
| 7 | `broker.rego` | `sgtx.broker` | 4,848 B | ❌ 24 errors (`if` keyword required) | ❌ fails | **NO** |
| 8 | `reserve.rego` | `sgtx.reserve` | 6,867 B | ❌ (`if` keyword required) | ✅ parses | **NO** |

### Compilation findings

- **Zero of eight** policies compile under current Rego (v1) syntax — all use the pre-1.0 rule syntax (`allow { ... }` without the mandatory `if` keyword).
- **Three of eight** (`fee.rego`, `multiship.rego`, `reserve.rego`) parse only with OPA's `--v0-compatible` flag (legacy mode).
- **Five of eight** fail even in v0-compatible mode; `distressed.rego` (line 102) and `logistics.rego` (line 82) contain genuine `not`-keyword syntax errors.
- **None of the eight files is loaded, parsed, or executed at runtime.** The only consumer is `src/app/api/sgtx/opa/policies/[name]/route.ts`, which reads file **content for display/serving via the policies API** — it does not compile or evaluate them.

### Executed-policy comparison (TypeScript vs. Rego)

The policies that actually execute are hand-coded TypeScript:

- `src/lib/sgtx/governor/index.ts:231` — `opaEvaluate(input)`: a simplified RBAC table (`actionPerms`) plus inline checks. This is what runs on every Governor decision.
- `src/lib/sgtx/governor/policies.ts` — embeds 8 `content` string blocks **named** after the .rego files (`permissions.rego`, `fee.rego`, ...). These embedded strings are **substantially shorter, divergent summarizations** (264–1,174 chars) of the standalone files (2,868–8,662 chars) — they are display-only content, never parsed by a Rego engine, and they do not match the standalone .rego files.

**Drift conclusion:** the authoritative-looking standalone Rego files (a) do not compile, (b) are never executed, and (c) differ from both the TS-embedded display strings and the actually-executed TypeScript logic. Three separate artefacts exist per policy name — the standalone .rego, the TS-embedded content string, and the executed TS logic — with no mechanism ensuring they agree. `src/lib/sgtx/security/index.ts` additionally makes claims such as "OPA Rego `permissions.rego` enforces RBAC" (lines 304, 447, 535, 612, 869) that are not true at runtime.

### Remediation implications (folded into Options A/B above)

- Under **Option A** (real OPA): all eight policies must be rewritten in valid Rego (v1 or v0-compatible), compiled (`opa build -t wasm` or loaded into an OPA server), and the executed decision must come from the engine — the TS `opaEvaluate` becomes a thin adapter. The `security/index.ts` claims become true or must be corrected.
- Under **Option B** (PoC-phase documented simulation): the misleading artefacts must be reconciled — either delete the non-compiling standalone .rego files and the divergent TS-embedded strings, or clearly mark both as non-executed documentation; `security/index.ts` claims must be corrected to past tense/aspirational; and the conformance matrix must state that policy execution is TypeScript only.


## Explicit Decision Required from the Operator

1. Choose **Option A1** (OPA server sidecar), **Option A2** (compiled Wasm + custom host), or **Option B** (retain in-process TS simulation for PoC).
2. If Option B: confirm the mandatory remediation (`.rego` naming reconciliation) is acceptable as a pre-ACCEPTANCE gate.
3. If Option A1 or A2: authorize the infrastructure work + timeline for real OPA deployment.
4. Confirm: OPA/Rego MUST be the actual policy decision mechanism for full conformance (per COO mandate §8). This ADR does NOT authorize a permanent replacement of OPA.

**DECISION REQUIRED:** Which OPA integration option does the operator approve, and on what timeline?
