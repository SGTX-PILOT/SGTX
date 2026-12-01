// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — TPIF POC RUNNER (END-TO-END EXECUTION + EVIDENCE PERSISTENCE)
// ═══════════════════════════════════════════════════════════════════════════════
// Executes an OrchestrationPlan step by step. Every PROVIDER_POC operation is
// simulated through its POC adapter (faithful request/response + artifact);
// PLATFORM_NATIVE and SIMPLE_MODE_MANUAL steps are recorded as lifecycle
// events so the timeline shows the FULL 12-portal journey, not just provider
// calls.
//
// Evidence discipline: every run is persisted to TechProviderPocRun with the
// complete plan, timeline and artifact set — an auditor can replay exactly
// what the POC proved, and which artifacts were SIMULATED.
// ═══════════════════════════════════════════════════════════════════════════════

import { randomBytes } from "crypto";
import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";
import { ADAPTER_OPS, type AdapterCall, type PocArtifact, type AdapterCtx } from "./adapters";
import {
  getScenario,
  planOrchestration,
  type OrchestrationPlan,
  type PocScenario,
  type PlanInput,
} from "./orchestrator";

// ─── Types ───────────────────────────────────────────────────────────────────

export type TimelineEventKind =
  | "STEP_START"
  | "PROVIDER_CALL"
  | "STEP_COMPLETE"
  | "RUN_COMPLETE";

export interface TimelineEvent {
  seq: number;
  at: string;                     // ISO timestamp
  kind: TimelineEventKind;
  stepSeq?: number;
  gate?: string;
  stepTitle?: string;
  portal?: string;
  portalName?: string;
  jurisdiction?: { code: string; basis: string };
  executionMode?: string;
  providerKey?: string;
  providerName?: string;
  call?: AdapterCall;             // PROVIDER_CALL — full simulated envelope
  artifact?: PocArtifact;         // convenience: the artifact this call produced
  summary?: string;
}

export interface PocRunResult {
  runId: string;
  scenarioKey: string;
  title: string;
  input: PlanInput;
  plan: OrchestrationPlan;
  timeline: TimelineEvent[];
  artifacts: PocArtifact[];
  summary: {
    stepsTotal: number;
    providerSteps: number;
    nativeSteps: number;
    manualSteps: number;
    providersEngaged: string[];
    providerCalls: number;
    artifactsIssued: number;
    simulatedLatencyMs: number;   // sum of the reported latency classes
    durationMs: number;           // actual runner duration (fast — pacing is UI-side)
    portalsTouched: string[];
    outcome: "COMPLETED";
  };
}

// ─── Runner ──────────────────────────────────────────────────────────────────

export interface RunPocOptions {
  scenarioKey?: string;
  custom?: PlanInput;
}

export async function runPoc(opts: RunPocOptions): Promise<
  { ok: true; result: PocRunResult } | { ok: false; reason: string }
