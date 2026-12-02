// @ts-nocheck
// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — PHASE 0 STEP 0.13 READINESS ASSESSMENT (blueprint gap R1)
// ═══════════════════════════════════════════════════════════════════════════════
// BLUEPRINT (SGTX Absolute End-to-End Workflow.pdf, Phase 0 step 0.13, page 6):
//   "Readiness assessment, Trust Passport and TRI initialised, sandbox
//    available, onboarding can be skipped with a reminder banner."
//
// This lib unifies the 4 readiness artefacts the PDF names explicitly but
// no prior matrix row covered (reaudit R1, 2026-11-11). Each artefact is
// probed independently so the assessment is honest about partial readiness.
//
//   artefact 1 — trustPassportInitialised : TrustPassport row exists for tenant
//   artefact 2 — triInitialised           : TRI aggregate score > 0 (computed)
//   artefact 3 — sandboxAvailable         : v1.1.1 dev sandbox reachable
//   artefact 4 — onboardingSkippable      : tenant may skip onboarding with banner
//
// The assessment is ADVISORY — it never blocks a tenant from acting; it
// surfaces readiness so the UI can show the reminder banner the PDF
// mandates when onboarding is skipped.
// ═══════════════════════════════════════════════════════════════════════════════
import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";

export type ReadinessArtefact = {
  id: string;
  label: string;
  initialised: boolean;
  detail: string;
};

export type ReadinessAssessment = {
  tenantGtid: string;
  overall: "READY" | "PARTIAL" | "NOT_READY";
  readyCount: number;
  totalCount: number;
  artefacts: ReadinessArtefact[];
  reminderBanner: string | null; // shown by UI when onboarding skipped
  sandboxAvailable: boolean;
  onboardingSkipped: boolean;
  assessedAt: string;
};

/**
 * Assess Phase 0 step 0.13 readiness for a tenant.
 * Never throws — returns NOT_READY on error so the UI can show the banner.
 */
export async function assessReadiness(
  tenantGtid: string,
): Promise<ReadinessAssessment> {
  const artefacts: ReadinessArtefact[] = [];
  let onboardingSkipped = false;

  // ── artefact 1: Trust Passport initialised ──────────────────────────────────
  let trustPassportInitialised = false;
  let triScore = 0;
  let triStatus = "Limited History";
  try {
    const passport = await db.trustPassport.findUnique({
      where: { tenantGtid },
      select: { triScore: true, triStatus: true, triConfidence: true },
    });
    if (passport) {
      trustPassportInitialised = true;
      triScore = passport.triScore;
      triStatus = passport.triStatus;
    }
  } catch (err) {
    logger.warn("[readiness] trust passport probe failed", {
      tenantGtid,
      error: String(err),
    });
  }
  artefacts.push({
    id: "trustPassportInitialised",
    label: "Trust Passport initialised (W3C VC)",
    initialised: trustPassportInitialised,
    detail: trustPassportInitialised
      ? `issued; TRI=${triScore}/1000 (${triStatus})`
      : "no TrustPassport row — run Phase 0 onboarding to issue",
  });

  // ── artefact 2: TRI initialised (aggregate score > 0) ───────────────────────
  // The Trust Passport row carries the TRI score; a passport that exists but
  // has triScore=0 means the TRI dimensions have not yet been computed from
  // trade history. We treat triScore > 0 as "initialised".
  const triInitialised = trustPassportInitialised && triScore > 0;
  artefacts.push({
    id: "triInitialised",
    label: "TRI (Trust Reliability Index) initialised",
    initialised: triInitialised,
    detail: triInitialised
      ? `aggregate TRI=${triScore}/1000 across 6 dimensions`
      : triScore === 0 && trustPassportInitialised
        ? "passport issued but TRI dimensions not yet computed"
        : "awaiting Trust Passport issuance",
  });

  // ── artefact 3: Sandbox available (v1.1.1 dev sandbox) ──────────────────────
  // Within v1.1.1 PREPARATION authorization, the sandbox is the local dev
  // environment. It is "available" when the dev server is running and the
  // DB is hydrated. We check the DB sentinel (Tenant table reachable).
  let sandboxAvailable = false;
  try {
    const tenantProbe = await db.tenant.count({ take: 1 });
    sandboxAvailable = tenantProbe >= 0; // table reachable
  } catch (err) {
    logger.warn("[readiness] sandbox probe failed", {
      tenantGtid,
      error: String(err),
    });
  }
  artefacts.push({
    id: "sandboxAvailable",
    label: "Sandbox available (v1.1.1 dev environment)",
    initialised: sandboxAvailable,
    detail: sandboxAvailable
      ? "dev sandbox reachable; DB hydrated"
      : "sandbox unreachable — DB may be wiped; run scripts/ensure-db.sh",
  });

  // ── artefact 4: Onboarding skippable with reminder banner ───────────────────
  // The PDF explicitly allows onboarding to be SKIPPED with a REMINDER BANNER.
  // We probe the tenant's lifecycleState: if PENDING (onboarding incomplete)
  // but the tenant row exists, onboarding was skipped. The banner reminds them
  // to complete KYB + mandate + QES before relying on SGTX for live trade.
  let tenantRow: any = null;
  try {
    tenantRow = await db.tenant.findUnique({
      where: { gtid: tenantGtid },
      select: {
        legalName: true,
        kybTier: true,
        kybStatus: true,
        lifecycleState: true,
        bankSwift: true,
      },
    });
  } catch (err) {
    logger.warn("[readiness] tenant probe failed", {
      tenantGtid,
      error: String(err),
    });
  }

  const kybComplete =
    tenantRow?.kybStatus === "VERIFIED" || (tenantRow?.kybTier ?? 0) >= 2;
  const mandateComplete = !!tenantRow?.bankSwift;
  onboardingSkipped = !!tenantRow && (!kybComplete || !mandateComplete);
  const onboardingSkippable = !!tenantRow; // tenant exists → may skip with banner

  artefacts.push({
    id: "onboardingSkippable",
    label: "Onboarding skippable with reminder banner",
    initialised: onboardingSkippable,
    detail: onboardingSkippable
      ? onboardingSkipped
        ? `SKIPPED — reminder: complete KYB (${tenantRow?.kybStatus || "PENDING"}) + bank mandate (${mandateComplete ? "done" : "missing"}) before live trade`
        : "onboarding complete; banner not needed"
      : "tenant not yet provisioned — complete Phase 0 registration first",
  });

  // ── overall ─────────────────────────────────────────────────────────────────
  const readyCount = artefacts.filter((a) => a.initialised).length;
  const totalCount = artefacts.length;
  const overall: ReadinessAssessment["overall"] =
    readyCount === totalCount
      ? "READY"
      : readyCount === 0
        ? "NOT_READY"
        : "PARTIAL";

  // Reminder banner text — the UI shows this when onboardingSkipped is true.
  let reminderBanner: string | null = null;
  if (onboardingSkipped) {
    const missing: string[] = [];
    if (!kybComplete) missing.push("KYB verification");
    if (!mandateComplete) missing.push("bank mandate");
    if (!trustPassportInitialised) missing.push("Trust Passport issuance");
    reminderBanner =
      `Onboarding incomplete — before relying on SGTX for live trade, complete: ${missing.join(", ")}. ` +
      `You may continue exploring the sandbox; this banner will remain until readiness is READY.`;
  }

  return {
    tenantGtid,
    overall,
    readyCount,
    totalCount,
    artefacts,
    reminderBanner,
    sandboxAvailable,
    onboardingSkipped,
    assessedAt: new Date().toISOString(),
  };
}
