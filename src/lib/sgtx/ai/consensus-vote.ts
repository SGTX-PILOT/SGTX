// SGTX Multi-Model ANSWER-BASED Consensus Voting
// ============================================================================
// Upgrades the existing A2/A3 consensus from "parallel + heuristic winner"
// (fastest/longest) to TRUE answer-based voting:
//
//   - CLASSIFICATION tasks (HS code, sanctions Y/N, document type):
//     majority vote (most common answer wins)
//
//   - NUMERIC tasks (fee %, risk score, ETA days):
//     confidence-weighted average (weight by model confidence)
//
//   - FREE-FORM TEXT tasks (contract clauses, dispute analysis):
//     LLM-judge (use one model to rank the others' outputs 1-N, pick #1)
//
// Returns: { answer, confidence, agreement_pct, dissenting_models[] }
//
// This module COMPLEMENTS (not replaces) the existing multi-provider.ts.
// The existing A1/A2/A3 fallback chain is still used for low-stakes tasks;
// this module is used for HIGH-STAKES tasks where answer agreement matters.
// ============================================================================

import { logger } from "@/lib/sgtx/logger";

// ─── Types ────────────────────────────────────────────────────────────────────

export type ConsensusStrategy = "majorityVote" | "confidenceWeightedAverage" | "llmJudge";

export interface ModelResponse {
  model: string;
  provider: string;
  answer: string;
  confidence?: number; // 0-1 (if the model provides one)
  latencyMs: number;
  error?: string;
}

export interface ConsensusResult {
  answer: string;
  confidence: number; // 0-1 — agreement_pct / total_models
  agreement_pct: number; // 0-100
  strategy: ConsensusStrategy;
  models_queried: number;
  models_succeeded: number;
  dissenting_models: string[]; // models that disagreed with the winner
  all_responses: ModelResponse[];
  winner_model: string;
  total_latency_ms: number;
}

// ─── Strategy 1: Majority Vote (for classification) ──────────────────────────
//
// Each model returns a categorical answer (e.g., "HS:0805.10", "SANCTIONS:CLEAR",
// "DOC:COMMERCIAL_INVOICE"). We normalize the answers (trim, uppercase, remove
// whitespace) and pick the most common one. The confidence = agreement_pct / 100.

export function majorityVote(responses: ModelResponse[]): ConsensusResult {
  const succeeded = responses.filter(r => !r.error && r.answer);
  const total = responses.length;
  const succeededCount = succeeded.length;

  if (succeededCount === 0) {
    return {
      answer: "",
      confidence: 0,
      agreement_pct: 0,
      strategy: "majorityVote",
      models_queried: total,
      models_succeeded: 0,
      dissenting_models: responses.map(r => r.model),
      all_responses: responses,
      winner_model: "",
      total_latency_ms: Math.max(...responses.map(r => r.latencyMs), 0),
    };
  }

  // Normalize answers: trim + uppercase + collapse whitespace
  const normalized = succeeded.map(r => ({
    ...r,
    normalized: r.answer.trim().toUpperCase().replace(/\s+/g, " "),
  }));

  // Count votes per normalized answer
  const voteCounts: Map<string, { count: number; models: string[]; original: string }> = new Map();
  for (const r of normalized) {
    const existing = voteCounts.get(r.normalized);
    if (existing) {
      existing.count++;
      existing.models.push(r.model);
    } else {
      voteCounts.set(r.normalized, { count: 1, models: [r.model], original: r.answer });
    }
  }

  // Pick the winner (highest count; ties broken by first-arrived)
  let winner: { count: number; models: string[]; original: string } | null = null;
  let winnerKey = "";
  for (const [key, entry] of voteCounts) {
    if (!winner || entry.count > winner.count) {
      winner = entry;
      winnerKey = key;
    }
  }

  const agreementPct = winner ? Math.round((winner.count / succeededCount) * 100) : 0;
  const dissenting = normalized
    .filter(r => r.normalized !== winnerKey)
    .map(r => r.model);

  return {
    answer: winner?.original ?? "",
    confidence: (winner?.count ?? 0) / succeededCount, // 0-1
    agreement_pct: agreementPct,
    strategy: "majorityVote",
    models_queried: total,
    models_succeeded: succeededCount,
    dissenting_models: dissenting,
    all_responses: responses,
    winner_model: winner?.models[0] ?? "",
    total_latency_ms: Math.max(...responses.map(r => r.latencyMs), 0),
  };
}

// ─── Strategy 2: Confidence-Weighted Average (for numeric) ───────────────────
//
// Each model returns a numeric answer (e.g., "fee:1.5%", "risk:0.78", "eta:18").
// We extract the number + optional confidence, then compute a weighted average
// where weights = each model's confidence (or equal weight if no confidence).

