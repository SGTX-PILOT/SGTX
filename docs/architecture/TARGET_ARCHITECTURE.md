# SGTX — Target Architecture (PHASE 0 Blueprint)

**Document:** TARGET_ARCHITECTURE.md
**Phase:** PHASE 0 — target-state definition (no code changes in this phase)
**Authority:** SGTX Complete Master Blueprint v21.0 (4 Dec 2026) incl. Part 31; Engineering Mandate (5 Dec 2026); Sections 3, 15, 16, 19, 25 preserved as canonical homes.
**Status of this document:** Proposed target for executive review. It does not supersede the master blueprint; where they differ, the v21.0 controlled consolidation prevails.

---

## 1. Non-negotiable identity (invariant in the target)

SGTX is a provider-neutral, sovereign-governed **coordination and evidence-orchestration layer**. It is not a marketplace, bank, custodian, customs broker, eBL issuer, insurer, or autonomous AI platform. JOZOUR, LLC is the operating company; SGTX is its governed project. Every target-state decision below preserves:

- System-of-record ownership of every institution (customs, ports, carriers, banks, eBL issuers, labs, PKI, insurers).
- The mandatory status line: *preparation and controlled proof of concept; not production-authorized*.
- The approved commercial model: per-deal JOZOUR facilitation, exporter/trader fee payer, **1.5% of agreed invoice value**, SGTX participation mandatory for agreed participants, CommissionLock as internal eligibility control (never custody), dispute states `NO_DISPUTE / PENDING_REVIEW / USER_DISPUTED`.

---

## 2. Canonical decision path (target runtime)

```
Human intent → AuthN/AuthZ (JWT + RBAC/ABAC + consent + tenant scope)
  → Governor (single enforcement point)
      → OPA (Rego: permission, scope, jurisdiction, constraints)
      → WasmEdge (bounded deterministic constitutional rules)
      → Decision merge → signed verdict (ALLOW | DENY | CONDITIONAL | ESCALATE | PENDING)
  → Loom append (SHA-256 chain + real Ed25519 platform signature; PQ migration-aware versioning)
  → Transactional outbox commit (same DB transaction as state change)
  → NATS JetStream publish (idempotent consumers, replay, DLQ)
  → Permitted connector action (scoped, consented, contract-backed) OR notification
```

**Interim posture (until PHASE 5):** the existing TypeScript Governor remains the single enforcement point; the Rust+Axum Governor, real OPA evaluation and real WasmEdge execution are PHASE 5 deliverables gated on this phase's approval chain. No parallel enforcement paths may be introduced in the interim — every new protected transition must call the existing governor.

---

## 3. Layered target architecture (15 layers)

