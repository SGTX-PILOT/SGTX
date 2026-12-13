// SGTX Multi-Provider AI Consensus Orchestrator
// ============================================================================
// 5 AI providers working in CONSENSUS (all free-tier, no billing):
//
// 1. Gemini       — Google AI Studio (PRIMARY — gemini-3.8-flash, best free
//                    quality+speed). Uses the new AQ.-prefix key format via the
//                    x-goog-api-key header (legacy AIza keys were phased out
//                    in 2026 + rejected as 'leaked'). Geo-blocks some regions.
// 2. NVIDIA       — NIM API (Llama 3.2 90B Vision Instruct, Mistral Large 2, etc.)
//                    Account must enable models at build.nvidia.com.
// 3. OpenRouter   — gateway to 100+ models (free `:free` models + paid routing)
// 4. HuggingFace  — open-source (Llama 3.1 8B, Mistral 7B) — router needs credits
// 5. Groq         — ultra-fast inference (Llama 3.3 70B) — geo-blocks some regions
//
// Consensus modes:
//   A1 (Advisory)    → single best model (Gemini) with fallback chain
//   A2 (Constraining) → 2-model parallel consensus (Gemini + NVIDIA)
//   A3 (Escalation)   → 5-model parallel consensus (longest/most-detailed wins)
//
// Fallback chain: Gemini → NVIDIA → OpenRouter → HuggingFace → Groq → static.
// Gemini + Groq geo-block some regions (400/403) — the chain falls through
// automatically to NVIDIA/OpenRouter/HF/static. All 5 keys are in .env.
// z.ai (GLM/z-ai-web-dev-sdk) was REMOVED in session-7 per user directive.
// ============================================================================

import { createHash } from "crypto";

export type AuthorityLevel = "A0" | "A1" | "A2" | "A3" | "A4" | "A5";
export type AIProvider = "groq" | "openrouter" | "nvidia" | "gemini" | "huggingface" | "static" | "opa_wasm" | "blocked";

interface InferenceRecord {
  agent_name: string;
  authority_level: AuthorityLevel;
  provider: AIProvider;
  model: string;
  latency_ms: number;
  fallback_used: boolean;
  output_length_tokens: number;
  input_context: string;
  success: boolean;
  error?: string;
  created_at: string;
}

const INFERENCE_LOG: InferenceRecord[] = [];
const MAX_LOG = 200;

function logInference(rec: Omit<InferenceRecord, "created_at">) {
  INFERENCE_LOG.push({ ...rec, created_at: new Date().toISOString() });
  if (INFERENCE_LOG.length > MAX_LOG) INFERENCE_LOG.shift();
}

/**
 * Return the most recent inference records (newest first), capped at `limit`
 * (default 50, max 200). Pure in-memory ring buffer — resets on server restart.
 */
export function getInferenceLog(limit = 50): InferenceRecord[] {
  return INFERENCE_LOG.slice(-limit).reverse();
}

// ============ 5-minute TTL Cache ============
interface CacheEntry { result: AIResult; expiresAt: number; }
const AI_CACHE = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 5 * 60 * 1000;

function cacheKey(systemPrompt: string, userPrompt: string): string {
  return createHash("sha256").update(systemPrompt + "|" + userPrompt).digest("hex");
}

function getCached(key: string): AIResult | null {
  const entry = AI_CACHE.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) { AI_CACHE.delete(key); return null; }
  return entry.result;
}

function setCached(key: string, result: AIResult) {
  AI_CACHE.set(key, { result, expiresAt: Date.now() + CACHE_TTL_MS });
  // Prune expired entries
  if (AI_CACHE.size > 1000) {
    const now = Date.now();
    for (const [k, v] of AI_CACHE) { if (now > v.expiresAt) AI_CACHE.delete(k); }
  }
}

// ============ Per-Provider Rate Limiting ============
const rateMap = new Map<string, { count: number; resetAt: number }>();
const RATE_WINDOW_MS = 60_000;
const RATE_MAX = 100;

