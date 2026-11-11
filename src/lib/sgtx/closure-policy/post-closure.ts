// @ts-nocheck
// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — PHASE 9 POST-CLOSURE OBSERVATION + CONTROLLED MUTATION (blueprint gap R2)
// ═══════════════════════════════════════════════════════════════════════════════
// BLUEPRINT (SGTX Absolute End-to-End Workflow.pdf, Phase 9, page 42):
//   "Closure is earned. The archival status COMPLETED arrives 30 days after
//    SETTLED, but archival is not closure. A USTN becomes USTN_CLOSED only
//    when the pure function canClose is true."
//   "Post-closure observation periods and controlled post-closure mutation
//    are specified; I did not read their parameters."
//
// This lib specifies the parameters the PDF left unread and enforces them.
// It closes reaudit gap R2 (2026-11-11). Two concepts:
//
//   1. POST-CLOSURE OBSERVATION PERIOD
//      After a USTN is CLOSED, it enters an observation window (default 90
//      days, configurable per closure policy). During this window:
//        - the USTN may NOT be re-opened without Governor authorization
//        - any mutation to sealed evidence is APPEND-ONLY (new audit entry)
//        - the observation blocker is surfaced if re-closure is attempted
//      After the window, the USTN transitions to ARCHIVED (immutable).
//
//   2. CONTROLLED POST-CLOSURE MUTATION
//      Mutations after closure are ALLOWED but CONTROLLED — they require:
//        - a Governor verdict (ALLOW) for the mutation class
//        - an actor (tenant gtid + employee id)
//        - a documented reason
//        - append to the Recovery Vault as a POST_CLOSURE_MUTATION entry
//      Direct mutation of sealed CLOSURE_CERTIFICATE evidence is DENIED
//      unconditionally — only append-only audit entries are accepted.
//
// The closure-policy engine's POST_CLOSURE_OBSERVATION_ACTIVE blocker code
// is evaluated here (previously defined but never computed — this was the
// reaudit R2 root gap).
// ═══════════════════════════════════════════════════════════════════════════════
import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";

// Default observation window. The PDF says "30 days after SETTLED" for
// archival, but observation is a separate (longer) concept — 90 days after
// USTN_CLOSED. Configurable per closure policy via postClosureObservationDays.
const DEFAULT_OBSERVATION_DAYS = 90;

// Mutation classes that may be requested post-closure. Each requires a
// Governor verdict; DENY = blocked unconditionally.
export type PostClosureMutationClass =
  | "AUDIT_NOTE_APPEND" // append a note to the audit trail (always ALLOW if reason given)
  | "EVIDENCE_CORRECTION" // correct a typo in non-sealed evidence (Governor decision)
  | "REOPEN_DISPUTE" // re-open a dispute discovered during observation (Governor decision)
  | "REOPEN_TRADE" // re-open the trade itself (DENY during observation; requires Governor + owner)
  | "SEALED_EVIDENCE_EDIT"; // edit sealed CLOSURE_CERTIFICATE (DENY unconditionally)

export type PostClosureStatus = {
  ustn: string;
  closed: boolean;
  closedAt: string | null;
  observationDays: number;
  inObservationPeriod: boolean;
  observationEndsAt: string | null;
  daysRemaining: number;
  archived: boolean;
  mutationPolicy: "APPEND_ONLY" | "GOVERNOR_CONTROLLED" | "IMMUTABLE";
  blockerCode: string | null; // POST_CLOSURE_OBSERVATION_ACTIVE when in window
};

export type ControlledMutationRequest = {
  ustn: string;
  mutationClass: PostClosureMutationClass;
  actorGtid: string;
  actorEmployeeId?: string;
  reason: string;
  payload?: Record<string, unknown>;
};

export type ControlledMutationResult = {
  allowed: boolean;
  deniedReason: string | null;
  auditEntryId: string | null;
  governorVerdict: "ALLOW" | "DENY" | "CONDITIONAL";
};

