#!/usr/bin/env node
// SGTX — Full E2E API audit v2 — concurrent + resumable
// Probes every route.ts in src/app/api with anonymous + authed (where applicable) requests.
// Writes one JSONL line per probe to /tmp/sgtx-audit/results.jsonl.
// Usage: node scripts/api-audit-v2.cjs [--max-seconds N] [--concurrency K]
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");

const ROOT = path.resolve(__dirname, "..");
const API_DIR = path.join(ROOT, "src", "app", "api");
const OUT_DIR = process.env.SGTX_AUDIT_DIR || "/tmp/sgtx-audit";
const OUT = path.join(OUT_DIR, "results.jsonl");
const SUMMARY = path.join(OUT_DIR, "summary.json");
const STATE = path.join(OUT_DIR, "state.json");
fs.mkdirSync(OUT_DIR, { recursive: true });

const maxSeconds = Number(process.argv.includes("--max-seconds")
  ? process.argv[process.argv.indexOf("--max-seconds") + 1] : 480);
const concurrency = Number(process.argv.includes("--concurrency")
  ? process.argv[process.argv.indexOf("--concurrency") + 1] : 3);
const deadline = Date.now() + maxSeconds * 1000;

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === "node_modules" || e.name.startsWith(".")) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name === "route.ts" || e.name === "route.tsx") out.push(p);
  }
  return out;
}

function routeInfo(file) {
  const rel = file.split(path.sep).join("/").replace(/.*src\/app\/api/, "");
  const segs = rel.split("/").filter(Boolean);
  segs.pop();
  const urlPath = "/api/" + segs.map((s) =>
    s.startsWith("[") ? ":" + s.replace(/[\[\]]/g, "") : s
  ).join("/");
  const src = fs.readFileSync(file, "utf8");
  const verbs = ["GET", "POST", "PUT", "PATCH", "DELETE"].filter((v) =>
    new RegExp(`export\\s+(async\\s+)?function\\s+${v}\\b`).test(src)
  );
  return { urlPath, verbs, file: file.replace(ROOT + "/", "") };
}

