#!/usr/bin/env bun
// ═══════════════════════════════════════════════════════════════════════════
// SGTX Stage 0 Route/Method Analyzer — v2.0.0
// ═══════════════════════════════════════════════════════════════════════════
// Deterministic, dependency-free static analyzer implementing requirements
// R-1..R-12 of the P0.5/P0.6 controlled remediation program.
//
// Lineage: the Stage 0 v1.x analyzer and its evidence were never committed
// (sandbox filesystem recycle; remediation branch still at c3744b86). This
// v2.0.0 rebuild re-derives all evidence from the pinned git tree. Every
// number is computed from committed records; nothing is hand-entered.
//
// Usage:
//   bun analyzer.mjs --tree <materialized-tree-dir> --repo <git-dir> \
//                    --commit <sha> --out <dir> [--label <name>]
//
// Determinism guarantees:
//   - No Date/Math.random in canonical outputs.
//   - All lists sorted; all maps emitted with fixed key order.
//   - Record IDs are sha256(template + "|" + method) prefixes.
//   - Counts in summary.json are derived from the record/population arrays.
//   - run-manifest.json lists sha256 of every other output file, so a
//     byte-identical rerun produces an identical manifest.
//
// Documented limitations (also written into every record's provenance):
//   - Import tracing is per-route-FILE (BFS over static imports, depth<=8);
//     method-level mutation attribution is direct-body-first, then file-wide
//     traced signals (HEURISTIC confidence), never silently read-only when
//     imports are unresolved (UNKNOWN instead).
//   - Framework-inferred methods: HEAD is inferred from GET per documented
//     Next.js App Router behavior. OPTIONS is NEVER inferred (App Router
//     does not auto-answer preflight for route handlers).
//   - Proxy (middleware) classification covers PUBLIC_ROUTES / CRON_ROUTES
//     literal sets and the /cron suffix rule; dynamic method-aware patterns
//     in proxy.ts are flagged MIDDLEWARE_PATTERN_UNRESOLVED where relevant.
// Status: Preparation and controlled proof of concept; not production-authorized.
// ═══════════════════════════════════════════════════════════════════════════

import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync, mkdirSync, statSync, existsSync } from "node:fs";
import { join, dirname, relative, resolve } from "node:path";

const ANALYZER_VERSION = "2.1.0";
const METHODS = ["DELETE", "GET", "HEAD", "OPTIONS", "PATCH", "POST", "PUT"];
const ROUTE_BASENAME = /^route\.(ts|tsx|js|jsx|mjs|cjs)$/;
const MAX_TRACE_DEPTH = 8;
const MAX_TRACE_FILES = 400;
const SNIPPET_MAX = 110;
const EVIDENCE_CAP = 12;

// ─── CLI ────────────────────────────────────────────────────────────────────
function parseArgs() {
  const a = { label: "" };
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--tree") a.tree = resolve(argv[++i]);
    else if (argv[i] === "--repo") a.repo = resolve(argv[++i]);
    else if (argv[i] === "--commit") a.commit = argv[++i];
    else if (argv[i] === "--out") a.out = resolve(argv[++i]);
    else if (argv[i] === "--label") a.label = argv[++i];
  }
  if (!a.tree || !a.repo || !a.commit || !a.out) {
    console.error("usage: analyzer.mjs --tree DIR --repo DIR --commit SHA --out DIR [--label NAME]");
    process.exit(2);
  }
  return a;
}
const ARGS = parseArgs();
const sha256 = (s) => createHash("sha256").update(s).digest("hex");

// ─── Git blob SHAs (authoritative, from the commit itself) ─────────────────
function lsTree(repo, commit) {
  const out = execSync(`git -C "${repo}" ls-tree -r ${commit}`, { maxBuffer: 1024 * 1024 * 512 }).toString();
  const map = new Map();
  for (const line of out.split("\n")) {
    if (!line.trim()) continue;
    const tabIndex = line.indexOf("\t");
    const meta = line.slice(0, tabIndex).split(/\s+/);
    const path = line.slice(tabIndex + 1);
    map.set(path, { mode: meta[0], type: meta[1], sha: meta[2] });
  }
  return map;
}
const BLOBS = lsTree(ARGS.repo, ARGS.commit);
const TREE_SHA = execSync(`git -C "${ARGS.repo}" rev-parse ${ARGS.commit}^{tree}`).toString().trim();

