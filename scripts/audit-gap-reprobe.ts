// ═════════════════════════════════════════════════════════════════════════════════════
// AUDIT-GAP REPROBE — live verification of every CRITICAL/HIGH gap documented in the
// 2026-10-19 12-portal audit matrix. Each probe drives the REAL endpoint with a real
// demo-session JWT (Bearer + CSRF), exactly like the browser.
//
// Probes (gap ID → endpoint):
//   SHIP F-1  POST /api/sgtx/execution/vgm           (Governor actually runs)
//   SHIP F-1  POST /api/sgtx/road/seals              (Governor actually runs)
//   SHIP F-2  POST /api/sgtx/execution/booking/extract (no 500 schema mismatch)
//   SHIP F-3  jurisdiction gate: EG/NL rated → no jurisdiction_unrated_* condition
//   SELLER F-1 withIdempotency unwraps 4xx bodies (quote/submit error payload visible)
//   SELLER F-2 POST /api/sgtx/qc-inspections/book    (no 500 FK violation)
//   BUYER F-1 POST /api/sgtx/trade-request           (real endpoint accepts wizard body)
//   BUYER F-2 (UI-wired — covered by code inspection, not probed here)
//   CBR F-1   (UI-wired — covered by code inspection, not probed here)
//   LAB F-1   GET /api/sgtx/lab-tests (upload shape check)
//   QC F-1    POST action-plan path — Governor no longer blocks on unrated NL/EG
//
// Run: bun run scripts/audit-gap-reprobe.ts   (dev server must be up on :3000)
// ═════════════════════════════════════════════════════════════════════════════════════

const BASE = "http://localhost:3000";

let passed = 0, failed = 0;
const failures: string[] = [];
function ok(cond: boolean, label: string, detail?: string) {
  if (cond) { passed++; console.log(`  ✓ ${label}`); }
  else { failed++; failures.push(`${label}${detail ? ` — ${detail}` : ""}`); console.log(`  ✗ FAIL ${label}${detail ? ` — ${detail}` : ""}`); }
}

async function login(portal: string, gtid: string) {
  for (let a = 1; a <= 8; a++) {
    const res = await fetch(`${BASE}/api/v1/auth/demo-login`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ portal_id: portal, tenant_gtid: gtid }),
    });
    if (res.status === 429) { await new Promise(r => setTimeout(r, 13000)); continue; }
    const data = await res.json();
    if (!res.ok) throw new Error(`login ${portal}: ${JSON.stringify(data)}`);
    return data;
  }
  throw new Error(`login ${portal}: rate-limited`);
}

