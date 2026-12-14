"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX Portal Wizards — Standard Field Renderers
// ═══════════════════════════════════════════════════════════════════════════════
// Descriptor-driven standard inputs for the PortalWizard engine. Each renderer
// wraps react-hook-form's <FormField> (inside <Form> context) and follows the
// SGTX design language: glass inputs, 44px touch targets, label + description
// + AI-assist chip + inline validation message.
// ═══════════════════════════════════════════════════════════════════════════════

import { useFormContext } from "react-hook-form";
import {
  FormField,
  FormItem,
  FormControl,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import type { WizardField, WizardContext } from "@/lib/sgtx/identity/wizards/types";
import { SpecialFieldRenderer } from "./special-fields";
import { FieldDescription, FieldLabel, spanClass, TagInput } from "./shared";

// ── Text / Email / Tel ────────────────────────────────────────────────────────

const TEXT_INPUT_TYPES: Record<
  string,
  {
    type: string;
    inputMode?: "text" | "email" | "tel" | "search" | "url" | "none" | "numeric" | "decimal";
    autoComplete?: string;
  }
> = {
  text: { type: "text", autoComplete: "organization" },
  email: { type: "email", inputMode: "email", autoComplete: "email" },
  tel: { type: "tel", inputMode: "tel", autoComplete: "tel" },
};

function TextInputRenderer({ field }: { field: WizardField }) {
  const cfg = TEXT_INPUT_TYPES[field.type] ?? TEXT_INPUT_TYPES.text;
  return (
    <FormField
      name={field.name}
      render={({ field: f }) => (
        <FormItem className={spanClass(field)}>
          <FieldLabel field={field} />
          <FormControl>
            <Input
              {...f}
              value={(f.value as string) ?? ""}
              type={cfg.type}
              inputMode={cfg.inputMode}
              autoComplete={cfg.autoComplete}
              placeholder={field.placeholder}
              maxLength={field.maxLength}
              aria-required={field.required}
              className="h-11"
            />
          </FormControl>
          <FieldDescription field={field} />
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

// ── Number ───────────────────────────────────────────────────────────────────

function NumberRenderer({ field }: { field: WizardField }) {
  return (
    <FormField
      name={field.name}
      render={({ field: f }) => (
        <FormItem className={spanClass(field)}>
          <FieldLabel field={field} />
          <FormControl>
            <div className="relative">
              <Input
                type="number"
                inputMode="decimal"
                value={f.value === null || f.value === undefined ? "" : String(f.value)}
                onChange={(e) => {
                  const raw = e.target.value;
                  f.onChange(raw === "" ? null : Number(raw));
                }}
                onBlur={f.onBlur}
                name={f.name}
                min={field.min}
                max={field.max}
                placeholder={field.placeholder}
                aria-required={field.required}
                className="h-11 pr-9"
              />
              {field.unit ? (
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                  {field.unit}
                </span>
              ) : null}
            </div>
          </FormControl>
          <FieldDescription field={field} />
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

// ── Textarea ─────────────────────────────────────────────────────────────────

function TextareaRenderer({ field }: { field: WizardField }) {
  return (
    <FormField
      name={field.name}
      render={({ field: f }) => (
        <FormItem className={spanClass(field)}>
          <FieldLabel field={field} />
          <FormControl>
            <Textarea
              value={(f.value as string) ?? ""}
              onChange={f.onChange}
              onBlur={f.onBlur}
              name={f.name}
              rows={field.rows ?? 3}
              placeholder={field.placeholder}
              aria-required={field.required}
              className="resize-none"
            />
          </FormControl>
          <FieldDescription field={field} />
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

// ── Select ───────────────────────────────────────────────────────────────────

function SelectRenderer({ field }: { field: WizardField }) {
  const options = field.options ?? [];
  return (
    <FormField
      name={field.name}
      render={({ field: f }) => (
        <FormItem className={spanClass(field)}>
          <FieldLabel field={field} />
          <Select value={(f.value as string) ?? ""} onValueChange={f.onChange}>
            <FormControl>
              <SelectTrigger className="h-11 w-full" aria-required={field.required}>
                <SelectValue placeholder={field.placeholder ?? "Select…"} />
              </SelectTrigger>
            </FormControl>
            <SelectContent className="max-h-72">
              {options.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  <span className="flex flex-col">
                    <span>{o.label}</span>
                    {o.description ? (
                      <span className="text-[0.65rem] text-muted-foreground">{o.description}</span>
                    ) : null}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldDescription field={field} />
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

// ── Radio cards ───────────────────────────────────────────────────────────────

function RadioCardsRenderer({ field, accent }: { field: WizardField; accent: string }) {
  const options = field.options ?? [];
  return (
    <FormField
      name={field.name}
      render={({ field: f }) => (
        <FormItem className={spanClass(field)}>
          <FieldLabel field={field} />
          <FormControl>
            <div
              className="grid gap-2"
              style={{ gridTemplateColumns: "repeat(auto-fit, minmax(9rem, 1fr))" }}
              role="radiogroup"
              aria-label={field.label}
            >
              {options.map((o) => {
                const selected = f.value === o.value;
                return (
                  <button
                    key={o.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => f.onChange(o.value)}
                    className={cn(
                      "rounded-lg border p-3 text-left transition-all hover:bg-muted/40",
                      selected ? "bg-card shadow-sm" : "border-border bg-card/40",
                    )}
                    style={selected ? { borderColor: accent, boxShadow: `0 0 0 1px ${accent}55 inset` } : undefined}
                  >
                    <div className="text-xs font-bold">{o.label}</div>
                    {o.description ? (
                      <div className="mt-0.5 text-[0.65rem] leading-snug text-muted-foreground">
                        {o.description}
                      </div>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </FormControl>
          <FieldDescription field={field} />
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

// ── Toggle (Switch) ───────────────────────────────────────────────────────────

function ToggleRenderer({ field }: { field: WizardField }) {
  return (
    <FormField
      name={field.name}
      render={({ field: f }) => (
        <FormItem className={cn(spanClass(field), "flex flex-row items-center justify-between gap-3 rounded-lg border border-border bg-card/40 p-3.5")}>
          <div className="space-y-0.5">
            <FieldLabel field={field} />
            <FieldDescription field={field} />
          </div>
          <FormControl>
            <Switch
              checked={Boolean(f.value)}
              onCheckedChange={f.onChange}
              aria-label={field.label}
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

// ── Checkbox ─────────────────────────────────────────────────────────────────

function CheckboxRenderer({ field }: { field: WizardField }) {
  return (
    <FormField
      name={field.name}
      render={({ field: f }) => (
        <FormItem className={cn(spanClass(field), "flex flex-row items-start gap-3 rounded-lg border border-border bg-card/40 p-3.5")}>
          <FormControl>
            <Checkbox
              checked={Boolean(f.value)}
              onCheckedChange={(v) => f.onChange(v === true)}
              className="mt-0.5"
              aria-label={field.label}
            />
          </FormControl>
          <div className="space-y-1">
            <FieldLabel field={field} />
            <FieldDescription field={field} />
            <FormMessage />
          </div>
        </FormItem>
      )}
    />
  );
}

// ── Tag input (list of strings) ──────────────────────────────────────────────

function TagsRenderer({ field }: { field: WizardField }) {
  return (
    <FormField
      name={field.name}
      render={({ field: f }) => (
        <FormItem className={spanClass(field)}>
          <FieldLabel field={field} />
          <FormControl>
            <TagInput
              value={(f.value as string[]) ?? []}
              onChange={f.onChange}
              placeholder={field.placeholder}
              ariaLabel={field.label}
            />
          </FormControl>
          <FieldDescription field={field} />
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

// ── Dispatcher ────────────────────────────────────────────────────────────────

export function StandardFieldRenderer({
  field,
  ctx,
  accent,
}: {
  field: WizardField;
  ctx: WizardContext;
  accent: string;
}) {
  switch (field.type) {
    case "text":
    case "email":
    case "tel":
      return <TextInputRenderer field={field} />;
    case "number":
      return <NumberRenderer field={field} />;
    case "textarea":
      return <TextareaRenderer field={field} />;
    case "select":
      return <SelectRenderer field={field} />;
    case "radio-cards":
      return <RadioCardsRenderer field={field} accent={accent} />;
    case "toggle":
      return <ToggleRenderer field={field} />;
    case "checkbox":
      return <CheckboxRenderer field={field} />;
    case "tags":
      return <TagsRenderer field={field} />;
    default:
      return <SpecialFieldRenderer field={field} ctx={ctx} accent={accent} />;
  }
}
