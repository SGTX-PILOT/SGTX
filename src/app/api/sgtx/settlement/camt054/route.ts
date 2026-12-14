// ═══════════════════════════════════════════════════════════════════════════════
// RETIRED SURFACE — v21.2.10 blueprint boundary (2026-12-14 audit, FA-5)
// ═════════════════════════════════════════════════════════════════════════════
// This route ingested camt.054 debit/credit notifications and marked legs
// SETTLED (+ FeeLock ACTIVE) from non-source-authenticated posts.
// v21.2.10 §14.2: camt.054 is "Potential read-only notification evidence …
// Notification is not automatically proof of beneficiary credit or finality."
// §14.5: SOURCE_STATUS_RECEIVED requires authenticated bank/PSP-originated
// status linked to exact native references. Retired under the Volume II
// archive rule.
// Compliant flow: provider-authenticated status ingestion via
// /api/sgtx/cases/{id}/orders/{orderId}/status and account-report exact-match
// reconciliation (financial.ts ingestAccountReport).
// ═════════════════════════════════════════════════════════════════════════════
import { v21DisabledSurface } from "@/lib/sgtx/http/disabled-route";

export async function POST() {
  return v21DisabledSurface({
    handler: "POST /api/sgtx/settlement/camt054",
    blueprintRef: "v21.2.10 §14.2 / §14.5 / §14.6",
    reason:
      "camt.054 notifications are read-only evidence, never settlement proof; status ingestion requires the authenticated provider source.",
    alternative:
      "POST /api/sgtx/cases/{id}/orders/{orderId}/status (provider-owned) + account-report ingestion with exact-match + REVIEW_REQUIRED quarantine.",
  });
}
