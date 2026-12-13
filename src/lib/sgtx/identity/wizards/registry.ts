// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — PORTAL WIZARD REGISTRY
// ═══════════════════════════════════════════════════════════════════════════════
// Registry of INDIVIDUAL per-portal onboarding wizards (blueprint directive
// 2026-12-13: "be sure that each portal has its individual wizard"). One
// entry per role portal — all 12 portals of the v20 §5 master registry now
// have their individual wizard (Exporter delivered first as the golden
// template, then the remaining eleven).
//
// URL: /join?portal={portalKey}        e.g. /join?portal=exporter
// API:  /api/sgtx/onboarding/wizard?portal={portalKey}
// ═══════════════════════════════════════════════════════════════════════════════

import { EXPORTER_WIZARD } from "./exporter";
import { IMPORTER_WIZARD } from "./importer";
import { LSP_WIZARD } from "./lsp";
import { SHIP_WIZARD } from "./ship";
import { LAB_WIZARD } from "./lab";
import { QC_WIZARD } from "./qc";
import { CBR_WIZARD } from "./cbr";
import { BANK_WIZARD } from "./bank";
import { PFI_WIZARD } from "./pfi";
import { GOV_WIZARD } from "./gov";
import { ADMIN_WIZARD } from "./admin";
import { MP_WIZARD } from "./mp";
import type { PortalWizardDefinition } from "./types";

/** All registered individual portal wizards (12/12 — v20 §5 master registry). */
export const PORTAL_WIZARDS: Record<string, PortalWizardDefinition> = {
  exporter: EXPORTER_WIZARD,
  importer: IMPORTER_WIZARD,
  lsp: LSP_WIZARD,
  ship: SHIP_WIZARD,
  lab: LAB_WIZARD,
  qc: QC_WIZARD,
  cbr: CBR_WIZARD,
  bank: BANK_WIZARD,
  pfi: PFI_WIZARD,
  gov: GOV_WIZARD,
  admin: ADMIN_WIZARD,
  "marketplace-partner": MP_WIZARD,
};

/** Alias keys accepted in URLs (portal-config ids + friendly names). */
const PORTAL_KEY_ALIASES: Record<string, string> = {
  // portal-config.ts ids
  "trader-seller": "exporter",
  "trader-buyer": "importer",
  "marketplace-partner": "marketplace-partner",
  // friendly aliases
  seller: "exporter",
  buyer: "importer",
  "customs-broker": "cbr",
  "private-financier": "pfi",
  "platform-admin": "admin",
  partner: "marketplace-partner",
  mp: "marketplace-partner",
  carrier: "ship",
};

/** Look up a wizard by portal key (case-insensitive, alias-aware). */
export function getPortalWizard(
  key: string | null | undefined,
): PortalWizardDefinition | null {
  if (!key) return null;
  const normalized = key.trim().toLowerCase();
  const resolved = PORTAL_KEY_ALIASES[normalized] ?? normalized;
  return PORTAL_WIZARDS[resolved] ?? null;
}

/** Keys of portals that already have their individual wizard. */
export function individualWizardPortals(): string[] {
  return Object.keys(PORTAL_WIZARDS);
}
