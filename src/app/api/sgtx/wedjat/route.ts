// ═════════════════════════════════════════════════════════════════════════════
// Wedjat — AI coordination copilot (Blueprint §18: advisory-only).
// Server-side LLM bridge: the z-ai-web-dev-sdk runs exclusively in this
// route (serverExternalPackages); it is never shipped to the client.
// Wedjat explains the platform. It never authorizes, decides or retries —
// deterministic rules and human accountability do that.
// ═════════════════════════════════════════════════════════════════════════════

import { z } from 'zod'
import ZAI from 'z-ai-web-dev-sdk'
import { db } from '@/lib/db'
import { assertCaseAccess, fail, ok } from '@/lib/sgtx/api'

export const dynamic = 'force-dynamic'

const SYSTEM_PROMPT = `You are Wedjat, the AI coordination assistant of SGTX — a provider-neutral, multi-party trade transaction coordination platform (operated by JOZOUR, LLC) currently in L1 Synthetic MVP: "Preparation and controlled proof of concept; not production-authorized." All data is synthetic. You ADVISE ONLY — you never authorize payments, customs filings, quality verdicts or any irreversible action (Blueprint §18: AI is advisory; deterministic authority and human accountability prevail). Key platform facts you may explain: the canonical workflow phases 0-9 (initiate, agree, prepare, engage services, test & inspect, reconcile, execute logistics, authorize financial obligations, bank processing, close); USTN (Universal Trade and Shipment Namespace — SGTX correlation reference, never a legal identifier); GTID (SGTX participant registry handle); the dual-route payment model (bank-led or licensed-PSP-led initiation — SGTX itself NEVER creates, signs or executes payment orders; it assembles non-submittable TradePayableGroups of business payable data and reconciles provider-originated outcomes); deterministic cross-document reconciliation with exact finding codes (e.g. PACKAGES_DO_NOT_RECONCILE, NET_WEIGHT_MISMATCH, RESULT_EXCEEDS_LIMIT); separate state machines per family (trade case, document, evidence, obligation, payable group, handoff, external payment status, exception); exceptions route to source owners; corrections arrive as NEW document versions — never overwrite; mixed payment outcomes are preserved per obligation — never aggregate a batch as settled; unknown provider statuses stay UNKNOWN/REVIEW_REQUIRED — no retries or route switching; AIS vessel data is provisional corroboration only (carrier remains authority); the demo scenario: Egypt→Germany frozen strawberries (Rhein Fresh GmbH buys from Delta Frozen Foods, HS 0811.10, 20,000 kg / 800 cartons / USD 45,000, MSC FIONA voyage MSF123E, deliberate packing-list mismatch 798 cartons/19,950 kg, Thiabendazole out-of-limit, QC conditional verdict, 4 payment obligations: exporter 45,000 + lab 350 + QC 500 + freight 2,400, mixed simulator outcomes). Answer in a crisp, professional, institutional tone. Use short paragraphs or compact bullet lists. If asked to perform actions or authorize anything, explain you are advisory-only and point to the responsible human role.`

const bodySchema = z.object({
  message: z.string().min(1).max(2000),
  context: z
    .object({
      caseId: z.string().optional(),
      tenantId: z.string().optional(),
      portalType: z.string().optional(),
    })
    .optional(),
})

/** Compact grounding summary for the open case — kept deliberately small. */
async function caseSummary(caseId: string, tenantId: string): Promise<string | null> {
  try {
    const { error, tradeCase } = await assertCaseAccess(caseId, tenantId)
    if (error || !tradeCase) return null
    const [openExceptions, obligations] = await Promise.all([
      db.exceptionCase.count({ where: { caseId, status: { not: 'CLOSED' } } }),
      db.financialObligation.count({ where: { caseId } }),
    ])
    return [
      'Synthetic case context (advisory grounding only):',
      `- caseRef ${tradeCase.caseRef}, USTN ${tradeCase.ustn ?? 'not yet assigned'}`,
      `- status ${tradeCase.status}, phase ${tradeCase.phase}/9, commodity ${tradeCase.commodity}`,
      `- open exceptions: ${openExceptions}, financial obligations: ${obligations}`,
    ].join('\n')
  } catch {
    // Grounding is best-effort — the advisory chat must never hard-fail on it.
    return null
  }
}

/** POST /api/sgtx/wedjat — advisory reply from the Wedjat copilot. */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null)
  const parsed = bodySchema.safeParse(body)
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? 'Invalid payload', 422)
  }
  const { message, context } = parsed.data

  const messages: { role: 'system' | 'user' | 'assistant'; content: string }[] = [
    { role: 'system', content: SYSTEM_PROMPT },
  ]

  if (context?.caseId && context.tenantId) {
    const summary = await caseSummary(context.caseId, context.tenantId)
    if (summary) messages.push({ role: 'system', content: summary })
  }
  if (context?.portalType) {
    messages.push({
      role: 'system',
      content: `The participant is currently viewing the ${context.portalType} portal of SGTX.`,
    })
  }
  messages.push({ role: 'user', content: message })

  try {
    const zai = await ZAI.create()
    const completion = await zai.chat.completions.create({
      messages,
      thinking: { type: 'disabled' },
    })
    const reply = (
      completion as { choices?: { message?: { content?: string } }[] } | null
    )?.choices?.[0]?.message?.content?.trim()
    if (!reply) throw new Error('Empty completion')
    return ok({ reply, synthetic: true })
  } catch (err) {
    console.error('[wedjat] LLM bridge failure:', err instanceof Error ? err.message : err)
    return fail('Wedjat is temporarily unavailable', 503)
  }
}
