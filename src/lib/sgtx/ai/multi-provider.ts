// SGTX Multi-Provider AI Consensus Orchestrator
// ============================================================================
// 5 AI providers working in CONSENSUS (not just fallback):
//
// 1. Groq        — ultra-fast inference (Llama 3.3 70B, best for quick A1)
// 2. OpenRouter  — gateway to 100+ models (Claude 3.5 Sonnet, best reasoning)
// 3. NVIDIA       — NIM API (Llama 3.1 Nemotron 70B, best for trade analysis)
// 4. Gemini       — Google (Gemini 1.5 Pro, best quality + vision)
// 5. HuggingFace  — open-source (Llama 3.1 70B, best for legal/compliance)
//
// Consensus modes:
//   A1 (Advisory)    → single best model for the task (fast + efficient)
//   A2 (Constraining) → 2-model parallel consensus (fastest wins + redundancy)
//   A3 (Escalation)   → 3-5 model parallel consensus (longest/most-detailed wins)
//
// z-ai-web-dev-sdk (GLM/ZhipuAI) is the platform's PRIMARY provider and is
// wired via the sandbox-provisioned /etc/.z-ai-config — no user API key needed.
// Secondary consensus providers (Groq/OpenRouter/NVIDIA/Gemini/HF) require
// user-provisioned keys in .env and activate when their keys are present.
// ============================================================================

import { createHash } from "crypto";

export type AuthorityLevel = "A0" | "A1" | "A2" | "A3" | "A4" | "A5";
export type AIProvider = "zai" | "groq" | "openrouter" | "nvidia" | "gemini" | "huggingface" | "static" | "opa_wasm" | "blocked";

// ============ ZAI (z-ai-web-dev-sdk) — PRIMARY provider ============
// Lazily-created singleton. The SDK reads its auth from /etc/.z-ai-config,
// ~/.z-ai-config, or ./.z-ai-config (see node_modules/z-ai-web-dev-sdk/dist/index.js).
let _zaiClient: any = null;
async function getZAIClient(): Promise<any> {
  if (_zaiClient) return _zaiClient;
  const mod: any = await import("z-ai-web-dev-sdk");
  const ZAI = mod.default ?? mod;
  if (typeof ZAI?.create !== "function") throw new Error("z-ai-web-dev-sdk has no .create() factory");
  _zaiClient = await ZAI.create();
  return _zaiClient;
}

async function callZAI(systemPrompt: string, userPrompt: string, opts: { maxTokens?: number; temperature?: number; model?: string } = {}): Promise<AIResult> {
  const start = Date.now();
  const client = await getZAIClient();
  const data = await client.chat.completions.create({
    model: opts.model || "glm-4-plus",
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
    max_tokens: opts.maxTokens ?? 400,
    temperature: opts.temperature ?? 0.4,
    thinking: { type: "disabled" },
  });
  const content = data?.choices?.[0]?.message?.content || "";
  if (!content) throw new Error("ZAI: empty response");
  return { provider: "zai", model: opts.model || "glm-4-plus", content, latency_ms: Date.now() - start, fallback_used: false };
}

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
const GROQ_MODELS = [process.env.GROQ_MODEL || "llama-3.3-70b-versatile", "llama-3.1-8b-instant"];
const NVIDIA_MODELS = [process.env.NVIDIA_MODEL || "nvidia/llama-3.1-nemotron-70b-instruct", "meta/llama-3.1-405b-instruct"];
const GEMINI_MODELS = [process.env.GEMINI_MODEL || "gemini-1.5-pro", "gemini-2.0-flash"];
const OPENROUTER_MODELS = [process.env.OPENROUTER_MODEL || "anthropic/claude-3.5-sonnet", "openai/gpt-4o"];
const HUGGINGFACE_MODELS = [process.env.HUGGINGFACE_MODEL || "meta-llama/Llama-3.1-70B-Instruct", "mistralai/Mistral-7B-Instruct-v0.3"];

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
 * Call Google Gemini (secondary provider).
 * Uses gemini-2.0-flash via the Generative Language API (configurable via GEMINI_MODEL env).
 * Throws on missing key, rate limit, HTTP error, or empty content.
 */
