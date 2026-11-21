"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — PRO GLOBAL TRADE REGISTRY section (SGTX brand 2026 light theme)
// ═══════════════════════════════════════════════════════════════════════════════
// Worldwide trading jurisdictions, treaties, product tariffs, VAT/GST and
// country needs — powered EXCLUSIVELY by free, key-free, billing-free open
// data sources (World Bank WITS, World Bank indicators, DESTA, ECB/Frankfurter,
// world-countries, kdeldycke/vat-rates).
//
// Tabs:
//   1. JURISDICTIONS  — searchable worldwide registry + jurisdiction dossier
//   2. CORRIDOR       — from→to corridor intelligence (treaty, tariffs, taxes, needs)
//   3. TREATIES       — worldwide trade-treaty browser
//   4. SOURCES        — the free-open-source catalog + live sync status
// ═══════════════════════════════════════════════════════════════════════════════

import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  Globe2, Search, ArrowRight, ArrowLeft, X, FileText, Landmark, Percent,
  Database, RefreshCw, ShieldCheck, CheckCircle2, AlertTriangle, Loader2,
  ChevronDown, Scale, TrendingUp, BookOpen, BadgeCheck,
} from "lucide-react";

// ─── Types (mirrors the API payloads) ─────────────────────────────────────────

interface CountryCard {
  iso2: string; iso3: string; name: string; region: string | null; subregion: string | null;
  capital: string | null; population: number | null; flagEmoji: string | null;
  unMember: boolean; memberOf: { wto?: boolean; blocs?: string[] };
  macro: { gdpUsd?: number; tradePctGdp?: number; incomeLevel?: string; gdpPerCapitaUsd?: number; lpiScore?: number; taxRevenuePctGdp?: number } | null;
  currencies: Array<{ code: string; name: string }>;
}

interface Dossier {
  country: CountryCard & { officialName: string | null; borders: string[]; areaKm2: number | null; languages: Record<string, string>; syncedAt: string };
  tariffs: {
    latestYear: number | null;
    total: Array<{ year: number; indicator: string; value: number; unit: string }>;
    sections: Array<{ productCode: string; productName: string | null; value: number }>;
  };
  taxes: {
    currentStandardRate: number | null;
    rules: Array<{ taxType: string; rateType: string; rate: number; effectiveFrom: string | null; notes: string | null }>;
  };
  needs: {
    year: number | null; importsTotalUsd1000: number | null; exportsTotalUsd1000: number | null;
    topImportSections: Array<{ productCode: string; productName: string | null; valueUsd1000: number; sharePct: number | null }>;
  };
  treaties: Array<{ destaNumber: number; name: string; entryForceYear: number | null; typememb: number | null; wtoListed: boolean; memberCount: number; regioncon: string | null }>;
  corridors: { treatyPartnerCount: number; relationRows: number; sample: Array<{ toIso3: string; treatyName: string | null; relationType: string }> };
}

interface CorridorResult {
  corridor: {
    from: { iso3: string; name: string; region: string | null; flagEmoji: string | null; wtoMember: boolean; vatGst: number | null; importNeedUsd1000: number | null; needYear: number | null; macro: { gdpUsd?: number } | null };
    to: { iso3: string; name: string; region: string | null; flagEmoji: string | null; wtoMember: boolean; vatGst: number | null; importNeedUsd1000: number | null; needYear: number | null; macro: { gdpUsd?: number } | null };
    product: string | null;
    tariffs: {
      fromSide: { appliedSimpleAvg: { year: number; value: number } | null; mfnSimpleAvg: { year: number; value: number } | null };
      toSide: { appliedSimpleAvg: { year: number; value: number } | null; mfnSimpleAvg: { year: number; value: number } | null };
    };
    treaties: Array<{ relationType: string; treatyName: string | null; entryForceYear: number | null; wtoListed: boolean; regionBridge: string | null }>;
    preferentialTreatment: { eligible: boolean; strongest: string; treatyName: string | null; entryForceYear: number | null; note: string };
  };
}

interface TreatyRow { destaNumber: number; name: string; entryForceYear: number | null; typememb: number | null; wtoListed: boolean; members: string[]; memberCount: number; regioncon: string | null; }
interface SourceRow { key: string; name: string; category: string; kind: string; license: string | null; docsUrl: string | null; cadenceLabel: string | null; coverageNotes: string | null; lastSyncAt: string | null; lastSyncStatus: string | null; lastSyncRows: number; }
interface Overview { coverage: { countries: number; treaties: number; corridorRelations: number; tariffRules: number; taxRules: number; tradeNeeds: number; sources: number }; }

// ─── Shared primitives ─────────────────────────────────────────────────────────

