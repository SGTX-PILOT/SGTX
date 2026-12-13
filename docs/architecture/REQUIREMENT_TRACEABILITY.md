# SGTX — Requirement Traceability Matrix

**Document:** REQUIREMENT_TRACEABILITY.md
**Phase:** PHASE 0
**Baseline:** Blueprint v21.0 (incl. Part 31) + Engineering Mandate (5 Dec 2026) + repository at `8d4a317` (source = GitHub main `354439ed`)
**Status legend:** 🟢 IMPLEMENTED (functional, DB-backed) · 🟡 PARTIAL · 🔴 SIMULATED · ⚫ MISSING · 🚩 DEFECT (exists but wrong/misleading)

Part 31 is controlling where it clarifies or supersedes historical passages. Section 25 remains the canonical workflow of record.

## A. Mandate capability domains (§7) → implementation

| ID | Requirement (mandate §7) | Canonical section | Status | Evidence (repo) | Owning phase |
|---|---|---|---|---|---|
| A.1 | Organisation registration + verification evidence | §4.3, Part 31.4 | 🟡 | join/onboarding flows, KYB models | 3 |
| A.2 | GTID assignment/management | §4.1 | 🟢 | `src/lib/sgtx/gtid`, identity services | — (preserve) |
| A.3 | Employee/user management, hierarchy, roles, delegation | §4.4, §4.9 | 🟡 | Employee, business-unit, approval-group models; ABAC depth unverified | 3 |
| A.4 | Service capabilities under one GTID (no identity multiplication) | §4.1.2 | 🟢 | tenant `service_capabilities`; FIN subtypes | — |
| A.5 | Consent records | §4.8 | 🟡 | consent purposes + privacy dashboard; enforcement partial | 3 |
| A.6 | Tenant isolation | §4.5 | 🟢/🟡 | edge JWT + golden-flow-8 test passes; deep matrix in PHASE 3 | 3 |
| B.1 | Trade request → RFQ → quote → acceptance → contract → lock | §25, §6–§9 | 🟢 | wizard, negotiation, contract sign endpoints | 6 (conformance) |
| B.2 | Regulatory snapshot at lock; USTN generation at authoritative lock | §5, §25 | 🟢 | USTN service + lock wiring | 6 |
| B.3 | Shipments/legs, evidence, milestones, delivery, acceptance | §12, §14 | 🟢 | milestone + delivery-acceptance screens/APIs | 6 |
| B.4 | Financial obligations, settlement reconciliation | §10, §13 | 🟡 | obligation graph, settlement orchestration | 9 |
| B.5 | Post-trade, claims/disputes, closure | §14, §5.10 | 🟡 | dispute packet, closure policy; fee-dispute dead buttons 🚩 | 6/9 |
| C | Multimodal logistics incl. RoRo C0 candidate (not forced ocean-container) | §12, Part 31.12 | 🟡 | roro module + (dead) roro screens 🚩; road/rail/air engines exist | 6/11 |
| D | Evidence mgmt: provenance, versions, validity, revocation, consent, retention | §5.4, Part 31.4 | 🟡 | document models + verification; no AFER engine | 7 |
| E | Institutional adapter framework + explicit lifecycle states | Part 31.7/31.14 | 🔴 | catalog lifecycle exists; adapters simulated; 7 misleading claims 🚩 | 8 |
| F | Government/customs jurisdiction packs; no universal customs endpoint | Part 31.11 | 🔴 | fail-closed NAFEZA; gov-gateway manufactures outcomes 🚩 | 8 |
| G | Ports/carriers/logistics reference correlation (no commands) | Part 31.7 | 🔴 | simulated adapters; AIS real-but-disconnected | 8 |
| H | eBL read-only verification, never issue/transfer | Part 31.10 | 🟡 | real TrustVC read-only verify (mini-service down at audit) | 8 |
| I | Bank/status correlation; no independent payment authority | Part 31.9 | 🔴 | synthetic bank gateways (honest labels); FIN "mandated banks" card 🚩 | 9 |
| J | Commercial fee engine: 1.5% trader/exporter; CommissionLock; dispute states | Part 31.9/31.18 | 🟡/🚩 | engine 0.03–1.5% ✓; second policy layer 0.1–2.5% 🚩; CommissionLock ⚫; 0.144% marketing 🚩 | 9 |
| K | Unified exception framework | §13 (recon), mandate §7.K | 🟡 | exception-engine + reconciliation modules; not unified | 6/9 |
| L | AI advisory within authority limits; A5 prohibited | §3.3, Part 31.5 | 🟡 | Brain OS/RIA present; no central mechanical A5 block | 10 |

## B. Governor / governance invariants (§4.2–4.4, Part 31.5)

| ID | Requirement | Status | Evidence | Owning phase |
|---|---|---|---|---|
| G1 | Every protected transition passes the Governor | 🟡 27.8% call coverage; 55 ungoverned DB-write routes; 503 dead imports | route census (AS_BUILT §3.3) | 5 |
| G2 | OPA policy-as-code evaluation | 🔴 simulated | 8 `.rego` files never evaluated | 5 |
| G3 | WasmEdge deterministic constitutional rules | ⚫ NOT_CONFIGURED | 0 wasm binaries | 5 |
| G4 | Signed explainable decisions + Loom audit | 🟡 chain real; signature fake 🚩 | `governor/index.ts:356-358` | 5 |
| G5 | Denial/conditional/hold/escalate preserved | 🟢 | verdict enums, decision panel | — |
| G6 | AI A1–A3 advisory only; A5 prohibited | 🟡 documented, not mechanically blocked | — | 10 |
| G7 | AFER evidence resolution | ⚫ fragments only | — | 7 |
| G8 | Transactional outbox + idempotent NATS consumers | ⚫ | 0 occurrences | 4 |
| G9 | Connector lifecycle evidence-gated | 🟡 catalog yes; state advancement rules not enforced in code | `integration-catalog` | 8 |