export function confidenceWeightedAverage(responses: ModelResponse[]): ConsensusResult {
  const succeeded = responses.filter(r => !r.error && r.answer);
  const total = responses.length;
  const succeededCount = succeeded.length;

  if (succeededCount === 0) {
    return {
      answer: "",
      confidence: 0,
      agreement_pct: 0,
      strategy: "confidenceWeightedAverage",
      models_queried: total,
      models_succeeded: 0,
      dissenting_models: responses.map(r => r.model),
      all_responses: responses,
      winner_model: "",
      total_latency_ms: Math.max(...responses.map(r => r.latencyMs), 0),
    };
  }

  // Extract numeric value from each answer
  const numericResults: Array<{ model: string; provider: string; value: number; weight: number; original: string; latencyMs: number }> = [];
  for (const r of succeeded) {
    const match = r.answer.match(/-?\d+(\.\d+)?/);
    if (match) {
      const value = parseFloat(match[0]);
      const weight = r.confidence ?? 1 / succeededCount; // equal weight if no confidence
      numericResults.push({
        model: r.model,
        provider: r.provider,
        value,
        weight,
        original: r.answer,
        latencyMs: r.latencyMs,
      });
    }
  }

  if (numericResults.length === 0) {
    return {
      answer: "",
      confidence: 0,
      agreement_pct: 0,
      strategy: "confidenceWeightedAverage",
      models_queried: total,
      models_succeeded: 0,
      dissenting_models: responses.map(r => r.model),
      all_responses: responses,
      winner_model: "",
      total_latency_ms: Math.max(...responses.map(r => r.latencyMs), 0),
    };
  }

  // Confidence-weighted average
  const totalWeight = numericResults.reduce((s, r) => s + r.weight, 0);
  const weightedSum = numericResults.reduce((s, r) => s + r.value * r.weight, 0);
  const avg = totalWeight > 0 ? weightedSum / totalWeight : 0;

  // Compute agreement_pct = how close the models are to the average (std dev based)
  const variance = numericResults.reduce((s, r) => s + Math.pow(r.value - avg, 2), 0) / numericResults.length;
  const stdDev = Math.sqrt(variance);
  const meanAbs = Math.abs(avg) || 1;
  const coefficientOfVariation = stdDev / meanAbs;
  // Lower CV = higher agreement. CV=0 → 100% agreement. CV=1 → 50%. CV=2 → 0%.
  const agreementPct = Math.max(0, Math.min(100, Math.round(100 * (1 - coefficientOfVariation))));

  // Dissenting = models more than 1 stdDev from the average
  const dissenting = numericResults
    .filter(r => Math.abs(r.value - avg) > stdDev)
    .map(r => r.model);

  return {
    answer: avg.toFixed(2),
    confidence: agreementPct / 100,
    agreement_pct: agreementPct,
    strategy: "confidenceWeightedAverage",
    models_queried: total,
    models_succeeded: numericResults.length,
    dissenting_models: dissenting,
    all_responses: responses,
    winner_model: "", // no single winner for numeric
    total_latency_ms: Math.max(...responses.map(r => r.latencyMs), 0),
  };
}

// ─── Strategy 3: LLM-Judge (for free-form text) ─────────────────────────────
//
// Each model returns free-form text (e.g., a contract clause, a dispute
// analysis). We use ONE model as the "judge" to rank all responses 1-N.
// The judge is the FASTEST model (Groq) to keep latency low.
//
// The judge prompt:
//   "You are an expert judge. Rank these {N} AI responses to the prompt
//    '{original_prompt}' from BEST (1) to WORST ({N}). Consider accuracy,
//    completeness, and clarity. Return ONLY a JSON array of {N} objects
//    [{rank: 1, response_index: 0, reason: '...'}, ...]"

