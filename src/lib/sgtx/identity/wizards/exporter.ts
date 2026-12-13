// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — EXPORTER ONBOARDING WIZARD (Portal #2 · trader-seller · TRADER_SELLER)
// ═══════════════════════════════════════════════════════════════════════════════
// The individual onboarding wizard for the Exporter role (Seller portal).
// Blueprint authority:
//   • v18 §4.3 — canonical 6-step onboarding wizard
//   • v18 §4.3.2 — Step 2 fields incl. "Export/Import License Number —
//     mandatory for TRD only" + Verified Trade Profile (LEI / DUNS /
//     Customs Registration / Chamber of Commerce / VAT, each with one-click
//     verify) + DUNS 24h batch verification outcome
//   • v18 §4.3.3 — Step 3 KYB document list for TRD (Egypt example):
//     commercial register extract, tax registration, export licence, UBO
//     declaration, bank letter (optional), sanctions self-declaration
//   • v18 §4.3.5 — Step 4 TRD-specific: trader mode, default incoterm,
//     preferred currency + all-tenant consents (voice stress off by default,
//     offline mobile sync, anonymous market intelligence panel)
//   • v18 §4.3.6 — Step 5 TRD (Seller) resources: service catalogue (packing
//     options, default EXW margins), preferred shipping lines, laboratory
//     contacts, saved commodities (HS code), saved ports
//   • v18 §4.3.9 — Trade Readiness Assessment (8 categories, weights, ≥80)
//   • v20 §5 — Portal #2 role Exporter · TRADER_SELLER · "Export · Outbound ·
//     Pricing" · dualMode (only dual portal)
//
// Tech: zod 4 per-step schemas (context-aware builders), reference-data driven
// (countries, Incoterms 2020, ISO currencies, HS classification, shipping
// lines, worldwide ports). No React — rendered by the shared PortalWizard
// engine.
// ═══════════════════════════════════════════════════════════════════════════════

import { z } from "zod";
import {
  getCountryRequiredDocuments,
} from "@/lib/sgtx/onboarding/countries";
import { INCOTERMS } from "@/lib/sgtx/reference-data/incoterms-2020";
import { CURRENCIES } from "@/lib/sgtx/reference-data/iso-currencies";
import { isWellFormedHsCode } from "@/lib/sgtx/reference-data/hs-classification";
import type {
  KybDocDef,
  PortalWizardDefinition,
  VerifiedIdPatternDef,
  WizardContext,
  WizardStepDef,
} from "./types";

// Shared re-exports (the exporter wizard is the golden template — newer
// portal definitions import the doc contract from ./types directly).
export type { KybDocDef } from "./types";

// ─────────────────────────────────────────────────────────────────────────────
// Exporter KYB document set (§4.3.3 TRD list layered on jurisdiction docs)
// ─────────────────────────────────────────────────────────────────────────────

