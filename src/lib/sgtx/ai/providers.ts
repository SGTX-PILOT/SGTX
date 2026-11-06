// SGTX Multi-Provider AI System (Blueprint Part 1.4 — AI Authority Ladder)
// ============================================================
// Multi-provider consensus system. z.ai / GLM / ZhipuAI support has been
// REMOVED. The platform now uses NVIDIA (primary) → OpenRouter → HuggingFace
// consensus (canonical runtime in multi-provider.ts).
//
// 1. NVIDIA NIM API             — Primary (runtime consensus, multi-provider.ts)
//    Models: meta/llama-3.2-90b-vision-instruct, mistralai/mistral-large-2-instruct
//    Best for: trade analysis, advisory, multilingual
//
// 2. HuggingFace Router API     — Secondary, large open-source models
//    Models: meta-llama/Llama-3.1-70B-Instruct, Qwen/Qwen2.5-72B-Instruct
//    Best for: complex reasoning, legal clauses, compliance analysis
//
// 3. OpenRouter                 — Secondary gateway, OpenAI-compatible router to 100+ models
//    Models: openai/gpt-4o-mini, anthropic/claude-3.5-sonnet, mistralai/mistral-large
//    Best for: cross-vendor routing, model A/B testing, NVIDIA model pass-through
//
// 4. Groq API                   — Graceful-disable stub (key removed from .env;
//    re-add a working GROQ_API_KEY to reactivate)
//
// OpenAI API is retained as a tertiary config entry but is geo-blocked from HK.
//
// Authority-based routing:
//   A1 (Advisory)    → Single best model for the task (rate-limit efficient)
//   A2 (Constraining) → 2-model consensus (primary + best secondary)
//   A3 (Escalation)   → 3-4 model consensus (all available providers in parallel)
//
// Task-to-model routing (best model for each task):
//   Governor prescreen     → OpenRouter (NVIDIA model) + Llama-70B consensus
//   Dispute root cause     → Llama-70B (best reasoning) + OpenRouter + Qwen-72B consensus
//   Clause forge (legal)   → Llama-70B (best for legal text) + OpenRouter consensus
//   Chat/quick responses   → OpenRouter (NVIDIA model)
//   Price band             → OpenRouter (NVIDIA model)
//   Health summary         → OpenRouter (NVIDIA model)
//   Credit risk            → Llama-70B (thorough analysis) + OpenRouter consensus

import { createHash } from "crypto";

// ============ Types ============
export type AIProviderName = "huggingface" | "openai" | "openrouter" | "groq";
export type AuthorityLevel = "A0" | "A1" | "A2" | "A3" | "A4" | "A5";

export interface ProviderResult {
  provider: AIProviderName;
  model: string;
  content: string;
  latencyMs: number;
  success: boolean;
  error?: string;
}

export interface ConsensusResult {
  content: string;
  provider: string;
  model: string;
  latencyMs: number;
  fallbackUsed: boolean;
  authority: AuthorityLevel;
  consensus: {
    providersUsed: string[];
    providersSucceeded: number;
    providersFailed: number;
    agreementScore: number;
    verdict?: string;
    dissentingOpinions: string[];
    allOutputs: ProviderResult[];
  };
}

// ============ Provider configurations ============
const PROVIDER_CONFIG = {
  huggingface: {
    name: "huggingface" as AIProviderName,
    models: {
      primary: "meta-llama/Llama-3.1-70B-Instruct", // best for reasoning
      secondary: "Qwen/Qwen2.5-72B-Instruct", // best for multilingual
      fast: "meta-llama/Llama-3.1-8B-Instruct", // fast for simple tasks
    },
    available: true, // verified working
  },
  groq: {
    name: "groq" as AIProviderName,
    models: {
      primary: "llama-3.3-70b-versatile",
      fast: "llama-3.1-8b-instant",
    },
    available: false, // Key valid but Groq geo-blocks this server's IP (47.57.232.232 — Cloudflare 403 Forbidden)
  },
  openai: {
    name: "openai" as AIProviderName,
    models: {
      primary: "gpt-4o", // best overall model
      fast: "gpt-4o-mini", // fast and cheap
      reasoning: "o3-mini", // for complex reasoning tasks
    },
    available: false, // Key valid but OpenAI geo-blocks HK IP — will work from US/EU
  },
  openrouter: {
    name: "openrouter" as AIProviderName,
    models: {
      primary: "openai/gpt-4o-mini", // fast + cheap default
      anthropic: "anthropic/claude-3.5-sonnet", // premium reasoning
      google: "google/gemini-flash-1.5", // Google Flash via OpenRouter
      mistral: "mistralai/mistral-large", // Mistral flagship
    },
    available: true, // OpenAI-compatible gateway — works wherever outbound HTTPS is allowed
  },
};