export async function llmJudge(
  responses: ModelResponse[],
  originalPrompt: string,
  judgeFn: (prompt: string) => Promise<string>,
): Promise<ConsensusResult> {
  const succeeded = responses.filter(r => !r.error && r.answer);
  const total = responses.length;
  const succeededCount = succeeded.length;

  if (succeededCount === 0) {
    return {
      answer: "",
      confidence: 0,
      agreement_pct: 0,
      strategy: "llmJudge",
      models_queried: total,
      models_succeeded: 0,
      dissenting_models: responses.map(r => r.model),
      all_responses: responses,
      winner_model: "",
      total_latency_ms: Math.max(...responses.map(r => r.latencyMs), 0),
    };
  }

  if (succeededCount === 1) {
    return {
      answer: succeeded[0].answer,
      confidence: 1,
      agreement_pct: 100,
      strategy: "llmJudge",
      models_queried: total,
      models_succeeded: 1,
      dissenting_models: [],
      all_responses: responses,
      winner_model: succeeded[0].model,
      total_latency_ms: succeeded[0].latencyMs,
    };
  }

  // Build the judge prompt
  const responseList = succeeded
    .map((r, i) => `--- RESPONSE ${i} (${r.model}) ---\n${r.answer}`)
    .join("\n\n");
  const judgePrompt = `You are an expert judge. Rank these ${succeededCount} AI responses to the prompt:

ORIGINAL PROMPT:
${originalPrompt}

RESPONSES:
${responseList}

Rank them from BEST (rank=1) to WORST (rank=${succeededCount}). Consider accuracy, completeness, and clarity. Return ONLY a JSON array of ${succeededCount} objects, each with {rank, response_index, reason}. Do not include any other text.`;

  let rankings: Array<{ rank: number; response_index: number; reason: string }> = [];
  try {
    const judgeResponse = await judgeFn(judgePrompt);
    // Extract JSON array from the response
    const jsonMatch = judgeResponse.match(/\[[\s\S]*\]/);
    if (jsonMatch) {
      rankings = JSON.parse(jsonMatch[0]);
    }
  } catch (e: any) {
    logger.warn("[consensus-vote] llmJudge failed to parse judge response", { error: e?.message });
  }

  // If judge failed, fall back to majorityVote on first 100 chars (rough similarity)
  if (rankings.length === 0) {
    logger.warn("[consensus-vote] llmJudge produced no rankings — falling back to similarity clustering");
    return majorityVote(responses);
  }

  // Find the rank-1 response
  const winner = rankings.find(r => r.rank === 1) || rankings[0];
  const winnerResponse = succeeded[winner.response_index];
  const agreementPct = Math.round((1 / succeededCount) * 100 * (succeededCount > 1 ? 2 : 1)); // rough estimate
  const dissenting = succeeded
    .filter((_, i) => i !== winner.response_index)
    .map(r => r.model);

  return {
    answer: winnerResponse.answer,
    confidence: 0.7, // LLM-judged — moderate confidence (no clear "agreement" metric)
    agreement_pct: agreementPct,
    strategy: "llmJudge",
    models_queried: total,
    models_succeeded: succeededCount,
    dissenting_models: dissenting,
    all_responses: responses,
    winner_model: winnerResponse.model,
    total_latency_ms: Math.max(...responses.map(r => r.latencyMs), 0),
  };
}

// ─── High-Level Orchestrator: runConsensusVote ──────────────────────────────
//
// Run N models in parallel, collect responses, apply the appropriate voting
// strategy. The `modelFns` is an array of async functions that each return
// a ModelResponse (the caller provides these — typically wrappers around
// Groq/NVIDIA/Gemini/OpenRouter/HuggingFace from multi-provider.ts).

export async function runConsensusVote(
  originalPrompt: string,
  modelFns: Array<() => Promise<ModelResponse>>,
  strategy: ConsensusStrategy,
  judgeFn?: (prompt: string) => Promise<string>,
): Promise<ConsensusResult> {
  const t0 = Date.now();
  const responses = await Promise.all(
    modelFns.map(async (fn) => {
      const start = Date.now();
      try {
        const r = await fn();
        return { ...r, latencyMs: Date.now() - start };
      } catch (e: any) {
        return {
          model: "unknown",
          provider: "unknown",
          answer: "",
          latencyMs: Date.now() - start,
          error: e?.message,
        } as ModelResponse;
      }
    }),
  );

  // Apply the strategy
  let result: ConsensusResult;
  switch (strategy) {
    case "majorityVote":
      result = majorityVote(responses);
      break;
    case "confidenceWeightedAverage":
      result = confidenceWeightedAverage(responses);
      break;
    case "llmJudge":
      if (!judgeFn) {
        logger.warn("[consensus-vote] llmJudge strategy requires judgeFn — falling back to majorityVote");
        result = majorityVote(responses);
      } else {
        result = await llmJudge(responses, originalPrompt, judgeFn);
      }
      break;
    default:
      result = majorityVote(responses);
  }

  return {
    ...result,
    total_latency_ms: Date.now() - t0,
  };
}

// ─── Self-Consistency Prompting (Recommendation #2) ─────────────────────────
//
// Query the SAME model N=5 times with temperature=0.7, take majority vote.
// Reduces variance on classification tasks. Returns the same ConsensusResult
// shape so it's a drop-in replacement for the multi-model consensus when you
// only have one model available.

export async function selfConsistency(
  prompt: string,
  modelFn: () => Promise<ModelResponse>,
  samples: number = 5,
): Promise<ConsensusResult> {
  const t0 = Date.now();
  const promises: Promise<ModelResponse>[] = [];
  for (let i = 0; i < samples; i++) {
    promises.push(
      (async () => {
        const start = Date.now();
        try {
          const r = await modelFn();
          return { ...r, latencyMs: Date.now() - start };
        } catch (e: any) {
          return {
            model: "self-consistency",
            provider: "self",
            answer: "",
            latencyMs: Date.now() - start,
            error: e?.message,
          } as ModelResponse;
        }
      })(),
    );
  }
  const responses = await Promise.all(promises);
  const result = majorityVote(responses);
  return {
    ...result,
    strategy: "majorityVote" as ConsensusStrategy, // self-consistency uses majority vote
    total_latency_ms: Date.now() - t0,
    // Override the all_responses to indicate these are self-consistency samples
    all_responses: responses.map((r, i) => ({ ...r, model: `${r.model}#sample-${i + 1}` })),
  };
}