function checkProviderRate(provider: string): boolean {
  const now = Date.now();
  const entry = rateMap.get(provider);
  if (!entry || entry.resetAt < now) {
    rateMap.set(provider, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_MAX) return false;
  entry.count++;
  return true;
}

// ============ AI Result Type ============
/**
 * Normalized result returned by every provider implementation and the
 * top-level `runAI`/`callAI`/`runMultiProviderAI` entry points.
 */
export interface AIResult {
  content: string;
  provider: string;
  model: string;
  latency_ms: number;
  fallback_used: boolean;
}

// ============ Provider Implementations ============
// Each provider tries its PRIMARY model first. If the primary model fails
// (HTTP error, rate limit, empty content), it falls back to a SECONDARY model
// within the same provider before throwing — so the consensus chain only
// moves to the next PROVIDER if both models in the current provider fail.

// ── Model fallback lists (primary → secondary) ───────────────────────────
// All 5 providers now have keys in .env (session-8). Gemini is PRIMARY (best
// free model: gemini-3.8-flash). Groq + Gemini geo-block some regions (403/
// 400 'location not supported') — the chain falls through to NVIDIA/OpenRouter/
// HF/static when geo-blocked.
const GROQ_MODELS = [process.env.GROQ_MODEL || "llama-3.3-70b-versatile", "llama-3.1-8b-instant"];
const NVIDIA_MODELS = [process.env.NVIDIA_MODEL || "meta/llama-3.2-90b-vision-instruct", "mistralai/mistral-large-2-instruct", "google/gemma-3-12b-it"];
const GEMINI_MODELS = [process.env.GEMINI_MODEL || "gemini-3.8-flash", "gemini-2.5-flash"];
const OPENROUTER_MODELS = [process.env.OPENROUTER_MODEL || "xingchen-agi/xing4.0-29b-a4b:free", "openrouter/free"];
const HUGGINGFACE_MODELS = [process.env.HUGGINGFACE_MODEL || "meta-llama/Llama-3.1-8B-Instruct", "mistralai/Mistral-7B-Instruct-v0.3"];

/**
 * Call NVIDIA NIM API — tries primary model, falls back to secondary.
 */
async function callNVIDIA(systemPrompt: string, userPrompt: string, opts: { maxTokens?: number; temperature?: number }): Promise<AIResult> {
  const key = process.env.NVIDIA_API_KEY;
  if (!key) throw new Error("NVIDIA_API_KEY not set");
  if (!checkProviderRate("nvidia")) throw new Error("NVIDIA rate limit exceeded");
  for (const model of NVIDIA_MODELS) {
    const start = Date.now();
    try {
      const res = await fetch("https://integrate.api.nvidia.com/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${key}` },
        body: JSON.stringify({ model, messages: [{ role: "system", content: systemPrompt }, { role: "user", content: userPrompt }], max_tokens: opts.maxTokens || 1024, temperature: opts.temperature ?? 0.3 }),
        signal: AbortSignal.timeout(30000),
      });
      if (!res.ok) continue; // try next model
      const data = await res.json();
      const content = data.choices?.[0]?.message?.content || "";
      if (!content) continue;
      return { content, provider: "nvidia", model, latency_ms: Date.now() - start, fallback_used: model !== NVIDIA_MODELS[0] };
    } catch { continue; }
  }
  throw new Error("NVIDIA: all models failed");
}

/**
 * Call Google Gemini (PRIMARY provider) — gemini-3.8-flash via the Generative
 * Language API. Uses the x-goog-api-key header (required for the new AQ.-prefix
 * keys; the legacy AIza keys were phased out + rejected as 'leaked' in 2026).
 * NOTE: Google geo-blocks some regions (400 'User location is not supported').
 * When geo-blocked, the consensus falls through to NVIDIA/OpenRouter/HF/static.
 * Throws on missing key, rate limit, HTTP error, or empty content.
 */
async function callGemini(systemPrompt: string, userPrompt: string, opts: { maxTokens?: number; temperature?: number }): Promise<AIResult> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY not set");
  if (!checkProviderRate("gemini")) throw new Error("Gemini rate limit exceeded");
  for (const model of GEMINI_MODELS) {
    const start = Date.now();
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: systemPrompt + "\n\n" + userPrompt }] }], generationConfig: { maxOutputTokens: opts.maxTokens || 1024, temperature: opts.temperature ?? 0.3 } }),
        signal: AbortSignal.timeout(30000),
      });
      if (!res.ok) continue;
      const data = await res.json();
      const content = data.candidates?.[0]?.content?.parts?.[0]?.text || "";
      if (!content) continue;
      return { content, provider: "gemini", model, latency_ms: Date.now() - start, fallback_used: model !== GEMINI_MODELS[0] };
    } catch { continue; }
  }
  throw new Error("Gemini: all models failed");
}

