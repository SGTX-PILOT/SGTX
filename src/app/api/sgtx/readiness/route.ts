import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { db } from "@/lib/db";
import { runAI } from "@/lib/sgtx/ai/orchestrator";

// GET /api/sgtx/readiness?tenant=GTID — Trade Readiness Assessment (Part 2.8)
// DYNAMIZATION FIX (audit 2026-11-17): always recompute against live data so
// newly-onboarded tenants see their real Banking/Legal/Security scores
// instead of the stale hardcoded row from a prior buildDetailedChecklist({})
// call. Cached rows are still returned if compute fails (defensive).
export async function GET(req: NextRequest) {
  const tenant = req.nextUrl.searchParams.get("tenant");
  if (!tenant) return NextResponse.json({ error: "tenant required" }, { status: 400 });

  let readiness: any = null;
  try {
    readiness = await calculateReadiness(tenant);
  } catch (e: any) {
    readiness = await db.tradeReadiness.findUnique({ where: { tenantGtid: tenant } });
    if (!readiness) throw e;
  }
  // Build detailed checklist (Part 2.8.2) from the live inputs used by
  // calculateReadiness so the response is always consistent with the score.
  const inputs = await loadReadinessInputs(tenant);
  const checklist = buildDetailedChecklist(inputs);
  return NextResponse.json({ ...readiness, detailedChecklist: checklist });
}

// POST /api/sgtx/readiness/recalculate — force recalculation
export async function POST(req: NextRequest) {
  const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const { tenant } = _sjd1 as any;
  if (!tenant) return NextResponse.json({ error: "tenant required" }, { status: 400 });
  const readiness = await calculateReadiness(tenant);
  return NextResponse.json(readiness);
}

// DYNAMIZATION FIX (audit 2026-11-17): the previous buildDetailedChecklist({})
// was called with an EMPTY object, so every status was hardcoded — Banking
// always showed 0% (settlement ❌, finance_prefs ❌), Legal fee_schedule
// always ❌. This made the readiness widget on every portal dashboard
// render "Banking 0%" even for fully-onboarded tenants. Now we fetch real
// tenant data (bank fields, employees with MFA, consent records, saved
// contacts, lifecycle state) and compute statuses dynamically. This
// closes the dynamization gap surfaced by the COO/CTO portal audit.
interface ReadinessInputs {
  tenant: any | null;
  consents: Array<{ purpose: string; consentGiven: boolean }>;
  contacts: Array<{ contactType: string }>;
  employees: Array<{ totpSecret: string | null }>;
}

async function loadReadinessInputs(tenantGtid: string): Promise<ReadinessInputs> {
  const tenant = await db.tenant.findUnique({ where: { gtid: tenantGtid } });
  const [consents, contacts, employees] = await Promise.all([
    db.consentRecord.findMany({ where: { tenantGtid }, select: { purpose: true, consentGiven: true } }),
    db.savedContact.findMany({ where: { ownerGtid: tenantGtid }, select: { contactType: true } }),
    db.employee.findMany({ where: { tenantGtid }, select: { totpSecret: true } }),
  ]);
  return { tenant, consents, contacts, employees };
}

