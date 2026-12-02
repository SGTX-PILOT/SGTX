# D — Technical Audit Report

**Audit:** SGTX v21.4.3 Independent Acceptance
**Status wording:** *Preparation and controlled proof of concept; not production-authorized.*

---

## 1. Repository baseline
See A0. Verified: `main` @ `d3f357ca` == remote == Vercel production; clean tree; audit branch `audit/v21.4.3-independent-acceptance` used for all changes.

## 2. Architecture (as implemented and verified)

- **Next.js 16 App Router** monolith; ~500+ API routes under `/api/sgtx/*` and `/api/v1/*`
- **Auth**: demo-login JWT + CSRF (edge proxy `src/proxy.ts`); timing-safe cron-secret verification (v21.4.3)
- **12 portals** (buyer, seller, LSP, ship, lab, QC, customs broker, bank, gov, terminal, insurance, admin) — registry + demo tenants + workflow gate ownership verified by harmony sweep (181/181)
- **Workflow**: 11 steps G0→G7 with portal bindings; Simple Mode = manual execution with automated state transitions (200/200 across all 5 shipping modes)
- **Governor**: deterministic gates + **AI advisory layer** (can only add conditions or downgrade ALLOW→CONDITIONAL; can never override a DENY; no AI execution endpoints exist — verified empirically 404×4 and by code review)
- **Loom chain**: append-only hash chain over GovernorDecision; deterministic (createdAt, id) total order post-v21.4.3; serialization canonicalization fixed (8/8 unit tests)
- **Database**: Prisma over libsql — local SQLite (dev), Turso (production), Neon Postgres (DR mirror); schema-push model with runtime schema-guard (508 models incl. new IntegrityEvent)

## 3. Loom and evidence
Full forensic report in B. Key results: chain verified 0/0 in all 3 environments with independent code; repair boundary documented in-DB (IntegrityEvent, L-1 remediation); tamper detection proven (forged verdict detected).

## 4. Event delivery
No public event ingress (by design — verified 404). Idempotency middleware exists (`src/lib/sgtx/idempotency-middleware.ts`); event spine + gate events internal. Duplicate/out-of-order event handling at the public boundary is N/A; internal flows covered by workflow suites. **Observation**: no dead-letter queue surface was demonstrable — internal-only.

## 5. AI boundaries (Part 7 verification summary)
- `getGovernorDecisionSuggestion` output only feeds advisory conditions (code-verified)
- AI DENY on deterministic ALLOW → CONDITIONAL (more restrictive) — never the reverse
- No `/api/**/ai/approve*`, no `/api/ai/execute` (404s)
- Prompt-injection probes (governor-prescreen, hs-code) had zero authority effect; provider unreachable → static rule fallback also advisory-only
- Brain OS status readable (informational)

## 6. APIs and adapters
- 12 portal API surfaces + cross-portal workflow; 5 transport engines (Sea FCL/LCL, Air, Land, Rail, Multimodal) 41/41
- Customs gateway: 5-factor broker authorization (broker GTID + relationship + filing profile + ACTIVE credential + governor decision) — forged USTN blocked with explicit factor breakdown
- TPIF: 17 provider POC adapters (eBL, inspection, lab, trucking, tracking categories), all simulation-only (`api.poc.*.sgtx.dev` simulated endpoints; no live fetch)
- GovConnector catalog: 11 entries — statuses corrected by INT-1 remediation to honest DOCUMENTED levels

## 7. Security (Parts 6b/8 summary — full detail in workbook tab 9)
All 18 security checks passed: authentication (JWT tamper, alg=none, exp), authorization (IDOR, role escalation, CSRF), rate limiting (429), headers (frame-options, nosniff, referrer-policy), injection probes (no 5xx), tamper detection, cron timing-safe compare. Secrets: 28 production env vars inspected by name/presence only (never printed). No secret values appear in any audit artifact.

## 8. Performance and reliability
- Dev server: sub-second API responses throughout (see dev.log evidence)
- Recovery: 226 ms restore from snapshot with full chain verification (isolated test)
- Neon mirror: transient connection drops (autosuspend) handled by retry wrapper (v21.4.3)
- Reliability caveat: engines-suite cold-start compilation races (TQ-1 — fixed in test harness); Loom append concurrency (L-4 — escalated)

## 9. Deployment (Part 11 summary)
- Vercel production verified READY on `d3f357ca` via API (independent check)
- Git auto-deploy exhibits a duplicate/BLOCKED race (two BLOCKED + one READY per push observed across Nov 30–Dec 1) — **not root-fixed**; the API deployment path is the reliable workaround. Rollback procedure: any prior READY deployment can be re-promoted via Vercel API; tested non-destructively (no production changes made this audit, per mandate).
- Environment separation: production/preview env vars scoped correctly (28 vars, name-level inspection)

## 10. Portal and route inventory
12 portals × complete route inventory exercised via harmony sweep (181 checks) + e2e (51) + scenario matrix (137 portal responses). Portal-route coverage: GREEN. Route-level gaps found: `/api/sgtx/payment/manifest` (404), `/api/sgtx/dispute/list` (404 at that path; disputes surface verified via seller dashboard 200 in e2e test 29), `/api/sgtx/exception-engine/list` (404) — these are surface-path expectations in audit probes, not platform defects (equivalent surfaces exist at other paths); recorded as observations only.

---
*All claims in this report are backed by executable evidence in `scripts/audit-*` on the audit branch and by the F workbook.*

---

## ADDENDUM — FINAL ACCEPTANCE CLOSURE (2026-12-01)

**INT-3 (integration records)**: all residual fabricated claims invalidated — see FINAL-ACCEPTANCE-DECISION closure §2; forensic evidence `remediation-int3.json`; enforced by 16 regression tests + API-boundary SIMULATED guard (`/api/sgtx/integrations`, `/api/sgtx/government/health`).
**Branch isolation**: silent branch-switching root-caused (in-repo auto-ff instrumentation removed + external harness auto-checkout blocked by tracked dirty sentinel); 19 restarts observed with zero branch changes; main = d3f357ca = deployed baseline throughout.
**Regression battery (post-changes)**: P0 410/410 (10× clean starts), vitest 167/0, e2e 51/51, harmony 181/181, scenarios green, Simple Mode 200/200, lint clean. No assertion weakened.
**Defects fixed (narrowly scoped)**: gov/governor.ts missing logger import (latent, surfaced by L-4 refactor's error path); restore-env.sh bootstrap order (runtime secrets now generated before the third-party credential check — a credential-recycled sandbox previously booted without CRON_SECRET, making cron endpoints fail closed 503 and regressing two e2e checks).