/**
 * Call OpenRouter (secondary provider) — OpenAI-compatible gateway to 100+ models.
 * Default model: openai/gpt-4o-mini (fast + cheap). Override via opts.model.
 * Sends HTTP-Referer + X-Title headers as required by OpenRouter's attribution policy.
 * Throws on missing key, rate limit, HTTP error, or empty content.
 */
export async function callOpenRouter(
  systemPrompt: string,
  userPrompt: string,
  opts: { maxTokens?: number; temperature?: number; model?: string }
): Promise<AIResult> {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) throw new Error("OPENROUTER_API_KEY not set");
  if (!checkProviderRate("openrouter")) throw new Error("OpenRouter rate limit exceeded");
  const models = opts.model ? [opts.model, ...OPENROUTER_MODELS] : OPENROUTER_MODELS;
  for (const model of models) {
    const start = Date.now();
    try {
      const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: { "Authorization": `Bearer ${key}`, "Content-Type": "application/json", "HTTP-Referer": "https://sgtx.io", "X-Title": "SGTX Brain AI" },
        body: JSON.stringify({ model, messages: [{ role: "system", content: systemPrompt }, { role: "user", content: userPrompt }], max_tokens: opts.maxTokens || 1024, temperature: opts.temperature ?? 0.3 }),
        signal: AbortSignal.timeout(30000),
      });
      if (!res.ok) continue;
      const data: any = await res.json();
      const content = data.choices?.[0]?.message?.content || "";
      if (!content) continue;
      return { content, provider: "openrouter", model, latency_ms: Date.now() - start, fallback_used: model !== models[0] };
    } catch { continue; }
  }
  throw new Error("OpenRouter: all models failed");
}

/**
 * Call Groq (fast fallback provider) — ultra-low latency inference.
 * Uses llama-3.3-70b-versatile via the OpenAI-compatible Groq endpoint.
 * Throws on missing key, rate limit, HTTP error, or empty content.
 */
async function callGroq(systemPrompt: string, userPrompt: string, opts: { maxTokens?: number; temperature?: number }): Promise<AIResult> {
  const key = process.env.GROQ_API_KEY;
  if (!key) throw new Error("GROQ_API_KEY not set");
  if (!checkProviderRate("groq")) throw new Error("Groq rate limit exceeded");
  for (const model of GROQ_MODELS) {
    const start = Date.now();
    try {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${key}` },
        body: JSON.stringify({ model, messages: [{ role: "system", content: systemPrompt }, { role: "user", content: userPrompt }], max_tokens: opts.maxTokens || 1024, temperature: opts.temperature ?? 0.3 }),
        signal: AbortSignal.timeout(30000),
      });
      if (!res.ok) continue;
      const data = await res.json();
      const content = data.choices?.[0]?.message?.content || "";
      if (!content) continue;
      return { content, provider: "groq", model, latency_ms: Date.now() - start, fallback_used: model !== GROQ_MODELS[0] };
    } catch { continue; }
  }
  throw new Error("Groq: all models failed");
}

/**
 * Call HuggingFace (tertiary provider) — open-source models via the Inference API.
 * Uses mistralai/Mistral-7B-Instruct-v0.3 by default.
 * Throws on missing key, rate limit, HTTP error, or empty content.
 */
async function callHuggingFace(systemPrompt: string, userPrompt: string, opts: { maxTokens?: number; temperature?: number }): Promise<AIResult> {
  const key = process.env.HUGGINGFACE_API_KEY || process.env.HUGGINGFACE_JUSTICEOS_API_KEY;
  if (!key) throw new Error("HUGGINGFACE_API_KEY not set");
  if (!checkProviderRate("huggingface")) throw new Error("HuggingFace rate limit exceeded");
  for (const model of HUGGINGFACE_MODELS) {
    const start = Date.now();
    try {
      const res = await fetch(`https://api-inference.huggingface.co/models/${model}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${key}` },
        body: JSON.stringify({ inputs: systemPrompt + "\n\n" + userPrompt, parameters: { max_new_tokens: opts.maxTokens || 1024, temperature: opts.temperature ?? 0.3, return_full_text: false } }),
        signal: AbortSignal.timeout(30000),
      });
      if (!res.ok) continue;
      const data = await res.json();
      const content = Array.isArray(data) ? data[0]?.generated_text || "" : data?.generated_text || "";
      if (!content) continue;
      return { content, provider: "huggingface", model, latency_ms: Date.now() - start, fallback_used: model !== HUGGINGFACE_MODELS[0] };
    } catch { continue; }
  }
  throw new Error("HuggingFace: all models failed");
}

