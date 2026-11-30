// ═════════════════════════════════════════════════════════════════════════════════════
// 12-PORTAL HARMONY SWEEP — fresh verification (English-only policy included)
// ═════════════════════════════════════════════════════════════════════════════════════
// For EVERY one of the 12 registered portals (single canonical PORTALS registry):
//   1. demo-login mints a JWT for that portal's demo tenant (role code → portal 1:1)
//   2. Page surfaces render for the session: /, /home, /portal?portal_id=X, /trades,
//      /operations, /login
//   3. Core APIs answer for the session: inbox, notifications, smart-inbox,
//      dashboard, simple-mode list — all scoped to the portal's own tenant
//   4. English-only policy: no CJK characters in rendered pages or API payloads
//   5. Cross-portal harmony: one trade readable by exporter, importer, broker,
//      LSP and regulator sessions (role-appropriate access)
//
// Rate-limit aware: demo-login is limited per IP; sessions are REUSED across
// sections and 429s are retried with backoff.
//
// Run: bun run scripts/portal-harmony-sweep.ts   (dev server must be up on :3000)
// ═════════════════════════════════════════════════════════════════════════════════════

const BASE = "http://localhost:3000";

const PORTAL_DEMO_TENANTS: Array<{ portal: string; gtid: string; roleCode: string; name: string }> = [
  { portal: "trader-buyer", gtid: "SGTX-DE-TRD-001234-5B6C", roleCode: "TRADER_BUYER", name: "European Importer GmbH" },
  { portal: "trader-seller", gtid: "SGTX-EG-TRD-002139-7F3A", roleCode: "TRADER_SELLER", name: "Strawberry Export Co." },
  { portal: "lsp", gtid: "SGTX-EG-LSP-000120-4C7D", roleCode: "LSP", name: "Delta Freight & Forwarding" },
  { portal: "ship", gtid: "SGTX-EG-SHP-000031-9E8F", roleCode: "CARRIER", name: "Maersk Levant Line" },
  { portal: "lab", gtid: "SGTX-EG-LAB-000014-6F4D", roleCode: "LAB", name: "Cairo Analytical Laboratory" },
  { portal: "qc", gtid: "SGTX-EG-QC-000022-8A1C", roleCode: "QC", name: "Nile Quality Inspectors" },
  { portal: "cbr", gtid: "SGTX-EG-CBR-000009-5E7B", roleCode: "CUSTOMS_BROKER", name: "Pyramid Customs Brokers" },
  { portal: "bank", gtid: "SGTX-EG-BNK-000007-1F8D", roleCode: "BANK", name: "Commercial International Bank" },
  { portal: "pfi", gtid: "SGTX-EG-PFI-000011-3C2E", roleCode: "PRIVATE_FINANCIER", name: "Sovereign Capital Partners" },
  { portal: "gov", gtid: "SGTX-EG-GOV-000001-9A0B", roleCode: "REGULATOR", name: "Egyptian Customs Authority" },
  { portal: "admin", gtid: "SGTX-ZZ-ADM-000001-A1B2", roleCode: "PLATFORM_ADMIN", name: "Platform Admin" },
  { portal: "marketplace-partner", gtid: "SGTX-ZZ-MKT-000001-C3D4", roleCode: "MARKETPLACE_PARTNER", name: "Marketplace Partner" },
];

const CJK = /[\u4e00-\u9fff\u3040-\u30ff\u30a0-\u30ff]/;

interface Session { portal: string; gtid: string; roleCode: string; token: string; csrf: string; cookie: string }

let passed = 0;
let failed = 0;
const failures: string[] = [];
function ok(cond: boolean, label: string, detail?: string) {
  if (cond) { passed++; console.log(`    ✓ ${label}`); }
  else { failed++; failures.push(`${label}${detail ? ` — ${detail}` : ""}`); console.log(`    ✗ FAIL ${label}${detail ? ` — ${detail}` : ""}`); }
}

