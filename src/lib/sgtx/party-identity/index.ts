// @ts-nocheck
/**
 * SGTX — §1 Party Identity & Authority Engine
 * ===========================================================================
 * Master Logistics Architecture Baseline §1 — who is who on a trade, and who
 * may legally act for whom. Prior to this engine, party roles were implied
 * strings scattered across documents; there was no per-scope assignment, no
 * beneficiary verification gate, and no delegated-authority (POA) scoping.
 *
 * Three concerns, one engine:
 *
 *   1. ROLE ASSIGNMENT (§1.1) — 18 distinct party roles (BUYER …
 *      CUSTOMS_BROKER) assigned per-scope (SHIPMENT|LEG|INVOICE|OBLIGATION|
 *      TRANSPORT_ORDER|GATE_OPERATION). One party may be CONSIGNEE on one
 *      shipment and SHIPPER on another — roles never leak across scopes.
 *      Unique constraint: one role per party per scope.
 *
 *   2. BENEFICIARY VERIFICATION (§1.3) — the BENEFICIARY of an obligation
 *      must be verified BEFORE obligations are posted against the scope.
 *      verifyBeneficiary() performs the verification;
 *      assertBeneficiaryVerified() is the pure read-only gate other engines
 *      call before posting obligations.
 *
 *   3. DELEGATED AUTHORITY (§1.2) — POA / MANDATE / APPOINTMENT /
 *      SUBSTITUTION records binding a principal to a delegate, with
 *      limitations (JSON) and expiry. checkDelegatedAuthority() evaluates
 *      validity over time and lazily marks past-validUntil authorities
 *      EXPIRED.
 *
 * Lifecycle (append + revoke, never delete):
 *   PartyRoleAssignment:  ACTIVE → REVOKED | EXPIRED
 *   DelegatedAuthority:   ACTIVE → REVOKED | EXPIRED
 *
 * Re-grant semantics: the unique constraint (partyGtid, role, scopeType,
 * scopeId) means one row per party+role+scope. If the existing row is REVOKED
 * or EXPIRED, assignRole() RE-ACTIVATES it with a fresh effective window
 * (reactivated: true in the result) instead of dead-ending the caller; an
 * existing ACTIVE row returns ROLE_ALREADY_ASSIGNED.
 *
 * All DB writes are defensive (try/catch, never throw to caller).
 * ===========================================================================
 */

import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";

// ============ Catalog (§1.1 — the 18 roles) ============

export const PARTY_ROLES: readonly string[] = Object.freeze([
  "BUYER",
  "SELLER",
  "IMPORTER",
  "EXPORTER",
  "SHIPPER",
  "CONSIGNEE",
  "PAYER",
  "BENEFICIARY",
  "FORWARDER",
  "CONTRACTING_CARRIER",
  "PERFORMING_CARRIER",
  "EQUIPMENT_OWNER",
  "DEPOT",
  "TERMINAL_OPERATOR",
  "WAREHOUSE_OPERATOR",
  "CUSTODY_HOLDER",
  "NOTIFY_PARTY",
  "CUSTOMS_BROKER",
]);

export const ROLE_SCOPE_TYPES: readonly string[] = Object.freeze([
  "SHIPMENT",
  "LEG",
  "INVOICE",
  "OBLIGATION",
  "TRANSPORT_ORDER",
  "GATE_OPERATION",
]);

export const AUTHORITY_TYPES: readonly string[] = Object.freeze([
  "POA",
  "MANDATE",
  "APPOINTMENT",
  "SUBSTITUTION",
]);

export type PartyRole =
  | "BUYER"
  | "SELLER"
  | "IMPORTER"
  | "EXPORTER"
  | "SHIPPER"
  | "CONSIGNEE"
  | "PAYER"
  | "BENEFICIARY"
  | "FORWARDER"
  | "CONTRACTING_CARRIER"
  | "PERFORMING_CARRIER"
  | "EQUIPMENT_OWNER"
  | "DEPOT"
  | "TERMINAL_OPERATOR"
  | "WAREHOUSE_OPERATOR"
  | "CUSTODY_HOLDER"
  | "NOTIFY_PARTY"
  | "CUSTOMS_BROKER";

export type ScopeType =
  | "SHIPMENT"
  | "LEG"
  | "INVOICE"
  | "OBLIGATION"
  | "TRANSPORT_ORDER"
  | "GATE_OPERATION";

