// @ts-nocheck — defensive; Prisma schema drift handled at runtime
/**
 * SGTX — §12 Driver/Vehicle Qualification Engine + Dispatch Hardening
 * ===========================================================================
 * Master Logistics Architecture Corrective Baseline §12 / register 11.3 —
 *
 *   "enforce driver qualification details (licence expiry, visas, DG
 *    certificate, medical) + driving/rest hours compliance in
 *    checkDispatchAuthorization; add payment-assurance + reefer-readiness
 *    (PTI) gates to dispatch."
 *
 * Two pure, deterministic evaluators (L0 — exported for tests, no DB, no
 * side effects):
 *   • evaluateDriverQualification() — §12 document/rest-hours/PTI rules;
 *   • evaluatePaymentAssurance()    — §12 payment-assurance gate
 *     (Available = Limit − Outstanding, the financier-relationship formula).
 *
 * Persistence (runDriverQualificationCheck) writes a DriverQualificationCheck
 * row (checkRef DQC-YYYYMMDD-NNNNN) mirroring the sibling engines'
 * conventions (logistics-sla / gate-events / logistics-manual-cost):
 * JSON columns stored as strings, defensive try/catch, never throws to the
 * caller.
 *
 * The road-corridor engine imports the two pure evaluators as an ADDITIVE
 * pre-gate inside checkDispatchAuthorization (§14 dispatch gate hardening) —
 * see src/lib/sgtx/road-corridor/index.ts.
 * ===========================================================================
 */

import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";

// ============ Constants ============

/** §12 — engine version recorded on every persisted check row. */
export const DRIVER_QUALIFICATION_ENGINE_VERSION = "1.0.0";

/** §12 — a licence expiring within this many days is a WARNING (not a failure). */
export const LICENCE_EXPIRY_WARNING_DAYS = 30;

/** §12 / EU Regulation 561/2006 — maximum daily driving hours (deterministic 9h rule). */
export const DAILY_DRIVING_LIMIT_HOURS = 9;

/** §12 / EU 561/2006 — a 45-minute break is due after 4.5h continuous driving. */
export const BREAK_AFTER_HOURS = 4.5;

/** §12 / EU 561/2006 — weekly rest period (hours). */
export const WEEKLY_REST_HOURS = 45;

/** §12 / EU 561/2006 — a reporting window covering >= 168h is a weekly window. */
export const WEEKLY_PERIOD_HOURS = 168;

/** Default reporting window when periodHours is not supplied (24h daily window). */
export const DEFAULT_PERIOD_HOURS = 24;

// ============ Types ============

export interface DriverQualificationInput {
  driverId: string;
  driverName?: string;
  licenceNumber: string;
  licenceExpiry: string | Date;
  /** Country the driver's visa covers (ISO-2, e.g. "SA"). */
  visaCountry?: string;
  visaValidUntil?: string | Date;
  /** Country codes the route crosses (ISO-2); each is visa-checked when it matches visaCountry. */
  borderCrossings?: string[];
  dgCertificateNumber?: string;
  dgCertificateValidUntil?: string | Date;
  cargoIsDangerousGoods?: boolean;
  medicalValidUntil?: string | Date;
  /** Driving hours already accumulated inside the reporting period. */
  hoursDrivenInPeriod?: number;
  /** Rest hours taken inside the reporting period (weekly-rest check). */
  restHoursTaken?: number;
  /** Reporting window length in hours (default 24; >= 168 triggers the weekly rules). */
  periodHours?: number;
  /** Planned driving hours for the dispatched leg (added to hoursDrivenInPeriod). */
  plannedLegHours?: number;
  vehicleId?: string;
  /** Refrigerated trailer on the leg — PTI gate applies. */
  reeferTrailer?: boolean;
  /** Pre-trip inspection of the reefer unit completed and recorded. */
  reeferPtiDone?: boolean;
}

export interface DriverQualificationFailure {
  code: string;
  message: string;
}

export interface DriverQualificationResult {
  passed: boolean;
  /** Failure codes (e.g. LICENCE_EXPIRED) — non-blocking advisories are in `warnings`. */
  failures: string[];
  /** Warning codes — surfaced, never blocking (e.g. LICENCE_EXPIRING_SOON). */
  warnings: string[];
  /** Structured per-rule check results (persisted as the `checks` JSON column). */
  checks: Record<string, unknown>;
  failuresDetailed: Array<DriverQualificationFailure>;
}