/**
 * Rule-based static fallback used when every live AI provider has failed.
 * Always succeeds — never throws.
 */
function staticFallback(systemPrompt: string, userPrompt: string): AIResult {
  return {
    content: `Static fallback: unable to reach AI providers. Query: ${userPrompt.substring(0, 200)}`,
    provider: "static", model: "rule-based-v1", latency_ms: 0, fallback_used: true,
  };
}

// ============ Main runAI Function ============

/**
 * Run an AI inference request through the 5-provider CONSENSUS system.
 *
 * Consensus modes (per v18 §3.3 AI Authority Ladder):
 *   A1 (Advisory)     → single best model for the task (NVIDIA = primary)
 *   A2 (Constraining)  → 2-model parallel consensus (NVIDIA + OpenRouter, fastest wins)
 *   A3 (Escalation)    → 3-5 model parallel consensus (all providers, longest response wins)
 *   A4/A5              → Governor/OPA (not AI) — falls back to A3
 *
 * Fallback chain (if consensus providers fail):
 *   NVIDIA → OpenRouter → HuggingFace → Groq → Gemini → static
 *
 * Results are cached for 5 minutes (TTL) keyed by system+user prompt hash.
 */
export async function runAI(opts: {
  agent_name: string;
  authority_level: AuthorityLevel;
  system_prompt: string;
  user_prompt: string;
  max_tokens?: number;
  temperature?: number;
}): Promise<AIResult> {
  const { agent_name, authority_level, system_prompt, user_prompt, max_tokens, temperature } = opts;

  // Check cache first
  const cKey = cacheKey(system_prompt, user_prompt);
  const cached = getCached(cKey);
  if (cached) {
    logInference({ agent_name, authority_level, provider: cached.provider as AIProvider, model: cached.model, latency_ms: 0, fallback_used: cached.fallback_used, output_length_tokens: cached.content.length, input_context: user_prompt.substring(0, 100), success: true });
    return { ...cached, latency_ms: 0 };
  }

  const aiOpts = { maxTokens: max_tokens, temperature };

  // Build the provider list (Gemini primary → NVIDIA → OpenRouter →
  // HuggingFace → Groq). All 5 have keys in .env. Gemini + Groq geo-block
  // some regions (400/403) — the chain falls through automatically.
  const allProviders = [
    { name: "gemini", fn: () => callGemini(system_prompt, user_prompt, aiOpts) },
    { name: "nvidia", fn: () => callNVIDIA(system_prompt, user_prompt, aiOpts) },
    { name: "openrouter", fn: () => callOpenRouter(system_prompt, user_prompt, aiOpts) },
    { name: "huggingface", fn: () => callHuggingFace(system_prompt, user_prompt, aiOpts) },
    { name: "groq", fn: () => callGroq(system_prompt, user_prompt, aiOpts) },
  ] as const;

  // ── CONSENSUS LOGIC ──────────────────────────────────────────────────────
  const authority = authority_level;

  if (authority === "A1") {
    // A1 (Advisory): Gemini (best free model) — fallback chain:
    // Gemini → NVIDIA → OpenRouter → HuggingFace → Groq → static
    // (Gemini + Groq geo-block some regions; chain falls through automatically)
    for (const p of allProviders) {
      try {
        const result = await p.fn();
        result.fallback_used = p.name !== "gemini";
        setCached(cKey, result);
        logInference({ agent_name, authority_level, provider: result.provider as AIProvider, model: result.model, latency_ms: result.latency_ms, fallback_used: result.fallback_used, output_length_tokens: result.content.length, input_context: user_prompt.substring(0, 100), success: true });
        return result;
      } catch (e: any) {
        logInference({ agent_name, authority_level, provider: p.name as AIProvider, model: "", latency_ms: 0, fallback_used: true, output_length_tokens: 0, input_context: user_prompt.substring(0, 100), success: false, error: e.message ?? undefined });
        continue;
      }
    }
  } else if (authority === "A2") {
    // A2 (Constraining): 2-model parallel consensus — Gemini + NVIDIA
    // (primary + best secondary gateway). First successful response wins
    // (race condition for speed + redundancy).
    const consensusProviders = [allProviders[0], allProviders[1]]; // gemini + nvidia
    const results = await Promise.allSettled(consensusProviders.map(p => p.fn()));
    for (let i = 0; i < results.length; i++) {
      const r = results[i];
      if (r.status === "fulfilled") {
        const result = r.value;
        result.fallback_used = false;
        setCached(cKey, result);
        logInference({ agent_name, authority_level, provider: result.provider as AIProvider, model: result.model, latency_ms: result.latency_ms, fallback_used: false, output_length_tokens: result.content.length, input_context: user_prompt.substring(0, 100), success: true });
        return result;
      }
      logInference({ agent_name, authority_level, provider: consensusProviders[i].name as AIProvider, model: "", latency_ms: 0, fallback_used: true, output_length_tokens: 0, input_context: user_prompt.substring(0, 100), success: false, error: r.reason?.message ?? undefined });
    }
    // Both consensus providers failed — fall through to fallback chain
  } else {
    // A3 (Escalation) + A4/A5: 5-model parallel consensus — all providers
    // Longest/most-detailed response wins (best comprehensive answer)
    const results = await Promise.allSettled(allProviders.map(p => p.fn()));
    let bestResult: AIResult | null = null;
    let bestLen = 0;
    for (let i = 0; i < results.length; i++) {
      const r = results[i];
      if (r.status === "fulfilled") {
        if (r.value.content.length > bestLen) {
          bestLen = r.value.content.length;
          bestResult = r.value;
        }
        logInference({ agent_name, authority_level, provider: r.value.provider as AIProvider, model: r.value.model, latency_ms: r.value.latency_ms, fallback_used: false, output_length_tokens: r.value.content.length, input_context: user_prompt.substring(0, 100), success: true });
      } else {
        logInference({ agent_name, authority_level, provider: allProviders[i].name as AIProvider, model: "", latency_ms: 0, fallback_used: true, output_length_tokens: 0, input_context: user_prompt.substring(0, 100), success: false, error: r.reason?.message ?? undefined });
      }
    }
    if (bestResult) {
      bestResult.fallback_used = false;
      setCached(cKey, bestResult);
      return bestResult;
    }
  }

  // All providers failed — static fallback
  const fallback = staticFallback(system_prompt, user_prompt);
  logInference({ agent_name, authority_level, provider: "static", model: fallback.model, latency_ms: 0, fallback_used: true, output_length_tokens: fallback.content.length, input_context: user_prompt.substring(0, 100), success: true });
  return fallback;
}

