// ═══════════════════════════════════════════════════════════════════════════════
// CERT-8 CLOSE-OUT — query-parameter tenant-scope guard (middleware-enforced)
// ═══════════════════════════════════════════════════════════════════════════════
//
// The CERT-8 residual audit (R1-A close-out, docs/cert/cert8-route-inventory.json)
// found 160 PROTECTED routes that read a caller-supplied tenant identifier from
// the query string without comparing it to the verified session tenant — the
// `/api/sgtx/performance?tenantGtid=<victim>` class: any authenticated tenant
// could read any other tenant's private dashboard/inbox/metrics/statement data
// (cross-tenant read IDOR).
//
// Per-route review of all 160 (four parallel deep-read passes, evidence in the
// close-out report) split them into:
//   • SELF-CONTEXT query routes — the query param selects the caller's OWN
//     tenant context; cross-tenant access has no legitimate purpose.
//     → registered below, enforced HERE (one consistent boundary, identical
//       403 semantics for every route, admin bypass preserved).
//   • COUNTERPARTY routes — the param names a trade counterparty (buyer↔seller
//     documents, lab/carrier/provider bookings, due-diligence lookups).
//     → NOT registered (cross-party access is the documented design); they
//       carry justified exemptions in scripts/cert/cert8-exemptions.json.
//   • ACTOR-DECLARATION body routes — the body declares who performs a
//     mutation → wired per-route with requireSameTenant (same boundary).
//
// Enforcement semantics (identical to requireSameTenant / assertTenantAccess):
//   • same-tenant query param            → allowed (no behavior change)
//   • param absent                       → allowed (no behavior change)
//   • platform-admin roles               → allowed cross-tenant (existing
//     authorization model preserved: ADMIN, SGTX_ADMIN, PLATFORM_ADMIN, OWNER)
//   • non-admin caller, other tenant     → 403 TENANT_SCOPE_VIOLATION
//
// CI gate: tests/tenant-isolation/cert8-cross-tenant.test.ts fails when any
// audited P1 route is missing from this registry, the exemption list, or the
// explicit review list — no route can silently escape the boundary.
//
// This module MUST stay edge-runtime safe (plain data + next/server only).

import { NextResponse } from "next/server";

export interface QueryTenantScopeRule {
  /** Exact route path (static routes only — the CI gate rejects [param] templates). */
  path: string;
  /** Query parameter names that must match the verified session tenant GTID. */
  params: string[];
  /** Methods the query guard applies to (default: all). */
  methods?: string[];
  /** Reviewed justification (from the CERT-8 per-route classification). */
  reason: string;
}

