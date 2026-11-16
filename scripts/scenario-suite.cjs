#!/usr/bin/env node
// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — MULTI-SCENARIO END-TO-END PORTAL WORKFLOW SUITE (session-12, 2026-11-16)
// ═══════════════════════════════════════════════════════════════════════════════
// Purpose (user directive #3): for each trading scenario, drive the REAL
// workflow events across the blueprint phases, then record how EVERY ONE of
// the 12 portals responds — their Smart Inbox, their domain view, and their
// state — proving the portals operate together in harmony per the v19 §25
// Absolute E2E Workflow.
//
// Scenarios (anchored to live demo data — Strawberry Export Co. EG →
// European Importer GmbH DE):
//   S1  Happy-path initiation — buyer submits a fresh trade request (Phase 1)
//   S2  Logistics coordination — Mode B RFQ + LSP/ship response (Phase 2)
//   S3  Financing coordination — financing RFQ + bank/PFI response (Phase 4)
//   S4  Distressed cargo — reefer failure declaration (Phase 7)
//   S5  Dispute lifecycle — evidence + arbitration preparation (Phase 8)
//   S6  Cross-jurisdiction import — Germany ATLAS clearance + jurisdiction
//       pack (Phase 6, the blueprint's worked non-Egyptian example)
//
// Output: /tmp/scenario-results.json + printed per-scenario portal matrix.
// Resilient: every call retries once after waiting for watchdog server
// revival (the sandbox reaps the dev server periodically).
// ═══════════════════════════════════════════════════════════════════════════════
"use strict";
const fs = require("node:fs");
const http = require("node:http");

const PORTALS = [
  "trader-buyer", "trader-seller", "lsp", "ship", "lab", "qc",
  "cbr", "bank", "pfi", "gov", "admin", "marketplace-partner",
];
const PORTAL_LABEL = {
  "trader-buyer": "BUYER (European Importer GmbH)",
  "trader-seller": "SELLER (Strawberry Export Co.)",
  lsp: "LSP (Delta Freight & Forwarding)",
  ship: "SHIP (Maersk Levant Line)",
  lab: "LAB (Cairo Analytical Laboratory)",
  qc: "QC (Nile Quality Inspectors)",
  cbr: "CBR (Pyramid Customs Brokers)",
  bank: "BANK (Commercial International Bank)",
  pfi: "PFI (Sovereign Capital Partners)",
  gov: "GOV (Egyptian Customs Authority)",
  admin: "ADMIN (Platform Admin)",
  "marketplace-partner": "MP (Marketplace Partner)",
};
// Per-portal domain view (the portal's own screen responds with this):
const PORTAL_VIEW = {
  "trader-buyer": "/api/v1/inbox",
  "trader-seller": "/api/v1/inbox",
  lsp: "/api/sgtx/logistics/rfq",
  ship: "/api/sgtx/customs-gateway/adapter-health",
  lab: "/api/sgtx/lab-tests/book",
  qc: "/api/sgtx/engines",
  cbr: "/api/sgtx/customs-gateway/adapters",
  bank: "/api/sgtx/financing/defi-protocols",
  pfi: "/api/sgtx/financing/defi-risk-summary",
  gov: "/api/sgtx/governor/decisions",
  admin: "/api/sgtx/admin/metrics",
  "marketplace-partner": "/api/sgtx/marketplace/analytics",
};

