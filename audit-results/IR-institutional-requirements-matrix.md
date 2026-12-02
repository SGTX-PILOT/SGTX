# IR — Institutional Requirements-to-Test Matrix (Part 12)

**Audit:** SGTX v21.4.3 Independent Acceptance
**Status wording:** *Preparation and controlled proof of concept; not production-authorized.*

**Correspondence disclaimer (mandate §12):** meetings, discovery approaches and institutional acknowledgements are NOT technical approvals, partnerships, or production access. This matrix tests platform capability against the *substantive questions raised*; it does not imply any institution's participation. No institution listed has approved, connected to, or endorsed SGTX. BIMCO meeting was scheduled Dec 2 (not yet held at audit time); Kheprix RSVP pending — both unverified.

---

## 1. ITFA — André Casterman (meeting Dec 1, 2026)

| Institutional question | SGTX requirement | Implemented component | Synthetic demonstration | Result | Gap |
|---|---|---|---|---|---|
| Bank visibility into trade status | Bank portal sees authorized trades + financing RFQs | Bank portal (portal 8), financing RFQ desk | S1: bank visibility requires explicit party linkage (403 for non-party — correct privacy posture; authorized path shown via RFQ desk) | PARTIAL — visibility model demonstrated; no real bank has ever viewed | Cannot validate real bank UX/requirements without a bank participant |
| Financial-crime & compliance evidence | Immutable audit trail + screening | Loom chain (776 decisions, 0/0 verified), ComplianceScreening (180 records), sanctions/PEP fields, SAR detection job | Chain tamper test: forged verdict DETECTED; screening records correlated to synthetic trades | DEMONSTRATED (synthetic) | Real regulatory scrutiny (e.g., of screening logic vs. actual lists) untested |
| Source-originated information | Lab/QC/carrier as sole publisher of their facts | Lab portal issues QC reports (S1: issuer GTID SGTX-EG-LAB-000014-6F4D; versioned amendment) | S1: report issued → amended (v2) with issuer identity preserved | DEMONSTRATED (synthetic) | No external source system originates data (all sources are platform-simulated) |
| Agri-trade evidence | QC + phytosanitary + custody chain | Lab-tests flow, certificate PDF, inspection portal | S1: pesticide-residue test lifecycle on strawberries trade | DEMONSTRATED (synthetic) | — |
| Customs/shipping/trader record correlation | Single USTN correlation across portals | USTN canonical correlation; jurisdiction fabric (47 entries); milestones; cross-portal harmony suite | S1/S3/S4: same USTN visible across buyer/lab/LSP/gov portals with IDOR denials | DEMONSTRATED (synthetic) | No real customs/carrier records exist to correlate |
| Tokenization working-group info | eBL/DLT document models | TPIF registry: TradeTrust/Enigio/WaveBL/Bolero/essdocs POC adapters; eBL rulebook (18.6KB jurisdiction legality) | S5: eBL rulebook + POC adapter evidence (simulated) | DESIGNED + POC (simulation) | No live tokenization network participation |
| Member-bank introduction | Bank-owned workflow demo | Financing RFQ → bank response flow | S2: payment-status reconciliation simulation (ack/reject/partial/dup/conflict states) | PARTIAL — one bank-side workflow simulated end-to-end | A real bank must own and drive the workflow before this claim extends beyond simulation |

## 2. BAFT — Matthew Kaitz (meeting Dec 1, 2026)

| Requirement | Status |
|---|---|
| One specific bank-owned workflow demonstrable | S2 (payment-status reconciliation) demonstrates the workflow shape with a SYNTHETIC bank. G4U1 gate enforces LOCKED-status financing. Real bank ownership: **not demonstrable** — no bank participant |
| Evidence before membership | This audit package (A0/PV/B/C/D/E/F/G/H) is that evidence base; synthetic-only |
| Early-stage membership decision | Out of platform scope — business decision |

## 3. BIMCO — George Fakinos (meeting scheduled Dec 2, 2026 — NOT yet held; do not assume it took place)