// ============ Task-to-Model Routing ============
// Each AI agent is routed to the best model for its specific task type.
interface TaskRouting {
  agentName: string;
  authority: AuthorityLevel;
  // For A1 (single model): which provider+model to use
  primaryProvider: AIProviderName;
  primaryModel: string;
  // For A2/A3 (consensus): which providers to run in parallel
  consensusProviders?: { provider: AIProviderName; model: string }[];
  fallbackKey: string;
}

const TASK_ROUTING: Record<string, TaskRouting> = {
  // A1 Advisory — single best model per task
  inbox_summary: {
    agentName: "inbox_summary_generator",
    authority: "A1",
    primaryProvider: "openrouter",
    primaryModel: "meta/llama-3.2-90b-vision-instruct",
    fallbackKey: "inbox_summary",
  },
  health_summary: {
    agentName: "health_summary_generator",
    authority: "A1",
    primaryProvider: "openrouter",
    primaryModel: "meta/llama-3.2-90b-vision-instruct",
    fallbackKey: "health_summary",
  },
  why_matters: {
    agentName: "why_matters_generator",
    authority: "A1",
    primaryProvider: "openrouter",
    primaryModel: "meta/llama-3.2-90b-vision-instruct", // faster for short responses
    fallbackKey: "why_matters",
  },
  chat: {
    agentName: "operations_assistant",
    authority: "A1",
    primaryProvider: "openrouter",
    primaryModel: "meta/llama-3.2-90b-vision-instruct",
    fallbackKey: "chat",
  },
  trade_room: {
    agentName: "trade_room_assistant",
    authority: "A1",
    primaryProvider: "openrouter",
    primaryModel: "meta/llama-3.2-90b-vision-instruct",
    fallbackKey: "chat",
  },
  price_band: {
    agentName: "price_band_advisor",
    authority: "A1",
    primaryProvider: "openrouter",
    primaryModel: "meta/llama-3.2-90b-vision-instruct",
    fallbackKey: "price_band",
  },
  loading_guide: {
    agentName: "loading_guide_generator",
    authority: "A1",
    primaryProvider: "openrouter",
    primaryModel: "meta/llama-3.2-90b-vision-instruct",
    fallbackKey: "loading_guide",
  },
  tenant_message: {
    agentName: "tenant_message_generator",
    authority: "A1",
    primaryProvider: "openrouter",
    primaryModel: "meta/llama-3.2-90b-vision-instruct",
    fallbackKey: "tenant_message",
  },
  detect_hs_code: {
    agentName: "hs_code_detector",
    authority: "A1",
    primaryProvider: "openrouter",
    primaryModel: "meta/llama-3.2-90b-vision-instruct",
    fallbackKey: "chat",
  },
  // A2 Constraining — 2-model consensus
  governor_prescreen: {
    agentName: "governor_prescreen",
    authority: "A2",
    primaryProvider: "openrouter",
    primaryModel: "meta/llama-3.2-90b-vision-instruct",
    consensusProviders: [
      { provider: "openrouter", model: "meta/llama-3.2-90b-vision-instruct" },
      { provider: "huggingface", model: "meta-llama/Llama-3.1-70B-Instruct" },
    ],
    fallbackKey: "governor_prescreen",
  },
  clause_forge: {
    agentName: "clause_forge",
    authority: "A2",
    primaryProvider: "huggingface", // Llama-70B is best for legal text
    primaryModel: "meta-llama/Llama-3.1-70B-Instruct",
    consensusProviders: [
      { provider: "huggingface", model: "meta-llama/Llama-3.1-70B-Instruct" },
      { provider: "openrouter", model: "meta/llama-3.2-90b-vision-instruct" },
    ],
    fallbackKey: "contract_clause",
  },
  credit_intelligence: {
    agentName: "credit_intelligence_risk_summarizer",
    authority: "A2",
    primaryProvider: "huggingface", // Llama-70B for thorough risk analysis
    primaryModel: "meta-llama/Llama-3.1-70B-Instruct",
    consensusProviders: [
      { provider: "huggingface", model: "meta-llama/Llama-3.1-70B-Instruct" },
      { provider: "openrouter", model: "meta/llama-3.2-90b-vision-instruct" },
    ],
    fallbackKey: "chat",
  },
  defi_risk_summary: {
    agentName: "defi_risk_summary",
    authority: "A1",
    primaryProvider: "openrouter",
    primaryModel: "meta/llama-3.2-90b-vision-instruct",
    fallbackKey: "defi_risk_summary",
  },
  // A3 Escalation — 3-model consensus
  dispute_root_cause: {
    agentName: "dispute_causal_analyzer",
    authority: "A3",
    primaryProvider: "huggingface", // Llama-70B best for causal reasoning
    primaryModel: "meta-llama/Llama-3.1-70B-Instruct",
    consensusProviders: [
      { provider: "huggingface", model: "meta-llama/Llama-3.1-70B-Instruct" },
      { provider: "openrouter", model: "meta/llama-3.2-90b-vision-instruct" },
      { provider: "huggingface", model: "Qwen/Qwen2.5-72B-Instruct" },
    ],
    fallbackKey: "dispute_root_cause",
  },
};

