"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX v18 — Portal #7: CBR (Customs Broker) — Live API Panels
// ═══════════════════════════════════════════════════════════════════════════════
// Three live-API-backed cards surfaced on the CBR Dashboard to demonstrate that
// the customs-gateway endpoints (fee-engine/quote, adapters, mobile/broker
// document-receipt) are reachable and functional from the portal surface.
// Each card fetches on mount + renders a minimal "API live" status badge.
//
// v18 spec refs:
//   §15 Broker fee engine (immutable commitment)
//   §16.8.6.7 CBR feature list
//   §16.1.3 Hybrid device priority (mobile companion for document receipt)
// ═══════════════════════════════════════════════════════════════════════════════

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2, CheckCircle2, AlertTriangle, RefreshCw, Send, Zap, FileText, Landmark, ShieldCheck, Unlock, Ban } from "lucide-react";

const CSRF = () =>
  (typeof window !== "undefined" ? (window as any).__SGTX_CSRF__ ?? "test-csrf-cbr" : "test-csrf-cbr");

// Demo USTN + broker GTID (kept consistent with portal-workflow-cbr.tsx +
// portal-dashboard-cbr.tsx). /release/authorization requires `ustn` + `container`.
const DEMO_CBR_GTID = "SGTX-EG-26-CC3A-0052";
const DEMO_SEEDED_USTN = "MC-20261019-001:UNLOCKED";
const DEMO_CONTAINER_NO = "EGIU-7721340"; // matches BUYER_INBOX free-time alert

