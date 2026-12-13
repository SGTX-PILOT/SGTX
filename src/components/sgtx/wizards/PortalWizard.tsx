"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — Portal Onboarding Wizard ENGINE (top-of-line)
// ═══════════════════════════════════════════════════════════════════════════════
// One engine renders ANY individual portal wizard definition (blueprint
// directive 2026-12-13: every portal gets its own wizard). The definition
// (src/lib/sgtx/identity/wizards/*) owns steps, fields, zod schemas, branding
// and readiness scoring; this engine owns the experience:
//
//   • react-hook-form + zod per-step schemas (@hookform/resolvers) — the
//     wizard is the platform's first RHF consumer; validation is context-aware
//   • framer-motion step transitions (AnimatePresence)
//   • Draft autosave: localStorage (instant) + /api/v1/onboarding/draft
//     (server-side resume) — debounced, non-blocking
//   • Resume banner with start-fresh option
//   • Stepper with completion states + overall progress
//   • §4.3.1 one-click guarantee (single primary action per step)
//   • Blueprint citations per step; non-marketplace rule footer
//   • Success screen with Go-Live conditions (§4.3.8) and readiness score
// ═══════════════════════════════════════════════════════════════════════════════

import * as React from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Cpu,
  FileText,
  Loader2,
  Package,
  Rocket,
  RotateCcw,
  Settings2,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
