// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — INDIVIDUAL PORTAL ONBOARDING WIZARDS — Shared Types
// ═══════════════════════════════════════════════════════════════════════════════
// Blueprint authority: v18 §4.3 (canonical 6-step onboarding wizard, per-entity-type
// branching) as carried forward by v20 §6 — extended by the portal-individualization
// directive (2026-12-13): every role portal gets its OWN wizard definition, rendered
// by one shared top-of-line engine (react-hook-form + zod + framer-motion).
//
// A portal wizard DEFINITION is pure data + zod schemas + predicate functions:
//   • no React imports — safe on the server (canonical mirror APIs serialize it)
//   • the engine (src/components/sgtx/wizards/PortalWizard.tsx) renders any
//     definition, so each portal's wizard stays individual (steps, fields,
//     branding, readiness scoring) without forking engine code.
//
// Registered wizards live in ./registry.ts (one per portal, exporter first).
// ═══════════════════════════════════════════════════════════════════════════════

import type { z } from "zod";

/** SGTX platform entity types (Tenant.type values). */
export type PlatformEntityType =
  | "TRD" | "LSP" | "SHIP" | "LAB" | "QC" | "CBR"
  | "BANK" | "PFI" | "GOV" | "ADM" | "MP";

/** Field renderer kinds the engine understands. */
export type WizardFieldType =
  | "text" | "email" | "tel" | "number" | "textarea" | "select"
  | "radio-cards" | "toggle" | "checkbox" | "tags"
  // Portal-wizard special blocks (rendered by special-fields.tsx):
  | "country-select" | "entity-type-cards" | "address"
  | "country-docs" | "verified-ids" | "documents"
  | "incoterm-select" | "currency-select" | "hs-commodities"
  | "shipping-lines" | "ports" | "readiness" | "static";

export interface WizardFieldOption {
  value: string;
  label: string;
  description?: string;
}

export interface WizardField {
  /** Form key inside this step's values record. */
  name: string;
  label: string;
  type: WizardFieldType;
  required?: boolean;
  placeholder?: string;
  description?: string;
  aiHint?: string;
  options?: WizardFieldOption[];
  defaultValue?: unknown;
  /** Grid column span (1 = half width on desktop, 2 = full). Default 2. */
  colSpan?: 1 | 2;
  /** Conditional visibility — evaluated against the LIVE wizard context. */
  visibleWhen?: (ctx: WizardContext) => boolean;
  /** Key of the static block to render (only for type "static"). */
  block?: string;
  /** hs-commodities: also collect "typical packaging" per commodity
   *  (§4.3.6 TRD Buyer resources). */
  withPackaging?: boolean;
  min?: number;
  max?: number;
  rows?: number;
  maxLength?: number;
  /** Unit suffix for number inputs (e.g. "%"). */
  unit?: string;
}

/**
 * LIVE wizard context passed to schemas and renderers.
 * `country` reflects the in-progress form value when the step contains a
 * country selector (so dependent options update immediately), else the merged
 * draft value from earlier steps.
 */
export interface WizardContext {
  country: string;
  entityType: string;
  /** All values collected so far (merged across completed steps). */
  values: Record<string, unknown>;
  /** Values of the CURRENT step's form (live). */
  stepValues: Record<string, unknown>;
}

/** One wizard step: metadata + fields + a context-aware zod schema. */
export interface WizardStepDef {
  key: string;
  step: number;
  title: string;
  subtitle?: string;
  icon: WizardIconName;
  aiHint?: string;
  fields: WizardField[];
  /** Zod schema builder — context-aware so country/entity-dependent required
   *  fields (e.g. per-jurisdiction document numbers) validate correctly. */
  schema: (ctx: WizardContext) => z.ZodType;
  /** The single primary action (§4.3.1 one-click guarantee). */
  oneClickAction: string;
  /** Alt action label (draft autosave is always on — this documents it). */
  altActionLabel?: string;
  blueprintRef: string;
}

export type WizardIconName =
  | "building" | "fileText" | "shieldCheck" | "settings" | "package" | "rocket";

/**
 * ONE readiness checklist item inside a category (v21.2.10 §4.3.9.2).
 * `satisfiedBy` receives the merged draft values (all steps + engine-injected
 * flags like `__governorCleared`). `fixStep` is the wizard step KEY the
 * "Fix now" button jumps to (§4.3.9.5 one-click remediation).
 */
export interface ReadinessItemDef {
  id: string;
  name: string;
  description?: string;
  mandatory: boolean;
  satisfiedBy: (mergedValues: Record<string, unknown>) => boolean;
  /** Wizard step key for one-click remediation (§4.3.9.5). */
  fixStep?: string;
}