export const QUERY_TENANT_SCOPE: QueryTenantScopeRule[] = [
  // ── Portal dashboards / metrics / analytics (self-context) ──────────────
  { path: "/api/sgtx/performance", params: ["tenantGtid", "gtid"], reason: "LAB/QC/CBR operational metrics for the named tenant — private performance data (the CERT-8 named route)." },
  { path: "/api/sgtx/analytics", params: ["tenantGtid"], reason: "Trade-volume/KPI/compliance analytics for the named tenant." },
  { path: "/api/sgtx/brain/portal-intelligence", params: ["gtid"], reason: "Role-specific Brain insights for the requesting tenant's portal dashboard." },
  { path: "/api/sgtx/digital-twin/scenarios", params: ["tenant"], reason: "Lists the named tenant's own digital-twin scenarios." },
  { path: "/api/sgtx/gnn/risk", params: ["tenantGtid"], reason: "GNN sanctions-proximity screening of the requesting tenant's own network." },
  { path: "/api/sgtx/gnn/trade-graph", params: ["tenantGtid"], reason: "Ego-network trade-graph metrics computed from the named tenant's own contacts/trades." },
  { path: "/api/sgtx/trade-memory/events", params: ["tenantGtid"], reason: "Per-tenant trade-memory event stream (route's own P0 comment: potentially sensitive trade flow data)." },
  { path: "/api/sgtx/trade-memory/insights", params: ["tenantGtid"], reason: "Predictive insights scoped 'within my tenant' per the route's Task 6-D comment." },
  { path: "/api/sgtx/trade-readiness/missing", params: ["tenantGtid"], reason: "Readiness audit over the named tenant's own open trades." },

  // ── Inbox / chat / notifications / tasks (self-context) ─────────────────
  { path: "/api/sgtx/inbox/history", params: ["tenantGtid"], reason: "Private inbox history for the named tenant." },
  { path: "/api/sgtx/inbox/preferences", params: ["tenantGtid"], reason: "Notification preferences keyed by tenant (cross-tenant write = settings tampering)." },
  { path: "/api/sgtx/realtime/notifications", params: ["tenantGtid"], reason: "SSE live feed of the named tenant's notifications." },
  { path: "/api/sgtx/chat", params: ["tenantGtid"], reason: "Private conversation list where participant1/2 = the named GTID." },
  { path: "/api/sgtx/chat/start", params: ["tenantGtid"], reason: "Chat inbox lookup by participant GTID." },
  { path: "/api/sgtx/tasks", params: ["tenantGtid"], reason: "Task list keyed by tenant (POST side already IDOR-fixed; this closes GET)." },
  { path: "/api/sgtx/contacts/auto-saved", params: ["tenantGtid"], reason: "The named tenant's auto-saved contact book." },
  { path: "/api/sgtx/feedback", params: ["tenantGtid"], reason: "Support tickets are the caller's own private data." },

  // ── Compliance / privacy / lifecycle (self-context) ─────────────────────
  { path: "/api/sgtx/compliance/list", params: ["tenant"], reason: "Compliance screenings for the named tenant." },
  { path: "/api/sgtx/compliance/overview", params: ["tenant"], reason: "Six private compliance aggregates scoped to one tenant." },
  { path: "/api/sgtx/dpia", params: ["tenantGtid"], reason: "DPIA assessments recorded by the named tenant." },
  { path: "/api/sgtx/pdpl/consent", params: ["tenantGtid"], reason: "PDPL consent state for the named tenant (cross-tenant upsert = forgery)." },
  { path: "/api/sgtx/pdpl/dashboard", params: ["tenantGtid"], reason: "PDPL consent + DSR privacy state for the named tenant." },
  { path: "/api/sgtx/pdpl/dsr", params: ["tenantGtid"], reason: "Data-subject-request records (PII-bearing) for the named tenant." },
  { path: "/api/sgtx/lifecycle/history", params: ["tenant"], reason: "Lifecycle/compliance history for the named tenant." },
  { path: "/api/sgtx/gtid/verify-id", params: ["tenantGtid"], reason: "Identity records for the named tenant (cross-tenant upsert = identity forgery)." },
  { path: "/api/sgtx/onboarding", params: ["gtid"], reason: "Onboarding/KYB state incl. bank details for the named tenant (PUT overwrite = critical)." },
  { path: "/api/sgtx/onboarding/state", params: ["gtid"], reason: "Wizard-progress state for the named tenant." },
  { path: "/api/sgtx/org-graph", params: ["tenant"], reason: "Intra-tenant org structure (units, approval groups) for the named tenant." },

  // ── Trade portfolio / statements / settlement (self-context) ────────────
  { path: "/api/sgtx/search", params: ["tenantGtid"], reason: "Trade-search leg restricted to the named tenant's trades — enumerates a victim's portfolio." },
  { path: "/api/sgtx/tenant/export", params: ["tenantGtid"], reason: "Bulk export of the named tenant's ENTIRE profile, trades, invoices, inbox (worst read-IDOR in the audit)." },
  { path: "/api/sgtx/tenant/statement", params: ["tenantGtid"], reason: "Financial statement of the named tenant's trades." },
  { path: "/api/sgtx/settlement/reconcile", params: ["tenantGtid"], reason: "Settlement instructions where payer/payee = the named tenant." },
  { path: "/api/sgtx/settlement/deferred-fees", params: ["tenantGtid"], reason: "The named tenant's deferred-fee ledger." },
  { path: "/api/sgtx/settlement/statements", params: ["tenantGtid"], reason: "Monthly statements for the named tenant." },
  { path: "/api/sgtx/settlement/late-penalties", params: ["tenantGtid"], reason: "Penalty exposure on the named tenant's payment obligations." },
  { path: "/api/sgtx/financing/locked-trades", params: ["borrowerGtid"], reason: "All trades where the named tenant is buyer/seller with full relations." },
  { path: "/api/sgtx/trust-network", params: ["gtid"], reason: "11-state financial standing computed from the named tenant's own invoices." },
  { path: "/api/sgtx/trust-passport/revoke", params: ["tenant"], reason: "Revocation history of the named tenant's trust passports (audit trail)." },
  { path: "/api/sgtx/trust-passport/share", params: ["tenant"], reason: "Share-link management for the named tenant's trust passport." },
  { path: "/api/sgtx/portal-registration/list", params: ["tenantGtid"], reason: "Registration history for the named tenant (query must not override the session tenant)." },

  // ── Party-scoped registries (self-context) ──────────────────────────────
  { path: "/api/sgtx/dispatch/driver", params: ["owner"], reason: "The trucking company's own driver roster (passport/license PII)." },
  { path: "/api/sgtx/road-corridor/driver", params: ["ownerGtid"], reason: "Owner's driver registry incl. license/visa/DG-authorization PII." },
  { path: "/api/sgtx/road-corridor/vehicle", params: ["ownerGtid"], reason: "Carrier's own fleet registry." },
  { path: "/api/sgtx/road/geofence-alerts", params: ["carrierGtid"], reason: "LSP's own geofence-alert cockpit panel." },
  { path: "/api/sgtx/device/list", params: ["tenant"], reason: "Device fingerprints + security-event feed for the named tenant." },
  { path: "/api/sgtx/device/security-report", params: ["tenant"], reason: "Security report over the named tenant's device/session risk events." },

  // ── Broker / customs / lab portals (self-context) ───────────────────────
  { path: "/api/sgtx/customs-gateway/cbr-dashboard", params: ["brokerGtid"], reason: "Broker's own declarations + inbox dashboard." },
  { path: "/api/sgtx/customs-gateway/fee-dispute/risk", params: ["brokerGtid"], reason: "Broker risk metrics (route comment: broker themselves / compliance / Governor only)." },
  { path: "/api/sgtx/customs-gateway/onboarding", params: ["brokerGtid"], reason: "Broker's own onboarding/compliance lifecycle." },
  { path: "/api/sgtx/customs-gateway/credentials", params: ["brokerGtid"], reason: "Broker's private BYOC credential vault." },
  { path: "/api/sgtx/customs-gateway/declaration", params: ["brokerGtid"], reason: "Broker's own declaration queue (GET) — POST actor wired in-route." },
  { path: "/api/sgtx/certificates", params: ["issuerGtid"], reason: "CBR portal — certificates issued by this chamber/broker." },
  { path: "/api/sgtx/certificates/by-lab", params: ["labGtid"], reason: "Lab's own certificate dashboard." },
  { path: "/api/sgtx/lab-tests", params: ["labGtid"], reason: "Lab portal's own test queue (the ?ustn variant is the trade-side view and unaffected)." },
  { path: "/api/sgtx/dcsa/compliance", params: ["carrierGtid"], reason: "Carrier's private eBL compliance summary." },
  { path: "/api/sgtx/audit/invitations", params: ["brokerGtid"], reason: "Broker's audit invitations (POST side already enforces the match inline)." },

  // ── Provider / marketplace portals (self-context) ───────────────────────
  { path: "/api/sgtx/providers/quotations", params: ["providerGtid"], reason: "Provider's entire quote book (counterparty view is the separate ?ustn param)." },
  { path: "/api/sgtx/providers/preferences", params: ["providerGtid"], reason: "Provider's marketplace participation settings." },
  { path: "/api/sgtx/marketplace/api-keys", params: ["partnerGtid"], reason: "Partner's API-key material (credential settings)." },
  { path: "/api/sgtx/marketplace/webhooks", params: ["partnerGtid"], reason: "Partner's webhook delivery log + registered URL (cross-tenant DELETE = sabotage)." },
  { path: "/api/sgtx/marketplace/revenue", params: ["partnerGtid"], reason: "Partner's private revenue dashboard + payout history." },
  { path: "/api/sgtx/marketplace/leads", params: ["partnerGtid"], reason: "Partner's own lead inbox incl. revenue share." },

  // ── Financing portals (self-context) ────────────────────────────────────
  { path: "/api/sgtx/financing/preferences", params: ["financierGtid"], reason: "Financier's own lending preferences." },
  { path: "/api/sgtx/financing/rfqs", params: ["financierGtid"], reason: "Financier's private RFQ inbox incl. their own bids." },
  { path: "/api/sgtx/financing/request", params: ["borrowerGtid"], reason: "Borrower's financing requests/bids/agreements (POST actor wired in-route)." },
  { path: "/api/sgtx/trade-request", params: ["buyerGtid"], reason: "Buyer's own trade requests (POST actor wired in-route)." },
  { path: "/api/sgtx/trade-request/draft", params: ["buyerGtid"], reason: "Buyer's in-flight negotiation draft (read/overwrite)." },

  // ── Misc self-context ───────────────────────────────────────────────────
  { path: "/api/sgtx/packing/list", params: ["sellerGtid"], reason: "Seller's own packing plans." },
  { path: "/api/sgtx/packing/generate-sad", params: ["sellerGtid"], reason: "Seller-owned export declarations (POST actor wired in-route)." },
  { path: "/api/sgtx/payment/split-instruction", params: ["payerGtid"], reason: "Payment split preview for the named payer." },
  { path: "/api/sgtx/tenant/webhook/register", params: ["tenantGtid"], reason: "GET already hardened inline; query registration keeps the boundary uniform (POST actor wired in-route)." },
  { path: "/api/sgtx/distressed/check-buyers", params: ["sellerGtid"], reason: "Buyer advisory on the seller's own distressed listing." },
  { path: "/api/sgtx/documents/broker-jobs", params: ["brokerGtid"], reason: "Broker's assigned job queue (POST actor wired in-route)." },
  // ── R1-A CLOSE-OUT (2026-11-25): the three registrations below close the
  //    unauthenticated cross-tenant performance leaks + the qc self-context
  //    gap surfaced by completing the TENANT_QUERY_PARAMS vocabulary. Each
  //    is a self-context read (the named tenant viewing its OWN data) so
  //    same-tenant equality is the correct rule; counterparty visibility
  //    for these rollups is a deliberate non-goal — any exception must be
  //    an explicitly reviewed rule, not a blanket bypass.
  { path: "/api/sgtx/inspection/performance", params: ["agencyGtid"], reason: "Inspection agency's own performance rollup (acceptance/override/dispute rates, rating, accreditation counts) — same-tenant self-context; was previously a PUBLIC_ROUTES unauthenticated leak." },
  { path: "/api/sgtx/broker-liability/performance", params: ["brokerGtid"], reason: "Broker's own performance rollup (declaration errors, error rate, coverage totals/gaps, policy counts, rating) — same-tenant self-context; was previously a PUBLIC_ROUTES unauthenticated leak." },
  { path: "/api/sgtx/qc-inspections", params: ["qcGtid"], reason: "QC provider's own inspections queue (the /book sub-route is the separate counterparty trader→QC booking flow and is exempted, not guarded)." },
];