// ============ GLM (ZhipuAI) — REMOVED ============
// z.ai / GLM / ZhipuAI support has been removed from SGTX. The platform now
// uses NVIDIA (primary) → OpenRouter → HuggingFace consensus (canonical
// runtime in multi-provider.ts). This stub throws loudly so any stale caller
// fails visibly instead of silently degrading. Do NOT add new callers — route
// new tasks through OpenRouter (NVIDIA model) or HuggingFace instead.
async function callGLM(model: string, systemPrompt: string, userPrompt: string, opts: { maxTokens?: number; temperature?: number } = {}): Promise<ProviderResult> {
  void model; void systemPrompt; void userPrompt; void opts;
  throw new Error("GLM/z.ai removed — use NVIDIA/OpenRouter/HF consensus");
}

// ============ HuggingFace Router Provider ============
async function callHuggingFace(model: string, systemPrompt: string, userPrompt: string, opts: { maxTokens?: number; temperature?: number } = {}): Promise<ProviderResult> {
  const start = Date.now();
  try {
    const apiKey = process.env.HF_API_TOKEN;
    if (!apiKey) throw new Error("HF_API_TOKEN not configured");
    const res = await fetch("https://router.huggingface.co/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        max_tokens: opts.maxTokens ?? 400,
        temperature: opts.temperature ?? 0.4,
      }),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`HF ${res.status}: ${errText.slice(0, 200)}`);
    }
    const data = await res.json();
    return {
      provider: "huggingface",
      model,
      content: data.choices?.[0]?.message?.content || "",
      latencyMs: Date.now() - start,
      success: true,
    };
  } catch (e: any) {
    return { provider: "huggingface", model, content: "", latencyMs: Date.now() - start, success: false, error: e.message };
  }
}

// ============ Groq Provider ============
async function callGroq(model: string, systemPrompt: string, userPrompt: string, opts: { maxTokens?: number; temperature?: number } = {}): Promise<ProviderResult> {
  const start = Date.now();
  try {
    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) throw new Error("GROQ_API_KEY not configured");
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        max_tokens: opts.maxTokens ?? 400,
        temperature: opts.temperature ?? 0.4,
      }),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`Groq ${res.status}: ${errText.slice(0, 200)}`);
    }
    const data = await res.json();
    return {
      provider: "groq",
      model,
      content: data.choices?.[0]?.message?.content || "",
      latencyMs: Date.now() - start,
      success: true,
    };
  } catch (e: any) {
    return { provider: "groq", model, content: "", latencyMs: Date.now() - start, success: false, error: e.message };
  }
}