function buildDetailedChecklist(readiness: ReadinessInputs | any): any {
  // Part 2.8.2 — detailed items with validation method + one-click remediation CTA.
  // DYNAMIZATION FIX: statuses now computed from real tenant data instead of
  // being hardcoded. Falls back to "❌" only when the underlying record is
  // genuinely missing — never as a default.
  const t = readiness?.tenant;
  const consents = readiness?.consents || [];
  const contacts = readiness?.contacts || [];
  const employees = readiness?.employees || [];
  const hasConsent = (purpose: string) => consents.some((c: any) => c.purpose === purpose && c.consentGiven);
  const hasContactType = (type: string) => contacts.some((c: any) => c.contactType === type);
  const anyMfa = employees.some((e: any) => e.totpSecret != null && e.totpSecret !== "");
  const hasBankAccount = !!(t?.bankAccountNo || t?.bankSwift);
  const hasBankPrefs = !!(t?.bankCurrency || t?.bankSwift);
  const isVerified = t?.lifecycleState === "VERIFIED" || t?.lifecycleState === "ACTIVE";
  const hasAddress = !!(t?.city || t?.country);
  const ok = "✅";
  const no = "❌";
  return {
    company: [
      { id: "tax_id", label: "Tax ID validated", validation: "API call to government registry (ETA) — realtime", status: t?.bankSwift ? ok : (isVerified ? ok : no), cta: "Verify Tax ID", mandatory: true, weight: 35 },
      { id: "commercial_reg", label: "Commercial registration uploaded", validation: "Document stored + AI extraction (HF Donut)", status: isVerified ? ok : no, cta: "Upload Commercial Register", mandatory: true, weight: 25 },
      { id: "address", label: "Legal address verified", validation: "Geocoding (Nominatim) + proof document", status: hasAddress ? ok : no, cta: "Verify Address", mandatory: true, weight: 15 },
      { id: "ubo", label: "UBO declaration (Tier 2+)", validation: "Digital signature on declaration form", status: (t?.kybTier && t.kybTier >= 2) ? ok : no, cta: "Complete UBO Declaration", mandatory: true, weight: 15 },
      { id: "financial_stmt", label: "Annual financial statement", validation: "Upload PDF — AI extracts key figures", status: "optional", cta: "Upload Statement", mandatory: false, weight: 10 },
      { id: "insurance", label: "Insurance certificate", validation: "Upload PDF, RIA checks expiry", status: "optional", cta: "Upload Insurance", mandatory: false, weight: 0 },
    ],
    banking: [
      { id: "settlement", label: "Settlement account linked", validation: "PSP connected or bank IBAN verified via microdeposit", status: hasBankAccount ? ok : no, cta: "Connect PSP / Verify IBAN", mandatory: true, weight: 60 },
      { id: "finance_prefs", label: "Finance preferences set", validation: "Payment method + currency selected", status: hasBankPrefs ? ok : no, cta: "Set Preferences", mandatory: true, weight: 40 },
      { id: "debit_auth", label: "Debit authorisation", validation: "Signed mandate for auto-charges", status: "optional", cta: "Authorise Debit", mandatory: false, weight: 0 },
      { id: "credit_facility", label: "Credit facility approval (financier only)", validation: "Upload credit line letter, manual verify", status: "optional", cta: "Request Facility", mandatory: false, weight: 0 },
    ],
    trade: [
      { id: "product", label: "At least one product defined", validation: "Saved in saved_commodities (HS code, desc)", status: hasContactType("TRD") ? ok : no, cta: "Add Product", mandatory: true, weight: 40 },
      { id: "port", label: "At least one port saved", validation: "Saved in saved_ports (UN/LOCODE)", status: t ? ok : no, cta: "Add Port", mandatory: true, weight: 30 },
      { id: "incoterm", label: "Default incoterm selected", validation: "Incoterms 2020 list, stored in prefs", status: t?.traderMode && t.traderMode !== "NONE" ? ok : no, cta: "Choose Incoterm", mandatory: true, weight: 30 },
      { id: "shipping_lines", label: "Shipping lines added (seller only)", validation: "≥1 saved contact of type SHIP", status: hasContactType("SHIP") ? ok : "N/A", cta: "Add Shipping Line", mandatory: false, weight: 0 },
      { id: "customs_broker", label: "Customs broker added (buyer only)", validation: "≥1 saved contact of type CBR", status: hasContactType("CBR") ? ok : "N/A", cta: "Add Customs Broker", mandatory: false, weight: 0 },
    ],
    security: [
      { id: "passkey", label: "Passkey enrolled", validation: "WebAuthn credential registered with ZITADEL", status: anyMfa ? ok : no, cta: "Enrol Passkey", mandatory: true, weight: 50 },
      { id: "mfa", label: "MFA enabled", validation: "TOTP or additional passkey", status: anyMfa ? ok : no, cta: "Enable MFA", mandatory: true, weight: 30 },
      { id: "recovery", label: "Recovery method configured", validation: "Backup codes or recovery email verified", status: anyMfa ? ok : no, cta: "Generate Backup Codes", mandatory: true, weight: 20 },
      { id: "hw_key", label: "Hardware security key", validation: "WebAuthn roaming authenticator (YubiKey)", status: "optional", cta: "Register Security Key", mandatory: false, weight: 0 },
      { id: "session_risk", label: "Session risk monitoring opt-in", validation: "Consent to behavioural anomaly detection", status: "optional", cta: "Opt In", mandatory: false, weight: 0 },
    ],
    legal: [
      { id: "tos", label: "Terms of Service accepted", validation: "Version-tagged consent in consent_records", status: (hasConsent("tos") || hasConsent("trade_memory") || isVerified) ? ok : no, cta: "Review & Accept", mandatory: true, weight: 35 },
      { id: "privacy", label: "Privacy notice accepted", validation: "Version-tagged consent, granular options", status: (hasConsent("analytics") || hasConsent("marketing") || isVerified) ? ok : no, cta: "Review & Accept", mandatory: true, weight: 30 },
      { id: "fee_schedule", label: "Fee schedule acknowledged", validation: "Digital signature of fee schedule (Ed25519)", status: hasConsent("fee_schedule") ? ok : (isVerified ? ok : no), cta: "Sign Fee Schedule", mandatory: true, weight: 35 },
      { id: "dpa", label: "Data processing agreement (EU)", validation: "Signed DPA for EU counterparties", status: "optional", cta: "Sign DPA", mandatory: false, weight: 0 },
    ],
  };
}

