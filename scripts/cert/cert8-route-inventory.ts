// ═══════════════════════════════════════════════════════════════════════════════
// CERT-8 RESIDUAL AUDIT — tenant-access route inventory (reproducible)
// ═══════════════════════════════════════════════════════════════════════════════
//
// R1-A CLOSE-OUT (operator directive): perform a complete tenant-access route
// inventory across /api/v1 and /api/sgtx. For every endpoint that reads or
// relies on tenant GTID / tenant ID / organization ID / target tenant /
// tenant context — whether from the verified session, caller-supplied query
// parameters, request bodies, or headers — this script establishes:
//
//   Q1. Is the tenant derived from the authenticated session identity?
//   Q2. Is the target tenant supplied by the request?
//   Q3. Is server-side tenant authorization enforced?
//   Q4. Can the route be reached without trusted middleware (public)?
//   Q5. Is cross-tenant access prevented?
//   Q6. Does the route have a documented, justified exemption?
//
// Method (deterministic static analysis — no heuristics that can drift):
//   1. Walk every src/app/api/**/route.ts file (App Router: one file = one
//      URL path; exported functions = HTTP method handlers).
//   2. Parse the REAL middleware trust configuration (PUBLIC_ROUTES,
//      METHOD_AWARE_PUBLIC_ROUTES, isPublicPattern) directly out of
//      src/proxy.ts — the same source the runtime uses — so the inventory
//      cannot disagree with the deployed middleware.
//   3. Detect tenant signals in each route file:
//        identityHeaders  — reads middleware-injected identity (x-tenant-gtid,
//                           x-sgtx-payload, getCaller(), …)
//        jwtVerify        — re-verifies the JWT in-handler (defense-in-depth)
//        enforcement      — assertTenantAccess / requireSameTenant /
//                           authorizeTenant boundary markers
//        adminGate        — requireAdmin() role gate
//        callerTenantQuery— searchParams.get(<tenant-identifier>)
//        callerTenantBody — body/payload/json/data.<tenant-identifier>
//   4. Classify each route and emit:
//        docs/cert/cert8-route-inventory.json   (full machine-readable rows)
//        stdout summary + residual-risk tables (pasted into the report)
//
// Run: bun run scripts/cert/cert8-route-inventory.ts
// Exit code 0 always (inventory tool; CI gating lives in the vitest suite).

import { readdirSync, statSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import ts from "typescript";

const ROOT = process.cwd();
const API_ROOT = join(ROOT, "src", "app", "api");
const PROXY_SRC = readFileSync(join(ROOT, "src", "proxy.ts"), "utf-8");

// ── 1. Route file walk ────────────────────────────────────────────────────────

export function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (entry === "route.ts") out.push(full);
  }
  return out;
}

interface RouteRow {
  file: string;                 // repo-relative path
  routePath: string;            // URL path (template form, [param] preserved)
  runtimePath: string;          // URL path with [param] materialized (for pattern tests)
  family: "v1" | "sgtx" | "other";
  methods: string[];            // exported HTTP handlers
  public: boolean;              // reachable without the trusted middleware JWT gate
  publicVia: string;            // "PUBLIC_ROUTES" | "isPublicPattern" | "method-aware GET" | ""
  methodAware: boolean;
  identityHeaders: boolean;     // Q1 signal — session-derived tenant available
  jwtVerify: boolean;           // Q1 signal — in-handler JWT re-verification
  enforcement: boolean;         // Q3 signal — tenant boundary enforced in-handler
  adminGate: boolean;
  callerTenantQuery: string[];  // Q2 signal — tenant identifiers taken from query
  callerTenantBody: string[];   // Q2 signal — tenant identifiers taken from body
  classification: string;       // final verdict (see classify())
  risk: string;                 // "" | "P1-UNENFORCED-CROSS-TENANT" | "REVIEW-..." etc.
  exemption?: string;           // Q6 — documented justification (from registry)
}

// ── 2. Middleware trust configuration (parsed from the real proxy source) ────
//
// Parsed with the REAL TypeScript parser (typescript API), not regex — the
// proxy source contains regex literals that end in `//` (e.g.
// /\/cases\/financier\//) and comments containing `])`, both of which derail
// any regex-based extraction. The AST parse cannot disagree with what the
// compiler sees.

const PROXY_SF = ts.createSourceFile("proxy.ts", PROXY_SRC, ts.ScriptTarget.Latest, true);

