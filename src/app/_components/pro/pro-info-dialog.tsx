"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — PRO INFO DIALOG (shared glossary / detail viewer)
// ═══════════════════════════════════════════════════════════════════════════════
// A controlled dialog that turns previously-static informational elements
// (Standards, Principles, trust pills, stat breakdowns) into clickable
// surfaces. Renders a title + a list of items, each with a name, description,
// and an optional mono detail chip. Styled to match the institutional light
// pro design system (stone + emerald).

import { motion, AnimatePresence } from "framer-motion";
import { X } from "lucide-react";
import { useEffect } from "react";

export interface InfoDialogItem {
  name: string;
  description: string;
  detail?: string;
}

interface ProInfoDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  eyebrow?: string;
  items: InfoDialogItem[];
}

export function ProInfoDialog({
  open,
  onOpenChange,
  title,
  eyebrow,
  items,
}: ProInfoDialogProps) {
  // Esc to close + body scroll lock
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onOpenChange(false);
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onOpenChange]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[80] flex items-center justify-center bg-stone-950/40 p-4 backdrop-blur-sm"
          onClick={() => onOpenChange(false)}
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="relative flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-[0_24px_64px_-16px_rgba(28,25,23,0.28)]"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4 border-b border-stone-100 px-6 py-5">
              <div className="min-w-0">
                {eyebrow && (
                  <div className="font-mono text-[10px] font-medium uppercase tracking-[0.2em] text-emerald-700">
                    {eyebrow}
                  </div>
                )}
                <h2 className="mt-1 text-[18px] font-semibold tracking-[-0.01em] text-stone-900">
                  {title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                aria-label="Close dialog"
                className="pro-focus -mr-1 -mt-1 rounded-lg p-1.5 text-stone-400 transition-colors hover:bg-stone-100 hover:text-stone-700"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Body — scrollable item list */}
            <div className="flex-1 overflow-y-auto px-6 py-2">
              {items.map((item, i) => (
                <div
                  key={item.name}
                  className={`flex flex-col gap-1.5 py-4 ${
                    i < items.length - 1 ? "border-b border-stone-100" : ""
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <h3 className="text-[14px] font-semibold text-stone-900">
                      {item.name}
                    </h3>
                    {item.detail && (
                      <span className="shrink-0 rounded-md border border-stone-200 bg-stone-50 px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-stone-600">
                        {item.detail}
                      </span>
                    )}
                  </div>
                  <p className="text-[13px] leading-relaxed text-stone-600">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between border-t border-stone-100 bg-stone-50/60 px-6 py-3">
              <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-stone-400">
                SGTX · informational
              </span>
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                className="pro-focus rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-[12px] font-medium text-stone-700 transition-colors hover:border-stone-300 hover:bg-stone-50"
              >
                Close
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
