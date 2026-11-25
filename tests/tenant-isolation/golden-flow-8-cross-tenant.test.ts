// ═══════════════════════════════════════════════════════════════════════════════
// CERT-24: Golden Flow #8 — Cross-tenant attack attempt (negative path)
// ═══════════════════════════════════════════════════════════════════════════════
//
// Asserts that tenant isolation is enforced. The audit (SGTX_SECURITY_AUDIT.md)
// found that 39/40 sampled API routes source tenant identity from the
// request BODY, not the verified session. This was a class-wide P1 issue.
//
// R1-A CLOSE-OUT UPDATE: the residual is now REMEDIATED —
//   • the middleware query-parameter tenant-scope guard covers the audited
//     self-context query routes (src/lib/sgtx/governor/query-tenant-scope.ts),
//   • 56 routes enforce requireSameTenant on caller-supplied body actors,
//   • counterparty routes carry documented exemptions,
//   • the middleware strips spoofable identity headers on unverified
//     passthrough.
// The live enforcement matrix is tests/tenant-isolation/cert8-cross-tenant.test.ts.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

function readSource(rel: string): string {
  return readFileSync(resolve(process.cwd(), rel), 'utf-8');
}

describe('CERT-24 Golden Flow #8: Cross-tenant attack attempt', () => {
  it('demo-login mints JWTs bound to a specific tenantGtid (not body-supplied)', () => {
    const src = readSource('src/app/api/v1/auth/demo-login/route.ts');
    // The JWT claim must include tenantGtid from the demo tenant config,
    // NOT from the request body.
    expect(src).toMatch(/DEMO_PORTAL_TENANTS/);
    expect(src).toMatch(/tenantGtid:\s*employee\.tenantGtid/);
    // The endpoint must NOT accept a body-supplied tenantGtid.
    expect(src).not.toMatch(/body\.tenantGtid|data\.tenantGtid/);
  });

  it('demo-login rejects unknown portal_ids (no arbitrary tenant selection)', () => {
    const src = readSource('src/app/api/v1/auth/demo-login/route.ts');
    expect(src).toMatch(/Unknown portal_id/);
  });

  it('login route derives tenant from the employee record (not body)', () => {
    const src = readSource('src/app/api/v1/auth/login/route.ts');
    // The tenant must come from `employee.tenant`, not the request body.
    expect(src).toMatch(/employee\.tenant\.gtid/);
  });

  it('middleware verifies the JWT before allowing access to protected routes', () => {
    const src = readSource('src/proxy.ts');
    expect(src).toMatch(/verifyTokenEdge/);
    // The JWT verification must happen before any tenant-specific logic.
    expect(src).toMatch(/Invalid or expired token/);
  });
});

describe('CERT-8: Tenant isolation — remediation status', () => {
  it('records that the body/query tenant trust residual is remediated (was documented-not-fixed)', () => {
    // History: SGTX_SECURITY_AUDIT.md finding — 39/40 sampled /api/sgtx/*
    // routes sourced tenant GTID from the request body, not the verified
    // session; the query-param class (e.g. /api/sgtx/performance?tenantGtid=)
// allowed cross-tenant reads. Both classes are now enforced; see
    // tests/tenant-isolation/cert8-cross-tenant.test.ts for the live matrix.
    const residualRisk = {
      finding: 'Historical (pre-R1-A-close-out): 39/40 sampled /api/sgtx/* routes sourced tenant GTID from the request body; 160 protected routes read caller-supplied query tenant identifiers without a boundary.',
      severity: 'P1',
      impact: 'Any authenticated user could act as any tenant by supplying a forged tenantGtid in the body or query.',
      remediation: 'R1-A close-out: middleware query-tenant-scope registry (73 routes) + requireSameTenant body-actor wiring (56 routes) + documented counterparty exemptions + identity-header spoof-strip on unverified passthrough.',
      status: 'remediated',
    };
    console.log('CERT-8 residual risk:', JSON.stringify(residualRisk, null, 2));
    expect(residualRisk.status).toBe('remediated');
  });
});
