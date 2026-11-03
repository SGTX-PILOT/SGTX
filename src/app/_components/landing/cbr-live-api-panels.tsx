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
import { Loader2, CheckCircle2, AlertTriangle, RefreshCw, Send, Zap, FileText, Landmark } from "lucide-react";
import { CountryFlag } from "../ui-ext/country-flag";
// SESSION — fetchWithAuth attaches Bearer + X-CSRF-Token from the live JWT;
// ensureSession mints a demo session for anonymous visitors so these live
// panels show REAL API data instead of 401/403 errors.
import { fetchWithAuth } from "@/lib/cockpit/session";
import { ensureSession } from "@/lib/cockpit/demo-session";

// Demo CBR tenant (matches seed-demo-tenants-v2.ts + cbr-holds-release-panels.tsx).
const DEMO_CBR_GTID = "SGTX-EG-CBR-000009-5E7B"; // Pyramid Customs Brokers — matches the demo-login CBR tenant (type CUSTOMS_BROKER, broker-authorized)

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
      // CSRF-FIX — bootstrap a session for anonymous visitors, then POST
      // through fetchWithAuth (real Bearer + rotating CSRF from the JWT).
      const session = await ensureSession("cbr");
      if (!session.ok) {
        setPhase("err");
        setMsg(`Auth required: ${session.reason ?? "no session"}`);
        return;
      }
      const res = await fetchWithAuth("/api/sgtx/customs-gateway/fee-engine/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ustn: "SGTX-EG-26-F3A-21",
          brokerGtid: DEMO_CBR_GTID,
          traderGtid: "SGTX-EG-TRD-002140-B2C1",
          actorGtid: DEMO_CBR_GTID,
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
    <div className="p-4 rounded-xl border border-[rgba(249,115,22,0.12)] bg-[rgba(15,23,42,0.6)] transition-all hover:scale-[1.02] hover:shadow-lg hover:shadow-orange-500/10">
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
      const session = await ensureSession("cbr");
      if (!session.ok) {
        setErr(`Auth required: ${session.reason ?? "no session"}`);
        setPhase("err");
        return;
      }
      const res = await fetchWithAuth("/api/sgtx/customs-gateway/adapters");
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
    <div className="p-4 rounded-xl border border-[rgba(249,115,22,0.12)] bg-[rgba(15,23,42,0.6)] transition-all hover:scale-[1.02] hover:shadow-lg hover:shadow-orange-500/10">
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
          {adapters.map((a) => {
            // adapterId format: "<ISO2>-<SYSTEM>" e.g. "EG-NAFEZA", "US-CBP-ACE".
            // Pull first 2 chars as alpha-2 country code for the flag.
            const alpha2 = (a.jurisdiction || (a.adapterId || "").slice(0, 2)).toUpperCase();
            return (
              <div key={a.adapterId} className="flex items-center justify-between p-1.5 rounded-md bg-[rgba(255,255,255,0.02)] text-[10px] hover:bg-[rgba(249,115,22,0.06)] transition-colors">
                <div className="flex items-center gap-1.5 min-w-0">
                  <CountryFlag alpha2={alpha2} size="xs" fallbackEmoji />
                  <span className="font-mono text-slate-300 truncate">{a.adapterId}</span>
                  {a.country && <span className="text-[9px] text-slate-500 truncate">{a.country}</span>}
                </div>
                <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-mono shrink-0 ${a.status === "CORE_READY" ? "bg-emerald-500/15 text-emerald-300" : "bg-amber-500/15 text-amber-300"}`}>{a.status}</span>
              </div>
            );
          })}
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
      const session = await ensureSession("cbr");
      if (!session.ok) {
        setErr(`Auth required: ${session.reason ?? "no session"}`);
        setPhase("err");
        return;
      }
      const res = await fetchWithAuth(`/api/sgtx/mobile/broker/documents?brokerGtid=${DEMO_CBR_GTID}`);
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
    <div className="p-4 rounded-xl border border-[rgba(249,115,22,0.12)] bg-[rgba(15,23,42,0.6)] transition-all hover:scale-[1.02] hover:shadow-lg hover:shadow-orange-500/10">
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