const OUT = "/tmp/scenario-results.json";
const results = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function rawProbe(method, urlPath, headers, body) {
  return new Promise((resolve) => {
    const req = http.request({ host: "127.0.0.1", port: 3000, path: urlPath, method, headers, timeout: 15000 }, (res) => {
      let data = "";
      res.on("data", (c) => (data += c));
      res.on("end", () => resolve({ status: res.statusCode, body: data }));
    });
    req.on("error", () => resolve({ status: 0, body: "" }));
    req.on("timeout", () => { req.destroy(); resolve({ status: 0, body: "" }); });
    if (body) req.write(body);
    req.end();
  });
}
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
async function call(portal, method, urlPath, bodyObj) {
  const auth = AUTH[portal];
  if (!auth) return { status: 401, body: "no-auth" };
  const headers = { authorization: `Bearer ${auth.token}`, "x-csrf-token": auth.csrf, "content-type": "application/json" };
  const body = bodyObj !== undefined ? JSON.stringify(bodyObj) : undefined;
  let res = await rawProbe(method, urlPath, headers, body);
  if (res.status === 0) { await waitForServer(); res = await rawProbe(method, urlPath, headers, body); }
  await sleep(150);
  return res;
}
const digest = (body, keys) => {
  try {
    const j = JSON.parse(body);
    const out = {};
    for (const k of keys) {
      if (j && j[k] !== undefined) {
        const v = j[k];
        out[k] = Array.isArray(v) ? `array(${v.length})` : typeof v === "object" && v ? "{...}" : v;
      }
    }
    return out;
  } catch { return body.slice(0, 80); }
};

const AUTH = {};
async function login(portal) {
  for (let i = 0; i < 4; i++) {
    const res = await rawProbe("POST", "/api/v1/auth/demo-login", { "content-type": "application/json" }, JSON.stringify({ portal_id: portal }));
    if (res.status === 200) {
      try {
        const j = JSON.parse(res.body);
        const token = j.session_token || j.token;
        const csrf = j.csrf_token || JSON.parse(Buffer.from(token.split(".")[1], "base64").toString()).csrf;
        AUTH[portal] = { token, csrf, gtid: j.tenant?.gtid };
        return true;
      } catch {}
    } else if (res.status === 429) {
      // Per-portal demo-login limiter (5/min) — back off and retry.
      await sleep(13000);
      continue;
    }
    await waitForServer(); await sleep(1000);
  }
  return false;
}

function record(scenario, phase, blueprintRef, portal, action, method, path, res, keys) {
  results.push({
    scenario, phase, blueprintRef, portal,
    action, method, path,
    status: res.status,
    response: digest(res.body, keys),
  });
  return res.status;
}

// ── Per-portal response sweep: what does EVERY portal see after the event ──
async function sweepPortals(scenario, phase, blueprintRef) {
  for (const portal of PORTALS) {
    // 1. Smart Inbox — the cross-portal event spine notification view
    const inbox = await call(portal, "GET", "/api/v1/inbox?limit=3");
    record(scenario, phase, blueprintRef + " (inbox view)", portal, "Smart Inbox response (top items)", "GET", "/api/v1/inbox?limit=3", inbox, ["items", "count", "total", "error"]);
    // 2. The portal's own domain screen
    const view = PORTAL_VIEW[portal];
    const v = await call(portal, "GET", view);
    record(scenario, phase, blueprintRef + " (domain view)", portal, "Domain screen response", "GET", view, v, ["items", "count", "data", "metrics", "decisions", "adapters", "protocols", "rfqs", "analytics", "error"]);
  }
}