## C. UX/portal requirements (§8, Part 31.13)

| ID | Requirement | Status | Evidence | Owning phase |
|---|---|---|---|---|
| U1 | Portal registry = sole source of truth; no duplicate portals/tabs | 🚩 3 surface sets; 2 registries; numeric-vs-string ids | AS_BUILT §3.1 | 2/11 |
| U2 | Every nav item maps to role/capability + real feature; no dead-end tabs | 🟡 245/246 resolve; 5 dead fee-dispute buttons; PFI `collateral` mismatch | P0-C report | 11 |
| U3 | No misleading green status for unverified authority | 🚩 admin "● Connected" ×6; gov outcome randomizer | P0-B D1/D4 | 8/11 |
| U4 | Premium enterprise design system | 🟡 shadcn base present; monoliths; inconsistency | PHASE 2 scope | 2 |
| U5 | WCAG 2.2 AA + i18n + Arabic RTL | 🔴 i18n absent in portal layer; RTL partial | AS_BUILT §3.1 | 2 |
| U6 | Cross-portal USTN search + transaction context | 🟢 | universal search + USTN resolve | — |
| U7 | Exception queue, decision centre, integration monitor | 🟡 exists; truthfulness defects | admin/monitoring | 11 |

## D. Engineering-quality gates (§11) → current test evidence

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| Q1 | TypeScript check passes | 🔴 CI FAIL (run 47146663019); local repro OOM-blocked | §6 AS_BUILT |
| Q2 | Lint passes | 🟢 local + CI | 0 errors |
| Q3 | Build passes | ⚫ NOT RUN (CI skipped) | — |
| Q4 | Prisma validate/generate | ⚫ NOT RUN in dedicated CI stage | — |
| Q5 | Canonical registry validation meaningful | 🚩 vacuous pass (0 tabs) | `validateRegistry()` hardcoded ok |
| Q6 | Unit/integration tests pass | 🟢 local 145 pass / 39 skipped (incl. both registry suites) | vitest run |
| Q7 | E2E Playwright executes | ⚫ NOT RUN | 1 spec present |
| Q8 | No hidden skips / no lowered bar | 🚩 39 skipped tests; `describe.skip` on CERT-4/CERT-26 | tests/ |

## E. Blueprint structural map → repo conformance (selected)

| Blueprint section | Canonical home | Repo conformance |
|---|---|---|
| §3 Constitution (38 points, G1–G7) | `constitutional-foundation.ts`, governor modules | 🟡 points encoded in TS rules; WASM enforcement absent |
| §4 Identity/tenancy | identity, auth, onboarding | 🟡 (see A) |
| §5 USTN | `src/lib/sgtx/ustn` | 🟢 |
| §6–§14 Phases 1–8 workflows | trade, quote, contract, logistics, settlement modules | 🟢/🟡 conformance unproven |
| §15 Governor gates (matrix) | `gates-registry.ts` (89 gates) | 🚩 defined, not enforced |
| §16 Portals/registry | `portal-config.ts` + cockpit routes | 🚩 duplication (U1) |
| §17 Data model | 3×507-model schemas | 🟡 parity manual; off-by-one live tables |
| §19 State/evidence/finality | state-vector, closure-policy | 🟡 |
| §25 Absolute end-to-end workflow | cross-portal workflow modules | 🟡 no E2E conformance test |
| §30 Assurance/registers | readiness, production-readiness | 🟡 self-reported; needs evidence basis |
| Part 31 (all) | controlling | 🚩 conflicts C-01..C-09 (see CONFLICT_REGISTER) |

## F. Prioritized gap register (PHASE 0 output; drives PHASE 1+ planning)

| Prio | Gap | Phases |
|---|---|---|
| P0 | CI red (TypeScript) + all downstream gates skipped | 1 |
| P0 | Loom chain fork + fake decision signatures | 5 (interim guard in 1/4) |
| P0 | 7 misleading integration-claim defects (UI/API/seeds/randomizer) | 8 (truthfulness hotfix eligible in 1) |
| P1 | Governor coverage 27.8% + 503 dead imports + decorative gate registry | 5 |
| P1 | Fee policy conflict + CommissionLock missing + 0.144% marketing | 9 |
| P1 | Vacuous registry gate + skipped registry suites + stale counts | 1/2 |
| P1 | Portal duplication (3 surface sets, ~42k lines) + 10.9k dead UI | 2/11 |
| P1 | Dual-mode toggle not wired; 5 dead buttons | 11 |
| P1 | OPA/WasmEdge/NATS real implementations; outbox | 4/5 |
| P2 | i18n/RTL across portal layer | 2 |
| P2 | Schema consolidation (3 files) + table off-by-one | 4 |
| P2 | OTel observability | 13 |
| P2 | Dev key hardening; `ed25519:` prefix removal | 5/13 |

*Every row is evidence-linked to AS_BUILT.md §3–§8 and the three P0 sub-audit reports (Governor P0-A, Integrations P0-B, Frontend P0-C) preserved in this phase's report.*