const EXPORTER_KYB_DOCS: KybDocDef[] = [
  {
    key: "export_licence_cert",
    label: "Export Licence (certificate copy)",
    description: "Exporter-specific — validated against the customs system (§4.3.2).",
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

/** Jurisdiction docs (from the country registry) + the exporter-specific set.
 *  Jurisdiction keys that mean the same thing as an exporter doc are MERGED
 *  (the exporter requirement is stricter: mandatory wins) so the wizard never
 *  renders duplicate rows for one physical document. */
const EXPORTER_KEY_ALIASES: Record<string, string> = {
  bank_letter: "bank_reference",
  sanctions_declaration: "sanctions_self_declaration",
};

export function buildExporterKybDocs(country: string): KybDocDef[] {
  const jurisdictionDocs = getCountryRequiredDocuments(country).map((d) => ({
    key: d.key,
    label: d.label,
    description: d.description,
    mandatory: d.mandatory,
    source: "JURISDICTION" as const,
  }));
  const byKey = new Map<string, KybDocDef>();
  const order: string[] = [];
  for (const d of jurisdictionDocs) {
    byKey.set(d.key, d);
    order.push(d.key);
  }
  for (const extra of EXPORTER_KYB_DOCS) {
    const targetKey = EXPORTER_KEY_ALIASES[extra.key] ?? extra.key;
    const existing = byKey.get(targetKey);
    if (existing) {
      // Merge: exporter set is stricter — mandatory wins, exporter copy shown.
      byKey.set(targetKey, {
        ...existing,
        mandatory: existing.mandatory || extra.mandatory,
        description: extra.description,
        source: "PORTAL",
      });
    } else {
      byKey.set(extra.key, extra);
      order.push(extra.key);
    }
  }
  return order.map((k) => byKey.get(k)!);
}

// ─────────────────────────────────────────────────────────────────────────────
// Verified Trade Profile identifiers (§4.3.2) — patterns + one-click verify
// ─────────────────────────────────────────────────────────────────────────────

export const VERIFIED_ID_PATTERNS: Record<
  string,
  VerifiedIdPatternDef
> = {
  lei: {
    label: "LEI (Legal Entity Identifier)",
    pattern: /^[A-Z0-9]{20}$/,
    hint: "20-character alphanumeric — verified in real time against GLEIF.",
    authority: "GLEIF API",
  },
  duns: {
    label: "DUNS Number",
    pattern: /^\d{9}$/,
    hint: "9 digits — batch-verified by Dun & Bradstreet within 24h.",
    batch: true,
    authority: "Dun & Bradstreet",
  },
  customsReg: {
    label: "Customs Registration",
    pattern: /^[A-Za-z0-9-]{4,}$/,
    hint: "Registration number or uploaded certificate — checked against the customs system (Nafeza for Egypt).",
    authority: "Customs system",
  },
  chamberReg: {
    label: "Chamber of Commerce Registration",
    pattern: /^[A-Za-z0-9/-]{4,}$/,
    hint: "Scraped registry check, jurisdiction-specific.",
    authority: "Chamber registry",
  },
  vat: {
    label: "VAT Registration",
    pattern: /^[A-Z0-9-]{6,}$/,
    hint: "Checked against the tax authority (ETA for Egypt).",
    authority: "Tax authority",
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// Zod schemas (context-aware builders — zod v4)
// ─────────────────────────────────────────────────────────────────────────────

const step1Schema = z.object({
  country: z.string().length(2, "Select your country of operation"),
  companyType: z.string().min(1, "Select a company type"),
  legalNameEn: z.string().trim().min(2, "Legal name (English) is required"),
  legalNameAr: z.string().trim().optional(),
});

function step2Schema(ctx: WizardContext) {
  const requiredDocs = getCountryRequiredDocuments(ctx.country).filter(
    (d) => d.mandatory,
  );
  return z
    .object({
      contactEmail: z.email("Enter a valid email address"),
      contactPhone: z
        .string()
        .trim()
        .regex(/^[+0-9][0-9\s()-]{6,}$/, "Enter a valid phone number"),
      officeAddress: z.object({
        address: z.string().trim().min(4, "Office address is required"),
        city: z.string().trim().min(2, "City is required"),
        postal: z.string().trim().optional(),
      }),
      countryDocValues: z.record(z.string(), z.string()),
      exportLicenceNumber: z
        .string()
        .trim()
        .min(3, "Export licence number is required for exporters (TRD-only field)"),
      verifiedIds: z.object({
        lei: z.string().trim(),
        duns: z.string().trim(),
        customsReg: z.string().trim(),
        chamberReg: z.string().trim(),
        vat: z.string().trim(),
      }),
      verifiedIdsStatus: z.record(z.string(), z.string()).optional(),
    })
    .superRefine((values, refineCtx) => {
      for (const doc of requiredDocs) {
        const v = (values.countryDocValues[doc.key] ?? "").trim();
        if (!v) {
          refineCtx.addIssue({
            code: "custom",
            path: ["countryDocValues", doc.key],
            message: `${doc.label} is required for ${ctx.country}`,
          });
        }
      }
      for (const [key, def] of Object.entries(VERIFIED_ID_PATTERNS)) {
        const v = (values.verifiedIds[key as keyof typeof values.verifiedIds] ?? "").trim();
        if (v && !def.pattern.test(v)) {
          refineCtx.addIssue({
            code: "custom",
            path: ["verifiedIds", key],
            message: `${def.label} format is invalid — ${def.hint}`,
          });
        }
      }
    });
}

function step3Schema(ctx: WizardContext) {
  const docs = buildExporterKybDocs(ctx.country).filter((d) => d.mandatory);
  return z
    .object({
      documents: z.array(
        z.object({
          key: z.string(),
          fileName: z.string().nullable().optional(),
          fileSize: z.number().nullable().optional(),
          fingerprint: z.string().nullable().optional(),
          uploadedAt: z.string().nullable().optional(),
        }),
      ),
    })
    .superRefine((values, refineCtx) => {
      for (const doc of docs) {
        const entry = values.documents.find((d) => d.key === doc.key);
        if (!entry || !entry.fileName) {
          refineCtx.addIssue({
            code: "custom",
            path: ["documents"],
            message: `Upload required document: ${doc.label}`,
          });
        }
      }
    });
}

const incotermCodes = INCOTERMS.map((i) => i.code) as [string, ...string[]];
const currencyCodes = CURRENCIES.map((c) => c.code) as [string, ...string[]];
const languageCodes = ["English", "العربية", "Deutsch", "Tiếng Việt", "Français"] as [
  string,
  ...string[],
];

const step4Schema = z.object({
  defaultIncoterm: z.enum(incotermCodes, "Select your default incoterm"),
  preferredCurrency: z.enum(currencyCodes, "Select your preferred currency"),
  preferredLanguage: z.enum(languageCodes, "Select a language"),
  marketingConsent: z.boolean(),
  analyticsConsent: z.boolean(),
  voiceStressConsent: z.boolean(),
  offlineSyncConsent: z.boolean(),
  marketPanelConsent: z.boolean(),
  digest: z.enum(["immediate", "daily", "weekly"]),
  quietHours: z.boolean(),
});

const step5Schema = z
  .object({
    commodities: z.array(
      z.object({ name: z.string(), hsCode: z.string() }),
    ),
    packingOptions: z.array(z.string()),
    exwMargin: z
      .number("EXW margin must be a number")
      .min(0, "Margin cannot be negative")
      .max(100, "Margin cannot exceed 100")
      .nullable()
      .optional(),
    shippingLines: z.array(z.string()),
    exportPorts: z.array(z.string()),
    labContacts: z.array(z.string()),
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

const step6Schema = z.object({
  sandboxAck: z.boolean().refine((v) => v === true, {
    message: "Acknowledge the sandbox terms to finish onboarding",
  }),
});

// ─────────────────────────────────────────────────────────────────────────────
// Trade Readiness Assessment (§4.3.9) — exporter mapping
// ─────────────────────────────────────────────────────────────────────────────

function isArrayOfStrings(v: unknown): v is string[] {
  return Array.isArray(v) && v.every((x) => typeof x === "string");
}

function mandatoryCountryDocsSatisfied(merged: Record<string, unknown>): boolean {
  const country = typeof merged.country === "string" ? merged.country : "";
  if (!country) return false;
  const values = (merged.countryDocValues ?? {}) as Record<string, unknown>;
  return getCountryRequiredDocuments(country)
    .filter((d) => d.mandatory)
    .every((d) => typeof values[d.key] === "string" && (values[d.key] as string).trim() !== "");
}

function mandatoryKybDocsSatisfied(merged: Record<string, unknown>): boolean {
  const country = typeof merged.country === "string" ? merged.country : "";
  if (!country) return false;
  const docs = (merged.documents ?? []) as Array<Record<string, unknown>>;
  return buildExporterKybDocs(country)
    .filter((d) => d.mandatory)
    .every((d) => {
      const entry = docs.find((x) => x.key === d.key);
      return Boolean(entry && entry.fileName);
    });
}

const EXPORTER_READINESS: PortalWizardDefinition["readiness"] = [
  {
    id: "identity",
    name: "Identity Verified",
    description: "KYB documents submitted — VERIFIED status granted by a compliance officer after sanctions screening.",
    weight: 25,
    mandatory: true,
    satisfiedBy: mandatoryKybDocsSatisfied,
  },
  {
    id: "profile",
    name: "Profile Configured",
    description: "Trader mode (SELL), default incoterm, preferred currency and language set.",
    weight: 10,
    mandatory: true,
    satisfiedBy: (m) =>
      typeof m.defaultIncoterm === "string" &&
      typeof m.preferredCurrency === "string" &&
      typeof m.preferredLanguage === "string",
  },
  {
    id: "contacts",
    name: "Saved Counterparties",
    description: "At least one preferred shipping line or laboratory contact — the platform never auto-suggests counterparties.",
    weight: 15,
    mandatory: false,
    satisfiedBy: (m) =>
      (isArrayOfStrings(m.shippingLines) && m.shippingLines.length > 0) ||
      (isArrayOfStrings(m.labContacts) && m.labContacts.length > 0),
  },
  {
    id: "commodities",
    name: "Saved Commodities",
    description: "At least one export commodity with a valid HS code.",
    weight: 10,
    mandatory: false,
    satisfiedBy: (m) => Array.isArray(m.commodities) && m.commodities.length > 0,
  },
  {
    id: "logistics",
    name: "Logistics Plan",
    description: "At least one saved export port.",
    weight: 10,
    mandatory: false,
    satisfiedBy: (m) => isArrayOfStrings(m.exportPorts) && m.exportPorts.length > 0,
  },
  {
    id: "financing",
    name: "Financing Pre-Cleared (optional)",
    description: "Optional — declare financing intent in the portal after onboarding (Bank / PFI portals).",
    weight: 5,
    mandatory: false,
    satisfiedBy: () => false,
  },
  {
    id: "documents",
    name: "Required Documents",
    description: "All mandatory jurisdiction registration numbers entered.",
    weight: 15,
    mandatory: true,
    satisfiedBy: mandatoryCountryDocsSatisfied,
  },
  {
    id: "governor",
    name: "Governor Approval",
    description: "Final submission passes the Governor's trade.create gates.",
    weight: 10,
    mandatory: true,
    satisfiedBy: (m) => m.__governorCleared === true,
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// The Exporter wizard definition (6 steps, §4.3 order)
// ─────────────────────────────────────────────────────────────────────────────

const steps: WizardStepDef[] = [
  {
    key: "welcome",
    step: 1,
    title: "Welcome & GTID Confirmation",
    subtitle:
      "Confirm your operating jurisdiction — the Governor issues your provisional GTID and validates that TRD entities are allowed here.",
    icon: "building",
    aiHint: "A1 — pre-selects country & company type from IP geolocation",
    blueprintRef: "§4.3.2",
    oneClickAction: "Confirm GTID",
    altActionLabel: "Save draft",
    schema: () => step1Schema,
    fields: [
      {
        name: "country",
        label: "Country of Operation",
        type: "country-select",
        required: true,
        description: "Filtered by the RIA jurisdiction matrix — a plain-language warning appears for restricted countries.",
        aiHint: "Auto-detected",
      },
      {
        name: "__traderModeLock",
        label: "Trader Mode",
        type: "static",
        block: "trader-mode-lock",
      },
      {
        name: "companyType",
        label: "Company Type",
        type: "entity-type-cards",
        required: true,
        description: "Legal entity types available in your selected country.",
      },
      {
        name: "legalNameEn",
        label: "Legal Name (English)",
        type: "text",
        required: true,
        placeholder: "Strawberry Export Co.",
        colSpan: 1,
        aiHint: "A1 suggests formatting",
      },
      {
        name: "legalNameAr",
        label: "Legal Name (Arabic)",
        type: "text",
        placeholder: "شركة تصدير الفراولة",
        colSpan: 1,
        description: "Optional — Egypt only.",
        visibleWhen: (ctx) => ctx.country === "EG",
      },
    ],
  },
  {
    key: "organization",
    step: 2,
    title: "Organization & Verified Trade Profile",
    subtitle:
      "Core legal and commercial identifiers for your export business, plus optional verified identifiers that raise your trust score.",
    icon: "fileText",
    aiHint: "A2 — HF Donut extraction from uploaded PDFs",
    blueprintRef: "§4.3.3",
    oneClickAction: "Verify & Continue",
    altActionLabel: "Save draft",
    schema: step2Schema,
    fields: [
      {
        name: "contactEmail",
        label: "Contact Email",
        type: "email",
        required: true,
        placeholder: "info@company.com",
        colSpan: 1,
      },
      {
        name: "contactPhone",
        label: "Contact Phone",
        type: "tel",
        required: true,
        placeholder: "201001234567",
        colSpan: 1,
        description: "Dial code follows your selected country.",
      },
      {
        name: "officeAddress",
        label: "Office Address",
        type: "address",
        required: true,
        description: "Geocoded with Nominatim — A1 suggests the full address from partial input.",
      },
      {
        name: "countryDocValues",
        label: "Registration Numbers",
        type: "country-docs",
        description: "Required registrations for your jurisdiction. A2 (HF Donut) can extract these from a PDF upload in a future release.",
      },
      {
        name: "exportLicenceNumber",
        label: "Export Licence Number",
        type: "text",
        required: true,
        placeholder: "EXP-2026-04891",
        description: "TRD-only field — validated against the customs system.",
        aiHint: "A2 extraction",
      },
      {
        name: "verifiedIds",
        label: "Verified Trade Profile (optional)",
        type: "verified-ids",
        description: "Verifying identifiers links them to your GTID and raises your trust score. DUNS verifies in batch within 24h — you can proceed meanwhile.",
      },
    ],
  },
  {
    key: "kyb",
    step: 3,
    title: "KYB / KYC Verification",
    subtitle:
      "Upload your exporter document set. Every file is fingerprinted (SHA-256) and queued for compliance review — the platform cross-references government registries.",
    icon: "shieldCheck",
    aiHint: "A2 — HF Donut + registry cross-check",
    blueprintRef: "§4.3.4",
    oneClickAction: "Submit Documents",
    altActionLabel: "Save draft",
    schema: step3Schema,
    fields: [
      {
        name: "documents",
        label: "Exporter Document Set",
        type: "documents",
        description: "PDF only, max 10 MB per file. Confidence below 85% is highlighted for manual confirmation.",
      },
    ],
  },
  {
    key: "profile",
    step: 4,
    title: "Exporter Profile Configuration",
    subtitle:
      "Defaults that pre-fill your trade requests and quote builder (EXW price lock, Incoterms, currency).",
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
        defaultValue: "EXW",
        description: "Pre-fills your quote builder — the Seller workflow locks the EXW price.",
      },
      {
        name: "preferredCurrency",
        label: "Preferred Currency",
        type: "currency-select",
        required: true,
        description: "Display currency — the actual trade currency can differ.",
      },
      {
        name: "preferredLanguage",
        label: "Preferred Language",
        type: "select",
        required: true,
        defaultValue: "English",
        description: "AI-generated messages, Smart Inbox and UI language.",
      },
      {
        name: "digest",
        label: "Notification Digest",
        type: "radio-cards",
        required: true,
        defaultValue: "daily",
        options: [
          { value: "immediate", label: "Immediate", description: "Every event as it happens" },
          { value: "daily", label: "Daily digest", description: "One morning summary" },
          { value: "weekly", label: "Weekly digest", description: "Monday morning summary" },
        ],
      },
      {
        name: "quietHours",
        label: "Quiet Hours (22:00 – 07:00)",
        type: "toggle",
        defaultValue: true,
        description: "Mute non-critical notifications overnight.",
        colSpan: 1,
      },
      {
        name: "voiceStressConsent",
        label: "Voice stress flag",
        type: "toggle",
        defaultValue: false,
        description: "Off by default — on-device only when enabled.",
        colSpan: 1,
      },
      {
        name: "offlineSyncConsent",
        label: "Offline mobile sync",
        type: "toggle",
        defaultValue: false,
        description: "For LSP/QC mobile apps used by your field teams.",
        colSpan: 1,
      },
      {
        name: "marketPanelConsent",
        label: "Anonymous market intelligence panel",
        type: "toggle",
        defaultValue: false,
        description: "Share aggregated, differentially private statistics — never raw data.",
        colSpan: 1,
      },
      {
        name: "marketingConsent",
        label: "Marketing communications",
        type: "toggle",
        defaultValue: false,
        description: "Product updates and announcements.",
        colSpan: 1,
      },
      {
        name: "analyticsConsent",
        label: "Help improve SGTX (anonymous)",
        type: "toggle",
        defaultValue: true,
        description: "Anonymous product analytics.",
        colSpan: 1,
      },
    ],
  },
  {
    key: "resources",
    step: 5,
    title: "First Export Setup (optional)",
    subtitle:
      "Pre-configure your export operation — the Seller workflow's service catalogue, preferred shipping lines and lab contacts. You can skip everything.",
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
        name: "packingOptions",
        label: "Packing Options (service catalogue)",
        type: "tags",
        placeholder: "Carton 5 kg, Pallet 600×800, Reefer crate…",
        description: "Packing options offered in your quote builder.",
      },
      {
        name: "exwMargin",
        label: "Default EXW Margin",
        type: "number",
        unit: "%",
        min: 0,
        max: 100,
        placeholder: "12",
        description: "Default margin applied when locking EXW prices — adjustable per quote.",
        colSpan: 1,
      },
      {
        name: "shippingLines",
        label: "Preferred Shipping Lines",
        type: "shipping-lines",
        description: "Lines you ship with most — used to pre-filter booking requests.",
        colSpan: 2,
      },
      {
        name: "exportPorts",
        label: "Export Ports",
        type: "ports",
        description: "Ports you export from most often (UN/LOCODE suggested).",
      },
      {
        name: "labContacts",
        label: "Laboratory Contacts",
        type: "tags",
        placeholder: "Alex Lab for pesticide analysis…",
        description: "Labs you already work with. The platform never auto-suggests counterparties.",
      },
    ],
  },
  {
    key: "sandbox",
    step: 6,
    title: "Sandbox & Go-Live",
    subtitle:
      "Practice one export trade end-to-end in an isolated sandbox, then submit for Governor review. Your Trade Readiness is scored live below.",
    icon: "rocket",
    aiHint: "A1 — guided tour tooltips",
    blueprintRef: "§4.3.7 · §4.3.8 · §4.3.9",
    oneClickAction: "Complete & Go Live",
    altActionLabel: "Save draft",
    schema: () => step6Schema,
    fields: [
      {
        name: "readiness",
        label: "Trade Readiness Assessment",
        type: "readiness",
      },
      {
        name: "sandboxAck",
        label: "Sandbox acknowledgement",
        type: "checkbox",
        required: true,
        description: "I acknowledge the sandbox is for practice only and want to proceed to Go-Live review.",
      },
    ],
  },
];

export const EXPORTER_WIZARD: PortalWizardDefinition = {
  portalKey: "exporter",
  portalId: "trader-seller",
  portalNumber: 2,
  name: "Exporter Onboarding Wizard",
  roleLabel: "Exporter (Seller)",
  entityType: "TRD",
  traderMode: "SELL",
  kybDocs: buildExporterKybDocs,
  kybSetLabel: "exporter set",
  roleLockNote:
    "You are onboarding as an exporter (seller-side trader). Dual-mode (BUY + SELL) can be enabled later in Company Admin — the Seller portal is the only dual-mode portal (v20 §5).",
  accent: "#a78bfa",
  gradient: "linear-gradient(135deg,#8b5cf6,#a78bfa)",
  tagline: "Export · Outbound · Pricing",
  heroTitle: "Join SGTX as an Exporter",
  heroSubtitle:
    "Six steps to your GTID: register your export business, verify your trade profile, upload KYB documents, configure your seller defaults, pre-load your export catalogue, and go live under Governor review.",
  totalSteps: steps.length,
  readinessThreshold: 80,
  steps,
  readiness: EXPORTER_READINESS,
  blueprintRefs: [
    "v18 §4.3 (canonical 6-step wizard)",
    "v18 §4.3.2 (org details + verified trade profile + export licence TRD-only)",
    "v18 §4.3.3 (KYB document set TRD)",
    "v18 §4.3.5 (TRD-specific profile: trader mode, incoterm, currency)",
    "v18 §4.3.6 (TRD Seller resources: packing, EXW margins, shipping lines, lab contacts)",
    "v18 §4.3.9 (Trade Readiness Assessment)",
    "v20 §5 (Portal #2 — TRADER_SELLER · Export · Outbound · Pricing · dualMode)",
  ],
  nonMarketplaceRule:
    "This wizard never suggests counterparties or service providers. AI suggestions are limited to anonymised, differentially private statistics.",
};