function Reveal({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      initial={{ opacity: 0, y: reduce ? 0 : 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.55, delay, ease: [0.16, 1, 0.3, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

const fmtUsd = (v: number | null | undefined): string => {
  if (v == null || isNaN(v as number)) return "—";
  const abs = Math.abs(v);
  if (abs >= 1e12) return `$${(v / 1e12).toFixed(1)}T`;
  if (abs >= 1e9) return `$${(v / 1e9).toFixed(1)}B`;
  if (abs >= 1e6) return `$${(v / 1e6).toFixed(1)}M`;
  if (abs >= 1e3) return `$${(v / 1e3).toFixed(1)}K`;
  return `$${v.toFixed(0)}`;
};
const fmtNum = (v: number | null | undefined): string => {
  if (v == null || isNaN(v as number)) return "—";
  const abs = Math.abs(v);
  if (abs >= 1e9) return `${(v / 1e9).toFixed(1)}B`;
  if (abs >= 1e6) return `${(v / 1e6).toFixed(1)}M`;
  if (abs >= 1e3) return `${(v / 1e3).toFixed(1)}K`;
  return `${Math.round(v)}`;
};
const fmtPct = (v: number | null | undefined, d = 1): string =>
  v == null || isNaN(v as number) ? "—" : `${v.toFixed(d)}%`;

async function api<T>(path: string): Promise<T> {
  const res = await fetch(path, { headers: { accept: "application/json" } });
  const json = await res.json();
  if (!res.ok || json.ok === false) throw new Error(json.error ?? `HTTP ${res.status}`);
  return json as T;
}

// ─── Main section ──────────────────────────────────────────────────────────────

type Tab = "jurisdictions" | "corridor" | "treaties" | "sources";
const TABS: Array<{ id: Tab; label: string; icon: typeof Globe2 }> = [
  { id: "jurisdictions", label: "Jurisdictions", icon: Globe2 },
  { id: "corridor", label: "Corridor Lookup", icon: Scale },
  { id: "treaties", label: "Treaties", icon: FileText },
  { id: "sources", label: "Data Sources", icon: Database },
];

export function ProGlobalTrade() {
  const [tab, setTab] = useState<Tab>("jurisdictions");
  const [overview, setOverview] = useState<Overview | null>(null);

  useEffect(() => {
    api<Overview>("/api/sgtx/global-trade/overview").then(setOverview).catch(() => {});
  }, []);

  const cov = overview?.coverage;

  return (
    <section id="global-trade" className="relative border-t border-border/60 py-24 sm:py-28">
      <div className="mx-auto w-full max-w-6xl px-5 sm:px-8">
        {/* Heading */}
        <Reveal>
          <div className="max-w-2xl">
            <div className="flex items-center gap-3">
              <span className="font-mono text-[11px] font-medium uppercase tracking-[0.2em] text-primary">05</span>
              <span className="h-px w-8 bg-foreground/25" aria-hidden />
              <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">Global Trade Registry</span>
            </div>
            <h2 className="mt-5 text-[30px] font-semibold leading-[1.08] tracking-[-0.03em] text-foreground sm:text-4xl lg:text-[44px]">
              Every trading jurisdiction on Earth,
              <span className="text-primary"> live and sourced.</span>
            </h2>
            <p className="mt-4 text-[15.5px] leading-relaxed text-muted-foreground">
              Tariffs by product, VAT/GST by country, preferential treaties by corridor and what each
              market imports — assembled from open data that requires no key, no registration and no
              billing, ever.
            </p>
          </div>
        </Reveal>

        {/* Coverage strip */}
        <Reveal delay={0.08}>
          <div className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-3 lg:grid-cols-6">
            {[
              { label: "Jurisdictions", value: cov ? fmtNum(cov.countries) : "…", icon: Globe2 },
              { label: "Treaties", value: cov ? fmtNum(cov.treaties) : "…", icon: FileText },
              { label: "Corridor links", value: cov ? fmtNum(cov.corridorRelations) : "…", icon: ArrowRight },
              { label: "Tariff rules", value: cov ? fmtNum(cov.tariffRules) : "…", icon: Percent },
              { label: "Tax rules", value: cov ? fmtNum(cov.taxRules) : "…", icon: Landmark },
              { label: "Open sources", value: cov ? String(cov.sources) : "…", icon: Database },
            ].map((s) => (
              <div key={s.label} className="flex flex-col gap-1 bg-card px-4 py-4">
                <s.icon className="h-3.5 w-3.5 text-primary" aria-hidden />
                <span className="mt-1 text-xl font-semibold tracking-tight text-foreground">{s.value}</span>
                <span className="text-[11px] uppercase tracking-wider text-muted-foreground">{s.label}</span>
              </div>
            ))}
          </div>
        </Reveal>

        {/* Tabs */}
        <Reveal delay={0.14}>
          <div className="mt-10 flex flex-wrap gap-2" role="tablist" aria-label="Global Trade Registry views">
            {TABS.map((t) => (
              <button
                key={t.id}
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg border px-4 text-[13px] font-medium transition-colors ${
                  tab === t.id
                    ? "border-primary/40 bg-primary/10 text-primary"
                    : "border-border bg-card/60 text-muted-foreground hover:border-primary/30 hover:text-foreground"
                }`}
              >
                <t.icon className="h-4 w-4" aria-hidden />
                {t.label}
              </button>
            ))}
          </div>
        </Reveal>

        {/* Panels */}
        <div className="mt-6">
          {tab === "jurisdictions" && <JurisdictionsPanel />}
          {tab === "corridor" && <CorridorPanel />}
          {tab === "treaties" && <TreatiesPanel />}
          {tab === "sources" && <SourcesPanel />}
        </div>
      </div>
    </section>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// PANEL 1 — Jurisdictions
// ═══════════════════════════════════════════════════════════════════════════

function JurisdictionsPanel() {
  const [q, setQ] = useState("");
  const [region, setRegion] = useState("");
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<CountryCard[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dossierIso3, setDossierIso3] = useState<string | null>(null);

  const regions = useMemo(
    () => ["Africa", "Americas", "Asia", "Europe", "Oceania", "Antarctic"],
    [],
  );

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({ page: String(page), pageSize: "12", sort: "name" });
    if (q.trim()) params.set("q", q.trim());
    if (region) params.set("region", region);
    const t = setTimeout(() => {
      setLoading(true);
      api<{ countries: CountryCard[]; count: number }>(`/api/sgtx/global-trade/countries?${params}`)
        .then((r) => { if (!cancelled) { setRows(r.countries ?? []); setTotal(r.count ?? 0); setError(null); } })
        .catch((e) => { if (!cancelled) setError(e.message); })
        .finally(() => { if (!cancelled) setLoading(false); });
    }, 220);
    return () => { cancelled = true; clearTimeout(t); };
  }, [q, region, page]);

  const pages = Math.max(1, Math.ceil(total / 12));

  return (
    <div>
      {/* Controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <label className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input
            value={q}
            onChange={(e) => { setQ(e.target.value); setPage(1); }}
            placeholder="Search 250 jurisdictions — name, ISO code…"
            aria-label="Search jurisdictions"
            className="h-11 w-full rounded-lg border border-border bg-card pl-10 pr-4 text-[14px] text-foreground placeholder:text-muted-foreground/70 outline-none focus:border-primary/40"
          />
        </label>
        <div className="relative">
          <select
            value={region}
            onChange={(e) => { setRegion(e.target.value); setPage(1); }}
            aria-label="Filter by region"
            className="h-11 min-w-[190px] appearance-none rounded-lg border border-border bg-card pl-4 pr-10 text-[14px] text-foreground outline-none focus:border-primary/40 [&>option]:bg-card"
          >
            <option value="">All regions</option>
            {regions.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
          <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="mt-4 flex items-center gap-2 rounded-lg border border-amber-400/20 bg-amber-400/5 px-4 py-3 text-[13px] text-amber-700">
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden /> {error}
        </div>
      )}

      {/* Grid */}
      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {loading && rows.length === 0
          ? Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-[132px] animate-pulse rounded-xl border border-border/60 bg-card/60" />
            ))
          : rows.map((c) => (
              <button
                key={c.iso3}
                onClick={() => setDossierIso3(c.iso3)}
                className="group flex min-h-[44px] flex-col gap-2.5 rounded-xl border border-border bg-card/60 p-4 text-left transition-colors hover:border-primary/30 hover:bg-primary/5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-2xl leading-none" aria-hidden>{c.flagEmoji ?? "🌐"}</span>
                  <div className="flex items-center gap-1.5">
                    {c.memberOf?.wto && (
                      <span className="inline-flex items-center gap-1 rounded border border-primary/30 bg-primary/10 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-primary">
                        <BadgeCheck className="h-3 w-3" aria-hidden /> WTO
                      </span>
                    )}
                    <span className="font-mono text-[10px] text-muted-foreground">{c.iso3}</span>
                  </div>
                </div>
                <div>
                  <div className="text-[15px] font-semibold text-foreground group-hover:text-primary">{c.name}</div>
                  <div className="text-[12px] text-muted-foreground">{c.region ?? "—"}{c.subregion ? ` · ${c.subregion}` : ""}</div>
                </div>
                <div className="grid grid-cols-3 gap-2 border-t border-border/60 pt-3 text-[11px]">
                  <div>
                    <div className="text-muted-foreground">GDP</div>
                    <div className="font-medium text-foreground">{fmtUsd(c.macro?.gdpUsd)}</div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">Trade/GDP</div>
                    <div className="font-medium text-foreground">{fmtPct(c.macro?.tradePctGdp)}</div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">Population</div>
                    <div className="font-medium text-foreground">{fmtNum(c.population)}</div>
                  </div>
                </div>
              </button>
            ))}
        {!loading && rows.length === 0 && !error && (
          <div className="col-span-full rounded-xl border border-border/60 bg-card/60 p-8 text-center text-[14px] text-muted-foreground">
            No jurisdictions match this filter.
          </div>
        )}
      </div>

      {/* Pagination */}
      {pages > 1 && (
        <div className="mt-6 flex items-center justify-between">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-border px-4 text-[13px] text-muted-foreground disabled:opacity-40"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden /> Prev
          </button>
          <span className="font-mono text-[12px] text-muted-foreground">page {page} / {pages} — {fmtNum(total)} jurisdictions</span>
          <button
            onClick={() => setPage((p) => Math.min(pages, p + 1))}
            disabled={page >= pages}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-border px-4 text-[13px] text-muted-foreground disabled:opacity-40"
          >
            Next <ArrowRight className="h-4 w-4" aria-hidden />
          </button>
        </div>
      )}

      {/* Dossier drawer */}
      {dossierIso3 && <DossierDrawer iso3={dossierIso3} onClose={() => setDossierIso3(null)} />}
    </div>
  );
}

// ─── Jurisdiction dossier drawer ───────────────────────────────────────────────

function DossierDrawer({ iso3, onClose }: { iso3: string; onClose: () => void }) {
  const [data, setData] = useState<Dossier | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api<Dossier>(`/api/sgtx/global-trade/countries/${iso3}`)
      .then((r) => { if (!cancelled) setData(r); })
      .catch((e) => { if (!cancelled) setErr(e.message); });
    return () => { cancelled = true; };
  }, [iso3]);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", esc);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", esc); document.body.style.overflow = ""; };
  }, [onClose]);

  const appliedTotal = useMemo(() => {
    if (!data) return null;
    const rows = data.tariffs.total.filter((t) => t.indicator === "AHS-SMPL-AVRG");
    const latest = rows.sort((a, b) => b.year - a.year)[0];
    return latest ? { year: latest.year, value: latest.value } : null;
  }, [data]);

  return (
    <div className="fixed inset-0 z-[70] flex justify-end" role="dialog" aria-modal="true" aria-label={`Jurisdiction dossier ${iso3}`}>
      <button className="absolute inset-0 bg-foreground/40 backdrop-blur-sm" onClick={onClose} aria-label="Close dossier" />
      <motion.aside
        initial={{ x: 40, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
        className="relative flex h-full w-full max-w-xl flex-col border-l border-border bg-card"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-border px-6 py-5">
          <div className="flex items-center gap-3">
            <span className="text-3xl" aria-hidden>{data?.country.flagEmoji ?? "🌐"}</span>
            <div>
              <div className="text-lg font-semibold text-foreground">{data?.country.name ?? iso3}</div>
              <div className="font-mono text-[11px] text-muted-foreground">
                {iso3} · {data?.country.region ?? "—"}{data?.country.subregion ? ` · ${data.country.subregion}` : ""}
              </div>
            </div>
          </div>
          <button onClick={onClose} className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-border text-muted-foreground hover:text-foreground" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5" style={{ scrollbarWidth: "thin" }}>
          {err && <p className="text-[13px] text-amber-700">{err}</p>}
          {!data && !err && (
            <div className="flex items-center gap-2 py-16 text-[14px] text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading jurisdiction dossier…
            </div>
          )}
          {data && (
            <div className="space-y-7">
              {/* Key facts */}
              <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-4">
                {[
                  { label: "GDP", value: fmtUsd(data.country.macro?.gdpUsd) },
                  { label: "GDP / capita", value: fmtUsd(data.country.macro?.gdpPerCapitaUsd) },
                  { label: "Trade / GDP", value: fmtPct(data.country.macro?.tradePctGdp) },
                  { label: "LPI score", value: data.country.macro?.lpiScore != null ? data.country.macro.lpiScore.toFixed(1) : "—" },
                ].map((s) => (
                  <div key={s.label} className="bg-card px-3.5 py-3">
                    <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{s.label}</div>
                    <div className="mt-1 text-[15px] font-semibold text-foreground">{s.value}</div>
                  </div>
                ))}
              </div>

              {/* Tariffs */}
              <section aria-label="Product tariffs">
                <h3 className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em] text-primary">
                  <Percent className="h-3.5 w-3.5" aria-hidden /> Tariffs by product
                </h3>
                <p className="mt-2 text-[12.5px] text-muted-foreground">
                  Applied (AHS) simple average per HS section{appliedTotal ? ` — ${appliedTotal.year} profile, all-products average ${fmtPct(appliedTotal.value)}` : ""}.
                </p>
                <div className="mt-3 space-y-1.5">
                  {data.tariffs.sections.length === 0 && (
                    <p className="text-[12.5px] text-muted-foreground">No section-level tariff profile yet for this jurisdiction.</p>
                  )}
                  {data.tariffs.sections.map((s) => {
                    const max = Math.max(...data.tariffs.sections.map((x) => x.value), 1);
                    return (
                      <div key={s.productCode} className="flex items-center gap-3">
                        <span className="w-[130px] shrink-0 truncate text-[12px] text-muted-foreground">{s.productName ?? s.productCode}</span>
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                          <div className="h-full rounded-full bg-gradient-to-r from-primary/70 to-primary" style={{ width: `${Math.min(100, (s.value / max) * 100)}%` }} />
                        </div>
                        <span className="w-12 shrink-0 text-right font-mono text-[12px] text-foreground">{fmtPct(s.value)}</span>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Taxes */}
              <section aria-label="Consumption taxes">
                <h3 className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em] text-primary">
                  <Landmark className="h-3.5 w-3.5" aria-hidden /> VAT / GST on imports
                </h3>
                <div className="mt-3 flex flex-wrap gap-2">
                  <span className="rounded-lg border border-border bg-muted/50 px-3 py-1.5 text-[13px] text-foreground">
                    Standard rate <span className="font-semibold text-primary">{data.taxes.currentStandardRate != null ? fmtPct(data.taxes.currentStandardRate) : "—"}</span>
                  </span>
                  {data.taxes.rules.filter((r) => r.rateType !== "standard" && r.rateType !== "zero").slice(0, 3).map((r) => (
                    <span key={`${r.rateType}-${r.rate}`} className="rounded-lg border border-border px-3 py-1.5 text-[12px] text-muted-foreground">
                      {r.rateType} {fmtPct(r.rate)}
                    </span>
                  ))}
                </div>
              </section>

              {/* Needs */}
              <section aria-label="Import needs">
                <h3 className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em] text-primary">
                  <TrendingUp className="h-3.5 w-3.5" aria-hidden /> What this market imports
                </h3>
                {data.needs.year && (
                  <p className="mt-2 text-[12.5px] text-muted-foreground">
                    {data.needs.year} imports ≈ <span className="text-foreground">{fmtUsd((data.needs.importsTotalUsd1000 ?? 0) * 1000)}</span>
                    {data.needs.exportsTotalUsd1000 != null && <> · exports ≈ <span className="text-foreground">{fmtUsd(data.needs.exportsTotalUsd1000 * 1000)}</span></>}
                  </p>
                )}
                <div className="mt-3 space-y-1.5">
                  {data.needs.topImportSections.slice(0, 8).map((n) => {
                    const max = Math.max(...data.needs.topImportSections.map((x) => x.valueUsd1000), 1);
                    return (
                      <div key={n.productCode} className="flex items-center gap-3">
                        <span className="w-[130px] shrink-0 truncate text-[12px] text-muted-foreground">{n.productName ?? n.productCode}</span>
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                          <div className="h-full rounded-full bg-gradient-to-r from-emerald-400/60 to-emerald-400" style={{ width: `${Math.min(100, (n.valueUsd1000 / max) * 100)}%` }} />
                        </div>
                        <span className="w-14 shrink-0 text-right font-mono text-[12px] text-foreground">{fmtUsd(n.valueUsd1000 * 1000)}</span>
                      </div>
                    );
                  })}
                  {data.needs.topImportSections.length === 0 && (
                    <p className="text-[12.5px] text-muted-foreground">No import profile yet for this jurisdiction.</p>
                  )}
                </div>
              </section>

              {/* Treaties */}
              <section aria-label="Treaty memberships">
                <h3 className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em] text-primary">
                  <FileText className="h-3.5 w-3.5" aria-hidden /> Treaty memberships
                </h3>
                <p className="mt-2 text-[12.5px] text-muted-foreground">
                  {data.corridors.treatyPartnerCount} preferential corridor partners across {data.treaties.length}+ listed agreements.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {data.treaties.slice(0, 10).map((t) => (
                    <span key={t.destaNumber} className="rounded-lg border border-border bg-card/60 px-2.5 py-1.5 text-[11.5px] text-muted-foreground">
                      {t.name.length > 42 ? `${t.name.slice(0, 42)}…` : t.name}
                      {t.entryForceYear ? <span className="ml-1.5 font-mono text-[10px] text-primary">{t.entryForceYear}</span> : null}
                    </span>
                  ))}
                </div>
              </section>
            </div>
          )}
        </div>
      </motion.aside>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// PANEL 2 — Corridor lookup
// ═══════════════════════════════════════════════════════════════════════════

const SECTION_OPTIONS = [
  { code: "", label: "All products" },
  { code: "01-05_Animal", label: "Animal products" },
  { code: "06-15_Vegetable", label: "Vegetable products" },
  { code: "16-24_FoodProd", label: "Food products" },
  { code: "27-27_Fuels", label: "Fuels" },
  { code: "28-38_Chemicals", label: "Chemicals" },
  { code: "50-63_TextCloth", label: "Textiles & clothing" },
  { code: "72-83_Metals", label: "Metals" },
  { code: "84-85_MachElec", label: "Machinery & electrical" },
  { code: "86-89_Transport", label: "Transportation" },
];

function CountryPicker({ label, value, onChange, options }: {
  label: string; value: string; onChange: (v: string) => void; options: Array<{ iso3: string; name: string }>;
}) {
  return (
    <label className="flex-1">
      <span className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{label}</span>
      <div className="relative">
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-label={label}
          className="h-11 w-full appearance-none rounded-lg border border-border bg-card px-4 pr-9 text-[14px] text-foreground outline-none focus:border-primary/40 [&>option]:bg-card"
        >
          <option value="">Select jurisdiction…</option>
          {options.map((o) => <option key={o.iso3} value={o.iso3}>{o.iso3} — {o.name}</option>)}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
      </div>
    </label>
  );
}

function CorridorPanel() {
  const [options, setOptions] = useState<Array<{ iso3: string; name: string }>>([]);
  const [from, setFrom] = useState("EGY");
  const [to, setTo] = useState("DEU");
  const [product, setProduct] = useState("");
  const [result, setResult] = useState<CorridorResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    api<{ countries: Array<{ iso3: string; name: string; unMember: boolean }> }>("/api/sgtx/global-trade/countries?pageSize=300&sort=name&unMember=true")
      .then((r) => setOptions(r.countries.filter((c) => c.unMember).map((c) => ({ iso3: c.iso3, name: c.name }))))
      .catch(() => {});
  }, []);

  const run = useCallback(() => {
    if (!/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to)) return;
    const params = new URLSearchParams({ from, to });
    if (product) params.set("product", product);
    // setState inside the async continuation (not synchronously in an effect body)
    Promise.resolve().then(() => { setErr(null); setLoading(true); }).then(() =>
      api<CorridorResult>(`/api/sgtx/global-trade/lookup?${params}`)
        .then(setResult)
        .catch((e) => setErr(e.message))
        .finally(() => setLoading(false)),
    );
  }, [from, to, product]);

  useEffect(() => { run(); }, [run]);

  const c = result?.corridor;

  return (
    <div>
      {/* Form */}
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card/60 p-4 sm:flex-row sm:items-end">
        <CountryPicker label="Exporter →" value={from} onChange={setFrom} options={options} />
        <div className="hidden pb-3 text-primary sm:block"><ArrowRight className="h-4 w-4" aria-hidden /></div>
        <CountryPicker label="Importer" value={to} onChange={setTo} options={options} />
        <label className="sm:w-[190px]">
          <span className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Product</span>
          <div className="relative">
            <select
              value={product}
              onChange={(e) => setProduct(e.target.value)}
              aria-label="Product section"
              className="h-11 w-full appearance-none rounded-lg border border-border bg-card px-3 pr-9 text-[13.5px] text-foreground outline-none focus:border-primary/40 [&>option]:bg-card"
            >
              {SECTION_OPTIONS.map((o) => <option key={o.code} value={o.code}>{o.label}</option>)}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          </div>
        </label>
      </div>

      {err && (
        <div className="mt-4 flex items-center gap-2 rounded-lg border border-amber-400/20 bg-amber-400/5 px-4 py-3 text-[13px] text-amber-700">
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden /> {err}
        </div>
      )}

      {loading && !c && (
        <div className="mt-4 flex items-center gap-2 py-12 text-[14px] text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Reading corridor intelligence…
        </div>
      )}

      {c && (
        <div className="mt-4 space-y-4">
          {/* Verdict */}
          <div className={`rounded-xl border p-4 ${c.preferentialTreatment.eligible ? "border-emerald-400/25 bg-emerald-400/[0.05]" : "border-border bg-card/60"}`}>
            <div className="flex items-start gap-3">
              {c.preferentialTreatment.eligible
                ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" aria-hidden />
                : <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />}
              <div>
                <div className="text-[14.5px] font-semibold text-foreground">
                  {c.preferentialTreatment.eligible
                    ? `Preferential treatment — ${c.preferentialTreatment.strongest.replace(/_/g, " ")}`
                    : "No preferential treaty — WTO MFN rates apply"}
                </div>
                <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">{c.preferentialTreatment.note}</p>
              </div>
            </div>
          </div>

          {/* Two sides */}
          <div className="grid gap-3 sm:grid-cols-2">
            {[{ side: "from", j: c.from, t: c.tariffs.fromSide, role: "Exporter" },
              { side: "to", j: c.to, t: c.tariffs.toSide, role: "Importer" }].map(({ side, j, t, role }) => (
              <div key={side} className="rounded-xl border border-border bg-card/60 p-4">
                <div className="flex items-center gap-2.5">
                  <span className="text-xl" aria-hidden>{j.flagEmoji ?? "🌐"}</span>
                  <div className="flex-1">
                    <div className="text-[15px] font-semibold text-foreground">{j.name}</div>
                    <div className="font-mono text-[10.5px] text-muted-foreground">{j.iso3} · {role} · {j.region ?? "—"}</div>
                  </div>
                  {j.wtoMember && <span className="rounded border border-primary/30 bg-primary/10 px-1.5 py-0.5 font-mono text-[9px] uppercase text-primary">WTO</span>}
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 border-t border-border/60 pt-3 text-[11px]">
                  <div>
                    <div className="text-muted-foreground">Applied tariff</div>
                    <div className="mt-0.5 text-[14px] font-semibold text-foreground">{fmtPct(t.appliedSimpleAvg?.value)}</div>
                    <div className="font-mono text-[9.5px] text-muted-foreground">{t.appliedSimpleAvg?.year ?? ""}</div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">MFN bound</div>
                    <div className="mt-0.5 text-[14px] font-semibold text-foreground">{fmtPct(t.mfnSimpleAvg?.value)}</div>
                    <div className="font-mono text-[9.5px] text-muted-foreground">{t.mfnSimpleAvg?.year ?? ""}</div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">VAT / GST</div>
                    <div className="mt-0.5 text-[14px] font-semibold text-foreground">{fmtPct(j.vatGst)}</div>
                    <div className="font-mono text-[9.5px] text-muted-foreground">import-side</div>
                  </div>
                </div>
                <div className="mt-2 text-[11px] text-muted-foreground">
                  Market import need {j.needYear ? `(${j.needYear})` : ""}: <span className="text-muted-foreground">{fmtUsd((j.importNeedUsd1000 ?? 0) * 1000)}</span> · GDP <span className="text-muted-foreground">{fmtUsd(j.macro?.gdpUsd)}</span>
                </div>
              </div>
            ))}
          </div>

          {/* Binding treaties */}
          {c.treaties.length > 0 && (
            <div className="rounded-xl border border-border bg-card/60 p-4">
              <h4 className="font-mono text-[11px] uppercase tracking-[0.18em] text-primary">Treaties binding this corridor</h4>
              <ul className="mt-3 space-y-2">
                {c.treaties.map((t, i) => (
                  <li key={`${t.treatyName}-${i}`} className="flex flex-wrap items-center gap-2 text-[12.5px] text-muted-foreground">
                    <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-primary">{t.relationType.replace(/_/g, " ")}</span>
                    <span className="text-foreground">{t.treatyName ?? "Treaty"}</span>
                    {t.entryForceYear && <span className="font-mono text-[10.5px] text-muted-foreground">in force {t.entryForceYear}</span>}
                    {t.wtoListed && <span className="rounded border border-border px-1.5 py-0.5 font-mono text-[9px] uppercase text-muted-foreground">WTO-listed</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// PANEL 3 — Treaties
// ═══════════════════════════════════════════════════════════════════════════

function TreatiesPanel() {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<TreatyRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({ page: String(page), pageSize: "12" });
    if (q.trim()) params.set("q", q.trim());
    const t = setTimeout(() => {
      setLoading(true);
      api<{ treaties: TreatyRow[]; count: number }>(`/api/sgtx/global-trade/treaties?${params}`)
        .then((r) => { if (!cancelled) { setRows(r.treaties ?? []); setTotal(r.count ?? 0); } })
        .catch(() => {})
        .finally(() => { if (!cancelled) setLoading(false); });
    }, 220);
    return () => { cancelled = true; clearTimeout(t); };
  }, [q, page]);

  const pages = Math.max(1, Math.ceil(total / 12));

  return (
    <div>
      <label className="relative block max-w-md">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <input
          value={q}
          onChange={(e) => { setQ(e.target.value); setPage(1); }}
          placeholder="Search treaties — EU–Egypt, USMCA, Mercosur…"
          aria-label="Search treaties"
          className="h-11 w-full rounded-lg border border-border bg-card pl-10 pr-4 text-[14px] text-foreground placeholder:text-muted-foreground/70 outline-none focus:border-primary/40"
        />
      </label>

      <div className="mt-5 space-y-2">
        {loading && rows.length === 0
          ? Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-16 animate-pulse rounded-xl border border-border/60 bg-card/60" />)
          : rows.map((t) => (
              <div key={t.destaNumber} className="rounded-xl border border-border bg-card/60 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[10.5px] text-primary">#{t.destaNumber}</span>
                  <span className="text-[14.5px] font-semibold text-foreground">{t.name}</span>
                  {t.wtoListed && (
                    <span className="rounded border border-primary/30 bg-primary/10 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-primary">WTO-listed</span>
                  )}
                  {t.entryForceYear && (
                    <span className="ml-auto font-mono text-[11px] text-muted-foreground">in force {t.entryForceYear}</span>
                  )}
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-muted-foreground">
                  <span>{t.memberCount} members</span>
                  {t.regioncon && <span>region: {t.regioncon}</span>}
                  <span className="font-mono">DESTA {t.destaNumber}</span>
                  <span className="text-muted-foreground">
                    {t.members.slice(0, 6).join(", ")}{t.members.length > 6 ? ` +${t.members.length - 6} more` : ""}
                  </span>
                </div>
              </div>
            ))}
        {!loading && rows.length === 0 && (
          <div className="rounded-xl border border-border/60 bg-card/60 p-8 text-center text-[14px] text-muted-foreground">
            No treaties match this search.
          </div>
        )}
      </div>

      {pages > 1 && (
        <div className="mt-5 flex items-center justify-between">
          <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-border px-4 text-[13px] text-muted-foreground disabled:opacity-40">
            <ArrowLeft className="h-4 w-4" aria-hidden /> Prev
          </button>
          <span className="font-mono text-[12px] text-muted-foreground">page {page} / {pages} — {fmtNum(total)} treaties</span>
          <button onClick={() => setPage((p) => Math.min(pages, p + 1))} disabled={page >= pages}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-border px-4 text-[13px] text-muted-foreground disabled:opacity-40">
            Next <ArrowRight className="h-4 w-4" aria-hidden />
          </button>
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// PANEL 4 — Sources
// ═══════════════════════════════════════════════════════════════════════════

function SourcesPanel() {
  const [rows, setRows] = useState<SourceRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api<{ sources: SourceRow[] }>("/api/sgtx/global-trade/sources")
      .then((r) => setRows(r.sources ?? []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const statusIcon = (s: string | null) => {
    if (s === "OK" || s === "PARTIAL") return <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" aria-hidden />;
    if (s === "FAILED") return <AlertTriangle className="h-3.5 w-3.5 text-amber-400" aria-hidden />;
    return <RefreshCw className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />;
  };

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-400/25 bg-emerald-400/[0.05] px-4 py-3">
        <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden />
        <p className="text-[13px] text-muted-foreground">
          Every source is <span className="text-foreground">free forever</span> — no API key, no registration,
          and <span className="text-foreground">no billing details ever required or requested</span>.
        </p>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {loading
          ? Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-36 animate-pulse rounded-xl border border-border/60 bg-card/60" />)
          : rows.map((s) => (
              <div key={s.key} className="flex flex-col gap-2.5 rounded-xl border border-border bg-card/60 p-4">
                <div className="flex items-center gap-2.5">
                  <BookOpen className="h-4 w-4 shrink-0 text-primary" aria-hidden />
                  <span className="flex-1 text-[14.5px] font-semibold text-foreground">{s.name}</span>
                  <span className="rounded border border-border px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-muted-foreground">{s.kind}</span>
                </div>
                <p className="text-[12px] leading-relaxed text-muted-foreground">{s.coverageNotes}</p>
                <div className="flex flex-wrap items-center gap-2 text-[10.5px] text-muted-foreground">
                  <span className="rounded bg-muted px-1.5 py-0.5">{s.category}</span>
                  {s.cadenceLabel && <span className="rounded bg-muted px-1.5 py-0.5">{s.cadenceLabel}</span>}
                </div>
                <div className="mt-auto flex items-center justify-between border-t border-border/60 pt-2.5 text-[11px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    {statusIcon(s.lastSyncStatus)}
                    {s.lastSyncStatus === "NEVER" || !s.lastSyncStatus ? "never synced"
                      : `${s.lastSyncStatus ?? "—"} · ${fmtNum(s.lastSyncRows)} rows`}
                  </span>
                  <span>{s.license ?? "free open data"}</span>
                </div>
              </div>
            ))}
      </div>
    </div>
  );
}