| # | Layer | Target state | As-built gap (from AS_BUILT) |
|---|---|---|---|
| 1 | Presentation & portals | ONE registry (`portal-config.ts` canonical), one dispatcher, bespoke cockpit routes consume the same registry; design system from PHASE 2; i18n/RTL throughout; WCAG 2.2 AA | 3 surface sets, 2 registries, i18n absent in portal layer |
| 2 | Identity & tenant | Preserve JWT edge chain + ZITADEL OIDC; complete RBAC/ABAC, delegation, MFA/step-up everywhere, consent records | ABAC depth unverified; toggle UI not wired |
| 3 | Canonical trade domain | Section 25 phases 0–9; state vector + evidence/finality/reconciliation dimensions | Conformance E2E test missing |
| 4 | GTID / USTN services | Existing services preserved; native identifier preservation enforced in all adapters | OK core; documentation drift |
| 5 | Governor & policy | Rust+Axum service + real OPA + real WasmEdge; 89-gate registry becomes a decision input; 100% protected-transition coverage; fail-closed | TS simulation; 27.8% call coverage; dead imports |
| 6 | Evidence & documents | AFER pipeline: fact → competent authority → provenance/integrity/freshness/jurisdiction → versioned verdict; vault + revocation/supersession | Fragments only; no AFER engine |
| 7 | Workflow & lifecycle | Governor-validated state machine; exception states; recovery | Present but ungoverned edges |
| 8 | Loom | Real Ed25519 (noble) on every decision; versioned crypto profile; immutable corrections; chain-integrity tests | Fake signature; chain fork defect |
| 9 | NATS event transport | Real NATS JetStream; idempotent consumers; replay; DLQ | Simulated; in-proc bus |
| 10 | Institutional adapters | Standard adapter framework; 9-state lifecycle; read-only default; write requires permission + contract + consent; honest SIMULATED labels | Simulated set honest, but 7 misleading-claim defects |
| 11 | Financial obligations & fees | One fee policy source (1.5% ceiling, 0.03% floor); CommissionLock implemented; FeeLock preserved; external collection only | Dual policy layers conflict; CommissionLock missing |
| 12 | Reconciliation & exceptions | Unified exception framework (missing/delayed/duplicate/stale/conflicting evidence, failed hand-offs, expired docs, provider errors) | Partial (exception-engine exists; unification needed) |
| 13 | AI advisory (Brain OS + RIA) | Advisory-only, cited evidence, structured outputs, model registry, evals, safe fallbacks; mechanical A5 block | Mostly present; no central mechanical A5 block |
| 14 | Admin & control plane | Tenant/org management, policy admin (multisig), integration monitoring with truthful status | Admin panel shows fake "Connected" rows |
| 15 | Observability, security, resilience | OpenTelemetry traces, structured logs, metrics, correlation IDs; SIEM-ready audit events; backup/DR | Sentry+logger only; no OTel |

---

## 4. Data target

- **PostgreSQL as the single authoritative transactional store** (18 fallback acceptable if a critical dependency blocks 19). The three parallel schema files collapse to **one canonical schema + generated variants**, or a documented single-source pipeline; the live-table/model off-by-one is reconciled.
- **Transactional outbox** (`OutboxEvent` model + same-transaction writer + relay) — new, PHASE 4.
- **Loom** append-only; corrections as linked superseding events; per-USTN chains anchored at genesis; chain verification in CI.
- Document blobs in protected object storage; DB keeps hash + provenance + version + validity + revocation + consent scope.
- Retention/legal-hold fields on evidence and audit records.

## 5. Integration target (add-on model)

Every connector declares: institution/system identity, permitted use case, legal/contractual basis, customer consent, supported identifiers + native mapping, auth, schema version, event provenance, signature verification, idempotency, rate limits, timeouts, retry, DLQ, reconciliation, manual fallback, audit, capability state.

States (explicit, evidence-gated): `DISCOVERED → DOCUMENTED → DESIGNED → IMPLEMENTED → TESTED → SANDBOX_INTEGRATED → PRODUCTION_INTEGRATED → OPERATIONALLY_VALIDATED → PRODUCTION_AUTHORIZED`. Default mode read-only. Mocked connectors labeled `SIMULATED` in UI and API. A sandbox URL, HTTP 200, or doc page never advances state.

## 6. UX target

Premium restrained enterprise cockpit (neutral light surfaces, high contrast, dense readable tables, evidence lineage always visible, no ambiguous green without source authority). One global shell; role-scoped workspaces; cross-portal USTN search; executive control tower; exception queue; decision centre; integration monitor with truthful states. WCAG 2.2 AA; logical CSS properties; Arabic RTL first-class; all user-facing strings through the localisation system.

## 7. Delivery gates (per mandate §9)

Phase-gated, one phase at a time, stop-and-approve. PHASE 1 entry criteria: this PHASE 0 report approved. PHASE 1 scope: restore CI green honestly (fix TS errors at cause; no suppressions), reconcile contracts, verify DB generation/migration, full pipeline green including Playwright.

## 8. Explicitly out of scope / prohibited in target

No production authorization; no live institutional integration without written permission + agreement + consent + approval; no fund custody; no customs filings; no eBL issuance/transfer; no autonomous AI execution; no new portals/tabs to represent integrations; no second workflow engine, cache, search, or analytics store without an approved ADR.