// IMPORTANT: Form must be the shadcn FormProvider wrapper — react-hook-form
// 7.63+ also exports a native <Form> DOM component, which does NOT provide
// context (that mismatch crashes <Controller> with a null control).
import { Form } from "@/components/ui/form";
import { useForm, useWatch, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { cn } from "@/lib/utils";
import {
  getCountryEntityTypes,
} from "@/lib/sgtx/onboarding/countries";
import {
  GOVERNOR_CLEARED_FLAG,
  PASSKEY_ENROLLED_FLAG,
  computeReadinessResult,
  type PortalWizardDefinition,
  type ReadinessResult,
  type WizardContext,
  type WizardDraft,
  type WizardStepDef,
} from "@/lib/sgtx/identity/wizards/types";
import { StandardFieldRenderer } from "./fields";
import { WizardExtrasContext } from "./special-fields";

// ── Icon registry for step definitions ───────────────────────────────────────

const STEP_ICONS = {
  building: Building2,
  fileText: FileText,
  shieldCheck: ShieldCheck,
  settings: Settings2,
  package: Package,
  rocket: Rocket,
} as const;

// ── Default values per field type ────────────────────────────────────────────

function buildStepDefaults(stepDef: WizardStepDef): Record<string, unknown> {
  const defaults: Record<string, unknown> = {};
  for (const f of stepDef.fields) {
    if (f.defaultValue !== undefined) {
      defaults[f.name] = f.defaultValue;
      continue;
    }
    switch (f.type) {
      case "country-select":
        defaults[f.name] = "EG";
        break;
      case "toggle":
      case "checkbox":
        defaults[f.name] = false;
        break;
      case "number":
        defaults[f.name] = null;
        break;
      case "tags":
      case "hs-commodities":
      case "shipping-lines":
      case "ports":
      case "documents":
        defaults[f.name] = [];
        break;
      case "address":
        defaults[f.name] = { address: "", city: "", postal: "" };
        break;
      case "verified-ids":
        defaults[f.name] = { lei: "", duns: "", customsReg: "", chamberReg: "", vat: "" };
        // The one-click verify block manages a companion status record
        // ("{name}Status") via useFormContext — seed it so a user who skips
        // every optional identifier still validates (empty record, no issues).
        defaults[`${f.name}Status`] = {};
        break;
      case "country-docs":
        defaults[f.name] = {};
        break;
      case "static":
      case "readiness":
        break; // not a form value
      default:
        defaults[f.name] = "";
    }
  }
  return defaults;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** A draft is worth offering for resume only if it has real content. */
function draftHasContent(d: WizardDraft | null | undefined): boolean {
  if (!d) return false;
  if (d.gtid || d.onboardingToken) return true;
  if ((d.currentStep ?? 0) > 0) return true;
  for (const stepValues of Object.values(d.steps ?? {})) {
    for (const v of Object.values(stepValues ?? {})) {
      if (typeof v === "string" && v.trim() !== "") return true;
      if (Array.isArray(v) && v.length > 0) return true;
      if (typeof v === "boolean" && v) return true;
      if (v && typeof v === "object") {
        for (const inner of Object.values(v as Record<string, unknown>)) {
          if (typeof inner === "string" && inner.trim() !== "") return true;
        }
      }
    }
  }
  return false;
}

// ── Stepper ──────────────────────────────────────────────────────────────────

function Stepper({
  definition,
  current,
  completedKeys,
}: {
  definition: PortalWizardDefinition;
  current: number;
  completedKeys: Set<string>;
}) {
  return (
    <nav aria-label="Wizard progress" className="mb-6">
      <ol className="flex items-center gap-1 overflow-x-auto pb-1">
        {definition.steps.map((s, i) => {
          const Icon = STEP_ICONS[s.icon];
          const isComplete = completedKeys.has(s.key);
          const isCurrent = i === current;
          return (
            <li key={s.key} className="flex min-w-0 items-center gap-1">
              <div
                aria-current={isCurrent ? "step" : undefined}
                className={cn(
                  "flex shrink-0 items-center gap-2 rounded-full border px-2.5 py-1.5 transition-colors",
                  isCurrent
                    ? "border-primary/60 bg-primary/10"
                    : isComplete
                      ? "border-emerald-500/40 bg-emerald-500/5"
                      : "border-border bg-card/40",
                )}
                title={`Step ${s.step}: ${s.title}`}
              >
                <span
                  className={cn(
                    "flex h-6 w-6 items-center justify-center rounded-full text-[0.6rem] font-bold",
                    isCurrent
                      ? "text-primary"
                      : isComplete
                        ? "bg-emerald-500/20 text-emerald-600"
                        : "bg-muted text-muted-foreground",
                  )}
                >
                  {isComplete ? <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> : s.step}
                </span>
                <span
                  className={cn(
                    "hidden whitespace-nowrap text-[0.7rem] font-medium sm:inline",
                    isCurrent ? "text-foreground" : "text-muted-foreground",
                  )}
                >
                  {s.title}
                </span>
                {!isCurrent && <Icon className="hidden h-3.5 w-3.5 text-muted-foreground md:inline" aria-hidden />}
              </div>
              {i < definition.steps.length - 1 ? (
                <div
                  className={cn(
                    "h-px w-3 shrink-0 sm:w-6",
                    completedKeys.has(s.key) ? "bg-emerald-500/40" : "bg-border",
                  )}
                  aria-hidden
                />
              ) : null}
            </li>
          );
        })}
      </ol>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={definition.totalSteps} aria-valuenow={Math.min(current, definition.totalSteps)} aria-label="Steps completed">
        <motion.div
          className="h-full"
          style={{ background: definition.gradient }}
          initial={{ width: 0 }}
          animate={{ width: `${(Math.min(current, definition.totalSteps) / definition.totalSteps) * 100}%` }}
          transition={{ duration: 0.4 }}
        />
      </div>
    </nav>
  );
}

// ── One step (own form instance, remounts per step) ──────────────────────────

interface StepFormProps {
  definition: PortalWizardDefinition;
  stepDef: WizardStepDef;
  draftValues: Record<string, unknown>;
  mergedValues: Record<string, unknown>;
  country: string;
  submitting: boolean;
  onSubmitStep: (stepDef: WizardStepDef, values: Record<string, unknown>) => void;
  onBack: () => void;
  onLiveValues: (stepKey: string, values: Record<string, unknown>) => void;
  onGoToStep: (stepKey: string) => void;
}

function StepForm({
  definition,
  stepDef,
  draftValues,
  mergedValues,
  country,
  submitting,
  onSubmitStep,
  onBack,
  onLiveValues,
  onGoToStep,
}: StepFormProps) {
  // Schema context is stable per step (country comes from the draft).
  const schemaCtx: WizardContext = {
    country,
    entityType: definition.entityType,
    values: mergedValues,
    stepValues: draftValues,
  };

  const form = useForm<Record<string, unknown>>({
    // The step schema is typed as a bare z.ZodType (each portal builds its own
    // object shape) — cast to the resolver's expected input, as the output side
    // is already cast to the RHF Resolver below.
    resolver: zodResolver(
      stepDef.schema(schemaCtx) as unknown as Parameters<typeof zodResolver>[0],
    ) as unknown as Resolver<Record<string, unknown>>,
    defaultValues: draftValues,
    mode: "onTouched",
  });

  // LIVE context (renderers see in-progress values, e.g. the entity-type list
  // reacts to the country being selected in the same step). useWatch is the
  // compiler-safe subscription API (react-hooks/incompatible-library).
  const liveValues = useWatch({ control: form.control }) as Record<string, unknown>;
  const liveCtx: WizardContext = {
    ...schemaCtx,
    stepValues: liveValues,
    country: (liveValues.country as string) || country,
  };

  React.useEffect(() => {
    onLiveValues(stepDef.key, liveValues);
  }, [liveValues, onLiveValues, stepDef.key]);

  const extras = React.useMemo(
    () => ({
      readiness: definition.readiness,
      readinessThreshold: definition.readinessThreshold,
      mergedValues,
      traderMode: definition.traderMode,
      goToStep: onGoToStep,
      kybDocs: definition.kybDocs,
      kybSetLabel: definition.kybSetLabel,
      roleLabel: definition.roleLabel,
      roleLockNote: definition.roleLockNote,
    }),
    [definition, mergedValues, onGoToStep],
  );

  const visibleFields = stepDef.fields.filter(
    (f) => !f.visibleWhen || f.visibleWhen(liveCtx),
  );
  const Icon = STEP_ICONS[stepDef.icon];

  return (
    <WizardExtrasContext.Provider value={extras}>
      <Form {...form}>
        <form
          onSubmit={form.handleSubmit(
            (values) => onSubmitStep(stepDef, values),
            // NEVER-SILENT: zod issues on nested paths (e.g. countryDocValues.x)
            // are not rendered by per-field FormMessage — surface them so the
            // one-click guarantee (§4.3.1) never dead-ends without feedback.
            (errs) => {
              const first = Object.values(errs)[0] as { message?: string } | undefined;
              toast.error("Step validation failed", {
                description:
                  first?.message ??
                  "Some fields need attention — review the highlighted inputs.",
              });
              // Focus the wizard top so the failure is noticed (a11y).
              document
                .getElementById("portal-wizard-top")
                ?.scrollIntoView({ behavior: "smooth", block: "start" });
            },
          )}
          noValidate
        >
          <motion.div
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -24 }}
            transition={{ duration: 0.3 }}
            className="rounded-2xl"
          >
            <div className="mb-6 flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className="flex h-10 w-10 items-center justify-center rounded-lg"
                  style={{ background: `${definition.accent}1f` }}
                >
                  <Icon className="h-5 w-5" style={{ color: definition.accent }} aria-hidden />
                </div>
                <div>
                  <div className="text-[0.65rem] uppercase tracking-widest text-muted-foreground">
                    Step {stepDef.step} of {definition.totalSteps} · {stepDef.blueprintRef}
                  </div>
                  <h2 className="font-display text-lg font-bold leading-tight">{stepDef.title}</h2>
                </div>
              </div>
              {stepDef.aiHint ? (
                <span className="hidden shrink-0 items-center gap-1 rounded-md border border-primary/20 bg-primary/5 px-2 py-1 text-[0.6rem] text-primary sm:inline-flex">
                  <Sparkles className="h-3 w-3" aria-hidden /> {stepDef.aiHint}
                </span>
              ) : null}
            </div>
            {stepDef.subtitle ? (
              <p className="mb-6 text-sm leading-relaxed text-muted-foreground">{stepDef.subtitle}</p>
            ) : null}

            <fieldset className="grid gap-4 sm:grid-cols-2" disabled={submitting}>
              {visibleFields.map((f) => (
                <StandardFieldRenderer key={f.name} field={f} ctx={liveCtx} accent={definition.accent} />
              ))}
            </fieldset>

            <div className="mt-8 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={onBack}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-xs text-muted-foreground transition hover:text-foreground"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
                {stepDef.step === 1 ? "Back to home" : "Previous step"}
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg px-6 text-sm font-semibold text-white shadow transition hover:opacity-90 disabled:opacity-50"
                style={{ background: definition.gradient }}
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                ) : (
                  <>
                    {stepDef.oneClickAction}
                    <ArrowRight className="h-4 w-4" aria-hidden />
                  </>
                )}
              </button>
            </div>
          </motion.div>
        </form>
      </Form>
    </WizardExtrasContext.Provider>
  );
}

