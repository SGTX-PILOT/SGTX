# H — Sandbox and Institutional Evaluation Readiness Report

**Audit:** SGTX v21.4.3 Independent Acceptance
**Status wording:** *Preparation and controlled proof of concept; not production-authorized.*

---

## 1. Demonstrations READY to present today (controlled PoC, all-synthetic)

| Demonstration | Readiness | Presentation notes |
|---|---|---|
| S1 — Agri QC + bank visibility | **READY** | Lead with issuer-preserved QC evidence and versioned amendment; state plainly that the bank role is simulated and that bank visibility is opt-in per trade |
| S2 — Payment-status reconciliation | **READY** | Show the state machine (ack/reject/partial/dup/conflict) and the fail-closed 404 on unknown obligations; never imply funds movement |
| S3 — Maritime exception handling | **READY** | Vessel-disruption lifecycle (declare→assess→ack→replan→close) is the strongest flow (41/41) |
| S4 — Egypt ACI/ACID scoping | **READY** | Shows regime modelling discipline (import-only ACID); no submission exists |
| S5 — eBL control evidence | **READY (model level)** | Rulebook + POC adapters; must be presented as modelling, not as registry capability |
| S6 — Combined exception + recovery | **READY** | Unauthorized-actor blocking + global chain integrity are the highlights |
| Loom integrity story | **READY** | Independent verification, tamper detection, transparent repair boundary — a genuine differentiator if presented honestly |

## 2. What is required to progress to an AUTHORIZED sandbox evaluation (Level 3)

1. **A sponsoring institution** — one bank (for payment-reconciliation scope), one customs authority or licensed broker (for declaration scope), or one carrier/port (for milestone scope). Nothing in the platform can substitute for this.
2. **Legal framework** — data-sharing/processing agreement; for Egypt ACID scope, CargoX wallet onboarding or Nafeza authorization; PDPL/GDPR posture depending on corridor.
3. **Security review by the institution** — this audit package (workbook F + reports B/C/D + evidence scripts) is designed to serve as the initial evidence base.
4. **Scope agreement** — a narrowly scoped workflow (e.g., S2 shape) with the institution owning its side of the interface; explicit success criteria.
5. **Remediation merge** — audit branch → main, and production-Turso sync of honest statuses/labels before any external eyes reach the data.

## 3. What blocks Level 4 (independent validation in an authorized institutional sandbox)

Everything in §2 completed **plus** demonstrated operation with the institution's real test credentials over an agreed period, with independently reviewed evidence. No current pathway exists — no institution has committed to anything beyond discovery conversations.

## 4. Institutional contact posture (from Report IR)

- ITFA/BAFT meetings completed (Dec 1) — discovery only; follow-up should present the S1/S2 packs with mandatory synthetic labeling.
- BIMCO scheduled Dec 2 — verify outcome before any maritime-claims communication.
- Kheprix invited Dec 3 — RSVP pending.
- Enigio NDA unsigned — nothing may be claimed.
- All banking approaches are discovery — no relationships.

## 5. Mandatory communication rules (until Level 3+ is achieved)

1. Every demo states: *"Preparation and controlled proof of concept; not production-authorized."*
2. Every participant/response labeled synthetic; no real institution named as participant, approver, or connected party.
3. Platform metrics (tenants, trades, POC runs) never presented as traction.
4. Integration claims limited to DOCUMENTED/POC-simulated (post INT-1/INT-2).
5. The Loom repair boundary is disclosed, not hidden — it is an auditability strength when presented transparently.
