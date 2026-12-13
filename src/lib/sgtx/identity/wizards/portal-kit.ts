// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — PORTAL WIZARD KIT (shared scaffolding for the 11 remaining portals)
// ═══════════════════════════════════════════════════════════════════════════════
// Blueprint authority: v18 §4.3 (canonical 6-step onboarding wizard) as carried
// forward by v20 §5 — every step below cites the exact sub-clause.
//
// The Exporter wizard (exporter.ts) is the verified golden template and keeps
// its own copies of this plumbing (zero regression risk). The remaining eleven
// portals (importer/buyer, LSP, SHIP, LAB, QC, CBR, BANK, PFI, GOV, ADM, MP)
// share this kit so each definition file contains ONLY its individuality:
//   • step-2 type-specific licence/accreditation fields (§4.3.2)
//   • the portal's KYB document set layered on jurisdiction docs (§4.3.3)
//   • the portal's resource catalogue (§4.3.6 per-tenant-type)
//   • the per-portal Trade Readiness mapping (§4.3.9 — canonical 8 categories
//     and weights, satisfaction predicates mapped to the portal's resources)
//   • branding (accent/gradient mirrors portals-showcase.tsx) + hero copy
// ═══════════════════════════════════════════════════════════════════════════════

import { z } from "zod";
import { getCountryRequiredDocuments } from "@/lib/sgtx/onboarding/countries";
import { VERIFIED_ID_PATTERNS } from "./exporter";
import type {
  KybDocDef,
  ReadinessCategoryDef,
  WizardContext,
  WizardField,
  WizardStepDef,
} from "./types";

// ─────────────────────────────────────────────────────────────────────────────
// §4.3.3 — KYB document set merge (jurisdiction docs + the portal's own set)
// ─────────────────────────────────────────────────────────────────────────────

/** Jurisdiction docs + the portal-specific set, merged by key (aliases fold
 *  same-physical-document rows; the stricter mandatory wins) — identical
 *  semantics to the verified exporter builder. */