// ── Success screen (§4.3.8 Go-Live) ──────────────────────────────────────────

function SuccessScreen({
  definition,
  gtid,
  readiness,
}: {
  definition: PortalWizardDefinition;
  gtid?: string;
  readiness: ReadinessResult;
}) {
  const router = useRouter();
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className="py-8 text-center"
    >
      <motion.div
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ type: "spring", stiffness: 200, delay: 0.15 }}
        className="mx-auto mb-6 inline-flex h-20 w-20 items-center justify-center rounded-full bg-emerald-500/15"
      >
        <CheckCircle2 className="h-10 w-10 text-emerald-600" aria-hidden />
      </motion.div>
      <h2 className="font-display text-2xl font-bold">Onboarding Submitted</h2>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
        Your {definition.roleLabel} tenant is in <strong className="text-foreground">KYB review</strong> — a
        compliance officer verifies your documents (sanctions screening included) before trading unlocks. Estimated
        response: 48 hours (Smart Inbox SLA).
      </p>
      {gtid ? (
        <div className="mx-auto mt-5 inline-flex items-center gap-2 rounded-lg border border-primary/20 bg-primary/5 px-4 py-2">
          <Sparkles className="h-4 w-4 text-primary" aria-hidden />
          <span className="font-mono text-xs">{gtid}</span>
        </div>
      ) : null}
      <div className="mx-auto mt-6 max-w-md rounded-xl border border-border bg-card/40 p-4 text-left">
        <div className="mb-2 text-xs font-semibold">Go-Live conditions (§4.3.8)</div>
        <ul className="space-y-1.5 text-[0.7rem] text-muted-foreground">
          <li className="flex items-center gap-2">
            <Clock48 /> KYB status = VERIFIED (compliance review)
          </li>
          <li className="flex items-center gap-2">
            <Clock48 /> All required identifiers submitted
          </li>
          <li className="flex items-center gap-2">
            <Clock48 /> Profile configured (
            {definition.traderMode
              ? `${definition.traderMode} mode, incoterm, currency`
              : "language, consents, notifications"}
            )
          </li>
          <li className="flex items-center gap-2">
            <Clock48 /> Governor evaluates no outstanding compliance blocks
          </li>
        </ul>
        <div className="mt-3 border-t border-border/60 pt-3 text-[0.7rem]">
          Trade Readiness (§4.3.9.3):{" "}
          <span
            className={cn(
              "font-bold",
              readiness.tier === "FULLY_READY"
                ? "text-emerald-600"
                : readiness.tier === "NOT_READY"
                  ? "text-destructive"
                  : "text-amber-600",
            )}
          >
            {readiness.scorePct}% · {readiness.completedMandatory}/{readiness.totalMandatory} mandatory items
          </span>
          <span className="text-muted-foreground">
            {" "}— incomplete items stay editable in your portal (Company Admin → Readiness).
          </span>
        </div>
      </div>
      <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
        <button
          type="button"
          onClick={() => router.push("/home")}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-6 text-sm font-semibold text-white shadow transition hover:opacity-90"
          style={{ background: definition.gradient }}
        >
          Enter Platform <ArrowRight className="h-4 w-4" aria-hidden />
        </button>
        <button
          type="button"
          onClick={() => router.push("/login")}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-border px-6 text-sm font-medium transition hover:bg-muted/40"
        >
          Sign in to your portal
        </button>
      </div>
    </motion.div>
  );
}

