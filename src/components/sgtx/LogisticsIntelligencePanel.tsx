"use client";

import { useMemo, useState } from "react";
import { Compass, Globe2, Landmark, Package, FileCheck2, Lock, CheckCircle2, AlertCircle, ChevronDown, ChevronRight, Truck, Ship, Building2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import {
  modeCompatibilityForIncoterm,
  brokerSelectionRules,
  jurisdictionFor,
  LSP_BOOKING_PACKAGE_FIELDS,
  quoteGatingFor,
} from "@/lib/sgtx/logistics-intelligence";

type Tab = "modes" | "broker" | "jurisdiction" | "booking" | "gating";

export function LogisticsIntelligencePanel({
  incoterm,
  originCountry,
  destCountry,
  transportMode,
  arrangementMode,
}: {
  incoterm: string;
  originCountry?: string;
  destCountry?: string;
  transportMode?: string;
  arrangementMode?: string;
}) {
  const [tab, setTab] = useState<Tab>("modes");

  const compat = useMemo(() => modeCompatibilityForIncoterm(incoterm), [incoterm]);
  const broker = useMemo(() => brokerSelectionRules(incoterm), [incoterm]);
  const gating = useMemo(() => quoteGatingFor(incoterm), [incoterm]);
  const exportJur = useMemo(() => jurisdictionFor(originCountry || "", "EXPORT"), [originCountry]);
  const importJur = useMemo(() => jurisdictionFor(destCountry || "", "IMPORT"), [destCountry]);

  const TABS: { id: Tab; label: string; icon: any }[] = [
    { id: "modes", label: "Modes A/B/C", icon: Compass },
    { id: "broker", label: "Customs Broker", icon: Landmark },
    { id: "jurisdiction", label: "Country Steps", icon: Globe2 },
    { id: "booking", label: "LSP Booking Data", icon: Package },
    { id: "gating", label: "Quote Gate", icon: Lock },
  ];

  return (
    <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 border-b border-border/60 bg-muted/30 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-primary/10 border border-primary/30 flex items-center justify-center">
            <Compass className="w-4.5 h-4.5 text-primary" />
          </div>
          <div>
            <h3 className="font-semibold text-sm text-foreground">Logistics Intelligence</h3>
            <p className="text-[0.65rem] text-muted-foreground">
              {incoterm} {transportMode ? `· ${transportMode}` : ""} {originCountry && destCountry ? `· ${originCountry} → ${destCountry}` : ""}
            </p>
          </div>
        </div>
        <div className="flex gap-1 flex-wrap">
          {TABS.map(t => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[0.7rem] font-medium border transition-colors",
                  tab === t.id
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-background text-muted-foreground border-border hover:bg-muted/50"
                )}
              >
                <Icon className="w-3 h-3" />
                <span className="hidden sm:inline">{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="p-4 space-y-4">
        {/* TAB: MODES */}
        {tab === "modes" && compat && (
          <>
            <p className="text-[0.7rem] text-muted-foreground">
              Which logistics arrangements work under <strong className="text-foreground">{incoterm}</strong>, and who can be chosen.
              {arrangementMode && <span className="ml-1">(Your request: Mode {arrangementMode})</span>}
            </p>
            <div className="space-y-2">
              {compat.modes.map(m => {
                const chosen = arrangementMode === m.mode;
                const tone =
                  m.allowed === "PREFERRED" ? "border-primary/40 bg-primary/5"
                  : m.allowed === "YES" ? "border-success/30 bg-success/5"
                  : m.allowed === "LIMITED" ? "border-warning/30 bg-warning/5"
                  : "border-border bg-muted/20";
                const badge =
                  m.allowed === "PREFERRED" ? "bg-primary text-primary-foreground"
                  : m.allowed === "YES" ? "bg-success/10 text-success border-success/30"
                  : m.allowed === "LIMITED" ? "bg-warning/10 text-warning border-warning/30"
                  : "bg-muted text-muted-foreground border-border";
                return (
                  <div key={m.mode} className={cn("rounded-lg border p-3", tone, chosen && "ring-2 ring-primary/40")}>
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge className={cn("text-[0.6rem]", badge)}>Mode {m.mode}</Badge>
                      <span className="text-xs font-semibold text-foreground">{m.label}</span>
                      <Badge variant="outline" className="text-[0.55rem]">{m.allowed}</Badge>
                      {chosen && <Badge className="bg-primary text-primary-foreground text-[0.55rem]">Your request</Badge>}
                    </div>
                    <p className="text-[0.65rem] text-muted-foreground mt-1.5 leading-snug">{m.rationale}</p>
                  </div>
                );
              })}
            </div>
            {compat.sellerMustProcure.length > 0 && (
              <div className="p-2.5 rounded-lg bg-muted/30 border border-border/60">
                <p className="text-[0.6rem] uppercase tracking-wider font-semibold text-muted-foreground mb-1">Seller must procure under {incoterm}</p>
                <div className="flex flex-wrap gap-1">
                  {compat.sellerMustProcure.map(s => <Badge key={s} variant="outline" className="text-[0.55rem] font-mono">{s.replace(/_/g, " ")}</Badge>)}
                </div>
              </div>
            )}
          </>
        )}

        {/* TAB: BROKER */}
        {tab === "broker" && broker && (
          <>
            <p className="text-[0.7rem] text-muted-foreground">Who chooses the customs broker under <strong className="text-foreground">{incoterm}</strong>, and when it must be separate from logistics.</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-lg border border-success/30 bg-success/5 p-3">
                <p className="text-[0.6rem] uppercase tracking-wider font-semibold text-muted-foreground">Export clearance</p>
                <p className="text-xs font-semibold text-foreground mt-1">{broker.exportBrokerChooser} chooses &amp; pays</p>
                <p className="text-[0.6rem] text-muted-foreground mt-1">Origin side ({originCountry || "origin"})</p>
              </div>
              <div className="rounded-lg border border-primary/30 bg-primary/5 p-3">
                <p className="text-[0.6rem] uppercase tracking-wider font-semibold text-muted-foreground">Import clearance</p>
                <p className="text-xs font-semibold text-foreground mt-1">{broker.importBrokerChooser} chooses &amp; pays</p>
                <p className="text-[0.6rem] text-muted-foreground mt-1">Destination side ({destCountry || "destination"})</p>
              </div>
            </div>
            <div className={cn("rounded-lg border p-3", broker.brokerCanBeLsp ? "border-success/30 bg-success/5" : "border-warning/30 bg-warning/5")}>
              <div className="flex items-center gap-2">
                {broker.brokerCanBeLsp ? <CheckCircle2 className="w-3.5 h-3.5 text-success" /> : <AlertCircle className="w-3.5 h-3.5 text-warning" />}
                <p className="text-xs font-semibold text-foreground">
                  Broker &amp; LSP {broker.brokerCanBeLsp ? "can be the same company" : "must be separate"}
                </p>
              </div>
              <p className="text-[0.65rem] text-muted-foreground mt-1.5 leading-snug">{broker.separationRequired}</p>
            </div>
          </>
        )}

        {/* TAB: JURISDICTION */}
        {tab === "jurisdiction" && (
          <>
            <p className="text-[0.7rem] text-muted-foreground">Country-by-country logistics steps in jurisdictional order.</p>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {[exportJur, importJur].map((j, idx) => (
                <div key={idx} className="rounded-lg border border-border/60 bg-muted/10 p-3">
                  {!j ? (
                    <p className="text-[0.7rem] text-muted-foreground">
                      <Globe2 className="w-3.5 h-3.5 inline mr-1.5" />
                      {idx === 0 ? (originCountry || "Origin") : (destCountry || "Destination")} — generic {idx === 0 ? "export" : "import"} steps apply (file export/import declaration, release, delivery).
                    </p>
                  ) : (
                    <>
                      <div className="flex items-center gap-2 mb-2">
                        <Globe2 className="w-4 h-4 text-primary" />
                        <p className="text-xs font-semibold text-foreground">{j.name} — {j.side} steps</p>
                      </div>
                      <ol className="space-y-1.5">
                        {j.steps.map(s => (
                          <li key={s.order} className="flex gap-2 text-[0.65rem]">
                            <span className="w-4 h-4 rounded-full bg-primary/10 text-primary text-[0.55rem] font-bold flex items-center justify-center flex-shrink-0 mt-0.5">{s.order}</span>
                            <div className="min-w-0">
                              <p className="font-medium text-foreground">{s.title} {s.system && <Badge variant="outline" className="text-[0.5rem] ml-1">{s.system}</Badge>}</p>
                              <p className="text-muted-foreground leading-snug">{s.detail}</p>
                            </div>
                          </li>
                        ))}
                      </ol>
                      <div className={cn("mt-2 p-2 rounded-md text-[0.6rem] leading-snug border", j.brokerNote.includes("MUST") || j.brokerNote.includes("REQUIRED") ? "bg-warning/10 border-warning/30 text-warning" : "bg-muted/30 border-border/60 text-muted-foreground")}>
                        <Landmark className="w-3 h-3 inline mr-1" />
                        {j.brokerNote}
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          </>
        )}

        {/* TAB: BOOKING */}
        {tab === "booking" && (
          <>
            <p className="text-[0.7rem] text-muted-foreground">Exactly what the logistics provider receives to book &amp; serve correctly (via the RFQ).</p>
            <div className="rounded-lg border border-border/60 overflow-hidden">
              <div className="grid grid-cols-[minmax(90px,1fr)_minmax(200px,2fr)_70px] bg-muted/30 px-3 py-2 text-[0.6rem] font-semibold uppercase tracking-wider text-muted-foreground border-b border-border/60">
                <span>Field</span><span>Provider needs</span><span className="text-right">Req.</span>
              </div>
              <div className="divide-y divide-border/30">
                {LSP_BOOKING_PACKAGE_FIELDS.map(f => (
                  <div key={f.field} className="grid grid-cols-[minmax(90px,1fr)_minmax(200px,2fr)_70px] px-3 py-2 items-start gap-2 text-[0.65rem] hover:bg-muted/10">
                    <span className="font-mono font-medium text-foreground truncate">{f.field}</span>
                    <span className="text-muted-foreground leading-snug">{f.description}</span>
                    <span className="text-right">{f.required ? <Badge className="text-[0.5rem] bg-primary/10 text-primary border-primary/30">YES</Badge> : <Badge variant="outline" className="text-[0.5rem]">OPT</Badge>}</span>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {/* TAB: GATING */}
        {tab === "gating" && gating && (
          <>
            <p className="text-[0.7rem] text-muted-foreground">When the <strong className="text-foreground">seller</strong> cannot submit the quote until providers respond.</p>
            <div className={cn("rounded-lg border p-3", gating.originOnlyAcceptable ? "border-success/30 bg-success/5" : "border-warning/30 bg-warning/5")}>
              <div className="flex items-center gap-2">
                {gating.originOnlyAcceptable ? <CheckCircle2 className="w-4 h-4 text-success" /> : <Lock className="w-4 h-4 text-warning" />}
                <p className="text-xs font-semibold text-foreground">
                  {gating.originOnlyAcceptable ? "Origin-side quotes suffice — seller may submit now" : "Seller is BLOCKED until full quotes arrive"}
                </p>
              </div>
              <p className="text-[0.65rem] text-muted-foreground mt-1.5 leading-snug">{gating.explanation}</p>
            </div>
            <div className="rounded-lg border border-border/60 bg-muted/10 p-3">
              <p className="text-[0.6rem] uppercase tracking-wider font-semibold text-muted-foreground mb-1.5">Mandatory quote services for seller submit</p>
              <div className="flex flex-wrap gap-1">
                {gating.mandatoryQuoteServices.map(s => (
                  <Badge key={s} className="text-[0.55rem] font-mono bg-warning/10 text-warning border-warning/30">{s.replace(/_/g, " ")}</Badge>
                ))}
              </div>
            </div>
            <div className="rounded-lg border border-border/60 p-3">
              <p className="text-[0.6rem] uppercase tracking-wider font-semibold text-muted-foreground mb-1">By shipping type</p>
              <p className="text-[0.65rem] text-muted-foreground leading-snug">{gating.shippingTypeNotes}</p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