export type AuthorityType = "POA" | "MANDATE" | "APPOINTMENT" | "SUBSTITUTION";

export type AssignmentStatus = "ACTIVE" | "REVOKED" | "EXPIRED";
export type AuthorityStatus = "ACTIVE" | "REVOKED" | "EXPIRED";

export function isValidRole(role: string): boolean {
  return typeof role === "string" && (PARTY_ROLES as string[]).includes(role);
}

export function isValidScopeType(scopeType: string): boolean {
  return typeof scopeType === "string" && (ROLE_SCOPE_TYPES as string[]).includes(scopeType);
}

export function isValidAuthorityType(authorityType: string): boolean {
  return typeof authorityType === "string" && (AUTHORITY_TYPES as string[]).includes(authorityType);
}

// ============ Types ============

export interface AssignRoleInput {
  partyGtid: string;
  role: string;
  scopeType: string;
  scopeId: string;
  ustn?: string;
  legalNameSnapshot?: string;
  authorityProof?: string;              // POA / mandate / appointment reference
  authorityExpiresAt?: string | Date;   // ISO string or Date
  effectiveUntil?: string | Date;       // ISO string or Date
  actorGtid?: string;                   // who performed the assignment (audit)
}

export interface VerifyBeneficiaryInput {
  scopeType: string;
  scopeId: string;
  verifiedByGtid: string;
}

export interface RevokeRoleInput {
  partyGtid: string;
  role: string;
  scopeType: string;
  scopeId: string;
  revokedByGtid: string;
  reason?: string;
}

export interface RoleHoldersInput {
  role: string;
  scopeType: string;
  scopeId: string;
}

export interface ResolvePartyRolesInput {
  partyGtid: string;
  ustn?: string;
}

export interface GrantAuthorityInput {
  principalGtid: string;
  delegateGtid: string;
  authorityType: string;
  scopeDescription: string;
  limitations?: Record<string, unknown> | string; // JSON object or JSON string
  grantedByGtid: string;
  validUntil?: string | Date;
  metadata?: Record<string, unknown> | string;
}

export interface RevokeAuthorityInput {
  id: string;
  revokedByGtid: string;
  reason?: string;
}

export interface CheckAuthorityInput {
  delegateGtid: string;
}

// ============ Internal helpers ============

/** Parse a string | number | Date into a valid Date, or null. Never throws. */
function toDate(v: unknown): Date | null {
  if (v == null) return null;
  if (v instanceof Date) return isNaN(v.getTime()) ? null : v;
  if (typeof v === "number" || typeof v === "string") {
    const d = new Date(v);
    return isNaN(d.getTime()) ? null : d;
  }
  return null;
}

function toIsoOrNull(d: Date | null | undefined): string | null {
  return d ? d.toISOString() : null;
}

/** Parse a JSON string column into a value; null on absent/invalid. Never throws. */
function parseJsonField(s: string | null | undefined): unknown {
  if (!s) return null;
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}

/**
 * Normalize a limitations/metadata input into a JSON string for storage.
 * Objects are stringified; strings are stored as-is if already valid JSON,
 * otherwise wrapped as {"note": "..."} so the column stays valid JSON.
 */
function normalizeJsonField(v: unknown): string | null {
  if (v == null) return null;
  if (typeof v === "string") {
    const trimmed = v.trim();
    if (!trimmed) return null;
    try {
      JSON.parse(trimmed);
      return trimmed;
    } catch {
      return JSON.stringify({ note: v });
    }
  }
  try {
    return JSON.stringify(v);
  } catch {
    return null;
  }
}

/** True if the error is a Prisma unique-constraint violation (P2002). */
function isUniqueViolation(e: any): boolean {
  return (
    e?.code === "P2002" ||
    /unique constraint/i.test(String(e?.message || "")) ||
    /must be unique/i.test(String(e?.message || ""))
  );
}

/** True if an assignment/authority window has already lapsed. */
function isPastWindow(end: Date | null | undefined, now: Date): boolean {
  return !!(end && end.getTime() <= now.getTime());
}

// ============ 1. Role assignment ============

/**
 * Assign a party role on a scope. Creates a new PartyRoleAssignment, or
 * re-activates a previously REVOKED/EXPIRED one (unique constraint: one row
 * per party+role+scope). Snapshots the party's legal name from the tenant
 * registry when not provided (lookup failure is non-fatal → null).
 */
