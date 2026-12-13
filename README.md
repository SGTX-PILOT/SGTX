# SGTX — Sovereign Governed Trade Execution Infrastructure

Provider-neutral multi-party trade transaction coordination platform (L1 Synthetic MVP), operated by JOZOUR, LLC.

**Status:** Preparation and controlled proof of concept; not production-authorized.

## Participant Portals (12)

| Portal | Role in a trade |
| --- | --- |
| Buyer | Issues purchase requirements, approves evidence, prepares payment groups |
| Seller / Exporter | Responds to trade requests, issues commercial documents, tracks settlement |
| Laboratory | Receives sample requests, runs agreed panels, issues source-owned results |
| QC / Inspection | Inspects to agreed AQL scope, records verdicts and corrective actions |
| Forwarder / LSP | Coordinates bookings, inland legs and provider invoices |
| Carrier | Publishes voyage milestones; eBL stays with authorized issuers |
| Customs Broker | Files declarations, keeps customs references verbatim |
| Bank (simulated) | Owns mock order creation and source account statuses |
| Licensed PSP (simulated) | PIS consents and own initiation journeys |
| Regulator | Read-only oversight of the governed trade context |
| Platform Admin | Operator workspace with scoped permissions |
| Registry | Saved-contacts registry; no open marketplace or ranking |

## Tech Stack

Next.js 16 (App Router, Turbopack) · React 19 · TypeScript · Tailwind CSS 4 + shadcn/ui ·
Prisma 7 + driver adapters (Turso/libSQL, Neon PostgreSQL) · TanStack Query · Zustand ·
framer-motion · socket.io AIS mini-service · Inngest (scheduled jobs) · z-ai-web-dev-sdk.

## Architecture Summary

- **Canonical schema** — 24 Prisma models covering tenants, trade cases, parties, goods,
  requirements, shipments, engagements, documents, evidence, obligations, payable groups,
  provider handoffs, payment references, reconciliation runs/findings, exceptions,
  governor decisions, audit events and vessel positions.
- **Deterministic reconciliation (§10)** — the same inputs always produce the same findings;
  corrected findings drop on re-run and driving exceptions auto-close as ACCEPTED_BY_AUTHORITY.
- **Dual-route payment simulators (§13–14)** — payer assembles a non-submittable payable
  group with per-obligation routes (bank-led / PSP-led / manual); provider simulators create
  their own batches and instruction references; source statuses are recorded verbatim and
  mapped per obligation. SGTX never initiates a payment.
- **Identity (Part 34)** — USTN / GTID identifiers for every tenant and external payment
  order reference.

## Local Development

```bash
bun install
cp .env.example .env        # then edit values
bun run db:push             # prisma db push (schema -> local SQLite)
bun run db:seed             # synthetic tenants, users, cases, documents
bun run dev                 # Next.js dev server on :3000

# optional live vessel feed (SHIP portal radar)
cd mini-services/ais-stream && bun install && bun run dev   # serves :3010
```

## Demo Guide — Golden Path (§23.2)

1. **Buyer** reviews the payable group on the Finance tab.
2. **Buyer** assembles the group with a route per obligation (bank-led / PSP-led / manual).
3. **Buyer** opens provider handoffs to the bank and/or licensed PSP.
4. **Bank / PSP** process their batches and create instruction references (idempotent).
5. **Bank / PSP** emit source statuses; mixed outcomes are preserved.
6. **Bank** ingests the account report; unmatched lines become REVIEW_REQUIRED.
7. **Seller** issues a corrected Packing List v2 (new version, never overwrites v1).
8. **Lab** retests and issues LAB_REPORT v2 with an all-pass panel.
9. **QC** closes the corrective action with QC_REPORT v2.
10. **Any role** runs reconciliation — corrected findings drop, exceptions auto-close.

## API Surface

- `GET /api/sgtx/bootstrap` — demo session bootstrap
- `GET /api/sgtx/overview` — platform overview
- `GET|POST /api/sgtx/cases` — list / create trade cases
- `GET /api/sgtx/cases/{id}` — case graph
- `POST /api/sgtx/cases/{id}/milestone` — shipment milestones
- `GET|POST /api/sgtx/cases/{id}/documents` — source-owned documents
- `GET|POST /api/sgtx/cases/{id}/exceptions` — exception queue
- `GET|POST /api/sgtx/cases/{id}/reconciliation` — reconciliation runs
- `GET|POST /api/sgtx/cases/{id}/payable-group` — §13 assembly
- `GET|POST /api/sgtx/cases/{id}/handoff` — provider handoff records
- `POST /api/sgtx/cases/{id}/handoff/simulate` — provider simulator actions
- `GET|POST /api/sgtx/cases/{id}/orders/{orderId}/status` — source status events
- `GET|POST /api/sgtx/cases/{id}/account-report` — bank statement ingestion
- `GET /api/sgtx/vessels` — synthetic + live AIS vessel positions
- `GET|POST /api/sgtx/audit` — audit trail
- `GET /api/sgtx/wedjat` — governor (Wedjat) decisions
- `GET|POST /api/sgtx/inngest` — Inngest serve endpoint (ais/snapshot cron)
- `GET /api/sgtx/maintenance/ais-snapshot` — cron-triggered AIS snapshot

## Deployment (Vercel)

- Production URL: https://sgtx.vercel.app
- Required environment variables: `SGTX_DB_TARGET` (`turso` or `postgres`),
  `TURSO_DATABASE_URL` + `TURSO_AUTH_TOKEN` (Turso) or `NEON_DATABASE_URL` (Neon),
  `INNGEST_SIGNKEY`, `INNGEST_APP_ID`, `AIS_STREAM_API_KEY`, `NEXT_PUBLIC_APP_URL`.
- The Inngest serve endpoint `https://sgtx.vercel.app/api/sgtx/inngest` must be
  registered in the Inngest dashboard for the 5-minute AIS snapshot cron. Until then,
  the Vercel cron declared in `vercel.json` (`*/5 * * * *`) covers the snapshot.
- Prisma client generation runs via `prisma generate` (postinstall).

## Blueprint Reference

The behavioral contract for every rule enforced here is the SGTX master document,
**Blueprint v21.2.10** (L1 Synthetic MVP scope). Section references in source comments
(§2.4, §10, §13–15, §23.2, Part 34) point into that document.

## Disclaimer

All data is synthetic. The platform is non-custodial: SGTX never initiates, holds or
routes funds — payment providers own initiation journeys and statuses in their simulators.
This is a preparation-stage proof of concept, not a production-authorized deployment.
