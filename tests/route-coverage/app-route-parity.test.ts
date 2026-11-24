// ═══════════════════════════════════════════════════════════════════════════════
// R1 SAFETY NET — App Router route parity (UI pages + API surface)
// ═══════════════════════════════════════════════════════════════════════════════
//
// Pins the reachable route surface at the renovation baseline 9bd38ebe:
//   • 19 Next.js App Router UI pages (src/app/**/page.tsx)
//   • 1,958 API route handlers (src/app/api/**/route.ts)
//
// During the UI renovation, ANY route addition / removal / rename fails this
// test until the committed manifest is regenerated IN THE SAME REVIEWED
// COMMIT with:
//
//   bun run scripts/cert/r1-snapshots.ts
//
// This is deliberately brittle — that is the protection. The /api/v1 and
// /api/sgtx contracts (paths, verbs, handlers) cannot drift silently.

import { describe, it, expect } from 'vitest';
import { readdirSync, statSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const APP_DIR = join(ROOT, 'src', 'app');

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

const manifest = JSON.parse(
  readFileSync(join(ROOT, 'tests', 'route-coverage', 'fixtures', 'app-route-manifest.json'), 'utf-8'),
) as { pageRoutes: string[]; apiRoutes: string[] };

function currentRouteSurface(): { pages: string[]; apiRoutes: string[] } {
  const appFiles = walk(APP_DIR).map((f) =>
    f.slice(ROOT.length + 1).split(/[\\/]/).join('/'),
  );
  return {
    pages: appFiles
      .filter((f) => f.endsWith('/page.tsx') || f === 'src/app/page.tsx')
      .sort(),
    apiRoutes: appFiles.filter((f) => f.endsWith('/route.ts')).sort(),
  };
}

function diff(expected: string[], actual: string[]): { added: string[]; removed: string[] } {
  const expectedSet = new Set(expected);
  const actualSet = new Set(actual);
  return {
    added: actual.filter((x) => !expectedSet.has(x)),
    removed: expected.filter((x) => !actualSet.has(x)),
  };
}

describe('R1: App Router UI page parity (19 pages at baseline 9bd38ebe)', () => {
  it('the UI page surface matches the committed manifest exactly', () => {
    const current = currentRouteSurface();
    const { added, removed } = diff(manifest.pageRoutes, current.pages);
    expect(
      { added, removed },
      [
        'UI page surface drifted from the renovation baseline manifest.',
        `added (${added.length}): ${added.join(', ')}`,
        `removed (${removed.length}): ${removed.join(', ')}`,
        'Deliberate route changes must regenerate the manifest in the same reviewed commit:',
        '  bun run scripts/cert/r1-snapshots.ts',
      ].join('\n'),
    ).toEqual({ added: [], removed: [] });
    expect(manifest.pageRoutes.length).toBe(19);
  });
});

describe('R1: API route parity (1,958 handlers at baseline 9bd38ebe)', () => {
  it('the /api route surface matches the committed manifest exactly (no silent contract change)', () => {
    const current = currentRouteSurface();
    const { added, removed } = diff(manifest.apiRoutes, current.apiRoutes);
    expect(
      { added, removed },
      [
        'API route surface drifted from the renovation baseline manifest.',
        `added (${added.length}): ${added.slice(0, 20).join(', ')}`,
        `removed (${removed.length}): ${removed.slice(0, 20).join(', ')}`,
        'The renovation must not modify the /api/v1 or /api/sgtx contracts. Deliberate',
        'changes require regeneration in the same reviewed commit:',
        '  bun run scripts/cert/r1-snapshots.ts',
      ].join('\n'),
    ).toEqual({ added: [], removed: [] });
    expect(manifest.apiRoutes.length).toBe(1958);
  });

  it('the vitest config keeps the full test directory set included (CI coverage of the safety net)', () => {
    const vitestSrc = readFileSync(join(ROOT, 'vitest.config.ts'), 'utf-8');
    for (const dir of [
      'tests/unit', 'tests/security', 'tests/tenant-isolation', 'tests/route-coverage',
    ]) {
      expect(vitestSrc, `vitest.config.ts must include ${dir}`).toContain(dir);
    }
  });
});