// ============ OpenAI Provider ============
async function callOpenAI(model: string, systemPrompt: string, userPrompt: string, opts: { maxTokens?: number; temperature?: number } = {}): Promise<ProviderResult> {
  const start = Date.now();
  try {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) throw new Error("OPENAI_API_KEY not configured");
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        max_tokens: opts.maxTokens ?? 400,
        temperature: opts.temperature ?? 0.4,
      }),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`OpenAI ${res.status}: ${errText.slice(0, 200)}`);
    }
    const data = await res.json();
    return {
      provider: "openai",
      model,
      content: data.choices?.[0]?.message?.content || "",
      latencyMs: Date.now() - start,
      success: true,
    };
  } catch (e: any) {
    return { provider: "openai", model, content: "", latencyMs: Date.now() - start, success: false, error: e.message };
  }
}

// ============ OpenRouter Provider ============
/**
 * Call OpenRouter (https://openrouter.ai) — an OpenAI-compatible gateway that
 * routes to 100+ models (OpenAI, Anthropic, Google, Mistral, etc.) through a
 * single API. Default model `openai/gpt-4o-mini`. Sends `HTTP-Referer` and
 * `X-Title` headers for OpenRouter attribution. Returns a `ProviderResult`
 * with `success: false` and `error` populated on failure (never throws).
 */
async function callOpenRouter(model: string, systemPrompt: string, userPrompt: string, opts: { maxTokens?: number; temperature?: number } = {}): Promise<ProviderResult> {
  const start = Date.now();
  try {
    const apiKey = process.env.OPENROUTER_API_KEY;
    if (!apiKey) throw new Error("OPENROUTER_API_KEY not configured");
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": "https://sgtx.io",
        "X-Title": "SGTX Brain AI",
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        max_tokens: opts.maxTokens ?? 400,
        temperature: opts.temperature ?? 0.4,
      }),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`OpenRouter ${res.status}: ${errText.slice(0, 200)}`);
    }
    const data: any = await res.json();
    return {
      provider: "openrouter",
      model,
      content: data.choices?.[0]?.message?.content || "",
      latencyMs: Date.now() - start,
      success: true,
    };
  } catch (e: any) {
    return { provider: "openrouter", model, content: "", latencyMs: Date.now() - start, success: false, error: e.message };
  }
}

// ============ Unified provider caller ============
/**
 * Unified entry point that dispatches to a specific provider implementation
 * by name. Used by the consensus runner and the health-check endpoint.
 * Returns a `ProviderResult` with `success: false` on failure (never throws).
 */
export async function callProvider(provider: AIProviderName, model: string, systemPrompt: string, userPrompt: string, opts?: { maxTokens?: number; temperature?: number }): Promise<ProviderResult> {
  switch (provider) {
    case "huggingface": return callHuggingFace(model, systemPrompt, userPrompt, opts);
    case "openai": return callOpenAI(model, systemPrompt, userPrompt, opts);
    case "openrouter": return callOpenRouter(model, systemPrompt, userPrompt, opts);
    case "groq": return callGroq(model, systemPrompt, userPrompt, opts);
  }
}

// ============ Text similarity (Jaccard on word sets) ============
function textSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  const wordsA = new Set(a.toLowerCase().split(/\s+/).filter(w => w.length > 3));
  const wordsB = new Set(b.toLowerCase().split(/\s+/).filter(w => w.length > 3));
  if (wordsA.size === 0 || wordsB.size === 0) return 0;
  const intersection = new Set([...wordsA].filter(w => wordsB.has(w)));
  const union = new Set([...wordsA, ...wordsB]);
  return intersection.size / union.size;
}

// ============ Verdict extraction ============
function extractVerdict(content: string): string | null {
  const match = content.match(/"verdict"\s*:\s*"(ALLOW|CONDITIONAL|DENY)"/i);
  if (match) return match[1].toUpperCase();
  const lower = content.toLowerCase();
  if (lower.includes("deny")) return "DENY";
  if (lower.includes("conditional")) return "CONDITIONAL";
  if (lower.includes("allow")) return "ALLOW";
  return null;
}