export async function assignRole(input: AssignRoleInput): Promise<{
  ok: boolean;
  assignmentId?: string;
  status?: AssignmentStatus;
  reactivated?: boolean;
  code?: string;
  reason?: string;
}> {
  try {
    if (!input.partyGtid || !input.role || !input.scopeType || !input.scopeId) {
      return { ok: false, code: "INVALID", reason: "partyGtid, role, scopeType, scopeId required" };
    }
    if (!isValidRole(input.role)) {
      return { ok: false, code: "UNKNOWN_ROLE", reason: `unknown role: ${input.role} (see PARTY_ROLES)` };
    }
    if (!isValidScopeType(input.scopeType)) {
      return { ok: false, code: "UNKNOWN_SCOPE_TYPE", reason: `unknown scopeType: ${input.scopeType} (see ROLE_SCOPE_TYPES)` };
    }

    // Legal-name snapshot (identity evidence frozen at assignment time).
    // Prefer the caller-provided value; otherwise look the party up in the
    // tenant registry. Lookup failure is non-fatal — proceed with null.
    let legalNameSnapshot: string | null = input.legalNameSnapshot ?? null;
    if (!legalNameSnapshot) {
      try {
        const tenant = await db.tenant.findUnique({
          where: { gtid: input.partyGtid },
          select: { legalName: true },
        });
        if (tenant?.legalName) legalNameSnapshot = tenant.legalName;
      } catch (e: any) {
        logger.warn("[party-identity] tenant legalName lookup failed (non-fatal)", {
          error: e?.message,
          partyGtid: input.partyGtid,
        });
      }
    }

    const authorityExpiresAt = toDate(input.authorityExpiresAt);
    const effectiveUntil = toDate(input.effectiveUntil);
    const now = new Date();
    const metadata = input.actorGtid
      ? JSON.stringify({ assignedByGtid: input.actorGtid, assignedAt: now.toISOString() })
      : null;

    // Duplicate guard — the unique constraint (partyGtid, role, scopeType, scopeId).
    const existing = await db.partyRoleAssignment
      .findFirst({
        where: {
          partyGtid: input.partyGtid,
          role: input.role,
          scopeType: input.scopeType,
          scopeId: input.scopeId,
        },
      })
      .catch(() => null);

    if (existing) {
      if (existing.status === "ACTIVE") {
        return {
          ok: false,
          code: "ROLE_ALREADY_ASSIGNED",
          reason: `${input.role} already assigned to ${input.partyGtid} on ${input.scopeType}/${input.scopeId}`,
        };
      }
      // REVOKED / EXPIRED → re-grant on the same row (append + revoke policy:
      // no second row is possible under the unique constraint; the re-grant
      // opens a fresh effective window and is logged for the audit trail).
      const updated = await db.partyRoleAssignment.update({
        where: { id: existing.id },
        data: {
          status: "ACTIVE",
          ustn: input.ustn ?? existing.ustn,
          legalNameSnapshot: legalNameSnapshot ?? existing.legalNameSnapshot,
          authorityProof: input.authorityProof ?? null,
          authorityExpiresAt,
          effectiveFrom: now,
          effectiveUntil,
          revokedAt: null,
          revokedByGtid: null,
          revocationReason: null,
          metadata,
        },
      });
      logger.info("[party-identity] re-granted role assignment (was REVOKED/EXPIRED)", {
        assignmentId: updated.id,
        partyGtid: input.partyGtid,
        role: input.role,
        scopeType: input.scopeType,
        scopeId: input.scopeId,
        priorStatus: existing.status,
        actorGtid: input.actorGtid ?? "unknown",
      });
      return { ok: true, assignmentId: updated.id, status: "ACTIVE", reactivated: true };
    }

    const created = await db.partyRoleAssignment.create({
      data: {
        partyGtid: input.partyGtid,
        role: input.role,
        scopeType: input.scopeType,
        scopeId: input.scopeId,
        ustn: input.ustn ?? null,
        verified: false,
        authorityProof: input.authorityProof ?? null,
        authorityExpiresAt,
        status: "ACTIVE",
        effectiveFrom: now,
        effectiveUntil,
        legalNameSnapshot,
        metadata,
      },
    });
    logger.info("[party-identity] assigned role", {
      assignmentId: created.id,
      partyGtid: input.partyGtid,
      role: input.role,
      scopeType: input.scopeType,
      scopeId: input.scopeId,
      actorGtid: input.actorGtid ?? "unknown",
    });
    return { ok: true, assignmentId: created.id, status: "ACTIVE" };
  } catch (e: any) {
    if (isUniqueViolation(e)) {
      return {
        ok: false,
        code: "ROLE_ALREADY_ASSIGNED",
        reason: `unique constraint: ${input.role} already assigned to ${input.partyGtid} on ${input.scopeType}/${input.scopeId}`,
      };
    }
    logger.error("[party-identity] assignRole failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

// ============ 2. Beneficiary verification (§1.3) ============

/**
 * Verify the BENEFICIARY role assignment(s) on a scope. All ACTIVE,
 * in-window beneficiary assignments are marked verified. Callers must do
 * this before posting obligations against the scope.
 */
export async function verifyBeneficiary(input: VerifyBeneficiaryInput): Promise<{
  ok: boolean;
  verified?: number;
  assignments?: Array<{ id: string; partyGtid: string }>;
  code?: string;
  reason?: string;
}> {
  try {
    if (!input.scopeType || !input.scopeId || !input.verifiedByGtid) {
      return { ok: false, code: "INVALID", reason: "scopeType, scopeId, verifiedByGtid required" };
    }
    const now = new Date();
    const found = await db.partyRoleAssignment
      .findMany({
        where: { role: "BENEFICIARY", scopeType: input.scopeType, scopeId: input.scopeId, status: "ACTIVE" },
      })
      .catch(() => []);
    const live = found.filter((a: any) => !isPastWindow(a.effectiveUntil, now));
    if (live.length === 0) {
      return {
        ok: false,
        code: "NO_BENEFICIARY",
        reason: `no ACTIVE beneficiary on ${input.scopeType}/${input.scopeId}`,
      };
    }
    const res = await db.partyRoleAssignment.updateMany({
      where: { id: { in: live.map((a: any) => a.id) } },
      data: { verified: true, verifiedAt: now, verifiedByGtid: input.verifiedByGtid },
    });
    logger.info("[party-identity] beneficiary verified", {
      scopeType: input.scopeType,
      scopeId: input.scopeId,
      count: res.count,
      verifiedByGtid: input.verifiedByGtid,
    });
    return {
      ok: true,
      verified: res.count,
      assignments: live.map((a: any) => ({ id: a.id, partyGtid: a.partyGtid })),
    };
  } catch (e: any) {
    logger.error("[party-identity] verifyBeneficiary failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

/**
 * Pure gate (no writes): is the BENEFICIARY on this scope verified?
 * Engines posting obligations call this BEFORE posting.
 */
export async function assertBeneficiaryVerified(input: {
  scopeType: string;
  scopeId: string;
}): Promise<{
  ok: boolean;
  beneficiaries?: string[];
  code?: string;
  reason?: string;
}> {
  try {
    if (!input.scopeType || !input.scopeId) {
      return { ok: false, code: "INVALID", reason: "scopeType, scopeId required" };
    }
    const now = new Date();
    const found = await db.partyRoleAssignment
      .findMany({
        where: { role: "BENEFICIARY", scopeType: input.scopeType, scopeId: input.scopeId, status: "ACTIVE" },
      })
      .catch(() => []);
    if (found.length === 0) {
      return {
        ok: false,
        code: "NO_BENEFICIARY",
        reason: `no ACTIVE beneficiary on ${input.scopeType}/${input.scopeId}`,
      };
    }
    const live = found.filter((a: any) => !isPastWindow(a.effectiveUntil, now));
    if (live.length === 0) {
      return {
        ok: false,
        code: "BENEFICIARY_EXPIRED",
        reason: `beneficiary assignment(s) on ${input.scopeType}/${input.scopeId} are past effectiveUntil`,
      };
    }
    const verified = live.filter((a: any) => a.verified === true);
    if (verified.length === 0) {
      return {
        ok: false,
        code: "BENEFICIARY_NOT_VERIFIED",
        reason: "beneficiary not yet verified — call verifyBeneficiary before posting obligations",
      };
    }
    return { ok: true, beneficiaries: verified.map((a: any) => a.partyGtid) };
  } catch (e: any) {
    logger.error("[party-identity] assertBeneficiaryVerified failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

// ============ 3. Revocation (append + revoke, never delete) ============

/** Revoke a role assignment: ACTIVE → REVOKED. History is kept, never deleted. */
export async function revokeRole(input: RevokeRoleInput): Promise<{
  ok: boolean;
  assignmentId?: string;
  status?: AssignmentStatus;
  code?: string;
  reason?: string;
}> {
  try {
    if (!input.partyGtid || !input.role || !input.scopeType || !input.scopeId || !input.revokedByGtid) {
      return { ok: false, code: "INVALID", reason: "partyGtid, role, scopeType, scopeId, revokedByGtid required" };
    }
    const existing = await db.partyRoleAssignment
      .findFirst({
        where: {
          partyGtid: input.partyGtid,
          role: input.role,
          scopeType: input.scopeType,
          scopeId: input.scopeId,
        },
      })
      .catch(() => null);
    if (!existing) {
      return { ok: false, code: "NOT_FOUND", reason: "role assignment not found" };
    }
    if (existing.status !== "ACTIVE") {
      return {
        ok: false,
        code: "INVALID_STATE",
        reason: `assignment is ${existing.status}; only ACTIVE assignments can be revoked`,
      };
    }
    const updated = await db.partyRoleAssignment.update({
      where: { id: existing.id },
      data: {
        status: "REVOKED",
        revokedAt: new Date(),
        revokedByGtid: input.revokedByGtid,
        revocationReason: input.reason ?? null,
      },
    });
    logger.info("[party-identity] revoked role assignment", {
      assignmentId: updated.id,
      partyGtid: input.partyGtid,
      role: input.role,
      scopeType: input.scopeType,
      scopeId: input.scopeId,
      revokedByGtid: input.revokedByGtid,
    });
    return { ok: true, assignmentId: updated.id, status: "REVOKED" };
  } catch (e: any) {
    logger.error("[party-identity] revokeRole failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

// ============ 4. Queries ============

/** Who holds role X on scope Y? ACTIVE, in-window assignments only. */
export async function getRoleHolders(input: RoleHoldersInput): Promise<{
  ok: boolean;
  holders?: Array<Record<string, unknown>>;
  count?: number;
  expired?: number;
  code?: string;
  reason?: string;
}> {
  try {
    if (!input.role || !input.scopeType || !input.scopeId) {
      return { ok: false, code: "INVALID", reason: "role, scopeType, scopeId required" };
    }
    const now = new Date();
    const rows = await db.partyRoleAssignment
      .findMany({
        where: { role: input.role, scopeType: input.scopeType, scopeId: input.scopeId, status: "ACTIVE" },
        orderBy: { createdAt: "desc" },
      })
      .catch(() => []);

    // Lazy expiry: ACTIVE rows past effectiveUntil are marked EXPIRED and
    // excluded from the holder list (bounded single updateMany).
    const staleIds = rows.filter((r: any) => isPastWindow(r.effectiveUntil, now)).map((r: any) => r.id);
    let expired = 0;
    if (staleIds.length > 0) {
      try {
        const res = await db.partyRoleAssignment.updateMany({
          where: { id: { in: staleIds } },
          data: { status: "EXPIRED" },
        });
        expired = res.count;
      } catch (e: any) {
        logger.warn("[party-identity] lazy expire failed (non-fatal)", { error: e?.message });
      }
    }

    const holders = rows
      .filter((r: any) => !isPastWindow(r.effectiveUntil, now))
      .map((r: any) => ({
        id: r.id,
        partyGtid: r.partyGtid,
        legalNameSnapshot: r.legalNameSnapshot,
        ustn: r.ustn,
        verified: r.verified,
        verifiedAt: toIsoOrNull(r.verifiedAt),
        verifiedByGtid: r.verifiedByGtid,
        authorityProof: r.authorityProof,
        authorityExpiresAt: toIsoOrNull(r.authorityExpiresAt),
        effectiveFrom: toIsoOrNull(r.effectiveFrom),
        effectiveUntil: toIsoOrNull(r.effectiveUntil),
        createdAt: toIsoOrNull(r.createdAt),
      }));
    return { ok: true, count: holders.length, holders, expired };
  } catch (e: any) {
    logger.error("[party-identity] getRoleHolders failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

/** All ACTIVE roles a party holds (optionally filtered by ustn). */
export async function resolvePartyRoles(input: ResolvePartyRolesInput): Promise<{
  ok: boolean;
  partyGtid?: string;
  roles?: Array<Record<string, unknown>>;
  count?: number;
  expired?: number;
  code?: string;
  reason?: string;
}> {
  try {
    if (!input.partyGtid) {
      return { ok: false, code: "INVALID", reason: "partyGtid required" };
    }
    const now = new Date();
    const where: Record<string, unknown> = { partyGtid: input.partyGtid, status: "ACTIVE" };
    if (input.ustn) where.ustn = input.ustn;
    const rows = await db.partyRoleAssignment
      .findMany({ where, orderBy: { createdAt: "desc" }, take: 200 })
      .catch(() => []);

    // Lazy expiry (same policy as getRoleHolders).
    const staleIds = rows.filter((r: any) => isPastWindow(r.effectiveUntil, now)).map((r: any) => r.id);
    let expired = 0;
    if (staleIds.length > 0) {
      try {
        const res = await db.partyRoleAssignment.updateMany({
          where: { id: { in: staleIds } },
          data: { status: "EXPIRED" },
        });
        expired = res.count;
      } catch (e: any) {
        logger.warn("[party-identity] lazy expire failed (non-fatal)", { error: e?.message });
      }
    }

    const roles = rows
      .filter((r: any) => !isPastWindow(r.effectiveUntil, now))
      .map((r: any) => ({
        id: r.id,
        role: r.role,
        scopeType: r.scopeType,
        scopeId: r.scopeId,
        ustn: r.ustn,
        verified: r.verified,
        authorityProof: r.authorityProof,
        authorityExpiresAt: toIsoOrNull(r.authorityExpiresAt),
        effectiveFrom: toIsoOrNull(r.effectiveFrom),
        effectiveUntil: toIsoOrNull(r.effectiveUntil),
      }));
    return { ok: true, partyGtid: input.partyGtid, count: roles.length, roles, expired };
  } catch (e: any) {
    logger.error("[party-identity] resolvePartyRoles failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

// ============ 5. Delegated authority (§1.2 — POA scoping) ============

/**
 * Grant a delegated authority (POA | MANDATE | APPOINTMENT | SUBSTITUTION)
 * from a principal to a delegate, with a human-readable scope description,
 * optional JSON limitations and optional expiry.
 */
export async function grantDelegatedAuthority(input: GrantAuthorityInput): Promise<{
  ok: boolean;
  authorityId?: string;
  authorityType?: string;
  status?: AuthorityStatus;
  code?: string;
  reason?: string;
}> {
  try {
    if (
      !input.principalGtid ||
      !input.delegateGtid ||
      !input.authorityType ||
      !input.scopeDescription ||
      !input.grantedByGtid
    ) {
      return {
        ok: false,
        code: "INVALID",
        reason: "principalGtid, delegateGtid, authorityType, scopeDescription, grantedByGtid required",
      };
    }
    if (!isValidAuthorityType(input.authorityType)) {
      return {
        ok: false,
        code: "UNKNOWN_AUTHORITY_TYPE",
        reason: `unknown authorityType: ${input.authorityType} (see AUTHORITY_TYPES: POA|MANDATE|APPOINTMENT|SUBSTITUTION)`,
      };
    }
    const validUntil = toDate(input.validUntil);
    const created = await db.delegatedAuthority.create({
      data: {
        principalGtid: input.principalGtid,
        delegateGtid: input.delegateGtid,
        authorityType: input.authorityType,
        scopeDescription: input.scopeDescription,
        limitations: normalizeJsonField(input.limitations),
        grantedByGtid: input.grantedByGtid,
        validUntil,
        status: "ACTIVE",
        metadata: normalizeJsonField(input.metadata),
      },
    });
    logger.info("[party-identity] delegated authority granted", {
      authorityId: created.id,
      principalGtid: input.principalGtid,
      delegateGtid: input.delegateGtid,
      authorityType: input.authorityType,
      grantedByGtid: input.grantedByGtid,
    });
    return { ok: true, authorityId: created.id, authorityType: created.authorityType, status: "ACTIVE" };
  } catch (e: any) {
    logger.error("[party-identity] grantDelegatedAuthority failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

/** Revoke a delegated authority: ACTIVE → REVOKED (append + revoke). */
export async function revokeDelegatedAuthority(input: RevokeAuthorityInput): Promise<{
  ok: boolean;
  authorityId?: string;
  status?: AuthorityStatus;
  code?: string;
  reason?: string;
}> {
  try {
    if (!input.id || !input.revokedByGtid) {
      return { ok: false, code: "INVALID", reason: "id, revokedByGtid required" };
    }
    const existing = await db.delegatedAuthority.findUnique({ where: { id: input.id } }).catch(() => null);
    if (!existing) {
      return { ok: false, code: "NOT_FOUND", reason: "delegated authority not found" };
    }
    if (existing.status !== "ACTIVE") {
      return {
        ok: false,
        code: "INVALID_STATE",
        reason: `authority is ${existing.status}; only ACTIVE authorities can be revoked`,
      };
    }
    const updated = await db.delegatedAuthority.update({
      where: { id: existing.id },
      data: {
        status: "REVOKED",
        revokedAt: new Date(),
        revokedByGtid: input.revokedByGtid,
        revocationReason: input.reason ?? null,
      },
    });
    logger.info("[party-identity] delegated authority revoked", {
      authorityId: updated.id,
      revokedByGtid: input.revokedByGtid,
    });
    return { ok: true, authorityId: updated.id, status: "REVOKED" };
  } catch (e: any) {
    logger.error("[party-identity] revokeDelegatedAuthority failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

/**
 * Check a delegate's authorities with expiry evaluation. Authorities past
 * validUntil are reported with evaluation "EXPIRED" and lazily marked
 * status EXPIRED in the DB. limitations JSON is parsed into the response.
 * valid = at least one in-window ACTIVE authority.
 */
export async function checkDelegatedAuthority(input: CheckAuthorityInput): Promise<{
  ok: boolean;
  valid?: boolean;
  validCount?: number;
  authorities?: Array<Record<string, unknown>>;
  code?: string;
  reason?: string;
}> {
  try {
    if (!input.delegateGtid) {
      return { ok: false, code: "INVALID", reason: "delegateGtid required" };
    }
    const now = new Date();
    const rows = await db.delegatedAuthority
      .findMany({
        where: { delegateGtid: input.delegateGtid, status: "ACTIVE" },
        orderBy: { createdAt: "desc" },
        take: 100,
      })
      .catch(() => []);

    const authorities: Array<Record<string, unknown>> = [];
    const staleIds: string[] = [];
    for (const r of rows) {
      const expired = isPastWindow(r.validUntil, now);
      if (expired) staleIds.push(r.id);
      authorities.push({
        id: r.id,
        principalGtid: r.principalGtid,
        delegateGtid: r.delegateGtid,
        authorityType: r.authorityType,
        scopeDescription: r.scopeDescription,
        limitations: parseJsonField(r.limitations),
        grantedByGtid: r.grantedByGtid,
        validFrom: toIsoOrNull(r.validFrom),
        validUntil: toIsoOrNull(r.validUntil),
        status: expired ? "EXPIRED" : "ACTIVE",
        evaluation: expired ? "EXPIRED" : "VALID",
      });
    }

    // Lazy expiry: mark past-validUntil authorities EXPIRED (bounded).
    if (staleIds.length > 0) {
      try {
        await db.delegatedAuthority.updateMany({
          where: { id: { in: staleIds } },
          data: { status: "EXPIRED" },
        });
      } catch (e: any) {
        logger.warn("[party-identity] delegated authority lazy expire failed (non-fatal)", { error: e?.message });
      }
    }

    const validCount = authorities.filter((a) => a.evaluation === "VALID").length;
    return { ok: true, valid: validCount > 0, validCount, authorities };
  } catch (e: any) {
    logger.error("[party-identity] checkDelegatedAuthority failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

// ============ 6. Maintenance ============

/**
 * Utility: mark ACTIVE PartyRoleAssignments past their effectiveUntil as
 * EXPIRED (single bounded updateMany — safe to call from a cron or route).
 */
export async function expireStaleAssignments(): Promise<{
  ok: boolean;
  expired?: number;
  reason?: string;
}> {
  try {
    const now = new Date();
    const res = await db.partyRoleAssignment.updateMany({
      where: { status: "ACTIVE", effectiveUntil: { lt: now } },
      data: { status: "EXPIRED" },
    });
    if (res.count > 0) {
      logger.info("[party-identity] expired stale assignments", { count: res.count });
    }
    return { ok: true, expired: res.count };
  } catch (e: any) {
    logger.error("[party-identity] expireStaleAssignments failed", { error: e?.message });
    return { ok: false, reason: e?.message || "internal error" };
  }
}