| Requirement | Component | Demonstration | Result |
|---|---|---|---|
| Maritime data & workflow semantics | Vessel-disruption lifecycle (declare→assess→acknowledge→replan→close, 41/41 engines tests), milestones, gate events | S3 + engines suite | DEMONSTRATED (synthetic) |
| Port/terminal milestones | Gate-events + container tracking + EIR workflows | S3 surfaces + engines EIR tests | DEMONSTRATED (synthetic) |
| Document references & exception handling | Booking/container/voyage refs on shipments; disruption exception routing | S3 + vessel-disruption queue (3 synthetic disruptions) | DEMONSTRATED (synthetic) |
| No BIMCO/carrier/port connection claimed | — | — | CONFIRMED: no live maritime connection exists (INT-1 fabricated statuses corrected) |

## 4. Kheprix — Peter (invited Dec 3, 2026; RSVP pending)

| Area (API/webhook/EDI, source attribution, authorization, tenant isolation, sandbox) | Evidence |
|---|---|
| API capability | 500+ documented API routes, auth-aware test suite (51/51) |
| Webhook capability | Webhook registration modelled (decision `sgtx.tenant.webhook.register` in chain); no live webhook delivery proven |
| Source attribution | S1 issuer-GTID evidence; USTN correlation |
| Authorization | 18/18 security suite (tamper/IDOR/escalation); 5-factor customs auth |
| Tenant isolation | IDOR denials verified (403/404); cross-tenant mutation blocked |
| Sandbox access | **NO authorized external sandbox exists** — the platform's "sandbox" is its own synthetic POC simulators |

## 5. Enigio — Gunnar Collin (intro Nov 12; NDA proposed Nov 27 — UNSIGNED)

- trace:original architecture: SGTX models Enigio as a TPIF POC adapter (registry + simulated envelope artifacts). No integration, no partnership, no signed NDA — **must not be claimed**.
- S5 demonstrates the internal eBL control-evidence model that a future authorized deep-dive could test against trace:original documents.

## 6. ADSPM — Mario Paolo Mega (tech pack provided; no PoC commitment)

- PCS milestone reconciliation questions: S3 + jurisdiction model (47 entries) demonstrate internal capability; IAM/cybersecurity/GDPR/AI-DLT questions partially answerable from this audit (security 18/18, AI advisory-only architecture); **external PCS interoperability undemonstrable without an authorized PCS participant**.

## 7. Banking approaches (Citi Egypt, FAB, BofA, BNY, EBRD, Afreximbank) — discovery only, no relationships

- What a real bank would need to review before any technical evaluation: (1) honest integration status (post INT-1 correction); (2) the S2 workflow with the bank owning its side; (3) security architecture documentation (Report D); (4) data-provenance attestation (Report PV — zero real customer data); (5) Loom integrity evidence (Report B); (6) authorized sandbox agreement. **None of this can be substituted by simulation.**

## 8. Other contacts (CargoX, Portbase, edoxOnline, ICE DT, Bolero, FIATA, Dubai Trade, Dubai Chambers, UK MAIH/MCA, Egypt Trust, QCAP, SGS, INSW, Malaysia Customs, Nigeria SW, HKSTP, IPCSA, DIAN)

- All are catalogued in the TPIF registry / GovConnector metadata as **DOCUMENTED** only (post-remediation). No outreach initiated by this audit (mandate §12). Declined/deferred relationships respected.

## 9. What is IMPOSSIBLE to validate without a real bank/client/authorized institution

1. Real bank-side workflow ownership and confirmation behaviour
2. Actual payment/settlement semantics of any institution
3. Real customs authority acceptance of declarations or ACID numbers
4. Live eBL transfer/surrender recognition by any carrier/registry
5. Real QC/lab report origination from an external LIMS
6. Port/community-system interoperability
7. Production security posture under real adversarial traffic
8. Legal/regulatory acceptance of the evidence chain in any jurisdiction

---

## ADDENDUM — SIX-FIELD CLASSIFICATION NOTE (2026-12-01)

Per the final acceptance addendum §6, every external-integration claim is now classified in six separate fields — **Implemented / Tested / Simulated / Authorized sandbox connection / Production connection / Institutional approval** — in workbook tab 10 ("10-Integration Maturity"). Summary across ALL providers: implemented-and-tested POC adapters exist and run against **simulated** endpoints; **no authorized sandbox connection, no production connection and no institutional approval exists for any external provider**. All participant identities in demonstrations are neutral synthetic participants (PV-1 labels, 55/55 tenants).