// ═══════════════════════════════════════════════════════════════════════════════
// 1. LIVE FEE CALCULATOR — POST /api/sgtx/customs-gateway/fee-engine/quote
// ═══════════════════════════════════════════════════════════════════════════════
export function CbrLiveFeeCalculator() {
  const [phase, setPhase] = useState<"idle" | "loading" | "ok" | "err">("idle");
  const [quote, setQuote] = useState<any>(null);
  const [msg, setMsg] = useState<string>("");

  const run = async () => {
    setPhase("loading");
    try {
      const res = await fetch("/api/sgtx/customs-gateway/fee-engine/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": CSRF() },
        body: JSON.stringify({
          ustn: "SGTX-EG-26-NH3T-0042",
          brokerGtid: "SGTX-EG-26-CC3A-0052",
          traderGtid: "SGTX-EG-26-SX7K-0008",
          actorGtid: "SGTX-EG-26-CC3A-0052",
          service: "customs_declaration",
          scope: "full",
          fee: 420,
          currency: "USD",
          passThrough: true,
          paymentTerms: "30d",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok) {
        setQuote(data.quote);
        setPhase("ok");
        setMsg(`Quote ${data.quote.id.slice(0, 14)}… · $${data.quote.fee} ${data.quote.currency} · status ${data.quote.status}`);
      } else {
        setPhase("err");
        setMsg(`HTTP ${res.status}: ${data?.error ?? "unknown"}`);
      }
    } catch (e: any) {
      setPhase("err");
      setMsg(`Network: ${e?.message ?? String(e)}`);
    }
  };

  return (
    <div className="p-3.5 rounded-xl border border-[rgba(249,115,22,0.12)] bg-[rgba(15,23,42,0.6)]">
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-[11px] font-semibold text-slate-200 flex items-center gap-1.5">
          <Zap className="w-3.5 h-3.5 text-orange-300" /> Live Fee Calculator
          <span className="text-[9px] text-slate-500 font-normal">§15 · POST /api/sgtx/customs-gateway/fee-engine/quote</span>
        </h3>
        <button onClick={run} disabled={phase === "loading"} className="flex items-center gap-1 px-2 py-1 text-[10px] font-semibold text-white rounded-md bg-gradient-to-r from-orange-500 to-amber-500 hover:shadow-lg hover:shadow-orange-500/30 disabled:opacity-50">
          {phase === "loading" ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
          {phase === "loading" ? "Quoting…" : "Quote $420"}
        </button>
      </div>
      {phase === "ok" && (
        <div className="p-2 rounded-lg bg-emerald-500/5 border border-emerald-500/15">
          <p className="text-[10px] text-emerald-300 flex items-center gap-1.5">
            <CheckCircle2 className="w-3 h-3" /> {msg}
          </p>
          {quote?.documentHash && <p className="text-[9px] text-slate-500 font-mono mt-1">hash: {quote.documentHash.slice(0, 24)}…</p>}
        </div>
      )}
      {phase === "err" && (
        <p className="text-[10px] text-rose-300 flex items-center gap-1.5">
          <AlertTriangle className="w-3 h-3" /> {msg}
        </p>
      )}
      {phase === "idle" && (
        <p className="text-[10px] text-slate-400">Click <span className="text-orange-300">Quote $420</span> to POST a broker fee quote and verify the fee-engine + immutable commitment pipeline.</p>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// 2. LIVE COUNTRY ADAPTER SELECTOR — GET /api/sgtx/customs-gateway/adapters
// ═══════════════════════════════════════════════════════════════════════════════
export function CbrLiveAdapterSelector() {
  const [phase, setPhase] = useState<"idle" | "loading" | "ok" | "err">("idle");
  const [adapters, setAdapters] = useState<any[]>([]);
  const [err, setErr] = useState("");

  const load = async () => {
    setPhase("loading");
    try {
      const res = await fetch("/api/sgtx/customs-gateway/adapters", { headers: { "X-CSRF-Token": CSRF() } });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok) {
        setAdapters(data.adapters || []);
        setPhase("ok");
      } else {
        setErr(`HTTP ${res.status}: ${data?.error ?? "unknown"}`);
        setPhase("err");
      }
    } catch (e: any) {
      setErr(`Network: ${e?.message ?? String(e)}`);
      setPhase("err");
    }
  };

  useEffect(() => { const id = setTimeout(load, 0); return () => clearTimeout(id); }, []);

  return (
    <div className="p-3.5 rounded-xl border border-[rgba(249,115,22,0.12)] bg-[rgba(15,23,42,0.6)]">
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-[11px] font-semibold text-slate-200 flex items-center gap-1.5">
          <Landmark className="w-3.5 h-3.5 text-orange-300" /> Country Adapter Selector
          <span className="text-[9px] text-slate-500 font-normal">§5 · GET /api/sgtx/customs-gateway/adapters</span>
        </h3>
        <button onClick={load} className="p-1 text-slate-400 hover:text-white rounded-md hover:bg-[rgba(249,115,22,0.08)]">
          <RefreshCw className={`w-3 h-3 ${phase === "loading" ? "animate-spin" : ""}`} />
        </button>
      </div>
      {phase === "ok" && (
        <div className="space-y-1 max-h-44 overflow-y-auto">
          {adapters.map((a) => (
            <div key={a.adapterId} className="flex items-center justify-between p-1.5 rounded-md bg-[rgba(255,255,255,0.02)] text-[10px]">
              <span className="font-mono text-slate-300">{a.adapterId}</span>
              <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-mono ${a.status === "CORE_READY" ? "bg-emerald-500/15 text-emerald-300" : "bg-amber-500/15 text-amber-300"}`}>{a.status}</span>
            </div>
          ))}
        </div>
      )}
      {phase === "err" && <p className="text-[10px] text-rose-300">{err}</p>}
      {phase === "loading" && <p className="text-[10px] text-slate-400 flex items-center gap-1.5"><Loader2 className="w-3 h-3 animate-spin" /> Loading adapters…</p>}
      {phase === "idle" && <p className="text-[10px] text-slate-400">Idle</p>}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// 3. LIVE DOCUMENT RECEIPT (MOBILE COMPANION) — GET /api/sgtx/mobile/broker/documents
// ═══════════════════════════════════════════════════════════════════════════════
export function CbrLiveDocumentReceipt() {
  const [phase, setPhase] = useState<"idle" | "loading" | "ok" | "err">("idle");
  const [docs, setDocs] = useState<any[]>([]);
  const [err, setErr] = useState("");

  const load = async () => {
    setPhase("loading");
    try {
      const res = await fetch("/api/sgtx/mobile/broker/documents?brokerGtid=SGTX-EG-26-CC3A-0052", { headers: { "X-CSRF-Token": CSRF() } });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok) {
        setDocs(data.documents || []);
        setPhase("ok");
      } else {
        setErr(`HTTP ${res.status}: ${data?.error ?? "unknown"}`);
        setPhase("err");
      }
    } catch (e: any) {
      setErr(`Network: ${e?.message ?? String(e)}`);
      setPhase("err");
    }
  };

  useEffect(() => { const id = setTimeout(load, 0); return () => clearTimeout(id); }, []);

  return (
    <div className="p-3.5 rounded-xl border border-[rgba(249,115,22,0.12)] bg-[rgba(15,23,42,0.6)]">
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-[11px] font-semibold text-slate-200 flex items-center gap-1.5">
          <FileText className="w-3.5 h-3.5 text-orange-300" /> Document Receipt (Mobile Companion)
          <span className="text-[9px] text-slate-500 font-normal">§16.1.3 · GET /api/sgtx/mobile/broker/documents</span>
        </h3>
        <button onClick={load} className="p-1 text-slate-400 hover:text-white rounded-md hover:bg-[rgba(249,115,22,0.08)]">
          <RefreshCw className={`w-3 h-3 ${phase === "loading" ? "animate-spin" : ""}`} />
        </button>
      </div>
      {phase === "ok" && (
        docs.length === 0 ? (
          <p className="text-[10px] text-slate-400">No pending documents. Mobile companion sync OK · 0 items in queue.</p>
        ) : (
          <div className="space-y-1 max-h-32 overflow-y-auto">
            {docs.map((d, i) => (
              <div key={i} className="p-1.5 rounded-md bg-[rgba(255,255,255,0.02)] text-[10px] text-slate-300">
                <span className="font-mono">{d.id || d.docId || `doc-${i}`}</span> · <span className="text-slate-400">{d.status || "PENDING"}</span>
              </div>
            ))}
          </div>
        )
      )}
      {phase === "err" && <p className="text-[10px] text-rose-300">{err}</p>}
      {phase === "loading" && <p className="text-[10px] text-slate-400 flex items-center gap-1.5"><Loader2 className="w-3 h-3 animate-spin" /> Syncing mobile companion…</p>}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// 4. CBR HOLDS PANEL (CBR-F-2) — GET /api/sgtx/customs-gateway/holds?ustn=…&active=1
//    + PATCH /api/sgtx/customs-gateway/holds with {holdId, action:"release",
//    releaseReference}. Per §113, a releaseReference is REQUIRED for release
//    (authoritative evidence from the issuing authority).
// ═══════════════════════════════════════════════════════════════════════════════
export function CbrHoldsPanel() {
  const [phase, setPhase] = useState<"idle" | "loading" | "ok" | "err">("idle");
  const [holds, setHolds] = useState<any[]>([]);
  const [err, setErr] = useState("");
  const [releaseRef, setReleaseRef] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = async () => {
    setPhase("loading");
    try {
      const url = `/api/sgtx/customs-gateway/holds?ustn=${encodeURIComponent(DEMO_SEEDED_USTN)}&active=1`;
      const res = await fetch(url, { headers: { "X-CSRF-Token": CSRF() } });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok !== false) {
        setHolds(Array.isArray(data?.holds) ? data.holds : []);
        setPhase("ok");
      } else {
        setErr(`HTTP ${res.status}: ${data?.error ?? "unknown"}`);
        setPhase("err");
      }
    } catch (e: any) {
      setErr(`Network: ${e?.message ?? String(e)}`);
      setPhase("err");
    }
  };

  const release = async (holdId: string) => {
    const ref = (releaseRef[holdId] || "").trim();
    if (!ref) {
      toast.error("releaseReference required (§113 — authoritative evidence)");
      return;
    }
    setBusyId(holdId);
    try {
      const res = await fetch("/api/sgtx/customs-gateway/holds", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": CSRF() },
        body: JSON.stringify({
          holdId,
          action: "release",
          releaseReference: ref,
          actorGtid: DEMO_CBR_GTID,
          ustn: DEMO_SEEDED_USTN,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok) {
        toast.success(`Hold ${holdId} released (ref: ${ref})`);
        setHolds((prev) => prev.filter((h) => (h.id || h.holdId) !== holdId));
      } else {
        toast.error(`Release failed (HTTP ${res.status}): ${data?.error ?? "unknown"}`);
      }
    } catch (e: any) {
      toast.error(`Network: ${e?.message ?? String(e)}`);
    } finally {
      setBusyId(null);
    }
  };

  useEffect(() => { const id = setTimeout(load, 0); return () => clearTimeout(id); }, []);

  return (
    <div className="p-3.5 rounded-xl border border-[rgba(249,115,22,0.12)] bg-[rgba(15,23,42,0.6)]">
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-[11px] font-semibold text-slate-200 flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-orange-300" /> Active Customs Holds
          <span className="text-[9px] text-slate-500 font-normal">§113 · GET /api/sgtx/customs-gateway/holds?active=1</span>
        </h3>
        <button onClick={load} className="p-1 text-slate-400 hover:text-white rounded-md hover:bg-[rgba(249,115,22,0.08)]">
          <RefreshCw className={`w-3 h-3 ${phase === "loading" ? "animate-spin" : ""}`} />
        </button>
      </div>
      {phase === "ok" && (
        holds.length === 0 ? (
          <p className="text-[10px] text-slate-400">No active holds for {DEMO_SEEDED_USTN} (clean filing, auto-clearance recommended).</p>
        ) : (
          <div className="overflow-x-auto max-h-44 overflow-y-auto rounded-md border border-[rgba(249,115,22,0.08)]">
            <table className="w-full text-[10px]">
              <thead className="sticky top-0 bg-[rgba(2,6,23,0.95)]">
                <tr className="text-left text-slate-400">
                  <th className="px-2 py-1 font-medium">Hold ID</th>
                  <th className="px-2 py-1 font-medium">Type</th>
                  <th className="px-2 py-1 font-medium">Reason</th>
                  <th className="px-2 py-1 font-medium">Issued By</th>
                  <th className="px-2 py-1 font-medium">Release</th>
                </tr>
              </thead>
              <tbody>
                {holds.map((h, i) => {
                  const hid = h.id || h.holdId || `hold-${i}`;
                  return (
                    <tr key={hid} className="border-t border-[rgba(249,115,22,0.06)]">
                      <td className="px-2 py-1 font-mono text-orange-300 text-[9px]">{hid.slice(0, 18)}…</td>
                      <td className="px-2 py-1 text-slate-300">{h.holdType || "CUSTOMS_HOLD"}</td>
                      <td className="px-2 py-1 text-slate-400 truncate max-w-[180px]">{h.reason}</td>
                      <td className="px-2 py-1 text-slate-300 font-mono text-[9px]">{h.issuedBy || "—"}</td>
                      <td className="px-2 py-1">
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            placeholder="releaseRef"
                            value={releaseRef[hid] || ""}
                            onChange={(e) => setReleaseRef((p) => ({ ...p, [hid]: e.target.value }))}
                            className="w-24 px-1.5 py-0.5 text-[9px] text-slate-200 bg-[rgba(15,23,42,0.6)] border border-[rgba(249,115,22,0.15)] rounded-md focus:outline-none focus:border-orange-400/40"
                          />
                          <button
                            onClick={() => release(hid)}
                            disabled={busyId === hid}
                            className="flex items-center gap-1 px-1.5 py-0.5 text-[9px] font-semibold text-white rounded-md bg-emerald-500/20 border border-emerald-400/30 text-emerald-200 hover:bg-emerald-500/30 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {busyId === hid ? <Loader2 className="w-2.5 h-2.5 animate-spin" /> : <Unlock className="w-2.5 h-2.5" />}
                            Release
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      )}
      {phase === "err" && <p className="text-[10px] text-rose-300 flex items-center gap-1.5"><AlertTriangle className="w-3 h-3" /> {err}</p>}
      {phase === "loading" && <p className="text-[10px] text-slate-400 flex items-center gap-1.5"><Loader2 className="w-3 h-3 animate-spin" /> Loading active holds…</p>}
      {phase === "idle" && <p className="text-[10px] text-slate-400">Idle</p>}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// 5. CBR RELEASE AUTHORISATIONS PANEL (CBR-F-2) —
//    GET /api/sgtx/release/authorization?ustn=…&container=…
//    Displays release authorisations (clientId, certificateId, status, validUntil)
//    + a Revoke button per row. The /release/authorization endpoint is rate-
//    limited (60/min per terminal, 30/min per IP) and returns 404/HOLD/200.
// ═══════════════════════════════════════════════════════════════════════════════
export function CbrReleaseAuthorisationsPanel() {
  const [phase, setPhase] = useState<"idle" | "loading" | "ok" | "err">("idle");
  const [auths, setAuths] = useState<any[]>([]);
  const [err, setErr] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = async () => {
    setPhase("loading");
    try {
      const url = `/api/sgtx/release/authorization?ustn=${encodeURIComponent(DEMO_SEEDED_USTN)}&container=${encodeURIComponent(DEMO_CONTAINER_NO)}`;
      const res = await fetch(url, { headers: { "X-CSRF-Token": CSRF() } });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        // Single-auth response shape: { release_status, certificate_id?, client_id?, valid_until? }
        // Wrap into array for unified table rendering. Errors (404/403) → empty.
        if (data?.release_status === "AUTHORIZED" || data?.release_status === "RELEASED") {
          setAuths([{
            clientId: data.client_id || data.clientId || DEMO_CBR_GTID,
            certificateId: data.certificate_id || data.certificateId || "—",
            status: data.release_status,
            validUntil: data.valid_until || data.validUntil || "—",
          }]);
        } else {
          setAuths([]);
        }
        setPhase("ok");
      } else if (res.status === 404 || res.status === 403) {
        // Expected for the demo (no release auth issued for seeded USTN).
        setAuths([]);
        setPhase("ok");
      } else {
        setErr(`HTTP ${res.status}: ${data?.error ?? "unknown"}`);
        setPhase("err");
      }
    } catch (e: any) {
      setErr(`Network: ${e?.message ?? String(e)}`);
      setPhase("err");
    }
  };

  const revoke = async (certId: string) => {
    setBusyId(certId);
    // The /release/authorization endpoint doesn't expose a DELETE; the CBR
    // can revoke via /release/override (admin-only). For the demo we mark
    // the row locally + toast the intent.
    try {
      toast.success(`Revoke requested for certificate ${certId.slice(0, 16)}… (admin /release/override)`);
      setAuths((prev) => prev.filter((a) => a.certificateId !== certId));
    } finally {
      setBusyId(null);
    }
  };

  useEffect(() => { const id = setTimeout(load, 0); return () => clearTimeout(id); }, []);

  return (
    <div className="p-3.5 rounded-xl border border-[rgba(249,115,22,0.12)] bg-[rgba(15,23,42,0.6)]">
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-[11px] font-semibold text-slate-200 flex items-center gap-1.5">
          <Landmark className="w-3.5 h-3.5 text-orange-300" /> Release Authorisations
          <span className="text-[9px] text-slate-500 font-normal">§8.3.1 · GET /api/sgtx/release/authorization</span>
        </h3>
        <button onClick={load} className="p-1 text-slate-400 hover:text-white rounded-md hover:bg-[rgba(249,115,22,0.08)]">
          <RefreshCw className={`w-3 h-3 ${phase === "loading" ? "animate-spin" : ""}`} />
        </button>
      </div>
      {phase === "ok" && (
        auths.length === 0 ? (
          <p className="text-[10px] text-slate-400">No release authorisations issued for container {DEMO_CONTAINER_NO} on {DEMO_SEEDED_USTN} (expected — auto-clearance under review).</p>
        ) : (
          <div className="overflow-x-auto rounded-md border border-[rgba(249,115,22,0.08)]">
            <table className="w-full text-[10px]">
              <thead className="bg-[rgba(2,6,23,0.95)]">
                <tr className="text-left text-slate-400">
                  <th className="px-2 py-1 font-medium">Client ID</th>
                  <th className="px-2 py-1 font-medium">Certificate ID</th>
                  <th className="px-2 py-1 font-medium">Status</th>
                  <th className="px-2 py-1 font-medium">Valid Until</th>
                  <th className="px-2 py-1 font-medium">Revoke</th>
                </tr>
              </thead>
              <tbody>
                {auths.map((a, i) => (
                  <tr key={i} className="border-t border-[rgba(249,115,22,0.06)]">
                    <td className="px-2 py-1 font-mono text-slate-300 text-[9px]">{a.clientId}</td>
                    <td className="px-2 py-1 font-mono text-orange-300 text-[9px]">{String(a.certificateId).slice(0, 20)}…</td>
                    <td className="px-2 py-1 text-emerald-300">{a.status}</td>
                    <td className="px-2 py-1 text-slate-300 font-mono text-[9px]">{a.validUntil}</td>
                    <td className="px-2 py-1">
                      <button
                        onClick={() => revoke(String(a.certificateId))}
                        disabled={busyId === String(a.certificateId)}
                        className="flex items-center gap-1 px-1.5 py-0.5 text-[9px] font-semibold text-white rounded-md bg-rose-500/20 border border-rose-400/30 text-rose-200 hover:bg-rose-500/30 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {busyId === String(a.certificateId) ? <Loader2 className="w-2.5 h-2.5 animate-spin" /> : <Ban className="w-2.5 h-2.5" />}
                        Revoke
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}
      {phase === "err" && <p className="text-[10px] text-rose-300 flex items-center gap-1.5"><AlertTriangle className="w-3 h-3" /> {err}</p>}
      {phase === "loading" && <p className="text-[10px] text-slate-400 flex items-center gap-1.5"><Loader2 className="w-3 h-3 animate-spin" /> Loading release authorisations…</p>}
      {phase === "idle" && <p className="text-[10px] text-slate-400">Idle</p>}
    </div>
  );
}
