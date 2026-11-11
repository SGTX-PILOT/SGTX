#!/usr/bin/env node
// SGTX — Full E2E API audit (v19 §18 authority) — resumable/checkpointed 2026-11-11
// Sandbox reaps background processes between tool calls, so this runner appends
// one JSONL line per probe + a state file; re-invoking resumes where it stopped.
// Usage: node scripts/api-audit.cjs [--max-seconds N] (default 240)
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");

const ROOT = path.resolve(__dirname, "..");
const API_DIR = path.join(ROOT, "src", "app", "api");
const STATE = "/tmp/api-audit-state.json";
const OUT = "/tmp/api-audit-results.jsonl";
const DELAY_MS = 340;

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name === "route.ts") out.push(p);
  }
  return out;
}
function routeInfo(file) {
  const rel = file.split(path.sep).join("/").replace(/.*src\/app\/api/, "");
  const segs = rel.split("/").filter(Boolean);
  segs.pop();
  const urlPath = "/api/" + segs.map((s) => (s.startsWith("[") ? ":" + s.replace(/[\[\]]/g, "") : s)).join("/");
  const src = fs.readFileSync(file, "utf8");
  const verbs = ["GET", "POST", "PUT", "PATCH", "DELETE"].filter((v) => new RegExp(`export\\s+(async\\s+)?function\\s+${v}\\b`).test(src));
  return { urlPath, verbs, file: file.replace(ROOT + "/", "") };
}
function probe(method, urlPath, headers, body) {
  return new Promise((resolve) => {
    const req = http.request({ host: "127.0.0.1", port: 3000, path: urlPath, method, headers, timeout: 20000 }, (res) => {
      let data = "";
      res.on("data", (c) => (data += c));
      res.on("end", () => {
        let snippet = "";
        try { const j = JSON.parse(data); snippet = String(j.error || j.status || j.message || "").slice(0, 100); } catch { snippet = data.slice(0, 100); }
        resolve({ status: res.statusCode, snippet });
      });
    });
    req.on("error", (e) => resolve({ status: 0, snippet: String(e.message).slice(0, 100) }));
    req.on("timeout", () => { req.destroy(); resolve({ status: 0, snippet: "TIMEOUT" }); });
    if (body) req.write(body);
    req.end();
  });
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const maxSeconds = Number(process.argv.includes("--max-seconds") ? process.argv[process.argv.indexOf("--max-seconds") + 1] : 240);
  const deadline = Date.now() + maxSeconds * 1000;
  const routes = walk(API_DIR).map(routeInfo);
  const state = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, "utf8")) : { phase: "A", idx: 0, cIdx: 0, startedAt: new Date().toISOString() };

  // Token (mint fresh each run — cheap)
  const token = await new Promise((resolve, reject) => {
    const req = http.request({ host: "127.0.0.1", port: 3000, path: "/api/v1/auth/demo-login", method: "POST", headers: { "content-type": "application/json" } }, (res) => {
      let d = ""; res.on("data", (c) => (d += c)); res.on("end", () => resolve(JSON.parse(d)));
    });
    req.on("error", reject); req.write(JSON.stringify({ portal_id: "trader-seller" })); req.end();
  });
  const TOK = token.session_token;
  const CSRF = JSON.parse(Buffer.from(TOK.split(".")[1], "base64").toString()).csrf;
  const authHeaders = { authorization: `Bearer ${TOK}`, "x-csrf-token": CSRF, "content-type": "application/json" };
  const PP = ":AUDIT-PROBE";
  const sub = (p) => p.replace(/:([a-zA-Z0-9_]+)/g, PP);

  const append = (o) => fs.appendFileSync(OUT, JSON.stringify(o) + "\n");
  const getRoutes = routes.filter((r) => r.verbs.includes("GET"));
  const mapped = JSON.parse(fs.readFileSync("/tmp/v19-mapped-paths.json", "utf8"));

  // Phase A — anonymous GET on all routes
  if (state.phase === "A") {
    for (; state.idx < routes.length; state.idx++) {
      if (Date.now() > deadline) { fs.writeFileSync(STATE, JSON.stringify(state)); console.log(`[api-audit] A checkpoint at ${state.idx}/${routes.length} (deadline)`); return; }
      const r = routes[state.idx];
      const res = await probe("GET", sub(r.urlPath), {});
      append({ phase: "A", method: "GET", path: r.urlPath, verbs: r.verbs, file: r.file, ...res });
    }
    state.phase = "B"; state.idx = 0;
    fs.writeFileSync(STATE, JSON.stringify(state));
    console.log(`[api-audit] Phase A complete (${routes.length} routes)`);
  }
  // Phase B — authenticated GET on GET routes (throttled)
  if (state.phase === "B") {
    for (; state.idx < getRoutes.length; state.idx++) {
      if (Date.now() > deadline) { fs.writeFileSync(STATE, JSON.stringify(state)); console.log(`[api-audit] B checkpoint at ${state.idx}/${getRoutes.length} (deadline)`); return; }
      const r = getRoutes[state.idx];
      const res = await probe("GET", sub(r.urlPath), authHeaders);
      append({ phase: "B", method: "GET", path: r.urlPath, verbs: r.verbs, file: r.file, ...res });
      await sleep(DELAY_MS);
    }
    state.phase = "C"; state.idx = 0;
    fs.writeFileSync(STATE, JSON.stringify(state));
    console.log(`[api-audit] Phase B complete (${getRoutes.length} GET routes)`);
  }
  // Phase C — authenticated POST {} on the v19-mapped surface
  if (state.phase === "C") {
    for (; state.idx < mapped.length; state.idx++) {
      if (Date.now() > deadline) { fs.writeFileSync(STATE, JSON.stringify(state)); console.log(`[api-audit] C checkpoint at ${state.idx}/${mapped.length} (deadline)`); return; }
      const p = mapped[state.idx];
      const res = await probe("POST", p, authHeaders, JSON.stringify({}));
      append({ phase: "C", method: "POST", path: p, verbs: [], file: null, ...res });
      await sleep(DELAY_MS);
    }
    state.phase = "DONE";
    fs.writeFileSync(STATE, JSON.stringify(state));
    console.log(`[api-audit] Phase C complete (${mapped.length} POST probes)`);
    // Final summary
    const lines = fs.readFileSync(OUT, "utf8").trim().split("\n").map((l) => JSON.parse(l));
    const byStatus = {};
    for (const r of lines) byStatus[r.status] = (byStatus[r.status] || 0) + 1;
    const bugs = lines.filter((r) => r.status >= 500 || r.status === 0);
    console.log("[api-audit] STATUS HISTOGRAM:", JSON.stringify(byStatus));
    console.log(`[api-audit] 5xx/transport failures: ${bugs.length}`);
    for (const b of bugs.slice(0, 50)) console.log(`  ✗ ${b.phase} ${b.method} ${b.path} → ${b.status} ${b.snippet}`);
    fs.writeFileSync("/tmp/api-audit-bugs.json", JSON.stringify(bugs, null, 1));
  }
  if (state.phase === "DONE") console.log("[api-audit] already DONE — see /tmp/api-audit-results.jsonl");
}
main().catch((e) => { console.error("[api-audit] fatal:", e); process.exit(1); });