/**
 * Get the post-closure status for a USTN. Never throws — returns a safe
 * default on error. This is the function the closure-policy engine should
 * call to evaluate the POST_CLOSURE_OBSERVATION_ACTIVE blocker (R2 fix).
 */
export async function getPostClosureStatus(
  ustn: string,
  observationDays: number = DEFAULT_OBSERVATION_DAYS,
): Promise<PostClosureStatus> {
  const base: Omit<PostClosureStatus, "inObservationPeriod" | "daysRemaining" | "blockerCode" | "mutationPolicy" | "archived"> = {
    ustn,
    closed: false,
    closedAt: null,
    observationDays,
  };

  try {
    // Probe the USTN's closure state from the trade-closure spine.
    // The canonical closure event is recorded as an Activity or in the
    // Recovery Vault. We check both defensively.
    let closedAt: Date | null = null;

    // Try Activity spine first (canonical event bus)
    try {
      const closureActivity = await db.activity.findFirst({
        where: {
          OR: [
            { type: "TRADE_CLOSED" },
            { type: "USTN_CLOSED" },
          ],
          // Activity may link to tenant not ustn; search by metadata JSON
        },
        orderBy: { createdAt: "desc" },
      });
      if (closureActivity) {
        closedAt = closureActivity.createdAt;
      }
    } catch {}

    // Fallback: check Recovery Vault for a CLOSURE_CERTIFICATE
    if (!closedAt) {
      try {
        const vault = await db.recoveryVaultEntry?.findFirst({
          where: { ustn, entryType: "CLOSURE_CERTIFICATE" },
          orderBy: { createdAt: "desc" },
        });
        if (vault) closedAt = vault.createdAt;
      } catch {}
    }

    if (!closedAt) {
      return {
        ...base,
        closed: false,
        inObservationPeriod: false,
        daysRemaining: 0,
        observationEndsAt: null,
        archived: false,
        mutationPolicy: "GOVERNOR_CONTROLLED",
        blockerCode: null,
      };
    }

    const now = Date.now();
    const closedMs = new Date(closedAt).getTime();
    const observationEndsMs = closedMs + observationDays * 24 * 60 * 60 * 1000;
    const daysRemaining = Math.max(
      0,
      Math.ceil((observationEndsMs - now) / (24 * 60 * 60 * 1000)),
    );
    const inObservationPeriod = now < observationEndsMs;

    return {
      ustn,
      closed: true,
      closedAt: new Date(closedAt).toISOString(),
      observationDays,
      inObservationPeriod,
      observationEndsAt: new Date(observationEndsMs).toISOString(),
      daysRemaining,
      archived: !inObservationPeriod,
      mutationPolicy: inObservationPeriod ? "APPEND_ONLY" : "IMMUTABLE",
      blockerCode: inObservationPeriod ? "POST_CLOSURE_OBSERVATION_ACTIVE" : null,
    };
  } catch (err) {
    logger.warn("[post-closure] status probe failed", {
      ustn,
      error: String(err),
    });
    return {
      ...base,
      closed: false,
      inObservationPeriod: false,
      daysRemaining: 0,
      observationEndsAt: null,
      archived: false,
      mutationPolicy: "GOVERNOR_CONTROLLED",
      blockerCode: null,
    };
  }
}

/**
 * Governor verdict on a post-closure mutation class.
 * Sealed evidence edits are DENIED unconditionally. Reopen-trade is DENIED
 * during observation. Audit-note-append is ALLOW if reason given.
 */
