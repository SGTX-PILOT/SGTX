# SGTX P0.6.1 — WI-1 Dependency Graph and Implementation Sequence (Revised)

**Status: Preparation and controlled proof of concept; not production-authorized.**
**Revision:** 1 (P0.6.1), 2026-12-11. Revises P0.6 readiness report §11/§17 (WI-1 ordering).

---

## 1. Corrected order (mandatory)

**WI-1b → WI-1a → WI-1c → WI-1d**

| Step | Item | Class | Why this position |
|---|---|---|---|
| 1 | **WI-1b** — public-route identity-header removal (`src/proxy.ts`) | code-only, no dependencies | The spoofing channel must be closed at the perimeter BEFORE any gate is tightened. If gates were tightened first (P0.6 order), `authorizeTenant`/`requireAdmin` would still be deciding on attacker-controlled headers — the fail-closed rewrites would be evaluating untrusted inputs. Removing the untrusted identity headers first guarantees that every subsequent gate operates only on middleware-verified identity. Smallest, most isolated change; immediately testable. |
| 2 | **WI-1a** — fail-closed `authorizeTenant` / `requireAdmin` (`src/lib/sgtx/auth/caller.ts`) | code-only; depends on WI-1b | With untrusted headers removed, the helpers can safely become fail-closed: unauthenticated ⇒ `{ authorized: false, error: "Authentication required" }` in both helpers; role checks read only middleware-verified context; public API shape preserved. |
| 3 | **WI-1c** — fail-closed `requireGovernor` anonymous identity (`src/lib/sgtx/governor/require-governor.ts`) | code-only; depends on WI-1a | Unauthenticated caller ⇒ DENY (401) rather than deciding on body identity (`actorGtid` no longer consulted for anonymous callers). Builds on the fail-closed primitive established in 1a. |
| 4 | **WI-1d** — per-route remediation batches (population P2) | code-only per batch; depends on 1b+1a+1c | Only after the gate primitives are fail-closed are the per-route fixes meaningful. Batches run against stable primitives; each batch is independently gated (§4). |

Dependency graph:

```
[boundary verified: main 354439ed · branch e8719ce8 · PR #8 open/draft/unmerged]
   │
   ▼
WI-1b  identity-header REMOVAL on every path with no verified JWT (proxy.ts)
   │        │
   │        └─(independent, may proceed in parallel)── WI-3c Didit fail-closed
   │                                            WI-3b PSP code part
   │                                            WI-3a Inngest SDK migration
   ▼
WI-1a  fail-closed authorizeTenant / requireAdmin (caller.ts)
   ▼
WI-1c  fail-closed requireGovernor (require-governor.ts)
   ▼
WI-1d  batch 1 … batch N  (each batch: manual review + tests + tenant-scoping evidence + analyzer delta)
   ▼
WI-5   settlement redesign (needs WI-1a/b/c + real Governor gate)
WI-4   sandbox hardening per DP-9 + DP-8 alignment (needs WI-1; schema separately gated)
```

---

## 2. WI-1b specification — public-route identity-header removal

- **Trigger:** every request in which no valid JWT has been verified at the point of header consumption — public routes included, and any fall-through path that reaches a handler without verified identity.
- **Action:** REMOVE the untrusted identity headers entirely — minimum set: **`x-tenant-gtid`, `x-employee-id`, `x-role`, `x-mfa-verified`, `x-sgtx-payload`**. These are exactly the five headers the middleware injects on the verified-token path (verified at `proxy.ts` public branch injection, lines 1476–1482; the same set is injected on the authenticated path).
- **Removal means the header is ABSENT from the forwarded request** (the header is deleted before `NextResponse.next()`; downstream `req.headers.get(...)` returns null). **Setting a header to an empty string is NOT removal and is a defect** — an empty value is still present, still observable, and can pass lenient truthiness/parsing checks.
- **Unchanged:** the verified-token path on public routes (a valid bearer/session token present ⇒ middleware injects the five headers with verified claims — current behavior preserved); CRON_SECRET surfaces; non-public routes without valid JWT ⇒ 401 (existing).
- **Current-state evidence (V-23):** the public branch returns the ORIGINAL request when no valid token exists (`proxy.ts:1468-1486`) — client-supplied identity headers pass through unstripped to 566 PUBLIC route files (1,000 PUBLIC pairs).
- **Effect:** on 566 public route files, `getCaller()`-style identity reads become trustworthy-by-absence: without a verified JWT there IS no identity downstream.

## 3. WI-1a / WI-1c specifications

- **WI-1a:** unauthenticated ⇒ `{ authorized: false, error: "Authentication required" }` in `authorizeTenant` AND `requireAdmin`; role checks read only middleware-verified context; cross-tenant role escalation via spoofed headers eliminated; public API shape preserved. Routes that relied on anonymous access will start returning 401/403 — each such route is enumerated from population P2 and individually reviewed (accept-or-gate decision per route, recorded).
- **WI-1c:** unauthenticated caller ⇒ DENY (401) rather than deciding on body-supplied `actorGtid` (closes V-22); verified JWT identity always wins; routes legitimately callable without JWT (cron surfaces are CRON_SECRET-gated separately; webhook surfaces use their own sender authentication per WI-3) are enumerated and reviewed.

## 4. WI-1d specification — per-route remediation batches

- **Population:** the 591 mutating pairs / 548 route files of population P2 at `c3744b86` (machine-readable membership committed at `evidence/stage0/v2/c3744b86/populations.json`).
- **Manual review of EACH route's real authorization mechanism is mandatory.** No bulk conversion of all public routes to JWT-protected routes.
- **Preserved by design:** legitimate public reads (reference/documentation/health surfaces under the anonymous rate-limit budget) and independently authenticated webhook/provider routes (Inngest, PSP, Didit, CargoX/NAFEZA — authenticated by their own sender-verification mechanisms per WI-3, not by JWT).
- **Per route:** correct middleware class (PUBLIC→JWT where mutation), `authorizeTenant`/`requireAdmin`/`requireGovernor` as appropriate, DB-scoped `where` clauses (tenant-scoping evidence).
- **Per batch (mandatory gates, all three):**
  1. **route-specific tests** for every route in the batch (the exact authorization decision for each route, positive and negative cases);
  2. **tenant-scoping evidence** (DB-scoped queries demonstrated — no cross-tenant reads/writes);
  3. **before/after analyzer delta** (records.jsonl diff per recordId; the P2 population must shrink by exactly the batch's routes and grow nowhere else; CI gates G4/G5 enforce zero growth).
- **Rollout order:** public-no-signal first (highest risk), then header-identity, then JWT-no-gate; financial-perimeter members prioritized within batches.
- **Rollback:** per-batch reverts; every item is a single-commit code-only revert.

---

## 5. What this ordering forbids

- Implementing WI-1a before WI-1b (gates would trust unstripped attacker headers).
- Implementing WI-1d before 1a/1c (per-route fixes against fail-open primitives are unverifiable).
- Bulk JWT conversion of public routes (destroys legitimate public reads and webhook/provider surfaces; reviewed per route only).
- Any schema change (none required for WI-1); any provider change; any production access.
