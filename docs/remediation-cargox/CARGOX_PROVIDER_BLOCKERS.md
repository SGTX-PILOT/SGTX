# CargoX / NAFEZA Provider Blockers — Corrective Remediation v1

**Prompt:** SGTX_CargoX_NAFEZA_Master_Developer_Execution_Prompt_v1.1.1.md (§12 deliverable 7, §13)
**Date:** 8 November 2026

**Rule (§13):** none of the items below may be resolved by guessing, fabricating a response, or using live customer data as a fixture. JOZOUR personnel must obtain written provider confirmation. SGTX/JOZOUR did **not** contact CargoX or NAFEZA on its own initiative.

| # | Blocker | Required evidence | Blocking what |
|---|---|---|---|
| PB-1 | CargoX third-party application approval | Written approval from CargoX for the JOZOUR app | Any non-DISABLED ACI mode |
| PB-2 | Authorized OAuth credentials and scopes | Credentials issued to JOZOUR + written scope list | Envelope-creation calls |
| PB-3 | Verified test exporter/company account | CargoX-confirmed test company | Sandbox testing |
| PB-4 | Authorized company/inbox mapping | Written confirmation of `company_id`/`inbox_id` values per tenant | Optional multipart fields; tenant consent state CONSENTED |
| PB-5 | Test ACID issued by NAFEZA | NAFEZA-issued 19-digit test ACID (via the authorized channel) | End-to-end ACI envelope tests |
| PB-6 | Test credits / sandbox balance | Written sandbox balance confirmation | Sandbox execution |
| PB-7 | Signing mechanism for `relayed_transaction.hash` | Provider-documented, approved signing flow for the exporter-controlled CargoX blockchain key | AWAITING_AUTHORIZED_SIGNATURE → SIGNATURE_* states |
| PB-8 | Exact final ACI send operation and response | Current endpoint + payload + response schema in writing | ACI_SEND_PENDING → ACI_SENT |
| PB-9 | `X-Idempotency-Key` support | Official contract statement | Any claim that SGTX keys are transmitted to CargoX (currently NOT claimed) |
| PB-10 | Webhook authentication / signature / replay contract | Documented HMAC or equivalent scheme + replay guidance | Any webhook-driven state transition (unauthenticated events never authorize transitions) |
| PB-11 | HTTP 407 semantics (insufficient credits?) | Written confirmation of status-code semantics | Error-handling classification (addendum v1.0 flag) |
| PB-12 | NAFEZA API authorization + contract | Official NAFEZA API agreement, credentials, contract docs | All NAFEZA integration (currently fully fail-closed) |
| PB-13 | Production credentials + production approval | JOZOUR formal production authorization + provider production onboarding | PRODUCTION mode (hard-blocked by `integration-mode.ts` regardless of env var) |
| PB-14 | Air-mode ACI contract differences | Documented air vs maritime differences | Air shipments |

## Additionally required (internal, non-provider)

- **Authenticated HTTP E2E credentials** — a dedicated test tenant + JWT issuance path to extend the live-probe matrix beyond unauthenticated 401s (service-layer coverage exists).
- **≥8 GB build environment** — full-repo `tsc --noEmit` and `next build` OOM on the 4 GB sandbox kernel; must run in CI or a larger environment before merge.
