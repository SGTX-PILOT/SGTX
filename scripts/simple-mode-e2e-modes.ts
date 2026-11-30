// ═════════════════════════════════════════════════════════════════════════════════════
// SIMPLE MODE — ALL-SHIPPING-MODES E2E TEST SUITE
// ═════════════════════════════════════════════════════════════════════════════════════
//
// Verifies the full 10-step manual-execution workflow across EVERY shipping
// mode captured by the trade wizard (OCEAN, AIR, RAIL, TRUCK, RORO,
// MULTIMODAL) plus taxonomy spellings, driving the real HTTP API of the
// dev server (port 3000) exactly like the browser does:
//
//   • All 10 steps in order, with the correct responsible party each time
//     (exporter → broker/LSP → trucking/LSP → logistics → broker/LSP →
//      trucking/LSP → importer → platform cascade).
//   • Mode-aware MAIN_CARRIAGE: B/L (ocean/RoRo), AWB (air), CMR (road),
//     rail consignment note (rail), any-one-of (multimodal).
//   • Fallback chains: RORO runs WITHOUT a broker (LSP does customs);
//     OCEAN runs with an explicit trucking assignment; every other mode
//     relies on the trucking→LSP fallback.
//   • Negative gates: out-of-order, wrong party, non-party, wrong doc type,
//     partial uploads, booking-confirmation-does-not-satisfy-multimodal.
//   • Trade sync: phase/status advance to 8/SETTLED; workflow COMPLETED.
//   • Notifications: hand-off items created for the acting parties and
//     auto-dismissed as steps complete.
//
// Run: bun run scripts/simple-mode-e2e-modes.ts   (dev server must be up)
// ═════════════════════════════════════════════════════════════════════════════════════

import { db } from "@/lib/db";

const BASE = "http://localhost:3000";

// ── Demo parties (seeded demo tenants — see demo-login route) ───────────────────────
const EXPORTER = { portal: "trader-seller", gtid: "SGTX-EG-TRD-002139-7F3A" }; // Strawberry Export Co.
const IMPORTER = { portal: "trader-buyer", gtid: "SGTX-DE-TRD-001234-5B6C" }; // European Importer GmbH
const BROKER = { portal: "cbr", gtid: "SGTX-EG-CBR-000009-5E7B" }; // Pyramid Customs Brokers
const LSP = { portal: "lsp", gtid: "SGTX-EG-LSP-000120-4C7D" }; // Delta Freight & Forwarding
const OUTSIDER = { portal: "gov", gtid: "SGTX-EG-GOV-000001-9A0B" }; // Egyptian Customs Authority

interface Session { portal: string; gtid: string; token: string; csrf: string }

// ── Tiny test harness ───────────────────────────────────────────────────────────────
let passed = 0;
let failed = 0;
const failures: string[] = [];
function ok(cond: boolean, label: string, detail?: string) {
  if (cond) { passed++; console.log(`    ✓ ${label}`); }
  else { failed++; failures.push(`${label}${detail ? ` — ${detail}` : ""}`); console.log(`    ✗ ${label}${detail ? ` — ${detail}` : ""}`); }
}
function section(name: string) { console.log(`\n  ── ${name} ${"─".repeat(Math.max(1, 64 - name.length))}`); }

// ── HTTP helpers (auth like the browser: Bearer + CSRF) ─────────────────────────────
async function api(session: Session, method: string, path: string, body?: any, isForm = false) {
  const headers: Record<string, string> = { Authorization: `Bearer ${session.token}` };
  if (method !== "GET") headers["X-CSRF-Token"] = session.csrf;
  let payload: any;
  if (body !== undefined) {
    if (isForm) {
      // caller passes a FormData
      payload = body;
    } else {
      headers["Content-Type"] = "application/json";
      payload = JSON.stringify(body);
    }
  }
  const res = await fetch(`${BASE}${path}`, { method, headers, body: payload });
  const text = await res.text();
  let data: any = {};
  try { data = text ? JSON.parse(text) : {}; } catch { data = { raw: text }; }
  return { status: res.status, data };
}