> {
  let scenario: PocScenario | undefined;
  let input: PlanInput;

  if (opts.scenarioKey) {
    scenario = getScenario(opts.scenarioKey);
    if (!scenario) return { ok: false, reason: `Unknown scenario: ${opts.scenarioKey}` };
    input = {
      origin: scenario.origin,
      destination: scenario.destination,
      mode: scenario.mode,
      financing: scenario.financing,
      commodity: scenario.commodity,
      viewerRole: scenario.viewerRole,
    };
  } else if (opts.custom) {
    input = {
      origin: (opts.custom.origin || "ES").toUpperCase(),
      destination: (opts.custom.destination || "EG").toUpperCase(),
      mode: opts.custom.mode ?? "SEA_FCL",
      financing: opts.custom.financing ?? false,
      commodity: opts.custom.commodity ?? "General cargo",
      viewerRole: opts.custom.viewerRole ?? "admin",
    };
  } else {
    return { ok: false, reason: "Provide scenarioKey or custom input." };
  }

  const started = Date.now();
  const runId = `POC-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${randomBytes(3).toString("hex").toUpperCase()}`;
  const plan = planOrchestration(input);

  const timeline: TimelineEvent[] = [];
  const artifacts: PocArtifact[] = [];
  const portalsTouched = new Set<string>();
  let providerCalls = 0;
  let simulatedLatencyMs = 0;
  let seq = 0;
  let providerSteps = 0;
  let nativeSteps = 0;
  let manualSteps = 0;

  const emit = (e: Omit<TimelineEvent, "seq" | "at">) => {
    timeline.push({ ...e, seq: ++seq, at: new Date().toISOString() });
  };

  const ctx: AdapterCtx = {
    runId,
    ustn: `USTN-POC-${randomBytes(4).toString("hex").toUpperCase()}`,
    commodity: input.commodity ?? "General cargo",
    origin: input.origin,
    destination: input.destination,
    mode: input.mode,
  };

  // Runtime arg registry: ops that need IDs produced by earlier ops (e.g. the
  // BDT document id produced by uploadBdt is needed by submitNafeza). The
  // adapters take positional args; the runner threads them by convention:
  // each op's response fields are matched to subsequent ops by key.
  const opOutputs = new Map<string, Record<string, unknown>>();

  for (const step of plan.steps) {
    portalsTouched.add(step.portal);
    emit({
      kind: "STEP_START",
      stepSeq: step.seq,
      gate: step.gate,
      stepTitle: step.title,
      portal: step.portal,
      portalName: step.portalName,
      jurisdiction: step.jurisdiction,
      executionMode: step.execution.mode,
      summary: `${step.title} — ${step.execution.mode === "PROVIDER_POC" ? step.execution.providerName : step.execution.mode === "PLATFORM_NATIVE" ? "SGTX engine" : "Manual (Simple Mode)"}`,
    });

    if (step.execution.mode === "PROVIDER_POC") providerSteps++;
    else if (step.execution.mode === "PLATFORM_NATIVE") nativeSteps++;
    else manualSteps++;

    for (const plannedOp of step.ops) {
      const handler = ADAPTER_OPS[plannedOp.op];
      if (!handler) {
        emit({
          kind: "PROVIDER_CALL",
          stepSeq: step.seq,
          gate: step.gate,
          providerKey: step.execution.providerKey,
          summary: `Op ${plannedOp.op} not simulated (registry-only provider) — skipped.`,
        });
        continue;
      }

      // Thread runtime args: prefer explicitly planned args; else reuse the
      // first ID-like output of the same provider's previous op.
      const args: unknown[] = (plannedOp.args as unknown[]) ?? [];
      if (args.length === 0) {
        const prior = opOutputs.get(plannedOp.op.split(".")[0]);
        if (prior) {
          const idField = Object.keys(prior).find((k) => /id$/i.test(k) && typeof prior[k] === "string");
          if (idField) args.push(prior[idField]);
        }
      }

      const res = handler(ctx, ...args);
      providerCalls++;
      simulatedLatencyMs += res.call.latencyMs;
      if (res.call.artifact) artifacts.push(res.call.artifact);
      opOutputs.set(plannedOp.op.split(".")[0], res.call.response);

      emit({
        kind: "PROVIDER_CALL",
        stepSeq: step.seq,
        gate: step.gate,
        stepTitle: step.title,
        portal: step.portal,
        portalName: step.portalName,
        providerKey: step.execution.providerKey,
        providerName: step.execution.providerName,
        call: res.call,
        artifact: res.call.artifact,
        summary: plannedOp.summary,
      });
    }

    emit({
      kind: "STEP_COMPLETE",
      stepSeq: step.seq,
      gate: step.gate,
      stepTitle: step.title,
      portal: step.portal,
      summary: `${step.title} complete.`,
    });
  }

  const outcome = "COMPLETED" as const;
  emit({
    kind: "RUN_COMPLETE",
    summary: `End-to-end POC completed — ${providerCalls} provider calls across ${plan.providersEngaged.length} providers, ${artifacts.length} artifacts issued (all SIMULATED).`,
  });

  const durationMs = Date.now() - started;

  const result: PocRunResult = {
    runId,
    scenarioKey: scenario?.key ?? "CUSTOM",
    title: scenario?.title ?? `Custom corridor ${input.origin} → ${input.destination} (${input.mode})`,
    input,
    plan,
    timeline,
    artifacts,
    summary: {
      stepsTotal: plan.steps.length,
      providerSteps,
      nativeSteps,
      manualSteps,
      providersEngaged: plan.providersEngaged,
      providerCalls,
      artifactsIssued: artifacts.length,
      simulatedLatencyMs,
      durationMs,
      portalsTouched: [...portalsTouched],
      outcome,
    },
  };

  // ── Persist evidence (best-effort — a DB hiccup never fails the POC) ──────
  try {
    await db.techProviderPocRun.create({
      data: {
        runId,
        scenarioKey: result.scenarioKey,
        title: result.title,
        mode: input.mode,
        originCountry: input.origin,
        destCountry: input.destination,
        viewerRole: input.viewerRole ?? null,
        status: outcome,
        plan: JSON.stringify(plan),
        timeline: JSON.stringify(timeline),
        artifacts: JSON.stringify(artifacts),
        summary: JSON.stringify(result.summary),
        durationMs,
        completedAt: new Date(),
      },
    }) as any;
  } catch (e: any) {
    logger.warn?.(`[tpif] POC run ${runId} not persisted: ${e?.message ?? e}`);
  }

  return { ok: true, result };
}

// ─── Recent runs (for the UI evidence panel) ─────────────────────────────────

export async function recentRuns(limit = 8) {
  try {
    const rows = await db.techProviderPocRun.findMany({
      orderBy: { startedAt: "desc" },
      take: Math.min(Math.max(limit, 1), 25),
    }) as any[];
    return rows.map((r) => ({
      runId: r.runId,
      scenarioKey: r.scenarioKey,
      title: r.title,
      mode: r.mode,
      origin: r.originCountry,
      destination: r.destCountry,
      status: r.status,
      durationMs: r.durationMs,
      startedAt: r.startedAt,
      providersEngaged: (() => {
        try { return [...new Set<string>((JSON.parse(r.timeline ?? "[]") as any[]).filter((e) => e.providerKey).map((e) => e.providerKey))]; }
        catch { return []; }
      })(),
      artifactsIssued: (() => {
        try { return (JSON.parse(r.artifacts ?? "[]") as any[]).length; }
        catch { return 0; }
      })(),
    }));
  } catch {
    return [];
  }
}