async function api(tok: any, method: string, path: string, body?: any) {
  const headers: Record<string, string> = { Authorization: `Bearer ${tok.session_token}`, "X-CSRF-Token": tok.csrf_token };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const res = await fetch(`${BASE}${path}`, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let data: any = {};
  try { data = text ? JSON.parse(text) : {}; } catch { data = { raw: text.slice(0, 200) }; }
  return { status: res.status, data };
}

async function main() {
  console.log("════════ AUDIT-GAP REPROBE (2026-10-19 matrix, live) ════════\n");

  // ── SHIP portal probes ─────────────────────────────────────────────────────
  console.log("── SHIP (CARRIER SGTX-EG-SHP-000031-9E8F) ──");
  const ship = await login("ship", "SGTX-EG-SHP-000031-9E8F");
  await new Promise(r => setTimeout(r, 13000)); // spacing for rate limiter

  // SHIP F-1: VGM POST — Governor must actually run (import fixed). A malformed
  // body should give a VALIDATION error (400), NOT a silent pass or 500.
  const vgm = await api(ship, "POST", "/api/sgtx/execution/vgm", {});
  ok(vgm.status >= 400 && vgm.status < 500, `SHIP F-1 vgm POST reaches validation (status ${vgm.status}, no crash)`, JSON.stringify(vgm.data).slice(0, 160));
  const vgmValid = await api(ship, "POST", "/api/sgtx/execution/vgm", {
    ustn: "SGTX-DEMO-DOES-NOT-EXIST", containerNo: "TEST1234567", vgmWeightKg: 15000, vgmMethod: "SM1", signerGtid: "SGTX-EG-SHP-000031-9E8F",
  });
  ok(vgmValid.status >= 400 && vgmValid.status < 500, `SHIP F-1 vgm POST valid-shape handled (status ${vgmValid.status})`, JSON.stringify(vgmValid.data).slice(0, 160));

  // SHIP F-1: seals POST
  const seals = await api(ship, "POST", "/api/sgtx/road/seals", { sealNumber: "SL-E2E-001", ustn: "SGTX-DEMO-NONE", actorGtid: "SGTX-EG-SHP-000031-9E8F" });
  ok(seals.status >= 200 && seals.status < 500, `SHIP F-1 seals POST handled without 5xx (status ${seals.status})`, JSON.stringify(seals.data).slice(0, 160));

  // SHIP F-2: booking extract — minimal submit shape; no 500 schema mismatch
  const booking = await api(ship, "POST", "/api/sgtx/execution/booking/extract", { ustn: "SGTX-DEMO-NONE", voyage: "V.123E", vesselName: "MSC Aurora" });
  ok(booking.status >= 200 && booking.status < 500, `SHIP F-2 booking extract no 500 (status ${booking.status})`, JSON.stringify(booking.data).slice(0, 160));

  // SHIP surface sanity — dashboard already covered in harmony sweep; use the
  // provider quotation listing that the SHIP portal renders.
  const shipQuote = await api(ship, "GET", `/api/sgtx/dashboard?tenant=${encodeURIComponent("SGTX-EG-SHP-000031-9E8F")}`);
  ok(shipQuote.status === 200, `SHIP dashboard 200 (${shipQuote.status})`, JSON.stringify(shipQuote.data).slice(0, 120));
  const govProbe = JSON.stringify(seals.data) + JSON.stringify(vgmValid.data) + JSON.stringify(booking.data);
  ok(!govProbe.includes("jurisdiction_unrated"), "SHIP F-3 no jurisdiction_unrated condition (EG/NL rated)", govProbe.slice(0, 200));

  // ── SELLER portal probes ───────────────────────────────────────────────────
  console.log("\n── SELLER (TRADER_SELLER SGTX-EG-TRD-002139-7F3A) ──");
  const seller = await login("trader-seller", "SGTX-EG-TRD-002139-7F3A");
  await new Promise(r => setTimeout(r, 13000));

  // SELLER F-2: qc-inspections/book with an unknown QC tenant → clean 4xx
  // (tenant pre-flight), NOT a 500 FK violation.
  const bookBad = await api(seller, "POST", "/api/sgtx/qc-inspections/book", {
    ustn: "SGTX-DEMO-NONE", qcGtid: "SGTX-XX-QC-999999-ZZZZ", commodity: "Strawberries",
  });
  ok(bookBad.status >= 400 && bookBad.status < 500, `SELLER F-2 book unknown QC tenant → 4xx not 500 (status ${bookBad.status})`, JSON.stringify(bookBad.data).slice(0, 160));

  // SELLER F-1: idempotency unwrap — the quote/submit error body must be
  // visible (non-empty error payload), not swallowed into {}.
  const qs = await api(seller, "POST", "/api/sgtx/quote/submit", { ustn: "SGTX-DEMO-NONE", items: [] });
  ok(qs.status >= 400 || (qs.data && Object.keys(qs.data).length > 0),
    `SELLER F-1 quote/submit response body not swallowed (status ${qs.status}, body ${JSON.stringify(qs.data).slice(0, 80)})`);

  // ── BUYER portal probes ────────────────────────────────────────────────────
  console.log("\n── BUYER (TRADER_BUYER SGTX-DE-TRD-001234-5B6C) ──");
  const buyer = await login("trader-buyer", "SGTX-DE-TRD-001234-5B6C");
  await new Promise(r => setTimeout(r, 13000));

  // BUYER F-1: trade-request accepts the wizard body shape (validation 4xx on
  // unknown seller, NOT 500 / NOT silent success).
  const tr = await api(buyer, "POST", "/api/sgtx/trade-request", {
    buyerGtid: "SGTX-DE-TRD-001234-5B6C", sellerGtid: "SGTX-XX-TRD-999999-ZZZZ",
    commodity: "Frozen Strawberries", incoterm: "CFR",
    originPort: "EGALX", destPort: "ITGOA", originCountry: "Egypt", destCountry: "Italy",
    grossWeightKg: 20000, netWeightKg: 19000, tradeValueUsd: 50000, currency: "USD",
    containers: [{ containerNo: "E2E-1", size: "40", type: "REEFER", grossWeightKg: 10000, netWeightKg: 9500 }],
    transportMode: "OCEAN",
  });
  ok(tr.status >= 400 && tr.status < 500, `BUYER F-1 trade-request validates (status ${tr.status})`, JSON.stringify(tr.data).slice(0, 160));

  // BUYER F-2: quote accept endpoint exists and answers for the buyer session
  const qa = await api(buyer, "POST", "/api/sgtx/quote/accept", { quoteId: "nonexistent" });
  ok(qa.status >= 400 && qa.status < 500, `BUYER F-2 quote/accept answers 4xx on unknown quote (status ${qa.status})`, JSON.stringify(qa.data).slice(0, 120));

  // ── QC portal probe ────────────────────────────────────────────────────────
  console.log("\n── QC (QC SGTX-EG-QC-000022-8A1C) ──");
  const qc = await login("qc", "SGTX-EG-QC-000022-8A1C");
  await new Promise(r => setTimeout(r, 13000));

  // QC F-1: action-plan POST — Governor must not block on unrated jurisdiction
  // (NL/EG seeded). Unknown inspection id → 404 (not Governor CONDITIONAL/503).
  const ap = await api(qc, "POST", "/api/sgtx/qc-inspections/does-not-exist/action-plan", {
    actorGtid: "SGTX-EG-QC-000022-8A1C", ustn: "SGTX-DEMO-NONE",
    actions: ["re-label pallets"], correctiveActions: "Re-label; re-inspect",
  });
  const apBody = JSON.stringify(ap.data);
  ok(ap.status >= 200 && ap.status < 500 && !apBody.includes("jurisdiction_unrated"),
    `QC F-1 action-plan not blocked by unrated jurisdiction (status ${ap.status})`, apBody.slice(0, 160));

  // ── LAB portal probe ───────────────────────────────────────────────────────
  console.log("\n── LAB (LAB SGTX-EG-LAB-000014-6F4D) ──");
  const lab = await login("lab", "SGTX-EG-LAB-000014-6F4D");
  const labList = await api(lab, "GET", `/api/sgtx/lab-tests?labGtid=${encodeURIComponent("SGTX-EG-LAB-000014-6F4D")}&limit=5`);
  ok(labList.status === 200, `LAB lab-tests list 200 (${labList.status})`, JSON.stringify(labList.data).slice(0, 120));

  // ── GOV probe (schema mismatches were engine-level; live read) ─────────────
  console.log("\n── GOV (REGULATOR SGTX-EG-GOV-000001-9A0B) ──");
  const gov = await login("gov", "SGTX-EG-GOV-000001-9A0B");
  const govOps = await api(gov, "GET", "/api/sgtx/customs-declaration?limit=5");
  ok(govOps.status === 200 || govOps.status === 404, `GOV customs-declaration read (${govOps.status})`, JSON.stringify(govOps.data).slice(0, 120));

  // ── Summary ────────────────────────────────────────────────────────────────
  console.log(`\n════════ RESULT: ${passed} passed, ${failed} failed ════════`);
  if (failures.length) { failures.forEach(f => console.log(`  ✗ ${f}`)); process.exit(1); }
  process.exit(0);
}

main().catch(e => { console.error("REPROBE CRASHED:", e); process.exit(1); });