function mostConservativeVerdict(verdicts: string[]): string {
  const rank: Record<string, number> = { DENY: 3, CONDITIONAL: 2, ALLOW: 1 };
  let best = "ALLOW";
  for (const v of verdicts) { if (rank[v] > rank[best]) best = v; }
  return best;
}

// ============ Multi-provider consensus runner ============
export async function runMultiProviderConsensus(params: {
  taskKey: string; // key in TASK_ROUTING
  systemPrompt: string;
  userPrompt: string;
  maxTokens?: number;
  temperature?: number;
  requireVerdictConsensus?: boolean;
}): Promise<ConsensusResult> {
  const routing = TASK_ROUTING[params.taskKey];
  if (!routing) {
    // Default: use OpenRouter (NVIDIA model) single model
    const result = await callOpenRouter("meta/llama-3.2-90b-vision-instruct", params.systemPrompt, params.userPrompt, params);
    return {
      content: result.content,
      provider: result.provider,
      model: result.model,
      latencyMs: result.latencyMs,
      fallbackUsed: !result.success,
      authority: "A1",
      consensus: {
        providersUsed: [result.provider],
        providersSucceeded: result.success ? 1 : 0,
        providersFailed: result.success ? 0 : 1,
        agreementScore: 1.0,
        dissentingOpinions: [],
        allOutputs: [result],
      },
    };
  }

  // A1: single model
  if (routing.authority === "A1") {
    const result = await callProvider(routing.primaryProvider, routing.primaryModel, params.systemPrompt, params.userPrompt, params);
    // If primary fails, try fallback to OpenRouter (NVIDIA model)
    if (!result.success && routing.primaryProvider !== "openrouter") {
      const fallback = await callOpenRouter("meta/llama-3.2-90b-vision-instruct", params.systemPrompt, params.userPrompt, params);
      return {
        content: fallback.content || "",
        provider: fallback.success ? "openrouter" : "static",
        model: fallback.success ? "meta/llama-3.2-90b-vision-instruct" : "static-template",
        latencyMs: result.latencyMs + fallback.latencyMs,
        fallbackUsed: true,
        authority: "A1",
        consensus: {
          providersUsed: [routing.primaryProvider, "openrouter"],
          providersSucceeded: fallback.success ? 1 : 0,
          providersFailed: fallback.success ? 1 : 2,
          agreementScore: 1.0,
          dissentingOpinions: [],
          allOutputs: [result, fallback],
        },
      };
    }
    return {
      content: result.content,
      provider: result.provider,
      model: result.model,
      latencyMs: result.latencyMs,
      fallbackUsed: !result.success,
      authority: "A1",
      consensus: {
        providersUsed: [result.provider],
        providersSucceeded: result.success ? 1 : 0,
        providersFailed: result.success ? 0 : 1,
        agreementScore: 1.0,
        dissentingOpinions: [],
        allOutputs: [result],
      },
    };
  }

  // A2/A3: multi-provider consensus
  const providers = routing.consensusProviders || [{ provider: routing.primaryProvider, model: routing.primaryModel }];

  // Run all providers in parallel
  const results = await Promise.all(
    providers.map(p => callProvider(p.provider, p.model, params.systemPrompt, params.userPrompt, params))
  );

  const succeeded = results.filter(r => r.success);
  const failed = results.filter(r => !r.success);

  // If all failed, return static fallback
  if (succeeded.length === 0) {
    return {
      content: "AI advisory unavailable. Please contact support.",
      provider: "static",
      model: "static-template",
      latencyMs: Math.max(...results.map(r => r.latencyMs)),
      fallbackUsed: true,
      authority: routing.authority,
      consensus: {
        providersUsed: providers.map(p => p.provider),
        providersSucceeded: 0,
        providersFailed: providers.length,
        agreementScore: 0,
        dissentingOpinions: [],
        allOutputs: results,
      },
    };
  }

  // Compute agreement score
  let totalSim = 0, pairs = 0;
  for (let i = 0; i < succeeded.length; i++) {
    for (let j = i + 1; j < succeeded.length; j++) {
      totalSim += textSimilarity(succeeded[i].content, succeeded[j].content);
      pairs++;
    }
  }
  const agreementScore = pairs > 0 ? totalSim / pairs : 1.0;

  // Verdict consensus (if required)
  let consensusVerdict: string | undefined;
  let dissentingOpinions: string[] = [];
  if (params.requireVerdictConsensus) {
    const verdicts = succeeded.map(r => extractVerdict(r.content)).filter(v => v) as string[];
    if (verdicts.length > 0) {
      consensusVerdict = mostConservativeVerdict(verdicts);
      dissentingOpinions = succeeded
        .filter(r => { const v = extractVerdict(r.content); return v && v !== consensusVerdict; })
        .map(r => `${r.provider}/${r.model}: ${extractVerdict(r.content)} — ${r.content.slice(0, 100)}`);
    }
  }

  // Pick best content: prefer matching verdict, else primary
  let bestResult: ProviderResult;
  if (params.requireVerdictConsensus && consensusVerdict) {
    bestResult = succeeded.find(r => extractVerdict(r.content) === consensusVerdict) || succeeded[0];
  } else {
    bestResult = succeeded[0];
  }

  return {
    content: bestResult.content,
    provider: bestResult.provider,
    model: `${bestResult.model} (consensus of ${succeeded.length}/${providers.length} providers)`,
    latencyMs: Math.max(...results.map(r => r.latencyMs)),
    fallbackUsed: failed.length > 0,
    authority: routing.authority,
    consensus: {
      providersUsed: providers.map(p => `${p.provider}/${p.model}`),
      providersSucceeded: succeeded.length,
      providersFailed: failed.length,
      agreementScore,
      verdict: consensusVerdict,
      dissentingOpinions,
      allOutputs: results,
    },
  };
}