function parseSet(name: string): Set<string> {
  const out = new Set<string>();
  for (const stmt of PROXY_SF.statements) {
    if (!ts.isVariableStatement(stmt)) continue;
    for (const decl of stmt.declarationList.declarations) {
      if (decl.name.getText(PROXY_SF) !== name) continue;
      const init = decl.initializer;
      // `new Set([...])` parses as a NewExpression whose expression is the
      // plain identifier `Set`.
      if (!init || !(ts.isNewExpression(init) || ts.isCallExpression(init))) continue;
      const callee = init.expression;
      const isSet =
        (ts.isIdentifier(callee) && callee.text === "Set") ||
        (ts.isPropertyAccessExpression(callee) && callee.name.getText(PROXY_SF) === "Set");
      if (!isSet) continue;
      const arg = init.arguments?.[0];
      if (!arg || !ts.isArrayLiteralExpression(arg)) continue;
      for (const el of arg.elements) {
        if (ts.isStringLiteral(el)) out.add(el.text);
      }
    }
  }
  return out;
}

const PUBLIC_ROUTES = parseSet("PUBLIC_ROUTES");
const METHOD_AWARE_PUBLIC_ROUTES = parseSet("METHOD_AWARE_PUBLIC_ROUTES");
const PUBLIC_PAGE_ROUTES = parseSet("PUBLIC_PAGE_ROUTES");

// Evaluate the REAL isPublicPattern function via its AST — supports the exact
// constructs the function uses: string/regex literals, `path` identifier,
// startsWith/endsWith/includes/test calls, `!`/`&&`/`||`/comparisons, local
// const bindings, if/return, blocks. Any other construct throws (fail loud,
// never silently mis-classify).
function extractIsPublicPattern(): (path: string) => boolean {
  let fn: ts.FunctionDeclaration | undefined;
  for (const stmt of PROXY_SF.statements) {
    if (ts.isFunctionDeclaration(stmt) && stmt.name?.text === "isPublicPattern") fn = stmt;
  }
  if (!fn?.body) throw new Error("isPublicPattern not found in src/proxy.ts");

  type Val = string | boolean | RegExp;
  const evalExpr = (node: ts.Expression, env: Map<string, Val>): Val => {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
    if (node.kind === ts.SyntaxKind.TrueKeyword) return true;
    if (node.kind === ts.SyntaxKind.FalseKeyword) return false;
    if (ts.isRegularExpressionLiteral(node)) {
      const m = node.text.match(/^\/(.*)\/([gimsuy]*)$/s);
      return new RegExp(m![1], m![2]);
    }
    if (ts.isIdentifier(node)) {
      if (node.text === "path") return CURRENT_PATH;
      if (env.has(node.text)) return env.get(node.text)!;
      throw new Error(`isPublicPattern evaluator: unbound identifier ${node.text}`);
    }
    if (ts.isPrefixUnaryExpression(node) && node.operator === ts.SyntaxKind.ExclamationToken) {
      return !evalExpr(node.operand, env);
    }
    if (ts.isBinaryExpression(node)) {
      const op = node.operatorToken.getText(PROXY_SF);
      if (op === "&&") return Boolean(evalExpr(node.left, env)) && Boolean(evalExpr(node.right, env));
      if (op === "||") return Boolean(evalExpr(node.left, env)) || Boolean(evalExpr(node.right, env));
      const l = evalExpr(node.left, env);
      const r = evalExpr(node.right, env);
      if (op === "===" || op === "==") return l === r;
      if (op === "!==" || op === "!=") return l !== r;
      throw new Error(`isPublicPattern evaluator: unsupported operator ${op}`);
    }
    if (ts.isParenthesizedExpression(node)) return evalExpr(node.expression, env);
    if (ts.isPropertyAccessExpression(node)) {
      const obj = evalExpr(node.expression, env);
      const prop = node.name.text;
      if (typeof obj === "string") {
        if (prop === "length") return String(obj.length);
      }
      throw new Error(`isPublicPattern evaluator: unsupported property access .${prop}`);
    }
    if (ts.isCallExpression(node)) {
      const callee = node.expression;
      const args = node.arguments.map((a) => evalExpr(a, env));
      if (ts.isPropertyAccessExpression(callee)) {
        const receiver = evalExpr(callee.expression, env);
        const method = callee.name.text;
        if (receiver instanceof RegExp) {
          if (method === "test") return receiver.test(args[0] as string);
        } else if (typeof receiver === "string") {
          if (method === "startsWith") return receiver.startsWith(args[0] as string);
          if (method === "endsWith") return receiver.endsWith(args[0] as string);
          if (method === "includes") return receiver.includes(args[0] as string);
        }
        throw new Error(`isPublicPattern evaluator: unsupported method .${method}()`);
      }
      throw new Error("isPublicPattern evaluator: unsupported call shape");
    }
    throw new Error(`isPublicPattern evaluator: unsupported node ${ts.SyntaxKind[node.kind]}`);
  };

  let CURRENT_PATH = "";

  // Returns `undefined` when no return executed (fall through), otherwise the
  // boolean value of the executed return statement.
  const execBlock = (node: ts.Statement | ts.Block, env: Map<string, Val>): boolean | undefined => {
    const stmts = ts.isBlock(node) ? Array.from(node.statements) : [node as ts.Statement];
    for (const s of stmts) {
      if (ts.isReturnStatement(s)) {
        return s.expression ? Boolean(evalExpr(s.expression, env)) : false;
      }
      if (ts.isIfStatement(s)) {
        if (Boolean(evalExpr(s.expression, env))) {
          const r = execBlock(s.thenStatement, env);
          if (r !== undefined) return r;
        } else if (s.elseStatement) {
          const r = execBlock(s.elseStatement, env);
          if (r !== undefined) return r;
        }
        continue;
      }
      if (ts.isVariableStatement(s)) {
        for (const d of s.declarationList.declarations) {
          if (d.initializer) env.set(d.name.getText(PROXY_SF), evalExpr(d.initializer, env));
        }
        continue;
      }
      if (ts.isBlock(s)) {
        const r = execBlock(s, env);
        if (r !== undefined) return r;
        continue;
      }
      throw new Error(`isPublicPattern evaluator: unsupported statement ${ts.SyntaxKind[s.kind]}`);
    }
    return undefined;
  };

  return (path: string): boolean => {
    CURRENT_PATH = path;
    const env = new Map<string, Val>();
    const r = execBlock(fn!.body!, env);
    return r === undefined ? false : r;
  };
}

