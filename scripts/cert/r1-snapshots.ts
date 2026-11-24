// ═══════════════════════════════════════════════════════════════════════════════
// R1 SAFETY NET — Renovation baseline snapshot generator
// ═══════════════════════════════════════════════════════════════════════════════
//
// Regenerates the committed parity fixtures consumed by:
//   • tests/route-coverage/app-route-parity.test.ts  (app router page + API
//     route surface — protects route parity during the renovation)
//   • tests/security/governor-parity.test.ts         (Governor gate registry
//     snapshot + requireGovernor consumer manifest — protects Governor
//     authorization parity during the renovation)
//
// Run (from repo root):
//   bun run scripts/cert/r1-snapshots.ts
//
// Any deliberate route/gate change during the renovation MUST be accompanied
// by a regeneration of these fixtures IN THE SAME COMMIT, so the parity tests
// fail loudly in CI for accidental drift and pass for reviewed changes.

import { readdirSync, statSync, writeFileSync, mkdirSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = process.cwd();
const APP_DIR = join(ROOT, "src", "app");

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else out.push(relative(ROOT, full).split(/[\\/]/).join("/"));
  }
  return out;
}

// ── 1. App router route surface ──────────────────────────────────────────────
const appFiles = walk(APP_DIR);
const pages = appFiles
  .filter((f) => f.endsWith("/page.tsx") || f === "src/app/page.tsx")
  .sort();
const apiRoutes = appFiles
  .filter((f) => f.endsWith("/route.ts"))
  .sort();

const routeManifest = {
  generatedFromBaseline: "9bd38ebe3750d151de6c7405840eec7b241146dc",
  note:
    "R1 renovation safety net. Pages = Next.js App Router UI routes (src/app/**/page.tsx). " +
    "ApiRoutes = API route handlers (src/app/api/**/route.ts). Any addition/removal/rename " +
    "fails tests/route-coverage/app-route-parity.test.ts until this manifest is regenerated " +
    "with `bun run scripts/cert/r1-snapshots.ts` in the same reviewed commit.",
  pageRoutes: pages,
  apiRoutes,
};
mkdirSync(join(ROOT, "tests", "route-coverage", "fixtures"), { recursive: true });
writeFileSync(
  join(ROOT, "tests", "route-coverage", "fixtures", "app-route-manifest.json"),
  JSON.stringify(routeManifest, null, 2) + "\n",
);
console.log(`app-route-manifest.json: ${pages.length} pages, ${apiRoutes.length} api routes`);

// ── 2. requireGovernor consumer manifest (Governor authorization parity) ─────
// Every route file that enforces the Governor via requireGovernor() is pinned
// here; the parity test fails if any file loses its Governor enforcement.
import { readFileSync } from "node:fs";
const apiDir = join(ROOT, "src", "app", "api");
const apiFiles = walk(apiDir);
const governorConsumers = apiFiles
  .filter((f) => f.endsWith(".ts"))
  .filter((f) => readFileSync(join(ROOT, f), "utf-8").includes("requireGovernor"))
  .sort();

const consumerManifest = {
  generatedFromBaseline: "9bd38ebe3750d151de6c7405840eec7b241146dc",
  note:
    "R1 renovation safety net. Every /api route file that calls requireGovernor() " +
    "(the Governor decision gate). Removing Governor enforcement from any listed " +
    "route fails tests/security/governor-parity.test.ts until this manifest is " +
    "regenerated with `bun run scripts/cert/r1-snapshots.ts` in the same reviewed commit.",
  consumerCount: governorConsumers.length,
  consumers: governorConsumers,
};
writeFileSync(
  join(ROOT, "tests", "security", "fixtures", "governor-consumer-manifest.json"),
  JSON.stringify(consumerManifest, null, 2) + "\n",
);
console.log(`governor-consumer-manifest.json: ${governorConsumers.length} routes enforce the Governor`);

// ── 3. Governor gates registry snapshot (single source of truth: gates-registry.ts)
const gates = (await import("../../src/lib/sgtx/governor/gates-registry.ts")).GOVERNOR_GATES;
const phaseCounts: Record<string, number> = {};
for (const g of gates) phaseCounts[String(g.phase)] = (phaseCounts[String(g.phase)] || 0) + 1;
const gateSnapshot = {
  generatedFromBaseline: "9bd38ebe3750d151de6c7405840eec7b241146dc",
  note:
    "R1 renovation safety net. Snapshot of GOVERNOR_GATES (76 gates: Phase 1 = the 33 " +
    "buyer gates, Phase 2 = 12, Phase 3 = 13, Phase 5 = 18). Any gate addition/removal/" +
    "re-phase/re-severity fails tests/security/governor-parity.test.ts until this " +
    "snapshot is regenerated with `bun run scripts/cert/r1-snapshots.ts` in the same reviewed commit.",
  totalGates: gates.length,
  phaseCounts,
  gates: gates.map((g: any) => ({
    gateId: g.gateId,
    phase: g.phase,
    severity: g.severity,
    description: g.description,
  })),
};
writeFileSync(
  join(ROOT, "tests", "security", "fixtures", "governor-gates-snapshot.json"),
  JSON.stringify(gateSnapshot, null, 2) + "\n",
);
console.log(`governor-gates-snapshot.json: ${gates.length} gates (${JSON.stringify(phaseCounts)})`);