// ============ Provider health check ============
/**
 * Live-probe every configured provider with a tiny "Say OK" prompt in parallel.
 * Returns per-provider availability, latency, and (for failing providers) the
 * error message. Used by `/api/sgtx/ai/providers?health=true`.
 */
export async function checkProviderHealth(): Promise<{
  nvidia: { available: boolean; latencyMs: number; model: string; error?: string };
  huggingface: { available: boolean; latencyMs: number; model: string };
  openai: { available: boolean; latencyMs: number; model: string; error?: string };
  openrouter: { available: boolean; latencyMs: number; model: string; error?: string };
  groq: { available: boolean; latencyMs: number; model: string; error?: string };
}> {
  // NVIDIA is the primary runtime provider (canonical consensus in
  // multi-provider.ts). providers.ts has no direct callNVIDIA, so we report a
  // config-only availability check here — use /api/sgtx/ai/providers via
  // multi-provider.ts getProviderHealth for the full NVIDIA key status.
  const nvidiaAvailable = !!process.env.NVIDIA_API_KEY;
  const [hf, openai, openrouter, groq] = await Promise.all([
    callHuggingFace("meta-llama/Llama-3.1-8B-Instruct", "You are a health check.", "Say OK", { maxTokens: 5 }),
    callOpenAI("gpt-4o-mini", "You are a health check.", "Say OK", { maxTokens: 5 }),
    callOpenRouter("openai/gpt-4o-mini", "You are a health check.", "Say OK", { maxTokens: 5 }),
    callGroq("llama-3.1-8b-instant", "You are a health check.", "Say OK", { maxTokens: 5 }),
  ]);

  return {
    nvidia: {
      available: nvidiaAvailable,
      latencyMs: 0,
      model: process.env.NVIDIA_MODEL || "meta/llama-3.2-90b-vision-instruct",
      error: nvidiaAvailable ? undefined : "NVIDIA_API_KEY not set (config-only check; live probe via multi-provider.ts)",
    },
    huggingface: { available: hf.success, latencyMs: hf.latencyMs, model: "meta-llama/Llama-3.1-8B-Instruct" },
    openai: { available: openai.success, latencyMs: openai.latencyMs, model: "gpt-4o-mini", error: openai.error },
    openrouter: { available: openrouter.success, latencyMs: openrouter.latencyMs, model: "openai/gpt-4o-mini", error: openrouter.error },
    groq: { available: groq.success, latencyMs: groq.latencyMs, model: "llama-3.1-8b-instant", error: groq.error },
  };
}

