"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// Portal #1 — Trader Portal: Buyer Workflow (§6 — 13-Section Trade Request)
// + downstream phases: Quote → Negotiation → Contract → Fee/Lock → USTN →
//   Execution → Settlement → Closure
// ═══════════════════════════════════════════════════════════════════════════════

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { motion, AnimatePresence } from "framer-motion";
import {
  ChevronRight, ChevronLeft, Check, Loader2, Shield, UserPlus,
  Database, Zap, RotateCcw, Lock, X, FileSignature, Send,
  UserPlus,
} from "lucide-react";
import {
  BUYER_WORKFLOW_STEPS, DOWNSTREAM_PHASES, PRESREENING_GATES,
  FEE_BREAKDOWN, QUOTE_COMPARISON, CLOSURE_CONDITIONS,
} from "@/lib/sgtx/landing/buyer-workflow-data";
import { SectionHeading } from "./sections-foundation";
// SESSION — fetchWithAuth attaches Bearer + X-CSRF-Token from the live JWT;
// ensureSession bootstraps a demo session for anonymous landing visitors so
// the workflow demo is REAL end-to-end (no more hardcoded "test-csrf-002"
// fallback that always died on the middleware CSRF wall with 403).
import { fetchWithAuth } from "@/lib/cockpit/session";
import { ensureSession } from "@/lib/cockpit/demo-session";

// AUDIT-BUYER (BUYER-F-1) — demo tenant + seeded trade constants for the
// live-wired handlers in this file. BUYER_TENANT in portal-buyer-data.ts
// still carries the legacy "Nile Harvest" narrative; the live demo DB has
// Rotterdam Fruits BV (NL) under SGTX-EG-TRD-002140-B2C1 + a seeded trade
// at USTN `MC-20261019-001:UNLOCKED`.
const DEMO_BUYER_GTID = "SGTX-EG-TRD-002140-B2C1";
const DEMO_SELLER_GTID = "SGTX-EG-TRD-002139-7F3A"; // Nile Fresh Exports LLC (EG)
const DEMO_SEEDED_USTN = "MC-20261019-001:UNLOCKED";

// CSRF-FIX: the old `csrf()` helper read window.__SGTX_CSRF__ (never set)
// and fell back to a hardcoded "test-csrf-002" → guaranteed 403. All calls
// now go through fetchWithAuth which sources the token from the live JWT,
// and anonymous visitors get a demo session minted first (ensureSession).

type WizardState = "filling" | "submitting" | "prescreening" | "submitted" | "quote-received" | "error" | "validating" | "completed";