function jwtClaims(token: string): Record<string, any> {
  try {
    const payload = token.split(".")[1];
    const json = Buffer.from(payload.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
    return JSON.parse(json);
  } catch { return {}; }
}

async function api(session: Session, method: string, path: string, body?: any) {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${session.token}`,
    Cookie: session.cookie,
  };
  if (body !== undefined) { headers["Content-Type"] = "application/json"; }
  if (method !== "GET") headers["X-CSRF-Token"] = session.csrf;
  const res = await fetch(`${BASE}${path}`, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let data: any = {};
  try { data = text ? JSON.parse(text) : {}; } catch { data = { raw: text }; }
  return { status: res.status, data, text };
}

async function page(path: string, cookie?: string): Promise<{ status: number; text: string }> {
  const res = await fetch(`${BASE}${path}`, { headers: cookie ? { Cookie: cookie } : {} });
  return { status: res.status, text: await res.text() };
}

async function demoLogin(p: { portal: string; gtid: string; roleCode: string }, attempt = 1): Promise<Session> {
  const res = await fetch(`${BASE}/api/v1/auth/demo-login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ portal_id: p.portal, tenant_gtid: p.gtid }),
  });
  if (res.status === 429 && attempt <= 8) {
    // Rate limit window — wait and retry with jitter.
    const waitMs = 12000 + Math.floor(Math.random() * 3000);
    console.log(`    … rate-limited on ${p.portal}, waiting ${Math.round(waitMs / 1000)}s (attempt ${attempt})`);
    await new Promise(r => setTimeout(r, waitMs));
    return demoLogin(p, attempt + 1);
  }
  const data = await res.json();
  if (!res.ok || !data.session_token) throw new Error(`demo-login failed for ${p.portal}: ${JSON.stringify(data)}`);
  const setCookie = res.headers.get("set-cookie") || "";
  const sgtxCookie = setCookie.split(",").map(c => c.split(";")[0].trim()).filter(c => c.startsWith("sgtx-session=")).join("; ");
  return { portal: p.portal, gtid: p.gtid, roleCode: p.roleCode, token: data.session_token, csrf: data.csrf_token, cookie: sgtxCookie };
}