export type PaymentAssuranceVerdict = "VERIFIED" | "REQUIRED" | "NOT_APPLICABLE";

export interface PaymentAssuranceInput {
  creditStanding?: "CURRENT" | "OVERDUE" | "SUSPENDED";
  creditLimitUsd?: number;
  outstandingUsd?: number;
  plannedCostUsd?: number;
}

export interface PaymentAssuranceResult {
  /** §12 verdict: VERIFIED (dispatch may proceed) | REQUIRED (assurance must
   *  be posted before dispatch) | NOT_APPLICABLE (no payment data supplied). */
  verdict: PaymentAssuranceVerdict;
  reason: string;
  /** Available credit = Limit − Outstanding (present when a limit is on file). */
  availableCreditUsd?: number;
  /** Echo of the input standing, when supplied. */
  creditStanding?: string;
  /** Echo of the planned cost, when supplied. */
  plannedCostUsd?: number;
}

export interface RunDriverQualificationCtx {
  ustn?: string;
  corridorId?: string;
  dispatchId?: string;
  /** When supplied, evaluatePaymentAssurance runs and its status is persisted. */
  paymentAssurance?: PaymentAssuranceInput;
}

export interface RunDriverQualificationCheckResult {
  ok: boolean;
  code?: string;
  reason?: string;
  checkRef?: string;
  check?: Record<string, unknown>;
  result?: DriverQualificationResult;
  paymentAssurance?: PaymentAssuranceResult;
}

// ============ Internal helpers ============

function toDate(value: string | Date | null | undefined): Date | null {
  if (value == null) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isFinite(d.getTime()) ? d : null;
}

