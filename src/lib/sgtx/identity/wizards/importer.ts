// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — IMPORTER ONBOARDING WIZARD (Portal #1 · trader-buyer · TRADER_BUYER)
// ═══════════════════════════════════════════════════════════════════════════════
// The individual onboarding wizard for the Importer role (Buyer portal).
// Blueprint authority:
//   • v18 §4.3 — canonical 6-step onboarding wizard
//   • v18 §4.3.2 — Step 2 org details: Import Licence (TRD-only field) +
//     Verified Trade Profile (LEI / DUNS / Customs Reg / Chamber / VAT)
//   • v18 §4.3.3 — Step 3 KYB document set for TRD (importer variant:
//     import licence certificate instead of the export licence)
//   • v18 §4.3.5 — Step 4 TRD-specific: trader mode (BUY — locked),
//     default incoterm, preferred currency + all-tenant consents
//   • v18 §4.3.6 — Step 5 TRD (Buyer) resources: saved commodities
//     (HS code, description, typical packaging), saved ports, preferred
//     logistics providers (from contacts, if any)
//   • v18 §4.3.9 — Trade Readiness Assessment (8 categories, weights, ≥80)
//   • v20 §5.1 — Portal #1 role Importer · TRADER_BUYER · "Import ·
//     Inbound · Settlement" · 13-section trade request
// ═══════════════════════════════════════════════════════════════════════════════

import { z } from "zod";
import { INCOTERMS } from "@/lib/sgtx/reference-data/incoterms-2020";
import { CURRENCIES } from "@/lib/sgtx/reference-data/iso-currencies";
import { isWellFormedHsCode } from "@/lib/sgtx/reference-data/hs-classification";
import {
  ORG_BASE_FIELDS,
  ORG_BASE_SHAPE,
  ORG_VERIFIED_IDS_FIELD,
  PROFILE_ALL_TENANT_FIELDS,
  PROFILE_ALL_TENANT_SHAPE,
  isArrayOfStrings,
  kybDocsSatisfied,
  makeKybStep,
  mergeKybDocs,
  readinessCategory,
  readinessDocuments,
  readinessGovernor,
  readinessIdentity,
  readinessProfile,
  welcomeStep,
  refineOrgBase,
  sandboxStep,
  financingNotApplicable,
} from "./portal-kit";
import type { KybDocDef, PortalWizardDefinition, WizardStepDef } from "./types";

// ─────────────────────────────────────────────────────────────────────────────
// Importer KYB document set (§4.3.3 TRD list — importer variant)
// ─────────────────────────────────────────────────────────────────────────────

const IMPORTER_KYB_DOCS: KybDocDef[] = [
  {
    key: "import_licence_cert",
    label: "Import Licence (certificate copy)",
    description: "Importer-specific — validated against the customs system (§4.3.2).",
    mandatory: true,
    source: "PORTAL",
  },
  {
    key: "ubo_declaration",
    label: "UBO Declaration (structured)",
    description: "Ultimate beneficial owners: name, nationality, ownership % (§4.3.2).",
    mandatory: true,
    source: "PORTAL",
  },
  {
    key: "bank_letter",
    label: "Bank Account Confirmation Letter",
    description: "Optional — strengthens Tier 2+ verification and settlement setup.",
    mandatory: false,
    source: "PORTAL",
  },
  {
    key: "sanctions_declaration",
    label: "Sanctions Self-Declaration",
    description: "Pre-filled by the platform — you sign to confirm (§4.3.3).",
    mandatory: true,
    source: "PORTAL",
  },
];

const IMPORTER_KEY_ALIASES: Record<string, string> = {
  bank_letter: "bank_reference",
  sanctions_declaration: "sanctions_self_declaration",
};

export function buildImporterKybDocs(country: string): KybDocDef[] {
  return mergeKybDocs(country, IMPORTER_KYB_DOCS, IMPORTER_KEY_ALIASES);
}

// ─────────────────────────────────────────────────────────────────────────────
// Zod schemas (context-aware builders — zod v4)
// ─────────────────────────────────────────────────────────────────────────────

function step2Schema(ctx: Parameters<typeof refineOrgBase>[0]) {
  return z
    .object({
      ...ORG_BASE_SHAPE,
      importLicenceNumber: z
        .string()
        .trim()
        .min(3, "Import licence number is required for importers (TRD-only field)"),
    })
    .superRefine((values, refineCtx) => refineOrgBase(ctx, values, refineCtx));
}