async function main() {
  console.log("══════════ 12-PORTAL HARMONY SWEEP ══════════\n");
  const startedAt = Date.now();

  // 0 ── Platform health & registry count
  const health = await fetch(`${BASE}/api/sgtx/health`).then(r => r.json()).catch(() => null);
  ok(health?.status === "healthy", "platform health: healthy", JSON.stringify(health).slice(0, 120));
  ok(health?.portals === 12, `registry reports 12 portals (got ${health?.portals})`);
  ok(health?.checks?.database === "ok", "database check: ok");

  // 1 ── Per-portal sweep (logins spaced to respect the rate limiter)
  const sessions: Record<string, Session> = {};
  for (let i = 0; i < PORTAL_DEMO_TENANTS.length; i++) {
    const p = PORTAL_DEMO_TENANTS[i];
    console.log(`\n── Portal ${p.portal} (${p.roleCode}) [${i + 1}/12] ${"─".repeat(Math.max(1, 26 - p.portal.length))}`);
    // The limiter allows 12/min per IP; space logins ~5.5s apart to stay under.
    if (i > 0) await new Promise(r => setTimeout(r, 5500));
    let s: Session;
    try {
      s = await demoLogin(p);
      sessions[p.portal] = s;
      ok(true, `demo-login OK — tenant ${p.name}`);
    } catch (e: any) {
      ok(false, `demo-login OK`, e.message);
      continue;
    }

    // JWT claims → registry mapping (claim names: role + tenantGtid)
    const claims = jwtClaims(s.token);
    ok(claims.role === p.roleCode && claims.tenantGtid === p.gtid,
      `JWT claims match registry (${p.roleCode} / ${p.gtid})`, JSON.stringify(claims).slice(0, 160));

    // page surfaces (session cookie)
    for (const path of ["/", "/home", `/portal?portal_id=${p.portal}`, "/trades", "/operations", "/login"]) {
      const r = await page(path, s.cookie);
      const cjk = CJK.test(r.text);
      ok(r.status === 200 && !cjk, `page ${path} 200${cjk ? " [CJK DETECTED]" : ""} (${r.status})`);
    }

    // core APIs — all scoped to the portal's OWN tenant (no IDOR)
    const inbox = await api(s, "GET", `/api/sgtx/inbox?tenantGtid=${encodeURIComponent(p.gtid)}`);
    ok(inbox.status === 200, `inbox 200 (${inbox.status})`, inbox.text?.slice(0, 120));
    const notifications = await api(s, "GET", `/api/sgtx/notifications?tenantGtid=${encodeURIComponent(p.gtid)}&limit=10`);
    ok(notifications.status === 200, `notifications 200 (${notifications.status})`, notifications.text?.slice(0, 120));
    const smartInbox = await api(s, "GET", `/api/sgtx/smart-inbox?tenantGtid=${encodeURIComponent(p.gtid)}&limit=10`);
    ok(smartInbox.status === 200, `smart-inbox 200 (${smartInbox.status})`, smartInbox.text?.slice(0, 120));
    const dashboard = await api(s, "GET", `/api/sgtx/dashboard?tenant=${encodeURIComponent(p.gtid)}`);
    ok(dashboard.status === 200, `dashboard 200 (${dashboard.status})`, dashboard.text?.slice(0, 120));
    const simple = await api(s, "GET", "/api/sgtx/simple-mode");
    ok(simple.status === 200 || simple.status === 404, `simple-mode list (${simple.status})`);

    // English-only policy on API payloads
    const payloadSample = JSON.stringify({ inbox: inbox.data, notifications: notifications.data, dashboard: dashboard.data });
    ok(!CJK.test(payloadSample), "API payloads contain no CJK characters");
  }

  // 2 ── Cross-portal harmony: same trade visible to all parties (REUSED sessions)
  console.log(`\n── Cross-portal trade visibility ${"─".repeat(40)}`);
  const exporter = sessions["trader-seller"];
  const importer = sessions["trader-buyer"];
  const broker = sessions["cbr"];
  const lsp = sessions["lsp"];
  const gov = sessions["gov"];

  if (exporter && importer && broker && lsp && gov) {
    const tradesRes = await api(exporter, "GET", `/api/sgtx/trade/list?limit=50&tenant=${encodeURIComponent(exporter.gtid)}`);
    const tradesList = tradesRes.data?.trades || tradesRes.data?.data || [];
    ok(tradesRes.status === 200 && Array.isArray(tradesList), `exporter sees trade list (${Array.isArray(tradesList) ? tradesList.length : "?"} trades)`, tradesRes.text?.slice(0, 160));

    if (Array.isArray(tradesList) && tradesList.length > 0) {
      // Pick a trade where broker AND LSP are involved (assignment fields on
      // the trade) so the 403-IDOR control can be distinguished from a real
      // harmony gap. A pending trade with no assignments MUST 403 for
      // broker/LSP — that is the tenant-isolation control, not a bug.
      const withBroker = tradesList.find((t: any) => t.brokerGtid === broker.gtid || t.brokerGtid);
      const sample = withBroker || tradesList.find((t: any) => t.ustn) || tradesList[0];
      const ustn = sample.ustn;
      const brokerAssigned = sample.brokerGtid === broker.gtid;
      const lspAssigned = sample.logisticsGtid === lsp.gtid || sample.truckingGtid === lsp.gtid;
      console.log(`    (sampled trade ${ustn} — brokerAssigned=${brokerAssigned}, lspAssigned=${lspAssigned})`);
      for (const [label, sess] of [["exporter", exporter], ["importer", importer], ["gov (regulator)", gov]] as const) {
        const r = await api(sess, "GET", `/api/sgtx/trade?ustn=${encodeURIComponent(ustn)}`);
        ok(r.status === 200, `${label} can read trade ${String(ustn).slice(0, 24)}… (${r.status})`, r.text?.slice(0, 120));
      }
      const rb = await api(broker, "GET", `/api/sgtx/trade?ustn=${encodeURIComponent(ustn)}`);
      ok(rb.status === (brokerAssigned ? 200 : 403), `broker access ${brokerAssigned ? "granted (assigned)" : "denied (not a party — IDOR control)"} (${rb.status})`, rb.text?.slice(0, 120));
      const rl = await api(lsp, "GET", `/api/sgtx/trade?ustn=${encodeURIComponent(ustn)}`);
      ok(rl.status === (lspAssigned ? 200 : 403), `LSP access ${lspAssigned ? "granted (assigned)" : "denied (not a party — IDOR control)"} (${rl.status})`, rl.text?.slice(0, 120));
    } else {
      ok(false, "trade list has entries for cross-portal visibility check");
    }
  } else {
    ok(false, "all five harmony sessions available (exporter/importer/broker/lsp/gov)");
  }

  // 3 ── English-only spot check on public pages (unauthenticated)
  console.log(`\n── English-only policy sweep (public pages) ${"─".repeat(28)}`);
  for (const path of ["/", "/login", "/join", "/landing"]) {
    const r = await page(path);
    ok(!CJK.test(r.text), `${path || "/"} renders without CJK characters`);
  }

  // ── Summary ──
  const mins = ((Date.now() - startedAt) / 60000).toFixed(1);
  console.log(`\n══════════ RESULT: ${passed} passed, ${failed} failed (${mins} min) ══════════`);
  if (failures.length) {
    console.log("\nFailures:");
    failures.forEach(f => console.log(`  ✗ ${f}`));
    process.exit(1);
  }
  process.exit(0);
}

main().catch(e => { console.error("SWEEP CRASHED:", e); process.exit(1); });
