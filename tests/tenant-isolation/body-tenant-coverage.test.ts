// ═══════════════════════════════════════════════════════════════════════════════
// R1 SAFETY NET — body-supplied tenantGtid coverage enforcement (CI gate)
// ═══════════════════════════════════════════════════════════════════════════════
//
// The security audit (SGTX_SECURITY_AUDIT.md) found that a class of
// /api/sgtx routes sources the tenant identity from the request BODY rather
// than the verified session — the IDOR surface that assertTenantAccess was
// written to close (P0 fix F-006/F-007).
//
// This static test enforces the R1 wiring rule in CI:
//
//   EVERY /api/sgtx route file that reads a request-supplied tenantGtid
//   (body/payload/data.tenantGtid) MUST enforce the tenant-isolation
//   boundary via assertTenantAccess / requireSameTenant, OR appear in the
//   EXEMPTIONS registry below with a documented reason.
//
// Adding a new body-tenant route without the boundary check fails this
// test. Removing the check from a wired route also fails it.

import { describe, it, expect } from 'vitest';
import { readdirSync, statSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const API_DIR = join(ROOT, 'src', 'app', 'api', 'sgtx');

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

// Request-supplied tenant GTID patterns (the IDOR surface from the audit).
const BODY_TENANT_PATTERN =
  /body\.tenantGtid|body\?\.tenantGtid|data\.tenantGtid|payload\.tenantGtid|json\.tenantGtid|parsed\.tenantGtid/;

// Boundary enforcement markers (either the helper or the route wrapper).
const ENFORCEMENT_PATTERN = /assertTenantAccess|requireSameTenant/;

// ── Documented exemptions ─────────────────────────────────────────────────────
// Each entry maps route-file relative path → reason it does not need the
// assertTenantAccess wiring. Every exemption MUST have a reason; anything
// not wired and not listed here fails the test.
const EXEMPTIONS: Record<string, string> = {
  'src/app/api/sgtx/ustn/resolve/route.ts':
    'tenantGtid is derived from the VERIFIED JWT payload (verifyToken) as the caller identity — it is not a body-supplied target tenant.',
  'src/app/api/sgtx/ustn/autocomplete/route.ts':
    'tenantGtid is derived from the VERIFIED JWT payload as the caller identity — not a body-supplied target tenant.',
  'src/app/api/sgtx/tradetrust/verify/route.ts':
    'tenantGtid is derived EXCLUSIVELY from the verified access JWT (type==="access" enforced) — not a body-supplied target tenant.',
  'src/app/api/sgtx/portal-registration/shipping-line-docs/route.ts':
    'already enforces the identical boundary inline (Task 6-D P0 fix): body tenantGtid must match the JWT-derived caller, with the ADMIN/SGTX_ADMIN/PLATFORM_ADMIN/OWNER exemption.',
};

describe('R1: body-supplied tenantGtid routes enforce the tenant-isolation boundary', () => {
  it('every /api/sgtx route reading a request-supplied tenantGtid is wired or has a documented exemption', () => {
    const violations: string[] = [];
    const routeFiles = walk(API_DIR).filter((f) => f.endsWith('route.ts'));

    for (const file of routeFiles) {
      const relative = relPath(file);
      const src = readFileSync(file, 'utf-8');
      if (!BODY_TENANT_PATTERN.test(src)) continue;
      if (ENFORCEMENT_PATTERN.test(src)) continue;
      if (EXEMPTIONS[relative]) continue;
      violations.push(relative);
    }

    expect(violations, [
      'routes read a request-supplied tenantGtid WITHOUT the assertTenantAccess boundary and WITHOUT an exemption:',
      ...violations.map((v) => `  - ${v}`),
      'Wire them: const idor = requireSameTenant(req, body?.tenantGtid); if (idor) return idor;',
      'or add a documented exemption to EXEMPTIONS in tests/tenant-isolation/body-tenant-coverage.test.ts.',
    ].join('\n')).toEqual([]);
  });

  it('every exemption entry points at a real file that still reads a request-supplied tenantGtid (no stale exemptions)', () => {
    const stale: string[] = [];
    for (const relative of Object.keys(EXEMPTIONS)) {
      const file = join(ROOT, relative);
      let src = '';
      try {
        src = readFileSync(file, 'utf-8');
      } catch {
        stale.push(`${relative} (file missing)`);
        continue;
      }
      if (!BODY_TENANT_PATTERN.test(src)) stale.push(`${relative} (no longer reads a request-supplied tenantGtid)`);
    }
    expect(stale, `stale exemptions: ${stale.join(', ')}`).toEqual([]);
  });
});

function relPath(file: string): string {
  return file.slice(ROOT.length + 1).split(/[\\/]/).join('/');
}