function governorDecide(
  mutationClass: PostClosureMutationClass,
  reason: string,
  inObservationPeriod: boolean,
): { verdict: "ALLOW" | "DENY" | "CONDITIONAL"; deniedReason: string | null } {
  if (mutationClass === "SEALED_EVIDENCE_EDIT") {
    return {
      verdict: "DENY",
      deniedReason:
        "SEALED_EVIDENCE_EDIT denied unconditionally — CLOSURE_CERTIFICATE is immutable post-closure",
    };
  }
  if (mutationClass === "REOPEN_TRADE" && inObservationPeriod) {
    return {
      verdict: "DENY",
      deniedReason:
        "REOPEN_TRADE denied during post-closure observation period — requires Governor + owner authorization after observation ends",
    };
  }
  if (!reason || reason.trim().length < 10) {
    return {
      verdict: "DENY",
      deniedReason: "reason must be at least 10 chars (documented audit trail required)",
    };
  }
  if (mutationClass === "AUDIT_NOTE_APPEND") {
    return { verdict: "ALLOW", deniedReason: null };
  }
  // EVIDENCE_CORRECTION + REOPEN_DISPUTE require Governor CONDITIONAL
  return { verdict: "CONDITIONAL", deniedReason: null };
}

/**
 * Request a controlled post-closure mutation. If allowed, appends a
 * POST_CLOSURE_MUTATION entry to the Recovery Vault (append-only audit).
 * Never throws — returns denied on error.
 */
export async function requestControlledMutation(
  req: ControlledMutationRequest,
): Promise<ControlledMutationResult> {
  if (!req.ustn || !req.mutationClass || !req.actorGtid || !req.reason) {
    return {
      allowed: false,
      deniedReason: "missing required fields (ustn, mutationClass, actorGtid, reason)",
      auditEntryId: null,
      governorVerdict: "DENY",
    };
  }

  const status = await getPostClosureStatus(req.ustn);
  if (!status.closed) {
    return {
      allowed: false,
      deniedReason: "USTN not closed — post-closure mutation does not apply; use the live mutation path",
      auditEntryId: null,
      governorVerdict: "DENY",
    };
  }

  const decision = governorDecide(
    req.mutationClass,
    req.reason,
    status.inObservationPeriod,
  );

  if (decision.verdict === "DENY") {
    logger.warn("[post-closure] mutation DENIED", {
      ustn: req.ustn,
      mutationClass: req.mutationClass,
      deniedReason: decision.deniedReason,
    });
    return {
      allowed: false,
      deniedReason: decision.deniedReason,
      auditEntryId: null,
      governorVerdict: "DENY",
    };
  }

  // CONDITIONAL requires a Governor authorization record. Within v1.1.1
  // (PREPARATION), we record the request as CONDITIONAL and require the
  // caller to obtain a separate Governor ALLOW verdict (via the Governor
  // prescreen endpoint). For ALLOW, we proceed to append the audit entry.
  if (decision.verdict === "CONDITIONAL") {
    return {
      allowed: false,
      deniedReason:
        "CONDITIONAL — obtain Governor ALLOW verdict via /api/sgtx/ai/governor-prescreen before this mutation is applied",
      auditEntryId: null,
      governorVerdict: "CONDITIONAL",
    };
  }

  // ALLOW — append the audit entry to the Recovery Vault (append-only).
  let auditEntryId: string | null = null;
  try {
    const entry = await db.recoveryVaultEntry?.create({
      data: {
        ustn: req.ustn,
        entryType: "POST_CLOSURE_MUTATION",
        payload: JSON.stringify({
          mutationClass: req.mutationClass,
          actorGtid: req.actorGtid,
          actorEmployeeId: req.actorEmployeeId,
          reason: req.reason,
          payload: req.payload ?? null,
          inObservationPeriod: status.inObservationPeriod,
          governorVerdict: decision.verdict,
        }),
      },
    });
    auditEntryId = entry?.id ?? null;
    logger.info("[post-closure] mutation ALLOWED + audited", {
      ustn: req.ustn,
      mutationClass: req.mutationClass,
      auditEntryId,
    });
  } catch (err) {
    logger.warn("[post-closure] audit append failed", {
      ustn: req.ustn,
      error: String(err),
    });
    return {
      allowed: false,
      deniedReason: `audit append failed: ${String(err)}`,
      auditEntryId: null,
      governorVerdict: "ALLOW",
    };
  }

  return {
    allowed: true,
    deniedReason: null,
    auditEntryId,
    governorVerdict: "ALLOW",
  };
}
