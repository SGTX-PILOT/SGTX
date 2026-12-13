// ═══════════════════════════════════════════════════════════════════════════════
// CERT-4: Canonical Portal Registry — unit tests
// ═══════════════════════════════════════════════════════════════════════════════
//
// PHASE 1 REGISTRY-INTEGRITY CORRECTION (2026-12-05): this suite was
// `describe.skip`'d against an aspirational 204-tab schema. It now asserts
// the REAL canonical registry — PORTALS in src/lib/sgtx/portal-config.ts
// (12 portals / 247 tabs) — and validateRegistry() performs real checks
// (duplicate ids, labels, GTIDs, canonical counts). The gate can fail again.

import { describe, it, expect } from 'vitest';
import {
  CANONICAL_NAVIGATION_REGISTRY,
  validateRegistry,
  getPortalById,
  getAllTabIds,
  getTabSpec,
  PERMISSION_ALLOWLIST,
} from '@/lib/sgtx/canonical-navigation-registry';

const CANONICAL_PORTAL_IDS = [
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
];

describe('CERT-4: Canonical Portal Registry (real 12-portal / 247-tab registry)', () => {
  it('validateRegistry passes with zero errors', () => {
    const result = validateRegistry();
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it('contains exactly 12 portals', () => {
    expect(CANONICAL_NAVIGATION_REGISTRY.portals).toHaveLength(12);
  });

  it('has the canonical 12 portal IDs', () => {
    const ids = CANONICAL_NAVIGATION_REGISTRY.portals.map((p) => p.id).sort();
    expect(ids).toEqual(CANONICAL_PORTAL_IDS);
  });

  it('has 247 total tabs (blueprint v20.0 §5 / v21.3 §31.3 canonical inventory)', () => {
    const total = CANONICAL_NAVIGATION_REGISTRY.portals.reduce(
      (sum, p) => sum + p.tabs.length,
      0,
    );
    expect(total).toBe(247);
  });

  it('GOV portal has its canonical 36 tabs (Live Trade Monitor restored, §16.8.9)', () => {
    const gov = CANONICAL_NAVIGATION_REGISTRY.portals.find((p) => p.id === 'gov');
    expect(gov?.tabs).toHaveLength(36);
    expect(gov?.tabs.map((t) => t.id)).toContain('live-monitor');
  });

  it('has no duplicate portal IDs', () => {
    const result = validateRegistry();
    expect(result.duplicatePortalIds).toEqual([]);
  });

  it('has no duplicate tab IDs within a portal', () => {
    const result = validateRegistry();
    expect(Object.keys(result.duplicateTabIds)).toHaveLength(0);
  });

  it('every portal declares a default demo tenant GTID in the canonical format', () => {
    for (const p of CANONICAL_NAVIGATION_REGISTRY.portals) {
      expect(p.defaultTenantGtid).toMatch(/^SGTX-[A-Z]{2}-[A-Z]{2,4}-\d{6}-[A-Z0-9]{4}$/);
    }
  });

  it('every tab carries a non-empty label', () => {
    for (const p of CANONICAL_NAVIGATION_REGISTRY.portals) {
      for (const t of p.tabs) {
        expect(typeof t.label).toBe('string');
        expect(t.label.length).toBeGreaterThan(0);
      }
    }
  });

  it('the permission allowlist is non-empty (registry permission vocabulary)', () => {
    expect(PERMISSION_ALLOWLIST.length).toBeGreaterThan(0);
  });

  it('getPortalById returns the correct portal', () => {
    const buyer = getPortalById('trader-buyer');
    expect(buyer).toBeDefined();
    expect(buyer?.name).toContain('Buyer');
    expect(buyer?.role).toBe('Importer');
    expect(buyer?.roleCode).toBe('TRADER_BUYER');
  });

  it('getTabSpec returns the correct tab', () => {
    const tab = getTabSpec('trader-buyer', 'new-trade');
    expect(tab).toBeDefined();
    expect(tab?.label).toBe('New Trade Request');
  });

  it('getAllTabIds returns 247 entries', () => {
    expect(getAllTabIds()).toHaveLength(247);
  });

  it('the withdrawn defi tab is disabled, not silently active', () => {
    const tab = getTabSpec('bank', 'defi');
    expect(tab).toBeDefined();
    expect(tab?.disabled).toBe(true);
  });

  it('admin portal has the command-center tab', () => {
    const tab = getTabSpec('admin', 'command-center');
    expect(tab).toBeDefined();
  });
});
