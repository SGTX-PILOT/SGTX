# CargoX / NAFEZA Discrepancy Report — Corrective Remediation v1

**Prompt:** SGTX_CargoX_NAFEZA_Master_Developer_Execution_Prompt_v1.1.1.md (§12 deliverable 2)
**Date:** 8 November 2026
**Branch:** `remediation/cargox-nafeza-corrective-v1`
**Commits reviewed:** `ea65cbff` (audit baseline) → `34091f24` (prior-session remediation) → `01a1bb94` + `e9188253` (continuation session)
**Evidence rule:** every claim below was re-verified against the actual source at the stated commits. Prior-session claims were NOT accepted on trust (Prompt §3/§16).

Status labels: `PASS` / `FAIL` / `BLOCKED` / `NOT_TESTED` / `NOT_IMPLEMENTED` / `CONTAINED` / `PARTIAL` (Prompt §16). `CONTAINED` is never reported as `IMPLEMENTED`.

---

## 1. Critical findings

### C-01 — Fabricated ACID generation — **PASS** (fixed, independently verified)

| | |
|---|---|
| Baseline evidence | `ACID-${Date.now()}` in `gov/cargox.ts:79`, `gov/nafeza.ts:101`, `gov/index.ts:107`, `gov/oneclick.ts:322`, `gov/governor.ts:178-191`, `payment-orchestration/index.ts:136`, `packing/index.ts:702`, `gov/adapter-auth.ts:228-233` (all at `ea65cbff`) |
| Current state | Repo-wide grep at HEAD: **zero active fabrication sites** (remaining matches are comments documenting the removal). `gov/acid.ts` validates 19-digit NAFEZA strings (never integer-parsed), tracks `RECEIVED_PENDING_VALIDATION → FORMAT_VALIDATED …` provenance states with source/actor/evidence. |
| Tests | `tests/unit/gov/acid-validation.test.ts` (10 tests PASS): synthetic formats rejected, string preservation, non-19-digit rejection. |
| Residual | ACID *issuance* remains NAFEZA-authoritative; no test ACID exists (provider blocker PB-5). |

### C-02 — Incorrect CargoX endpoint and authentication — **PASS** (contained + typed contract)

| | |
|---|---|
| Baseline evidence | `POST /v3/shipments` + HMAC; three contradictory fabricated base URLs; `envelope-egypt-aci` had 0 matches repo-wide. |
| Current state | `gov/cargox-client.ts`: `POST {SGTX_CARGOX_BASE_URL}/api/v3/integrations/envelope-egypt-aci/`, `Authorization: Bearer`, `multipart/form-data` (`acid_number`, `documents`, `documents_metadata`, optional `company_id`/`inbox_id`), strict response parser (`gov/cargox-contract.ts`), 30 s timeout, journal + `UNKNOWN_RECONCILIATION_REQUIRED` on post-write uncertainty, **no simulated success without credentials**, no HMAC, no fake base URLs. |
| Live behaviour | Default `SGTX_CARGOX_ACI_MODE=DISABLED` → no network activity; blocked attempts logged. |
| Tests | `cargox-contract.test.ts` (14 PASS): endpoint path, Bearer/multipart fields, 19-digit ACID guard, 5 MB/100 MB limits, malformed-response rejection. `integration-mode.test.ts` (8 PASS). |
| Residual | **CONTAINED, not IMPLEMENTED**: signing of `relayed_transaction.hash` and the final send operation are NOT implemented (BLOCKED — PB-7/PB-8). No live call has ever been made (PB-1..PB-4). |

### C-03 — Unauthorized automated signing and one-click submission — **PASS** (fixed)

| | |
|---|---|
| Baseline evidence | `gov/oneclick.ts:178-440`: payment webhook auto-fired CargoX → NAFEZA → CBE; no `AWAITING_AUTHORIZED_SIGNATURE`; no hash-signing workflow. |
| Current state | Commercial payment state separated from customs-document state (`aciWorkflowState`); no payment-callback submission triggers; explicit C-03 state machine incl. `AWAITING_AUTHORIZED_SIGNATURE`; exporter's private key never collected/stored (non-custody rule preserved verbatim in the committed Prompt v1.1.1 §2). |
| Tests | `oneclick-governor-regression.test.ts` (9 PASS). |
| Residual | The provider-supported signing action itself is BLOCKED (PB-7). `AWAITING_AUTHORIZED_SIGNATURE` is a designed state — no live signing path exists. |

### C-04 — Fabricated NAFEZA authority and customs outcomes — **PASS** (fixed + hardened this session)

| | |
|---|---|
| Baseline evidence | Synthetic SAD/declaration/certificate endpoints; 180-minute timer set `CLEARED`; notifications "CargoX ACID ACCEPTED", "NAFEZA ACCEPTED", "Container release authorised". |
| Current state | `gov/nafeza.ts`: all former synthetic surfaces fail closed with truthful reasons; time-based clearance removed (`timeBasedClearance: "REMOVED"`); only authenticated authoritative evidence can update external state. |
| Hardened this session | `nafeza/certificate`, `nafeza/certificate/[id]` routes mapped blocked results into fabricated `ok:true` shapes (or crashed on `Buffer.from(undefined)`) — replaced with truthful **501 containment** (Amendment 2); unreachable success branches deleted. Verified by `blocked-surfaces.test.ts`. |
| Residual | No NAFEZA API contract exists (PB-12). NAFEZA remains authoritative; SGTX makes no direct-integration claim. |