function toNumber(value: unknown): number | null {
  if (value == null) return null;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

// ============ §12 pure evaluators (exported for tests) ============

/**
 * §12 driver/vehicle qualification — pure, deterministic.
 *
 * Rules (each cites §12 of the Master Logistics Architecture Corrective
 * Baseline; driving/rest hours follow the EU 561/2006-style deterministic
 * thresholds documented in the constants above):
 *
 *  1. LICENCE_EXPIRED — licenceExpiry in the past.
 *     LICENCE_EXPIRING_SOON (warning, never a failure) — expiry
 *     within 30 days.
 *  2. VISA_REQUIRED_FOR_BORDER / VISA_EXPIRED_FOR_BORDER — when a
 *     borderCrossings[] country matches visaCountry: a visa with no validity
 *     is missing (VISA_REQUIRED_FOR_BORDER); an expired visa is
 *     VISA_EXPIRED_FOR_BORDER.
 *  3. DG_CERTIFICATE_MISSING / DG_CERTIFICATE_EXPIRED — dangerous cargo with
 *     no DG certificate number, or an expired certificate.
 *  4. MEDICAL_EXPIRED — medicalValidUntil in the past.
 *  5. REST_HOURS_EXCEEDED_DAILY — hoursDrivenInPeriod + plannedLegHours > 9h;
 *     WEEKLY_REST_INSUFFICIENT — no 45h weekly rest on record when the
 *     reporting window (periodHours) covers a week (>= 168h);
 *     BREAK_REQUIRED — hoursDrivenInPeriod > 4.5h (45-min break due).
 *     Hours inputs not supplied => the corresponding rule is skipped
 *     (deterministic: no assumption is made about unreported data, except
 *     the weekly-rest rule which treats unreported rest as missing).
 *  6. PTI_REQUIRED — reeferTrailer without a completed reefer PTI
 *     (pre-trip inspection of the refrigerated unit).
 *
 * Payment assurance is evaluated SEPARATELY (evaluatePaymentAssurance) and
 * does not influence `passed` — the dispatch gate merges it as its own gate.
 */
export function evaluateDriverQualification(
  input: DriverQualificationInput,
): DriverQualificationResult {
  const now = new Date();
  const failures: string[] = [];
  const failuresDetailed: DriverQualificationFailure[] = [];
  const warnings: string[] = [];
  const checks: Record<string, unknown> = {};

  const pushFailure = (code: string, message: string) => {
    failures.push(code);
    failuresDetailed.push({ code, message });
  };

  // ── Rule 1 — licence expiry (§12) ─────────────────────────────────────
  const licenceExpiry = toDate(input.licenceExpiry);
  if (!licenceExpiry) {
    // Unparseable/missing expiry is treated as expired — fail closed (§12).
    pushFailure(
      "LICENCE_EXPIRED",
      `Driver licence expiry for ${input.driverId || "unknown driver"} is missing or unparseable (§12 licence expiry gate, fail-closed).`,
    );
    checks.licenceExpiryOk = false;
    checks.licenceExpiry = null;
    checks.licenceDaysRemaining = null;
  } else {
    const daysRemaining = (licenceExpiry.getTime() - now.getTime()) / 86_400_000;
    checks.licenceExpiry = licenceExpiry.toISOString();
    checks.licenceDaysRemaining = Number(daysRemaining.toFixed(1));
    if (licenceExpiry.getTime() < now.getTime()) {
      pushFailure(
        "LICENCE_EXPIRED",
        `Licence ${input.licenceNumber || "(no number)"} expired on ${licenceExpiry.toISOString().slice(0, 10)} (§12 licence expiry gate) — dispatch not authorized.`,
      );
      checks.licenceExpiryOk = false;
    } else if (daysRemaining <= LICENCE_EXPIRY_WARNING_DAYS) {
      warnings.push("LICENCE_EXPIRING_SOON");
      checks.licenceExpiryOk = true;
    } else {
      checks.licenceExpiryOk = true;
    }
  }

  // ── Rule 2 — visa for border crossings (§12) ──────────────────────────
  const crossings: string[] = Array.isArray(input.borderCrossings)
    ? input.borderCrossings.map((c) => String(c || "").trim().toUpperCase()).filter(Boolean)
    : [];
  const visaCountry = String(input.visaCountry || "").trim().toUpperCase() || null;
  checks.borderCrossings = crossings;
  checks.visaCountry = visaCountry;
  checks.visaRequired = !!(visaCountry && crossings.includes(visaCountry));
  const visaValidUntil = toDate(input.visaValidUntil);
  if (checks.visaRequired) {
    if (!visaValidUntil) {
      pushFailure(
        "VISA_REQUIRED_FOR_BORDER",
        `Route crosses into ${visaCountry} and the driver's ${visaCountry} visa has no validity on file (§12 visa gate).`,
      );
      checks.visaValid = false;
    } else if (visaValidUntil.getTime() < now.getTime()) {
      pushFailure(
        "VISA_EXPIRED_FOR_BORDER",
        `The driver's ${visaCountry} visa expired on ${visaValidUntil.toISOString().slice(0, 10)} but the route crosses into ${visaCountry} (§12 visa gate).`,
      );
      checks.visaValid = false;
      checks.visaValidUntil = visaValidUntil.toISOString();
    } else {
      checks.visaValid = true;
      checks.visaValidUntil = visaValidUntil.toISOString();
    }
  } else {
    checks.visaValid = visaCountry ? true : null; // visa on file but route does not cross it
  }

  // ── Rule 3 — DG certificate (§12) ─────────────────────────────────────
  const dg = !!input.cargoIsDangerousGoods;
  checks.dgCertificateRequired = dg;
  if (dg) {
    const dgExpiry = toDate(input.dgCertificateValidUntil);
    if (!input.dgCertificateNumber) {
      pushFailure(
        "DG_CERTIFICATE_MISSING",
        "Cargo is dangerous goods but no DG certificate number is on file (§12 DG qualification gate).",
      );
      checks.dgCertificateValid = false;
    } else if (dgExpiry && dgExpiry.getTime() < now.getTime()) {
      pushFailure(
        "DG_CERTIFICATE_EXPIRED",
        `DG certificate ${input.dgCertificateNumber} expired on ${dgExpiry.toISOString().slice(0, 10)} (§12 DG qualification gate).`,
      );
      checks.dgCertificateValid = false;
      checks.dgCertificateValidUntil = dgExpiry.toISOString();
    } else {
      checks.dgCertificateValid = true;
      if (dgExpiry) checks.dgCertificateValidUntil = dgExpiry.toISOString();
    }
  } else {
    checks.dgCertificateValid = input.dgCertificateNumber ? true : null;
  }

  // ── Rule 4 — medical fitness (§12) ─────────────────────────────────────
  const medicalValidUntil = toDate(input.medicalValidUntil);
  if (medicalValidUntil) {
    if (medicalValidUntil.getTime() < now.getTime()) {
      pushFailure(
        "MEDICAL_EXPIRED",
        `Driver medical certificate expired on ${medicalValidUntil.toISOString().slice(0, 10)} (§12 medical fitness gate).`,
      );
      checks.medicalValid = false;
      checks.medicalValidUntil = medicalValidUntil.toISOString();
    } else {
      checks.medicalValid = true;
      checks.medicalValidUntil = medicalValidUntil.toISOString();
    }
  } else {
    checks.medicalValid = null; // not on file — §12 requires expiry only when supplied
  }

  // ── Rule 5 — driving / rest hours (§12, EU 561/2006-style deterministic) ─
  const periodHoursRaw = toNumber(input.periodHours);
  const periodHours =
    periodHoursRaw != null && periodHoursRaw > 0 ? periodHoursRaw : DEFAULT_PERIOD_HOURS;
  const hoursDriven = toNumber(input.hoursDrivenInPeriod);
  const plannedLegHours = toNumber(input.plannedLegHours);
  const restHoursTaken = toNumber(input.restHoursTaken);
  const restHoursFailures: string[] = [];

  checks.periodHours = periodHours;
  checks.hoursDrivenInPeriod = hoursDriven;
  checks.plannedLegHours = plannedLegHours;
  checks.restHoursTaken = restHoursTaken;

  if (hoursDriven != null) {
    const projectedDaily = hoursDriven + (plannedLegHours != null ? plannedLegHours : 0);
    checks.projectedDailyDrivingHours = Number(projectedDaily.toFixed(2));
    if (projectedDaily > DAILY_DRIVING_LIMIT_HOURS) {
      pushFailure(
        "REST_HOURS_EXCEEDED_DAILY",
        `Projected daily driving ${projectedDaily.toFixed(2)}h exceeds the ${DAILY_DRIVING_LIMIT_HOURS}h daily limit (§12 / EU 561/2006 daily driving ceiling).`,
      );
      restHoursFailures.push("REST_HOURS_EXCEEDED_DAILY");
    }
    if (hoursDriven > BREAK_AFTER_HOURS) {
      pushFailure(
        "BREAK_REQUIRED",
        `${hoursDriven.toFixed(2)}h driven without a recorded 45-minute break (§12 / EU 561/2006 break due after ${BREAK_AFTER_HOURS}h).`,
      );
      restHoursFailures.push("BREAK_REQUIRED");
    }
  }
  if (periodHours >= WEEKLY_PERIOD_HOURS) {
    // Weekly window — a 45h weekly rest must be on record (unreported = missing).
    if (restHoursTaken == null || restHoursTaken < WEEKLY_REST_HOURS) {
      pushFailure(
        "WEEKLY_REST_INSUFFICIENT",
        `No ${WEEKLY_REST_HOURS}h weekly rest on record for the ${periodHours}h reporting window (§12 / EU 561/2006 weekly rest) — restHoursTaken=${restHoursTaken == null ? "unreported" : restHoursTaken}.`,
      );
      restHoursFailures.push("WEEKLY_REST_INSUFFICIENT");
    }
  }
  checks.restHoursCompliant = restHoursFailures.length === 0;

  // ── Rule 6 — reefer PTI readiness (§12) ────────────────────────────────
  const reeferTrailer = !!input.reeferTrailer;
  const reeferPtiDone = !!input.reeferPtiDone;
  checks.reeferTrailer = reeferTrailer;
  checks.reeferPtiRequired = reeferTrailer;
  if (reeferTrailer) {
    if (!reeferPtiDone) {
      pushFailure(
        "PTI_REQUIRED",
        "Refrigerated trailer dispatched without a completed pre-trip inspection (PTI) of the reefer unit (§12 reefer-readiness gate).",
      );
      checks.reeferPtiDone = false;
    } else {
      checks.reeferPtiDone = true;
    }
  } else {
    checks.reeferPtiDone = reeferPtiDone || null;
  }

  return {
    passed: failures.length === 0,
    failures,
    warnings,
    checks,
    failuresDetailed,
  };
}

/**
 * §12 payment-assurance gate — pure, deterministic. Returns the §12 verdict
 * (VERIFIED | REQUIRED | NOT_APPLICABLE) with the available credit when a
 * limit is on file.
 *
 * Reuses the financier-relationship formula: Available credit =
 * Limit − Outstanding (with the same conventions — a null credit limit is
 * treated as no ceiling, and a 1¢ tolerance is applied to the comparison).
 *
 *   • VERIFIED      — standing is CURRENT and the planned cost is covered by
 *                     the available credit (or no ceiling is on file).
 *   • REQUIRED      — payment assurance (deposit / prepayment / guarantee) is
 *                     required before dispatch: standing SUSPENDED or
 *                     OVERDUE, exposure beyond the limit, or a planned cost
 *                     above the available credit.
 *   • NOT_APPLICABLE — no payment-assurance data supplied at all (the gate
 *                     was not requested).
 */
export function evaluatePaymentAssurance(input: PaymentAssuranceInput): PaymentAssuranceResult {
  const standing = input?.creditStanding || null;
  const limit = toNumber(input?.creditLimitUsd);
  const outstanding = toNumber(input?.outstandingUsd);
  const plannedCost = toNumber(input?.plannedCostUsd);
  const hasData =
    standing != null || limit != null || outstanding != null || plannedCost != null;
  if (!hasData) {
    return {
      verdict: "NOT_APPLICABLE",
      reason:
        "No payment-assurance data supplied — §12 payment gate not applicable for this dispatch.",
    };
  }

  const base = { creditStanding: standing || undefined };

  if (standing === "SUSPENDED") {
    return {
      ...base,
      verdict: "REQUIRED",
      reason:
        "Credit standing is SUSPENDED — payment assurance (deposit or prepayment) is required before dispatch (§12 payment-assurance gate).",
    };
  }
  if (standing === "OVERDUE") {
    return {
      ...base,
      verdict: "REQUIRED",
      reason:
        "Credit standing is OVERDUE — the outstanding balance must be settled or assured before dispatch (§12 payment-assurance gate).",
    };
  }

  // Available credit = Limit − Outstanding (financier-relationship formula).
  let availableCreditUsd: number | null = null;
  if (limit != null) {
    availableCreditUsd = Number((limit - (outstanding != null ? outstanding : 0)).toFixed(2));
  }

  if (availableCreditUsd != null && availableCreditUsd < 0) {
    return {
      ...base,
      availableCreditUsd,
      plannedCostUsd: plannedCost != null ? plannedCost : undefined,
      verdict: "REQUIRED",
      reason: `Outstanding ${outstanding} USD exceeds the credit limit ${limit} USD (Available = Limit − Outstanding = ${availableCreditUsd} USD) — assurance required before dispatch (§12).`,
    };
  }

  if (plannedCost != null) {
    if (availableCreditUsd == null) {
      // No credit limit on file — treated as no ceiling (financier-relationship convention).
      return {
        ...base,
        plannedCostUsd: plannedCost,
        verdict: "VERIFIED",
        reason: `Planned cost ${plannedCost} USD with no credit limit on file (no ceiling — financier-relationship convention); standing ${standing || "unreported"}.`,
      };
    }
    if (plannedCost <= availableCreditUsd + 1e-9) {
      return {
        ...base,
        availableCreditUsd,
        plannedCostUsd: plannedCost,
        verdict: "VERIFIED",
        reason: `Planned cost ${plannedCost} USD is covered by available credit ${availableCreditUsd} USD (Available = Limit − Outstanding); standing ${standing || "unreported"}.`,
      };
    }
    return {
      ...base,
      availableCreditUsd,
      plannedCostUsd: plannedCost,
      verdict: "REQUIRED",
      reason: `Planned cost ${plannedCost} USD exceeds available credit ${availableCreditUsd} USD (Available = Limit − Outstanding) — payment assurance required before dispatch (§12).`,
    };
  }

  return {
    ...base,
    availableCreditUsd: availableCreditUsd != null ? availableCreditUsd : undefined,
    verdict: "VERIFIED",
    reason: `Credit standing ${standing || "unreported"} with no planned cost to cover — payment assurance verified on standing (§12).`,
  };
}

// ============ Persistence ============

// ── Stale-client DAO (typed-first, raw-SQL fallback) ─────────────────────────
// The dev server keeps a single PrismaClient instance whose model set is
// baked in at process start (see src/lib/db.ts — the disk-loaded generated
// class comes from Node's require cache). Models generated while the dev
// server is already running (this engine's DriverQualificationCheck /
// StuffingOperation were generated after the current server booted) are
// therefore NOT on the in-memory client until the next restart. Mirroring
// the ustn engine's precedent ("Patch parentUstn via raw SQL (handles stale
// Prisma client in dev HMR)") and the reference-hub route (raw tables with no
// Prisma model), every write/read below tries the TYPED model first and
// falls back to parameterised raw SQL through the SAME `db` client — so the
// engine works both now (stale client) and after any restart (fresh client).

function dqcModel(): any | null {
  const m = (db as any).driverQualificationCheck;
  return m && typeof m.create === "function" ? m : null;
}

/** cuid-style row id (Prisma @default(cuid()) does not fire on raw SQL inserts). */
function newRowId(): string {
  return `c${randomUUID().replace(/-/g, "").slice(0, 24)}`;
}

const DQC_SELECT = `
  "id", "checkRef", "driverId", "driverName", "vehicleId", "ustn", "corridorId",
  "dispatchId", "licenceNumber", "licenceExpiry", "checks", "passed", "failures",
  "reeferPtiChecked", "paymentAssurance", "engineVersion", "createdAt"
FROM DriverQualificationCheck`;

async function rawInsertCheck(data: Record<string, unknown>): Promise<any> {
  const id = newRowId();
  await db.$executeRawUnsafe(
    `INSERT INTO DriverQualificationCheck (
       "id", "checkRef", "driverId", "driverName", "vehicleId", "ustn", "corridorId",
       "dispatchId", "licenceNumber", "licenceExpiry", "checks", "passed", "failures",
       "reeferPtiChecked", "paymentAssurance", "engineVersion", "createdAt"
     ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    id,
    data.checkRef,
    data.driverId,
    data.driverName ?? null,
    data.vehicleId ?? null,
    data.ustn ?? null,
    data.corridorId ?? null,
    data.dispatchId ?? null,
    data.licenceNumber ?? null,
    data.licenceExpiry ?? null,
    data.checks,
    data.passed ? true : false,
    data.failures ?? null,
    data.reeferPtiChecked ? true : false,
    data.paymentAssurance ?? null,
    data.engineVersion,
    new Date(),
  );
  const rows = (await db.$queryRawUnsafe(
    `SELECT ${DQC_SELECT} WHERE "id" = ?`,
    id,
  )) as any[];
  return rows[0] || null;
}

/** Deterministic check id: DQC-YYYYMMDD-NNNNN (mirrors MCE/DCP generators). */
export function generateDriverQualificationCheckRef(): string {
  const now = new Date();
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(now.getUTCDate()).padStart(2, "0");
  const msOfDay =
    now.getUTCHours() * 3600000 +
    now.getUTCMinutes() * 60000 +
    now.getUTCSeconds() * 1000 +
    now.getUTCMilliseconds();
  const serial = String(msOfDay % 100000).padStart(5, "0");
  return `DQC-${yyyy}${mm}${dd}-${serial}`;
}

function parseJsonColumn(value: string | null | undefined): unknown {
  if (!value) return null;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

/** Serialise a DriverQualificationCheck row (dates → ISO, JSON parsed). */
function serializeCheck(row: Record<string, unknown> | null): Record<string, unknown> | null {
  if (!row) return null;
  return {
    ...row,
    licenceExpiry: row.licenceExpiry ? new Date(row.licenceExpiry as any).toISOString() : null,
    checks: parseJsonColumn(row.checks as string),
    failures: parseJsonColumn(row.failures as string),
    createdAt: row.createdAt ? new Date(row.createdAt as any).toISOString() : null,
  };
}

/**
 * §12 — run the full driver qualification check and persist the record.
 *
 * Evaluates the pure rules, writes one DriverQualificationCheck row
 * (checkRef unique DQC-YYYYMMDD-NNNNN, checks JSON, passed, failures JSON,
 * reeferPtiChecked = the reefer PTI gate ran, paymentAssurance when supplied)
 * and returns the row + the evaluation result. Never throws — structured
 * error results only.
 */
export async function runDriverQualificationCheck(
  input: DriverQualificationInput,
  ctx?: RunDriverQualificationCtx,
): Promise<RunDriverQualificationCheckResult> {
  try {
    if (!input || !input.driverId || !input.licenceNumber || !input.licenceExpiry) {
      return {
        ok: false,
        code: "MISSING_REQUIRED_FIELDS",
        reason:
          "driverId, licenceNumber and licenceExpiry are required for a §12 driver qualification check.",
      };
    }

    const result = evaluateDriverQualification(input);
    const paymentAssurance = ctx?.paymentAssurance
      ? evaluatePaymentAssurance(ctx.paymentAssurance)
      : null;

    const checkRef = generateDriverQualificationCheckRef();
    const data = {
      checkRef,
      driverId: input.driverId,
      driverName: input.driverName || null,
      vehicleId: input.vehicleId || null,
      ustn: ctx?.ustn || null,
      corridorId: ctx?.corridorId || null,
      dispatchId: ctx?.dispatchId || null,
      licenceNumber: input.licenceNumber || null,
      licenceExpiry: toDate(input.licenceExpiry),
      checks: JSON.stringify(result.checks),
      passed: result.passed,
      failures: result.failures.length > 0 ? JSON.stringify(result.failures) : null,
      reeferPtiChecked: !!input.reeferTrailer,
      paymentAssurance: paymentAssurance ? paymentAssurance.verdict : null,
      engineVersion: DRIVER_QUALIFICATION_ENGINE_VERSION,
    };
    const model = dqcModel();
    const row = model ? await model.create({ data }) : await rawInsertCheck(data);

    logger.info("[driver-qualification] check recorded", {
      checkRef,
      driverId: input.driverId,
      passed: result.passed,
      failures: result.failures,
      paymentAssurance: paymentAssurance?.verdict || null,
    });

    return {
      ok: true,
      checkRef,
      check: serializeCheck(row as any),
      result,
      paymentAssurance: paymentAssurance || undefined,
    };
  } catch (err) {
    logger.error("[driver-qualification] runDriverQualificationCheck failed", {
      driverId: input?.driverId,
      error: String(err),
    });
    return { ok: false, code: "PERSISTENCE_FAILED", reason: String(err) };
  }
}

/** Latest checks for a driver (optionally scoped by USTN), newest first. */
export async function listDriverQualificationChecks(filter: {
  driverId?: string;
  ustn?: string;
  limit?: number;
}): Promise<Array<Record<string, unknown>>> {
  try {
    const limit = Math.min(Math.max(filter.limit || 20, 1), 100);
    const model = dqcModel();
    if (model) {
      const where: Record<string, unknown> = {};
      if (filter.driverId) where.driverId = filter.driverId;
      if (filter.ustn) where.ustn = filter.ustn;
      const rows = await model.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take: limit,
      });
      return (rows as any[]).map((r) => serializeCheck(r) as Record<string, unknown>);
    }
    // Raw fallback (stale in-memory Prisma client — see the DAO note above).
    const conditions: string[] = [];
    const params: unknown[] = [];
    if (filter.driverId) {
      conditions.push(`"driverId" = ?`);
      params.push(filter.driverId);
    }
    if (filter.ustn) {
      conditions.push(`"ustn" = ?`);
      params.push(filter.ustn);
    }
    const whereSql = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
    const rows = (await db.$queryRawUnsafe(
      `SELECT ${DQC_SELECT} ${whereSql} ORDER BY "createdAt" DESC LIMIT ?`,
      ...params,
      limit,
    )) as any[];
    return rows.map((r) => serializeCheck(r) as Record<string, unknown>);
  } catch (err) {
    logger.error("[driver-qualification] listDriverQualificationChecks failed", {
      error: String(err),
      filter,
    });
    return [];
  }
}

/**
 * §12 — latest persisted checks for a driverId (newest first).
 * Spec-named accessor (getLatestChecks) delegating to the filter-based
 * lister so both call styles stay available.
 */
export async function getLatestChecks(
  driverId: string,
  limit = 20,
): Promise<Array<Record<string, unknown>>> {
  if (!driverId) return [];
  return listDriverQualificationChecks({ driverId, limit });
}