export function mergeKybDocs(
  country: string,
  portalDocs: KybDocDef[],
  aliases: Record<string, string> = {},
): KybDocDef[] {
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
  for (const extra of portalDocs) {
    const targetKey = aliases[extra.key] ?? extra.key;
    const existing = byKey.get(targetKey);
    if (existing) {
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
// §4.3.9 — Readiness helpers (canonical 8 ids + weights preserved per portal)
// ─────────────────────────────────────────────────────────────────────────────

export function isArrayOfStrings(v: unknown): v is string[] {
  return Array.isArray(v) && v.every((x) => typeof x === "string");
}

/** "Required Documents" (15 pts) — all mandatory jurisdiction registrations set. */
export function countryDocsSatisfied(merged: Record<string, unknown>): boolean {
  const country = typeof merged.country === "string" ? merged.country : "";
  if (!country) return false;
  const values = (merged.countryDocValues ?? {}) as Record<string, unknown>;
  return getCountryRequiredDocuments(country)
    .filter((d) => d.mandatory)
    .every((d) => typeof values[d.key] === "string" && (values[d.key] as string).trim() !== "");
}

/** "Identity Verified" (25 pts) — all mandatory KYB documents uploaded. */
export function kybDocsSatisfied(
  docsBuilder: (country: string) => KybDocDef[],
): (merged: Record<string, unknown>) => boolean {
  return (merged) => {
    const country = typeof merged.country === "string" ? merged.country : "";
    if (!country) return false;
    const docs = (merged.documents ?? []) as Array<Record<string, unknown>>;
    return docsBuilder(country)
      .filter((d) => d.mandatory)
      .every((d) => {
        const entry = docs.find((x) => x.key === d.key);
        return Boolean(entry && entry.fileName);
      });
  };
}

/** "Governor Approval" (10 pts) — engine-injected after final submission. */
export function governorCleared(m: Record<string, unknown>): boolean {
  return m.__governorCleared === true;
}

/** "Financing Pre-Cleared (optional)" (5 pts) — portal-declared after onboarding. */
export const financingNotApplicable: (m: Record<string, unknown>) => boolean = () => false;

// ─────────────────────────────────────────────────────────────────────────────
// §4.3.2 — Step 1 (Welcome & GTID) — shared scaffold
// ─────────────────────────────────────────────────────────────────────────────

export const step1Schema = z.object({
  country: z.string().length(2, "Select your country of operation"),
  companyType: z.string().min(1, "Select a company type"),
  legalNameEn: z.string().trim().min(2, "Legal name (English) is required"),
  legalNameAr: z.string().trim().optional(),
});

export function welcomeStep(opts: {
  subtitle: string;
  /** TRD portals lock a trader mode; all others lock the role. */
  lockBlock: "trader-mode-lock" | "role-lock";
  roleNoteSuffix?: string;
}): WizardStepDef {
  return {
    key: "welcome",
    step: 1,
    title: "Welcome & GTID Confirmation",
    subtitle: opts.subtitle,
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
        name: "__roleLock",
        label: opts.lockBlock === "trader-mode-lock" ? "Trader Mode" : "Role",
        type: "static",
        block: opts.lockBlock,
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
        placeholder: "Legal entity name",
        colSpan: 1,
        aiHint: "A1 suggests formatting",
      },
      {
        name: "legalNameAr",
        label: "Legal Name (Arabic)",
        type: "text",
        placeholder: "الاسم القانوني",
        colSpan: 1,
        description: "Optional — Egypt only.",
        visibleWhen: (ctx) => ctx.country === "EG",
      },
    ],
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// §4.3.2 — Step 2 (Organization) — shared base + per-portal licence fields
// ─────────────────────────────────────────────────────────────────────────────

/** Base shape every portal's step-2 schema extends (contact + address +
 *  jurisdiction registrations + Verified Trade Profile). */
export const ORG_BASE_SHAPE = {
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
  verifiedIds: z.object({
    lei: z.string().trim(),
    duns: z.string().trim(),
    customsReg: z.string().trim(),
    chamberReg: z.string().trim(),
    vat: z.string().trim(),
  }),
  // Optional so a resumed draft that never touched the one-click verify block
  // (companion "{name}Status" record unset) still validates — the engine
  // seeds {} for fresh runs.
  verifiedIdsStatus: z.record(z.string(), z.string()).optional(),
} as const;

/** Shared superRefine body — mandatory jurisdiction registrations + verified-ID
 *  format checks (§4.3.2 outcomes). */
export function refineOrgBase(
  ctx: WizardContext,
  values: {
    countryDocValues: Record<string, string>;
    verifiedIds: Record<string, string>;
  },
  refineCtx: z.RefinementCtx,
): void {
  const requiredDocs = getCountryRequiredDocuments(ctx.country).filter(
    (d) => d.mandatory,
  );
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
    const v = (values.verifiedIds[key] ?? "").trim();
    if (v && !def.pattern.test(v)) {
      refineCtx.addIssue({
        code: "custom",
        path: ["verifiedIds", key],
        message: `${def.label} format is invalid — ${def.hint}`,
      });
    }
  }
}

/** Shared step-2 field descriptors each portal spreads around its licence field. */
export const ORG_BASE_FIELDS: WizardField[] = [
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
];

export const ORG_VERIFIED_IDS_FIELD: WizardField = {
  name: "verifiedIds",
  label: "Verified Trade Profile (optional)",
  type: "verified-ids",
  description: "Verifying identifiers links them to your GTID and raises your trust score. DUNS verifies in batch within 24h — you can proceed meanwhile.",
};

// ─────────────────────────────────────────────────────────────────────────────
// §4.3.4 — Step 3 (KYB) — shared scaffold (per-portal doc set via the builder)
// ─────────────────────────────────────────────────────────────────────────────

export function kybStepSchema(
  docsBuilder: (country: string) => KybDocDef[],
): (ctx: WizardContext) => z.ZodType {
  return (ctx: WizardContext) => {
    const docs = docsBuilder(ctx.country).filter((d) => d.mandatory);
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
  };
}

export function kybStep(opts: {
  subtitle: string;
  aiHint: string;
  docSetLabel: string;
}): WizardStepDef {
  return {
    key: "kyb",
    step: 3,
    title: "KYB / KYC Verification",
    subtitle: opts.subtitle,
    icon: "shieldCheck",
    aiHint: opts.aiHint,
    blueprintRef: "§4.3.4",
    oneClickAction: "Submit Documents",
    altActionLabel: "Save draft",
    schema: () => z.object({}),
    fields: [
      {
        name: "documents",
        label: opts.docSetLabel,
        type: "documents",
        description: "PDF only, max 10 MB per file. Confidence below 85% is highlighted for manual confirmation.",
      },
    ],
  };
}

/** Build step 3 with the portal's doc builder bound in. */
export function makeKybStep(
  docsBuilder: (country: string) => KybDocDef[],
  opts: { subtitle: string; aiHint: string; docSetLabel: string },
): WizardStepDef {
  return {
    ...kybStep(opts),
    schema: kybStepSchema(docsBuilder),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// §4.3.5 — Step 4 (Profile) — shared all-tenant scaffold
// ─────────────────────────────────────────────────────────────────────────────

export const languageCodes = ["English", "العربية", "Deutsch", "Tiếng Việt", "Français"] as [
  string,
  ...string[],
];

export const PROFILE_ALL_TENANT_SHAPE = {
  preferredLanguage: z.enum(languageCodes, "Select a language"),
  marketingConsent: z.boolean(),
  analyticsConsent: z.boolean(),
  voiceStressConsent: z.boolean(),
  offlineSyncConsent: z.boolean(),
  marketPanelConsent: z.boolean(),
  digest: z.enum(["immediate", "daily", "weekly"]),
  quietHours: z.boolean(),
} as const;

export const PROFILE_ALL_TENANT_FIELDS: WizardField[] = [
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
    description: "For LSP/QC mobile apps used by field teams.",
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
];

// ─────────────────────────────────────────────────────────────────────────────
// §4.3.7 + §4.3.9 — Step 6 (Sandbox & Go-Live) — shared scaffold
// ─────────────────────────────────────────────────────────────────────────────

export const step6Schema = z.object({
  sandboxAck: z.boolean().refine((v) => v === true, {
    message: "Acknowledge the sandbox terms to finish onboarding",
  }),
});

export function sandboxStep(opts: {
  subtitle: string;
  readinessLabel: string;
}): WizardStepDef {
  return {
    key: "sandbox",
    step: 6,
    title: "Sandbox & Go-Live",
    subtitle: opts.subtitle,
    icon: "rocket",
    aiHint: "A1 — guided tour tooltips",
    blueprintRef: "§4.3.7 · §4.3.8 · §4.3.9",
    oneClickAction: "Complete & Go Live",
    altActionLabel: "Save draft",
    schema: () => step6Schema,
    fields: [
      {
        name: "readiness",
        label: opts.readinessLabel,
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
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Common readiness category factory pieces (§4.3.9 — ids + weights canonical)
// ─────────────────────────────────────────────────────────────────────────────

export function readinessIdentity(description: string, docsBuilder: (country: string) => KybDocDef[]): ReadinessCategoryDef {
  return {
    id: "identity",
    name: "Identity Verified",
    description,
    weight: 25,
    mandatory: true,
    satisfiedBy: kybDocsSatisfied(docsBuilder),
  };
}

export function readinessProfile(description: string, satisfiedBy: (m: Record<string, unknown>) => boolean): ReadinessCategoryDef {
  return { id: "profile", name: "Profile Configured", description, weight: 10, mandatory: true, satisfiedBy };
}

export function readinessCategory(
  id: "contacts" | "commodities" | "logistics" | "financing",
  name: string,
  description: string,
  mandatory: boolean,
  satisfiedBy: (m: Record<string, unknown>) => boolean,
): ReadinessCategoryDef {
  const weights = { contacts: 15, commodities: 10, logistics: 10, financing: 5 } as const;
  return { id, name, description, weight: weights[id], mandatory, satisfiedBy };
}

export function readinessDocuments(): ReadinessCategoryDef {
  return {
    id: "documents",
    name: "Required Documents",
    description: "All mandatory jurisdiction registration numbers entered.",
    weight: 15,
    mandatory: true,
    satisfiedBy: countryDocsSatisfied,
  };
}

export function readinessGovernor(): ReadinessCategoryDef {
  return {
    id: "governor",
    name: "Governor Approval",
    description: "Final submission passes the Governor's trade.create gates.",
    weight: 10,
    mandatory: true,
    satisfiedBy: governorCleared,
  };
}