/**
 * Backward-compatible alias for `runAI`. Returns the same `AIResult` shape;
 * kept as a thin wrapper so existing call sites continue to compile after the
 * provider chain switched from OpenAI to OpenRouter.
 */
export async function callAI(opts: {
  agent_name: string;
  authority_level: AuthorityLevel;
  system_prompt: string;
  user_prompt: string;
  max_tokens?: number;
  temperature?: number;
}): Promise<{ content: string; provider: string; model: string; latency_ms: number; fallback_used: boolean }> {
  return runAI(opts);
}

/**
 * Backward-compatible alias for `runAI`, exposing the multi-provider entry
 * point under the name used in higher-level docs.
 */
export async function runMultiProviderAI(opts: {
  agent_name: string;
  authority_level: AuthorityLevel;
  system_prompt: string;
  user_prompt: string;
  max_tokens?: number;
  temperature?: number;
}): Promise<AIResult> {
  return runAI(opts);
}

/**
 * Call a single named provider directly without going through the fallback
 * chain. Used by the `/api/sgtx/ai/providers` POST health-test endpoint to
 * exercise one provider at a time. Throws if the provider name is unknown or
 * the provider call fails.
 */
export async function callProviderByName(
  provider: AIProvider,
  systemPrompt: string,
  userPrompt: string,
  opts: { maxTokens?: number; temperature?: number; model?: string } = {}
): Promise<AIResult> {
  switch (provider) {
    case "groq":
      return callGroq(systemPrompt, userPrompt, opts);
    case "nvidia":
      return callNVIDIA(systemPrompt, userPrompt, opts);
    case "gemini":
      return callGemini(systemPrompt, userPrompt, opts);
    case "openrouter":
      return callOpenRouter(systemPrompt, userPrompt, opts);
    case "huggingface":
      return callHuggingFace(systemPrompt, userPrompt, opts);
    case "static":
      return staticFallback(systemPrompt, userPrompt);
    default:
      throw new Error(`Provider '${provider}' cannot be called directly via callProviderByName`);
  }
}

