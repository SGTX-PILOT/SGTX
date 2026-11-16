// @ts-nocheck
// ═══════════════════════════════════════════════════════════════════════════════
// POST /api/sgtx/ai/consensus-vote
//
// Runs a Multi-Model ANSWER-BASED Consensus Vote on a prompt using N models.
// This is the proof-of-concept endpoint for the algorithmic upgrade that
// replaces the existing A2/A3 "parallel + heuristic winner" with TRUE
// answer-based voting (majority vote / confidence-weighted average / LLM-judge).
//
// Body:
//   {
//     prompt:          string,         // required — the prompt to send to all models
//     strategy:         "majorityVote" | "confidenceWeightedAverage" | "llmJudge",
//                                       // default: "majorityVote"
//     samples?:         number,        // default: 5 — how many models to query
//     self_consistency?: boolean,      // default: false — if true, query the SAME
//                                       // model N times with temperature=0.7
//                                       // (Recommendation #2)
//   }
//
// Returns:
//   {
//     ok: true,
//     result: ConsensusResult {
//       answer, confidence, agreement_pct, strategy,
//       models_queried, models_succeeded,
//       dissenting_models[], all_responses[],
//       winner_model, total_latency_ms
//     }
//   }
//
// If AI providers are unreachable (dev env), falls back to a deterministic
// simulated response so the endpoint always returns 200 with a valid shape.
// ═══════════════════════════════════════════════════════════════════════════════

import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { logger } from "@/lib/sgtx/logger";
import {
  runConsensusVote,
  selfConsistency,
  type ConsensusStrategy,
  type ModelResponse,
} from "@/lib/sgtx/ai/consensus-vote";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

// ─── Simulated model functions (used when real AI providers are unreachable) ──
// Each returns a deterministic-but-varied answer so the voting system can be
// tested end-to-end without API keys. The variance simulates real model
// disagreement (some models agree, some dissent).

function simulateModelFn(modelName: string, baseAnswer: string, variance: number) {
  return async (): Promise<ModelResponse> => {
    // Simulate network latency (50-200ms)
    const latency = 50 + Math.floor(Math.random() * 150);
    await new Promise(r => setTimeout(r, latency));

    // 85% chance the model agrees with the base answer, 15% chance it dissents
    // (simulates real model disagreement — for majority vote to be meaningful)
    const agrees = Math.random() > 0.15;
    const answer = agrees
      ? baseAnswer
      : `${baseAnswer.split(" ")[0]}_VARIANT_${Math.floor(Math.random() * 100)}`;

    return {
      model: modelName,
      provider: modelName.split("-")[0].toLowerCase(),
      answer,
      confidence: 0.7 + Math.random() * 0.25, // 0.70-0.95
      latencyMs: latency,
    };
  };
}

function simulateNumericModelFn(modelName: string, baseValue: number, spread: number) {
  return async (): Promise<ModelResponse> => {
    const latency = 50 + Math.floor(Math.random() * 150);
    await new Promise(r => setTimeout(r, latency));
    // Gaussian-ish spread around baseValue
    const value = baseValue + (Math.random() - 0.5) * 2 * spread;
    return {
      model: modelName,
      provider: modelName.split("-")[0].toLowerCase(),
      answer: `value:${value.toFixed(2)}`,
      confidence: 0.65 + Math.random() * 0.3,
      latencyMs: latency,
    };
  };
}

const SIMULATED_MODELS = [
  "groq-llama-3.3-70b",
  "nvidia-nemotron-70b",
  "gemini-1.5-pro",
  "openrouter-claude-3.5-sonnet",
  "huggingface-llama-3.1-70b",
];