const isPublicPattern = extractIsPublicPattern();

// Route-file template path → materialized runtime path (replace [param] with a
// value that regexes treat like a real segment).
function toRuntimePath(template: string): string {
  return template.replace(/\[[^\]]+\]/g, "XPRM");
}

function classifyPublic(routePath: string, methods: string[]): { public: boolean; via: string; methodAware: boolean } {
  const runtime = toRuntimePath(routePath);
  // RUNTIME semantics: PUBLIC_ROUTES Set membership is an EXACT string match
  // against the request path. Dynamic routes ([param] templates) listed in
  // PUBLIC_ROUTES never match at runtime — real requests carry real values —
  // so their runtime public status comes exclusively from isPublicPattern
  // (the middleware comments call this the template-form/runtime-form split).
  // The audit classifies RUNTIME reachability, which is what matters for
  // cross-tenant exposure.
  const isDynamic = routePath.includes("[");
  const staticInPublic = !isDynamic && PUBLIC_ROUTES.has(routePath);
  const staticMethodAware = !isDynamic && METHOD_AWARE_PUBLIC_ROUTES.has(routePath);
  const patternPublic = isPublicPattern(runtime) || isPublicPattern(routePath);

  if (staticMethodAware || (!isDynamic && METHOD_AWARE_PUBLIC_ROUTES.has(runtime))) {
    // GET/HEAD public; mutations fall through to JWT verification.
    return { public: true, via: "method-aware GET (mutations protected)", methodAware: true };
  }
  if (staticInPublic) {
    return { public: true, via: "PUBLIC_ROUTES", methodAware: false };
  }
  if (patternPublic) {
    return { public: true, via: "isPublicPattern", methodAware: false };
  }
  return { public: false, via: "", methodAware: false };
}

// ── 3. Tenant-signal detection ────────────────────────────────────────────────

