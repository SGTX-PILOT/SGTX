# Cross-Portal Coordination Audit — Task 3 of 4

**Date:** 2026-11-05 (session-6)
**Tester:** general-purpose sub-agent (Task ID 3)
**Platform:** SGTX @ /home/z/my-project (dev server :3000, DB 413:16984)
**Method:** curl with demo-login tokens for all 12 portals + DB inspection · no code changes

## Executive Summary

| Handoff | Status | Detail |
|---------|:------:|--------|
| Buyer ↔ Seller (OCEAN trade) | ✅ | Both see MC-20261019-001 + invoice INV-2026-1019-001 |
| Carrier (SHIP) | ✅ | Maersk sees 2 shipments (ARRIVED + IN_TRANSIT) |
| CBR | ⚠️ Partial | Sees 5 of 9 declarations (4 have `brokerGtid=null`) |
| GOV oversight | ⚠️ Partial | Works via `/dashboard` + `/customs-declaration/list` but **403 on `/trade/list?tenant=`** (policy excludes REGULATOR) |
| Admin cross-tenant | ✅ | Full visibility everywhere |
| **LSP** | ❌ BROKEN | Seed assigns `carrierGtid` to SHIP, not LSP; no `lspGtid` column exists |
| **Bank** | ❌ BROKEN | Bank is neither payer/payee; 0 financing requests seeded |
| **Lab** | ❌ BROKEN | 0 lab tests seeded for the OCEAN trade |
| **QC** | ❌ BROKEN | 0 inspections seeded for the OCEAN trade |
| Identity handoff (JWT.tenantGtid ↔ DB) | ✅ | Consistent across all portals |
| Read isolation `/trade/list?tenant=<other>` | ✅ | 403 TENANT_SCOPE_VIOLATION |
| **Read isolation `/dashboard?tenant=<other>`** | ❌ **CRITICAL** | **Unauthenticated + discloses banking data** |

## 🚨 P0 CRITICAL — Unauthenticated dashboard IDOR

**Reproduce:**
```bash
curl http://localhost:3000/api/sgtx/dashboard?tenant=SGTX-EG-TRD-002140-B2C1
# → 200, returns Rotterdam Fruits BV's:
#   bankSwift=RABONL2AXXX, bankName=Rabobank Nederland,
#   bankAccountNo=NL99RABO0123456789, bankIbanFormat=NL\d{2}[A-Z]{4}\d{10}
#   + all trades + all invoices
```

**Root cause:** `/api/sgtx/dashboard` is listed in `PUBLIC_ROUTES` in `src/middleware.ts` (line ~168). Middleware skips JWT verification for public routes → never injects `x-tenant-gtid` header → the IDOR check in `dashboard/route.ts` (`if (callerGtid && callerGtid !== tenant)`) short-circuits on the falsy `null` → entire ADM/GOV authorization gate bypassed.

**Impact:** Any unauthenticated visitor can enumerate all 52 tenants and read their banking credentials, trades, invoices, and customs declarations.

## Scenario A — OCEAN trade MC-20261019-001:UNLOCKED

| Portal | Endpoint | HTTP | Sees trade? | Sees primary artifact? |
|---|---|:---:|:---:|:---:|
| trader-buyer (Rotterdam override) | `/dashboard?tenant=SGTX-EG-TRD-002140-B2C1` | 200 | ✅ | ✅ invoice INV-2026-1019-001 (payer) |
| trader-seller (Strawberry) | `/dashboard?tenant=SGTX-EG-TRD-002139-7F3A` | 200 | ✅ | ✅ invoice (payee) |
| lsp (Delta) | `/dashboard?tenant=SGTX-EG-LSP-000120-4C7D` | 200 | ❌ | ❌ 0 shipments (seed uses SHIP as carrier) |
| ship (Maersk) | `/dashboard?tenant=SGTX-EG-SHP-000031-9E8F` | 200 | ✅ | ✅ 2 shipments |
| cbr (Pyramid) | `/dashboard?tenant=SGTX-EG-CBR-000009-5E7B` | 200 | ⚠️ | 5 of 9 declarations (4 have brokerGtid=null) |
| bank (CIB) | `/dashboard?tenant=SGTX-EG-BNK-000007-1F8D` | 200 | ❌ | ❌ 0 invoices + 0 financing requests seeded |
| lab (Cairo) | `/dashboard?tenant=SGTX-EG-LAB-000014-6F4D` | 200 | ❌ | ❌ 0 lab tests seeded for this trade |
| qc (Nile) | `/dashboard?tenant=SGTX-EG-QC-000022-8A1C` | 200 | ❌ | ❌ 0 inspections seeded |
| gov (Egyptian Customs) | `/dashboard?tenant=<party>` (cross-tenant) | 200 | ✅ | ✅ 9 declarations via broad list |
| admin | cross-tenant everywhere | 200 | ✅ | ✅ all artifacts |

**Net: 4 of 8 expected handoffs fully work; 1 partial; 3 broken (LSP/Bank/Lab/QC) due to seed gaps.**

## Scenario B — Multi-shipment chain MC-20261023-001:UNLOCKED

