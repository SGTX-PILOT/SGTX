// ═══════════════════════════════════════════════════════════════════════════
// SGTX — safeJsonBody codemod (root-cause fix for stress-test F-2)
// ═══════════════════════════════════════════════════════════════════════════
// Patches POST route handlers that call `const X = await req.json()` or
// `const { a, b } = await req.json()` WITHOUT a try/catch, replacing each with
// the safeJsonBody guard that returns a clean 400 on malformed JSON instead of
// leaking a 500. Downstream variable names are preserved so call-site code is
// unchanged.
//
// Skip conditions: file already imports safeJsonBody; the req.json() call is
// inside a try block or uses .catch() (already protected).
//
// Usage:  node scripts/codemod-safejson.mjs            (apply)
//         node scripts/codemod-safejson.mjs --dry-run  (preview only)
// ═══════════════════════════════════════════════════════════════════════════
import { readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";

const DRY = process.argv.includes("--dry-run");

// Gather candidate files: everything under src/app/api with a bare req.json().
const files = execSync(
  `grep -rln "await req.json()" src/app/api/v1 src/app/api/sgtx 2>/dev/null`,
  { encoding: "utf8" },
).trim().split("\n").filter(Boolean);

let patched = 0;
let skipped = 0;
let totalReplacements = 0;

for (const file of files) {
  let src = readFileSync(file, "utf8");
  if (src.includes("safeJsonBody")) { skipped++; continue; }

  // Patterns to replace (bare, unprotected req.json()):
  //   A) const <ident> = await req.json();
  //   B) const { <destructure> } = await req.json();
  // We intentionally do NOT touch:
  //   - `body = await req.json();` (assignment inside try — already guarded)
  //   - `await req.json().catch(...)` (already guarded)
  const patA = /const\s+([A-Za-z_$][\w$]*)\s*=\s*await\s+req\.json\(\)\s*;/g;
  const patB = /const\s+(\{[^}]+\})\s*=\s*await\s+req\.json\(\)\s*;/g;

  let count = 0;
  const replace = (_m, captured, isDestruct) => {
    count++;
    const n = count;
    if (isDestruct) {
      return `const { data: _sjd${n}, error: _sje${n} } = await safeJsonBody(req);\n    if (_sje${n}) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });\n    const ${captured} = _sjd${n} as any;`;
    }
    return `const { data: _sjd${n}, error: _sje${n} } = await safeJsonBody(req);\n    if (_sje${n}) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });\n    const ${captured} = _sjd${n} as any;`;
  };

  // Apply B first (destructuring), then A (identifier) — avoids A matching
  // inside the { } of B.
  let out = src.replace(patB, (m, c) => replace(m, c, true));
  out = out.replace(patA, (m, c) => replace(m, c, false));

  if (count === 0) { skipped++; continue; }

  // Insert the import after the first top-level import line.
  // (Works whether the file starts with // @ts-nocheck or directly with an
  // import — we anchor on the first `import ... from "..."` line.)
  const importLine = `import { safeJsonBody } from "@/lib/sgtx/safe-json";`;
  const firstImportIdx = out.indexOf("import ");
  if (firstImportIdx === -1) {
    // No imports at all — prepend.
    out = importLine + "\n" + out;
  } else {
    // Find end of the first import line.
    const eol = out.indexOf("\n", firstImportIdx);
    out = out.slice(0, eol + 1) + importLine + "\n" + out.slice(eol + 1);
  }

  totalReplacements += count;
  patched++;
  if (DRY) {
    console.log(`[DRY] ${file}: ${count} replacement(s)`);
  } else {
    writeFileSync(file, out, "utf8");
    console.log(`[OK]  ${file}: ${count} replacement(s)`);
  }
}

console.log(
  `\nDone. patched=${patched} skipped=${skipped} replacements=${totalReplacements} dryRun=${DRY}`,
);