## 2. High-priority findings

### H-01 — eBL operations — **CONTAINED** (by design; not implemented)

- `api/sgtx/dcsa/ebl/route.ts`: `issue_td`/`surrender` → **501** fail-closed; caller-supplied `carrierSignature` strings are not accepted as provider signing proof; `READ_ONLY_POC` mode per `SGTX_CARGOX_EBL_MODE` (default DISABLED).
- CargoX ACI and CargoX eBL remain separate surfaces/modes (`integration-mode.ts`).
- eBL transfer/surrender is **NOT_IMPLEMENTED** and must not become available merely because ACI is repaired (Prompt §5 H-01.8).

### H-02 — Tenant isolation and company authorization — **PARTIAL → strengthened**

Implemented (prior session, re-verified): `requireGovernor` actually invoked in `oneclick-trigger` and `adapters/[name]/submit` (401 + Governor); `CargoXCompanyConsent` model (`tenantGtid` unique, `PENDING_PROVIDER_CONFIRMATION` default, provider-confirmed scopes only); `GovOperationJournal`.

**Gap found this session and fixed (Amendment 4):** canonical USTN validation did not enforce the full specification — `parseUstnV18` accepted any two-letter "country" (e.g. `ZZ`) and any 2-digit year via an open sliding window (`99 → 2099`, `25 → 2125`). Fixed in `ustn-v18.ts`: ISO 3166-1 alpha-2 set enforced; year restricted to current/previous calendar year; positive sequence; canonical normalization (`normalizeUstn`: trim/uppercase/single-hyphen). 14 regression tests added. Governor GGOV0 denies malformed USTNs (never accepts ACIDs/envelope IDs as USTNs).

**HTTP-level evidence:** all 10 affected routes return 401 unauthenticated (live server probes, 8 Nov 2026). Authenticated-path HTTP E2E: **BLOCKED** — no test credentials exist and creating accounts is out of scope; covered at service layer by vitest instead.

### H-03 — Idempotency and reconciliation — **PASS** (fixed + hardened)

- Key derived from canonical request body only (UTC-second removed — the retry-defeating defect); `X-Idempotency-Key` is **not** claimed to be transmitted to CargoX (unconfirmed contract — PB-9).
- Durable `GovOperationJournal` (request fingerprints, duplicate suppression across restarts).
- **Amendment 1 implemented:** uncertain outcomes → `UNKNOWN_RECONCILIATION_REQUIRED` with preserved operational fingerprints; no blind retry; awaits explicit human authorization decision when no retrieval mechanism exists (`operation-journal.ts`, `cargox-client.ts`).
- Fixed this session: missing `logger` import (would ReferenceError on the retry path).

## 3. Tracked deferred findings (Amendment 3)

### F-05 — Blind encryption with a publicly derivable key — **BLOCKED** (deferred, tracked)

The AES-GCM envelope/marker encryption whose key is publicly derivable provides no real confidentiality. Corrective direction: true public-key hybrid encryption (recipient public key + ephemeral symmetric content key). **No encrypted-at-rest claim is made for affected fields.** Tracked in the remediation plan backlog; carried in `findings.json`; production-blocking.

### F-06 — Certificate revocation granularity — **BLOCKED** (deferred, tracked)

Revocation must operate at certificate serial-number level, not GTID level. Tracked identically; production-blocking.

## 4. Governance runtime truth (§7/§11)

| Component | Status shown | Truth |
|---|---|---|
| OPA | `not_configured` | Runtime NOT installed; Rego policies not executed; TS simulation — production-blocking |
| WasmEdge | `not_configured` | Runtime NOT installed; no .wasm binaries — production-blocking |
| NATS | referenced truthfully | NOT installed; Governor row no longer claims "Rust + NATS · all 7 gates live"; Governor itself is a real TypeScript in-process implementation |
| Loom | truthful | Fabricated "height 847,392" removed; described as TS hash-chain implementation |
| Governor feed | relabelled | `LIVE_GOVERNOR_FEED` → `SAMPLE_GOVERNOR_FEED`, UI: "Sample Governor Decisions (illustrative — not live)" |

Verified live: admin status API returns the corrected statuses (8 Nov 2026 probe).

## 5. Residual risks

1. Full-repo `tsc` and `next build` are **environment-BLOCKED** (4 GB sandbox kernel OOM) — scoped typecheck (0 errors) + full test suite stand in their place; a ≥8 GB environment should run `npx tsc --noEmit` and `npx next build` before merge.
2. Demo-content metrics remain in non-governance dashboard rows (e.g. QES "2,847 signatures today", "147 banks connected") — cosmetic demo data, not provider-connection claims; flagged for a follow-up content-truth pass.
3. Some gov barrels/routes retain `@ts-nocheck` (pre-existing, outside the remediation closure) — listed in the plan backlog.
4. CI/Vercel status: **NOT_VERIFIED** (no access from the sandbox).
