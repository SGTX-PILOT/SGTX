// ═══════════════════════════════════════════════════════════════════════════════
// R1 SAFETY NET — assertTenantAccess unit + cross-tenant boundary validation
// ═══════════════════════════════════════════════════════════════════════════════
//
// `assertTenantAccess` (P0 fix F-006/F-007, IDOR prevention) existed in
// src/lib/sgtx/governor/assert-tenant-access.ts but was imported NOWHERE —
// dead code. The R1 safety net wires it into the tenant-isolation boundary:
//
//   • assertTenantAccess(session, bodyTenantGtid) — the original helper,
//     byte-for-byte semantics preserved (verified below).
//   • requireSameTenant(req, bodyTenantGtid) — the route-level wrapper that
//     resolves the VERIFIED caller from the middleware-injected
//     x-tenant-gtid / x-role headers (set only after JWT verification in
//     src/proxy.ts) and delegates to assertTenantAccess.
//
// Boundary matrix validated:
//   1. same-tenant caller          → allowed (null)
//   2. cross-tenant caller         → 403 IDOR_DENIED with session exposure
//   3. admin roles                 → allowed cross-tenant (by design)
//   4. unauthenticated caller      → passthrough (middleware handles auth)
//   5. session.tenantGtid fallback → sub claim used as tenant identity

import { describe, it, expect } from 'vitest';
import { assertTenantAccess, requireSameTenant } from '@/lib/sgtx/governor/assert-tenant-access';

/** Minimal duck-typed NextRequest: getCaller() only reads req.headers.get(). */
function fakeReq(headers: Record<string, string>): any {
  return { headers: new Headers(headers) };
}

const TENANT_A = 'SGTX-EG-TRD-002139-7F3A';
const TENANT_B = 'SGTX-DE-TRD-001234-5B6C';

describe('R1: assertTenantAccess — original helper semantics (unchanged)', () => {
  it('allows same-tenant access (returns null)', () => {
    const res = assertTenantAccess({ sub: TENANT_A, tenantGtid: TENANT_A, role: 'TRADER_SELLER' }, TENANT_A);
    expect(res).toBeNull();
  });

  it('denies cross-tenant access with 403 IDOR_DENIED and the session GTID', async () => {
    const res = assertTenantAccess({ sub: TENANT_A, tenantGtid: TENANT_A, role: 'TRADER_SELLER' }, TENANT_B);
    expect(res).not.toBeNull();
    expect(res!.status).toBe(403);
    const body = await res!.json();
    expect(body.code).toBe('IDOR_DENIED');
    expect(body.session_gtid).toBe(TENANT_A);
    expect(body.error).toContain('Cross-tenant access denied');
    expect(body.error).toContain(TENANT_B);
  });

  it('allows ADMIN role cross-tenant access (admin exemption)', () => {
    const res = assertTenantAccess({ sub: TENANT_A, tenantGtid: TENANT_A, role: 'ADMIN' }, TENANT_B);
    expect(res).toBeNull();
  });

  it('allows SGTX_ADMIN role cross-tenant access', () => {
    const res = assertTenantAccess({ sub: TENANT_A, tenantGtid: TENANT_A, role: 'SGTX_ADMIN' }, TENANT_B);
    expect(res).toBeNull();
  });

  it('falls back to the sub claim when tenantGtid is absent (employee JWTs)', () => {
    const res = assertTenantAccess({ sub: TENANT_A, role: 'TRADER_SELLER' }, TENANT_B);
    expect(res).not.toBeNull();
    expect(res!.status).toBe(403);
  });

  it('allows an absent body tenant GTID (nothing to cross-check)', () => {
    const res = assertTenantAccess({ sub: TENANT_A, tenantGtid: TENANT_A, role: 'TRADER_SELLER' }, undefined as unknown as string);
    expect(res).toBeNull();
  });

  it('non-admin roles are NOT exempt (REGULATOR, BANK, LAB, …)', () => {
    for (const role of ['REGULATOR', 'BANK', 'LAB', 'CUSTOMS_BROKER', 'TRADER_BUYER', 'USER']) {
      const res = assertTenantAccess({ sub: TENANT_A, tenantGtid: TENANT_A, role }, TENANT_B);
      expect(res, `role ${role} must not bypass the boundary`).not.toBeNull();
    }
  });
});

describe('R1: requireSameTenant — route-level boundary (wiring wrapper)', () => {
  it('authenticated same-tenant caller → allowed (null)', () => {
    const req = fakeReq({ 'x-tenant-gtid': TENANT_A, 'x-role': 'TRADER_SELLER' });
    expect(requireSameTenant(req, TENANT_A)).toBeNull();
  });

  it('authenticated cross-tenant caller → 403 IDOR_DENIED (the enforced boundary)', async () => {
    const req = fakeReq({ 'x-tenant-gtid': TENANT_A, 'x-role': 'TRADER_SELLER' });
    const res = requireSameTenant(req, TENANT_B);
    expect(res).not.toBeNull();
    expect(res!.status).toBe(403);
    const body = await res!.json();
    expect(body.code).toBe('IDOR_DENIED');
    expect(body.session_gtid).toBe(TENANT_A);
  });

  it('PLATFORM_ADMIN (admin-portal demo role) is exempt — admin cross-tenant management flows survive', () => {
    const req = fakeReq({ 'x-tenant-gtid': 'SGTX-ZZ-ADM-000001-A1B2', 'x-role': 'PLATFORM_ADMIN' });
    expect(requireSameTenant(req, TENANT_B)).toBeNull();
  });

  it('unauthenticated caller → passthrough null (public/demo routes keep behavior; middleware enforces auth)', () => {
    const req = fakeReq({});
    expect(requireSameTenant(req, TENANT_B)).toBeNull();
  });

  it('authenticated caller with default USER role is still denied cross-tenant', () => {
    const req = fakeReq({ 'x-tenant-gtid': TENANT_A }); // getCaller defaults role to USER
    const res = requireSameTenant(req, TENANT_B);
    expect(res).not.toBeNull();
    expect(res!.status).toBe(403);
  });

  it('undefined / empty body tenantGtid → null (routes without tenantGtid unaffected)', () => {
    const req = fakeReq({ 'x-tenant-gtid': TENANT_A, 'x-role': 'TRADER_SELLER' });
    expect(requireSameTenant(req, undefined)).toBeNull();
    expect(requireSameTenant(req, null)).toBeNull();
    expect(requireSameTenant(req, '')).toBeNull();
  });

  it('cross-tenant read via query param is caught too (same wrapper, query-supplied value)', async () => {
    const req = fakeReq({ 'x-tenant-gtid': TENANT_A, 'x-role': 'LAB' });
    const res = requireSameTenant(req, TENANT_B);
    expect(res).not.toBeNull();
    const body = await res!.json();
    expect(body.code).toBe('IDOR_DENIED');
  });
});
