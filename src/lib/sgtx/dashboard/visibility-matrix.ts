// SGTX v21.3 §32.8 — Cross-Portal Visibility Matrix [Normative]
// ============================================================================
// "The matrix fixes what each dashboard may show.
//    F = full within the tenant's own trades and scope;
//    S = summary or limited fields needed for the role;
//    G = governed break-glass access (Class A approval, reason, time limit,
//        Loom record);
//    – = none.
//  A contract test exists for every cell marked –."
//
// Portal column order (§32.8 table): BUY SEL LSP SHIP LAB QC CBR BANK PFI
// GOV ADM MP. Footnotes are preserved verbatim from the blueprint:
//   *  own financing only
//   †  own quote or bid only; competing quotes and rival bids never visible
//   ‡  within the authority's legal basis
//   §  own side of the declaration (exporter or importer)
//   §§ only where the party is the fee debtor
//   ¶  only the legs where the party is debtor or payee
//   #  only the instructions the bank executes, or the financier's own
//      repayments
//   || only where the party holds evidence or is a respondent in the case
//
// Enforcement: `maySee` / `assertMaySee` bind card payloads (DR-2 server-side
// scope) — a cell marked NONE must never surface data for that portal
// (AT-D-G7: a contract check per cell marked none).

import type { DashboardPortalId, VisibilityObjectKey } from "./cards";

export type VisibilityLevel = "FULL" | "SUMMARY" | "GOVERNED" | "NONE";

export interface VisibilityCell {
  level: VisibilityLevel;
  /** §32.8 footnote constraining a FULL cell (e.g. "own quote or bid only"). */
  note?: string;
}

/** The 12 portal columns in §32.8 order. */
export const MATRIX_PORTALS: readonly DashboardPortalId[] = [
  "trader-buyer", "trader-seller", "lsp", "ship", "lab", "qc", "cbr",
  "bank", "pfi", "gov", "admin", "marketplace-partner",
];

export interface VisibilityObjectDef {
  key: VisibilityObjectKey;
  label: string;
  /** 12 cells in MATRIX_PORTALS order. */
  cells: VisibilityCell[];
}

const F = (note?: string): VisibilityCell => ({ level: "FULL", note });
const S = (): VisibilityCell => ({ level: "SUMMARY" });
const G = (): VisibilityCell => ({ level: "GOVERNED" });
const N = (): VisibilityCell => ({ level: "NONE" });

// ─────────────────────────────────────────────────────────────────────────────
// The §32.8 matrix — 22 data objects × 12 portals (transcribed verbatim)
// ─────────────────────────────────────────────────────────────────────────────

