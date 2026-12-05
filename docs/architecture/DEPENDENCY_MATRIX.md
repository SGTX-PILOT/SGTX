# SGTX — Dependency & Compatibility Matrix

**Document:** DEPENDENCY_MATRIX.md
**Phase:** PHASE 0
**Policy (mandate §5):** do not upgrade indiscriminately. For each significant dependency: verify latest stable → compatibility → advisories → licence/maintenance → migration notes → pin tested version → full test suite. No alpha/beta/RC in production dependencies without an approved ADR.

## 1. Current dependency inventory (measured from `package.json` at `8d4a317`)

### Runtime core

| Package | Declared | Notes / risk | Target (mandate) | Action |
|---|---|---|---|---|
| `next` | `^16.4.2` (16.4.2 installed) | App Router + Turbopack dev; standalone build configured | 16.5.x preferred | Evaluate 16.5.x in PHASE 1 after CI green; pin exact |
| `react` / `react-dom` | `^19.0.0` | RSC usage uneven (heavy client monoliths) | 19.3.x | Evaluate; pin |
| `typescript` | `^5` | **CI typecheck currently FAILING** | 7.0 only if fully compatible; else latest supported stable | PHASE 1: fix errors on current major; do not jump majors mid-remediation |
| `tailwindcss` | `^4` | OK | 4.x | Keep |
| `@prisma/client` + `prisma` | `7.9.1` (exact) | 3 parallel schema files; libsql adapter | Preserve Prisma 7 latest patch; **no Prisma 8 RC** | Keep 7.9.x; consolidate schemas (PHASE 4) |
| `@prisma/adapter-libsql` | `7.9.1` | Turso path | — | Keep |
| `zod` | `^4.6.7` | OK | Zod 4 | Keep |
| `@tanstack/react-query` | `^5.82.0` | OK | — | Keep |
| `@tanstack/react-table` | `^8.21.3` | OK | — | Keep |
| `@trustvc/trustvc` | `2.15.4` (exact) | Real eBL verify SDK (read-only PoC); 3 patched transitive deps | Preserve; production use needs provider/legal review | Keep pinned; PHASE 8/14 legal gate |
| `@noble/ed25519` | `^3.1.0` | Real signing path **exists but unused by Governor** | Required for real Loom signatures | PHASE 5: wire it |
| `inngest` | `^4.21.1` | Background jobs; **not** an outbox | — | Keep; outbox is new work (PHASE 4) |
| `@sentry/nextjs` | `^11.9.0` | Error reporting | OTel-compatible observability target | Keep; add OTel in PHASE 13 |
| `@neondatabase/serverless` | `^1.2.0` | Postgres path option | PostgreSQL authoritative target | Keep for PG connectivity |
| `@libsql/client` | `^0.18.0` | Turso/libsql | — | Keep |
| Radix UI primitives | per-component ^1.x/2.x | shadcn foundation | — | Keep |
| `lucide-react` | (present) | icons | — | Keep |

### Explicitly absent (blueprint targets — to be introduced in their phases, not before)

| Capability | Target per mandate §5 | Status |
|---|---|---|
| NATS + JetStream client (`nats` v2.x, server 2.15.x) | Event transport | ⚫ absent (PHASE 4/5) |
| Open Policy Agent 1.23.x + Rego evaluation | Policy engine | ⚫ absent (`.rego` files exist unevaluated) (PHASE 5) |
| WasmEdge 0.18.x runtime | Deterministic constitutional execution | ⚫ absent (PHASE 5) |
| Rust 1.100.x Governor service (axum/tokio/tower/serde) | Governor | ⚫ absent for Governor (Rust workspace = Brain OS only) (PHASE 5) |
| Redis/Valkey | Not required (local memory caching per platform standard; blueprint §4.1.6 mentions Valkey/Redis L1 — **decision**: in-memory cache acceptable until PHASE 13 scale review) | deferred |
| OpenTelemetry SDKs | Observability | ⚫ absent (PHASE 13) |

### Dev/test toolchain

| Tool | Declared | CI version | Notes |
|---|---|---|---|
| `vitest` | `^5.0.0` | (bun install) | Local: 145 pass / 39 skipped |
| `@playwright/test` | `^1.63.0` | 1.63.x installed in CI | Mandate baseline 1.65.x — evaluate in PHASE 1; 1 spec file only |
| `eslint` (via `bun run lint`) | — | bun 1.3.14 | Passes (0 errors) |
| Bun | `>=1.1.0` engines | CI pins **1.3.14** | Keep CI-pinned; verify local/CI parity |
| Node | `>=20` engines | CI uses setup-bun + npx tsc (Node 20/22 runner default) | Production runtime target Node 26 LTS — evaluate in PHASE 13 deployment review |

### Mini-services

| Service | Port | Runtime | Deps | Status at audit |
|---|---|---|---|---|
| `sgtx-ais-stream` | 3006 | Bun | none | running; `connected:false` (missing `AIS_STREAM_API_KEY`) |
| `sgtx-tradetrust-verifier` | 3005 | Bun | `@trustvc/trustvc 2.15.4`, core-js | down; fail-closes to `UNRESOLVED` |

## 2. Data-store matrix

| Store | Role (target) | Current role | Risk |
|---|---|---|---|
| SQLite (`db/custom.db`) | isolated tests only | **dev authoritative** (88.6k rows; integrity-guard snapshots) | Acceptable interim; must not become production store |
| Turso libsql | — | configured remote path (schema-turso) | Credential missing in sandbox env |
| PostgreSQL 18/19 | **authoritative transactional store** | schema-postgres maintained; not active in sandbox | Consolidation required (C-15) |
| In-process event bus | — | de-facto event mechanism | Replaced by NATS + outbox (PHASE 4/5) |

## 3. CI gate matrix (current definition → target)

| Gate | Current | Target |
|---|---|---|
| lint | hard gate ✅ | keep |
| typecheck | hard gate 🔴 FAIL | fix at cause; add memory-adequate runner |
| build | blocked upstream | green |
| prisma validate/generate | blocked upstream | green; single-schema pipeline |
| secrets-scan | ✅ | keep |
| mock-detector | ⚠️ conflict C-03 (local fail vs CI-recorded pass) | align script/pattern; exclude `placeholder=` attribute false-positives |
| registry-validate | 🚩 vacuous (0 tabs) | real validation over `PORTALS` (12/246); un-skip CERT-4/26 |
| tests (vitest) | blocked upstream; 39 skipped | green; skipped suites enabled |
| e2e (playwright) | blocked upstream; 1 spec | golden flows incl. synthetic C0 slice (PHASE 12) |

## 4. Compatibility watchlist (PHASE 1 entry checks)

1. TypeScript current-major error fixing vs mandate's TS 7.0 preference — sequence: green on ^5 first, then evaluate major bump with ADR.
2. Next 16.4.2 → 16.5.x minor bump after green; standalone build + `output: "standalone"` verify.
3. Playwright 1.63 → 1.65 baseline verification.
4. `@trustvc/trustvc` patched transitive deps — re-verify patches still apply at next bump.
5. Bun 1.3.14 (CI) vs local bun — lockstep.