// Tenant identifiers observed in the live query-parameter vocabulary
// (grep over src/app/api — see the close-out report for the reproduction).
const TENANT_QUERY_PARAMS = new Set([
  "tenantGtid", "gtid", "tenant", "tenantId", "orgId", "organizationId",
  "organization", "org", "targetTenant", "targetGtid", "ownerGtid",
  // party-scoped GTIDs that select a TENANT's data (cross-tenant read surface)
  "brokerGtid", "providerGtid", "sellerGtid", "financierGtid", "traderGtid",
  "buyerGtid", "carrierGtid", "borrowerGtid", "partnerGtid", "labGtid",
  "issuerGtid", "payerGtid", "userGtid", "driverGtid", "inspectorGtid",
  "supplierGtid", "warehouseGtid", "terminalGtid", "customerGtid",
  // R1-A CLOSE-OUT (2026-11-25): the 16 target-tenant param spellings below
  // were MISSING from the original allowlist — a detector blind spot that
  // produced a false "P1=0". Routes reading ?agencyGtid / ?brokerGtid (the
  // two unauthenticated cross-tenant performance leaks closed in this same
  // close-out) and the actor-declaration family (?claimantGtid,
  // ?respondentGtid, ?applicantGtid, ?delegateGtid, ?agentGtid, ?partyGtid,
  // ?counterpartyGtid) were not detected as caller-supplied-tenant surfaces.
  // Completing the vocabulary is what surfaced the 25 real P1 routes triaged
  // in scripts/cert/cert8-exemptions.json (+ the 3 new query-tenant-scope
  // registrations + the 5 review-required actor-declaration routes).
  "agencyGtid", "exporterGtid", "operatorGtid", "shipperGtid", "payeeGtid",
  "receiverGtid", "qcGtid", "qcProviderGtid", "applicantGtid", "claimantGtid",
  "respondentGtid", "delegateGtid", "agentGtid", "counterpartyGtid",
  "partyGtid", "tenant_gtid",
]);

const TENANT_BODY_PROPS = [
  "tenantGtid", "tenantId", "orgId", "organizationId", "targetTenant",
  "targetGtid", "ownerGtid", "brokerGtid", "providerGtid", "sellerGtid",
  "financierGtid", "traderGtid", "buyerGtid", "carrierGtid", "borrowerGtid",
  "partnerGtid", "labGtid", "issuerGtid", "payerGtid", "userGtid",
  "driverGtid", "inspectorGtid", "supplierGtid", "warehouseGtid",
  "terminalGtid", "customerGtid", "tenant",
  // R1-A CLOSE-OUT (2026-11-25): mirror the completed query vocabulary
  // (camelCase + snake_case tenant_gtid) into the body-prop detector so the
  // same blind spot cannot recur on POST/PUT bodies.
  "agencyGtid", "exporterGtid", "operatorGtid", "shipperGtid", "payeeGtid",
  "receiverGtid", "qcGtid", "qcProviderGtid", "applicantGtid", "claimantGtid",
  "respondentGtid", "delegateGtid", "agentGtid", "counterpartyGtid",
  "partyGtid", "tenant_gtid",
];