// ============ Get system status ============
export function getMultiProviderStatus() {
  return {
    strategy: "Multi-provider AI consensus: NVIDIA (primary) + OpenRouter + HuggingFace + OpenAI + Groq (z.ai/GLM removed)",
    providers: [
      {
        name: "NVIDIA NIM",
        role: "Primary — runtime consensus (multi-provider.ts). Llama 3.2 90B Vision Instruct via NIM API.",
        models: ["meta/llama-3.2-90b-vision-instruct (primary)", "mistralai/mistral-large-2-instruct", "google/gemma-3-12b-it"],
        available: !!process.env.NVIDIA_API_KEY,
        bestFor: "Primary A1/A2/A3 consensus — trade analysis, advisory, multilingual (EN/AR/ZH)",
        avgLatency: "~1-3s (when account has model provisioning at build.nvidia.com)",
        note: "Key validated (auth 200). Chat returns 404 until models are provisioned at build.nvidia.com. Canonical runtime lives in multi-provider.ts.",
      },
      {
        name: "HuggingFace Router",
        role: "Secondary — large models for complex reasoning",
        models: ["meta-llama/Llama-3.1-70B-Instruct (reasoning)", "Qwen/Qwen2.5-72B-Instruct (multilingual)", "meta-llama/Llama-3.1-8B-Instruct (fast)"],
        available: PROVIDER_CONFIG.huggingface.available,
        bestFor: "Legal clause drafting, compliance analysis, dispute root cause, credit risk assessment",
        avgLatency: "~2-4s",
      },
      {
        name: "OpenAI",
        role: "Tertiary — premium models for complex reasoning",
        models: ["gpt-4o (primary)", "gpt-4o-mini (fast)", "o3-mini (reasoning)"],
        available: PROVIDER_CONFIG.openai.available,
        bestFor: "Complex reasoning, code generation, safety analysis, legal compliance",
        avgLatency: "~1-3s (when available)",
        note: "Key is valid but OpenAI geo-blocks HK IP (Country not supported). Will auto-activate when called from US/EU.",
      },
      {
        name: "OpenRouter",
        role: "Secondary gateway — OpenAI-compatible router to 100+ models",
        models: [
          "openai/gpt-4o-mini (primary, fast + cheap)",
          "anthropic/claude-3.5-sonnet (premium reasoning)",
          "google/gemini-flash-1.5 (Google Flash)",
          "mistralai/mistral-large (Mistral flagship)",
        ],
        available: PROVIDER_CONFIG.openrouter.available,
        bestFor: "Cross-vendor routing, fallback for OpenAI when geo-blocked, model A/B testing",
        avgLatency: "~1-3s",
        note: "Replaces direct OpenAI in the active multi-provider chain (see multi-provider.ts). Attribution headers HTTP-Referer + X-Title required.",
      },
      {
        name: "Groq",
        role: "Quaternary — ultra-fast inference for real-time chat (GRACEFUL-DISABLE stub)",
        models: ["llama-3.3-70b-versatile (primary)", "llama-3.1-8b-instant (fast)"],
        available: PROVIDER_CONFIG.groq.available,
        bestFor: "Real-time chat, quick responses, high-throughput tasks",
        avgLatency: "~0.3-0.8s (when available)",
        note: "GROQ_API_KEY removed from .env (was 403 Forbidden / dead). Self-disables when key absent — re-add a working key in .env to reactivate.",
      },
    ],
    taskRouting: Object.entries(TASK_ROUTING).map(([key, r]) => ({
      task: key,
      authority: r.authority,
      primaryModel: `${r.primaryProvider}/${r.primaryModel}`,
      consensus: r.consensusProviders?.map(p => `${p.provider}/${p.model}`) || "single-model",
    })),
    authorityRouting: {
      A0: "observational (no AI)",
      A1: "single best model for the task (rate-limit efficient)",
      A2: "2-provider consensus (primary + best secondary) — safety-first",
      A3: "3-provider consensus (all available providers) — maximum scrutiny",
      A4: "OPA/WasmEdge rule execution (no AI)",
      A5: "blocked (constitutional prohibition)",
    },
    safetyRule: "When providers disagree on verdict, most conservative wins (DENY > CONDITIONAL > ALLOW)",
  };
}