async function demoLogin(portal: string, gtid: string): Promise<Session> {
  const res = await fetch(`${BASE}/api/v1/auth/demo-login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ portal_id: portal, tenant_gtid: gtid }),
  });
  const data = await res.json();
  if (!res.ok || !data.session_token) throw new Error(`demo-login failed for ${portal}: ${JSON.stringify(data)}`);
  const s: Session = { portal, gtid, token: data.session_token, csrf: data.csrf_token };
  ok(data.tenant?.gtid === gtid, `demo-login as ${portal} (${gtid})`, JSON.stringify(data.tenant));
  return s;
}

async function upload(session: Session, ustn: string, stepKey: string, docType: string, documentNumber: string, fileBytes?: Uint8Array, fileName?: string) {
  const form = new FormData();
  form.set("stepKey", stepKey);
  form.set("docType", docType);
  form.set("documentNumber", documentNumber);
  if (fileBytes && fileName) form.set("file", new Blob([fileBytes as unknown as BlobPart], { type: "application/pdf" }), fileName);
  return api(session, "POST", `/api/sgtx/simple-mode/${encodeURIComponent(ustn)}/upload`, form, true);
}

async function confirm(session: Session, ustn: string, stepKey: string, reference: string) {
  return api(session, "POST", `/api/sgtx/simple-mode/${encodeURIComponent(ustn)}/confirm`, { stepKey, reference, note: `E2E ${stepKey}` });
}

async function state(session: Session, ustn: string) {
  return api(session, "GET", `/api/sgtx/simple-mode/${encodeURIComponent(ustn)}`);
}

// ── Trade factory (direct DB seed, like scripts/seed.ts) ─────────────────────────────
interface ModeScenario {
  mode: string;                 // transportMode stored on the trade
  commodity: string;
  incoterm: string;
  origin: string; dest: string;
  mainCarriageDoc: string;      // the doc that MUST satisfy step 6
  assignBroker: boolean;
  assignTrucking: boolean;
  outsiderGtid?: string;
}

const SCENARIOS: ModeScenario[] = [
  { mode: "OCEAN", commodity: "Frozen Strawberries IQF", incoterm: "CIF", origin: "EGALX", dest: "DEHAM", mainCarriageDoc: "BILL_LADING", assignBroker: true, assignTrucking: true },
  { mode: "AIR", commodity: "Fresh Mangoes (Eissa), air pallets", incoterm: "CIP", origin: "HECA", dest: "EDDF", mainCarriageDoc: "AWB_AIR_WAYBILL", assignBroker: true, assignTrucking: false },
  { mode: "TRUCK", commodity: "Ceramic Tiles, road trailer", incoterm: "DAP", origin: "EGCAI", dest: "DEHAM", mainCarriageDoc: "CMR_ROAD_NOTE", assignBroker: true, assignTrucking: false },
  { mode: "RAIL", commodity: "Cotton Fibre Bales, box wagons", incoterm: "DAP", origin: "EGALX", dest: "HUAPT", mainCarriageDoc: "RAIL_CONSIGNMENT_NOTE", assignBroker: true, assignTrucking: false },
  { mode: "RORO", commodity: "Refrigerated Trailers (Ro-Ro)", incoterm: "CIF", origin: "EGPSD", dest: "ITGOA", mainCarriageDoc: "BILL_LADING", assignBroker: false, assignTrucking: false }, // no broker → LSP fallback
  { mode: "MULTIMODAL", commodity: "Solar Panels, road+ocean through B/L", incoterm: "DAP", origin: "EGALX", dest: "NLRTM", mainCarriageDoc: "CMR_ROAD_NOTE", assignBroker: true, assignTrucking: false }, // union slot satisfied by any one
];

function ustnFor(mode: string): string {
  const ts = new Date().toISOString().replace(/[-:TZ.]/g, "").slice(0, 14);
  const rand = Math.random().toString(36).slice(2, 10).toUpperCase();
  return `SGTX-E2E${mode.slice(0, 3)}-${ts.slice(8)}${ts.slice(0, 8)}-${rand}`.slice(0, 64);
}

async function createTrade(sc: ModeScenario): Promise<string> {
  const ustn = ustnFor(sc.mode);
  await db.trade.create({
    data: {
      ustn,
      buyerGtid: IMPORTER.gtid,
      sellerGtid: EXPORTER.gtid,
      commodity: sc.commodity,
      incoterm: sc.incoterm,
      grossWeightKg: 20000,
      netWeightKg: 19000,
      tradeValueUsd: 120000,
      currency: "USD",
      originPort: sc.origin,
      destPort: sc.dest,
      originCountry: "EG",
      destCountry: "DE",
      transportMode: sc.mode,
      phase: 3,
      status: "CONTRACT_SIGNED",
      healthScore: 90,
    } as any,
  });
  return ustn;
}

async function cleanupTrade(ustn: string) {
  const trade = await db.trade.findUnique({ where: { ustn }, select: { id: true } });
  if (!trade) return;
  await db.inboxItem.deleteMany({ where: { tradeId: trade.id } }).catch(() => undefined);
  await db.activity.deleteMany({ where: { tradeId: trade.id } }).catch(() => undefined);
  await db.document.deleteMany({ where: { tradeId: trade.id } }).catch(() => undefined);
  await db.simpleWorkflow.deleteMany({ where: { tradeId: trade.id } }).catch(() => undefined); // cascades steps+events
  await db.trade.delete({ where: { id: trade.id } }).catch(() => undefined);
}

// ── One full workflow walk for a mode scenario ──────────────────────────────────────
async function runModeScenario(
  sc: ModeScenario,
  sessions: { exporter: Session; importer: Session; broker: Session; lsp: Session; outsider: Session },
  opts: { negativeTests: boolean },
): Promise<void> {
  console.log(`\n════════ MODE ${sc.mode} ${"═".repeat(Math.max(1, 50 - sc.mode.length))}`);
  const ustn = await createTrade(sc);
  let stepNo = 1;

  // 1 ── Start (exporter is a trade party; also verify importer can read)
  section(`[${sc.mode}] start workflow`);
  const outsiderStart = await api(sessions.outsider, "POST", `/api/sgtx/simple-mode/${encodeURIComponent(ustn)}/start`, {});
  ok(outsiderStart.status === 403, `step ${stepNo}: non-party cannot start (${outsiderStart.status})`, JSON.stringify(outsiderStart.data));
  const startRes = await api(sessions.exporter, "POST", `/api/sgtx/simple-mode/${encodeURIComponent(ustn)}/start`, {});
  ok(startRes.status === 200 && startRes.data.ok === true && startRes.data.state?.workflow?.status === "ACTIVE", `step ${stepNo}: WORKFLOW_STARTED by exporter`, JSON.stringify(startRes.data).slice(0, 200));

  // 2 ── Assign parties (seller action)
  section(`[${sc.mode}] party assignment`);
  if (sc.assignBroker) {
    const r = await api(sessions.exporter, "POST", `/api/sgtx/simple-mode/${encodeURIComponent(ustn)}/assign`, { field: "brokerGtid", gtid: BROKER.gtid });
    ok(r.status === 200, `broker assigned (${BROKER.gtid})`, JSON.stringify(r.data));
  }
  const rLsp = await api(sessions.exporter, "POST", `/api/sgtx/simple-mode/${encodeURIComponent(ustn)}/assign`, { field: "logisticsGtid", gtid: LSP.gtid });
  ok(rLsp.status === 200, `logistics assigned (${LSP.gtid})`, JSON.stringify(rLsp.data));
  if (sc.assignTrucking) {
    const r = await api(sessions.exporter, "POST", `/api/sgtx/simple-mode/${encodeURIComponent(ustn)}/assign`, { field: "truckingGtid", gtid: LSP.gtid });
    ok(r.status === 200, `trucking assigned explicitly (${LSP.gtid})`, JSON.stringify(r.data));
  }

  const brokerSession = sc.assignBroker ? sessions.broker : sessions.lsp; // fallback: LSP does customs
  const truckingSession = sc.assignTrucking ? sessions.lsp : sessions.lsp; // trucking → LSP fallback either way here

  // Negative gates (once, on the OCEAN scenario)
  if (opts.negativeTests) {
    section(`[${sc.mode}] negative gates`);
    const s2 = await state(sessions.exporter, ustn);
    const cur = s2.data.workflow?.currentStepSeq;
    ok(cur === 2, `gating: current step is 2 (EXPORT_INVOICE)`, `got ${cur}`);

    // out-of-order: upload to step 6 while current is 2
    const ooo = await upload(sessions.lsp, ustn, "MAIN_CARRIAGE", sc.mainCarriageDoc, "OOO-1");
    ok(ooo.status === 409 && ooo.data.error === "STEP_NOT_CURRENT", `out-of-order upload rejected (409 STEP_NOT_CURRENT)`, JSON.stringify(ooo.data));

    // wrong party: importer tries the exporter's step
    const wrong = await upload(sessions.importer, ustn, "EXPORT_INVOICE", "COMMERCIAL_INVOICE", "WRONG-1");
    ok(wrong.status === 403 && wrong.data.error === "NOT_RESPONSIBLE", `wrong-party upload rejected (403 NOT_RESPONSIBLE)`, JSON.stringify(wrong.data));

    // non-party outsider
    const out = await upload(sessions.outsider, ustn, "EXPORT_INVOICE", "COMMERCIAL_INVOICE", "OUT-1");
    ok(out.status === 403, `non-party upload rejected (403)`, JSON.stringify(out.data));

    // wrong doc type for the step
    const wdt = await upload(sessions.exporter, ustn, "EXPORT_INVOICE", "PAYMENT_PROOF", "WDT-1");
    ok(wdt.status === 400 && wdt.data.error === "DOC_TYPE_NOT_ACCEPTED", `wrong doc type rejected (400 DOC_TYPE_NOT_ACCEPTED)`, JSON.stringify(wdt.data));

    // partial upload does not complete the step
    await upload(sessions.exporter, ustn, "EXPORT_INVOICE", "COMMERCIAL_INVOICE", "PARTIAL-1");
    const partial = await state(sessions.exporter, ustn);
    ok(partial.data.workflow?.currentStepSeq === 2, `partial upload keeps step 2 open`, `seq=${partial.data.workflow?.currentStepSeq}`);

    // confirm on a doc-required step is rejected
    const conf = await confirm(sessions.exporter, ustn, "EXPORT_INVOICE", "nope");
    ok(conf.status === 400 && conf.data.error === "STEP_NOT_CONFIRMABLE", `confirm on upload-step rejected (400 STEP_NOT_CONFIRMABLE)`, JSON.stringify(conf.data));
  }

  // 2 ── EXPORT_INVOICE: exporter uploads invoice (+ packing list)
  section(`[${sc.mode}] step 2 EXPORT_INVOICE (exporter)`);
  if (!opts.negativeTests) {
    await upload(sessions.exporter, ustn, "EXPORT_INVOICE", "COMMERCIAL_INVOICE", `INV-${sc.mode}-001`);
  }
  await upload(sessions.exporter, ustn, "EXPORT_INVOICE", "PACKING_LIST", `PL-${sc.mode}-001`);
  await upload(sessions.exporter, ustn, "EXPORT_INVOICE", "CERTIFICATE_ORIGIN", `CO-${sc.mode}-001`); // optional
  let st = await state(sessions.exporter, ustn);
  ok(st.data.workflow?.currentStepSeq === 3, `step 2 complete → advanced to 3`, `seq=${st.data.workflow?.currentStepSeq}`);

  // 3 ── EXPORT_CUSTOMS: broker (or LSP fallback) uploads export declaration
  section(`[${sc.mode}] step 3 EXPORT_CUSTOMS (${sc.assignBroker ? "broker" : "LSP fallback"})`);
  await upload(brokerSession, ustn, "EXPORT_CUSTOMS", "EXPORT_CUSTOMS_DECLARATION", `EX-${sc.mode}-77`);
  st = await state(sessions.exporter, ustn);
  ok(st.data.workflow?.currentStepSeq === 4, `step 3 complete → advanced to 4`, `seq=${st.data.workflow?.currentStepSeq}`);
  ok(st.data.trade?.status === "IN_EXECUTION", `trade synced to IN_EXECUTION`, st.data.trade?.status);

  // 4 ── TRUCK_PICKUP: trucking (LSP fallback) confirms + optional CMR
  section(`[${sc.mode}] step 4 TRUCK_PICKUP (trucking/LSP)`);
  const c4 = await confirm(truckingSession, ustn, "TRUCK_PICKUP", "TRK-EG-114");
  ok(c4.status === 200, `pickup confirmed`, JSON.stringify(c4.data).slice(0, 150));
  await upload(truckingSession, ustn, "TRUCK_PICKUP", "CMR_ROAD_NOTE", `CMR-${sc.mode}-PICK`).catch(() => undefined); // optional
  st = await state(sessions.exporter, ustn);
  ok(st.data.workflow?.currentStepSeq === 5, `step 4 complete → advanced to 5`, `seq=${st.data.workflow?.currentStepSeq}`);

  // 5 ── EXPORT_PORT: trucking confirms port arrival (+ optional gate-in receipt)
  section(`[${sc.mode}] step 5 EXPORT_PORT (trucking/LSP)`);
  const c5 = await confirm(truckingSession, ustn, "EXPORT_PORT", `GATEIN-${sc.mode}-9`);
  ok(c5.status === 200, `port arrival confirmed`, JSON.stringify(c5.data).slice(0, 150));
  await upload(truckingSession, ustn, "EXPORT_PORT", "WAREHOUSE_RECEIPT", `WR-${sc.mode}-9`).catch(() => undefined);
  st = await state(sessions.exporter, ustn);
  ok(st.data.workflow?.currentStepSeq === 6, `step 5 complete → advanced to 6`, `seq=${st.data.workflow?.currentStepSeq}`);

  // 6 ── MAIN_CARRIAGE: logistics uploads the mode-appropriate transport doc
  section(`[${sc.mode}] step 6 MAIN_CARRIAGE (logistics — ${sc.mainCarriageDoc})`);
  const step6 = st.data.steps?.find((s: any) => s.stepKey === "MAIN_CARRIAGE");
  ok(Array.isArray(step6?.requiredDocTypes) && step6.requiredDocTypes.length > 0, `step 6 exposes mode-aware requirements`, JSON.stringify(step6?.requiredDocTypes));
  ok(step6?.missingDocTypes?.length > 0, `step 6 initially missing its requirement`, JSON.stringify(step6?.missingDocTypes));
  if (sc.mode === "MULTIMODAL") {
    // booking confirmation alone must NOT satisfy the union slot
    await upload(sessions.lsp, ustn, "MAIN_CARRIAGE", "BOOKING_CONFIRMATION", "BK-UNION-1");
    const mid = await state(sessions.lsp, ustn);
    ok(mid.data.workflow?.currentStepSeq === 6, `union slot: BOOKING_CONFIRMATION alone does not complete step 6`, `seq=${mid.data.workflow?.currentStepSeq}`);
  }
  const pdf = new TextEncoder().encode(`%PDF-1.4 E2E main carriage doc for ${sc.mode}`);
  const up6 = await upload(sessions.lsp, ustn, "MAIN_CARRIAGE", sc.mainCarriageDoc, `DOC-${sc.mode}-6`, pdf, `main-carriage-${sc.mode.toLowerCase()}.pdf`);
  ok(up6.status === 200, `main-carriage doc (${sc.mainCarriageDoc}) uploaded with file`, JSON.stringify(up6.data).slice(0, 150));
  st = await state(sessions.lsp, ustn);
  ok(st.data.workflow?.currentStepSeq === 7, `step 6 complete → advanced to 7`, `seq=${st.data.workflow?.currentStepSeq}`);
  const ev6 = (up6.data.state?.steps ?? []).find((s: any) => s.stepKey === "MAIN_CARRIAGE")?.documents ?? [];
  ok(ev6.some((d: any) => d.fileSha256), `uploaded file hashed (SHA-256 present)`, JSON.stringify(ev6).slice(0, 150));

  // 7 ── IMPORT_CUSTOMS: broker (or LSP fallback) uploads import declaration + duty receipt
  section(`[${sc.mode}] step 7 IMPORT_CUSTOMS (${sc.assignBroker ? "broker" : "LSP fallback"})`);
  await upload(brokerSession, ustn, "IMPORT_CUSTOMS", "IMPORT_CUSTOMS_DECLARATION", `IM-${sc.mode}-31`);
  st = await state(sessions.exporter, ustn);
  ok(st.data.workflow?.currentStepSeq === 7, `partial (declaration only) keeps step 7 open`, `seq=${st.data.workflow?.currentStepSeq}`);
  await upload(brokerSession, ustn, "IMPORT_CUSTOMS", "DUTY_TAX_RECEIPT", `DUTY-${sc.mode}-31`);
  st = await state(sessions.exporter, ustn);
  ok(st.data.workflow?.currentStepSeq === 8, `step 7 complete → advanced to 8`, `seq=${st.data.workflow?.currentStepSeq}`);

  // 8 ── TRUCK_DELIVERY: trucking uploads POD
  section(`[${sc.mode}] step 8 TRUCK_DELIVERY (trucking/LSP)`);
  await upload(truckingSession, ustn, "TRUCK_DELIVERY", "PROOF_OF_DELIVERY", `POD-${sc.mode}-8`);
  st = await state(sessions.exporter, ustn);
  ok(st.data.workflow?.currentStepSeq === 9, `step 8 complete → advanced to 9`, `seq=${st.data.workflow?.currentStepSeq}`);
  ok(st.data.trade?.status === "DELIVERED" && st.data.trade?.phase >= 6, `trade synced to DELIVERED (phase ≥6)`, `${st.data.trade?.status}/${st.data.trade?.phase}`);

  // 9 ── PAYMENT_SETTLEMENT: importer uploads payment proof
  section(`[${sc.mode}] step 9 PAYMENT_SETTLEMENT (importer)`);
  await upload(sessions.importer, ustn, "PAYMENT_SETTLEMENT", "PAYMENT_PROOF", `PAY-${sc.mode}-9`);
  st = await state(sessions.importer, ustn);

  // 10 ── TRADE_CLOSED: platform cascade
  section(`[${sc.mode}] step 10 TRADE_CLOSED (platform cascade)`);
  ok(st.data.workflow?.status === "COMPLETED", `workflow COMPLETED`, st.data.workflow?.status);
  ok(st.data.workflow?.completedSteps === 10, `all 10 steps complete`, `${st.data.workflow?.completedSteps}/10`);
  ok(st.data.trade?.status === "SETTLED" && st.data.trade?.phase === 8, `trade synced to SETTLED phase 8`, `${st.data.trade?.status}/${st.data.trade?.phase}`);

  // Mode-aware presentation check
  const step6Final = st.data.steps?.find((s: any) => s.stepKey === "MAIN_CARRIAGE");
  const expectTitle: Record<string, string> = {
    OCEAN: "Main Carriage — B/L or AWB",
    RORO: "Main Carriage — B/L or AWB",
    AIR: "Main Carriage — Air Waybill",
    TRUCK: "Main Carriage — CMR Road Note",
    RAIL: "Main Carriage — Rail Consignment Note",
    MULTIMODAL: "Main Carriage — Through Transport Document",
  };
  ok(step6Final?.title === expectTitle[sc.mode], `step 6 title mode-adapted (${expectTitle[sc.mode]})`, step6Final?.title);

  // Notifications + auto-dismiss
  section(`[${sc.mode}] notifications`);
  const tradeRow = await db.trade.findUnique({ where: { ustn }, select: { id: true } });
  const openItems = await db.inboxItem.count({ where: { tradeId: tradeRow!.id, dismissed: false, title: { startsWith: "[Simple Mode" } } });
  ok(openItems === 0, `all Simple-Mode hand-off notifications auto-dismissed`, `${openItems} open`);
  const totalItems = await db.inboxItem.count({ where: { tradeId: tradeRow!.id, title: { startsWith: "[Simple Mode" } } });
  ok(totalItems >= 6, `hand-off notifications were generated during the walk`, `${totalItems} total`);

  // Audit trail
  const wfRow = await db.simpleWorkflow.findUnique({ where: { ustn }, include: { steps: true, events: true } });
  const completed = wfRow!.steps.filter((s: any) => s.status === "COMPLETED");
  ok(completed.length === 10, `10 step rows COMPLETED in DB`, `${completed.length}`);
  const viaAuto = completed.filter((s: any) => s.completedVia === "AUTO").length;
  ok(viaAuto === 2, `platform steps completed via AUTO (steps 1 + 10)`, `${viaAuto}`);
  const actorRoles = new Set(wfRow!.events.filter((e: any) => e.actorRole).map((e: any) => e.actorRole));
  ok(
    actorRoles.has("EXPORTER") && actorRoles.has("IMPORTER") && actorRoles.has("LOGISTICS"),
    `audit trail attributes actor roles (${[...actorRoles].join(", ")})`,
  );
  // Step-aware attribution: the LSP (also assigned as trucking) must be
  // logged as LOGISTICS on MAIN_CARRIAGE and TRUCKING on the road legs.
  const roleOn = (stepKey: string) =>
    wfRow!.events.filter((e: any) => e.stepKey === stepKey && e.action === "DOC_UPLOADED" && e.actorRole).map((e: any) => e.actorRole);
  ok(roleOn("MAIN_CARRIAGE").includes("LOGISTICS"), `LSP attributed LOGISTICS on MAIN_CARRIAGE`, roleOn("MAIN_CARRIAGE").join(","));
  const truckRoles = [...new Set([...roleOn("TRUCK_DELIVERY")])];
  ok(truckRoles.includes("TRUCKING"), `road-leg actor attributed TRUCKING on TRUCK_DELIVERY`, truckRoles.join(","));

  await cleanupTrade(ustn);
  console.log(`  ══ MODE ${sc.mode}: cleaned up (${ustn})`);
}

// ── Legacy-workflow compat: an OLD workflow (created pre-mode-awareness) on an AIR trade ──
async function runLegacySnapshotCompat(sessions: { exporter: Session; importer: Session; broker: Session; lsp: Session; outsider: Session }) {
  console.log(`\n════════ LEGACY SNAPSHOT COMPAT (AIR trade, old B/L snapshot) ══════════`);
  const ustn = await createTrade({ ...SCENARIOS.find((s) => s.mode === "AIR")! });
  // Start workflow with the CURRENT (mode-aware) engine, then SIMULATE a legacy
  // snapshot by rewriting step 6's requiredDocTypes to the old hardcoded B/L.
  await api(sessions.exporter, "POST", `/api/sgtx/simple-mode/${encodeURIComponent(ustn)}/start`, {});
  await api(sessions.exporter, "POST", `/api/sgtx/simple-mode/${encodeURIComponent(ustn)}/assign`, { field: "brokerGtid", gtid: BROKER.gtid });
  await api(sessions.exporter, "POST", `/api/sgtx/simple-mode/${encodeURIComponent(ustn)}/assign`, { field: "logisticsGtid", gtid: LSP.gtid });
  const wf = await db.simpleWorkflow.findUnique({ where: { ustn } });
  const step6 = await db.simpleWorkflowStep.findUnique({ where: { workflowId_stepKey: { workflowId: wf!.id, stepKey: "MAIN_CARRIAGE" } } });
  await db.simpleWorkflowStep.update({ where: { id: step6!.id }, data: { requiredDocTypes: JSON.stringify(["BILL_LADING"]) } });

  // Walk quickly to step 6
  await upload(sessions.exporter, ustn, "EXPORT_INVOICE", "COMMERCIAL_INVOICE", "LEG-INV");
  await upload(sessions.exporter, ustn, "EXPORT_INVOICE", "PACKING_LIST", "LEG-PL");
  await upload(sessions.broker, ustn, "EXPORT_CUSTOMS", "EXPORT_CUSTOMS_DECLARATION", "LEG-EX");
  await confirm(sessions.lsp, ustn, "TRUCK_PICKUP", "LEG-PICK");
  await confirm(sessions.lsp, ustn, "EXPORT_PORT", "LEG-PORT");
  // Upload the AIR waybill — runtime mode resolution must satisfy the legacy B/L snapshot
  await upload(sessions.lsp, ustn, "MAIN_CARRIAGE", "AWB_AIR_WAYBILL", "LEG-AWB");
  const st = await state(sessions.lsp, ustn);
  ok(st.data.workflow?.currentStepSeq === 7, `legacy B/L snapshot on AIR trade: AWB satisfies step 6 via runtime mode resolution`, `seq=${st.data.workflow?.currentStepSeq}`);
  await cleanupTrade(ustn);
}

// ── Main ────────────────────────────────────────────────────────────────────────────
async function main() {
  console.log("╔════════════════════════════════════════════════════════════════════════╗");
  console.log("║  SIMPLE MODE E2E — ALL SHIPPING MODES × FULL 10-STEP WORKFLOW           ║");
  console.log("╚════════════════════════════════════════════════════════════════════════╝");
  const started = Date.now();

  // Health check
  const health = await fetch(`${BASE}/api/sgtx/health`).then((r) => r.json()).catch(() => null);
  console.log(`  server health: ${health?.status ?? "UNREACHABLE"} (v${health?.version ?? "?"})`);
  if (!health) { console.error("FATAL: dev server not reachable on :3000"); process.exit(1); }

  // One session per party, reused across all scenarios (rate limits)
  const sessions = {
    exporter: await demoLogin(EXPORTER.portal, EXPORTER.gtid),
    importer: await demoLogin(IMPORTER.portal, IMPORTER.gtid),
    broker: await demoLogin(BROKER.portal, BROKER.gtid),
    lsp: await demoLogin(LSP.portal, LSP.gtid),
    outsider: await demoLogin(OUTSIDER.portal, OUTSIDER.gtid),
  };

  let first = true;
  for (const sc of SCENARIOS) {
    await runModeScenario(sc, sessions, { negativeTests: first });
    first = false;
  }

  await runLegacySnapshotCompat(sessions);

  console.log("\n╔════════════════════════════════════════════════════════════════════════╗");
  console.log(`║  RESULT: ${passed} passed, ${failed} failed  (${((Date.now() - started) / 1000).toFixed(1)}s)`);
  if (failed > 0) {
    console.log("║  FAILURES:");
    failures.forEach((f) => console.log(`║   ✗ ${f}`));
  }
  console.log("╚════════════════════════════════════════════════════════════════════════╝");
  await db.$disconnect();
  process.exit(failed > 0 ? 1 : 0);
}

main().catch(async (e) => {
  console.error("FATAL:", e);
  await db.$disconnect().catch(() => undefined);
  process.exit(1);
});
