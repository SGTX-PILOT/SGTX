#!/usr/bin/env node
// SGTX — api-audit re-probe pass: re-runs every probe that recorded a transport
// failure (status 0 — server-down contamination) against the live server and
// rewrites those entries in /tmp/api-audit-results.jsonl. Then re-summarizes.
"use strict";
const fs = require("node:fs");
const http = require("node:http");

const OUT = "/tmp/api-audit-results.jsonl";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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

async function main() {
  const lines = fs.readFileSync(OUT, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  // Phase-A anonymous 429s are the rate-limiter working as designed; the authed
  // Phase-B pass already re-covers every GET route. Re-run: true transport
  // failures (0), authed-phase 429s, and every 5xx (post-fix refresh — the
  // intentional fail-closed 503/501s will re-record identically and stay).
  const bad = lines.map((l, i) => ({ i, l })).filter((x) => x.l.status === 0 || x.l.status >= 500 || (x.l.status === 429 && x.l.phase !== "A"));
  console.log(`[reprobe] ${bad.length} contaminated/stale probes (0 / 5xx / authed-429) to re-run`);

  // The sandbox reaps the dev server every few minutes; the watchdog revives
  // it within ~15s. On any transport failure we WAIT FOR REVIVAL and retry.
  const waitForServer = () => new Promise((resolve) => {
    let tries = 0;
    const iv = setInterval(() => {
      const rq = http.request({ host: "127.0.0.1", port: 3000, path: "/api/sgtx/health", method: "GET", timeout: 4000 }, (rs) => {
        rs.resume();
        if (rs.statusCode === 200) { clearInterval(iv); resolve(true); }
        else if (++tries > 30) { clearInterval(iv); resolve(false); }
      });
      rq.on("error", () => { if (++tries > 30) { clearInterval(iv); resolve(false); } });
      rq.on("timeout", () => rq.destroy());
      rq.end();
    }, 3000);
  });

  // Fresh auth token
  const token = await new Promise((resolve, reject) => {
    const req = http.request({ host: "127.0.0.1", port: 3000, path: "/api/v1/auth/demo-login", method: "POST", headers: { "content-type": "application/json" } }, (res) => {
      let d = ""; res.on("data", (c) => (d += c)); res.on("end", () => resolve(JSON.parse(d)));
    });
    req.on("error", reject); req.write(JSON.stringify({ portal_id: "trader-seller" })); req.end();
  });
  const TOK = token.session_token;
  const CSRF = JSON.parse(Buffer.from(TOK.split(".")[1], "base64").toString()).csrf;
  const authHeaders = { authorization: `Bearer ${TOK}`, "x-csrf-token": CSRF, "content-type": "application/json" };

  let fixed = 0;
  for (const { i, l } of bad) {
    const headers = l.phase === "A" ? {} : authHeaders;
    const body = l.method === "POST" ? JSON.stringify({}) : undefined;
    let res = await probe(l.method, l.path, headers, body);
    if (res.status === 0) {
      // Server reaped mid-run — wait for the watchdog revival, then retry.
      await waitForServer();
      res = await probe(l.method, l.path, headers, body);
    }
    if (res.status !== 0 && res.status !== 429) {
      lines[i].status = res.status;
      lines[i].snippet = res.snippet;
      lines[i].reprobed = true;
      fixed++;
    }
    await sleep(120);
  }
  console.log(`[reprobe] re-ran ${bad.length}, resolved ${fixed}`);
  fs.writeFileSync(OUT, lines.map((l) => JSON.stringify(l)).join("\n") + "\n");

  // Final summary
  const byStatus = {};
  for (const r of lines) byStatus[r.status] = (byStatus[r.status] || 0) + 1;
  const bugs = lines.filter((r) => r.status >= 500 || r.status === 0);
  console.log("[reprobe] STATUS HISTOGRAM:", JSON.stringify(byStatus));
  console.log(`[reprobe] 5xx/transport failures remaining: ${bugs.length}`);
  for (const b of bugs.slice(0, 60)) console.log(`  ✗ ${b.phase} ${b.method} ${b.path} → ${b.status} ${b.snippet}`);
  fs.writeFileSync("/tmp/api-audit-bugs.json", JSON.stringify(bugs, null, 1));
}
main().catch((e) => { console.error("[reprobe] fatal:", e); process.exit(1); });
