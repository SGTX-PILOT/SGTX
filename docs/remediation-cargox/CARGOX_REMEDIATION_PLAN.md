# CargoX Remediation Plan — Corrective Remediation v1

**Prompt:** SGTX_CargoX_NAFEZA_Master_Developer_Execution_Prompt_v1.1.1.md (§12 deliverable 3)
**Date:** 8 November 2026 · **Branch:** `remediation/cargox-nafeza-corrective-v1`

## Completed

| Item | Finding | Evidence |
|---|---|---|
| ACID fabrication removed from all executable paths | C-01 | grep-clean HEAD; `acid.ts` + 10 tests |
| Correct CargoX ACI contract (endpoint/Bearer/multipart/schema) | C-02 | `cargox-client.ts`, `cargox-contract.ts` + 14 tests |
| Payment→customs auto-submission removed; state separation | C-03 | `oneclick.ts` + 9 regression tests |
| Fabricated NAFEZA endpoints/time-based CLEARED removed | C-04 | `nafeza.ts` + blocked-surface tests |
| eBL issue/transfer/surrender fail-closed 501; READ_ONLY_POC | H-01 | `dcsa/ebl/route.ts` |
| Governor actually invoked on oneclick-trigger + adapter submit | H-02 | both routes; live 401 probes |
| Tenant↔CargoX consent mapping model | H-02 | `CargoXCompanyConsent` (db-pushed) |
| Idempotency key + durable journal + UNKNOWN/RECONCILIATION_REQUIRED | H-03, Am.1 | `idempotency.ts`, `operation-journal.ts` + tests |
| Feature gating / kill switches (ACI, eBL, NAFEZA), fail-closed default | §6 | `integration-mode.ts` + 8 tests |
| Full USTN spec enforcement (ISO alpha-2, year window, normalization, SEQ) | H-02, Am.4 | `ustn-v18.ts` + 14 tests (**added this session**) |
| Truthful 501 containment on blocked surfaces (no fake 200/ok:true) | C-04, Am.2 | route fixes + 5 tests (**this session**) |
| Runtime schema mismatch (OneClickTrigger columns) fixed | new | `schema.prisma` + db push (**this session**) |
| Missing `await` on ETA PDF generation fixed | new | `eta/pdf-a3/route.ts` (**this session**) |
| Dashboard truth (OPA/WasmEdge/NATS/Loom/feed) | §7/§11 | `control-panel-data.ts` + live probe (**this session**) |
| Persistent test suites (mock-only) committed | §10/Am.-tests | 184 tests total; 145 PASS |

## Incomplete / PARTIAL

| Item | Status | What remains |
|---|---|---|
| Authenticated HTTP E2E over affected routes | BLOCKED (env) | Requires real JWT test credentials; service-layer coverage exists. Creating accounts is out of authorization scope. |
| Dashboard demo-content truth pass (non-governance rows) | PARTIAL | QES/ISO-20022/DB rows still carry demo metrics; follow-up content task |
| Full-repo typecheck + production build | BLOCKED (env) | 4 GB sandbox kernel OOM; run in ≥8 GB environment (`npx tsc --noEmit`, `npx next build`) |

## Blocked (provider prerequisites — see CARGOX_PROVIDER_BLOCKERS.md)

CargoX app approval (PB-1); OAuth credentials/scopes (PB-2); test company account (PB-3); company/inbox mapping (PB-4); test ACID from NAFEZA (PB-5); sandbox credits (PB-6); signing mechanism for `relayed_transaction.hash` (PB-7); final ACI send operation (PB-8); `X-Idempotency-Key` support (PB-9); webhook authentication contract (PB-10); HTTP 407 semantics (PB-11); NAFEZA API authorization (PB-12); production credentials/approval (PB-13); air-mode contract (PB-14).

## Backlog (tracked deferred — Amendment 3; production-blocking)

1. **F-05** — Replace publicly-derivable AES-GCM key with true public-key hybrid encryption. Owner: security engineering. Acceptance: no derivable key; encrypted-at-rest claim re-enabled only after tests.
2. **F-06** — Certificate revocation at serial-number level (not GTID). Owner: security engineering. Acceptance: serial-level CRL/OCSP checks tested.

## Additional backlog (non-blocking, prioritized)

3. Install/operate OPA + WasmEdge + NATS runtimes or descope their UI presence permanently (§7 — production-blocking until resolved).
4. Replace remaining demo health metrics with measured values (§11 residual).
5. Remove pre-existing `@ts-nocheck` from gov barrels/routes and close remaining type debt.
6. Wire admin Governor feed to real `GovernorDecision`/journal data instead of static samples.

## Release-gate summary

| Gate | Verdict |
|---|---|
| 0 — Repository and scope verified | **PASS** (preflight + addendum) |
| 1 — Unsafe behavior contained | **PASS** |
| 2 — Security and tenant isolation | **PASS** (service-layer; HTTP-authenticated E2E BLOCKED) |
| 3 — Provider contract readiness | **PARTIAL** — contract typed & validated; signing/send BLOCKED |
| 4 — Engineering verification | **PARTIAL** — tests/lint/scoped-tsc PASS; full build env-BLOCKED |
| 5 — Reviewable delivery | branch + PR (no merge, no deploy) |

**Overall status: `PREPARATION AND CONTROLLED PROOF OF CONCEPT — NOT PRODUCTION-AUTHORIZED`**
