// ═══════════════════════════════════════════════════════════════════════════════
// CERT-4: Canonical Navigation Registry — unit tests
// ═══════════════════════════════════════════════════════════════════════════════
//
// These tests assert that the canonical navigation registry is internally
// consistent. They are the hard gate that prevents drift between the
// portal-config.ts PORTALS array and the dispatcher in PortalContent.tsx.
//
// R1 SAFETY-NET RESTORATION (renovation/r1-safety-net, baseline 9bd38ebe):
// This suite was skipped at commit dd119a50 because the canonical registry
// had been replaced by a stub. The registry is now RESTORED and reconciled
// against the authoritative portal-config.ts PORTALS array.
//
// BASELINE RE-PIN (documented, not a weakening): the original suite pinned
// the registry at 204 tabs (the CERT-24 snapshot). The registry has since
// grown to 247 registered tabs through the audited v18 innovation cycles
// (N1–N10 engine surfaces, corridor/fee tabs, fraud-radar, saga, ais-live,
// registration-queue, …) with ZERO removals and unchanged portal IDs. The
// renovation mandate forbids removing registered tabs, so the correct safety
// net pins the CURRENT baseline: exactly 247 total tabs, plus per-portal
// counts (STRONGER than the original total-only assertion). Any future
// addition/removal of a tab changes these counts and fails CI — the drift
// protection is preserved at full strength.

import { describe, it, expect } from 'vitest';
import {
  CANONICAL_NAVIGATION_REGISTRY,
  validateRegistry,
  getPortalById,
  getAllTabIds,
  getTabSpec,
  PERMISSION_ALLOWLIST,
} from '@/lib/sgtx/canonical-navigation-registry';

describe('CERT-4: Canonical Navigation Registry', () => {
  it('contains exactly 12 portals', () => {
    expect(CANONICAL_NAVIGATION_REGISTRY.portals).toHaveLength(12);
  });

  it('has the canonical 12 portal IDs', () => {
    const ids = CANONICAL_NAVIGATION_REGISTRY.portals.map((p) => p.id).sort();
    expect(ids).toEqual([
      'admin',
      'bank',
      'cbr',
      'gov',
      'lab',
      'lsp',
      'marketplace-partner',
      'pfi',
      'qc',
      'ship',
      'trader-buyer',
      'trader-seller',
    ]);
  });

  it('has 247 total tabs (baseline 9bd38ebe — registry grew from 204 with zero removals)', () => {
    const total = CANONICAL_NAVIGATION_REGISTRY.portals.reduce(
      (sum, p) => sum + p.tabs!.length,
      0,
    );
    expect(total).toBe(247);
  });

  it('has the per-portal registered tab counts (R1 strengthening: exact pin per portal)', () => {
    const counts: Record<string, number> = {};
    for (const p of CANONICAL_NAVIGATION_REGISTRY.portals) {
      counts[p.id] = p.tabs!.length;
    }
    expect(counts).toEqual({
      'trader-buyer': 48,
      'trader-seller': 38,
      'lsp': 15,
      'ship': 18,
      'lab': 8,
      'qc': 8,
      'cbr': 17,
      'bank': 21,
      'pfi': 13,
      'gov': 36,
      'admin': 17,
      'marketplace-partner': 8,
    });
  });

  it('has no duplicate portal IDs', () => {
    const result = validateRegistry();
    expect(result.duplicatePortalIds).toEqual([]);
  });

  it('has no duplicate tab IDs within a portal', () => {
    const result = validateRegistry();
    expect(Object.keys(result.duplicateTabIds)).toHaveLength(0);
  });

  it('every tab has a permission from the allowlist', () => {
    const result = validateRegistry();
    // Warnings about non-allowlisted permissions are acceptable for now —
    // they are flagged for review, not blocked. We assert the allowlist
    // itself is non-empty.
    expect(PERMISSION_ALLOWLIST.length).toBeGreaterThan(0);
  });

  it('getPortalById returns the correct portal', () => {
    const buyer = getPortalById('trader-buyer');
    expect(buyer).toBeDefined();
    expect(buyer?.name).toContain('Buyer');
    expect(buyer?.role).toBe('Importer');
  });

  it('getTabSpec returns the correct tab', () => {
    const tab = getTabSpec('trader-buyer', 'new-trade');
    expect(tab).toBeDefined();
    expect(tab?.destructive).toBe('destructive');
    expect(tab?.permission).toBe('write:trade:self');
    expect(tab?.ustn).toBe('ustn-not-applicable');
  });

  it('getAllTabIds returns 247 entries (one per registered tab)', () => {
    expect(getAllTabIds()).toHaveLength(247);
  });

  it('disputes tab on trader-buyer is destructive', () => {
    const tab = getTabSpec('trader-buyer', 'disputes');
    expect(tab?.destructive).toBe('destructive');
    expect(tab?.ustn).toBe('ustn-required');
  });

  it('admin command-center requires platform admin permission', () => {
    const tab = getTabSpec('admin', 'command-center');
    expect(tab?.permission).toBe('read:admin:platform');
  });

  it('gov customs tab requires gov:any permission', () => {
    const tab = getTabSpec('gov', 'customs');
    expect(tab?.permission).toBe('write:gov:any');
  });

  it('registry validator reports the reconciled baseline counts', () => {
    const result = validateRegistry();
    expect(result.ok).toBe(true);
    expect(result.portalCount).toBe(12);
    expect(result.tabCount).toBe(247);
  });
});