export const VISIBILITY_MATRIX: readonly VisibilityObjectDef[] = [
  {
    key: "request_commercial_terms",
    label: "Request commercial terms (price, quantity, Incoterm)",
    cells: [F(), F(), S(), S(), S(), S(), F(), S(), S(), S(), N(), N()],
  },
  {
    key: "seller_cost_margin",
    label: "Seller cost, margin, scenarios, private bids",
    cells: [N(), F(), N(), N(), N(), N(), N(), N(), N(), N(), N(), N()],
  },
  {
    key: "buyer_financing_declaration",
    label: "Buyer financing declaration, CFR, facility",
    cells: [F(), N(), N(), N(), N(), N(), N(), S(), S(), N(), S(), N()],
  },
  {
    key: "seller_financing_declaration",
    label: "Seller financing declaration, CFR, facility",
    cells: [N(), F(), N(), N(), N(), N(), N(), S(), S(), N(), S(), N()],
  },
  {
    key: "financing_bids_credit_intelligence",
    label: "Financing bids and credit intelligence",
    cells: [
      F("own financing only"), F("own financing only"), N(), N(), N(), N(), N(),
      F("own instructions only"), F("own instructions only"), N(), N(), N(),
    ],
  },
  {
    key: "logistics_quotes",
    label: "Logistics quotes",
    cells: [
      S(), F(), F("own quote or bid only"), F("own quote or bid only"),
      N(), N(), F("own quote or bid only"), N(), N(), N(), N(), N(),
    ],
  },
  {
    key: "packing_plan",
    label: "Packing plan",
    cells: [S(), F(), S(), S(), S(), S(), S(), N(), N(), N(), N(), N()],
  },
  {
    key: "laboratory_requests_results",
    label: "Laboratory requests and results",
    cells: [
      F(), F(), N(), N(), F(), S(), F(), S(), S(), F("within the authority's legal basis"), N(), N(),
    ],
  },
  {
    key: "qc_reports_verdicts",
    label: "QC reports and verdicts",
    cells: [F(), F(), S(), S(), N(), F(), S(), S(), S(), S(), N(), N()],
  },
  {
    key: "customs_declarations_correspondence",
    label: "Customs declarations and authority correspondence",
    cells: [
      F("own side of the declaration"), F("own side of the declaration"), S(), S(),
      N(), N(), F(), S(), S(), F("within the authority's legal basis"), N(), N(),
    ],
  },
  {
    key: "booking_bl_ebl_release",
    label: "Booking, B/L, eBL, release authorisation",
    cells: [F(), F(), F(), F(), N(), N(), S(), S(), S(), S(), N(), N()],
  },
  {
    key: "milestones",
    label: "Milestones (verified and planned, labelled)",
    cells: [F(), F(), F(), F(), S(), S(), F(), S(), S(), F(), S(), N()],
  },
  {
    key: "payment_legs_bank_evidence",
    label: "Payment legs and bank evidence",
    cells: [
      F("only the legs where the party is debtor or payee"),
      F("only the legs where the party is debtor or payee"),
      F("only the legs where the party is debtor or payee"),
      F("only the legs where the party is debtor or payee"),
      F("only the legs where the party is debtor or payee"),
      F("only the legs where the party is debtor or payee"),
      F("only the legs where the party is debtor or payee"),
      F("own instructions only"),
      F("own instructions only"),
      F("within the authority's legal basis"),
      S(), N(),
    ],
  },
  {
    key: "fee_decision_feelock",
    label: "Fee decision and FeeLock",
    cells: [S(), F(), N(), N(), N(), N(), N(), N(), N(), S(), F(), N()],
  },
  {
    key: "disputes_evidence_packages",
    label: "Disputes and evidence packages",
    cells: [
      F(), F(),
      F("only where the party holds evidence or is a respondent in the case"),
      F("only where the party holds evidence or is a respondent in the case"),
      F("only where the party holds evidence or is a respondent in the case"),
      F("only where the party holds evidence or is a respondent in the case"),
      F("only where the party holds evidence or is a respondent in the case"),
      F("only where the party holds evidence or is a respondent in the case"),
      F("only where the party holds evidence or is a respondent in the case"),
      S(), G(), N(),
    ],
  },
  {
    key: "trust_reputation",
    label: "Trust, reputation (consented fields)",
    cells: [S(), S(), S(), S(), S(), S(), S(), S(), S(), S(), F(), N()],
  },
  {
    key: "audit_trail_loom",
    label: "Audit trail (Loom) for own events",
    cells: [F(), F(), F(), F(), F(), F(), F(), F(), F(), F(), F(), N()],
  },
  {
    key: "credit_exposure_cover",
    label: "Credit exposure and credit-cover data",
    cells: [S(), F(), N(), N(), N(), N(), N(), S(), N(), N(), N(), N()],
  },
  {
    key: "destination_survey_umpire",
    label: "Destination survey and umpire results",
    cells: [F(), F(), N(), N(), F(), F(), S(), S(), S(), S(), N(), N()],
  },
  {
    key: "cancellation_termination_records",
    label: "Cancellation and termination records",
    cells: [F(), F(), S(), S(), S(), S(), S(), S(), S(), S(), S(), N()],
  },
  {
    key: "sgtx_fee_invoice_statement",
    label: "SGTX fee invoice and statement",
    cells: [
      F("only where the party is the fee debtor"), F("only where the party is the fee debtor"),
      N(), N(), N(), N(), N(), N(), N(), S(), F(), N(),
    ],
  },
  {
    key: "partner_leads_keys_webhooks",
    label: "Partner leads, keys, webhooks",
    cells: [N(), N(), N(), N(), N(), N(), N(), N(), N(), N(), F(), F()],
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// Lookups & enforcement (AT-D-G7)
// ─────────────────────────────────────────────────────────────────────────────

const MATRIX_BY_KEY = new Map(VISIBILITY_MATRIX.map((o) => [o.key, o]));

export function getVisibilityObject(key: VisibilityObjectKey): VisibilityObjectDef | undefined {
  return MATRIX_BY_KEY.get(key);
}

/** Cell for (object, portal) — always resolves; NONE for unknown pairs. */
export function visibilityFor(key: VisibilityObjectKey, portal: DashboardPortalId): VisibilityCell {
  const obj = MATRIX_BY_KEY.get(key);
  if (!obj) return { level: "NONE" };
  const idx = MATRIX_PORTALS.indexOf(portal);
  if (idx < 0) return { level: "NONE" };
  return obj.cells[idx] ?? { level: "NONE" };
}

/** AT-D-G7 contract check: does the portal see this object at all? */
export function maySee(key: VisibilityObjectKey, portal: DashboardPortalId): boolean {
  return visibilityFor(key, portal).level !== "NONE";
}

/**
 * Throwing variant used by server card computation (DR-2): a card whose
 * visibility objects are all NONE for the requesting portal is refused
 * before any data leaves the server.
 */
export function assertMaySee(key: VisibilityObjectKey, portal: DashboardPortalId): void {
  const cell = visibilityFor(key, portal);
  if (cell.level === "NONE") {
    throw new Error(
      `Visibility matrix violation (§32.8): portal ${portal} may not see "${key}" — the cell is NONE`,
    );
  }
}

/** Cards may only read objects the matrix allows for the portal. */
export function filterVisibleObjects(
  keys: readonly VisibilityObjectKey[],
  portal: DashboardPortalId,
): VisibilityObjectKey[] {
  return keys.filter((k) => maySee(k, portal));
}

// ─────────────────────────────────────────────────────────────────────────────
// Import-time invariants — the matrix can never silently drift from §32.8
// ─────────────────────────────────────────────────────────────────────────────

(function assertMatrixInvariants(): void {
  // 1. 22 data objects.
  if (VISIBILITY_MATRIX.length !== 22) {
    throw new Error(`Visibility matrix invariant: expected 22 data objects, found ${VISIBILITY_MATRIX.length}`);
  }
  // 2. Every object carries exactly 12 cells in portal order.
  for (const obj of VISIBILITY_MATRIX) {
    if (obj.cells.length !== MATRIX_PORTALS.length) {
      throw new Error(`Visibility matrix invariant: object "${obj.key}" must have ${MATRIX_PORTALS.length} cells`);
    }
  }
  // 3. Structural spot-checks from the blueprint's must-never-see rows:
  //    seller cost is SEL-only; partner data is ADM+MP-only; MP sees nothing
  //    commercial; GOV never sees seller cost or financing declarations.
  const sc = visibilityFor("seller_cost_margin", "trader-seller");
  if (sc.level !== "FULL") throw new Error("Visibility matrix: seller_cost_margin must be FULL for SEL");
  for (const p of MATRIX_PORTALS) {
    if (p === "trader-seller") continue;
    if (visibilityFor("seller_cost_margin", p).level !== "NONE") {
      throw new Error(`Visibility matrix: seller_cost_margin must be NONE for ${p}`);
    }
  }
  for (const p of MATRIX_PORTALS) {
    const partner = visibilityFor("partner_leads_keys_webhooks", p);
    const allowed = p === "admin" || p === "marketplace-partner";
    if (allowed !== (partner.level === "FULL")) {
      throw new Error(`Visibility matrix: partner_leads_keys_webhooks wrong for ${p}`);
    }
    if (p === "marketplace-partner") {
      // MP carries no trade content at all (AT-D-MP-03).
      for (const obj of VISIBILITY_MATRIX) {
        if (obj.key !== "partner_leads_keys_webhooks" && visibilityFor(obj.key, p).level !== "NONE") {
          throw new Error(`Visibility matrix: MP must never see "${obj.key}"`);
        }
      }
    }
  }
  // 4. GOV never sees commercial terms beyond its legal basis (summary), and
  //    never seller cost / financing declarations.
  for (const key of ["buyer_financing_declaration", "seller_financing_declaration"] as const) {
    if (visibilityFor(key, "gov").level !== "NONE") {
      throw new Error(`Visibility matrix: GOV must never see "${key}"`);
    }
  }
})();
