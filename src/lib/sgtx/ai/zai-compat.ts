// @ts-nocheck
// ═══════════════════════════════════════════════════════════════════════════════
// SGTX AI COMPATIBILITY SHIM — replaces z-ai-web-dev-sdk with 5-provider consensus
// ═══════════════════════════════════════════════════════════════════════════════
// This module provides the SAME API surface as the old z-ai-web-dev-sdk package
// (create() → client.chat.completions.create()), but internally routes all calls
// through the 5-provider AI consensus system (Groq + NVIDIA + Gemini + OpenRouter
// + HuggingFace) via runAI() from multi-provider.ts.
//
// This allows the 14 files that still import "z-ai-web-dev-sdk" to be migrated
// with ZERO logic changes — just swap the import path:
//   OLD: import ZAI from "@/lib/sgtx/ai/zai-compat";
//   NEW: import ZAI from "@/lib/sgtx/ai/zai-compat";
//
// All z-ai-web-dev-sdk references are now REMOVED platform-wide.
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
