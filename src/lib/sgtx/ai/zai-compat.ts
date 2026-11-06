// @ts-nocheck
// ═══════════════════════════════════════════════════════════════════════════════
// SGTX AI COMPATIBILITY SHIM — routes chat to the 3-provider free consensus
// ═══════════════════════════════════════════════════════════════════════════════
// z.ai (z-ai-web-dev-sdk) was REMOVED in session-7 per user directive. This shim
// preserves the `create() → client.chat.completions.create()` API surface that
// downstream modules (web-fallback-adapter, generate-country-data, etc.) still
// import, but routes every chat call through runAI() in multi-provider.ts —
// the NVIDIA → OpenRouter → HuggingFace → static consensus.
//
// NOTE: the old z-ai-web-dev-sdk also exposed `web_search` + `page_reader` tools.
// Those are NOT reimplemented here (the consensus LLM providers don't offer
// built-in web tools). Callers that invoke those methods get `undefined` and
// must handle it gracefully (the web-fallback-adapter already does).
// ═══════════════════════════════════════════════════════════════════════════════

import { runAI } from "./multi-provider";

interface ZAICompatClient {
  chat: {
    completions: {
      create: (body: {
        messages: Array<{ role: string; content: string }>;
        max_tokens?: number;
        temperature?: number;
        thinking?: { type: string };
      }) => Promise<{
        choices: Array<{
          message: { content: string; role: string };
          finish_reason: string;
          index: number;
        }>;
        usage: { prompt_tokens: number; completion_tokens: number; total_tokens: number };
      }>;
    };
  };
}

/**
 * Create a compatibility client that routes to the 5-provider consensus system.
 * Mirrors the z-ai-web-dev-sdk's create() API exactly.
 */
export async function create(): Promise<ZAICompatClient> {
  return {
    chat: {
      completions: {
        create: async (body) => {
          const systemMsg = body.messages?.find((m: any) => m.role === "system")?.content || "";
          const userMsg = body.messages?.filter((m: any) => m.role === "user").map((m: any) => m.content).join("\n") || "";

          const result = await runAI({
            agent_name: "zai-compat-shim",
            authority_level: "A1",
            system_prompt: systemMsg,
            user_prompt: userMsg,
            max_tokens: body.max_tokens,
            temperature: body.temperature,
          });

          return {
            choices: [
              {
                message: { content: result.content, role: "assistant" },
                finish_reason: "stop",
                index: 0,
              },
            ],
            usage: {
              prompt_tokens: Math.ceil(userMsg.length / 4),
              completion_tokens: Math.ceil(result.content.length / 4),
              total_tokens: Math.ceil((userMsg.length + result.content.length) / 4),
            },
          };
        },
      },
    },
  };
}

// Default export for `import ZAI from "..."` syntax
const ZAICompat = { create };
export default ZAICompat;