function Clock48() {
  return <CheckCircle2 className="h-3 w-3 shrink-0 text-muted-foreground" aria-hidden />;
}

// ── The engine ───────────────────────────────────────────────────────────────

export function PortalWizard({ definition }: { definition: PortalWizardDefinition }) {
  const router = useRouter();
  const draftKey = `sgtx:wizard-draft:${definition.portalKey}`;

  const [draft, setDraft] = React.useState<WizardDraft>({
    portal: definition.portalKey,
    version: 1,
    currentStep: 0,
    steps: {},
  });
  const [resumeDraft, setResumeDraft] = React.useState<WizardDraft | null>(null);
  /** True while the resume offer is on screen — gates autosave so the mounted
   *  form's initial (default) values never clobber the saved draft. */
  const resumePendingRef = React.useRef(false);
  const [runId, setRunId] = React.useState(0);
  const [stepIndex, setStepIndex] = React.useState(0);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [completed, setCompleted] = React.useState(false);
  const [savedAt, setSavedAt] = React.useState<Date | null>(null);

  // Load a persisted draft (localStorage first; server draft if newer).
  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      let stored: WizardDraft | null = null;
      try {
        const raw = localStorage.getItem(draftKey);
        if (raw) {
          const parsed = JSON.parse(raw) as WizardDraft;
          if (parsed.portal === definition.portalKey) stored = parsed;
        }
      } catch {
        /* corrupted draft — ignore */
      }
      if (stored?.onboardingToken && !cancelled) {
        try {
          const r = await fetch(
            `/api/v1/onboarding/draft?onboarding_token=${encodeURIComponent(stored.onboardingToken)}`,
          );
          if (r.ok) {
            const d = await r.json();
            const serverDraft = d?.draft as WizardDraft | undefined;
            if (
              serverDraft?.portal === definition.portalKey &&
              (serverDraft.savedAt ?? "") > (stored.savedAt ?? "")
            ) {
              stored = serverDraft;
            }
          }
        } catch {
          /* offline resume is still possible */
        }
      }
      if (!cancelled && stored && draftHasContent(stored)) {
        resumePendingRef.current = true;
        setResumeDraft(stored);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [draftKey, definition.portalKey]);

  // Debounced draft autosave — localStorage + server (fire-and-forget).
  // PAUSED while the resume offer is pending: the freshly mounted form fires
  // its initial live-values (empty defaults) which must not overwrite the
  // saved draft before the user chooses Resume / Start fresh.
  React.useEffect(() => {
    if (resumePendingRef.current) return;
    const hasContent = Object.keys(draft.steps).length > 0 || draft.gtid;
    if (!hasContent) return;
    const t = setTimeout(() => {
      const stamped = { ...draft, savedAt: new Date().toISOString() };
      try {
        localStorage.setItem(draftKey, JSON.stringify(stamped));
        setSavedAt(new Date());
      } catch {
        /* storage full — server draft still attempted */
      }
      if (draft.onboardingToken) {
        fetch("/api/v1/onboarding/draft", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            onboarding_token: draft.onboardingToken,
            portal: definition.portalKey,
            step: draft.currentStep,
            data: stamped,
          }),
        }).catch(() => {
          /* non-fatal — local draft exists */
        });
      }
    }, 900);
    return () => clearTimeout(t);
  }, [draft, draftKey, definition.portalKey]);

  // Merged values across steps (+ engine-injected flags) for readiness scoring.
  const mergedValues = React.useMemo(() => {
    const merged: Record<string, unknown> = {};
    for (const s of definition.steps) {
      Object.assign(merged, draft.steps[s.key] ?? {});
    }
    merged[GOVERNOR_CLEARED_FLAG] = completed;
    // §4.3.9.2 Security — the Ed25519 keypair (passkey anchor) is issued with
    // the provisional GTID at Step 1.
    merged[PASSKEY_ENROLLED_FLAG] = Boolean(draft.gtid);
    return merged;
  }, [draft, definition.steps, completed]);

  // §4.3.9.3 canonical scoring — mandatory-items formula, tier verdicts.
  const readinessResult = computeReadinessResult(definition.readiness, mergedValues);

  const currentCountry =
    (draft.steps.welcome?.country as string) || "EG";

  const handleLiveValues = React.useCallback((stepKey: string, values: Record<string, unknown>) => {
    setDraft((prev) => {
      // Only store live values for steps the user has touched; skip no-op updates.
      if (JSON.stringify(prev.steps[stepKey]) === JSON.stringify(values)) return prev;
      return { ...prev, steps: { ...prev.steps, [stepKey]: values } };
    });
  }, []);

  const handleGoToStep = React.useCallback((stepKey: string) => {
    const idx = definition.steps.findIndex((s) => s.key === stepKey);
    if (idx >= 0) {
      setError(null);
      setStepIndex(idx);
    }
  }, [definition.steps]);

  const handleBack = React.useCallback(() => {
    setError(null);
    setStepIndex((i) => {
      if (i === 0) {
        router.push("/");
        return i;
      }
      return i - 1;
    });
  }, [router]);

  const handleStepSubmit = React.useCallback(
    async (stepDef: WizardStepDef, values: Record<string, unknown>) => {
      setSubmitting(true);
      setError(null);
      try {
        let next: WizardDraft = {
          ...draft,
          steps: { ...draft.steps, [stepDef.key]: values },
        };

        // Country change on re-submitted step 1 invalidates country-scoped data.
        const prevCountry = draft.steps.welcome?.country as string | undefined;
        if (stepDef.key === "welcome" && prevCountry && prevCountry !== values.country) {
          if (next.steps.organization) {
            next = {
              ...next,
              steps: {
                ...next.steps,
                organization: {
                  ...next.steps.organization,
                  countryDocValues: {},
                },
                kyb: { documents: [] },
              },
            };
          }
        }

        if (stepDef.key === "welcome") {
          if (next.gtid && next.onboardingToken) {
            // Already issued — reuse (one tenant per wizard run).
            toast.info(`Using previously issued GTID ${next.gtid}`);
          } else {
            const companyTypeLabel = getCountryEntityTypes(values.country as string).find(
              (e) => e.code === values.companyType,
            )?.label;
            const r = await fetch("/api/v1/onboarding/start", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                entity_type: definition.entityType,
                country: values.country,
                legal_name: values.legalNameEn,
                company_type: values.companyType,
                company_type_label: companyTypeLabel,
                trader_mode: definition.traderMode,
              }),
            });
            const data = await r.json();
            if (!r.ok) throw new Error(data.error || "Failed to start onboarding");
            next = { ...next, gtid: data.gtid, onboardingToken: data.onboarding_token };
            toast.success(`GTID issued: ${data.gtid}`, {
              description: "Provisional identity registered — continue to organization details.",
            });
          }
        } else if (stepDef.key === "sandbox") {
          if (!next.onboardingToken) {
            throw new Error("Missing onboarding token — restart the wizard");
          }
          const r = await fetch("/api/v1/onboarding/complete", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              onboarding_token: next.onboardingToken,
              trader_mode: definition.traderMode,
              portal: definition.portalKey,
              snapshot: mergedValues,
            }),
          });
          const data = await r.json();
          if (!r.ok) throw new Error(data.error || "Failed to complete onboarding");
          setCompleted(true);
          next = { ...next, currentStep: definition.totalSteps };
          setDraft(next);
          setStepIndex(definition.steps.length);
          try {
            localStorage.removeItem(draftKey);
          } catch {
            /* non-fatal */
          }
          toast.success("Onboarding submitted for KYB review", {
            description: `Tenant ${data.gtid ?? next.gtid} — compliance review ≤ 48h (trading unlocks after approval).`,
          });
          return;
        } else if (next.onboardingToken) {
          // Steps 2..5 — best-effort server persistence (local draft always wins UX).
          try {
            const r = await fetch("/api/v1/onboarding/step", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                onboarding_token: next.onboardingToken,
                step: stepDef.step,
                data: values,
              }),
            });
            if (r.status === 401) {
              const d = await r.json().catch(() => ({}));
              throw new Error(d.error || "Onboarding token expired — restart the wizard");
            }
            if (!r.ok) {
              toast.warning("Step not persisted server-side", {
                description: "Your draft is saved locally and will sync on the next step.",
              });
            }
          } catch (err) {
            if (err instanceof Error && err.message.includes("expired")) throw err;
            toast.warning("Step not persisted server-side", {
              description: "Your draft is saved locally and will sync on the next step.",
            });
          }
        }

        next = { ...next, currentStep: stepIndex + 1 };
        setDraft(next);
        setStepIndex((i) => i + 1);
        // Focus the wizard top after step change (a11y / long forms).
        requestAnimationFrame(() => {
          document.getElementById("portal-wizard-top")?.scrollIntoView({ behavior: "smooth", block: "start" });
        });
      } catch (e) {
        setError(e instanceof Error ? e.message : "Something went wrong — try again");
      } finally {
        setSubmitting(false);
      }
    },
    [draft, definition, draftKey, mergedValues, stepIndex],
  );

  const resume = () => {
    if (!resumeDraft) return;
    resumePendingRef.current = false;
    setDraft(resumeDraft);
    const idx = Math.min(resumeDraft.currentStep ?? 0, definition.steps.length - 1);
    setStepIndex(idx);
    setRunId((n) => n + 1); // force StepForm remount so restored defaultValues apply
    setResumeDraft(null);
    toast.success("Draft restored", {
      description: "Continuing where you left off.",
    });
  };

  const discardDraft = () => {
    try {
      localStorage.removeItem(draftKey);
    } catch {
      /* non-fatal */
    }
    resumePendingRef.current = false;
    setResumeDraft(null);
    setRunId((n) => n + 1); // remount with pristine defaults
  };

  const isDone = stepIndex >= definition.steps.length;
  const currentStepDef = definition.steps[Math.min(stepIndex, definition.steps.length - 1)];
  const completedKeys = new Set(
    definition.steps
      .slice(0, stepIndex)
      .map((s) => s.key)
      .concat(isDone ? definition.steps.map((s) => s.key) : []),
  );

  return (
    <div id="portal-wizard-top" className="w-full">
      {/* Wizard identity header */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[0.65rem] font-bold text-white"
            style={{ background: definition.gradient }}
          >
            <Sparkles className="h-3 w-3" aria-hidden />
            {definition.name}
          </span>
          <span className="text-[0.65rem] text-muted-foreground">
            Portal #{definition.portalNumber} · {definition.roleLabel} · {definition.tagline}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {savedAt ? (
            <span className="hidden text-[0.6rem] text-muted-foreground sm:inline">
              Draft saved {savedAt.toLocaleTimeString()}
            </span>
          ) : null}
          {draft.gtid ? (
            <span className="rounded-md bg-primary/10 px-2 py-1 font-mono text-[0.65rem] text-primary">
              {draft.gtid}
            </span>
          ) : null}
        </div>
      </div>

      {/* Resume offer */}
      <AnimatePresence>
        {resumeDraft ? (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, height: 0 }}
            className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/25 bg-primary/5 p-3.5"
          >
            <div className="text-xs">
              <div className="font-semibold">Resume your draft?</div>
              <div className="text-muted-foreground">
                Step {(resumeDraft.currentStep ?? 0) + 1} of {definition.totalSteps}
                {resumeDraft.savedAt ? ` · saved ${new Date(resumeDraft.savedAt).toLocaleString()}` : ""}
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={resume}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-4 text-xs font-semibold text-white"
                style={{ background: definition.gradient }}
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Resume
              </button>
              <button
                type="button"
                onClick={discardDraft}
                className="inline-flex min-h-11 items-center rounded-lg border border-border px-4 text-xs font-medium transition hover:bg-muted/40"
              >
                Start fresh
              </button>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {isDone ? (
        <SuccessScreen
          definition={definition}
          gtid={draft.gtid}
          readiness={readinessResult}
        />
      ) : (
        <>
          <Stepper definition={definition} current={stepIndex} completedKeys={completedKeys} />
          <AnimatePresence mode="wait" initial={false}>
            <StepForm
              key={`${currentStepDef.key}:${runId}`}
              definition={definition}
              stepDef={currentStepDef}
              draftValues={clone(draft.steps[currentStepDef.key] ?? buildStepDefaults(currentStepDef))}
              mergedValues={mergedValues}
              country={currentCountry}
              submitting={submitting}
              onSubmitStep={(sd, vals) => void handleStepSubmit(sd, vals)}
              onBack={handleBack}
              onLiveValues={handleLiveValues}
              onGoToStep={handleGoToStep}
            />
          </AnimatePresence>

          {error ? (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <span>{error}</span>
            </div>
          ) : null}

          <p className="mt-6 text-center text-[0.65rem] leading-relaxed text-muted-foreground">
            <Cpu className="mr-1 inline h-3 w-3" aria-hidden />
            One-click guarantee (§4.3.1): each step has a single primary action — ~{definition.totalSteps} clicks
            total. Draft autosaves. Zero-cost commitment — no billing details ever required.
            <br />
            {definition.nonMarketplaceRule}
          </p>
        </>
      )}
    </div>
  );
}