function probe(method, urlPath, headers, body) {
  return new Promise((resolve) => {
    const start = Date.now();
    const req = http.request({
      host: "127.0.0.1", port: 3000, path: urlPath, method,
      headers: headers || {}, timeout: 15000,
    }, (res) => {
      let data = "";
      res.on("data", (c) => (data += c));
      res.on("end", () => {
        let snippet = "";
        try {
          const j = JSON.parse(data);
          snippet = String(j.error || j.status || j.message || (j.ok === false ? "ok=false" : "") || "").slice(0, 120);
          if (j.stack) snippet += " STACK:" + String(j.stack).split("\n")[0].slice(0, 80);
        } catch { snippet = data.slice(0, 120); }
        resolve({ status: res.statusCode, ms: Date.now() - start, snippet });
      });
    });
    req.on("error", (e) => resolve({ status: 0, ms: Date.now() - start, snippet: String(e.message).slice(0, 120) }));
    req.on("timeout", () => { req.destroy(); resolve({ status: 0, ms: Date.now() - start, snippet: "TIMEOUT" }); });
    if (body) req.write(body);
    req.end();
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function login(portal_id) {
  const r = await probe("POST", "/api/v1/auth/demo-login",
    { "content-type": "application/json" }, JSON.stringify({ portal_id }));
  if (r.status !== 200) return null;
  try {
    const j = JSON.parse(r.snippet); // snippet contains body if non-JSON.parse path? No, we need full body
  } catch {}
  // re-fetch with body
  return new Promise((resolve) => {
    const req = http.request({ host: "127.0.0.1", port: 3000, path: "/api/v1/auth/demo-login", method: "POST",
      headers: { "content-type": "application/json" }, timeout: 15000 }, (res) => {
      let d = ""; res.on("data", (c) => (d += c));
      res.on("end", () => {
        try { resolve(JSON.parse(d)); } catch { resolve(null); }
      });
    });
    req.on("error", () => resolve(null));
    req.on("timeout", () => { req.destroy(); resolve(null); });
    req.write(JSON.stringify({ portal_id }));
    req.end();
  });
}

async function main() {
  // Login as trader-seller for authenticated probes
  const sess = await login("trader-seller");
  if (!sess || !sess.session_token) {
    console.error("[api-audit-v2] demo-login failed; aborting");
    process.exit(1);
  }
  const TOK = sess.session_token;
  let CSRF = sess.csrf_token;
  if (!CSRF) {
    try { CSRF = JSON.parse(Buffer.from(TOK.split(".")[1], "base64").toString()).csrf; } catch {}
  }
  const authHeaders = {
    authorization: `Bearer ${TOK}`,
    "x-csrf-token": CSRF || "",
    "content-type": "application/json",
  };
  console.log(`[api-audit-v2] authed as trader-seller (token=${TOK.slice(0, 16)}…) CSRF=${CSRF ? CSRF.slice(0, 8) + "…" : "NONE"}`);

  const routes = walk(API_DIR).map(routeInfo);
  console.log(`[api-audit-v2] found ${routes.length} route files`);

  // Reset results if fresh run
  if (process.argv.includes("--fresh")) {
    fs.writeFileSync(OUT, "");
    fs.writeFileSync(STATE, JSON.stringify({ phase: "PROBE", idx: 0, startedAt: new Date().toISOString() }));
  }
  const state = fs.existsSync(STATE)
    ? JSON.parse(fs.readFileSync(STATE, "utf8"))
    : { phase: "PROBE", idx: 0, startedAt: new Date().toISOString() };

  const append = (o) => fs.appendFileSync(OUT, JSON.stringify(o) + "\n");
  const PP = "AUDIT-PROBE";
  const sub = (p) => p.replace(/:([a-zA-Z0-9_]+)/g, PP);

  // Build a flat list of probes
  const probes = [];
  for (const r of routes) {
    // Probe only the FIRST verb exported (anonymous) + authed variant for GET, or POST {} for POST
    const verb = r.verbs[0] || "GET";
    probes.push({ ...r, probeVerb: verb, mode: "ANON", headers: {}, body: null });
    if (verb === "GET") {
      probes.push({ ...r, probeVerb: "GET", mode: "AUTHED", headers: authHeaders, body: null });
    } else if (verb === "POST") {
      probes.push({ ...r, probeVerb: "POST", mode: "AUTHED", headers: authHeaders, body: "{}" });
    }
  }

  console.log(`[api-audit-v2] ${probes.length} total probes; concurrency=${concurrency}; budget=${maxSeconds}s`);

  let idx = state.idx;
  while (idx < probes.length && Date.now() < deadline) {
    if (idx % 250 === 0) console.log(`[api-audit-v2] resume-point check: ${idx}/${probes.length}`);
    const batch = probes.slice(idx, idx + concurrency);
    const results = await Promise.all(
      batch.map(async (p) => {
        const r = await probe(p.probeVerb, sub(p.urlPath), p.headers, p.body);
        return { ...p, ...r };
      })
    );
    for (const r of results) append(r);
    idx += batch.length;
    if (idx % 100 < concurrency) {
      console.log(`[api-audit-v2] ${idx}/${probes.length} probes done`);
    }
    state.idx = idx;
    fs.writeFileSync(STATE, JSON.stringify(state));
    // brief pacing to avoid 429 (200/min authed + 50/min anon budgets)
    await sleep(Number(process.env.SGTX_AUDIT_PACE_MS || 180));
  }

  if (idx >= probes.length) {
    state.phase = "DONE";
  }
  fs.writeFileSync(STATE, JSON.stringify(state));

  // Build summary
  const lines = fs.readFileSync(OUT, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));
  const byStatus = {};
  const byMode = { ANON: { pass: 0, fail: 0, byStatus: {} }, AUTHED: { pass: 0, fail: 0, byStatus: {} } };
  const bugs = [];
  for (const r of lines) {
    byStatus[r.status] = (byStatus[r.status] || 0) + 1;
    const m = byMode[r.mode];
    m.byStatus[r.status] = (m.byStatus[r.status] || 0) + 1;
    // Real bugs: 5xx, 0 (transport fail), 429 (rate-limit), TIMEOUT
    if (r.status >= 500 || r.status === 0) {
      bugs.push(r);
      m.fail++;
    } else if (r.status === 429) {
      // soft-warning, don't count as bug
    } else {
      m.pass++;
    }
  }
  bugs.sort((a, b) => (a.status - b.status) || a.urlPath.localeCompare(b.urlPath));

  const summary = {
    generatedAt: new Date().toISOString(),
    totalRoutes: routes.length,
    totalProbes: lines.length,
    byStatus,
    byMode,
    bugsCount: bugs.length,
    deadlineReached: Date.now() >= deadline,
    bugs: bugs.slice(0, 200),
  };
  fs.writeFileSync(SUMMARY, JSON.stringify(summary, null, 2));
  fs.writeFileSync(path.join(OUT_DIR, "bugs.json"), JSON.stringify(bugs, null, 1));

  console.log("\n================ SGTX API AUDIT v2 SUMMARY ================");
  console.log(`Routes: ${routes.length}  Probes: ${lines.length}`);
  console.log(`Status histogram: ${JSON.stringify(byStatus)}`);
  console.log(`ANON  pass=${byMode.ANON.pass} fail=${byMode.ANON.fail}`);
  console.log(`AUTHED pass=${byMode.AUTHED.pass} fail=${byMode.AUTHED.fail}`);
  console.log(`Bugs (5xx + transport): ${bugs.length}`);
  if (bugs.length > 0) {
    console.log("\nTop 30 bugs:");
    for (const b of bugs.slice(0, 30)) {
      console.log(`  ✗ ${b.mode} ${b.probeVerb} ${b.urlPath} → ${b.status} (${b.ms}ms) ${b.snippet}`);
    }
  }
  console.log(`\nResults: ${OUT}`);
  console.log(`Summary: ${SUMMARY}`);
  console.log(`Bugs   : ${path.join(OUT_DIR, "bugs.json")}`);
}

main().catch((e) => { console.error("[api-audit-v2] fatal:", e); process.exit(1); });
