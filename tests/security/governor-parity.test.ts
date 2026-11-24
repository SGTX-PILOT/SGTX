// ═══════════════════════════════════════════════════════════════════════════════
// R1 SAFETY NET — Governor authorization parity
// ═══════════════════════════════════════════════════════════════════════════════
//
// Protects the Governor authorization layer during the UI renovation:
//
//   1. GATE REGISTRY PARITY — the GOVERNOR_GATES registry (single source of
//      truth, src/lib/sgtx/governor/gates-registry.ts) is pinned against
//      the committed snapshot at baseline 9bd38ebe: 76 gates, the 33 buyer
//      gates in Phase 1 (the "33 buyer gates" the renovation must not touch),
//      12 in Phase 2, 13 in Phase 3, 18 in Phase 5 — IDs, phases, severities.
//      Any gate addition/removal/re-phase fails here.
//
//   2. ENFORCEMENT PARITY — every /api route file that calls requireGovernor()
//      is pinned against the committed consumer manifest (1,008 routes at
//      baseline). Removing Governor enforcement from any route fails here.
//
//   3. HELPER SEMANTICS PARITY — require-governor.ts must keep its CERT-34
//      JWT-wins-over-body actor derivation and its fail-closed error path.
//
// Deliberate gate changes must regenerate the fixtures in the SAME reviewed
// commit: bun run scripts/cert/r1-snapshots.ts

import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// In-memory test double for the Prisma client — gates-registry imports db but
// the validators only touch it lazily; importing the registry must not need
// a live database. (Same pattern as oneclick-governor-regression.test.ts.)
vi.mock('@/lib/db', () => ({ db: {} }));

const { GOVERNOR_GATES } = await import('@/lib/sgtx/governor/gates-registry');

const gatesSnapshot = JSON.parse(
  readFileSync(resolve(process.cwd(), 'tests/security/fixtures/governor-gates-snapshot.json'), 'utf-8'),
) as {
  totalGates: number;
  phaseCounts: Record<string, number>;
  gates: Array<{ gateId: string; phase: number; severity: string; description: string }>;
};

const consumerManifest = JSON.parse(
  readFileSync(resolve(process.cwd(), 'tests/security/fixtures/governor-consumer-manifest.json'), 'utf-8'),
) as { consumerCount: number; consumers: string[] };

describe('R1: Governor gate registry parity (76 gates, 33 buyer gates in Phase 1)', () => {
  it('total gate count matches the baseline snapshot', () => {
    expect(GOVERNOR_GATES.length).toBe(gatesSnapshot.totalGates);
    expect(gatesSnapshot.totalGates).toBe(76);
  });

  it('Phase 1 retains exactly the 33 buyer gates (the renovation must not change them)', () => {
    const phase1 = GOVERNOR_GATES.filter((g) => g.phase === 1);
    expect(phase1.length).toBe(33);
  });

  it('phase distribution matches the baseline snapshot (1:33, 2:12, 3:13, 5:18)', () => {
    const counts: Record<string, number> = {};
    for (const g of GOVERNOR_GATES) counts[String(g.phase)] = (counts[String(g.phase)] || 0) + 1;
    expect(counts).toEqual(gatesSnapshot.phaseCounts);
    expect(counts).toEqual({ '1': 33, '2': 12, '3': 13, '5': 18 });
  });

  it('every gate ID, phase, and severity matches the snapshot (no additions, removals, re-classifications)', () => {
    const current = GOVERNOR_GATES.map((g) => ({
      gateId: g.gateId,
      phase: g.phase,
      severity: g.severity,
      description: g.description,
    }));
    expect(current).toEqual(gatesSnapshot.gates);
  });

  it('gate IDs are unique and every gate carries a validator, severity, and description', () => {
    const ids = GOVERNOR_GATES.map((g) => g.gateId);
    expect(new Set(ids).size).toBe(ids.length);
    for (const g of GOVERNOR_GATES) {
      expect(typeof g.validator).toBe('function');
      expect(['CRITICAL', 'WARNING']).toContain(g.severity);
      expect(g.description.length).toBeGreaterThan(0);
    }
  });

  it('the 33 Phase-1 buyer gate IDs are pinned exactly (G1U1…G1U33)', () => {
    const phase1Ids = GOVERNOR_GATES.filter((g) => g.phase === 1).map((g) => g.gateId).sort();
    expect(phase1Ids).toEqual(
      Array.from({ length: 33 }, (_, i) => `G1U${i + 1}`).sort(),
    );
  });
});

describe('R1: Governor enforcement parity (requireGovernor consumers)', () => {
  it('every route file that enforced the Governor at baseline still does (no dropped enforcement)', () => {
    const manifest = new Set(consumerManifest.consumers);
    expect(consumerManifest.consumerCount).toBe(1008);

    // Verify each manifest entry still exists on disk and still calls
    // requireGovernor — a removed route or stripped enforcement fails here.
    const lost: string[] = [];
    for (const rel of manifest) {
      let src = '';
      try {
        src = readFileSync(resolve(process.cwd(), rel), 'utf-8');
      } catch {
        lost.push(`${rel} (file missing)`);
        continue;
      }
      if (!src.includes('requireGovernor')) lost.push(`${rel} (no requireGovernor call)`);
    }
    expect(lost, [
      'routes lost their Governor enforcement:',
      ...lost.slice(0, 20),
    ].join('\n')).toEqual([]);
  });
});

describe('R1: require-governor helper semantics parity (CERT-34 + fail-closed)', () => {
  const helperSrc = readFileSync(
    resolve(process.cwd(), 'src/lib/sgtx/governor/require-governor.ts'),
    'utf-8',
  );

  it('actor identity is derived from the JWT, never the body (CERT-34)', () => {
    expect(helperSrc).toMatch(/getCaller/);
    expect(helperSrc).toMatch(/authoritativeActorGtid = caller\.tenantGtid/);
    expect(helperSrc).toMatch(/impersonation blocked/);
  });

  it('the helper fails CLOSED when the Governor itself errors', () => {
    expect(helperSrc).toMatch(/fail[- ]closed/i);
    expect(helperSrc).toMatch(/503/);
  });
});
