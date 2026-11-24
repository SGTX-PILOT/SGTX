// ═══════════════════════════════════════════════════════════════════════════════
// CERT-4 / CERT-26 / R1: Canonical Navigation Registry Validator
// ═══════════════════════════════════════════════════════════════════════════════
//
// Run via: `bun run scripts/cert/validate-registry.ts`
// Exits non-zero if the canonical navigation registry has:
//   * duplicate portal IDs
//   * duplicate tab IDs within a portal
//   * orphan tabs (tabs registered but with no known screen)
//   * missing/invalid permissions
//
// R1 SAFETY-NET EXTENSION: the validator now ALSO enforces the six-workspace
// mapping completeness via assertFullCoverage() — every tab registered in
// portal-config.ts must appear in exactly one workspace of
// workspace-config.ts PORTAL_WORKSPACES (a missing mapping would make the
// tab unreachable in the default sidebar = a lost capability). Before the
// R1 fix, 42 registered tabs were missing from the mapping.
//
// This script is invoked by the CI `registry-validate` job (see
// .github/workflows/ci.yml). It is the hard gate that prevents the
// canonical navigation registry from drifting.

import { CANONICAL_NAVIGATION_REGISTRY, validateRegistry } from '../../src/lib/sgtx/canonical-navigation-registry';
import { PORTALS } from '../../src/lib/sgtx/portal-config';
import { assertFullCoverage } from '../../src/lib/sgtx/workspace-config';

let failed = false;

// ── 1. CERT-4: canonical registry validation ─────────────────────────────────
const result = validateRegistry();

console.log('═══════════════════════════════════════════════════════════════');
console.log('  SGTX Canonical Navigation Registry Validation (CERT-4)');
console.log('═══════════════════════════════════════════════════════════════');
console.log(`  Portals: ${result.portalCount}`);
console.log(`  Tabs:    ${result.tabCount}`);
console.log(`  OK:     ${result.ok}`);
console.log('───────────────────────────────────────────────────────────────');

if (result.errors.length > 0) {
  console.log('\n❌ ERRORS (must fix):');
  for (const e of result.errors) console.log(`  - ${e}`);
  failed = true;
}
if (result.warnings.length > 0) {
  console.log('\n⚠️  WARNINGS (should review):');
  for (const w of result.warnings) console.log(`  - ${w}`);
}

// Also dump orphan tabs in a parseable format for the route-coverage test.
if (Object.keys(result.orphanTabs).length > 0) {
  console.log('\n📋 Orphan tabs (registered but no known screen):');
  for (const [pid, tabs] of Object.entries(result.orphanTabs)) {
    console.log(`  ${pid}: ${tabs.join(', ')}`);
  }
}

// Baseline parity (R1): portal/tab counts must match the approved baseline.
if (result.portalCount !== 12) {
  console.log(`\n❌ BASELINE PARITY: expected 12 portals, found ${result.portalCount} (12-portal architecture must not change)`);
  failed = true;
}
if (result.tabCount !== 247) {
  console.log(`\n❌ BASELINE PARITY: expected 247 registered tabs (baseline 9bd38ebe), found ${result.tabCount} — a tab was added or removed without review`);
  failed = true;
}

// ── 2. R1: six-workspace mapping completeness (assertFullCoverage) ────────────
console.log('\n═══════════════════════════════════════════════════════════════');
console.log('  R1 Workspace Full Coverage (assertFullCoverage)');
console.log('═══════════════════════════════════════════════════════════════');

const portalTabs: Record<string, string[]> = Object.fromEntries(
  PORTALS.map((p) => [p.id, p.tabs.map((t) => t.id)]),
);
const coverage = assertFullCoverage(portalTabs);

console.log(`  OK:       ${coverage.ok}`);
console.log(`  Missing:   ${coverage.missing.length}`);
console.log(`  Duplicates:${coverage.duplicates.length}`);

if (coverage.missing.length > 0) {
  console.log('\n❌ REGISTERED TABS WITHOUT A WORKSPACE (capability-loss — the tab is unreachable in the default sidebar):');
  for (const m of coverage.missing.slice(0, 50)) console.log(`  - ${m.portal}:${m.tab}`);
  if (coverage.missing.length > 50) console.log(`  … ${coverage.missing.length - 50} more`);
  failed = true;
}
if (coverage.duplicates.length > 0) {
  console.log('\n❌ TABS LISTED IN TWO WORKSPACES OF THE SAME PORTAL:');
  for (const d of coverage.duplicates.slice(0, 50)) console.log(`  - ${d.portal}:${d.tab}`);
  failed = true;
}

// Reverse check: no ghost workspace entries (tabs that are not registered).
const registered = new Set(PORTALS.flatMap((p) => p.tabs.map((t) => t.id)));
const ghosts: string[] = [];
const { PORTAL_WORKSPACES } = await import('../../src/lib/sgtx/workspace-config');
for (const [pid, mapping] of Object.entries(PORTAL_WORKSPACES)) {
  for (const [ws, tabs] of Object.entries(mapping)) {
    for (const tab of tabs ?? []) {
      if (!registered.has(tab)) ghosts.push(`${pid}:${ws}:${tab}`);
    }
  }
}
if (ghosts.length > 0) {
  console.log('\n❌ GHOST WORKSPACE ENTRIES (not registered in portal-config.ts):');
  for (const g of ghosts) console.log(`  - ${g}`);
  failed = true;
} else {
  console.log('  Ghosts:   0');
}

console.log('\n═══════════════════════════════════════════════════════════════');
if (!failed) {
  console.log('  ✅ REGISTRY + WORKSPACE COVERAGE VALID — no errors');
  process.exit(0);
} else {
  console.log('  ❌ REGISTRY INVALID — see errors above');
  process.exit(1);
}