export function BuyerPortalWorkflow() {
  const [activeStep, setActiveStep] = useState(0);
  const [completedSteps, setCompletedSteps] = useState<Set<number>>(new Set());
  const [wizardState, setWizardState] = useState<WizardState>("filling");
  const [showFullWorkflow, setShowFullWorkflow] = useState(false);
  const [formValues, setFormValues] = useState<Record<string, string>>({});

  const currentStep = BUYER_WORKFLOW_STEPS[activeStep];
  const progress = Math.round((completedSteps.size / BUYER_WORKFLOW_STEPS.length) * 100);

  const handleNext = () => {
    setCompletedSteps(prev => new Set(prev).add(activeStep));
    if (activeStep < BUYER_WORKFLOW_STEPS.length - 1) {
      setActiveStep(activeStep + 1);
    }
  };

  const handlePrev = () => {
    if (activeStep > 0) setActiveStep(activeStep - 1);
  };

  const handleSubmit = async () => {
    // AUDIT-BUYER BUYER-F-1 — replace setTimeout fake with real POST
    // to /api/sgtx/trade-request. Maps the 13-step wizard's formValues
    // (keyed by `${stepIndex}-${fieldKey}`) into the flat API body shape
    // expected by src/app/api/sgtx/trade-request/route.ts (validation:
    // buyerGtid + sellerGtid + commodity + incoterm + containers≥1).
    setWizardState("submitting");
    try {
      // ── SESSION BOOTSTRAP — anonymous landing visitors get a demo-scoped
      // session minted so this POST authenticates (Bearer + CSRF) properly.
      const session = await ensureSession("trader-buyer");
      if (!session.ok) {
        toast.error(`Authentication required: ${session.reason ?? "no session"}`);
        setWizardState("filling");
        return;
      }
      // Attribution: submit as the live session's tenant when it is
      // buyer/trader-scoped; otherwise fall back to the seeded demo buyer.
      const isBuyerish = /BUYER|TRADER/i.test(session.role ?? "");
      const buyerGtid = isBuyerish && session.tenantGtid ? session.tenantGtid : DEMO_BUYER_GTID;
      if (session.minted) {
        toast.info("Demo session minted — submitting as demo buyer tenant");
      }

      // ── extract field by step + key (with fallback to demo defaults) ──
      const fv = (k: string, step: number, def = "") =>
        formValues[`${step}-${k}`] || def;

      const incoterm = fv("incoterm", 1, "CFR");
      const settlement = fv("settlement", 1, "Milestone-gated (deferred)");
      const currency = fv("currency", 1, "USD") || fv("settlement", 2, "USD");
      const mode = fv("mode", 2, "Ocean");
      const equipment = fv("equipment", 2, "40ft Reefer");
      const equipCount = parseInt(fv("count", 2, "2") || "2", 10) || 2;
      const hsRaw = fv("hscode", 3, "0811.10.00 — Frozen Strawberries");
      const hsCode = (hsRaw.match(/\d[\d.]+/) || ["0811.10.00"])[0] as string;
      const commodity = (hsRaw.split("—")[1] || "Frozen Strawberries").trim();
      const quantity = parseFloat(fv("quantity", 3, "20000") || "20000") || 20000;
      const packaging = fv("packaging", 3, "Palletized");
      const originCountry = fv("origin", 3, "Egypt");
      const destCountry = fv("destination", 3, "Italy");
      const criticality = fv("criticality", 10, "Priority");

      // Containers: build N container stubs based on equipment count
      const containers = Array.from({ length: equipCount }).map((_, i) => ({
        containerNo: `AUTO-${Date.now().toString(36).toUpperCase()}-${i + 1}`,
        size: equipment.includes("20ft") ? "20" : "40",
        type: equipment.toLowerCase().includes("reefer") ? "REEFER" : "STANDARD",
        grossWeightKg: Math.round(quantity / equipCount),
        netWeightKg: Math.round(quantity / equipCount),
      }));

      // Multi-shipment schedule ⇒ multiShipment=true
      const multiShipment = settlement.toLowerCase().includes("multi-shipment");

      // Build the flat API body. Numerics coerced; booleans explicit.
      const body = {
        buyerGtid,
        sellerGtid: DEMO_SELLER_GTID,
        commodity,
        commodityHs: hsCode,
        incoterm,
        originPort: "EGALX", // Alexandria
        destPort: "ITGOA",   // Genoa
        originCountry,
        destCountry,
        grossWeightKg: quantity,
        netWeightKg: quantity,
        tradeValueUsd: 105100,
        currency,
        coldChain: equipment.toLowerCase().includes("reefer"),
        multiShipment,
        containers,
        transportMode: mode.toUpperCase(),
        equipmentType: equipment,
        equipmentCount: equipCount,
        packaging,
        tradeCriticality: criticality.toUpperCase(),
      };

      const res = await fetchWithAuth("/api/sgtx/trade-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        // validation/Governor error — surface + revert to "filling" so the
        // user can adjust and retry (per task spec point 4).
        const errMsg = data?.error || `HTTP ${res.status}`;
        toast.error(`Trade request failed: ${errMsg}`);
        setWizardState("filling");
        return;
      }

      // 200 — Governor pre-screening ran (ALLOW or CONDITIONAL). Show the
      // Governor verdict + minted USTN, then walk through the visual state
      // machine: prescreening → submitted → quote-received (per task spec
      // point 5: keep the phase state machine).
      const verdict = data?.governorVerdict || "ALLOW";
      const newUstn = data?.ustn || `${Date.now().toString(36).toUpperCase()}`;
      toast.success(`Trade request submitted — Governor ${verdict}, USTN ${newUstn.slice(0, 24)}…`);
      setWizardState("prescreening");
      (async () => { try { setWizardState("validating"); const r = await fetch("/api/sgtx/dashboard", { method: "GET" }); if (r.ok) { setWizardState("submitted"); setTimeout(() => setWizardState("completed"), 1500); } else { setWizardState("error"); } } catch { setWizardState("error"); } })();
      setTimeout(() => setWizardState("quote-received"), 3000);
    } catch (e: any) {
      toast.error(`Network error: ${e?.message ?? String(e)}`);
      setWizardState("filling");
    }
  };

  const reset = () => {
    setActiveStep(0);
    setCompletedSteps(new Set());
    setWizardState("filling");
    setFormValues({});
  };

  return (
    <section className="px-4 lg:px-6 py-8">
      <div className="max-w-[1400px] mx-auto">
        <SectionHeading
          instant
          kicker="§6 · Portal #1 — Buyer Workflow (Phase 1 — Trade Initiation)"
          title="Buyer Workflow — 13-Section Trade Request Wizard"
          subtitle="A structured, machine-readable, regulation-aware execution graph. Every section is mandatory. Governor pre-screens G1U1–G1U8 on submit."
        />

        <div className="mt-4 mb-6 flex flex-wrap items-center gap-3">
          <button
            onClick={() => setShowFullWorkflow(!showFullWorkflow)}
            className="flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white rounded-full transition-all hover:shadow-lg hover:shadow-blue-500/30"
            style={{ background: 'linear-gradient(135deg, #3b82f6, #8b5cf6)' }}
          >
            {showFullWorkflow ? <>Collapse Workflow</> : <><Zap className="w-3.5 h-3.5" /> Open Interactive Workflow</>}
          </button>
          {/* PORTAL-WIZARD — the Importer portal's individual onboarding wizard */}
          <Link
            href="/join?portal=trader-buyer"
            className="flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white rounded-full border border-blue-400/40 bg-blue-500/10 hover:bg-blue-500/25 transition-all"
          >
            <UserPlus className="w-3.5 h-3.5" /> Join as Importer
          </Link>
          <span className="text-[10px] text-slate-500">
            Walk through all 13 sections → submit → pre-screening → quote → contract → fee/lock → USTN → execution → settlement → closure.
          </span>
        </div>

        {!showFullWorkflow && (
          <div className="mt-6">
            <p className="text-[11px] text-slate-400 mb-3">
              The 13 sections of the buyer trade request (§6), each with form fields, AI assistance, and Governor gate:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2">
              {BUYER_WORKFLOW_STEPS.map((s, i) => {
                const Icon = s.icon;
                return (
                  <motion.div
                    key={s.id}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.03 }}
                    className="p-3 rounded-lg border border-[rgba(56,189,248,0.1)] bg-[rgba(15,23,42,0.5)]"
                  >
                    <div className="flex items-center gap-2 mb-1.5">
                      <div className="w-7 h-7 rounded-md bg-blue-500/15 flex items-center justify-center shrink-0">
                        <Icon className="w-3.5 h-3.5 text-blue-300" />
                      </div>
                      <span className="text-[9px] font-mono text-slate-500">§{s.number}</span>
                    </div>
                    <h4 className="text-[11px] font-semibold text-white leading-tight mb-1">{s.name}</h4>
                    <p className="text-[9px] text-slate-500 mb-1">{s.specRef}</p>
                    {s.governorGate && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-300 font-mono">
                        {s.governorGate}
                      </span>
                    )}
                  </motion.div>
                );
              })}
            </div>
          </div>
        )}

        <AnimatePresence mode="wait">
          {showFullWorkflow && (
            <motion.div
              key="workflow"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.4 }}
              className="overflow-hidden"
            >
              {/* Progress bar */}
              <div className="mb-4 flex items-center gap-3">
                <div className="flex-1 h-2 rounded-full bg-slate-800 overflow-hidden">
                  <motion.div
                    className="h-full rounded-full bg-gradient-to-r from-blue-500 to-purple-500"
                    initial={{ width: 0 }}
                    animate={{ width: `${progress}%` }}
                    transition={{ duration: 0.5 }}
                  />
                </div>
                <span className="text-[10px] font-mono text-slate-400">{completedSteps.size}/{BUYER_WORKFLOW_STEPS.length} · {progress}%</span>
              </div>

              <AnimatePresence>
                {/* WIZARD — filling state */}
                {wizardState === "filling" && (
                  <motion.div
                    key="wizard"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                  >
                    <WizardStepView
                      activeStep={activeStep}
                      setActiveStep={setActiveStep}
                      completedSteps={completedSteps}
                      currentStep={currentStep}
                      formValues={formValues}
                      setFormValues={setFormValues}
                      handleNext={handleNext}
                      handlePrev={handlePrev}
                      handleSubmit={handleSubmit}
                    />
                  </motion.div>
                )}

                {/* SUBMITTING — spinner */}
                {wizardState === "submitting" && (
                  <motion.div
                    key="submitting"
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    className="p-12 text-center"
                  >
                    <Loader2 className="w-10 h-10 text-blue-400 animate-spin mx-auto mb-4" />
                    <h3 className="text-sm font-semibold text-white mb-1">Submitting trade request…</h3>
                    <p className="text-[10px] text-slate-400">Sealing 13-section structured form with QES stamp…</p>
                  </motion.div>
                )}

                {/* PRE-SCREENING — G1U1–G1U8 */}
                {wizardState === "prescreening" && (
                  <motion.div
                    key="prescreening"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="p-5 rounded-xl border border-emerald-500/25 bg-slate-950/10"
                  >
                    <h3 className="text-sm font-semibold text-emerald-200 mb-3 flex items-center gap-2">
                      <Shield className="w-4 h-4" />
                      Governor Pre-Screening — G1U1–G1U8
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                      {PRESREENING_GATES.map((g, i) => (
                        <motion.div
                          key={g.gate}
                          initial={{ opacity: 0, scale: 0.9 }}
                          animate={{ opacity: 1, scale: 1 }}
                          transition={{ delay: i * 0.15 }}
                          className="p-2.5 rounded-lg bg-emerald-500/5 border border-emerald-500/15"
                        >
                          <div className="flex items-center gap-1.5 mb-1">
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                            <span className="text-[10px] font-mono font-bold text-emerald-300">{g.gate}</span>
                          </div>
                          <p className="text-[10px] text-white font-medium mb-0.5">{g.name}</p>
                          <p className="text-[9px] text-slate-400 leading-relaxed">{g.description}</p>
                        </motion.div>
                      ))}
                    </div>
                  </motion.div>
                )}

                {/* SUBMITTED — request reference + downstream phases */}
                {(wizardState === "submitted" || wizardState === "quote-received") && (
                  <motion.div
                    key="submitted"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="space-y-4"
                  >
                    {/* Success banner */}
                    <div className="p-4 rounded-xl border border-emerald-500/25 bg-gradient-to-r from-slate-950/20 to-[rgba(2,6,23,0.6)] flex items-center gap-3 flex-wrap">
                      <div className="w-9 h-9 rounded-full bg-emerald-500/20 flex items-center justify-center">
                        <Check className="w-5 h-5 text-emerald-300" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h3 className="text-sm font-semibold text-white">Trade Request Submitted — Pre-Screening Passed</h3>
                        <p className="text-[10px] text-slate-400 mt-0.5">All 8 Governor gates (G1U1–G1U8) passed. Seller notified via Smart Inbox (priority 75).</p>
                      </div>
                      <div className="text-right">
                        <p className="text-[10px] text-slate-500 uppercase tracking-wider">Request Reference</p>
                        <p className="text-[11px] font-mono text-blue-300">SGTX-EG-26-NH3T-0042-RQ</p>
                      </div>
                    </div>

                    {/* Quote received */}
                    {wizardState === "quote-received" && <QuoteReceivedCard />}

                    {/* Downstream phases tracker */}
                    <DownstreamPhasesTracker />

                    {/* Fee breakdown */}
                    <FeeBreakdownCard />

                    {/* Closure conditions */}
                    <ClosureConditionsCard />

                    {/* Reset */}
                    <div className="flex items-center justify-center pt-2">
                      <button
                        onClick={reset}
                        className="flex items-center gap-2 px-4 py-2 text-[11px] font-medium text-slate-300 rounded-full border border-[rgba(56,189,248,0.15)] bg-[rgba(255,255,255,0.03)] hover:bg-[rgba(255,255,255,0.06)] transition-colors"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Start New Trade Request
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// WIZARD STEP VIEW — step navigator + form fields
// ═══════════════════════════════════════════════════════════════════════════════
function WizardStepView({
  activeStep, setActiveStep, completedSteps, currentStep, formValues, setFormValues,
  handleNext, handlePrev, handleSubmit,
}: any) {
  const isLast = activeStep === BUYER_WORKFLOW_STEPS.length - 1;

  return (
    <div className="rounded-2xl border border-[rgba(56,189,248,0.2)] bg-[rgba(2,6,23,0.9)] backdrop-blur-xl overflow-hidden shadow-2xl">
      <div className="flex">
        {/* Step navigator (left) */}
        <aside className="hidden md:flex flex-col w-48 lg:w-56 border-r border-[rgba(56,189,248,0.12)] bg-[rgba(2,6,23,0.6)] p-2 gap-0.5 max-h-[700px] overflow-y-auto">
          <p className="text-[10px] text-slate-500 uppercase tracking-wider px-2 py-1.5 font-semibold">13 Sections</p>
          {BUYER_WORKFLOW_STEPS.map((s, i) => {
            const Icon = s.icon;
            const isActive = i === activeStep;
            const isComplete = completedSteps.has(i);
            return (
              <button
                key={s.id}
                onClick={() => setActiveStep(i)}
                className={`flex items-center gap-2 px-2.5 py-1.5 text-[11px] rounded-lg transition-all text-left border ${
                  isActive
                    ? "bg-blue-500/15 text-blue-200 border-blue-400/30"
                    : "text-slate-300 hover:bg-[rgba(59,130,246,0.06)] hover:text-white border-transparent"
                }`}
              >
                <div className={`w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-bold shrink-0 ${
                  isComplete ? "bg-emerald-500/20 text-emerald-300" : isActive ? "bg-blue-500/20 text-blue-300" : "bg-slate-700/50 text-slate-500"
                }`}>
                  {isComplete ? <Check className="w-3 h-3" /> : s.number}
                </div>
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="flex-1 truncate text-[10px]">{s.name}</span>
              </button>
            );
          })}
          <div className="mt-auto p-2 rounded-lg bg-[rgba(15,23,42,0.6)] border border-[rgba(56,189,248,0.1)] flex items-center gap-1.5">
            <Database className="w-3 h-3 text-emerald-400 animate-pulse" />
            <span className="text-[9px] text-slate-300">Auto-saved 2s ago</span>
          </div>
        </aside>

        {/* Main content */}
        <div className="flex-1 p-4 lg:p-5">
          {/* Step header */}
          <div className="flex items-start gap-3 mb-4 pb-4 border-b border-[rgba(56,189,248,0.08)]">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500/20 to-purple-500/20 flex items-center justify-center shrink-0">
              <currentStep.icon className="w-5 h-5 text-blue-300" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1 flex-wrap">
                <span className="text-[9px] font-mono text-slate-500">Step {currentStep.number} of 13 · {currentStep.specRef}</span>
                {currentStep.governorGate && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-300 font-mono">
                    {currentStep.governorGate}
                  </span>
                )}
              </div>
              <h3 className="text-sm font-bold text-white">{currentStep.name}</h3>
              <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">{currentStep.purpose}</p>
            </div>
          </div>

          {/* AI Suggestion */}
          {currentStep.aiSuggestion && (
            <div className="p-3 rounded-lg border border-purple-500/20 bg-purple-950/15 mb-4 flex items-start gap-2">
              <div className="w-6 h-6 rounded-md bg-purple-500/20 flex items-center justify-center shrink-0">
                <span className="text-[9px] font-bold text-purple-300">AI</span>
              </div>
              <div className="flex-1">
                <p className="text-[9px] text-purple-300 uppercase tracking-wider font-semibold mb-0.5">A1/A2 Suggestion</p>
                <p className="text-[10px] text-slate-300 leading-relaxed">{currentStep.aiSuggestion}</p>
              </div>
            </div>
          )}

          {/* Form fields */}
          <div className="space-y-3">
            {currentStep.fields.map((field: any) => (
              <FormField
                key={field.key}
                field={field}
                value={formValues[`${activeStep}-${field.key}`] || field.defaultValue || ""}
                onChange={(v: string) => setFormValues((prev: any) => ({ ...prev, [`${activeStep}-${field.key}`]: v }))}
              />
            ))}
          </div>

          {/* Navigation */}
          <div className="flex items-center justify-between mt-5 pt-4 border-t border-[rgba(56,189,248,0.08)]">
            <button
              onClick={handlePrev}
              disabled={activeStep === 0}
              className="flex items-center gap-1 px-3 py-1.5 text-[11px] font-medium text-slate-300 rounded-lg border border-[rgba(56,189,248,0.1)] bg-[rgba(15,23,42,0.5)] hover:bg-[rgba(30,41,59,0.6)] transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Previous
            </button>

            {/* Step dots */}
            <div className="flex items-center gap-1">
              {BUYER_WORKFLOW_STEPS.map((_, i) => (
                <button
                  key={i}
                  onClick={() => setActiveStep(i)}
                  className={`w-1.5 h-1.5 rounded-full transition-all ${
                    i === activeStep ? "bg-blue-400 w-4" :
                    completedSteps.has(i) ? "bg-emerald-400" : "bg-slate-700"
                  }`}
                  aria-label={`Go to step ${i + 1}`}
                />
              ))}
            </div>

            {isLast ? (
              <button
                onClick={handleSubmit}
                className="flex items-center gap-1.5 px-4 py-1.5 text-[11px] font-bold text-white rounded-lg bg-gradient-to-r from-blue-500 to-purple-500 hover:shadow-lg hover:shadow-blue-500/30 transition-all"
              >
                <Shield className="w-3.5 h-3.5" /> Submit — Run G1U1–G1U8
              </button>
            ) : (
              <button
                onClick={handleNext}
                className="flex items-center gap-1.5 px-4 py-1.5 text-[11px] font-semibold text-white rounded-lg bg-gradient-to-r from-blue-500 to-purple-500 hover:shadow-lg hover:shadow-blue-500/30 transition-all"
              >
                Next <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// FORM FIELD — renders text, select, radio, textarea, toggle, smart input
// ═══════════════════════════════════════════════════════════════════════════════
function FormField({ field, value, onChange }: { field: any; value: string; onChange: (v: string) => void }) {
  const label = (
    <label className="text-[10px] text-slate-300 font-medium mb-1 flex items-center gap-1.5">
      {field.label}
      {field.required && <span className="text-red-400">*</span>}
      {field.aiAssist && (
        <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-500/10 text-purple-300 font-mono">
          {field.aiAssist}
        </span>
      )}
    </label>
  );

  if (field.type === "select") {
    return (
      <div>
        {label}
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full px-3 py-1.5 text-[11px] text-slate-200 bg-[rgba(15,23,42,0.6)] border border-[rgba(56,189,248,0.15)] rounded-lg focus:outline-none focus:border-blue-400/40"
        >
          {field.options?.map((o: string) => (
            <option key={o} value={o} className="bg-slate-900">{o}</option>
          ))}
        </select>
      </div>
    );
  }

  if (field.type === "radio") {
    return (
      <div>
        {label}
        <div className="flex flex-wrap gap-1.5">
          {field.options?.map((o: string) => (
            <button
              key={o}
              onClick={() => onChange(o)}
              className={`px-2.5 py-1 text-[10px] font-medium rounded-full border transition-all ${
                value === o
                  ? "bg-blue-500/20 border-blue-400/40 text-blue-200"
                  : "bg-[rgba(15,23,42,0.5)] border-[rgba(56,189,248,0.1)] text-slate-400 hover:text-slate-200"
              }`}
            >
              {o}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (field.type === "textarea") {
    return (
      <div>
        {label}
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          rows={3}
          placeholder={field.placeholder}
          className="w-full px-3 py-2 text-[11px] text-slate-200 bg-[rgba(15,23,42,0.6)] border border-[rgba(56,189,248,0.15)] rounded-lg focus:outline-none focus:border-blue-400/40 resize-y"
        />
      </div>
    );
  }

  if (field.type === "toggle") {
    const current = value || field.options?.[0];
    return (
      <div>
        {label}
        <div className="flex flex-wrap gap-1.5">
          {field.options?.map((o: string) => (
            <button
              key={o}
              onClick={() => onChange(o)}
              className={`px-2.5 py-1 text-[10px] font-medium rounded-full border transition-all ${
                current === o
                  ? "bg-emerald-500/20 border-emerald-400/40 text-emerald-200"
                  : "bg-[rgba(15,23,42,0.5)] border-[rgba(56,189,248,0.1)] text-slate-400 hover:text-slate-200"
              }`}
            >
              {o}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (field.type === "smart") {
    return (
      <div>
        {label}
        <div className="relative">
          <input
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={field.placeholder}
            className="w-full px-3 py-1.5 pr-8 text-[11px] text-slate-200 bg-[rgba(15,23,42,0.6)] border border-purple-500/25 rounded-lg focus:outline-none focus:border-purple-400/50"
          />
          <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[9px] font-bold text-purple-300">AI</span>
        </div>
      </div>
    );
  }

  // text / number
  return (
    <div>
      {label}
      <input
        type={field.type === "number" ? "number" : "text"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={field.placeholder}
        className="w-full px-3 py-1.5 text-[11px] text-slate-200 bg-[rgba(15,23,42,0.6)] border border-[rgba(56,189,248,0.15)] rounded-lg focus:outline-none focus:border-blue-400/40"
      />
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// QUOTE RECEIVED CARD (seller responds — §8)
// Wired: Accept button calls POST /api/sgtx/quote/accept with the live seeded
// Trade USTN `MC-20261019-001:UNLOCKED` (demo buyer SGTX-EG-TRD-002140-B2C1).
// Counter (BUYER-F-2): inline form (price, incoterm, reason) → POST
//   /api/sgtx/quote/counter; status banner mirrors Accept. Decline left as
//   documented follow-up (no /decline endpoint exists).
// Sign Contract (BUYER-F-5): opens ContractSignModal (see below) which POSTs
//   /api/sgtx/contract/sign with QES signatureType.
// ═══════════════════════════════════════════════════════════════════════════════
function QuoteReceivedCard() {
  // AUDIT-BUYER: live-wired Accept → /api/sgtx/quote/accept (Q5).
  // The seeded trade `MC-20261019-001:UNLOCKED` exists in DB and was verified
  // reachable via curl with the buyer JWT (HTTP 200). The buyer tenant is
  // SGTX-EG-TRD-002140-B2C1 (Rotterdam Fruits BV, NL).
  const [phase, setPhase] = useState<"idle" | "loading" | "ok" | "err">("idle");
  const [resultMsg, setResultMsg] = useState<string>("");

  // BUYER-F-2 — Counter inline form state
  const [showCounter, setShowCounter] = useState(false);
  const [counterPrice, setCounterPrice] = useState("4.10");
  const [counterIncoterm, setCounterIncoterm] = useState("CIF");
  const [counterReason, setCounterReason] = useState(
    "Requesting CIF instead of CFR; buyer-side marine insurance arranged via Misr Insurance.",
  );
  const [counterPhase, setCounterPhase] = useState<"idle" | "loading" | "ok" | "err">("idle");
  const [counterMsg, setCounterMsg] = useState<string>("");

  // BUYER-F-5 — Contract signing modal trigger
  const [showSignModal, setShowSignModal] = useState(false);

  const handleAccept = async () => {
    setPhase("loading");
    try {
      const session = await ensureSession("trader-buyer");
      if (!session.ok) {
        setPhase("err");
        setResultMsg(`Authentication required: ${session.reason ?? "no session"}`);
        return;
      }
      const res = await fetchWithAuth("/api/sgtx/quote/accept", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ustn: DEMO_SEEDED_USTN,
          actorGtid: DEMO_BUYER_GTID,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setPhase("ok");
        setResultMsg(`Quote accepted (HTTP ${res.status}). Trade status now: QUOTE_ACCEPTED.`);
      } else {
        setPhase("err");
        setResultMsg(`HTTP ${res.status}: ${data?.error ?? "unknown error"}`);
      }
    } catch (e: any) {
      setPhase("err");
      setResultMsg(`Network: ${e?.message ?? String(e)}`);
    }
  };

  // BUYER-F-2 — Counter sends a counter-offer to the seller.
  const handleCounter = async () => {
    setCounterPhase("loading");
    try {
      const price = parseFloat(counterPrice);
      if (Number.isNaN(price) || price <= 0) {
        toast.error("Counter price must be a positive number");
        setCounterPhase("err");
        setCounterMsg("Invalid price");
        return;
      }
      if (counterReason.trim().length < 20) {
        toast.error("Reason must be ≥20 characters (route validation)");
        setCounterPhase("err");
        setCounterMsg("Reason <20 chars");
        return;
      }
      const session = await ensureSession("trader-buyer");
      if (!session.ok) {
        setCounterPhase("err");
        setCounterMsg(`Auth required: ${session.reason ?? "no session"}`);
        return;
      }
      const res = await fetchWithAuth("/api/sgtx/quote/counter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ustn: DEMO_SEEDED_USTN,
          actorGtid: DEMO_BUYER_GTID,
          proposerGtid: DEMO_BUYER_GTID,
          price,
          terms: { incoterm: counterIncoterm, deliveryPort: "ITGOA" },
          reason: counterReason,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setCounterPhase("ok");
        setCounterMsg(`Counter sent — status ${data?.status || "COUNTER_OFFERED"}, negId ${(data?.negotiationId || "").slice(0, 18)}…`);
        toast.success("Counter-offer sent to seller");
      } else {
        setCounterPhase("err");
        setCounterMsg(`HTTP ${res.status}: ${data?.error ?? "unknown"}`);
      }
    } catch (e: any) {
      setCounterPhase("err");
      setCounterMsg(`Network: ${e?.message ?? String(e)}`);
    }
  };

  return (
    <div className="p-4 rounded-xl border border-amber-500/25 bg-slate-950/10">
      <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
        <h3 className="text-sm font-semibold text-amber-200 flex items-center gap-2">
          <span className="w-1.5 h-1.5 bg-amber-400 rounded-full animate-pulse" />
          Quote Received from Seller (Sahara Exports)
          <span className="text-[9px] text-slate-500 font-normal ml-1">§8 · Phase 2</span>
        </h3>
        <div className="flex items-center gap-1.5">
          <button
            onClick={handleAccept}
            disabled={phase === "loading" || phase === "ok"}
            className="px-3 py-1 text-[10px] font-semibold text-white rounded-lg bg-emerald-500/20 border border-emerald-400/30 text-emerald-200 hover:bg-emerald-500/30 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {phase === "loading" ? "Accepting…" : phase === "ok" ? "Accepted ✓" : "Accept"}
          </button>
          <button
            onClick={() => setShowCounter(!showCounter)}
            disabled={counterPhase === "ok"}
            className={`px-3 py-1 text-[10px] font-semibold text-white rounded-lg bg-amber-500/20 border border-amber-400/30 text-amber-200 hover:bg-amber-500/30 transition-all disabled:opacity-50 disabled:cursor-not-allowed ${showCounter ? "ring-2 ring-amber-300/50" : ""}`}
          >
            {counterPhase === "loading" ? "Countering…" : counterPhase === "ok" ? "Countered ✓" : "Counter"}
          </button>
          {/* BUYER-F-5 — Sign Contract opens the QES modal */}
          <button
            onClick={() => setShowSignModal(true)}
            className="px-3 py-1 text-[10px] font-semibold text-white rounded-lg bg-purple-500/20 border border-purple-400/30 text-purple-200 hover:bg-purple-500/30 transition-all flex items-center gap-1"
          >
            <FileSignature className="w-3 h-3" /> Sign Contract
          </button>
          <button className="px-3 py-1 text-[10px] font-semibold text-white rounded-lg bg-rose-500/20 border border-rose-400/30 text-rose-200 hover:bg-rose-500/30 transition-all">Decline</button>
        </div>
      </div>
      <p className="text-[10px] text-slate-400 mb-3">Seller locked EXW price at $4.20/kg (within anonymised historical range). Fee breakdown attached. 1 field differs (Incoterm: CFR vs CIF) — Clause Forge can draft a side-by-side comparison.</p>

      {/* Live Accept result (AUDIT-BUYER Q5) */}
      {phase !== "idle" && (
        <div className={`mb-3 p-2 rounded-lg text-[10px] border ${
          phase === "ok" ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-200" :
          phase === "err" ? "bg-rose-500/10 border-rose-500/30 text-rose-200" :
          "bg-blue-500/10 border-blue-500/30 text-blue-200"
        }`}>
          <span className="font-mono">POST /api/sgtx/quote/accept →</span> {resultMsg || "Calling…"}
        </div>
      )}

      {/* BUYER-F-2 — Counter inline form */}
      {showCounter && (
        <div className="mb-3 p-3 rounded-lg border border-amber-500/20 bg-slate-950/15 space-y-2">
          <p className="text-[10px] text-amber-300 font-semibold">Counter-Offer Form</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <label className="text-[9px] text-slate-400 uppercase tracking-wider">Counter Price ($/kg)</label>
              <input type="number" step="0.01" value={counterPrice} onChange={(e) => setCounterPrice(e.target.value)} className="w-full px-2 py-1 text-[11px] text-slate-200 bg-[rgba(15,23,42,0.6)] border border-amber-500/15 rounded-md focus:outline-none focus:border-amber-400/40" />
            </div>
            <div>
              <label className="text-[9px] text-slate-400 uppercase tracking-wider">Counter Incoterm</label>
              <select value={counterIncoterm} onChange={(e) => setCounterIncoterm(e.target.value)} className="w-full px-2 py-1 text-[11px] text-slate-200 bg-[rgba(15,23,42,0.6)] border border-amber-500/15 rounded-md focus:outline-none focus:border-amber-400/40">
                {["EXW", "FCA", "FOB", "CFR", "CIF", "DAP", "DDP"].map((o) => <option key={o} value={o} className="bg-slate-900">{o}</option>)}
              </select>
            </div>
            <div>
              <label className="text-[9px] text-slate-400 uppercase tracking-wider">Reason (≥20 chars)</label>
              <input type="text" value={counterReason} onChange={(e) => setCounterReason(e.target.value)} className="w-full px-2 py-1 text-[11px] text-slate-200 bg-[rgba(15,23,42,0.6)] border border-amber-500/15 rounded-md focus:outline-none focus:border-amber-400/40" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={handleCounter} disabled={counterPhase === "loading" || counterPhase === "ok"} className="flex items-center gap-1 px-3 py-1 text-[10px] font-bold text-white rounded-md bg-gradient-to-r from-amber-500 to-orange-500 hover:shadow-lg hover:shadow-amber-500/30 disabled:opacity-50 disabled:cursor-not-allowed">
              {counterPhase === "loading" ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
              {counterPhase === "loading" ? "Countering…" : "Send Counter"}
            </button>
            <button onClick={() => setShowCounter(false)} className="px-2 py-1 text-[10px] text-slate-400 hover:text-white rounded-md">Cancel</button>
          </div>
          {counterPhase !== "idle" && (
            <div className={`p-2 rounded-lg text-[10px] border ${
              counterPhase === "ok" ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-200" :
              counterPhase === "err" ? "bg-rose-500/10 border-rose-500/30 text-rose-200" :
              "bg-blue-500/10 border-blue-500/30 text-blue-200"
            }`}>
              <span className="font-mono">POST /api/sgtx/quote/counter →</span> {counterMsg}
            </div>
          )}
        </div>
      )}

      {/* Quote comparison table */}
      <div className="overflow-x-auto max-h-64 overflow-y-auto rounded-lg border border-[rgba(56,189,248,0.1)]">
        <table className="w-full text-[10px]">
          <thead className="sticky top-0 bg-[rgba(2,6,23,0.95)]">
            <tr className="text-left text-slate-400">
              <th className="px-3 py-1.5 font-medium">Field</th>
              <th className="px-3 py-1.5 font-medium">Seller Quote</th>
              <th className="px-3 py-1.5 font-medium">Your Request</th>
              <th className="px-3 py-1.5 font-medium">Match</th>
            </tr>
          </thead>
          <tbody>
            {QUOTE_COMPARISON.map((q) => (
              <tr key={q.label} className="border-t border-[rgba(56,189,248,0.06)]">
                <td className="px-3 py-1.5 text-slate-300">{q.label}</td>
                <td className="px-3 py-1.5 text-white font-medium">{q.sellerValue}</td>
                <td className="px-3 py-1.5 text-slate-400">{q.buyerRequest}</td>
                <td className="px-3 py-1.5">
                  {q.match === "match" ? (
                    <span className="text-emerald-400 text-[9px] font-bold">✓ MATCH</span>
                  ) : q.match === "differs" ? (
                    <span className="text-amber-400 text-[9px] font-bold">⚠ DIFFERS</span>
                  ) : (
                    <span className="text-slate-500 text-[9px]">—</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* BUYER-F-5 — Contract signing modal */}
      {showSignModal && (
        <ContractSignModal
          ustn={DEMO_SEEDED_USTN}
          signerGtid={DEMO_BUYER_GTID}
          signerRole="BUYER"
          onClose={() => setShowSignModal(false)}
        />
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// DOWNSTREAM PHASES TRACKER
// ═══════════════════════════════════════════════════════════════════════════════
function DownstreamPhasesTracker() {
  return (
    <div className="p-4 rounded-xl border border-[rgba(56,189,248,0.12)] bg-[rgba(15,23,42,0.6)]">
      <h3 className="text-sm font-semibold text-white mb-3 flex items-center gap-2">
        Downstream Phase Progression
        <span className="text-[9px] text-slate-500 font-normal">§6 → §7 → §9 → §9.27 → §12 → §13 → §14</span>
      </h3>
      <div className="space-y-2">
        {DOWNSTREAM_PHASES.map((p, i) => {
          const Icon = p.icon;
          const statusColor = p.status === "complete" ? "text-emerald-300 bg-emerald-500/10 border-emerald-500/20"
            : p.status === "active" ? "text-blue-300 bg-blue-500/10 border-blue-500/30"
            : p.status === "blocked" ? "text-rose-300 bg-rose-500/10 border-rose-500/20"
            : "text-slate-400 bg-slate-500/5 border-slate-500/15";
          return (
            <div key={p.phase} className="flex items-stretch gap-2">
              <div className="flex flex-col items-center">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center border ${statusColor}`}>
                  <Icon className="w-4 h-4" />
                </div>
                {i < DOWNSTREAM_PHASES.length - 1 && (
                  <div className={`w-px flex-1 my-0.5 ${p.status === "complete" ? "bg-emerald-500/30" : "bg-slate-700/50"}`} />
                )}
              </div>
              <div className="flex-1 p-2.5 rounded-lg border border-[rgba(56,189,248,0.08)] bg-[rgba(2,6,23,0.4)] mb-2">
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  <span className="text-[10px] font-mono font-bold text-slate-300">{p.phase}</span>
                  <span className="text-[11px] font-semibold text-white">{p.name}</span>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold capitalize ${statusColor} border`}>{p.status}</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-300 font-mono ml-auto">{p.governorGate}</span>
                </div>
                <p className="text-[10px] text-slate-400 leading-relaxed">{p.description}</p>
                <p className="text-[10px] text-slate-500 mt-0.5">{p.specRef}</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// FEE BREAKDOWN CARD (§9.27 — Dynamic Fee Engine)
// ═══════════════════════════════════════════════════════════════════════════════
function FeeBreakdownCard() {
  const f = FEE_BREAKDOWN;
  return (
    <div className="p-4 rounded-xl border border-emerald-500/20 bg-gradient-to-br from-slate-950/15 to-[rgba(2,6,23,0.6)]">
      <h3 className="text-sm font-semibold text-white mb-3 flex items-center gap-2">
        <Lock className="w-4 h-4 text-emerald-300" />
        Fee & Lock — Dynamic Fee Engine
        <span className="text-[9px] text-slate-500 font-normal ml-1">§9.27 · G4</span>
      </h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[10px]">
        <FeeRow label="Canonical Fee Basis" value={f.canonicalFeeBasis} />
        <FeeRow label="EXW Value" value={f.exwValue} />
        <FeeRow label="Mandatory Logistics" value={f.mandatoryLogistics} />
        <FeeRow label="Effective Rate" value={f.effectiveRate} highlight />
        <FeeRow label="SGTX Trade Fee" value={f.tradeFee} highlight />
        <FeeRow label="Institutional Pricing" value={f.institutionalPricing} />
      </div>
      <div className="mt-3 pt-2 border-t border-emerald-500/10 flex items-center justify-between flex-wrap gap-2">
        <p className="text-[10px] text-emerald-300 font-semibold">✓ {f.feeBounds}</p>
        <p className="text-[9px] font-mono text-slate-400">{f.feelockInstruction}</p>
      </div>
    </div>
  );
}

function FeeRow({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className="flex items-center justify-between p-2 rounded-lg bg-[rgba(255,255,255,0.02)] border border-[rgba(56,189,248,0.06)]">
      <span className="text-slate-400">{label}</span>
      <span className={`font-mono ${highlight ? "text-emerald-300 font-bold" : "text-slate-200"}`}>{value}</span>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// CLOSURE CONDITIONS CARD (§5.10 — Earned Closure)
// ═══════════════════════════════════════════════════════════════════════════════
function ClosureConditionsCard() {
  return (
    <div className="p-4 rounded-xl border border-[rgba(56,189,248,0.12)] bg-[rgba(15,23,42,0.6)]">
      <h3 className="text-sm font-semibold text-white mb-3 flex items-center gap-2">
        Closure Conditions (Earned Closure)
        <span className="text-[9px] text-slate-500 font-normal ml-1">§5.10 · G7 — all 7 must be true</span>
      </h3>
      <div className="space-y-1.5">
        {CLOSURE_CONDITIONS.map((c, i) => (
          <div key={i} className="flex items-center gap-2 p-2 rounded-lg bg-[rgba(255,255,255,0.02)] border border-[rgba(56,189,248,0.06)]">
            <div className="w-4 h-4 rounded-full border-2 border-slate-600 flex items-center justify-center shrink-0" />
            <span className="text-[10px] text-slate-300 flex-1">{c.name}</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-700/50 text-slate-400 font-mono">PENDING</span>
          </div>
        ))}
      </div>
      <p className="text-[9px] text-slate-500 italic mt-2 pt-2 border-t border-[rgba(56,189,248,0.06)]">
        Closure is earned — never forced. All 7 conditions must evaluate true. The 26-category evidence package is sealed and can be extended but never modified.
      </p>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// CONTRACT SIGNING MODAL (BUYER-F-5 — §9.2 QES)
// Opens from QuoteReceivedCard's "Sign Contract" button. Shows the contract
// summary (USTN, parties, amount, incoterm) and a single "Sign with QES"
// button that POSTs /api/sgtx/contract/sign with signatureType:"QES".
// Route returns 409 unless trade.status == QUOTE_ACCEPTED — surface gracefully.
// ═══════════════════════════════════════════════════════════════════════════════
function ContractSignModal({
  ustn,
  signerGtid,
  signerRole,
  onClose,
}: {
  ustn: string;
  signerGtid: string;
  signerRole: "BUYER" | "SELLER";
  onClose: () => void;
}) {
  const [phase, setPhase] = useState<"idle" | "loading" | "ok" | "err">("idle");
  const [msg, setMsg] = useState("");

  const handleSign = async () => {
    setPhase("loading");
    try {
      // CSRF-FIX: fetchWithAuth sources Bearer + X-CSRF-Token from the live
      // session JWT (the old hardcoded fallback always 403'd on the CSRF wall).
      const res = await fetchWithAuth("/api/sgtx/contract/sign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ustn,
          signerGtid,
          signerRole,
          signatureType: "QES",
          actorGtid: signerGtid,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.signed) {
        setPhase("ok");
        setMsg(`Signed ✓ · ${data.signatureType} · legalEffect=${data.legalEffect} · docHash=${(data.documentHash || "").slice(0, 16)}…`);
        toast.success("Contract signed (QES)");
      } else {
        setPhase("err");
        setMsg(`HTTP ${res.status}: ${data?.error ?? "unknown error"}`);
      }
    } catch (e: any) {
      setPhase("err");
      setMsg(`Network: ${e?.message ?? String(e)}`);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.96 }}
        className="w-full max-w-lg rounded-2xl border border-purple-500/30 bg-[rgba(2,6,23,0.95)] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between p-4 border-b border-purple-500/20 bg-purple-950/15">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <FileSignature className="w-4 h-4 text-purple-300" /> Sign Contract (QES)
          </h3>
          <button onClick={onClose} className="p-1 text-slate-400 hover:text-white rounded-md hover:bg-purple-500/10">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4 space-y-3">
          <p className="text-[10px] text-slate-400 leading-relaxed">
            Qualified Electronic Signature (Egypt Trust / PENDING_TSP_INTEGRATION). Signing the contract is irreversible — the document hash is bound to the trade's immutable contract content. Trade status must be QUOTE_ACCEPTED to sign.
          </p>
          <div className="grid grid-cols-2 gap-2 text-[10px]">
            <div className="p-2 rounded-lg bg-[rgba(255,255,255,0.02)] border border-purple-500/10">
              <p className="text-slate-500 uppercase tracking-wider text-[9px]">USTN</p>
              <p className="font-mono text-purple-200">{ustn}</p>
            </div>
            <div className="p-2 rounded-lg bg-[rgba(255,255,255,0.02)] border border-purple-500/10">
              <p className="text-slate-500 uppercase tracking-wider text-[9px]">Signer GTID</p>
              <p className="font-mono text-purple-200">{signerGtid}</p>
            </div>
            <div className="p-2 rounded-lg bg-[rgba(255,255,255,0.02)] border border-purple-500/10">
              <p className="text-slate-500 uppercase tracking-wider text-[9px]">Role</p>
              <p className="font-mono text-purple-200">{signerRole}</p>
            </div>
            <div className="p-2 rounded-lg bg-[rgba(255,255,255,0.02)] border border-purple-500/10">
              <p className="text-slate-500 uppercase tracking-wider text-[9px]">Incoterm</p>
              <p className="font-mono text-purple-200">CFR · $4.20/kg · 20,000 kg</p>
            </div>
            <div className="col-span-2 p-2 rounded-lg bg-[rgba(255,255,255,0.02)] border border-purple-500/10">
              <p className="text-slate-500 uppercase tracking-wider text-[9px]">Counterparty</p>
              <p className="font-mono text-slate-200">SGTX-EG-TRD-002139-7F3A · Nile Fresh Exports LLC (EG)</p>
            </div>
          </div>

          {phase !== "idle" && (
            <div className={`p-2 rounded-lg text-[10px] border ${
              phase === "ok" ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-200" :
              phase === "err" ? "bg-rose-500/10 border-rose-500/30 text-rose-200" :
              "bg-blue-500/10 border-blue-500/30 text-blue-200"
            }`}>
              <span className="font-mono">POST /api/sgtx/contract/sign →</span> {msg || "Calling…"}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-purple-500/10">
            <p className="text-[9px] text-slate-500">§9.2 · QES Layer · G3 Governor gate</p>
            <button
              onClick={handleSign}
              disabled={phase === "loading" || phase === "ok"}
              className="flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold text-white rounded-lg bg-gradient-to-r from-purple-500 to-fuchsia-500 hover:shadow-lg hover:shadow-purple-500/30 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {phase === "loading" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileSignature className="w-3.5 h-3.5" />}
              {phase === "loading" ? "Signing…" : phase === "ok" ? "Signed ✓" : "Sign with QES"}
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