/**
 * Trade Readiness Assessment category — the FIVE canonical categories of
 * v21.2.10 §4.3.9.2 (Company 35%, Banking 25%, Trade 20%, Security 15%,
 * Legal 5%) with per-item checklists. When `items` is present the score is
 * computed from MANDATORY ITEMS ONLY (§4.3.9.3 formula), never weights.
 */
export interface ReadinessCategoryDef {
  id: string;
  name: string;
  description: string;
  weight: number;
  mandatory: boolean;
  satisfiedBy: (mergedValues: Record<string, unknown>) => boolean;
  /** Canonical per-item checklist (§4.3.9.2). */
  items?: ReadinessItemDef[];
}

/** Readiness status tier (v21.2.10 §4.3.9.3 threshold table). */
export type ReadinessTier = "FULLY_READY" | "MOSTLY_READY" | "PARTIALLY_READY" | "NOT_READY";

export interface ReadinessResult {
  /** §4.3.9.3: (Completed Mandatory Items / Total Mandatory Items) × 100. */
  scorePct: number;
  completedMandatory: number;
  totalMandatory: number;
  tier: ReadinessTier;
  /** Can the tenant create trades at this score? (§4.3.9.3) */
  canCreateTrade: boolean;
  /** Restriction note for the 70–84% band. */
  limitation: string | null;
}

/**
 * Deterministic readiness scoring per v21.2.10 §4.3.9.3 — the sole authority
 * used by both the live panel (special-fields.tsx) and the engine success
 * screen (PortalWizard.tsx).
 *
 *  100%         Fully Ready     — trade creation unlocked
 *  85–99%       Mostly Ready    — trade creation with warning
 *  70–84%       Partially Ready — limited: pre-approved corridors / <$10,000
 *  <70%         Not Ready       — trade creation blocked
 */
export function computeReadinessResult(
  categories: ReadinessCategoryDef[],
  mergedValues: Record<string, unknown>,
): ReadinessResult {
  const tierFor = (pct: number): ReadinessTier =>
    pct >= 100 ? "FULLY_READY" : pct >= 85 ? "MOSTLY_READY" : pct >= 70 ? "PARTIALLY_READY" : "NOT_READY";
  const limitationFor = (pct: number): string | null =>
    pct >= 70 && pct < 85
      ? "Only pre-approved corridors or low-value trades (<$10,000) allowed"
      : null;

  const items = categories.flatMap((c) => c.items ?? []);
  if (items.length === 0) {
    // Legacy weight-scored definition — convert satisfied weights to a
    // 0–100 percentage so the shared tier logic still applies (transitional
    // path only; all definitions use the canonical item model).
    const total = categories.reduce((sum, c) => sum + c.weight, 0);
    const score = categories.reduce(
      (sum, c) => sum + (c.satisfiedBy(mergedValues) ? c.weight : 0),
      0,
    );
    const pct = total > 0 ? Math.round((score / total) * 100) : 0;
    return {
      scorePct: pct,
      completedMandatory: 0,
      totalMandatory: 0,
      tier: tierFor(pct),
      canCreateTrade: pct >= 70,
      limitation: limitationFor(pct),
    };
  }
  const mandatory = items.filter((i) => i.mandatory);
  const totalMandatory = mandatory.length;
  const completedMandatory = mandatory.filter((i) => i.satisfiedBy(mergedValues)).length;
  // §4.3.9.3: Readiness Score = (Completed Mandatory Items / Total Mandatory Items) × 100
  const pct = totalMandatory > 0 ? Math.round((completedMandatory / totalMandatory) * 100) : 0;
  return {
    scorePct: pct,
    completedMandatory,
    totalMandatory,
    tier: tierFor(pct),
    canCreateTrade: pct >= 70,
    limitation: limitationFor(pct),
  };
}

/** A KYB document requirement (§4.3.4) — jurisdiction set layered with a
 *  per-portal set by the portal's `kybDocs` builder. */
export interface KybDocDef {
  key: string;
  label: string;
  description: string;
  mandatory: boolean;
  /** §4.3.3 statuses the block can show. */
  source: "JURISDICTION" | "PORTAL";
}

/** Verified Trade Profile identifiers (§4.3.2) — shared by every portal. */
export interface VerifiedIdPatternDef {
  label: string;
  pattern: RegExp;
  hint: string;
  batch?: boolean;
  authority: string;
}