const incotermCodes = INCOTERMS.map((i) => i.code) as [string, ...string[]];
const currencyCodes = CURRENCIES.map((c) => c.code) as [string, ...string[]];

const step4Schema = z.object({
  defaultIncoterm: z.enum(incotermCodes, "Select your default incoterm"),
  preferredCurrency: z.enum(currencyCodes, "Select your preferred currency"),
  ...PROFILE_ALL_TENANT_SHAPE,
});

const step5Schema = z
  .object({
    commodities: z.array(z.object({ name: z.string(), hsCode: z.string() })),
    importPorts: z.array(z.string()),
    preferredLsps: z.array(z.string()),
  })
  .superRefine((values, refineCtx) => {
    values.commodities.forEach((c, i) => {
      if (!c.name.trim()) {
        refineCtx.addIssue({
          code: "custom",
          path: ["commodities", i, "name"],
          message: "Commodity name is required",
        });
      }
      if (!isWellFormedHsCode(c.hsCode)) {
        refineCtx.addIssue({
          code: "custom",
          path: ["commodities", i, "hsCode"],
          message: "HS code must be 6 digits (HS-6) — use the suggestion hint",
        });
      }
    });
  });

// ─────────────────────────────────────────────────────────────────────────────
// Steps (6, §4.3 order)
// ─────────────────────────────────────────────────────────────────────────────

const steps: WizardStepDef[] = [
  welcomeStep({
    subtitle:
      "Confirm your operating jurisdiction — the Governor issues your provisional GTID and validates that TRD entities are allowed here.",
    lockBlock: "trader-mode-lock",
  }),
  {
    key: "organization",
    step: 2,
    title: "Organization & Verified Trade Profile",
    subtitle:
      "Core legal and commercial identifiers for your import business, plus optional verified identifiers that raise your trust score.",
    icon: "fileText",
    aiHint: "A2 — HF Donut extraction from uploaded PDFs",
    blueprintRef: "§4.3.3",
    oneClickAction: "Verify & Continue",
    altActionLabel: "Save draft",
    schema: step2Schema,
    fields: [
      ...ORG_BASE_FIELDS.slice(0, 3),
      {
        name: "importLicenceNumber",
        label: "Import Licence Number",
        type: "text",
        required: true,
        placeholder: "IMP-2026-04891",
        description: "TRD-only field — validated against the customs system.",
        aiHint: "A2 extraction",
      },
      ORG_BASE_FIELDS[3],
      ORG_VERIFIED_IDS_FIELD,
    ],
  },
  makeKybStep(buildImporterKybDocs, {
    subtitle:
      "Upload your importer document set. Every file is fingerprinted (SHA-256) and queued for compliance review — the platform cross-references government registries.",
    aiHint: "A2 — HF Donut + registry cross-check",
    docSetLabel: "Importer Document Set",
  }),
  {
    key: "profile",
    step: 4,
    title: "Importer Profile Configuration",
    subtitle:
      "Defaults that pre-fill your 13-section trade request (incoterm, currency) and your Smart Inbox preferences.",
    icon: "settings",
    aiHint: "A1 — pre-selects sensible defaults",
    blueprintRef: "§4.3.5",
    oneClickAction: "Save Preferences",
    altActionLabel: "Skip",
    schema: () => step4Schema,
    fields: [
      {
        name: "defaultIncoterm",
        label: "Default Incoterm (Incoterms 2020)",
        type: "incoterm-select",
        required: true,
        defaultValue: "FOB",
        description: "Pre-fills your 13-section trade request — buyer-side default is FOB.",
      },
      {
        name: "preferredCurrency",
        label: "Preferred Currency",
        type: "currency-select",
        required: true,
        description: "Display currency — the actual trade currency can differ.",
      },
      ...PROFILE_ALL_TENANT_FIELDS,
    ],
  },
  {
    key: "resources",
    step: 5,
    title: "First Import Setup (optional)",
    subtitle:
      "Pre-configure your import operation — saved commodities, import ports and the logistics providers you already work with. You can skip everything.",
    icon: "package",
    aiHint: "A1 — suggests default fee ranges from anonymised platform aggregates",
    blueprintRef: "§4.3.6",
    oneClickAction: "Save Resources",
    altActionLabel: "Skip",
    schema: () => step5Schema,
    fields: [
      {
        name: "commodities",
        label: "Saved Commodities (HS code)",
        type: "hs-commodities",
        description: "Each commodity needs a 6-digit HS code — the chapter is looked up automatically.",
      },
      {
        name: "importPorts",
        label: "Import Ports",
        type: "ports",
        description: "Ports you import through most often (UN/LOCODE suggested).",
      },
      {
        name: "preferredLsps",
        label: "Preferred Logistics Providers",
        type: "tags",
        placeholder: "Delta Logistics, Cairo Freight…",
        description:
          "Providers you already work with, from your own contacts. The platform never auto-suggests counterparties.",
      },
    ],
  },
  sandboxStep({
    subtitle:
      "Practice one import trade end-to-end in an isolated sandbox, then submit for Governor review. Your Trade Readiness is scored live below.",
    readinessLabel: "Trade Readiness Assessment",
  }),
];