5 shipments under one master contract. Buyer sees all 5 ✅. LSP sees 1 of 5 (the LSP-attributed leg; 4 carrier-less legs invisible). SHIP sees 0 of 5 (none booked to carrier). CBR dashboard sees 0 (seeded declaration has brokerGtid=null) but broad list shows 1.

## Scenario C — Identity handoff

JWT.tenantGtid matches DB Trade.buyerGtid/sellerGtid for all portals ✅. Middleware injects `x-tenant-gtid` header correctly. No token/DB mismatch.

**Caveat:** Default `trader-buyer` demo login mints token for `SGTX-DE-TRD-001234-5B6C` (European Importer GmbH) which is NOT a party to either seeded trade. The Rotterdam override exists in `demo-login/route.ts` but `portal-workflow-buyer.tsx` doesn't use it — so the landing buyer demo never sees MC-20261019-001.

## Scenario D — Read isolation

| Endpoint | Cross-tenant w/ buyer JWT | Unauthenticated |
|---|:---:|:---:|
| `/api/sgtx/trade/list?tenant=<other>` | **403** ✅ isolated | 401 ✅ |
| `/api/sgtx/dashboard?tenant=<other>` | **200 + banking data** ❌ | **200 + banking data** ❌ |
| `/api/sgtx/customs-declaration/list` (no tenant) | 200 (all 11 decls) ⚠️ | — |

**Two endpoint families with disagreeing IDOR policies.** `/trade/list` is properly isolated; `/dashboard` is wide open.

## Specific verifications

1. **Admin demo token cross-tenant read** — ✅ Works on `/dashboard`, `/trade/list`, `/customs-declaration/list`. Admin sees all 20 trades, 11 declarations, both seeded trades.

2. **CBR demo token → `/customs-declaration/generate`** — ✅ Works in DEV. Returns `ok:true` with SAD XML + declaration persisted. CSRF check works (omitting X-CSRF-Token → 403). Demo-scope guard only fires in production (`NODE_ENV=production && VERCEL_ENV=production`); in dev the middleware bypasses it.

3. **`ensureSession()` mutation capability** — ⚠️ Does NOT mint a separate mutation-capable token. It calls the same `/api/v1/auth/demo-login` endpoint → same `scope=["demo"]` JWT. Mutations work in dev via the middleware's environment-conditional bypass of the demo-scope guard (`middleware.ts:1560`), NOT via a different token type. In production, all portal-workflow mutations would 403 `DEMO_SCOPE_BLOCKED`.

   Empirically verified mutations with demo tokens: BL issue (ship) 200 ✅, customs-declaration generate (cbr) 200 ✅, quote/submit (buyer) 400 (validation), financing/bid (bank) 400 (validation) — all passed middleware.

## Findings ranked by severity

### P0 — Critical (security)
1. **`/api/sgtx/dashboard?tenant=<X>` unauthenticated + discloses banking credentials.** Fix: remove from `PUBLIC_ROUTES` in `src/middleware.ts` so the IDOR check executes with a real `x-tenant-gtid`.

### P1 — High (functional)
2. **LSP portal can't see OCEAN trade shipments.** Seed assigns `carrierGtid=SHIP`; no `lspGtid` column in schema. Fix: re-seed with LSP-attributed shipment OR add `lspGtid` column.
3. **Bank portal can't see invoice.** Bank is neither payer/payee; 0 financing requests seeded. Fix: seed a `FinancingRequest` for the trade.
4. **Lab + QC portals empty for OCEAN trade.** 0 lab tests + 0 inspections seeded. Fix: seed inspection requests.

### P2 — Medium (policy inconsistency)
5. **GOV/REGULATOR cross-tenant**: allowed by `/dashboard` (line 38 allows GOV) but rejected by `/trade/list` (line 32 excludes REGULATOR). Harmonize.
6. **CBR dashboard misses 4 of 9 declarations** (brokerGtid=null). Fix: require broker attribution on generation.

### P3 — Low (narrative)
7. **`ensureSession()` doc gap**: mints same demo-scope token; mutation capability is dev-environment bypass, not a token type.
8. **Default buyer demo login** lands on non-party tenant; override exists but unused by landing components.

## Cross-portal handoff matrix — MC-20261019-001:UNLOCKED

| Portal | Sees trade? | Handoff |
|---|:---:|:---:|
| trader-buyer (Rotterdam) | ✅ | ✅ WORKS |
| trader-seller (Strawberry) | ✅ | ✅ WORKS |
| lsp (Delta) | ❌ | ❌ BROKEN (seed gap) |
| ship (Maersk) | ✅ | ✅ WORKS |
| cbr (Pyramid) | ⚠️ | ⚠️ PARTIAL (4 decls unattributed) |
| bank (CIB) | ❌ | ❌ BROKEN (no financing request seeded) |
| lab (Cairo) | ❌ | ❌ BROKEN (no lab tests seeded) |
| qc (Nile) | ❌ | ❌ BROKEN (no inspections seeded) |
| gov (Egyptian Customs) | ✅ via broad list | ⚠️ PARTIAL (403 on /trade/list) |
| admin | ✅ | ✅ WORKS |

---
*Generated by general-purpose sub-agent (Task ID 3). Full curl commands + response snippets in conversation transcript.*