// ─── Signal definitions ─────────────────────────────────────────────────────
// Receiver allowlist for Prisma-model writes; destructured model handles fall
// back to a Prisma-shaped heuristic (documented HEURISTIC confidence).
const PRISMA_RECV = "(?:db|prisma|tx|client|freshDb|_db|prismaClient|_prisma|tenantDb|gdb)";
const SIGNALS = [
  { cat: "PRISMA_WRITE", re: new RegExp(`\\b${PRISMA_RECV}(?:\\.[A-Za-z_$][\\w$]*)+\\.(?:create|createMany|createManyAndReturn|update|updateMany|upsert|delete|deleteMany)\\s*\\(`) },
  { cat: "PRISMA_WRITE_HEURISTIC", re: /\.\s*(?:deleteMany|createMany)\s*\(\s*\{\s*(?:where|data|AND|OR)\b/ },
  { cat: "RAW_SQL_MUTATING", re: /\$(?:executeRawUnsafe|executeRaw|runCommandRaw)\b/ },
  { cat: "RAW_SQL_READ", re: /\$queryRawUnsafe\b|\$queryRaw\b/ },
  { cat: "TRANSACTION", re: /\$transaction\s*\(/ },
  { cat: "FS_WRITE", re: /\bfs\.(?:writeFile|writeFileSync|appendFile|appendFileSync|unlink|unlinkSync|rm|rmSync|mkdir|mkdirSync|rmdir|rmdirSync|rename|renameSync|truncate|truncateSync)\s*\(/ },
  { cat: "OBJECT_STORAGE", re: /\b(?:putObject|deleteObject|copyObject|uploadFile)\s*\(/ },
  { cat: "QUEUE_EVENT", re: /\binngest\s*\.\s*[\w$]+\s*\(|\.send\s*\(\s*\{\s*name\s*:|\bnats\s*\.\s*(?:publish|request)\s*\(|\bqueue\s*\.\s*add\s*\(|\.publish\s*\(/ },
  { cat: "EXTERNAL_HTTP", re: /\bfetch\s*\(\s*["'`]https?:\/\/|\baxios\s*\.\s*(?:get|post|put|patch|delete)\s*\(|\bgot\s*\(|new\s+URL\s*\(\s*["'`]https?:\/\// },
  { cat: "EMAIL_NOTIFICATION", re: /\b(?:sendEmail|sendMail|sendSms|sendNotification)\s*\(|\bnodemailer\b|\bsmtp\b/i },
  { cat: "WEBHOOK_OUT", re: /\b(?:sendWebhook|postToWebhook|dispatchWebhook|pushReleaseReadyWebhook)\s*\(/ },
  { cat: "EVIDENCE_OP", re: /\b(?:createEvidence|sealEvidence|appendEvidence|updateEvidence)\s*\(|\bevidence\w*\.(?:create|update|upsert|deleteMany|delete)\s*\(/ },
  { cat: "GOV_STATE_WRITE", re: /\b(?:governorDecision|governor_decision|loomRecord|loomBlock|loomEntry)\w*(?:\.[A-Za-z_$][\w$]*)?\.(?:create|createMany|update|updateMany|upsert|delete|deleteMany)\s*\(/ },
  { cat: "GATE_CALL", re: /\b(?:governorDecide|requireGovernor)\s*\(/ },
  { cat: "GOV_CLAIM", re: /\bGovernorDecision\b|\bgovernorDecision\b|\bgovernor_verdict\b|\bdecisionId\s*:|\bpreviousHash\s*:/ },
  { cat: "VERDICT_LITERAL", re: /\bverdict\s*:\s*["'](ALLOW|DENY|CONDITIONAL|BLOCK)["']/ },
  { cat: "GATE_HELPER", re: /\b(?:authorizeTenant|requireAdmin|requireAuth|getServerSession|verifyToken|verifyJwt|jwtVerify|verifyTokenEdge)\s*\(/ },
  { cat: "CRON_SECRET", re: /CRON_SECRET|VERCEL_CRON_SECRET|CRON_KEY|x-cron-authorization/i },
  { cat: "HEADER_IDENTITY", re: /headers\.get\s*\(\s*["'](x-tenant-gtid|x-tenant-id|x-sgtx-payload|x-employee-id|x-role|x-mfa-verified)["']/ },
  { cat: "BODY_IDENTITY", re: /(?:const|let)\s*\{[^}]*(?:tenantGtid|bankGtid|actorGtid|tenant_gtid|bank_gtid)[^}]*\}\s*=\s*(?:_sjd\d|body|data|payload|json)|[bB]ody\s*[?.]\s*(?:tenantGtid|tenant_gtid|bankGtid|bank_gtid|actorGtid|gtid)\b/ },
  { cat: "NEXT_AUTH", re: /from\s+["']next-auth["']/ },
  { cat: "INNGEST_SDK", re: /\binngest\s*\.\s*(?:createClient|serve)\s*\(|\bserve\s*\(\s*\{?\s*client/ },
];
const MUTATION_CATS = new Set(["PRISMA_WRITE", "PRISMA_WRITE_HEURISTIC", "RAW_SQL_MUTATING", "FS_WRITE", "OBJECT_STORAGE", "QUEUE_EVENT", "EVIDENCE_OP", "GOV_STATE_WRITE"]);
const SIDEEFFECT_CATS = new Set(["RAW_SQL_READ", "TRANSACTION", "EXTERNAL_HTTP", "EMAIL_NOTIFICATION", "WEBHOOK_OUT"]);

// ─── File scan cache (each file scanned exactly once) ───────────────────────
const SCAN_CACHE = new Map();
function scanFile(absPath) {
  if (SCAN_CACHE.has(absPath)) return SCAN_CACHE.get(absPath);
  const entry = { exists: false, lines: [], signals: [], imports: [], parseError: null };
  SCAN_CACHE.set(absPath, entry);
  if (!existsSync(absPath) || !statSync(absPath).isFile()) return entry;
  let content;
  try { content = readFileSync(absPath, "utf8"); } catch { return entry; }
  entry.exists = true;
  entry.lines = content.split("\n");
  // Syntax check via Bun's TS transpiler (deterministic per engine version).
  const m = absPath.match(/\.(ts|tsx|js|jsx|mjs|cjs)$/);
  if (m && typeof Bun !== "undefined") {
    try {
      const loader = m[1];
      new Bun.Transpiler({ loader }).transformSync(content);
    } catch (e) {
      entry.parseError = String(e && e.message ? e.message : e).split("\n")[0].slice(0, 200);
    }
  }
  // Line-based signals.
  for (let i = 0; i < entry.lines.length; i++) {
    const line = entry.lines[i];
    for (const sig of SIGNALS) {
      if (sig.re.test(line)) {
        entry.signals.push({ cat: sig.cat, line: i + 1, snippet: line.trim().slice(0, SNIPPET_MAX) });
      }
    }
    if (/\$queryRaw(Unsafe)?\s*\(/.test(line)) {
      const ctx = entry.lines.slice(i, Math.min(i + 4, entry.lines.length)).join(" ");
      if (/\b(INSERT|UPDATE|DELETE|CREATE|DROP|ALTER)\b/i.test(ctx)) {
        entry.signals.push({ cat: "RAW_SQL_MUTATING", line: i + 1, snippet: line.trim().slice(0, SNIPPET_MAX) });
      }
    }
  }
  const importRes = [
    /import\s+(?:type\s+)?[\s\S]*?from\s+["']([^"']+)["']/g,
    /import\s*\(\s*["']([^"']+)["']\s*\)/g,
    /require\s*\(\s*["']([^"']+)["']\s*\)/g,
  ];
  for (const re of importRes) {
    let mm; while ((mm = re.exec(content)) !== null) entry.imports.push(mm[1]);
  }
  entry.imports = [...new Set(entry.imports)].sort();
  return entry;
}

// ─── Import resolution ──────────────────────────────────────────────────────
const EXT_CANDIDATES = ["", ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", "/index.ts", "/index.tsx", "/index.js"];
function resolveImport(fromAbs, spec) {
  if (!spec.startsWith("@/") && !spec.startsWith("./") && !spec.startsWith("../")) return null; // external
  const base = spec.startsWith("@/") ? join(ARGS.tree, "src", spec.slice(2)) : resolve(dirname(fromAbs), spec);
  for (const ext of EXT_CANDIDATES) {
    const p = base + ext;
    if (existsSync(p) && statSync(p).isFile()) return p;
  }
  return null;
}

// ─── Route-file discovery ───────────────────────────────────────────────────
function walkRoutes(dir, acc) {
  let entries;
  try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of entries.sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walkRoutes(p, acc);
    else if (e.isFile() && ROUTE_BASENAME.test(e.name)) acc.push(p);
  }
  return acc;
}
const routeAbs = walkRoutes(join(ARGS.tree, "src", "app", "api"), []).sort();
const relOf = (abs) => relative(ARGS.tree, abs).split("\\").join("/");
const ROOT_ROUTE_RE = /^src\/app\/api\/route\.(ts|tsx|js|jsx|mjs|cjs)$/;

function templateOf(relPath) {
  if (ROOT_ROUTE_RE.test(relPath)) return "/api";
  let s = relPath.slice("src/app/api/".length);
  const slash = s.lastIndexOf("/");
  s = s.slice(0, slash);
  const segs = s.split("/").filter((x) => !/^\(.*\)$/.test(x));
  return "/api" + (segs.length ? "/" + segs.map((x) => x.replace(/^\[(.+)\]$/, "{$1}")).join("/") : "");
}
function matcherPathOf(relPath) {
  if (ROOT_ROUTE_RE.test(relPath)) return "/api";
  let s = relPath.slice("src/app/api/".length);
  const slash = s.lastIndexOf("/");
  s = s.slice(0, slash);
  const segs = s.split("/").filter((x) => !/^\(.*\)$/.test(x));
  return "/api" + (segs.length ? "/" + segs.join("/") : "");
}

// ─── Proxy (middleware) model ───────────────────────────────────────────────
function extractSetLiterals(proxySrc, name) {
  const start = proxySrc.indexOf(`const ${name} = new Set([`);
  if (start < 0) return [];
  const end = proxySrc.indexOf("]);", start);
  const body = proxySrc.slice(start, end);
  const out = [];
  const re = /["']([^"']+)["']/g; let m;
  while ((m = re.exec(body)) !== null) out.push(m[1]);
  return [...new Set(out)].sort();
}
const PROXY_PATH = ["src/proxy.ts", "src/middleware.ts", "proxy.ts", "middleware.ts"]
  .map((p) => join(ARGS.tree, p))
  .find((p) => existsSync(p)) || "";
const PROXY_SRC = PROXY_PATH ? readFileSync(PROXY_PATH, "utf8") : "";
const PUBLIC_ROUTES = new Set(extractSetLiterals(PROXY_SRC, "PUBLIC_ROUTES"));
const CRON_ROUTES = new Set(extractSetLiterals(PROXY_SRC, "CRON_ROUTES"));
const METHOD_AWARE_PUBLIC_ROUTES = new Set(extractSetLiterals(PROXY_SRC, "METHOD_AWARE_PUBLIC_ROUTES"));

// Faithful 1:1 port of proxy.ts isPublicPattern() for TEMPLATE paths.
// Runtime regexes use [^/]+ for a concrete segment; on templates that is a
// [param] placeholder, so [^/]+ is rewritten to \[[^\]]+\] before testing.
function isPublicPatternTemplate(p) {
  const t = (reSrc) => new RegExp(reSrc.replace(/\[\^\/\]\+/g, "\\[[^\\]]+\\]"));
  if (p.startsWith("/api/sgtx/corridor/") && !p.includes("/analytics")) return true;
  if (p.startsWith("/api/sgtx/port/")) return true;
  if (p.startsWith("/api/sgtx/jurisdictions")) return true;
  if (p.startsWith("/api/sgtx/tcn/corridor/")) return true;
  if (p.startsWith("/api/sgtx/certificates/public/")) return true;
  if (t("^/api/v1/trust/verify/[^/]+$").test(p)) return true;
  if (t("^/api/v1/ustn/[^/]+$").test(p)) return true;
  if (t("^/api/v1/ustn/[^/]+/[^/]+$").test(p)) return true;
  if (t("^/api/sgtx/lab-tests/[^/]+/certificate-pdf$").test(p)) return true;
  if (t("^/api/v1/trade/draft/[^/]+$").test(p)) return true;
  if (t("^/api/v1/packing/[^/]+/(lock|unlock|reprint)$").test(p)) return true;
  if (t("^/api/v1/trade/[^/]+/command-center$").test(p)) return true;
  if (t("^/api/v1/financing/pre-clearance/[^/]+$").test(p)) return true;
  if (t("^/api/v1/financing/pre-clearance/[^/]+/(accept|respond)$").test(p)) return true;
  if (t("^/api/v1/distressed/listing/[^/]+$").test(p)) return true;
  if (t("^/api/v1/quote/[^/]+/accept$").test(p)) return true;
  if (p === "/api/v1/trade/drafts") return true;
  if (p === "/api/v1/finance/request") return true;
  if (t("^/api/sgtx/demurrage/(?!calculate$|dispute$|track$)[^/]+$").test(p)) return true;
  if (t("^/api/sgtx/bonds/[^/]+$").test(p)) return true;
  if (p.startsWith("/api/sgtx/transport/")) return true;
  if (p.startsWith("/api/sgtx/finance/")) {
    if (/\/(reverse|call|claim|pay|cancel|withdraw|liquidate)$/.test(p)) return false;
    if (/\/(financed-companies|disburse|accept|settle|repay)$/.test(p)) return false;
    if (/\/cases\/financier\//.test(p)) return false;
    return true;
  }
  if (p.startsWith("/api/sgtx/completion/")) {
    if (/\/(accept|reject|mark-paid|complete|approve)$/.test(p)) return false;
    return true;
  }
  if (p.startsWith("/api/sgtx/integrations/")) return true;
  if (p.startsWith("/api/sgtx/regulatory/")) {
    if (p.endsWith("/assign-governor")) return false;
    return true;
  }
  if (p.startsWith("/api/sgtx/readiness/")) {
    if (p === "/api/sgtx/readiness/run-all-tests") return false;
    if (p === "/api/sgtx/readiness/governor-coverage") return false;
    return true;
  }
  if (p.startsWith("/api/sgtx/constitutional/")) {
    if (/\/(submit|process|reopen)$/.test(p)) return false;
    if (/\/identifiers(\/link)?$/.test(p)) return false;
    return true;
  }
  if (p.startsWith("/api/sgtx/engines/")) return true;
  if (p.startsWith("/api/sgtx/all-world-adapters/") || p.startsWith("/api/sgtx/sovereign-nodes/") || p.startsWith("/api/sgtx/mutual-ustn/")) return true;
  if (p.startsWith("/api/sgtx/voice/") || p.startsWith("/api/sgtx/customer-care/") || p.startsWith("/api/sgtx/mobile/")) return true;
  if (p.startsWith("/api/sgtx/notifications/") || p.startsWith("/api/sgtx/task-center/") || p.startsWith("/api/sgtx/anonymous-trade/") || p.startsWith("/api/sgtx/special-rate-manager/") || p.startsWith("/api/sgtx/constitutional-policies/") || p.startsWith("/api/sgtx/focus-mode/") || p.startsWith("/api/sgtx/help-center/")) return true;
  if (p.startsWith("/api/sgtx/fees/")) return true;
  if (p === "/api/v1/openapi.json" || p === "/api/v1/status" || p === "/api/v1/keys" || p === "/api/v1/public-endpoints") return true;
  if (p.startsWith("/api/sgtx/sar/") && (p.endsWith("/status") || p.endsWith("/report"))) return true;
  if (p.startsWith("/api/sgtx/signature-legality/")) return true;
  if (p.startsWith("/api/sgtx/data-localization/")) return true;
  if (p === "/api/sgtx/payment/failure" ||
      (p.startsWith("/api/sgtx/payment/sla/") && (p.endsWith("/status") || p.endsWith("/breaches") || p.endsWith("/start") || p.endsWith("/end"))) ||
      (p.startsWith("/api/sgtx/payment/") && (p.includes("/health") || p.includes("/retry") || p.includes("/escalate")))) return true;
  if (p.startsWith("/api/sgtx/trade-memory/payment-events")) return true;
  if (p.startsWith("/api/sgtx/bank-mandate/")) return true;
  if (p === "/api/sgtx/quotations" || p === "/api/sgtx/quotations/compare" || p.startsWith("/api/sgtx/quotations/") || p === "/api/sgtx/payment-manifest" || p.startsWith("/api/sgtx/payment-manifest/")) return true;
  if (p === "/api/sgtx/milestone-payments/trigger" || p.startsWith("/api/sgtx/milestone-payments/") ||
      p === "/api/sgtx/settlement/pain001" || p === "/api/sgtx/settlement/camt054" || p === "/api/sgtx/settlement/swift-gpi" ||
      p === "/api/sgtx/settlement/bank/select" || p === "/api/sgtx/settlement/bank/fallback" ||
      p.startsWith("/api/sgtx/feelock/") || p === "/api/sgtx/deferred-payments" || p.startsWith("/api/sgtx/deferred-payments/") ||
      p === "/api/sgtx/qc-hold-payments/freeze" || p.startsWith("/api/sgtx/qc-hold-payments/")) return true;
  if (t("^/api/sgtx/payments/country/[^/]+$").test(p)) return true;
  if (t("^/api/sgtx/payments/finance-checklist/[^/]+$").test(p)) return true;
  return false;
}
// Per-(path,method) classification mirroring proxy.ts master condition:
//   !(METHOD_AWARE.has(path) && method not GET/HEAD) && (PUBLIC_ROUTES.has(path) || isPublicPattern(path))
function middlewareClassFor(matcherPath, method) {
  if (CRON_ROUTES.has(matcherPath)) return "CRON_SECRET";
  if (matcherPath.startsWith("/api/sgtx/") && matcherPath.endsWith("/cron")) return "CRON_SECRET";
  const pub = PUBLIC_ROUTES.has(matcherPath) || isPublicPatternTemplate(matcherPath);
  if (pub) {
    if (METHOD_AWARE_PUBLIC_ROUTES.has(matcherPath) && method !== "GET" && method !== "HEAD") return "JWT_PROTECTED";
    return "PUBLIC";
  }
  return "JWT_PROTECTED";
}

// ─── Handler body extraction (string/comment aware) ─────────────────────────
function findBodyOpen(s) {
  let state = "code", depth = 0, sawParen = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i], n = s[i + 1];
    if (state === "code") {
      if (c === "/" && n === "/") { i = s.indexOf("\n", i); if (i < 0) break; continue; }
      if (c === "/" && n === "*") { state = "block"; i++; continue; }
      if (c === "'") { state = "sq"; continue; }
      if (c === '"') { state = "dq"; continue; }
      if (c === "`") { state = "tpl"; continue; }
      if (c === "(") { depth++; sawParen = true; }
      else if (c === ")") depth--;
      else if (c === "{" && sawParen && depth === 0) return i;
    } else if (state === "sq") { if (c === "\\") i++; else if (c === "'") state = "code"; }
    else if (state === "dq") { if (c === "\\") i++; else if (c === '"') state = "code"; }
    else if (state === "tpl") { if (c === "\\") i++; else if (c === "`") state = "code"; }
    else if (state === "block") { if (c === "*" && n === "/") { state = "code"; i++; } }
  }
  return -1;
}
function matchBraces(s, openIdx) {
  let state = "code", depth = 0;
  for (let i = openIdx; i < s.length; i++) {
    const c = s[i], n = s[i + 1];
    if (state === "code") {
      if (c === "/" && n === "/") { i = s.indexOf("\n", i); if (i < 0) return null; continue; }
      if (c === "/" && n === "*") { state = "block"; i++; continue; }
      if (c === "'") { state = "sq"; continue; }
      if (c === '"') { state = "dq"; continue; }
      if (c === "`") { state = "tpl"; continue; }
      if (c === "{") depth++;
      else if (c === "}") { depth--; if (depth === 0) return s.slice(openIdx, i + 1); }
    } else if (state === "sq") { if (c === "\\") i++; else if (c === "'") state = "code"; }
    else if (state === "dq") { if (c === "\\") i++; else if (c === '"') state = "code"; }
    else if (state === "tpl") { if (c === "\\") i++; else if (c === "`") state = "code"; }
    else if (state === "block") { if (c === "*" && n === "/") { state = "code"; i++; } }
  }
  return null;
}
function extractBody(lines, exportLineIdx) {
  let i = exportLineIdx;
  let acc = lines[i];
  let guard = 0;
  while (guard++ < 400) {
    const bi = findBodyOpen(acc);
    if (bi >= 0) {
      const body = matchBraces(acc, bi);
      if (body !== null) {
        const nlBefore = (acc.slice(0, bi).match(/\n/g) || []).length;
        const startLine = exportLineIdx + 1 + nlBefore;
        return { body: body.slice(1, -1), startLine, endLine: startLine + (body.match(/\n/g) || []).length };
      }
    }
    if (i + 1 >= lines.length) return null;
    acc += "\n" + lines[++i];
  }
  return null;
}

// ─── Export scan per route file ─────────────────────────────────────────────
function scanRouteExports(abs, lines) {
  const found = new Map();
  const funcRe = /^export\s+(?:async\s+)?function\s+(GET|HEAD|POST|PUT|PATCH|DELETE|OPTIONS)\s*[<(]/;
  const constRe = /^export\s+const\s+(GET|HEAD|POST|PUT|PATCH|DELETE|OPTIONS)\s*=/;
  for (let i = 0; i < lines.length; i++) {
    let m = lines[i].match(funcRe);
    if (m) { if (!found.has(m[1])) found.set(m[1], { kind: "function", line: i + 1 }); continue; }
    m = lines[i].match(constRe);
    if (m) { if (!found.has(m[1])) found.set(m[1], { kind: "const", line: i + 1 }); continue; }
  }
  const src = lines.join("\n");
  const reRe = /export\s*\{([^}]+)\}\s*from\s*["']([^"']+)["']/g;
  let m;
  while ((m = reRe.exec(src)) !== null) {
    const names = m[1].split(",").map((x) => x.trim()).filter(Boolean);
    for (const n of names) {
      const parts = n.split(/\s+as\s+/);
      const exported = (parts[1] || parts[0]).trim();
      if (METHODS.includes(exported) && !found.has(exported)) {
        found.set(exported, { kind: "reexport", line: src.slice(0, m.index).split("\n").length, target: m[2], orig: parts[0].trim() });
      }
    }
  }
  const starRe = /export\s+\*\s+from\s+["']([^"']+)["']/g;
  while ((m = starRe.exec(src)) !== null) {
    const target = resolveImport(abs, m[1]);
    if (target) {
      const tScan = scanFile(target);
      const sub = scanRouteExports(target, tScan.lines);
      for (const [meth, info] of sub) {
        if (!found.has(meth)) found.set(meth, { kind: "reexport-star", line: src.slice(0, m.index).split("\n").length, target: m[1] });
      }
    }
  }
  return found;
}

// ─── Import-graph BFS ───────────────────────────────────────────────────────
function traceImports(abs) {
  const visited = new Map();
  const unresolved = new Set();
  const queue = [[abs, 0]];
  visited.set(abs, 0);
  while (queue.length) {
    const [cur, depth] = queue.shift();
    if (depth >= MAX_TRACE_DEPTH || visited.size > MAX_TRACE_FILES) continue;
    const scan = scanFile(cur);
    for (const spec of scan.imports) {
      const t = resolveImport(cur, spec);
      if (t === null) {
        if (spec.startsWith("@/") || spec.startsWith("./") || spec.startsWith("../")) unresolved.add(spec);
        continue;
      }
      if (!visited.has(t)) { visited.set(t, depth + 1); queue.push([t, depth + 1]); }
    }
  }
  return { visited: [...visited.keys()].sort(), unresolved: [...unresolved].sort() };
}

// ─── Perimeters / families ──────────────────────────────────────────────────
const FIN_CORE_PREFIXES = [
  "/api/sgtx/finance", "/api/sgtx/financing", "/api/sgtx/payment", "/api/sgtx/payments",
  "/api/sgtx/settlement", "/api/sgtx/fees", "/api/sgtx/feelock", "/api/sgtx/bank",
  "/api/v1/finance", "/api/v1/financing", "/api/v1/payment", "/api/v1/settlement",
];
const FIN_BROAD_EXTRA = [
  "/api/sgtx/banks", "/api/sgtx/bank-mandate", "/api/sgtx/credit-agreement", "/api/sgtx/credit-insurance",
  "/api/sgtx/collateral", "/api/sgtx/invoice", "/api/sgtx/early-pay", "/api/sgtx/deferred-payments",
  "/api/sgtx/demurrage", "/api/sgtx/milestone-payments", "/api/sgtx/mutual-ustn", "/api/sgtx/ustn",
  "/api/sgtx/trade-finance", "/api/sgtx/back-to-back-lc", "/api/sgtx/bpo", "/api/sgtx/lc-matching",
  "/api/sgtx/qc-hold-payments", "/api/sgtx/financial", "/api/sgtx/financing-auction",
  "/api/sgtx/payment-evidence", "/api/sgtx/payment-manifest", "/api/sgtx/payment-guarantee",
  "/api/sgtx/gov/cbe", "/api/sgtx/fee",
];
const finCore = (t) => FIN_CORE_PREFIXES.some((p) => t === p || t.startsWith(p + "/") || t.startsWith(p));
const finBroad = (t) => finCore(t) || FIN_BROAD_EXTRA.some((p) => t === p || t.startsWith(p + "/") || t.startsWith(p));
function webhookFamily(t, routeSignals) {
  const s = routeSignals.map((x) => x.cat).join(" ");
  if (t === "/api/inngest" || t.startsWith("/api/inngest/")) return "INNGEST";
  if (/\/psp\//.test(t) || /psp-(health|select|recommend|responsibility)/.test(t)) return "PSP";
  if (/didit/.test(t)) return "DIDIT";
  if (/release\/webhook/.test(t)) return "RELEASE";
  if (/terminal\/event/.test(t)) return "TERMINAL";
  if (/payment-evidence/.test(t)) return "PAYMENT_EVIDENCE";
  if (/marketplace\/webhook/.test(t)) return "MARKETPLACE";
  if (/customs-gateway\/webhook/.test(t)) return "CUSTOMS_GATEWAY";
  if (/tenant\/webhook/.test(t)) return "TENANT_WEBHOOK";
  if (/sso\/callback/.test(t)) return "SSO_CALLBACK";
  if (/help-center\/callback/.test(t)) return "HELP_CENTER_CALLBACK";
  if (/webhook/i.test(t)) return "OTHER_WEBHOOK_PATH";
  if (/webhook/i.test(s)) return "OTHER_WEBHOOK_CONTENT";
  return null;
}
function wiTags(t, family, routeSigCats) {
  const tags = [];
  if (family) tags.push("WI-3");
  if (t.startsWith("/api/v1/settlement") || t.startsWith("/api/sgtx/settlement") || family === "PSP" || family === "PAYMENT_EVIDENCE") tags.push("WI-5");
  if (/sandbox|brain-os|\/cron$|expiry-check|pesticides\/sync|nowlun\/sync/.test(t)) tags.push("WI-4");
  if (/fees|feelock|late-fee|deferred/.test(t)) tags.push("WI-2");
  if (routeSigCats.includes("GATE_HELPER") || routeSigCats.includes("HEADER_IDENTITY") || routeSigCats.includes("BODY_IDENTITY") || routeSigCats.includes("NEXT_AUTH")) tags.push("WI-1");
  if (!tags.length) tags.push("UNASSIGNED");
  return tags;
}

// ─── Cron matrix (vercel.json × routes) ─────────────────────────────────────
function cronMatrix() {
  const vjPath = join(ARGS.tree, "vercel.json");
  if (!existsSync(vjPath)) return [];
  let crons = [];
  try { crons = JSON.parse(readFileSync(vjPath, "utf8")).crons || []; } catch { return []; }
  return crons.map((c) => ({ path: c.path, schedule: c.schedule })).sort((a, b) => (a.path < b.path ? -1 : 1));
}

// ─── Main analysis ──────────────────────────────────────────────────────────
const records = [];
const inventoryA = [];
const inventoryB = [];
const inventoryC = [];
const syntaxErrors = [];
const fileLevel = new Map();

for (const abs of routeAbs) {
  const rel = relOf(abs);
  const scan = scanFile(abs);
  const template = templateOf(rel);
  const matcherPath = matcherPathOf(rel);
  const mClass = middlewareClassFor(matcherPath, "GET");
  const blob = BLOBS.get(rel) || { sha: null };
  const isRoot = ROOT_ROUTE_RE.test(rel);
  if (!isRoot) inventoryA.push(rel);

  if (scan.parseError) syntaxErrors.push({ file: rel, blobSha: blob.sha, error: scan.parseError });

  const { visited, unresolved } = traceImports(abs);
  const ownCats = new Set(scan.signals.map((s) => s.cat));
  const tracedSignals = [];
  for (const v of visited) {
    const vs = scanFile(v);
    for (const s of vs.signals) tracedSignals.push({ file: relOf(v), ...s });
  }
  tracedSignals.sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : a.cat < b.cat ? -1 : a.cat > b.cat ? 1 : a.line - b.line));
  const tracedCats = new Set(tracedSignals.map((s) => s.cat));

  const family = webhookFamily(template, scan.signals);
  const routeSigCats = [...ownCats].sort();

  const ownGateCall = ownCats.has("GATE_CALL");
  const ownVerdictWrite = scan.signals.some((s) => s.cat === "VERDICT_LITERAL") &&
    (ownCats.has("PRISMA_WRITE") || ownCats.has("GOV_STATE_WRITE") || ownCats.has("PRISMA_WRITE_HEURISTIC"));
  const localAssertion = ownVerdictWrite && !ownGateCall;

  const flEntry = {
    rel, template, matcherPath, mClass, family, blobSha: blob.sha,
    explicitMethods: [], localAssertion, parseError: scan.parseError,
    finCore: finCore(template), finBroad: finBroad(template),
    govClaimOwn: scan.signals.filter((s) => s.cat === "GOV_CLAIM").length,
    gateCallOwn: scan.signals.filter((s) => s.cat === "GATE_CALL").length,
    requireGovOwn: scan.signals.filter((s) => /requireGovernor\s*\(/.test(s.snippet)).length,
    governorDecideOwn: scan.signals.filter((s) => /governorDecide\s*\(/.test(s.snippet)).length,
    routeAuthSignals: routeSigCats.filter((c) => ["GATE_HELPER", "CRON_SECRET", "HEADER_IDENTITY", "BODY_IDENTITY", "NEXT_AUTH", "INNGEST_SDK"].includes(c)),
  };
  fileLevel.set(rel, flEntry);

  const exports = scanRouteExports(abs, scan.lines);
  for (const [method, info] of [...exports.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    inventoryB.push({ file: rel, method, kind: info.kind, line: info.line });
    flEntry.explicitMethods.push(method);

    let body = null, bodyRange = null;
    if (info.kind === "function" || info.kind === "const") {
      const ext = extractBody(scan.lines, info.line - 1);
      if (ext) { body = ext.body; bodyRange = [ext.startLine, ext.endLine]; }
    }
    let implStatus = "unresolved";
    let implReason = "no body extracted";
    let methodDirectSignals = [];
    if (scan.parseError) { implStatus = "unresolved"; implReason = "parse_error"; }
    else if (body !== null) {
      const usesReq = /\breq\b|request\b|params\b|searchParams\b/.test(body);
      const bodyLines = body.split("\n");
      const baseLine = bodyRange ? bodyRange[0] : 1;
      for (let i = 0; i < bodyLines.length; i++) {
        for (const sig of SIGNALS) if (sig.re.test(bodyLines[i])) methodDirectSignals.push({ cat: sig.cat, line: baseLine + i, snippet: bodyLines[i].trim().slice(0, SNIPPET_MAX) });
      }
      const bCats = new Set(methodDirectSignals.map((s) => s.cat));
      const hasDirectMutation = [...MUTATION_CATS].some((c) => bCats.has(c));
      const hasTracedMutation = [...MUTATION_CATS].some((c) => tracedCats.has(c));
      if (/status:\s*501\b/.test(body)) { implStatus = "stub-501"; implReason = "returns 501"; }
      else if (/not\s+(?:yet\s+)?implemented|unimplemented/i.test(body)) { implStatus = "explicitly-not-implemented"; implReason = "explicit not-implemented message"; }
      else if (hasDirectMutation || hasTracedMutation) { implStatus = "implemented"; implReason = hasDirectMutation ? "direct mutation signal in handler body" : "mutation signal in traced imports"; }
      else if (body.trim().length === 0 || (!usesReq && body.length < 300 && /return\s+NextResponse\.json\s*\(\s*\{/.test(body) && !/[a-zA-Z_$]\s*\(/.test(body.replace(/NextResponse\.json|new\s+Date|JSON\.stringify/g, "")))) { implStatus = "empty-no-op"; implReason = "static literal return only"; }
      else if (usesReq || methodDirectSignals.length) { implStatus = "partial"; implReason = "logic without traced persistence"; }
      else { implStatus = "unresolved"; implReason = "body not classifiable"; }
    } else if (info.kind.startsWith("reexport")) {
      implStatus = "implemented"; implReason = "re-exported handler (target semantics apply; see provenance)";
    }

    const mutationCats = [...MUTATION_CATS].filter((c) => ownCats.has(c) || tracedCats.has(c));
    let mutationClass, confidence, confidenceReason;
    const directMut = [...MUTATION_CATS].some((c) => ownCats.has(c));
    if (mutationCats.length && directMut) { mutationClass = "MUTATING"; confidence = "CONFIRMED"; confidenceReason = "direct mutation signal in route file"; }
    else if (mutationCats.length) { mutationClass = "MUTATING"; confidence = "HEURISTIC"; confidenceReason = "mutation signal in traced import"; }
    else if (unresolved.length) { mutationClass = "UNKNOWN"; confidence = "UNKNOWN"; confidenceReason = `unresolved imports: ${unresolved.slice(0, 5).join(", ")}`; }
    else { mutationClass = "NON_MUTATING"; confidence = "HEURISTIC"; confidenceReason = "all imports resolved; no mutation signal found (static analysis)"; }
    const sideCats = [...SIDEEFFECT_CATS].filter((c) => ownCats.has(c) || tracedCats.has(c));

    const hasRouteAuthGate = ["GATE_HELPER", "GATE_CALL", "CRON_SECRET", "NEXT_AUTH", "INNGEST_SDK"].some((c) => ownCats.has(c) || tracedCats.has(c));
    const pairMiddlewareClass = middlewareClassFor(matcherPath, method);
    let unauthCategory = null;
    if (mutationClass === "MUTATING") {
      const headerId = ownCats.has("HEADER_IDENTITY");
      const bodyId = ownCats.has("BODY_IDENTITY");
      if (pairMiddlewareClass === "PUBLIC") {
        if (!hasRouteAuthGate) unauthCategory = headerId && bodyId ? "PUBLIC_HEADER_AND_BODY_IDENTITY" : headerId ? "PUBLIC_HEADER_IDENTITY_ONLY" : bodyId ? "PUBLIC_BODY_IDENTITY_ONLY" : "PUBLIC_NO_AUTH_SIGNAL";
        else unauthCategory = "PUBLIC_WITH_ROUTE_GATE";
      } else if (pairMiddlewareClass === "CRON_SECRET") {
        unauthCategory = "CRON_SECRET_GATED";
      } else {
        unauthCategory = hasRouteAuthGate ? "JWT_PROTECTED_WITH_ROUTE_GATE" : "JWT_PROTECTED_NO_ROUTE_GATE";
      }
    }

    const evidence = (methodDirectSignals.length ? methodDirectSignals : scan.signals).slice(0, EVIDENCE_CAP).map((s) => ({ file: rel, ...s }));
    const tags = wiTags(template, family, routeSigCats);
    const recordId = "P" + sha256(`${template}|${method}`).slice(0, 12);
    records.push({
      recordId,
      commitSha: ARGS.commit,
      blobSha: blob.sha,
      analyzerVersion: ANALYZER_VERSION,
      routeTemplate: template,
      httpMethod: method,
      sourceEvidence: {
        routeFile: rel,
        exportKind: info.kind,
        exportLine: info.line,
        bodyLines: bodyRange,
        evidence: evidence.slice(0, EVIDENCE_CAP),
        evidenceTruncated: (tracedSignals.length + scan.signals.length) > EVIDENCE_CAP,
      },
      implementationStatus: implStatus,
      implementationReason: implReason,
      mutationClassification: { class: mutationClass, categories: mutationCats.sort() },
      sideEffectClassification: sideCats.sort(),
      identityAuth: {
        middlewareClass: pairMiddlewareClass,
        routeAuthSignals: routeSigCats,
        unauthorizedMutationCategory: unauthCategory,
      },
      confidence: { level: confidence, reason: confidenceReason },
      wiAssociation: { primary: tags[0], all: tags },
      provenance: {
        tracedFiles: visited.length,
        tracedFilesList: visited.slice(0, 40).map((v) => relOf(v)),
        unresolvedImports: unresolved.slice(0, 20),
        limitations: [
          "mutation attribution is body-direct then file-wide traced (depth<=8)",
          "middleware classification is a faithful port of proxy.ts PUBLIC_ROUTES + CRON_ROUTES + isPublicPattern + METHOD_AWARE rules, evaluated per (path, method)",
          "HEAD inferred from GET per Next.js App Router; OPTIONS never inferred",
        ],
      },
    });
  }

  if (exports.has("GET") && !exports.has("HEAD")) {
    inventoryC.push({ file: rel, method: "HEAD", rule: "HEAD-inferred-from-GET", template });
    const recordId = "P" + sha256(`${template}|HEAD`).slice(0, 12);
    const getLine = (exports.get("GET") || {}).line || null;
    const tags = wiTags(template, family, routeSigCats);
    records.push({
      recordId,
      commitSha: ARGS.commit,
      blobSha: blob.sha,
      analyzerVersion: ANALYZER_VERSION,
      routeTemplate: template,
      httpMethod: "HEAD",
      sourceEvidence: { routeFile: rel, exportKind: "framework-inferred", exportLine: null, bodyLines: null, evidence: [{ file: rel, line: getLine, cat: "INFERRED_HEAD", snippet: "GET handler present; Next.js App Router auto-serves HEAD" }], evidenceTruncated: false },
      implementationStatus: "implemented",
      implementationReason: "HEAD served by GET handler per framework",
      mutationClassification: { class: "UNKNOWN", categories: [] },
      sideEffectClassification: [],
      identityAuth: { middlewareClass: middlewareClassFor(matcherPath, "HEAD"), routeAuthSignals: [], unauthorizedMutationCategory: null },
      confidence: { level: "HEURISTIC", reason: "framework-inferred; GET semantics apply" },
      wiAssociation: { primary: tags[0], all: tags },
      provenance: { tracedFiles: 0, tracedFilesList: [], unresolvedImports: [], limitations: ["framework-inferred record; see GET record for semantics"] },
    });
  }
}

records.sort((a, b) => (a.routeTemplate < b.routeTemplate ? -1 : a.routeTemplate > b.routeTemplate ? 1 : a.httpMethod < b.httpMethod ? -1 : 1));

// ─── Populations ────────────────────────────────────────────────────────────
const pairsExplicit = records.filter((r) => r.sourceEvidence.exportKind !== "framework-inferred");
const pairsInferred = records.filter((r) => r.sourceEvidence.exportKind === "framework-inferred");
const mutatingPairs = records.filter((r) => r.mutationClassification.class === "MUTATING");
const mutatingUnknown = records.filter((r) => r.mutationClassification.class === "UNKNOWN");
const unauthCats = {};
for (const r of mutatingPairs) {
  const c = r.identityAuth.unauthorizedMutationCategory;
  if (!c) continue;
  unauthCats[c] = unauthCats[c] || [];
  unauthCats[c].push(`${r.routeTemplate}:${r.httpMethod}`);
}
for (const k of Object.keys(unauthCats)) unauthCats[k].sort();
const UNAUTH_POP_CATS = ["PUBLIC_NO_AUTH_SIGNAL", "PUBLIC_HEADER_IDENTITY_ONLY", "PUBLIC_BODY_IDENTITY_ONLY", "PUBLIC_HEADER_AND_BODY_IDENTITY"];
const unauthPopulation = mutatingPairs.filter((r) => UNAUTH_POP_CATS.includes(r.identityAuth.unauthorizedMutationCategory));

const finCorePairs = records.filter((r) => finCore(r.routeTemplate));
const finCoreMutating = finCorePairs.filter((r) => r.mutationClassification.class === "MUTATING");
const finBroadPairs = records.filter((r) => finBroad(r.routeTemplate));
const finBroadMutating = finBroadPairs.filter((r) => r.mutationClassification.class === "MUTATING");

const localAssertionFiles = [...fileLevel.values()].filter((f) => f.localAssertion).map((f) => f.rel).sort();
const finCoreLocalAssertion = [...fileLevel.values()].filter((f) => f.localAssertion && f.finCore).map((f) => f.rel).sort();
const finBroadLocalAssertion = [...fileLevel.values()].filter((f) => f.localAssertion && f.finBroad).map((f) => f.rel).sort();

const govClaimFiles = [...fileLevel.values()].filter((f) => f.govClaimOwn > 0);
const gateCallFiles = [...fileLevel.values()].filter((f) => f.gateCallOwn > 0);
const requireGovFiles = [...fileLevel.values()].filter((f) => f.requireGovOwn > 0);
const governorDecideFiles = [...fileLevel.values()].filter((f) => f.governorDecideOwn > 0);
const govClaimSites = govClaimFiles.reduce((a, f) => a + f.govClaimOwn, 0);
const gateCallSites = gateCallFiles.reduce((a, f) => a + f.gateCallOwn, 0);
const requireGovSites = requireGovFiles.reduce((a, f) => a + f.requireGovOwn, 0);
const governorDecideSites = governorDecideFiles.reduce((a, f) => a + f.governorDecideOwn, 0);

function countTreeSignal(re) {
  let files = 0, sites = 0;
  const paths = [...BLOBS.keys()].filter((p) => /^src\//.test(p) && /\.(ts|tsx)$/.test(p)).sort();
  for (const p of paths) {
    const scan = scanFile(join(ARGS.tree, p));
    const hits = scan.lines.filter((l) => re.test(l)).length;
    if (hits > 0) { files++; sites += hits; }
  }
  return { files, sites };
}
const treeRequireGov = countTreeSignal(/\brequireGovernor\s*\(/);
const treeGovernorDecide = countTreeSignal(/\bgovernorDecide\s*\(/);
const treeGovClaim = countTreeSignal(/\bGovernorDecision\b|\bgovernorDecision\b/);
const treeVerdictLiteral = countTreeSignal(/\bverdict\s*:\s*["'](ALLOW|DENY|CONDITIONAL|BLOCK)["']/);

const webhookFamilies = {};
for (const f of fileLevel.values()) {
  if (!f.family) continue;
  webhookFamilies[f.family] = webhookFamilies[f.family] || [];
  webhookFamilies[f.family].push(f.rel);
}
for (const k of Object.keys(webhookFamilies)) webhookFamilies[k].sort();

const flArr = [...fileLevel.values()];
const crons = cronMatrix().map((c) => {
  const fl = flArr.find((f) => f.matcherPath === c.path || f.template === c.path);
  const hasGet = fl ? fl.explicitMethods.includes("GET") : null;
  const hasPost = fl ? fl.explicitMethods.includes("POST") : null;
  return {
    path: c.path, schedule: c.schedule,
    routeFileFound: !!fl,
    middlewareClassGET: fl ? middlewareClassFor(fl.matcherPath, "GET") : "ROUTE_NOT_FOUND",
    middlewareClassPOST: fl ? middlewareClassFor(fl.matcherPath, "POST") : "ROUTE_NOT_FOUND",
    exportsGET: hasGet, exportsPOST: hasPost,
    methodMismatch: fl ? !hasGet : null,
    routeAuthSignals: fl ? fl.routeAuthSignals : [],
  };
});

// ─── Invariants ─────────────────────────────────────────────────────────────
const invariants = {
  routeFilesRuleB_equals_ruleA_plus_root: routeAbs.length === inventoryA.length + (ROOT_ROUTE_RE.test("src/app/api/route.ts") && BLOBS.has("src/app/api/route.ts") ? 1 : 0),
  pairs_equals_explicit_plus_inferred: records.length === pairsExplicit.length + pairsInferred.length,
  unauth_population_disjoint: unauthPopulation.length === UNAUTH_POP_CATS.reduce((a, c) => a + (unauthCats[c] || []).length, 0),
  finCore_mutating_subset: finCoreMutating.length <= finCorePairs.length,
  all_records_have_ids: records.every((r) => /^P[0-9a-f]{12}$/.test(r.recordId)),
  no_duplicate_pair_ids: new Set(records.map((r) => r.recordId)).size === records.length,
};

// ─── Outputs ────────────────────────────────────────────────────────────────
mkdirSync(ARGS.out, { recursive: true });
const j = (v) => JSON.stringify(v, null, 2) + "\n";

const summary = {
  analyzerVersion: ANALYZER_VERSION,
  commit: ARGS.commit,
  treeSha: TREE_SHA,
  counts: {
    routeFilesRuleB: routeAbs.length,
    routeFilesRuleA_noRoot: inventoryA.length,
    rootRouteFile: BLOBS.has("src/app/api/route.ts") ? 1 : 0,
    explicitExportedMethods: pairsExplicit.length,
    frameworkInferredMethods: pairsInferred.length,
    routeMethodPairs: records.length,
    mutatingPairs: mutatingPairs.length,
    mutatingPairsConfirmed: mutatingPairs.filter((r) => r.confidence.level === "CONFIRMED").length,
    mutatingPairsHeuristic: mutatingPairs.filter((r) => r.confidence.level === "HEURISTIC").length,
    mutationUnknownPairs: mutatingUnknown.length,
    unauthorizedMutationPairs: unauthPopulation.length,
    unauthorizedPartition: Object.fromEntries(UNAUTH_POP_CATS.map((c) => [c, (unauthCats[c] || []).length])),
    jwtProtectedNoRouteGateMutating: (unauthCats["JWT_PROTECTED_NO_ROUTE_GATE"] || []).length,
    finCorePairs: finCorePairs.length,
    finCoreMutatingPairs: finCoreMutating.length,
    finCoreNonMutatingPairs: finCorePairs.length - finCoreMutating.length,
    finCoreMutationUnknown: finCorePairs.filter((r) => r.mutationClassification.class === "UNKNOWN").length,
    finBroadPairs: finBroadPairs.length,
    finBroadMutatingPairs: finBroadMutating.length,
    syntaxErrorRouteFiles: syntaxErrors.length,
    localAssertionFiles: localAssertionFiles.length,
    finCoreLocalAssertionFiles: finCoreLocalAssertion.length,
    finBroadLocalAssertionFiles: finBroadLocalAssertion.length,
  },
  governor: {
    routeFiles: {
      govClaimFiles: govClaimFiles.length, govClaimSites: govClaimSites,
      gateCallFiles: gateCallFiles.length, gateCallSites: gateCallSites,
      requireGovernorFiles: requireGovFiles.length, requireGovernorSites: requireGovSites,
      governorDecideFiles: governorDecideFiles.length, governorDecideSites: governorDecideSites,
    },
    wholeTree: {
      requireGovernor: treeRequireGov,
      governorDecide: treeGovernorDecide,
      govDecisionReferences: treeGovClaim,
      verdictLiterals: treeVerdictLiteral,
    },
  },
  middleware: {
    publicRoutesLiteralCount: PUBLIC_ROUTES.size,
    cronRoutesLiteralCount: CRON_ROUTES.size,
    methodAwarePublicRoutesCount: METHOD_AWARE_PUBLIC_ROUTES.size,
    pairClasses: Object.fromEntries([...new Set(records.map((r) => r.identityAuth.middlewareClass))].sort().map((c) => [c, records.filter((r) => r.identityAuth.middlewareClass === c).length])),
    fileClasses: Object.fromEntries((() => {
      const kinds = {};
      for (const f of flArr) {
        const classes = [...new Set([...f.explicitMethods, "GET"].map((m) => middlewareClassFor(f.matcherPath, m)))];
        const kind = classes.includes("CRON_SECRET") ? "CRON_SECRET" : classes.includes("PUBLIC") && classes.includes("JWT_PROTECTED") ? "MIXED" : classes.includes("PUBLIC") ? "PUBLIC" : "JWT_PROTECTED";
        kinds[kind] = (kinds[kind] || 0) + 1;
      }
      return Object.entries(kinds).sort();
    })()),
  },
  invariants,
};

writeFileSync(join(ARGS.out, "summary.json"), j(summary));
writeFileSync(join(ARGS.out, "records.jsonl"), records.map((r) => JSON.stringify(r)).join("\n") + "\n");
writeFileSync(join(ARGS.out, "inventories.json"), j({
  A_routeFiles: { count: routeAbs.length, countRuleA: inventoryA.length, files: flArr.map((f) => ({ file: f.rel, blobSha: f.blobSha, template: f.template })).sort((a, b) => (a.file < b.file ? -1 : 1)) },
  B_explicitMethods: { count: pairsExplicit.length, entries: inventoryB.sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : a.method < b.method ? -1 : 1)) },
  C_frameworkInferred: { count: pairsInferred.length, entries: inventoryC.sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : a.method < b.method ? -1 : 1)) },
  D_pairs: { count: records.length, note: "full membership = records.jsonl" },
}));
writeFileSync(join(ARGS.out, "populations.json"), j({
  P1_routeFiles_ruleB: [...fileLevel.keys()].sort(),
  P2_unauthorizedMutationPairs: { total: unauthPopulation.length, categories: unauthCats, members: unauthPopulation.map((r) => `${r.routeTemplate}:${r.httpMethod}`).sort() },
  P3_financialPerimeter: {
    core: { total: finCorePairs.length, mutating: finCoreMutating.length, members: finCorePairs.map((r) => ({ pair: `${r.routeTemplate}:${r.httpMethod}`, mutation: r.mutationClassification.class, confidence: r.confidence.level })).sort((a, b) => (a.pair < b.pair ? -1 : 1)) },
    broad: { total: finBroadPairs.length, mutating: finBroadMutating.length, members: finBroadPairs.map((r) => ({ pair: `${r.routeTemplate}:${r.httpMethod}`, mutation: r.mutationClassification.class, confidence: r.confidence.level })).sort((a, b) => (a.pair < b.pair ? -1 : 1)) },
  },
  P4_localAssertionFiles: { all: localAssertionFiles, finCore: finCoreLocalAssertion, finBroad: finBroadLocalAssertion },
  P5_governor: {
    routeFiles: { govClaim: govClaimFiles.map((f) => f.rel).sort(), gateCall: gateCallFiles.map((f) => f.rel).sort(), requireGovernor: requireGovFiles.map((f) => f.rel).sort(), governorDecide: governorDecideFiles.map((f) => f.rel).sort() },
    wholeTree: { requireGovernor: treeRequireGov, governorDecide: treeGovernorDecide, govDecisionReferences: treeGovClaim, verdictLiterals: treeVerdictLiteral },
  },
  P6_webhookFamilies: webhookFamilies,
  P7_cronMatrix: crons,
  P8_syntaxErrors: syntaxErrors.sort((a, b) => (a.file < b.file ? -1 : 1)),
}));
writeFileSync(join(ARGS.out, "cron-matrix.json"), j(crons));
writeFileSync(join(ARGS.out, "syntax-errors.json"), j(syntaxErrors.sort((a, b) => (a.file < b.file ? -1 : 1))));

const outputFiles = ["summary.json", "records.jsonl", "inventories.json", "populations.json", "cron-matrix.json", "syntax-errors.json"];
const digests = {};
for (const f of outputFiles) digests[f] = createHash("sha256").update(readFileSync(join(ARGS.out, f))).digest("hex");
writeFileSync(join(ARGS.out, "run-manifest.json"), j({
  analyzerVersion: ANALYZER_VERSION,
  commit: ARGS.commit,
  treeSha: TREE_SHA,
  label: ARGS.label,
  engine: typeof Bun !== "undefined" ? `bun ${Bun.version}` : `node ${process.version}`,
  invocation: process.argv.slice(2).join(" "),
  determinism: "canonical outputs contain no timestamps or nondeterministic values; rerun must reproduce identical digests",
  outputs: digests,
}));

console.log(JSON.stringify({ commit: ARGS.commit, label: ARGS.label, routeFiles: routeAbs.length, pairs: records.length, mutating: mutatingPairs.length, unauth: unauthPopulation.length, syntaxErrors: syntaxErrors.length, invariants }, null, 2));