// ─────────────────────────────────────────────────────────────────────────────
// Trade Readiness Assessment (§4.3.9) — importer mapping
// ─────────────────────────────────────────────────────────────────────────────

const IMPORTER_READINESS: PortalWizardDefinition["readiness"] = [
  readinessIdentity(
    "KYB documents submitted — VERIFIED status granted by a compliance officer after sanctions screening.",
    buildImporterKybDocs,
  ),
  readinessProfile(
    "Trader mode (BUY), default incoterm, preferred currency and language set.",
    (m) =>
      typeof m.defaultIncoterm === "string" &&
      typeof m.preferredCurrency === "string" &&
      typeof m.preferredLanguage === "string",
  ),
  readinessCategory(
    "contacts",
    "Saved Counterparties",
    "At least one preferred logistics provider from your own contacts — the platform never auto-suggests.",
    false,
    (m) => isArrayOfStrings(m.preferredLsps) && m.preferredLsps.length > 0,
  ),
  readinessCategory(
    "commodities",
    "Saved Commodities",
    "At least one import commodity with a valid HS code.",
    false,
    (m) => Array.isArray(m.commodities) && m.commodities.length > 0,
  ),
  readinessCategory(
    "logistics",
    "Logistics Plan",
    "At least one saved import port.",
    false,
    (m) => isArrayOfStrings(m.importPorts) && m.importPorts.length > 0,
  ),
  readinessCategory(
    "financing",
    "Financing Pre-Cleared (optional)",
    "Optional — declare financing intent in the portal after onboarding (Bank / PFI portals).",
    false,
    financingNotApplicable,
  ),
  readinessDocuments(),
  readinessGovernor(),
];

// ─────────────────────────────────────────────────────────────────────────────
// The Importer wizard definition
// ─────────────────────────────────────────────────────────────────────────────

export const IMPORTER_WIZARD: PortalWizardDefinition = {
  portalKey: "importer",
  portalId: "trader-buyer",
  portalNumber: 1,
  name: "Importer Onboarding Wizard",
  roleLabel: "Importer (Buyer)",
  entityType: "TRD",
  traderMode: "BUY",
  kybDocs: buildImporterKybDocs,
  kybSetLabel: "importer set",
  roleLockNote:
    "You are onboarding as an importer (buyer-side trader). Dual-mode (BUY + SELL) can be enabled later in Company Admin — the Buyer portal starts in BUY mode.",
  accent: "#60a5fa",
  gradient: "linear-gradient(135deg,#3b82f6,#60a5fa)",
  tagline: "Import · Inbound · Settlement",
  heroTitle: "Join SGTX as an Importer",
  heroSubtitle:
    "Six steps to your GTID: register your import business, verify your trade profile, upload KYB documents, configure your buyer defaults, pre-load your import catalogue, and go live under Governor review.",
  totalSteps: steps.length,
  readinessThreshold: 80,
  steps,
  readiness: IMPORTER_READINESS,
  blueprintRefs: [
    "v18 §4.3 (canonical 6-step wizard)",
    "v18 §4.3.2 (org details + verified trade profile + import licence TRD-only)",
    "v18 §4.3.3 (KYB document set TRD — importer variant)",
    "v18 §4.3.5 (TRD-specific profile: trader mode, incoterm, currency)",
    "v18 §4.3.6 (TRD Buyer resources: commodities, ports, preferred logistics providers)",
    "v18 §4.3.9 (Trade Readiness Assessment)",
    "v20 §5.1 (Portal #1 — TRADER_BUYER · Import · Inbound · Settlement)",
  ],
  nonMarketplaceRule:
    "This wizard never suggests counterparties or service providers. AI suggestions are limited to anonymised, differentially private statistics.",
};