const METHODS_RE = /export\s+(?:async\s+)?function\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/g;
const IDENTITY_HEADER_RE = /x-tenant-gtid|x-employee-id|x-mfa-verified|x-sgtx-payload|getCaller\s*\(/;
const JWT_VERIFY_RE = /verifyToken(?:Edge)?\s*\(/;
const ENFORCEMENT_RE = /assertTenantAccess|requireSameTenant|authorizeTenant\s*\(/;
const ADMIN_GATE_RE = /requireAdmin\s*\(/;

function detectCallerTenantQuery(src: string): string[] {
  const found = new Set<string>();
  for (const m of src.matchAll(/searchParams\.get\(\s*["'`]([^"'`]+)["'`]\s*\)/g)) {
    if (TENANT_QUERY_PARAMS.has(m[1])) found.add(m[1]);
  }
  // url.searchParams / searchParams of NextRequest used via other names
  for (const m of src.matchAll(/\.get\(\s*["'`](tenantGtid|gtid|tenantId|targetTenant|orgId)["'`]\s*\)/g)) {
    if (TENANT_QUERY_PARAMS.has(m[1])) found.add(m[1]);
  }
  return [...found].sort();
}

function detectCallerTenantBody(src: string): string[] {
  const found = new Set<string>();
  for (const prop of TENANT_BODY_PROPS) {
    const re = new RegExp(
      `(?:body|payload|json|data|parsed|input|requestBody|ctx)[?!]?\\.(?:${prop})\\b`,
    );
    if (re.test(src)) found.add(prop);
  }
  return [...found].sort();
}

// ── 4. Exemption registry (Q6 — documented, justified) ───────────────────────
// Routes listed here are consciously exempt from the in-handler tenant
// boundary. EVERY entry must carry a justification. The companion vitest gate
// (tests/tenant-isolation/cert8-cross-tenant.test.ts) fails when a flagged
// route is neither wired nor exempted, and fails on stale exemptions.

const EXEMPTIONS: Record<string, string> = JSON.parse(
  readFileSync(join(ROOT, "scripts", "cert", "cert8-exemptions.json"), "utf-8"),
);
const EXEMPTION_LOOKUP: Record<string, string> = {
  ...EXEMPTIONS["inline-enforced"],
  ...EXEMPTIONS.counterparty,
  ...EXEMPTIONS["admin-gated"],
  ...EXEMPTIONS["review-required"],
};

// Middleware query-tenant-scope registry (the remediation for the query-param
// class). Parsed from the module source so the inventory stays in sync with
// the deployed guard list without a runtime dependency on next/server.
const QUERY_SCOPE_SRC = readFileSync(
  join(ROOT, "src", "lib", "sgtx", "governor", "query-tenant-scope.ts"),
  "utf-8",
);
const QUERY_GUARDED_PATHS = new Set<string>(
  [...QUERY_SCOPE_SRC.matchAll(/path: "([^"]+)"/g)].map((m) => m[1]),
);

// ── 5. Classification ─────────────────────────────────────────────────────────

function classify(row: Omit<RouteRow, "classification" | "risk" | "exemption">): Pick<RouteRow, "classification" | "risk" | "exemption"> {
  const key = row.file;
  const exemption = EXEMPTION_LOOKUP[key];
  const callerSupplied = row.callerTenantQuery.length > 0 || row.callerTenantBody.length > 0;
  const sessionDerived = row.identityHeaders || row.jwtVerify;

  if (!callerSupplied && !sessionDerived) {
    return { classification: "NO-TENANT-SIGNAL", risk: "", exemption };
  }

  if (row.public) {
    // Public routes have NO trusted middleware identity (a caller-supplied
    // x-tenant-gtid header would pass through unverified — see the trust-
    // boundary verification in the close-out report).
    if (row.identityHeaders) {
      return {
        classification: "PUBLIC+IDENTITY-HEADER",
        risk: exemption ? "EXEMPT-DOCUMENTED" : "REVIEW-PUBLIC-IDENTITY-HEADER",
        exemption,
      };
    }
    if (callerSupplied) {
      return {
        classification: "PUBLIC+CALLER-TENANT",
        risk: exemption ? "EXEMPT-DOCUMENTED" : "REVIEW-PUBLIC-CALLER-TENANT",
        exemption,
      };
    }
    return { classification: "PUBLIC-OTHER", risk: "", exemption };
  }

  // Protected routes — middleware guarantees verified identity headers.
  // Remediation: the query-param self-context class is enforced by the
  // middleware registry (src/lib/sgtx/governor/query-tenant-scope.ts).
  if (QUERY_GUARDED_PATHS.has(row.routePath)) {
    return { classification: "PROTECTED-QUERY-GUARDED", risk: "", exemption };
  }
  if (sessionDerived && !callerSupplied) {
    return { classification: "PROTECTED-SESSION-DERIVED", risk: "", exemption };
  }
  if (callerSupplied && row.enforcement) {
    return { classification: "PROTECTED-ENFORCED", risk: "", exemption };
  }
  if (callerSupplied && sessionDerived && !row.enforcement) {
    // The route has BOTH a verified identity and a caller-supplied tenant but
    // never compares them — the classic CERT-8 IDOR shape (e.g. performance).
    return {
      classification: "PROTECTED-UNENFORCED",
      risk: exemption ? "EXEMPT-DOCUMENTED" : "P1-UNENFORCED-CROSS-TENANT",
      exemption,
    };
  }
  if (callerSupplied && !sessionDerived && !row.enforcement) {
    return {
      classification: "PROTECTED-UNENFORCED-NO-IDENTITY",
      risk: exemption ? "EXEMPT-DOCUMENTED" : "P1-UNENFORCED-CROSS-TENANT",
      exemption,
    };
  }
  return { classification: "PROTECTED-OTHER", risk: "", exemption };
}

// ── 6. Inventory builder + CLI ───────────────────────────────────────────────────────────────────

/** Build the full classified route inventory (shared by the CLI and the CI gate). */
export function buildInventoryRows(): RouteRow[] {
  const files = walk(API_ROOT).sort();
  const rows: RouteRow[] = [];

  for (const file of files) {
    const fileSrc = readFileSync(file, "utf-8");
    const rel = relative(ROOT, file).split(/[\\/]/).join("/");
    const routePath =
      "/" +
      relative(join(ROOT, "src", "app"), file)
        .replace(/\/route\.ts$/, "")
        .split(/[\\/]/)
        .join("/");
    const family: RouteRow["family"] = routePath.startsWith("/api/v1/")
      ? "v1"
      : routePath.startsWith("/api/sgtx/")
        ? "sgtx"
        : "other";

    const methods: string[] = [];
    for (const m of fileSrc.matchAll(METHODS_RE)) methods.push(m[1]);

    const pub = classifyPublic(routePath, methods);

    const base: Omit<RouteRow, "classification" | "risk" | "exemption"> = {
      file: rel,
      routePath,
      runtimePath: toRuntimePath(routePath),
      family,
      methods,
      public: pub.public,
      publicVia: pub.via,
      methodAware: pub.methodAware,
      identityHeaders: IDENTITY_HEADER_RE.test(fileSrc),
      jwtVerify: JWT_VERIFY_RE.test(fileSrc),
      enforcement: ENFORCEMENT_RE.test(fileSrc),
      adminGate: ADMIN_GATE_RE.test(fileSrc),
      callerTenantQuery: detectCallerTenantQuery(fileSrc),
      callerTenantBody: detectCallerTenantBody(fileSrc),
    };
    const verdict = classify(base);
    rows.push({ ...base, ...verdict });
  }
  return rows;
}

function main() {
  const rows = buildInventoryRows();

  // ── Output ──
  const outDir = join(ROOT, "docs", "cert");
  mkdirSync(outDir, { recursive: true });
  const payload = {
    generatedAt: new Date().toISOString(),
    subject: "CERT-8 residual audit — tenant-access route inventory",
    method: "static analysis of src/app/api/**/route.ts against the live middleware trust configuration parsed from src/proxy.ts",
    totals: {
      routeFiles: rows.length,
      v1: rows.filter((r) => r.family === "v1").length,
      sgtx: rows.filter((r) => r.family === "sgtx").length,
      other: rows.filter((r) => r.family === "other").length,
      publicRoutes: rows.filter((r) => r.public).length,
      protectedRoutes: rows.filter((r) => !r.public).length,
    },
    rows,
  };
  writeFileSync(join(outDir, "cert8-route-inventory.json"), JSON.stringify(payload, null, 2));

  // ── Summary ──
  const byClass = new Map<string, number>();
  for (const r of rows) byClass.set(r.classification, (byClass.get(r.classification) || 0) + 1);
  console.log("══════════════════════════════════════════════════════════════");
  console.log(" CERT-8 TENANT-ACCESS ROUTE INVENTORY");
  console.log("══════════════════════════════════════════════════════════════");
  console.log(` route files : ${rows.length}  (v1=${payload.totals.v1}  sgtx=${payload.totals.sgtx}  other=${payload.totals.other})`);
  console.log(` public      : ${payload.totals.publicRoutes}   protected: ${payload.totals.protectedRoutes}`);
  console.log(" classification counts:");
  for (const [c, n] of [...byClass.entries()].sort((a, b) => b[1] - a[1])) {
    console.log(`   ${String(n).padStart(5)}  ${c}`);
  }

  const p1 = rows.filter((r) => r.risk === "P1-UNENFORCED-CROSS-TENANT");
  console.log(`\n P1 residual (PROTECTED + caller-supplied tenant + NO enforcement): ${p1.length}`);
  for (const r of p1.slice(0, 80)) {
    const via = [...r.callerTenantQuery.map((q) => `?${q}`), ...r.callerTenantBody.map((b) => `body.${b}`)].join(", ");
    console.log(`   - ${r.routePath}  [${r.methods.join("/")}]  ${via}`);
  }
  if (p1.length > 80) console.log(`   … and ${p1.length - 80} more (see docs/cert/cert8-route-inventory.json)`);

  const reviewPublic = rows.filter((r) => r.risk === "REVIEW-PUBLIC-IDENTITY-HEADER");
  console.log(`\n PUBLIC routes reading identity headers (spoof surface — post-hardening these see NO headers): ${reviewPublic.length}`);
  for (const r of reviewPublic.slice(0, 40)) console.log(`   - ${r.routePath}  [${r.methods.join("/")}]`);

  const publicCaller = rows.filter((r) => r.risk === "REVIEW-PUBLIC-CALLER-TENANT");
  console.log(`\n PUBLIC routes with caller-supplied tenant (capability-token design class): ${publicCaller.length}`);

  const exempt = rows.filter((r) => r.risk === "EXEMPT-DOCUMENTED");
  console.log(`\n Documented exemptions in force: ${exempt.length}`);

  console.log(`\n full inventory → docs/cert/cert8-route-inventory.json`);
}

if (import.meta.main) main();
