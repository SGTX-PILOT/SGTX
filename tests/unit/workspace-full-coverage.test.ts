// ═══════════════════════════════════════════════════════════════════════════════
// R1 SAFETY NET — assertFullCoverage automated enforcement
// ═══════════════════════════════════════════════════════════════════════════════
//
// Wires `assertFullCoverage()` (src/lib/sgtx/workspace-config.ts) into the
// automated test + CI enforcement path. The function existed but was called
// NOWHERE — dead code. It is the hard gate that guarantees the six-workspace
// consolidated sidebar does not silently LOSE a registered tab:
//
//   every tab registered in portal-config.ts PORTALS must appear in exactly
//   one workspace of PORTAL_WORKSPACES (missing tab = lost capability).
//
// BEFORE the R1 fix, 42 registered tabs were invisible in the default
// 6-workspace sidebar (the N1–N10 engine tabs, corridor/ESG/fraud-radar/
// saga/ais-live surfaces were only reachable via Expert Mode). The mapping
// was completed at baseline 9bd38ebe with ZERO tab removals/renames and
// ZERO changes to the six-workspace model or the 12-portal architecture.
//
// This suite runs in CI (`bun run test:ci`) — any future tab that is added
// to portal-config.ts without a workspace mapping FAILS here.

import { describe, it, expect } from 'vitest';
import { PORTALS } from '@/lib/sgtx/portal-config';
import {
  assertFullCoverage,
  PORTAL_WORKSPACES,
  WORKSPACES,
  visibleWorkspaces,
} from '@/lib/sgtx/workspace-config';

/** portalId → registered tab IDs, derived from the authoritative PORTALS registry. */
const portalTabs: Record<string, string[]> = Object.fromEntries(
  PORTALS.map((p) => [p.id, p.tabs.map((t) => t.id)]),
);

describe('R1: assertFullCoverage — every registered tab maps to exactly one workspace', () => {
  const result = assertFullCoverage(portalTabs);

  it('coverage is ok (no missing tabs, no duplicate workspace assignments)', () => {
    expect(result.ok).toBe(true);
  });

  it('no registered tab is missing from the workspace mapping (capability-loss guard)', () => {
    expect(result.missing).toEqual([]);
  });

  it('no tab is listed in two workspaces of the same portal', () => {
    expect(result.duplicates).toEqual([]);
  });

  it('reverse guard: no ghost tabs (workspace entries must all be registered tabs)', () => {
    const registered = new Set(PORTALS.flatMap((p) => p.tabs.map((t) => t.id)));
    const ghosts: string[] = [];
    for (const [portalId, mapping] of Object.entries(PORTAL_WORKSPACES)) {
      for (const [ws, tabs] of Object.entries(mapping)) {
        for (const tab of tabs ?? []) {
          if (!registered.has(tab)) ghosts.push(`${portalId}:${ws}:${tab}`);
        }
      }
    }
    expect(ghosts).toEqual([]);
  });

  it('the six-workspace mental model is unchanged (exactly 6 canonical workspaces)', () => {
    expect(WORKSPACES).toHaveLength(6);
    expect(WORKSPACES.map((w) => w.id)).toEqual([
      'home', 'trades', 'ops', 'money', 'trust', 'admin',
    ]);
  });

  it('the 12-portal architecture is unchanged (every portal has a workspace mapping)', () => {
    expect(PORTALS).toHaveLength(12);
    for (const p of PORTALS) {
      expect(PORTAL_WORKSPACES[p.id], `portal ${p.id} must have a workspace mapping`).toBeDefined();
    }
  });

  it('total workspace-listed tabs equal the 247 registered tabs (nothing lost, nothing invented)', () => {
    const listed = Object.values(PORTAL_WORKSPACES).reduce(
      (sum, mapping) => sum + Object.values(mapping).reduce((s, tabs) => s + (tabs?.length ?? 0), 0),
      0,
    );
    const registered = PORTALS.reduce((sum, p) => sum + p.tabs.length, 0);
    expect(listed).toBe(registered);
    expect(registered).toBe(247);
  });

  it('visibleWorkspaces() only ever returns canonical workspace definitions', () => {
    const canonicalIds = new Set(WORKSPACES.map((w) => w.id));
    for (const p of PORTALS) {
      for (const ws of visibleWorkspaces(p.id)) {
        expect(canonicalIds.has(ws.id)).toBe(true);
      }
    }
  });
});
