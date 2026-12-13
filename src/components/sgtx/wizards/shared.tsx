"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX Portal Wizards — Shared renderer primitives
// ═══════════════════════════════════════════════════════════════════════════════
// Shared by fields.tsx (standard renderers) and special-fields.tsx (portal
// blocks) — kept in a separate module so the two renderer files never import
// each other (no circular ESM edges).
// ═══════════════════════════════════════════════════════════════════════════════

import * as React from "react";
import { Sparkles, X } from "lucide-react";
import {
  FormLabel,
  FormDescription,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import type { WizardField } from "@/lib/sgtx/identity/wizards/types";

/** Grid span class for a FormItem inside the engine's 2-col field grid. */
export function spanClass(field: WizardField): string {
  return (field.colSpan ?? 2) === 1 ? "sm:col-span-1" : "sm:col-span-2";
}

/** Shared label row: label + required asterisk + optional A1/A2 assist chip. */
export function FieldLabel({ field }: { field: WizardField }) {
  return (
    <FormLabel className="flex flex-wrap items-center gap-1.5">
      <span>
        {field.label}
        {field.required ? <span className="text-destructive ml-0.5">*</span> : null}
      </span>
      {field.aiHint ? (
        <span className="inline-flex items-center gap-1 rounded-md bg-primary/5 border border-primary/20 px-1.5 py-0.5 text-[0.6rem] font-normal text-primary">
          <Sparkles className="h-2.5 w-2.5" aria-hidden />
          {field.aiHint}
        </span>
      ) : null}
    </FormLabel>
  );
}

export function FieldDescription({ field }: { field: WizardField }) {
  if (!field.description) return null;
  return <FormDescription>{field.description}</FormDescription>;
}

/** Tag input — a list of free-text strings as chips (Enter / comma to add). */
export function TagInput({
  value,
  onChange,
  placeholder,
  ariaLabel,
}: {
  value: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  ariaLabel: string;
}) {
  const [draft, setDraft] = React.useState("");
  const commit = () => {
    const v = draft.trim();
    if (v && !value.includes(v)) onChange([...value, v]);
    setDraft("");
  };
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              commit();
            }
          }}
          onBlur={commit}
          placeholder={placeholder ?? "Type and press Enter…"}
          aria-label={ariaLabel}
          className="h-10"
        />
      </div>
      {value.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5" aria-label={`${ariaLabel} — added items`}>
          {value.map((tag) => (
            <li
              key={tag}
              className="inline-flex items-center gap-1 rounded-full border border-border bg-secondary/60 px-2.5 py-1 text-[0.7rem]"
            >
              <span>{tag}</span>
              <button
                type="button"
                onClick={() => onChange(value.filter((t) => t !== tag))}
                aria-label={`Remove ${tag}`}
                className="rounded-full p-0.5 text-muted-foreground transition hover:bg-muted hover:text-foreground"
              >
                <X className="h-3 w-3" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