async function main() {
  console.log("╔══ SGTX SCENARIO SUITE — 12 portals × 6 scenarios ══╗");
  // Login all 12 portals
  for (const p of PORTALS) {
    const ok = await login(p);
    console.log(`  login ${p.padEnd(20)} ${ok ? "✓ " + (AUTH[p] ? AUTH[p].gtid : "") : "✗ FAILED"}`);
  }

  const BUYER = "SGTX-DE-TRD-001234-5B6C";
  const SELLER = "SGTX-EG-TRD-002139-7F3A";

  // ═══ S1 — HAPPY-PATH INITIATION (Phase 1) ═══
  console.log("\n═══ S1 — Happy-path initiation: buyer submits fresh trade request (Phase 1.10) ═══");
  const tr = await call("trader-buyer", "POST", "/api/sgtx/trade-request", {
    buyerGtid: BUYER, sellerGtid: SELLER,
    commodity: "Fresh Strawberries Grade A", commodityHs: "0810.10",
    incoterm: "CIF", originPort: "EGALX", destPort: "DEHAM",
    originCountry: "EG", destCountry: "DE",
    grossWeightKg: 24000, netWeightKg: 21800,
    tradeValueUsd: 96500, currency: "USD", coldChain: true,
    transportMode: "OCEAN", equipmentType: "CONTAINER_40REF", equipmentCount: 2,
    containers: [{ type: "CONTAINER_40REF", count: 2, sealRequired: true }],
    paymentTerms: "LC_AT_SIGHT",
  });
  record("S1", "Phase 1", "1.10 buyer trade request → PENDING_SELLER_RESPONSE", "trader-buyer", "Submit trade request", "POST", "/api/sgtx/trade-request", tr, ["ok", "trade", "ustn", "id", "error", "message", "code"]);
  let s1ustn = null;
  try { s1ustn = JSON.parse(tr.body).trade?.ustn || JSON.parse(tr.body).ustn || null; } catch {}
  await sweepPortals("S1", "Phase 1", "1.10 event fanned out to all portals");

  // Seller feasibility + quote precondition (Phase 2.1)
  const feas = await call("trader-seller", "POST", "/api/sgtx/seller/feasibility", {
    tradeRequestId: "cmw154d28001at1pgz38xxkzp",
    commodity: "Fresh Strawberries Grade A", hsCode: "0810.10",
    originCountry: "EG", destCountry: "DE", quantityKg: 21800, tradeValueUsd: 96500,
  });
  record("S1", "Phase 2", "2.1 seller 12-dimension feasibility", "trader-seller", "Seller feasibility screen", "POST", "/api/sgtx/seller/feasibility", feas, ["ok", "dimensions", "feasibility", "error"]);

  // ═══ S2 — LOGISTICS COORDINATION (Phase 2.10 Mode B RFQ) ═══
  console.log("\n═══ S2 — Logistics coordination: Mode B RFQ (Phase 2.10) ═══");
  const rfq = await call("trader-seller", "POST", "/api/sgtx/logistics/rfq", {
    ustn: s1ustn || "SGTX-PEND-1793738849436-LVLANK",
    tradeId: "cmw15sq7l000989pgvuae2j74",
    distributionMode: "ANONYMOUS_BROADCAST",
    categories: ["OCEAN", "ROAD", "INSPECTION"],
    recipients: [AUTH.lsp.gtid, AUTH.ship.gtid],
    pickupAddress: "Damietta Cold Store, Damietta, EG",
    pickupLat: 31.4167, pickupLng: 31.8133,
    deadlineHours: 48,
  });
  record("S2", "Phase 2", "2.10 Mode B RFQ header (anonymous broadcast)", "trader-seller", "Open logistics RFQ", "POST", "/api/sgtx/logistics/rfq", rfq, ["ok", "rfq", "rfqHeaderId", "id", "error", "code"]);
  // LSP views open RFQs (their screen response)
  const lspRfqs = await call("lsp", "GET", "/api/sgtx/logistics/rfq?status=OPEN");
  record("S2", "Phase 2", "2.10 LSP sees the broadcast RFQ", "lsp", "LSP RFQ board", "GET", "/api/sgtx/logistics/rfq?status=OPEN", lspRfqs, ["items", "rfqs", "count", "error"]);
  // Manual cost entry (Phase 2.12 — Mode A separation)
  const mc = await call("trader-seller", "POST", "/api/sgtx/logistics/manual-cost", {
    ustn: s1ustn || "SGTX-PEND-1793738849436-LVLANK",
    tradeId: "cmw15sq7l000989pgvuae2j74",
    serviceType: "TRUCKING",
    description: "Damietta→Alexandria reefer truck",
    amount: 1400,
    currency: "USD",
  });
  record("S2", "Phase 2", "2.12 Mode A manual cost entry", "trader-seller", "Record manual logistics cost", "POST", "/api/sgtx/logistics/manual-cost", mc, ["ok", "entry", "id", "error"]);
  await sweepPortals("S2", "Phase 2", "2.10 RFQ event fanned out");

  // ═══ S3 — FINANCING COORDINATION (Phase 4) ═══
  console.log("\n═══ S3 — Financing coordination (Phase 4) ═══");
  const fin = await call("trader-seller", "POST", "/api/sgtx/financing/request", {
    borrowerGtid: SELLER,
    tradeId: "cmw15sq7l000989pgvuae2j74",
    amountUsd: 96500,
    financingType: "LC",
    tenorDays: 90,
    preferredCurrency: "USD",
    traderMode: "SELL",
  });
  record("S3", "Phase 4", "4.x financing request (G4U1 gate: LOCKED required — honest denial on non-locked trade)", "trader-seller", "Open financing request", "POST", "/api/sgtx/financing/request", fin, ["ok", "request", "rfq", "id", "error", "code", "reason"]);
  await sweepPortals("S3", "Phase 4", "4.x financing event fanned out");
  const bankView = await call("bank", "GET", "/api/sgtx/financing/rfqs?financierGtid=" + (AUTH.bank.gtid || "SGTX-EG-BNK-000007-1F8D"));
  record("S3", "Phase 4", "4.x BANK sees financing RFQs", "bank", "Bank financing desk", "GET", "/api/sgtx/financing/rfqs?financierGtid=" + (AUTH.bank.gtid || "SGTX-EG-BNK-000007-1F8D"), bankView, ["items", "rfqs", "count", "error"]);
  const pfiView = await call("pfi", "GET", "/api/sgtx/financing/rfqs?financierGtid=" + (AUTH.pfi.gtid || "SGTX-EG-PFI-000011-3C2E"));
  record("S3", "Phase 4", "4.x PFI sees financing RFQs", "pfi", "PFI financing desk", "GET", "/api/sgtx/financing/rfqs?financierGtid=" + (AUTH.pfi.gtid || "SGTX-EG-PFI-000011-3C2E"), pfiView, ["items", "rfqs", "count", "error"]);

  // ═══ S4 — DISTRESSED CARGO (Phase 7) ═══
  console.log("\n═══ S4 — Distressed cargo: reefer failure mid-voyage (Phase 7) ═══");
  const dist = await call("trader-seller", "POST", "/api/sgtx/distressed/declare", {
    tradeId: "cmw15sq7l000989pgvuae2j74",
    ustn: s1ustn || "SGTX-PEND-1793738849436-LVLANK",
    sellerGtid: SELLER,
    commodity: "Fresh Strawberries Grade A",
    quantityKg: 21800,
    conditionScore: 42,
    originalValueUsd: 96500,
    location: "Mediterranean, 34.5N 28.2E (reefer failure)",
    incidentCategory: "REEFER_FAILURE",
  });
  record("S4", "Phase 7", "7.x distressed declaration → triage", "trader-seller", "Declare distressed cargo", "POST", "/api/sgtx/distressed/declare", dist, ["ok", "listing", "id", "error", "code"]);
  await sweepPortals("S4", "Phase 7", "7.x distress event fanned out to all portals");
  const listings = await call("trader-buyer", "GET", "/api/sgtx/distressed/listings");
  record("S4", "Phase 7", "7.x BUYER checks distressed market", "trader-buyer", "Distressed listings board", "GET", "/api/sgtx/distressed/listings", listings, ["items", "listings", "count", "error"]);

  // ═══ S5 — DISPUTE LIFECYCLE (Phase 8) ═══
  console.log("\n═══ S5 — Dispute lifecycle (Phase 8) ═══");
  const disp = await call("trader-buyer", "POST", "/api/sgtx/disputes/file", {
    ustn: s1ustn || "SGTX-PEND-1793738849436-LVLANK",
    filedByGtid: BUYER,
    category: "QUALITY",
    title: "Reefer failure — quality degradation claim",
    description: "Container temperature excursion mid-voyage; cargo condition score 42/100.",
    claimedAmountUsd: 38500,
  });
  record("S5", "Phase 8", "8.x dispute filed", "trader-buyer", "File dispute", "POST", "/api/sgtx/disputes/file", disp, ["ok", "disputeId", "dispute", "id", "error", "reason", "code"]);
  let disputeId = null;
  try { disputeId = JSON.parse(disp.body).disputeId || JSON.parse(disp.body).dispute?.id || null; } catch {}
  if (disputeId) {
    const ev = await call("trader-buyer", "POST", "/api/sgtx/disputes/evidence", { disputeId });
    record("S5", "Phase 8", "8.x evidence compilation", "trader-buyer", "Compile evidence package", "POST", "/api/sgtx/disputes/evidence", ev, ["ok", "evidence", "id", "error"]);
    const arb = await call("trader-buyer", "POST", "/api/sgtx/disputes/arbitration", { disputeId, arbitrationBody: "ICC", claimLanguage: "English" });
    record("S5", "Phase 8", "8.x arbitration case prepared", "trader-buyer", "Prepare arbitration case", "POST", "/api/sgtx/disputes/arbitration", arb, ["ok", "caseId", "case", "error", "reason"]);
  }

  // ═══ S6 — CROSS-JURISDICTION IMPORT (Phase 6 — Germany ATLAS) ═══
  console.log("\n═══ S6 — Cross-jurisdiction import: Germany ATLAS clearance (Phase 6) ═══");
  const de = await call("cbr", "POST", "/api/sgtx/customs-gateway/declaration", {
    ustn: s1ustn || "SGTX-PEND-1793738849436-LVLANK",
    jurisdiction: "DE",
    brokerGtid: "SGTX-EG-CBR-000009-5E7B",
  });
  record("S6", "Phase 6", "6.x DE-ATLAS-IMPORT adapter (worked example)", "cbr", "Submit German import declaration", "POST", "/api/sgtx/customs-gateway/declaration", de, ["ok", "declaration", "mrn", "id", "error", "adapter", "mode"]);
  const eg = await call("cbr", "POST", "/api/sgtx/customs-gateway/declaration", {
    ustn: s1ustn || "SGTX-PEND-1793738849436-LVLANK",
    jurisdiction: "EG",
    brokerGtid: "SGTX-EG-CBR-000009-5E7B",
  });
  record("S6", "Phase 6", "6.x EG-NAFEZA adapter (fail-closed PoC by design)", "cbr", "Submit Egyptian export declaration", "POST", "/api/sgtx/customs-gateway/declaration", eg, ["ok", "error", "declaration", "mode"]);
  await sweepPortals("S6", "Phase 6", "6.x customs event fanned out");
  const jp = await call("gov", "GET", "/api/sgtx/jurisdiction/list");
  record("S6", "Phase 6", "6.x jurisdiction fabric served to GOV", "gov", "Jurisdiction pack list", "GET", "/api/sgtx/jurisdiction/list", jp, ["jurisdictions", "items", "count", "error"]);
  const corr = await call("gov", "GET", "/api/sgtx/corridor/list");
  record("S6", "Phase 6", "6.x corridor registry (EG↔IT/KSA/UAE lanes)", "gov", "Trade corridor registry", "GET", "/api/sgtx/corridor/list", corr, ["corridors", "items", "count", "error"]);

  // ── Write results ──
  fs.writeFileSync(OUT, JSON.stringify(results, null, 1));
  console.log("\n╔══ SCENARIO MATRIX SUMMARY ══╗");
  const byScenario = {};
  for (const r of results) {
    byScenario[r.scenario] = byScenario[r.scenario] || { total: 0, ok: 0, client: 0, bad: 0 };
    byScenario[r.scenario].total++;
    if (r.status >= 200 && r.status < 300) byScenario[r.scenario].ok++;
    else if (r.status >= 400 && r.status < 500) byScenario[r.scenario].client++;
    else byScenario[r.scenario].bad++;
  }
  for (const [s, c] of Object.entries(byScenario)) {
    console.log(`  ${s}: ${c.total} portal-responses — 2xx:${c.ok} 4xx:${c.client} 5xx/0:${c.bad}`);
  }
  const bad = results.filter((r) => r.status >= 500 || r.status === 0);
  if (bad.length) {
    console.log("  failures:");
    bad.forEach((b) => console.log(`    ✗ ${b.scenario} ${b.portal} ${b.method} ${b.path} → ${b.status}`));
  }
}
main().catch((e) => { console.error("fatal:", e); process.exit(1); });