/** A complete individual onboarding wizard for one role portal. */
export interface PortalWizardDefinition {
  /** URL key — /join?portal={portalKey} (e.g. "exporter"). */
  portalKey: string;
  /** portal-config.ts portal id (e.g. "trader-seller"). */
  portalId: string;
  /** Portal number in the 12-portal showcase (§5). */
  portalNumber: number;
  name: string;
  roleLabel: string;
  entityType: PlatformEntityType;
  /** Trader mode locked by this wizard (EXPORTER → "SELL"). Undefined for
   *  non-trader portals (LSP/SHIP/LAB/QC/CBR/BANK/PFI/GOV/ADM/MP). */
  traderMode?: "BUY" | "SELL" | "DUAL";
  /** §4.3.3 dynamic document list — jurisdiction docs merged with this
   *  portal's individual set (builder is framework-free). */
  kybDocs: (country: string) => KybDocDef[];
  /** Chip label for the portal-specific doc rows (e.g. "exporter set"). */
  kybSetLabel: string;
  /** Callout text on the step-1 lock block (trader-mode-lock / role-lock). */
  roleLockNote: string;
  /** Brand accent hex (mirrors portals-showcase.tsx). */
  accent: string;
  gradient: string;
  tagline: string;
  heroTitle: string;
  heroSubtitle: string;
  totalSteps: number;
  /** §4.3.9.3 blocked threshold — the Governor blocks trade.create below
   *  this score (v21.2.10 canonical value: 70). */
  readinessThreshold: number;
  steps: WizardStepDef[];
  readiness: ReadinessCategoryDef[];
  blueprintRefs: string[];
  /** §4.3.1 — the wizard never suggests counterparties. */
  nonMarketplaceRule: string;
}

/** Persisted draft (localStorage + /api/v1/onboarding/draft). */
export interface WizardDraft {
  portal: string;
  version: number;
  currentStep: number;
  gtid?: string;
  onboardingToken?: string;
  steps: Record<string, Record<string, unknown>>;
  savedAt?: string;
}

/** Engine-injected flag in the merged value set passed to readiness scoring. */
export const GOVERNOR_CLEARED_FLAG = "__governorCleared";

/**
 * Engine-injected flag — the Ed25519 keypair (passkey anchor) is issued with
 * the provisional GTID at Step 1 (§4.3.9.2 Security: "Passkey enrolled").
 */
export const PASSKEY_ENROLLED_FLAG = "__passkeyEnrolled";

/** JSON-safe serialized shape for canonical mirror APIs. */
export interface SerializedWizardDefinition {
  portal_key: string;
  portal_id: string;
  portal_number: number;
  name: string;
  role_label: string;
  entity_type: string;
  trader_mode: string | null;
  accent: string;
  tagline: string;
  total_steps: number;
  readiness_threshold: number;
  blueprint_refs: string[];
  non_marketplace_rule: string;
  steps: Array<{
    key: string;
    step: number;
    title: string;
    subtitle: string | null;
    icon: string;
    ai_hint: string | null;
    one_click_action: string;
    blueprint_ref: string;
    fields: Array<{
      name: string;
      label: string;
      type: string;
      required: boolean;
      description: string | null;
      ai_hint: string | null;
      col_span: number;
      conditional: boolean;
    }>;
  }>;
  readiness: Array<{
    id: string;
    name: string;
    description: string;
    weight: number;
    mandatory: boolean;
  }>;
}

/** Serialize a wizard definition for API mirrors (drops functions & schemas). */
export function serializeWizardDefinition(
  def: PortalWizardDefinition,
): SerializedWizardDefinition {
  return {
    portal_key: def.portalKey,
    portal_id: def.portalId,
    portal_number: def.portalNumber,
    name: def.name,
    role_label: def.roleLabel,
    entity_type: def.entityType,
    trader_mode: def.traderMode ?? null,
    accent: def.accent,
    tagline: def.tagline,
    total_steps: def.totalSteps,
    readiness_threshold: def.readinessThreshold,
    blueprint_refs: def.blueprintRefs,
    non_marketplace_rule: def.nonMarketplaceRule,
    steps: def.steps.map((s) => ({
      key: s.key,
      step: s.step,
      title: s.title,
      subtitle: s.subtitle ?? null,
      icon: s.icon,
      ai_hint: s.aiHint ?? null,
      one_click_action: s.oneClickAction,
      blueprint_ref: s.blueprintRef,
      fields: s.fields.map((f) => ({
        name: f.name,
        label: f.label,
        type: f.type,
        required: Boolean(f.required),
        description: f.description ?? null,
        ai_hint: f.aiHint ?? null,
        col_span: f.colSpan ?? 2,
        conditional: typeof f.visibleWhen === "function",
      })),
    })),
    readiness: def.readiness.map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      weight: r.weight,
      mandatory: r.mandatory,
    })),
  };
}