/** Platform-admin role codes that may operate across tenants (existing model). */
const ADMIN_ROLE_CODES = new Set(["ADMIN", "SGTX_ADMIN", "PLATFORM_ADMIN", "OWNER"]);

const RULE_BY_PATH = new Map(QUERY_TENANT_SCOPE.map((r) => [r.path, r]));

/**
 * Middleware enforcement for the query-parameter tenant-scope boundary.
 *
 * @returns a 403 NextResponse when the caller supplies a registered tenant
 *          parameter that does not match the VERIFIED session tenant and the
 *          caller is not a platform admin; null otherwise (allowed).
 */
export function checkQueryTenantScope(
  path: string,
  method: string,
  searchParams: URLSearchParams,
  sessionTenantGtid: string,
  role: string,
): NextResponse | null {
  const rule = RULE_BY_PATH.get(path);
  if (!rule) return null;
  if (rule.methods && rule.methods.length === 0) return null; // placeholder (inline-enforced) entries
  if (rule.methods && !rule.methods.includes(method)) return null;
  if (ADMIN_ROLE_CODES.has(role)) return null;
  for (const param of rule.params) {
    const supplied = searchParams.get(param);
    if (supplied && supplied !== sessionTenantGtid) {
      return NextResponse.json(
        {
          error: `Cross-tenant access denied — query parameter '${param}' (${supplied}) does not match your verified tenant (${sessionTenantGtid}).`,
          code: "TENANT_SCOPE_VIOLATION",
          param,
          session_gtid: sessionTenantGtid,
        },
        { status: 403 },
      );
    }
  }
  return null;
}
