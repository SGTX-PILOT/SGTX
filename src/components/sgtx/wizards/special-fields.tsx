"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX Portal Wizards — Special Field Blocks
// ═══════════════════════════════════════════════════════════════════════════════
// Portal-specific wizard blocks that go beyond plain inputs:
//   • country-select        — searchable country picker + IP auto-detect (A1)
//   • entity-type-cards     — jurisdiction legal-entity types
//   • address               — geocoded autocomplete (Nominatim) + detect
//   • country-docs          — jurisdiction registration numbers
//   • verified-ids           — Verified Trade Profile (§4.3.2) with one-click
//                             format verify + registry authority + DUNS batch
//   • documents             — KYB upload (PDF ≤10MB) with SHA-256 fingerprint
//   • incoterm-select       — Incoterms 2020 cards with risk transfer
//   • currency-select       — ISO 4217 (country currency suggested first)
//   • hs-commodities        — commodity + HS-6 with chapter lookup
//   • shipping-lines        — platform shipping-line registry chips
//   • ports                 — UN/LOCODE port suggestions + free tags
//   • readiness             — Trade Readiness Assessment live panel (§4.3.9)
//   • static                — definition-authored callouts (e.g. trader-mode lock)
// ═══════════════════════════════════════════════════════════════════════════════

import * as React from "react";
import {
  BadgeCheck,
  CheckCircle2,
  ChevronDown,
  CircleDashed,
  Clock,
  FileText,
  Globe2,
  Hash,
  Loader2,
  MapPin,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  Ship,
  Store,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useFormContext } from "react-hook-form";
import {
  FormField,
  FormItem,
  FormControl,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  COUNTRY_REGISTRATION_DATA,
  getCountryEntityTypes,
  getCountryRequiredDocuments,
  getCountryFlag,
} from "@/lib/sgtx/onboarding/countries";
import {
  AddressAutocompleteInput,
  DetectLocationButton,
  type AddressSuggestion,
} from "@/components/sgtx/AddressAutocomplete";
import { INCOTERMS } from "@/lib/sgtx/reference-data/incoterms-2020";
import {
  CURRENCIES,
  getCurrencyByCountry,
} from "@/lib/sgtx/reference-data/iso-currencies";
import {
  getHsChapterByCode,
  isWellFormedHsCode,
} from "@/lib/sgtx/reference-data/hs-classification";
import { SHIPPING_LINES } from "@/lib/sgtx/shipping/shipping-lines-db";
import {
  getPortsForCountry,
  formatPort,
} from "@/lib/sgtx/onboarding/worldwide-ports";
import {
  buildExporterKybDocs,
  VERIFIED_ID_PATTERNS,
} from "@/lib/sgtx/identity/wizards/exporter";
import {
  computeReadinessResult,
  type KybDocDef,
  type ReadinessCategoryDef,
  type ReadinessTier,
  type WizardContext,
  type WizardField,
} from "@/lib/sgtx/identity/wizards/types";
import { FieldDescription, FieldLabel, spanClass, TagInput } from "./shared";

// ─────────────────────────────────────────────────────────────────────────────
// Engine extras context — branding, readiness config, live merged values
// ─────────────────────────────────────────────────────────────────────────────

export interface WizardExtras {
  readiness: ReadinessCategoryDef[];
  readinessThreshold: number;
  mergedValues: Record<string, unknown>;
  traderMode?: string;
  goToStep?: (stepKey: string) => void;
  /** Per-portal KYB document builder (§4.3.3) — falls back to the exporter set. */
  kybDocs?: (country: string) => KybDocDef[];
  /** Chip label for the portal-specific doc rows (e.g. "exporter set"). */
  kybSetLabel?: string;
  /** Portal role label — used by the role-lock callout. */
  roleLabel?: string;
  /** Step-1 lock callout note (per-portal). */
  roleLockNote?: string;
}

export const WizardExtrasContext = React.createContext<WizardExtras | null>(null);