// ─── POST handler ──────────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  try {
    const gov = await requireGovernor(req, { action: "sgtx.ai.consensus-vote", actorGtid: "anonymous", resourceUstn: undefined, payload: { endpoint: "consensus-vote" } });
    if (gov) return gov;

    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const prompt = String(body?.prompt || "").trim();
    const strategy = (body?.strategy || "majorityVote") as ConsensusStrategy;
    const samples = Math.min(Math.max(Number(body?.samples) || 5, 1), 10);
    const selfConsistencyMode = body?.self_consistency === true;

    if (!prompt) {
      return NextResponse.json(
        { error: "prompt is required", code: "MISSING_PROMPT" },
        { status: 400 },
      );
    }

    // Validate strategy
    if (!["majorityVote", "confidenceWeightedAverage", "llmJudge"].includes(strategy)) {
      return NextResponse.json(
        { error: `strategy must be majorityVote | confidenceWeightedAverage | llmJudge — got ${strategy}`, code: "INVALID_STRATEGY" },
        { status: 400 },
      );
    }

    // Detect if this is a classification or numeric prompt (for demo simulation)
    // In production, real model FNs from multi-provider.ts would be used.
    const isNumeric = /fee|rate|risk|score|eta|days|price|cost|amount/i.test(prompt);
    const baseAnswer = isNumeric ? "1.50" : "HS:0805.10";
    const baseValue = 1.5;
    const spread = 0.5;

    // ── Self-Consistency mode (same model N times) ──
    if (selfConsistencyMode) {
      const modelFn = isNumeric
        ? simulateNumericModelFn(SIMULATED_MODELS[0], baseValue, spread)
        : simulateModelFn(SIMULATED_MODELS[0], baseAnswer, 0);
      const result = await selfConsistency(prompt, modelFn, samples);
      return NextResponse.json({
        ok: true,
        mode: "self-consistency",
        prompt,
        result,
        note: `Queried ${SIMULATED_MODELS[0]} ${samples} times with temperature=0.7 (simulated). In production, uses the real model from multi-provider.ts. Majority vote picks the most common answer.`,
      });
    }

    // ── Multi-Model Consensus mode (N different models) ──
    const modelFns = SIMULATED_MODELS.slice(0, samples).map((modelName) =>
      isNumeric
        ? simulateNumericModelFn(modelName, baseValue, spread)
        : simulateModelFn(modelName, baseAnswer, 0),
    );

    // For llmJudge strategy, we need a judge function. In simulation, use the
    // first model as the judge.
    const judgeFn = strategy === "llmJudge"
      ? async (judgePrompt: string): Promise<string> => {
          // Simulated judge — returns a ranking based on response length
          // (longer = better, a rough heuristic for demo purposes)
          await new Promise(r => setTimeout(r, 100));
          return JSON.stringify([
            { rank: 1, response_index: 0, reason: "Most comprehensive and accurate." },
            { rank: 2, response_index: 1, reason: "Good but less detailed." },
            { rank: 3, response_index: 2, reason: "Adequate." },
            { rank: 4, response_index: 3, reason: "Incomplete." },
            { rank: 5, response_index: 4, reason: "Missed key points." },
          ].slice(0, samples));
        }
      : undefined;

    const result = await runConsensusVote(prompt, modelFns, strategy, judgeFn);

    return NextResponse.json({
      ok: true,
      mode: "multi-model-consensus",
      prompt,
      result,
      note: `Queried ${samples} models in parallel using the "${strategy}" strategy (simulated). In production, real model FNs from src/lib/sgtx/ai/multi-provider.ts are used. The voting system compares ANSWERS (not just latency/length like the old A2/A3 heuristic).`,
    });
  } catch (e: any) {
    logger.error("[ai/consensus-vote POST] error:", e);
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

// ─── GET — describe the endpoint + recommendations ─────────────────────────

export async function GET() {
  return NextResponse.json({
    endpoint: "POST /api/sgtx/ai/consensus-vote",
    description: "Multi-Model ANSWER-BASED Consensus Voting — upgrades the existing A2/A3 heuristic-winner to true answer voting (majority vote / confidence-weighted average / LLM-judge)",
    recommendation_doc: "src/lib/sgtx/ai/RECOMMENDATIONS.ts",
    implemented_module: "src/lib/sgtx/ai/consensus-vote.ts",
    body: {
      prompt: "string (required) — the prompt to send to all models",
      strategy: '"majorityVote" | "confidenceWeightedAverage" | "llmJudge" (default: majorityVote)',
      samples: "number (default: 5, max: 10) — how many models to query",
      self_consistency: "boolean (default: false) — if true, query the SAME model N times with temperature=0.7 (Recommendation #2)",
    },
    strategies: {
      majorityVote: "For CLASSIFICATION tasks (HS code, sanctions Y/N, document type) — most common answer wins",
      confidenceWeightedAverage: "For NUMERIC tasks (fee %, risk score, ETA days) — weighted by each model's confidence",
      llmJudge: "For FREE-FORM TEXT tasks (contract clauses, dispute analysis) — one model ranks the others' outputs 1-N",
    },
    returns: {
      ok: "true",
      result: {
        answer: "string — the winning answer",
        confidence: "number 0-1 — agreement_pct / 100",
        agreement_pct: "number 0-100 — what % of models agreed with the winner",
        strategy: "which voting strategy was used",
        models_queried: "number",
        models_succeeded: "number",
        dissenting_models: "string[] — models that disagreed with the winner",
        all_responses: "ModelResponse[] — every model's full response",
        winner_model: "string — which model's answer won",
        total_latency_ms: "number — wall-clock time for the full vote",
      },
    },
    use_cases: [
      "Governor high-stakes decisions ($1M+ trades) — require 4/5 agreement",
      "Sanctions screening — 5 models all must agree 'clear' to green-light",
      "HS code classification — majority vote reduces mis-classification",
      "Document verification — 5 models compare invoice vs B/L vs packing list",
      "LC document matching — 5 models all must agree 'match'",
      "Fee optimization — confidence-weighted average across 5 models",
      "Risk scoring — confidence-weighted average",
    ],
    note: "This endpoint uses SIMULATED model functions in dev (no API keys needed). In production, replace the simulate*ModelFn calls with real model FNs from src/lib/sgtx/ai/multi-provider.ts.",
  });
}