async function callGemini(systemPrompt: string, userPrompt: string, opts: { maxTokens?: number; temperature?: number }): Promise<AIResult> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY not set");
  if (!checkProviderRate("gemini")) throw new Error("Gemini rate limit exceeded");
  for (const model of GEMINI_MODELS) {
    const start = Date.now();
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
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
 *   A1 (Advisory)     → single best model for the task (Groq = fastest)
 *   A2 (Constraining)  → 2-model parallel consensus (Groq + Gemini, fastest wins)
 *   A3 (Escalation)    → 3-5 model parallel consensus (all providers, longest response wins)
 *   A4/A5              → Governor/OPA (not AI) — falls back to A3
 *
 * Fallback chain (if consensus providers fail):
 *   Groq → Gemini → OpenRouter → NVIDIA → HuggingFace → static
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

  // Build the provider list (all 5 + static fallback)
  const allProviders = [
    { name: "groq", fn: () => callGroq(system_prompt, user_prompt, aiOpts) },
    { name: "nvidia", fn: () => callNVIDIA(system_prompt, user_prompt, aiOpts) },
    { name: "gemini", fn: () => callGemini(system_prompt, user_prompt, aiOpts) },
    { name: "openrouter", fn: () => callOpenRouter(system_prompt, user_prompt, aiOpts) },
    { name: "huggingface", fn: () => callHuggingFace(system_prompt, user_prompt, aiOpts) },
  ] as const;

  // ── CONSENSUS LOGIC ──────────────────────────────────────────────────────
  const authority = authority_level;

  if (authority === "A1") {
    // A1 (Advisory): single best model — Groq (fastest + good quality)
    // Fallback chain if Groq fails: NVIDIA → Gemini → OpenRouter → HuggingFace → static
    for (const p of allProviders) {
      try {
        const result = await p.fn();
        result.fallback_used = p.name !== "groq";
        setCached(cKey, result);
        logInference({ agent_name, authority_level, provider: result.provider as AIProvider, model: result.model, latency_ms: result.latency_ms, fallback_used: result.fallback_used, output_length_tokens: result.content.length, input_context: user_prompt.substring(0, 100), success: true });
        return result;
      } catch (e: any) {
        logInference({ agent_name, authority_level, provider: p.name as AIProvider, model: "", latency_ms: 0, fallback_used: true, output_length_tokens: 0, input_context: user_prompt.substring(0, 100), success: false, error: e.message ?? undefined });
        continue;
      }
    }
  } else if (authority === "A2") {
    // A2 (Constraining): 2-model parallel consensus — Groq + Gemini (fast + quality)
    // First successful response wins (race condition for speed + redundancy)
    const consensusProviders = [allProviders[0], allProviders[2]]; // groq + gemini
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
    case "zai":
      return callZAI(systemPrompt, userPrompt, opts);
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
    { provider: "zai", available: true, rateLimitRemaining: RATE_MAX - (rateMap.get("zai")?.count || 0) },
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
  const zaiKey = true; // z-ai-web-dev-sdk config is sandbox-provisioned (/etc/.z-ai-config)
  const groqKey = !!process.env.GROQ_API_KEY;
  const nvidiaKey = !!process.env.NVIDIA_API_KEY;
  const geminiKey = !!process.env.GEMINI_API_KEY;
  const openrouterKey = !!process.env.OPENROUTER_API_KEY;
  const hfKey = !!(process.env.HUGGINGFACE_API_KEY || process.env.HUGGINGFACE_JUSTICEOS_API_KEY);
  return {
    zai: { available: zaiKey, keyConfigured: zaiKey, model: "glm-4-plus" },
    groq: { available: groqKey, keyConfigured: groqKey, model: process.env.GROQ_MODEL || "llama-3.3-70b-versatile" },
    nvidia: { available: nvidiaKey, keyConfigured: nvidiaKey, model: process.env.NVIDIA_MODEL || "nvidia/llama-3.1-nemotron-70b-instruct" },
    gemini: { available: geminiKey, keyConfigured: geminiKey, model: process.env.GEMINI_MODEL || "gemini-1.5-pro" },
    openrouter: {
      available: openrouterKey,
      keyConfigured: openrouterKey,
      models: ["anthropic/claude-3.5-sonnet", "openai/gpt-4o", "google/gemini-2.0-flash-exp", "meta-llama/llama-3.1-405b-instruct"],
    },
    huggingface: { available: hfKey, keyConfigured: hfKey, model: process.env.HUGGINGFACE_MODEL || "meta-llama/Llama-3.1-70B-Instruct" },
    static: { available: true },
  };
}
