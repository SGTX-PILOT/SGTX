# CargoX / NAFEZA Service Documentation — Corrective Remediation v1

**Prompt:** SGTX_CargoX_NAFEZA_Master_Developer_Execution_Prompt_v1.1.1.md (§12 deliverable 8)
**Date:** 8 November 2026

## 1. CargoX Egypt ACI — envelope creation (implemented, gated, never executed live)

**Client:** `src/lib/sgtx/gov/cargox-client.ts` · **Contract/types:** `src/lib/sgtx/gov/cargox-contract.ts`

| Aspect | Value |
|---|---|
| Endpoint | `POST {SGTX_CARGOX_BASE_URL}/api/v3/integrations/envelope-egypt-aci/` |
| Auth | `Authorization: Bearer <SGTX_CARGOX_ACCESS_TOKEN>` (server-side secret only; never logged, never in bundles) |
| Content type | `multipart/form-data` |
| Fields | `acid_number` (19-digit NAFEZA string), `documents` (files, ≤5 MB each), `documents_metadata` (typed per doc), optional `company_id`, optional `inbox_id` |
| Limits | 5 MB/document, 100 MB/envelope (enforced before call) |
| Response schema | `envelope_id`, `document_token_id`, `relayed_transaction.{hash, relay_nonce, recipient, relayed_for, transaction_data}` — strict parser; malformed responses rejected |
| Timeout | 30 s default (`timeoutMs` override); post-write uncertainty → `UNKNOWN_RECONCILIATION_REQUIRED` (never blind-retried) |
| Journal | `GovOperationJournal` row begun BEFORE the call (fail-closed if journaling fails) |
| Gating | `SGTX_CARGOX_ACI_MODE`: `DISABLED` (default) → no network activity; `READ_ONLY_POC` → no writes; `AUTHORIZED_SANDBOX` → requires documented sandbox authorization; `PRODUCTION` → hard-blocked unless JOZOUR production authorization flag is set |
| Kill switch | Mode re-evaluated on every operation incl. queued jobs; blocked attempts logged with actor/tenant/operation/reason/timestamp |

**NOT implemented (BLOCKED, PB-7/PB-8):** signing of `relayed_transaction.hash` by the exporter-controlled CargoX blockchain key; the final send operation. SGTX never collects, stores, derives, or uses the exporter's private key.

## 2. CargoX eBL — separate surface (CONTAINED)

Same provider, different workflow/permissions. `SGTX_CARGOX_EBL_MODE` (default `DISABLED`); issue/transfer/surrender return fail-closed 501; caller-supplied signature strings are never accepted as provider signing proof (see `src/app/api/sgtx/dcsa/ebl/route.ts`, `src/lib/sgtx/dcsa/`).

## 3. NAFEZA — no direct integration (fail-closed by design)

No official NAFEZA API contract, authorization, or credentials exist (PB-12). Every former synthetic surface in `src/lib/sgtx/gov/nafeza.ts` returns a truthful blocked result. Elapsed time can never advance customs state. NAFEZA remains the authoritative government system; ACID is a NAFEZA-issued external identifier (see `src/lib/sgtx/gov/acid.ts`).

## 4. External identifiers & tenant scoping

- USTN is canonical: `SGTX-{COUNTRY}-{YEAR}-{TRADER}-{SEQ}` (ISO 3166-1 alpha-2; current/previous year; positive SEQ; per-year/per-trader uniqueness; normalized before validation — `src/lib/sgtx/ustn/ustn-v18.ts`).
- ACID / envelope_id / document_token_id / eBL references are **external** identifiers linked to the owning USTN and tenant — never used as a USTN, never globally shared.
- Provider accounts/company/inbox/consents are tenant-scoped: `CargoXCompanyConsent` (`tenantGtid` unique; `PENDING_PROVIDER_CONFIRMATION → CONSENTED → REVOKED`; provider-confirmed scopes only).

## 5. Idempotency & reconciliation

- Internal idempotency key: SHA-256 over canonicalized (connector + body) — no timestamps (`src/lib/sgtx/gov/idempotency.ts`).
- CargoX support for `X-Idempotency-Key` is **unconfirmed** (PB-9) — SGTX does not claim to transmit it.
- Durable `GovOperationJournal` (`src/lib/sgtx/gov/operation-journal.ts`): stable request fingerprints, duplicate suppression across retries/restarts, `UNKNOWN_RECONCILIATION_REQUIRED` with preserved operational fingerprints for uncertain outcomes.

## 6. Environment variables

| Variable | Default | Purpose |
|---|---|---|
| `SGTX_CARGOX_ACI_MODE` | `DISABLED` | ACI integration mode (fail-closed on missing/invalid) |
| `SGTX_CARGOX_EBL_MODE` | `DISABLED` | eBL integration mode |
| `SGTX_NAFEZA_MODE` | `DISABLED` | NAFEZA mode |
| `SGTX_CARGOX_BASE_URL` | *unset* | Provider base URL — set ONLY from documented provider sandbox authorization; no hardcoded fallback |
| `SGTX_CARGOX_ACCESS_TOKEN` | *unset* | OAuth bearer token (server-side secret) |

Setting `PRODUCTION` without the JOZOUR production-authorization flag fails closed by design.

## 7. Blocked-surface API contract

Routes over blocked operations return **HTTP 501** with `{ ok:false, blocked:true, mode, reason, … }` (Amendment 2: containment, not implementation — UI must render these as disabled with the truthful limitation). Never a fabricated `200/ok:true`.
