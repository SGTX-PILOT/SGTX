"use client";

import * as React from "react";
import ReactMarkdown from "react-markdown";
import { AlertTriangle, Eye, RotateCcw, Send } from "lucide-react";
import { useAppStore } from "@/store/app-store";
import { useWedjatChat } from "@/hooks/use-sgtx";
import { SyntheticChip } from "@/components/sgtx/ui-kit";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

/* ═══════════════════════════════════════════════════════════════════════════
   WedjatPanel — advisory coordination copilot slide-over (Blueprint §18).
   Wedjat explains; deterministic rules + human authority decide.
   Conversation state is local; context (session + open case) is sent with
   each request for server-side grounding.
   ═══════════════════════════════════════════════════════════════════════════ */

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
}

const QUICK_PROMPTS = [
  "Explain this trade case",
  "Why is the packing list flagged?",
  "How do the dual payment routes work?",
  "What is a USTN?",
  "Who resolves a lab out-of-limit finding?",
];

const WEDJAT_GRADIENT = "linear-gradient(135deg, #0e9d8f 0%, #c26a4a 100%)";

function newId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random()}`;
}

function TypingDots() {
  return (
    <span className="inline-flex items-center gap-1 py-1" aria-hidden>
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="size-1.5 animate-pulse rounded-full bg-muted-foreground"
          style={{ animationDelay: `${i * 160}ms` }}
        />
      ))}
    </span>
  );
}

function WedjatMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center rounded-xl text-white shadow-soft",
        className,
      )}
      style={{ background: WEDJAT_GRADIENT }}
      aria-hidden
    >
      <Eye className="size-[62%]" aria-hidden />
    </span>
  );
}

export function WedjatPanel({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const session = useAppStore((s) => s.session);
  const selectedCaseId = useAppStore((s) => s.selectedCaseId);

  const [messages, setMessages] = React.useState<ChatMessage[]>([]);
  const [draft, setDraft] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const wedjat = useWedjatChat();

  const scrollRef = React.useRef<HTMLDivElement>(null);
  const taRef = React.useRef<HTMLTextAreaElement>(null);
  const pending = wedjat.isPending;

  /* Advisory context: portal + open case (if any). */
  const context = React.useMemo(
    () => ({
      tenantId: session?.tenantId,
      portalType: session?.portalType,
      caseId: selectedCaseId ?? undefined,
    }),
    [session?.tenantId, session?.portalType, selectedCaseId],
  );

  /* Auto-scroll to the latest turn. */
  React.useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, pending, error]);

  /* Auto-grow the textarea up to ~4 rows. */
  React.useEffect(() => {
    const el = taRef.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${Math.min(el.scrollHeight, 96)}px`;
  }, [draft]);

  const ask = (text: string, showUserBubble: boolean) => {
    const trimmed = text.trim();
    if (!trimmed || pending) return;
    setError(null);
    if (showUserBubble) {
      setMessages((m) => [...m, { id: newId(), role: "user", content: trimmed }]);
    }
    setDraft("");
    wedjat.mutate(
      { message: trimmed, context },
      {
        onSuccess: (d) => {
          setMessages((m) => [
            ...m,
            { id: newId(), role: "assistant", content: d.reply },
          ]);
        },
        onError: (e) => {
          setError(e.message || "Wedjat is temporarily unavailable");
        },
      },
    );
  };

  const retry = () => {
    const lastUser = [...messages].reverse().find((m) => m.role === "user");
    if (lastUser) ask(lastUser.content, false);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      ask(draft, true);
    }
  };

  const empty = messages.length === 0 && !pending && !error;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full gap-0 p-0 sm:max-w-md flex flex-col"
      >
        {/* Header */}
        <SheetHeader className="shrink-0 border-b border-border/80 px-4 pt-4 pb-3">
          <div className="flex items-center gap-3 pr-10">
            <WedjatMark className="size-10" />
            <div className="min-w-0">
              <SheetTitle className="block text-base leading-tight font-semibold">
                Wedjat AI
              </SheetTitle>
              <SheetDescription className="block truncate text-xs">
                Advisory coordination copilot — synthetic MVP
              </SheetDescription>
            </div>
            <div className="ml-auto hidden sm:block">
              <SyntheticChip />
            </div>
          </div>
          <div className="pt-1 sm:hidden">
            <SyntheticChip />
          </div>
        </SheetHeader>

        {/* Chat body */}
        <div
          ref={scrollRef}
          role="log"
          aria-live="polite"
          aria-label="Wedjat conversation"
          aria-busy={pending}
          className="min-h-0 flex-1 overflow-y-auto px-4 py-4"
        >
          {empty ? (
            <div className="flex flex-col gap-4">
              <div className="flex items-start gap-3">
                <WedjatMark className="size-9" />
                <div className="glass rounded-2xl rounded-tl-md border border-border/70 px-3.5 py-2.5 text-[13px] leading-relaxed text-foreground">
                  <p>
                    I am <strong>Wedjat</strong> — the advisory eye over this
                    coordination workspace. Ask me about the workflow, the
                    payment model, reconciliation findings, or the case you
                    have open.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Suggested prompts">
                {QUICK_PROMPTS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => ask(p, true)}
                    className="rounded-full border border-border bg-muted/40 px-3 py-1.5 text-left text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:bg-primary/10 hover:text-foreground"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {messages.map((m) =>
                m.role === "user" ? (
                  <div key={m.id} className="flex justify-end">
                    <p className="max-w-[85%] rounded-2xl rounded-tr-md bg-primary px-3.5 py-2.5 text-[13px] leading-relaxed text-primary-foreground">
                      {m.content}
                    </p>
                  </div>
                ) : (
                  <div key={m.id} className="flex items-start gap-3">
                    <WedjatMark className="mt-0.5 size-7 rounded-lg" />
                    <div className="glass max-w-[85%] rounded-2xl rounded-tl-md border border-border/70 px-3.5 py-2.5">
                      <div className="text-[13px] leading-relaxed text-foreground [&_code]:rounded [&_code]:bg-muted/80 [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[11px] [&_li]:mb-1 [&_li]:last:mb-0 [&_ol]:list-decimal [&_ol]:my-1.5 [&_ol]:pl-4 [&_p]:mb-2 [&_p]:last:mb-0 [&_pre]:my-1.5 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-muted/70 [&_pre]:p-2 [&_strong]:font-semibold [&_ul]:list-disc [&_ul]:my-1.5 [&_ul]:pl-4">
                        <ReactMarkdown>{m.content}</ReactMarkdown>
                      </div>
                    </div>
                  </div>
                ),
              )}

              {pending ? (
                <div className="flex items-start gap-3">
                  <WedjatMark className="mt-0.5 size-7 animate-pulse rounded-lg" />
                  <div className="glass rounded-2xl rounded-tl-md border border-border/70 px-4 py-3">
                    <TypingDots />
                    <span className="sr-only">Wedjat is composing a reply</span>
                  </div>
                </div>
              ) : null}

              {error ? (
                <div
                  role="alert"
                  className="flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-3"
                >
                  <AlertTriangle
                    className="mt-0.5 size-4 shrink-0 text-destructive"
                    aria-hidden
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs leading-relaxed text-foreground">
                      {error}
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="mt-2 h-7 gap-1.5 text-xs"
                      onClick={retry}
                    >
                      <RotateCcw className="size-3" aria-hidden />
                      Retry
                    </Button>
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </div>

        {/* Input area */}
        <div className="shrink-0 border-t border-border/80 p-3">
          <div className="flex items-end gap-2 rounded-xl border border-border bg-card/70 p-2 focus-within:border-primary/50">
            <textarea
              ref={taRef}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={onKeyDown}
              maxLength={2000}
              rows={1}
              aria-label="Message Wedjat"
              placeholder="Ask Wedjat about the platform, this case, or a finding…"
              className="max-h-24 min-h-11 w-full resize-none bg-transparent px-1.5 py-2 text-sm leading-relaxed text-foreground outline-none placeholder:text-muted-foreground"
            />
            <Button
              type="button"
              size="icon"
              className="size-10 shrink-0"
              aria-label="Send message to Wedjat"
              disabled={pending || draft.trim().length === 0}
              onClick={() => ask(draft, true)}
            >
              <Send className="size-4" aria-hidden />
            </Button>
          </div>
          <p className="mt-2 px-1 text-center text-[10px] leading-tight text-muted-foreground">
            Wedjat advises only — deterministic rules and human authority
            decide (§18).
          </p>
        </div>
      </SheetContent>
    </Sheet>
  );
}