// ============ AI Provider Status ============

/**
 * Return a snapshot of every provider's availability (key configured) and
 * remaining rate-limit budget for the current 60-second window. Does not
 * perform any network I/O — purely a config + in-memory counter check.
 */
export function getAIProviderStatus(): { provider: string; available: boolean; rateLimitRemaining: number }[] {
  const now = Date.now();
  void now;
  return [
    { provider: "groq", available: !!process.env.GROQ_API_KEY, rateLimitRemaining: RATE_MAX - (rateMap.get("groq")?.count || 0) },
    { provider: "nvidia", available: !!process.env.NVIDIA_API_KEY, rateLimitRemaining: RATE_MAX - (rateMap.get("nvidia")?.count || 0) },
    { provider: "gemini", available: !!process.env.GEMINI_API_KEY, rateLimitRemaining: RATE_MAX - (rateMap.get("gemini")?.count || 0) },
    { provider: "openrouter", available: !!process.env.OPENROUTER_API_KEY, rateLimitRemaining: RATE_MAX - (rateMap.get("openrouter")?.count || 0) },
    { provider: "huggingface", available: !!(process.env.HUGGINGFACE_API_KEY || process.env.HUGGINGFACE_JUSTICEOS_API_KEY), rateLimitRemaining: RATE_MAX - (rateMap.get("huggingface")?.count || 0) },
    { provider: "static", available: true, rateLimitRemaining: Infinity },
  ];
}

/**
 * Lightweight health map for all 5 consensus providers. Reports whether each
 * provider's API key is configured and (for live providers) whether it is
 * currently considered available. Does NOT perform any network I/O — use the
 * `/api/sgtx/ai/providers?health=true` endpoint for a live probe.
 */
export function getProviderHealth(): {
  groq: { available: boolean; keyConfigured: boolean; model: string };
  nvidia: { available: boolean; keyConfigured: boolean; model: string };
  gemini: { available: boolean; keyConfigured: boolean; model: string };
  openrouter: { available: boolean; keyConfigured: boolean; models: string[] };
  huggingface: { available: boolean; keyConfigured: boolean; model: string };
  static: { available: true };
} {
  const groqKey = !!process.env.GROQ_API_KEY;
  const nvidiaKey = !!process.env.NVIDIA_API_KEY;
  const geminiKey = !!process.env.GEMINI_API_KEY;
  const openrouterKey = !!process.env.OPENROUTER_API_KEY;
  const hfKey = !!(process.env.HUGGINGFACE_API_KEY || process.env.HUGGINGFACE_JUSTICEOS_API_KEY);
  return {
    groq: { available: groqKey, keyConfigured: groqKey, model: process.env.GROQ_MODEL || "llama-3.3-70b-versatile" },
    nvidia: { available: nvidiaKey, keyConfigured: nvidiaKey, model: process.env.NVIDIA_MODEL || "meta/llama-3.2-90b-vision-instruct" },
    gemini: { available: geminiKey, keyConfigured: geminiKey, model: process.env.GEMINI_MODEL || "gemini-3.8-flash" },
    openrouter: {
      available: openrouterKey,
      keyConfigured: openrouterKey,
      models: ["xingchen-agi/xing4.0-29b-a4b:free", "openrouter/free", "anthropic/claude-3.5-sonnet", "openai/gpt-4o"],
    },
    huggingface: { available: hfKey, keyConfigured: hfKey, model: process.env.HUGGINGFACE_MODEL || "meta-llama/Llama-3.1-8B-Instruct" },
    static: { available: true },
  };
}