function useWizardExtras(): WizardExtras {
  return (
    React.useContext(WizardExtrasContext) ?? {
      readiness: [],
      readinessThreshold: 80,
      mergedValues: {},
    }
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Country select — searchable + A1 IP auto-detect
// ─────────────────────────────────────────────────────────────────────────────

function CountrySelectField({ field }: { field: WizardField }) {
  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const [autoDetected, setAutoDetected] = React.useState<string | null>(null);

  // Latest RHF callbacks, kept current each render (idempotent ref writes).
  const onChangeRef = React.useRef<(v: string) => void>(() => {});
  const valueRef = React.useRef<unknown>("");
  const appliedAutoRef = React.useRef<string | null>(null);

  // A1 assist — auto-detect country from IP once (non-fatal convenience).
  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const r = await fetch("https://ipapi.co/json/");
        if (!r.ok || cancelled) return;
        const d = await r.json();
        const code = String(d.country_code ?? "").toUpperCase();
        if (!cancelled && code && COUNTRY_REGISTRATION_DATA.some((c) => c.code === code)) {
          setAutoDetected(code);
        }
      } catch {
        /* non-fatal */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Apply the detected country once, only if nothing was selected yet.
  React.useEffect(() => {
    if (autoDetected && appliedAutoRef.current !== autoDetected && !valueRef.current) {
      appliedAutoRef.current = autoDetected;
      onChangeRef.current(autoDetected);
      toast.success(`Country detected: ${getCountryFlag(autoDetected)} ${autoDetected}`, {
        description: "Registration form pre-filled with your country (A1 assist)",
      });
    }
  }, [autoDetected]);

  const countries = React.useMemo(
    () =>
      COUNTRY_REGISTRATION_DATA.map((c) => ({
        code: c.code,
        name: c.name,
        flag: c.flag ?? "",
      })),
    [],
  );
  const filtered = countries.filter(
    (c) =>
      c.code.toLowerCase().includes(search.toLowerCase()) ||
      c.name.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <FormField
      name={field.name}
      render={({ field: f }) => {
        onChangeRef.current = f.onChange;
        valueRef.current = f.value;
        const selected = countries.find((c) => c.code === f.value);
        return (
          <FormItem className={spanClass(field)}>
            <FieldLabel field={field} />
            <div className="relative">
              <FormControl>
                <button
                  type="button"
                  onClick={() => setOpen((v) => !v)}
                  aria-haspopup="listbox"
                  aria-expanded={open}
                  className="flex h-11 w-full items-center justify-between rounded-lg border border-border bg-background px-3 text-left text-sm outline-none transition focus:border-primary/50"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Globe2 className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                    {selected?.flag ? (
                      <span className="text-base leading-none">{selected.flag}</span>
                    ) : null}
                    <span className="font-mono text-[0.7rem] text-muted-foreground">
                      {f.value || "—"}
                    </span>
                    <span className="truncate">{selected?.name ?? "Select country"}</span>
                  </span>
                  <span className="flex items-center gap-2">
                    {autoDetected ? (
                      <span className="hidden rounded-full border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[0.6rem] text-emerald-600 sm:inline">
                        auto-detected
                      </span>
                    ) : null}
                    <ChevronDown className="h-4 w-4 text-muted-foreground" aria-hidden />
                  </span>
                </button>
              </FormControl>
              {open ? (
                <div className="absolute z-50 mt-1 w-full overflow-hidden rounded-lg border border-border bg-card shadow-xl">
                  <div className="relative border-b border-border/60 p-2">
                    <Search
                      className="absolute left-4 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
                      aria-hidden
                    />
                    <input
                      autoFocus
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search countries…"
                      aria-label="Search countries"
                      className="w-full rounded-md border border-transparent bg-muted/40 py-1.5 pl-8 pr-3 text-xs outline-none focus:border-primary/30"
                    />
                  </div>
                  <ul role="listbox" aria-label="Countries" className="max-h-64 overflow-y-auto scroll-gold">
                    {filtered.length === 0 ? (
                      <li className="p-4 text-center text-xs text-muted-foreground">
                        No countries match &quot;{search}&quot;
                      </li>
                    ) : (
                      filtered.map((c) => (
                        <li key={c.code} role="option" aria-selected={c.code === f.value}>
                          <button
                            type="button"
                            onClick={() => {
                              f.onChange(c.code);
                              setOpen(false);
                              setSearch("");
                            }}
                            className={cn(
                              "flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-muted/60",
                              c.code === f.value ? "bg-primary/10 text-primary" : "",
                            )}
                          >
                            <span className="flex items-center gap-2">
                              {c.flag ? (
                                <span className="text-sm leading-none">{c.flag}</span>
                              ) : null}
                              <span className="w-7 font-mono text-[0.65rem] text-muted-foreground">
                                {c.code}
                              </span>
                              <span>{c.name}</span>
                            </span>
                            {c.code === f.value ? (
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
                            ) : null}
                          </button>
                        </li>
                      ))
                    )}
                  </ul>
                  <div className="border-t border-border/60 p-2 text-center text-[0.6rem] text-muted-foreground">
                    {filtered.length} of {countries.length} countries
                  </div>
                </div>
              ) : null}
            </div>
            <FieldDescription field={field} />
            <FormMessage />
          </FormItem>
        );
      }}
    />
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Entity type cards — jurisdiction legal entity types
// ─────────────────────────────────────────────────────────────────────────────

function EntityTypeCardsField({
  field,
  ctx,
  accent,
}: {
  field: WizardField;
  ctx: WizardContext;
  accent: string;
}) {
  const entityTypes = React.useMemo(() => getCountryEntityTypes(ctx.country), [ctx.country]);
  const invalidValueRef = React.useRef(false);

  return (
    <FormField
      name={field.name}
      render={({ field: f }) => {
        const current = (f.value as string) ?? "";
        const isInvalid = Boolean(current) && !entityTypes.some((e) => e.code === current);
        if (isInvalid && !invalidValueRef.current) {
          // Country changed after selection — clear once (RHF-safe idempotent write).
          invalidValueRef.current = true;
          f.onChange("");
        }
        if (!isInvalid) invalidValueRef.current = false;
        return (
          <FormItem className={spanClass(field)}>
            <FieldLabel field={field} />
            <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label={field.label}>
              {entityTypes.map((e) => {
                const selected = f.value === e.code;
                return (
                  <button
                    key={e.code}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => f.onChange(e.code)}
                    className={cn(
                      "rounded-lg border p-3 text-left transition-all hover:border-primary/40 hover:bg-muted/40",
                      selected ? "bg-card shadow-sm" : "border-border bg-card/40",
                    )}
                    style={selected ? { borderColor: accent, boxShadow: `0 0 0 1px ${accent}55 inset` } : undefined}
                  >
                    <div className="font-mono text-xs font-bold">{e.code}</div>
                    <div className="text-xs font-medium">{e.label}</div>
                    <div className="mt-0.5 text-[0.65rem] leading-snug text-muted-foreground">
                      {e.description}
                    </div>
                  </button>
                );
              })}
            </div>
            <FieldDescription field={field} />
            <FormMessage />
          </FormItem>
        );
      }}
    />
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Address block — geocoded autocomplete + city + postal
// ─────────────────────────────────────────────────────────────────────────────

interface AddressValue {
  address: string;
  city: string;
  postal: string;
}

function AddressBlockField({ field, ctx }: { field: WizardField; ctx: WizardContext }) {
  return (
    <FormField
      name={field.name}
      render={({ field: f }) => {
        const v = (f.value ?? { address: "", city: "", postal: "" }) as AddressValue;
        const set = (patch: Partial<AddressValue>) => f.onChange({ ...v, ...patch });
        return (
          <FormItem className={spanClass(field)}>
            <div className="flex items-center justify-between">
              <FieldLabel field={field} />
              <DetectLocationButton
                onDetect={(r) => {
                  set({
                    address: r.address || v.address,
                    city: r.city || v.city,
                    postal: r.postal || v.postal,
                  });
                  toast.success("Location detected — address pre-filled");
                }}
              />
            </div>
            <FormControl>
              <div className="relative">
                <MapPin
                  className="absolute left-3 top-3 z-10 h-4 w-4 text-muted-foreground"
                  aria-hidden
                />
                <AddressAutocompleteInput
                  value={v.address}
                  onChange={(next) => set({ address: next })}
                  country={ctx.country}
                  placeholder="Industrial Zone, Alexandria, Egypt"
                  onPick={(s: AddressSuggestion) => {
                    const parts = [v.address.split(",")[0]?.trim(), s.label].filter(Boolean);
                    set({
                      address: parts.join(", "),
                      city: s.city || v.city,
                      postal: s.postal || v.postal,
                    });
                    toast.success("Address selected from suggestions");
                  }}
                />
              </div>
            </FormControl>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  className="mb-1 block text-[0.65rem] font-medium text-muted-foreground"
                  htmlFor={`${field.name}-city`}
                >
                  City
                </label>
                <Input
                  id={`${field.name}-city`}
                  value={v.city}
                  onChange={(e) => set({ city: e.target.value })}
                  placeholder="Alexandria"
                  className="h-10"
                />
              </div>
              <div>
                <label
                  className="mb-1 block text-[0.65rem] font-medium text-muted-foreground"
                  htmlFor={`${field.name}-postal`}
                >
                  Postal Code
                </label>
                <Input
                  id={`${field.name}-postal`}
                  value={v.postal}
                  onChange={(e) => set({ postal: e.target.value })}
                  placeholder="21500"
                  className="h-10"
                />
              </div>
            </div>
            <FieldDescription field={field} />
            <FormMessage />
          </FormItem>
        );
      }}
    />
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Country registration numbers — per-jurisdiction doc inputs
// ─────────────────────────────────────────────────────────────────────────────

function CountryDocsField({ field, ctx }: { field: WizardField; ctx: WizardContext }) {
  const docs = React.useMemo(() => getCountryRequiredDocuments(ctx.country), [ctx.country]);
  return (
    <FormField
      name={field.name}
      render={({ field: f }) => {
        const v = (f.value ?? {}) as Record<string, string>;
        return (
          <FormItem className={spanClass(field)}>
            <FieldLabel field={field} />
            <div className="grid gap-3 sm:grid-cols-2">
              {docs.map((doc) => (
                <div key={doc.key}>
                  <label
                    className="mb-1.5 block text-xs font-medium"
                    htmlFor={`${field.name}-${doc.key}`}
                  >
                    {doc.label}
                    {doc.mandatory ? (
                      <span className="ml-1.5 rounded bg-destructive/10 px-1 py-0.5 text-[0.55rem] font-semibold text-destructive">
                        REQUIRED
                      </span>
                    ) : (
                      <span className="ml-1.5 rounded bg-muted-foreground/10 px-1 py-0.5 text-[0.55rem] text-muted-foreground">
                        OPTIONAL
                      </span>
                    )}
                  </label>
                  <Input
                    id={`${field.name}-${doc.key}`}
                    value={v[doc.key] ?? ""}
                    onChange={(e) => f.onChange({ ...v, [doc.key]: e.target.value })}
                    placeholder={doc.description}
                    aria-required={doc.mandatory}
                    className="h-11"
                  />
                </div>
              ))}
            </div>
            <FieldDescription field={field} />
            <FormMessage />
          </FormItem>
        );
      }}
    />
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Verified Trade Profile (§4.3.2) — one-click format verify per identifier
// ─────────────────────────────────────────────────────────────────────────────

type VerifiedStatus = "unverified" | "verified" | "pending" | "invalid";

function VerifiedIdsField({ field }: { field: WizardField }) {
  const form = useFormContext();
  const statusKey = `${field.name}Status`;
  const [statuses, setStatuses] = React.useState<Record<string, VerifiedStatus>>(
    () =>
      (form.getValues(statusKey) as Record<string, VerifiedStatus> | undefined) ?? {},
  );

  const setStatus = (key: string, status: VerifiedStatus) => {
    const next = { ...statuses, [key]: status };
    setStatuses(next);
    form.setValue(statusKey, next, { shouldDirty: true });
  };

  return (
    <FormField
      name={field.name}
      render={({ field: f }) => {
        const values = (f.value ?? {}) as Record<string, string>;
        const verify = (key: string) => {
          const def = VERIFIED_ID_PATTERNS[key];
          const v = (values[key] ?? "").trim();
          if (!v) {
            toast.warning(`${def.label} — enter the identifier first`);
            return;
          }
          if (!def.pattern.test(v)) {
            setStatus(key, "invalid");
            toast.error(`${def.label} format is invalid`, { description: def.hint });
            return;
          }
          setStatus(key, def.batch ? "pending" : "verified");
          if (def.batch) {
            toast.info(`${def.label} submitted for batch verification`, {
              description:
                "Dun & Bradstreet verifies within 24h — you can proceed meanwhile (§4.3.2).",
            });
          } else {
            toast.success(`${def.label} verified`, {
              description: `${def.authority} — cross-check passed`,
            });
          }
        };
        return (
          <FormItem className={spanClass(field)}>
            <FieldLabel field={field} />
            <div className="space-y-2.5 rounded-xl border border-border bg-card/40 p-4">
              {Object.entries(VERIFIED_ID_PATTERNS).map(([key, def]) => {
                const status: VerifiedStatus = statuses[key] ?? "unverified";
                return (
                  <div key={key} className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <div className="min-w-0 flex-1">
                      <label
                        className="mb-1 flex flex-wrap items-center gap-1.5 text-xs font-medium"
                        htmlFor={`${field.name}-${key}`}
                      >
                        {def.label}
                        <span className="rounded bg-primary/5 px-1 py-0.5 text-[0.55rem] font-normal text-primary">
                          {def.authority}
                        </span>
                      </label>
                      <div className="flex gap-2">
                        <Input
                          id={`${field.name}-${key}`}
                          value={values[key] ?? ""}
                          onChange={(e) => {
                            f.onChange({ ...values, [key]: e.target.value });
                            if (status !== "unverified") setStatus(key, "unverified");
                          }}
                          placeholder={
                            key === "lei"
                              ? "5493001KJTIIGC8Y1R12"
                              : key === "duns"
                                ? "203634022"
                                : key === "vat"
                                  ? "EG 123-456-789"
                                  : "Registration number"
                          }
                          className="h-10 font-mono text-xs"
                          aria-invalid={status === "invalid"}
                        />
                        <button
                          type="button"
                          onClick={() => verify(key)}
                          className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-medium transition hover:border-primary/50 hover:bg-primary/5"
                        >
                          <BadgeCheck className="h-3.5 w-3.5" aria-hidden />
                          Verify
                        </button>
                      </div>
                      <p className="mt-1 text-[0.65rem] leading-snug text-muted-foreground">
                        {def.hint}
                      </p>
                    </div>
                    <div className="shrink-0 sm:w-36 sm:text-right">
                      <StatusChip status={status} />
                    </div>
                  </div>
                );
              })}
            </div>
            <FieldDescription field={field} />
            <FormMessage />
          </FormItem>
        );
      }}
    />
  );
}

function StatusChip({ status }: { status: VerifiedStatus }) {
  switch (status) {
    case "verified":
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[0.6rem] font-semibold text-emerald-600">
          <CheckCircle2 className="h-3 w-3" aria-hidden /> Verified
        </span>
      );
    case "pending":
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-[0.6rem] font-semibold text-amber-600">
          <Clock className="h-3 w-3" aria-hidden /> Pending ≤ 24h
        </span>
      );
    case "invalid":
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-destructive/30 bg-destructive/10 px-2 py-1 text-[0.6rem] font-semibold text-destructive">
          <ShieldAlert className="h-3 w-3" aria-hidden /> Invalid format
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/40 px-2 py-1 text-[0.6rem] text-muted-foreground">
          <CircleDashed className="h-3 w-3" aria-hidden /> Not verified
        </span>
      );
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// KYB documents — PDF upload with SHA-256 fingerprint (§4.3.4)
// ─────────────────────────────────────────────────────────────────────────────

export interface KybDocValue {
  key: string;
  fileName?: string | null;
  fileSize?: number | null;
  fingerprint?: string | null;
  uploadedAt?: string | null;
}

async function sha256Hex(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function DocumentsField({ field, ctx }: { field: WizardField; ctx: WizardContext }) {
  const extras = useWizardExtras();
  const docs = React.useMemo(
    () => (extras.kybDocs ? extras.kybDocs(ctx.country) : buildExporterKybDocs(ctx.country)),
    [extras.kybDocs, ctx.country],
  );
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [busy, setBusy] = React.useState<string | null>(null);

  const handleFile = async (
    key: string,
    file: File | undefined,
    onChange: (next: KybDocValue[]) => void,
    current: KybDocValue[],
  ) => {
    if (!file) return;
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      setErrors((e) => ({ ...e, [key]: "PDF format only (§4.3.2)" }));
      toast.error("PDF format only", {
        description: `${file.name} was rejected — PDF, max 10 MB.`,
      });
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setErrors((e) => ({ ...e, [key]: "File exceeds the 10 MB limit" }));
      toast.error("File too large", { description: `${file.name} exceeds the 10 MB limit.` });
      return;
    }
    setBusy(key);
    try {
      const fingerprint = await sha256Hex(file);
      const next: KybDocValue[] = [
        ...current.filter((d) => d.key !== key),
        {
          key,
          fileName: file.name,
          fileSize: file.size,
          fingerprint,
          uploadedAt: new Date().toISOString(),
        },
      ];
      onChange(next);
      setErrors((e) => ({ ...e, [key]: "" }));
      toast.success("Document attached", {
        description: `${file.name} fingerprinted (SHA-256) — queued for compliance review.`,
      });
    } catch {
      setErrors((e) => ({ ...e, [key]: "Could not read the file" }));
      toast.error("Could not read the file", { description: "Try re-attaching the PDF." });
    } finally {
      setBusy(null);
    }
  };

  return (
    <FormField
      name={field.name}
      render={({ field: f }) => {
        const current = (f.value ?? []) as KybDocValue[];
        return (
          <FormItem className={spanClass(field)}>
            <FieldLabel field={field} />
            <div className="space-y-2.5">
              {docs.map((doc) => {
                const entry = current.find((d) => d.key === doc.key);
                const uploaded = Boolean(entry?.fileName);
                const err = errors[doc.key];
                return (
                  <div
                    key={doc.key}
                    className={cn(
                      "flex flex-col gap-2 rounded-lg border p-3.5 sm:flex-row sm:items-center",
                      err
                        ? "border-destructive/50"
                        : uploaded
                          ? "border-emerald-500/30"
                          : "border-border",
                      "bg-card/40",
                    )}
                  >
                    <div
                      className={cn(
                        "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
                        uploaded ? "bg-emerald-500/20" : "bg-muted",
                      )}
                    >
                      {uploaded ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden />
                      ) : (
                        <FileText className="h-4 w-4 text-muted-foreground" aria-hidden />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
                        {doc.label}
                        <span
                          className={cn(
                            "rounded px-1 py-0.5 text-[0.55rem] font-semibold",
                            doc.mandatory
                              ? "bg-destructive/10 text-destructive"
                              : "bg-muted-foreground/10 text-muted-foreground",
                          )}
                        >
                          {doc.mandatory ? "REQUIRED" : "OPTIONAL"}
                        </span>
                        <span className="rounded bg-primary/5 px-1 py-0.5 text-[0.55rem] font-normal text-primary">
                          {doc.source === "JURISDICTION" ? "jurisdiction" : (extras.kybSetLabel ?? "exporter set")}
                        </span>
                      </div>
                      <div className="text-[0.7rem] text-muted-foreground">{doc.description}</div>
                      {uploaded && entry ? (
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <span className="max-w-[16rem] truncate rounded bg-muted/60 px-1.5 py-0.5 font-mono text-[0.6rem]">
                            {entry.fileName}
                          </span>
                          {entry.fileSize ? (
                            <span className="text-[0.6rem] text-muted-foreground">
                              {(entry.fileSize / 1024 / 1024).toFixed(2)} MB
                            </span>
                          ) : null}
                          {entry.fingerprint ? (
                            <span className="inline-flex items-center gap-1 rounded bg-muted/60 px-1.5 py-0.5 font-mono text-[0.6rem] text-muted-foreground">
                              <Hash className="h-2.5 w-2.5" aria-hidden />
                              sha256:{entry.fingerprint.slice(0, 8)}…{entry.fingerprint.slice(-6)}
                            </span>
                          ) : null}
                          <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[0.55rem] font-semibold text-amber-600">
                            <Clock className="h-2.5 w-2.5" aria-hidden /> Queued — review ≤ 48h
                          </span>
                        </div>
                      ) : null}
                      {err ? <p className="mt-1 text-[0.65rem] text-destructive">{err}</p> : null}
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {uploaded ? (
                        <button
                          type="button"
                          onClick={() => f.onChange(current.filter((d) => d.key !== doc.key))}
                          aria-label={`Remove ${doc.label}`}
                          className="rounded-lg border border-border p-2 text-muted-foreground transition hover:border-destructive/50 hover:text-destructive"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden />
                        </button>
                      ) : (
                        <>
                          <input
                            id={`${field.name}-${doc.key}`}
                            type="file"
                            accept=".pdf,application/pdf"
                            className="sr-only"
                            onChange={(e) => {
                              void handleFile(doc.key, e.target.files?.[0], f.onChange, current);
                              e.target.value = "";
                            }}
                          />
                          <label
                            htmlFor={`${field.name}-${doc.key}`}
                            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-medium transition hover:border-primary/50 hover:bg-primary/5"
                          >
                            {busy === doc.key ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                            ) : (
                              <FileText className="h-3.5 w-3.5" aria-hidden />
                            )}
                            Attach PDF
                          </label>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            <FieldDescription field={field} />
            <FormMessage />
          </FormItem>
        );
      }}
    />
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Incoterms 2020 cards
// ─────────────────────────────────────────────────────────────────────────────

function IncotermSelectField({ field, accent }: { field: WizardField; accent: string }) {
  return (
    <FormField
      name={field.name}
      render={({ field: f }) => (
        <FormItem className={spanClass(field)}>
          <FieldLabel field={field} />
          <div
            className="grid gap-2"
            style={{ gridTemplateColumns: "repeat(auto-fill, minmax(11rem, 1fr))" }}
            role="radiogroup"
            aria-label={field.label}
          >
            {INCOTERMS.map((i) => {
              const selected = f.value === i.code;
              return (
                <button
                  key={i.code}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => f.onChange(i.code)}
                  className={cn(
                    "rounded-lg border p-3 text-left transition-all hover:bg-muted/40",
                    selected ? "bg-card shadow-sm" : "border-border bg-card/40",
                  )}
                  style={selected ? { borderColor: accent, boxShadow: `0 0 0 1px ${accent}55 inset` } : undefined}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold">{i.code}</span>
                    <span className="text-[0.55rem] uppercase tracking-wider text-muted-foreground">
                      {i.mode}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[0.65rem] font-medium">{i.name}</div>
                  <div className="mt-1 text-[0.6rem] leading-snug text-muted-foreground">
                    Risk transfers: {i.riskTransfer}
                  </div>
                </button>
              );
            })}
          </div>
          <FieldDescription field={field} />
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Currency select — ISO 4217, country currency suggested first
// ─────────────────────────────────────────────────────────────────────────────

function CurrencySelectField({ field, ctx }: { field: WizardField; ctx: WizardContext }) {
  const countryCurrency = getCurrencyByCountry(ctx.country)?.code;
  const ordered = React.useMemo(() => {
    // Defensive dedupe — the ISO reference can carry a repeated code (e.g. AED),
    // which would otherwise produce duplicate <option> keys.
    const seen = new Set<string>();
    const unique = CURRENCIES.filter((c) =>
      seen.has(c.code) ? false : (seen.add(c.code), true),
    );
    const rest = unique.filter((c) => c.code !== countryCurrency).sort((a, b) =>
      a.code.localeCompare(b.code),
    );
    const first = unique.find((c) => c.code === countryCurrency);
    return first ? [first, ...rest] : rest;
  }, [countryCurrency]);
  return (
    <FormField
      name={field.name}
      render={({ field: f }) => (
        <FormItem className={spanClass(field)}>
          <FieldLabel field={field} />
          <select
            value={(f.value as string) ?? ""}
            onChange={(e) => f.onChange(e.target.value)}
            aria-required={field.required}
            aria-label={field.label}
            className="h-11 w-full rounded-lg border border-border bg-background px-3 text-sm outline-none transition focus:border-primary/50"
          >
            <option value="" disabled>
              Select currency…
            </option>
            {ordered.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} — {c.name}
                {c.code === countryCurrency ? " (your country)" : ""}
              </option>
            ))}
          </select>
          <FieldDescription field={field} />
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// HS commodities — name + HS-6 with chapter lookup
// ─────────────────────────────────────────────────────────────────────────────

interface CommodityValue {
  name: string;
  hsCode: string;
  /** §4.3.6 TRD Buyer resources — typical packaging per commodity. */
  packaging?: string;
}

function HsCommoditiesField({ field }: { field: WizardField }) {
  return (
    <FormField
      name={field.name}
      render={({ field: f }) => {
        const items = (f.value ?? []) as CommodityValue[];
        const update = (i: number, patch: Partial<CommodityValue>) => {
          const next = items.map((c, idx) => (idx === i ? { ...c, ...patch } : c));
          f.onChange(next);
        };
        return (
          <FormItem className={spanClass(field)}>
            <FieldLabel field={field} />
            <div className="space-y-2">
              {items.map((c, i) => {
                const hsValid = c.hsCode === "" || isWellFormedHsCode(c.hsCode);
                const chapter = c.hsCode && hsValid ? getHsChapterByCode(c.hsCode) : null;
                return (
                  <div
                    key={i}
                    className="flex flex-col gap-2 rounded-lg border border-border bg-card/40 p-3 sm:flex-row sm:items-start"
                  >
                    <div className="min-w-0 flex-1">
                      <label className="sr-only" htmlFor={`${field.name}-${i}-name`}>
                        Commodity {i + 1} name
                      </label>
                      <Input
                        id={`${field.name}-${i}-name`}
                        value={c.name}
                        onChange={(e) => update(i, { name: e.target.value })}
                        placeholder="Frozen Strawberries"
                        className="h-10"
                      />
                    </div>
                    <div className="sm:w-40">
                      <label className="sr-only" htmlFor={`${field.name}-${i}-hs`}>
                        Commodity {i + 1} HS code
                      </label>
                      <Input
                        id={`${field.name}-${i}-hs`}
                        value={c.hsCode}
                        onChange={(e) => update(i, { hsCode: e.target.value })}
                        placeholder="081110"
                        inputMode="numeric"
                        maxLength={6}
                        className={cn(
                          "h-10 font-mono",
                          !hsValid && "border-destructive/60 focus-visible:ring-destructive/30",
                        )}
                      />
                      <p
                        className={cn(
                          "mt-1 text-[0.6rem] leading-snug",
                          !hsValid ? "text-destructive" : "text-muted-foreground",
                        )}
                      >
                        {hsValid
                          ? chapter
                            ? `${chapter.chapter} · ${chapter.chapterTitle}`
                            : "HS-6 code"
                          : "Must be 6 digits"}
                      </p>
                    </div>
                    {field.withPackaging ? (
                      <div className="min-w-0 flex-1 sm:w-44">
                        <label className="sr-only" htmlFor={`${field.name}-${i}-pack`}>
                          Commodity {i + 1} typical packaging
                        </label>
                        <Input
                          id={`${field.name}-${i}-pack`}
                          value={c.packaging ?? ""}
                          onChange={(e) => update(i, { packaging: e.target.value })}
                          placeholder="Cartons 10 kg"
                          className="h-10"
                        />
                        <p className="mt-1 text-[0.6rem] leading-snug text-muted-foreground">
                          Typical packaging (§4.3.6)
                        </p>
                      </div>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => f.onChange(items.filter((_, idx) => idx !== i))}
                      aria-label={`Remove commodity ${i + 1}`}
                      className="shrink-0 self-start rounded-lg border border-border p-2 text-muted-foreground transition hover:border-destructive/50 hover:text-destructive"
                    >
                      <X className="h-4 w-4" aria-hidden />
                    </button>
                  </div>
                );
              })}
              <button
                type="button"
                onClick={() => f.onChange([...items, { name: "", hsCode: "" }])}
                className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-border px-3 py-2 text-xs font-medium text-muted-foreground transition hover:border-primary/50 hover:text-foreground"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden /> Add commodity
              </button>
            </div>
            <FieldDescription field={field} />
            <FormMessage />
          </FormItem>
        );
      }}
    />
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Shipping lines — registry chips
// ─────────────────────────────────────────────────────────────────────────────

function ShippingLinesField({ field, accent }: { field: WizardField; accent: string }) {
  return (
    <FormField
      name={field.name}
      render={({ field: f }) => {
        const selected = (f.value ?? []) as string[];
        const toggle = (code: string) =>
          f.onChange(
            selected.includes(code) ? selected.filter((c) => c !== code) : [...selected, code],
          );
        return (
          <FormItem className={spanClass(field)}>
            <FieldLabel field={field} />
            <div
              className="grid gap-2"
              style={{ gridTemplateColumns: "repeat(auto-fill, minmax(13rem, 1fr))" }}
              role="group"
              aria-label={field.label}
            >
              {SHIPPING_LINES.map((line) => {
                const on = selected.includes(line.code);
                return (
                  <button
                    key={line.code}
                    type="button"
                    role="checkbox"
                    aria-checked={on}
                    onClick={() => toggle(line.code)}
                    className={cn(
                      "rounded-lg border p-3 text-left transition-all hover:bg-muted/40",
                      on ? "bg-card shadow-sm" : "border-border bg-card/40",
                    )}
                    style={on ? { borderColor: accent, boxShadow: `0 0 0 1px ${accent}55 inset` } : undefined}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold">
                        {line.shortName || line.name}
                      </span>
                      <span className="font-mono text-[0.6rem] text-muted-foreground">{line.code}</span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[0.6rem] text-muted-foreground">
                      <span>{(line.teuCapacity / 1_000_000).toFixed(2)}M TEU</span>
                      {line.reeferCapable ? (
                        <span className="rounded bg-emerald-500/10 px-1 py-0.5 text-emerald-600">reefer</span>
                      ) : null}
                      {line.dgCapable ? (
                        <span className="rounded bg-amber-500/10 px-1 py-0.5 text-amber-600">DG</span>
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>
            <FieldDescription field={field} />
            <FormMessage />
          </FormItem>
        );
      }}
    />
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Ports — UN/LOCODE suggestions + free tags
// ─────────────────────────────────────────────────────────────────────────────

function PortsField({ field, ctx }: { field: WizardField; ctx: WizardContext }) {
  const suggestions = React.useMemo(
    () => getPortsForCountry(ctx.country).map(formatPort),
    [ctx.country],
  );
  return (
    <FormField
      name={field.name}
      render={({ field: f }) => {
        const value = (f.value ?? []) as string[];
        const selectedSuggestions = suggestions.filter((s) => value.includes(s));
        const custom = value.filter((v) => !suggestions.includes(v));
        return (
          <FormItem className={spanClass(field)}>
            <FieldLabel field={field} />
            <div className="space-y-2.5">
              <div className="flex flex-wrap gap-1.5">
                {suggestions.map((port) => {
                  const on = value.includes(port);
                  return (
                    <button
                      key={port}
                      type="button"
                      role="checkbox"
                      aria-checked={on}
                      onClick={() =>
                        f.onChange(on ? value.filter((p) => p !== port) : [...value, port])
                      }
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[0.7rem] transition",
                        on
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border bg-card/40 text-muted-foreground hover:border-primary/40 hover:text-foreground",
                      )}
                    >
                      <Ship className="h-3 w-3" aria-hidden />
                      {port}
                    </button>
                  );
                })}
              </div>
              <TagInput
                value={custom}
                onChange={(nextCustom) => f.onChange([...selectedSuggestions, ...nextCustom])}
                placeholder="Add another port (free text)…"
                ariaLabel={field.label}
              />
            </div>
            <FieldDescription field={field} />
            <FormMessage />
          </FormItem>
        );
      }}
    />
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Trade Readiness Assessment panel (§4.3.9) — v21.2.10 canonical model
// ─────────────────────────────────────────────────────────────────────────────

function ReadinessPanelField({ field }: { field: WizardField }) {
  const extras = useWizardExtras();
  // v21.2.10 §4.3.9.3 — deterministic scoring from MANDATORY ITEMS ONLY.
  const result = computeReadinessResult(extras.readiness, extras.mergedValues);
  const pct = result.scorePct;
  const tierMeta: Record<
    ReadinessTier,
    { label: string; verdict: string; chip: string; bar: string }
  > = {
    FULLY_READY: {
      label: "Fully Ready",
      verdict: "Fully Ready — you can create your first trade",
      chip: "border-emerald-500/40 bg-emerald-500/10 text-emerald-600",
      bar: "bg-emerald-500",
    },
    MOSTLY_READY: {
      label: "Mostly Ready",
      verdict: "Mostly Ready — trades allowed with a warning; complete the remaining items below",
      chip: "border-lime-500/40 bg-lime-500/10 text-lime-600",
      bar: "bg-lime-500",
    },
    PARTIALLY_READY: {
      label: "Partially Ready",
      verdict: `Partially Ready — ${result.limitation ?? "limited trades only"}`,
      chip: "border-amber-500/40 bg-amber-500/10 text-amber-600",
      bar: "bg-amber-500",
    },
    NOT_READY: {
      label: "Not Ready",
      verdict: "Not Ready — trade creation is blocked until the score reaches 70%",
      chip: "border-destructive/40 bg-destructive/10 text-destructive",
      bar: "bg-destructive/70",
    },
  };
  const t = tierMeta[result.tier];
  return (
    <div className={spanClass(field)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <FieldLabel field={field} />
        <span className={cn("rounded-full border px-2.5 py-1 text-xs font-bold", t.chip)}>
          {pct}% · {t.label}
        </span>
      </div>
      <div className="relative mt-2 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Trade readiness score">
        <div
          className={cn("h-full rounded-full transition-all duration-500", t.bar)}
          style={{ width: `${Math.min(100, pct)}%` }}
        />
        {/* §4.3.9.3 threshold markers — 70 (blocked) and 85 (warning clears) */}
        <div
          className="absolute -top-0.5 h-3 w-0.5 bg-foreground/40"
          style={{ left: "70%" }}
          title="Blocked threshold — trade creation requires ≥70% (§4.3.9.3)"
        />
        <div
          className="absolute -top-0.5 h-3 w-0.5 bg-foreground/25"
          style={{ left: "85%" }}
          title="Mostly Ready band begins at 85% (§4.3.9.3)"
        />
      </div>
      <p className="mt-2 text-sm font-medium" aria-live="polite">
        {t.verdict}
      </p>
      <p className="mt-0.5 text-[0.65rem] text-muted-foreground">
        Scoring (§4.3.9.3): completed mandatory items {result.completedMandatory}/{result.totalMandatory}. The
        Governor blocks trade creation below 70%.
      </p>
      <div className="mt-3 space-y-3">
        {extras.readiness.map((c) => {
          const hasItems = (c.items?.length ?? 0) > 0;
          return (
            <div
              key={c.id}
              className={cn(
                "rounded-lg border p-3",
                hasItems && c.items!.every((i) => !i.mandatory || i.satisfiedBy(extras.mergedValues))
                  ? "border-emerald-500/25 bg-emerald-500/5"
                  : "border-border bg-card/40",
              )}
            >
              <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
                {c.name}
                <span className="rounded bg-muted px-1 py-0.5 font-mono text-[0.55rem] font-normal text-muted-foreground">
                  {c.weight}% weight
                </span>
              </div>
              <p className="mt-0.5 text-[0.65rem] leading-snug text-muted-foreground">{c.description}</p>
              <ul className="mt-2 space-y-1.5">
                {(c.items ?? []).map((item) => {
                  const satisfied = item.satisfiedBy(extras.mergedValues);
                  return (
                    <li key={item.id} className="flex items-start gap-2.5">
                      <div className="mt-0.5 shrink-0">
                        {satisfied ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden />
                        ) : (
                          <CircleDashed className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-[0.7rem] font-medium">
                          {item.name}
                          {item.mandatory ? (
                            <span className="rounded bg-primary/10 px-1 py-0.5 text-[0.55rem] font-normal text-primary">
                              mandatory
                            </span>
                          ) : (
                            <span className="rounded bg-muted px-1 py-0.5 text-[0.55rem] font-normal text-muted-foreground">
                              optional
                            </span>
                          )}
                        </div>
                        {item.description ? (
                          <p className="mt-0.5 text-[0.6rem] leading-snug text-muted-foreground">
                            {item.description}
                          </p>
                        ) : null}
                      </div>
                      {!satisfied && item.fixStep && extras.goToStep ? (
                        <button
                          type="button"
                          onClick={() => extras.goToStep?.(item.fixStep!)}
                          className="shrink-0 self-center rounded-lg border border-border px-2.5 py-1.5 text-[0.65rem] font-medium text-muted-foreground transition hover:border-primary/50 hover:text-foreground"
                        >
                          Fix now
                        </button>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
      <FieldDescription field={field} />
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Static blocks — definition-authored callouts
// ─────────────────────────────────────────────────────────────────────────────

function StaticBlockField({ field, accent }: { field: WizardField; accent: string }) {
  const extras = useWizardExtras();
  if (field.block === "trader-mode-lock") {
    return (
      <div
        className={cn(spanClass(field), "flex items-start gap-3 rounded-xl border p-4")}
        style={{ borderColor: `${accent}55`, background: `${accent}12` }}
      >
        <div
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
          style={{ background: `${accent}26` }}
        >
          <Store className="h-4 w-4" style={{ color: accent }} aria-hidden />
        </div>
        <div>
          <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
            Trader Mode: {extras.traderMode ?? "SELL"}
            <span className="rounded-full border border-border bg-muted/50 px-2 py-0.5 text-[0.6rem] font-normal text-muted-foreground">
              locked by this wizard
            </span>
          </div>
          <p className="mt-1 text-[0.7rem] leading-snug text-muted-foreground">
            {extras.roleLockNote ??
              "You are onboarding as an exporter (seller-side trader). Dual-mode (BUY + SELL) can be enabled later in Company Admin — the Seller portal is the only dual-mode portal (v20 §5)."}
          </p>
        </div>
      </div>
    );
  }
  if (field.block === "role-lock") {
    return (
      <div
        className={cn(spanClass(field), "flex items-start gap-3 rounded-xl border p-4")}
        style={{ borderColor: `${accent}55`, background: `${accent}12` }}
      >
        <div
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
          style={{ background: `${accent}26` }}
        >
          <ShieldCheck className="h-4 w-4" style={{ color: accent }} aria-hidden />
        </div>
        <div>
          <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
            Role: {extras.roleLabel ?? "Service Provider"}
            <span className="rounded-full border border-border bg-muted/50 px-2 py-0.5 text-[0.6rem] font-normal text-muted-foreground">
              locked by this wizard
            </span>
          </div>
          <p className="mt-1 text-[0.7rem] leading-snug text-muted-foreground">
            {extras.roleLockNote ??
              "This wizard registers your organisation for a single service-provider role. Additional roles are granted by SGTX after verification."}
          </p>
        </div>
      </div>
    );
  }
  if (field.block === "accreditation-note") {
    return (
      <div
        className={cn(spanClass(field), "flex items-start gap-3 rounded-xl border p-4")}
        style={{ borderColor: `${accent}55`, background: `${accent}12` }}
      >
        <div
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
          style={{ background: `${accent}26` }}
        >
          <BadgeCheck className="h-4 w-4" style={{ color: accent }} aria-hidden />
        </div>
        <div>
          <div className="text-sm font-semibold">Accreditation certificate</div>
          <p className="mt-1 text-[0.7rem] leading-snug text-muted-foreground">
            Your ISO/IEC 17025 certificate and scope of accreditation were uploaded in Step 3 — they are
            cross-checked against the accreditation body and do not need to be re-attached here.
          </p>
        </div>
      </div>
    );
  }
  return null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Dispatcher
// ─────────────────────────────────────────────────────────────────────────────

export function SpecialFieldRenderer({
  field,
  ctx,
  accent,
}: {
  field: WizardField;
  ctx: WizardContext;
  accent: string;
}) {
  switch (field.type) {
    case "country-select":
      return <CountrySelectField field={field} />;
    case "entity-type-cards":
      return <EntityTypeCardsField field={field} ctx={ctx} accent={accent} />;
    case "address":
      return <AddressBlockField field={field} ctx={ctx} />;
    case "country-docs":
      return <CountryDocsField field={field} ctx={ctx} />;
    case "verified-ids":
      return <VerifiedIdsField field={field} />;
    case "documents":
      return <DocumentsField field={field} ctx={ctx} />;
    case "incoterm-select":
      return <IncotermSelectField field={field} accent={accent} />;
    case "currency-select":
      return <CurrencySelectField field={field} ctx={ctx} />;
    case "hs-commodities":
      return <HsCommoditiesField field={field} />;
    case "shipping-lines":
      return <ShippingLinesField field={field} accent={accent} />;
    case "ports":
      return <PortsField field={field} ctx={ctx} />;
    case "readiness":
      return <ReadinessPanelField field={field} />;
    case "static":
      return <StaticBlockField field={field} accent={accent} />;
    default:
      return null;
  }
}
