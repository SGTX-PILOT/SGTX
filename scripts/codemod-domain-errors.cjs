#!/usr/bin/env node
// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — codemod: map domain errors in route catch blocks (session-12)
// ═══════════════════════════════════════════════════════════════════════════════
// Rewrites the uniform catch template found across the API surface:
//
//   } catch (err: any) {
//     logger.error("[tag] VERB failed", { error: err?.message });
//     return NextResponse.json(
//       { error: err?.message || "internal error" },
//       { status: 500 },
//     );
//   }
//
// into:
//
//   } catch (err: any) {
//     logger.error("[tag] VERB failed", { error: err?.message });
//     const __mapped = mapDomainError(err);
//     return NextResponse.json(
//       { error: __mapped.message },
//       { status: __mapped.status },
//     );
//   }
//
// and adds `import { mapDomainError } from "@/lib/sgtx/http-error-map";` to the
// file's import block (once). Files already importing mapDomainError are
// skipped for import insertion but still rewritten (idempotent).
// Dry-run: `node scripts/codemod-domain-errors.mjs --dry`
// ═══════════════════════════════════════════════════════════════════════════════
"use strict";
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const API_DIR = path.join(ROOT, "src", "app", "api");
const DRY = process.argv.includes("--dry");
const IMPORT_LINE = 'import { mapDomainError } from "@/lib/sgtx/http-error-map";';

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name === "route.ts") out.push(p);
  }
  return out;
}

// The uniform template's return statement inside a catch, tolerating the
// err-var name (err|e|error|ex), optional message fallback string, and
// trailing comma variance.
const RET_RE =
  /return NextResponse\.json\(\s*\{\s*error:\s*([a-zA-Z_$][\w$]*)\?\.message\s*(?:\|\|\s*"[^"]*")?\s*\}\s*,\s*\{\s*status:\s*500\s*\}\s*,?\s*\)\s*;/g;

function patch(src) {
  let changed = false;
  // Find catch var names for the mapped var insertion per occurrence.
  const out = src.replace(RET_RE, (m, errVar) => {
    changed = true;
    return (
      `const __mapped = mapDomainError(${errVar});\n` +
      `    return NextResponse.json(\n` +
      `      { error: __mapped.message },\n` +
      `      { status: __mapped.status },\n` +
      `    );`
    );
  });
  if (!changed) return null;
  return out;
}

function ensureImport(src) {
  if (src.includes("http-error-map")) return src;
  // Insert after the last top-level import statement.
  const importRe = /^import[^;]*;\s*$/gm;
  let lastEnd = -1;
  let m;
  while ((m = importRe.exec(src)) !== null) lastEnd = m.index + m[0].length;
  if (lastEnd === -1) {
    return IMPORT_LINE + "\n" + src;
  }
  return src.slice(0, lastEnd) + "\n" + IMPORT_LINE + src.slice(lastEnd);
}

function main() {
  const files = walk(API_DIR);
  let touched = 0;
  const touchedList = [];
  for (const f of files) {
    const src = fs.readFileSync(f, "utf8");
    const patched = patch(src);
    if (patched) {
      const withImport = ensureImport(patched);
      if (!DRY) fs.writeFileSync(f, withImport);
      touched++;
      touchedList.push(path.relative(ROOT, f));
    }
  }
  console.log(`[codemod] ${DRY ? "DRY-RUN " : ""}${touched}/${files.length} route files patched`);
  if (process.argv.includes("--list")) touchedList.forEach((t) => console.log("  " + t));
}
main();