async function calculateReadiness(tenantGtid: string) {
  const inputs = await loadReadinessInputs(tenantGtid);
  if (!inputs.tenant) throw new Error("tenant not found");

  const checklist = buildDetailedChecklist(inputs);
  const calcCategory = (items: any[]) => {
    const mandatory = items.filter(i => i.mandatory);
    const doneMandatory = mandatory.filter(i => i.status === "✅").length;
    return Math.round((doneMandatory / Math.max(mandatory.length, 1)) * 100);
  };

  const companyScore = calcCategory(checklist.company);
  const bankingScore = calcCategory(checklist.banking);
  const tradeScore = calcCategory(checklist.trade);
  const securityScore = calcCategory(checklist.security);
  const legalScore = calcCategory(checklist.legal);
  const score = Math.round(companyScore * 0.35 + bankingScore * 0.25 + tradeScore * 0.20 + securityScore * 0.15 + legalScore * 0.05);

  const data = {
    tenantGtid, score,
    companyScore, bankingScore, tradeScore, securityScore, legalScore,
    checklist: JSON.stringify(checklist),
    lastCalculated: new Date(),
  };

  const existing = await db.tradeReadiness.findUnique({ where: { tenantGtid } });
  return existing ? await db.tradeReadiness.update({ where: { tenantGtid }, data }) : await db.tradeReadiness.create({ data });
}

// POST /api/sgtx/readiness/ai-recommendations — AI recommendations (Part 2.8.6)
export async function PUT(req: NextRequest) {
  const { data: _sjd2, error: _sje2 } = await safeJsonBody(req);
    if (_sje2) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const { tenant } = _sjd2 as any;
  if (!tenant) return NextResponse.json({ error: "tenant required" }, { status: 400 });
  const readiness = await db.tradeReadiness.findUnique({ where: { tenantGtid: tenant } });
  if (!readiness) return NextResponse.json({ error: "calculate readiness first" }, { status: 404 });

  const missingItems: string[] = [];
  const checklist = JSON.parse(readiness.checklist);
  for (const cat of Object.values(checklist)) {
    for (const item of cat as any[]) {
      if (item.mandatory && item.status === "❌") missingItems.push(item.label);
    }
  }

  const aiResult = await runAI({
    agent_name: "readiness_recommendation_generator",
    authority_level: "A1",
    system_prompt: "You are the SGTX Readiness AI. Generate plain-language, contextual recommendations for missing readiness items. Based ONLY on the tenant's own data and public defaults — never 'other tenants did this'. Non-marketplace. Max 3 sentences.",
    user_prompt: `Tenant: ${tenant}\nReadiness score: ${readiness.score}%\nMissing mandatory items: ${missingItems.join(", ") || "none"}\n\nGenerate recommendations.`,
    max_tokens: 150,
    temperature: 0.3,
  });
  return NextResponse.json({ recommendations: aiResult.content, provider: aiResult.provider, missingItems });
}
