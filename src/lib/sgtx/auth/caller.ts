import { NextRequest } from "next/server";

export interface CallerIdentity {
  tenantGtid: string | null;
  employeeId: string | null;
  role: string;
  mfaVerified: boolean;
  isAuthenticated: boolean;
}

export function getCaller(req: NextRequest): CallerIdentity {
  const tenantGtid = req.headers.get("x-tenant-gtid");
  const employeeId = req.headers.get("x-employee-id");
  const role = req.headers.get("x-role") || "USER";
  const mfaVerified = req.headers.get("x-mfa-verified") === "true";
  return { tenantGtid: tenantGtid || null, employeeId: employeeId || null, role, mfaVerified, isAuthenticated: !!tenantGtid };
}

export function authorizeTenant(caller: CallerIdentity, targetTenantGtid: string): { authorized: boolean; error?: string } {
  // V21.2.10 P0 CONTAINMENT (2026-12-14, audit 3-c FC-4 / §8.1 + P0.5 item #8):
  // unauthenticated callers are NEVER authorized for tenant-scoped access.
  // The previous fail-open behavior (`!isAuthenticated → authorized`) let
  // anonymous requests pass tenant-isolation checks by design.
  if (!caller.isAuthenticated || !caller.tenantGtid) {
    return { authorized: false, error: "Authentication required for tenant-scoped access" };
  }
  if (caller.tenantGtid === targetTenantGtid) return { authorized: true };
  if (caller.role === "OWNER" || caller.role === "ADMIN") return { authorized: true };
  return { authorized: false, error: `Caller ${caller.tenantGtid} is not authorized to access tenant ${targetTenantGtid}` };
}

export function requireAdmin(caller: CallerIdentity): { authorized: boolean; error?: string } {
  // V21.2.10 P0 CONTAINMENT (2026-12-14, audit 3-c FC-4 / §8.1 + P0.5 item #8):
  // admin checks fail closed for unauthenticated callers.
  if (!caller.isAuthenticated) {
    return { authorized: false, error: "Authentication required for admin access" };
  }
  if (caller.role !== "OWNER" && caller.role !== "ADMIN") return { authorized: false, error: "Admin access required" };
  return { authorized: true };
}
