// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — PORTAL WIZARD REGISTRY
// ═══════════════════════════════════════════════════════════════════════════════
// Registry of INDIVIDUAL per-portal onboarding wizards (blueprint directive
// 2026-12-13: "be sure that each portal has its individual wizard"). One
// entry per role portal; portals are migrated onto their individual wizard
// one at a time (Exporter first). Until a portal's wizard is registered,
// /join falls back to the legacy shared RegistrationGateway.
//
// URL: /join?portal={portalKey}        e.g. /join?portal=exporter
// API:  /api/sgtx/onboarding/wizard?portal={portalKey}
// ═══════════════════════════════════════════════════════════════════════════════

import { EXPORTER_WIZARD } from "./exporter";
import { IMPORTER_WIZARD } from "./importer";
import type { PortalWizardDefinition } from "./types";

/** All registered individual portal wizards. */
export const PORTAL_WIZARDS: Record<string, PortalWizardDefinition> = {
  importer: IMPORTER_WIZARD,
  exporter: EXPORTER_WIZARD,
};

/** Alias keys accepted in URLs (e.g. the portal-config id). */
const PORTAL_KEY_ALIASES: Record<string, string> = {
  "trader-buyer": "importer",
  buyer: "importer",
  "trader-seller": "exporter",
  seller: "exporter",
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
