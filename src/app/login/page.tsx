"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// /login route — SGTX Authentication (SGTX BRAND 2026 — azure/navy token theme)
// ═════════════════════════════════════════════════════════════════════════════════
//
// Re-skinned to the unified brand token system: the .bg-space canvas + hairline
// grid are painted once by the root layout; ink = text-foreground, CTA = azure
// bg-primary, secondary surfaces = bg-card/border-border. Auth flow untouched.
//   - Left column: marketing copy + 4 feature items
//   - Right column: glass-panel login card with 3 tabs (Email/GTID, SSO, API Access)
//   - Email/GTID input + Password input with eye toggle + azure "Sign In" button
//   - "Sign in with Passkey" secondary button (fingerprint icon)
//   - Security banner + footer with trust badges (Ed25519, WasmEdge+OPA, Loom, 24/7)
//
// KEEPS the existing auth flow: setSession, demoLogin function, redirect to ?next
// KEEPS the demo portal buttons (trader-buyer, trader-seller, lsp, ship, etc.) but
// styled as secondary buttons below the form.

import { useState, useEffect } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { setSession, fetchWithAuth } from "@/lib/cockpit/session";
import { useCockpitLocale } from "@/lib/cockpit/use-locale";
import {
  AlertTriangle, Loader2, Mail, Lock, Eye, EyeOff, ArrowRight,
  Fingerprint, ShieldCheck, CheckCircle2, ChevronRight, KeyRound, Code2,
} from "lucide-react";
import { SgtxLogo, SgtxWordmark } from "@/components/sgtx/SgtxLogo";

// Demo portals — used by the demo-login endpoint for non-production pilots.
const DEMO_PORTALS = [
  { id: "trader-buyer", label: "Trader · Buyer", desc: "European Importer GmbH" },
  { id: "trader-seller", label: "Trader · Seller", desc: "Strawberry Export Co." },
  { id: "lsp", label: "Logistics Provider", desc: "Delta Freight" },
  { id: "ship", label: "Shipping Line", desc: "Maersk Levant" },
  { id: "lab", label: "Laboratory", desc: "Cairo Analytical" },
  { id: "qc", label: "Quality Control", desc: "Nile Quality" },
  { id: "cbr", label: "Customs Broker", desc: "Pyramid Customs" },
  { id: "bank", label: "Bank · Financier", desc: "Commercial International Bank" },
  { id: "pfi", label: "Private Financier", desc: "Sovereign Capital" },
  { id: "gov", label: "Government", desc: "Egyptian Customs Authority" },
  { id: "admin", label: "Platform Admin", desc: "Platform Admin" },
  { id: "marketplace-partner", label: "Marketplace Partner", desc: "Marketplace Partner" },
];

// Left-column feature items — icon tiles run the brand ramp (azure → cyan →
// violet → neutral) using theme tokens only (primary / chart-5 / chart-2 / muted).
const LEFT_FEATURES = [
  { icon: ShieldCheck, label: "Sovereign Governed", desc: "Every action signed with Ed25519, validated by OPA + WasmEdge.", tile: "bg-primary/10 border-primary/25", ink: "text-primary" },
  { icon: Lock,        label: "Non-Custodial by Design", desc: "We never hold funds, documents, or your private keys.", tile: "bg-chart-5/10 border-chart-5/25", ink: "text-chart-5" },
  { icon: KeyRound,    label: "AI-Powered Intelligence", desc: "Multi-provider LLM with zero vendor lock-in.", tile: "bg-chart-2/10 border-chart-2/25", ink: "text-chart-2" },
  { icon: Code2,       label: "Zero-Cost Stack", desc: "Open standards only — no per-seat or per-API fees.", tile: "bg-muted border-border", ink: "text-muted-foreground" },
];

// Footer trust badges
const TRUST_BADGES = [
  { label: "Ed25519",       sub: "Signatures" },
  { label: "WasmEdge + OPA", sub: "Policy Engine" },
  { label: "Loom",           sub: "Audit Ledger" },
  { label: "24/7",           sub: "Governed" },
];

// Tabs
type AuthTab = "email" | "sso" | "api";

export default function LoginPage() {
  const search = useSearchParams();
  const router = useRouter();
  const next = search.get("next") || "/home";
  const { t, dir } = useCockpitLocale();

  const [tab, setTab] = useState<AuthTab>("email");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [demoLoading, setDemoLoading] = useState<string | null>(null);
  const [showDemo, setShowDemo] = useState(false);
  const [recoveryLoading, setRecoveryLoading] = useState(false);

  // If already authenticated, redirect away.
  useEffect(() => {
    const token = document.cookie.match(/sgtx-session=([^;]+)/);
    if (token) {
      window.location.href = next;
    }
  }, [next]);

  // AUDIT-FIX (dead link): "Forgot Password?" was an href="#" link that went
  // nowhere. It now calls the REAL recovery endpoint (POST /api/v1/auth/recovery)
  // with whatever email/GTID the visitor typed, and toasts the honest result.
  async function forgotPassword() {
    const value = email.trim();
    if (!value) {
      toast.error("Enter your email or GTID first, then tap Forgot Password");
      return;
    }
    setRecoveryLoading(true);
    try {
      const isGtid = /^SGTX-/i.test(value);
      const res = await fetchWithAuth("/api/v1/auth/recovery", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(isGtid ? { gtid: value } : { email: value }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok) {
        toast.success(data?.message || "Recovery instructions sent if account exists");
      } else {
        toast.error(`Recovery failed (HTTP ${res.status}): ${data?.error ?? "try again"}`);
      }
    } catch (err: any) {
      toast.error(err?.message || "Network error. Please try again.");
    } finally {
      setRecoveryLoading(false);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!email || !password) {
      setError("Email and password are required.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Login failed.");
        return;
      }
      setSession(data.session_token, 60 * 60);
      window.location.href = next;
    } catch (err: any) {
      setError(err?.message || "Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function demoLogin(portalId: string) {
    setDemoLoading(portalId);
    setError(null);
    try {
      const res = await fetch("/api/v1/auth/demo-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ portal_id: portalId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Demo login failed.");
        return;
      }
      setSession(data.session_token, 60 * 60);
      window.location.href = next;
    } catch (err: any) {
      setError(err?.message || "Network error.");
    } finally {
      setDemoLoading(null);
    }
  }

  return (
    <div dir={dir} className="relative min-h-screen text-foreground overflow-y-auto">
      {/* Backdrop (.bg-space blue-tinted canvas + .grid-overlay hairline grid) is
          painted once by the root layout for every route — no route-level layers. */}

      <div className="relative min-h-screen flex flex-col z-10">
        {/* Top mini-nav */}
        <header className="px-4 sm:px-6 pt-6">
          <div className="max-w-7xl mx-auto flex items-center justify-between">
            <Link href="/" className="flex items-center gap-2.5 group">
              <SgtxLogo size={36} animated={false} />
              <SgtxWordmark className="h-5" />
            </Link>
            <Link
              href="/join"
              className="text-[12px] text-muted-foreground hover:text-foreground transition inline-flex items-center gap-1.5"
            >
              New to SGTX? <span className="text-primary font-medium">Create an account</span>
              <ChevronRight className="w-3 h-3" aria-hidden />
            </Link>
          </div>
        </header>

        {/* Main split layout */}
        <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-8 sm:py-12">
          <div className="w-full max-w-7xl grid lg:grid-cols-2 gap-10 lg:gap-16 items-center">
            {/* ═══ Left column — marketing copy ═══ */}
            <div className="animate-fade-up max-w-xl">
              <div className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] bg-secondary/60 border border-border text-muted-foreground backdrop-blur-sm mb-5">
                <span className="status-dot" aria-hidden />
                Sovereign Authentication · Ed25519 · Zero Custody
              </div>
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-[1.1] text-foreground">
                Access the{" "}
                <span className="text-primary">Sovereign</span>{" "}
                Operating System for Global Trade Execution
              </h1>
              <p className="mt-5 text-sm sm:text-base text-muted-foreground leading-relaxed">
                One identity. Twelve institutional roles. Every login signed, every
                session governed, every jurisdiction respected.
              </p>

              <div className="mt-8 grid sm:grid-cols-2 gap-3">
                {LEFT_FEATURES.map((f) => (
                  <div
                    key={f.label}
                    className="bg-card border border-border rounded-xl shadow-sm p-4 flex items-start gap-3 transition-all duration-300 hover:border-primary/30 hover:shadow-md hover:-translate-y-0.5"
                  >
                    <div className={`shrink-0 w-9 h-9 rounded-lg flex items-center justify-center border ${f.tile}`}>
                      <f.icon className={`w-4 h-4 ${f.ink}`} aria-hidden />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[12px] font-semibold text-foreground">{f.label}</div>
                      <div className="text-[11px] text-muted-foreground mt-0.5 leading-snug">{f.desc}</div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-6 flex items-center gap-3 text-[11px] text-muted-foreground">
                <Lock className="w-3.5 h-3.5" aria-hidden />
                <span>Non-custodial · We never hold your funds, documents, or keys.</span>
              </div>
            </div>

            {/* ═══ Right column — login card ═══ */}
            <div className="animate-scale-in lg:animate-delay-200">
              <div className="glass-panel rounded-2xl p-6 sm:p-8 max-w-md mx-auto">
                {/* Heading */}
                <div className="mb-5">
                  <h2 className="text-2xl font-bold text-foreground">Welcome Back</h2>
                  <p className="text-[12px] text-muted-foreground mt-1">Sign in securely to your sovereign workspace.</p>
                </div>

                {/* Tabs */}
                <div className="flex items-center gap-1 p-1 rounded-lg bg-muted border border-border mb-5">
                  <button
                    onClick={() => setTab("email")}
                    className={`flex-1 py-2 px-3.5 rounded-lg text-[13px] font-medium cursor-pointer border transition ${
                      tab === "email"
                        ? "bg-primary/10 border-primary/30 text-primary"
                        : "border-transparent text-muted-foreground hover:text-foreground hover:bg-secondary/70"
                    }`}
                  >
                    Email / GTID
                  </button>
                  <button
                    onClick={() => setTab("sso")}
                    className={`flex-1 py-2 px-3.5 rounded-lg text-[13px] font-medium cursor-pointer border transition ${
                      tab === "sso"
                        ? "bg-primary/10 border-primary/30 text-primary"
                        : "border-transparent text-muted-foreground hover:text-foreground hover:bg-secondary/70"
                    }`}
                  >
                    SSO Login
                  </button>
                  <button
                    onClick={() => setTab("api")}
                    className={`flex-1 py-2 px-3.5 rounded-lg text-[13px] font-medium cursor-pointer border transition ${
                      tab === "api"
                        ? "bg-primary/10 border-primary/30 text-primary"
                        : "border-transparent text-muted-foreground hover:text-foreground hover:bg-secondary/70"
                    }`}
                  >
                    API Access
                  </button>
                </div>

                {/* ── Email / GTID form ── */}
                {tab === "email" && (
                  <form onSubmit={submit} className="space-y-4">
                    <div>
                      <label htmlFor="email" className="block text-[11px] font-medium text-foreground/80 mb-1.5">
                        Email or GTID
                      </label>
                      <div className="relative">
                        <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden />
                        <input
                          id="email"
                          type="text"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="you@company.com or SGTX-EG-TRD-..."
                          autoComplete="email"
                          disabled={loading}
                          className="w-full h-11 pl-10 pr-3 rounded-lg text-sm outline-none bg-card border border-input text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-ring transition"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label htmlFor="password" className="block text-[11px] font-medium text-foreground/80">
                          Password
                        </label>
                        <button
                          type="button"
                          onClick={forgotPassword}
                          disabled={recoveryLoading}
                          className="text-[11px] text-primary hover:text-primary/80 transition disabled:opacity-50"
                        >
                          {recoveryLoading ? "Sending…" : "Forgot Password?"}
                        </button>
                      </div>
                      <div className="relative">
                        <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden />
                        <input
                          id="password"
                          type={showPassword ? "text" : "password"}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="••••••••"
                          autoComplete="current-password"
                          disabled={loading}
                          className="w-full h-11 pl-10 pr-10 rounded-lg text-sm outline-none bg-card border border-input text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-ring transition"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((s) => !s)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground/80 transition"
                          aria-label={showPassword ? "Hide password" : "Show password"}
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    {error && (
                      <div
                        className="flex items-start gap-2 p-3 rounded-lg bg-rose-50 border border-rose-200 text-[12px] text-rose-700"
                        role="alert"
                      >
                        <AlertTriangle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" aria-hidden />
                        <span>{error}</span>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={loading}
                      aria-busy={loading}
                      className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-lg text-sm font-semibold bg-primary text-primary-foreground hover:bg-primary/90 transition disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      {loading ? (
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden />
                      ) : (
                        <>
                          Sign In
                          <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-white/15">
                            <ArrowRight className="w-3 h-3" aria-hidden />
                          </span>
                        </>
                      )}
                    </button>

                    {/* Divider */}
                    <div className="flex items-center gap-3 py-1">
                      <div className="flex-1 h-px bg-border" />
                      <span className="text-[10px] text-muted-foreground uppercase tracking-wider">or</span>
                      <div className="flex-1 h-px bg-border" />
                    </div>

                    {/* Passkey */}
                    <button
                      type="button"
                      className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-lg text-sm font-medium bg-card border border-border text-foreground hover:border-primary/50 hover:bg-secondary/60 transition shadow-sm"
                    >
                      <Fingerprint className="w-4 h-4 text-primary" aria-hidden />
                      Sign in with Passkey
                    </button>

                    <p className="text-center text-[11px] text-muted-foreground pt-1">
                      New to SGTX?{" "}
                      <Link href="/join" className="text-primary hover:text-primary/80 font-medium">
                        Create an account
                      </Link>
                      {" · "}
                      <Link href="/join?portal=importer" className="text-primary hover:text-primary/80 font-medium">
                        Join as Importer
                      </Link>
                      {" · "}
                      <Link href="/join?portal=exporter" className="text-primary hover:text-primary/80 font-medium">
                        Join as Exporter
                      </Link>
                    </p>
                    {/* PORTAL WIZARDS — every portal has its individual onboarding
                        wizard (/join?portal={key}); the picker navigates directly. */}
                    <div className="pt-1 pb-1">
                      <label
                        htmlFor="join-portal-picker"
                        className="block text-[11px] text-muted-foreground mb-1.5"
                      >
                        Join your portal’s wizard:
                      </label>
                      <select
                        id="join-portal-picker"
                        defaultValue=""
                        onChange={(e) => {
                          const key = e.target.value;
                          if (key) router.push(`/join?portal=${key}`);
                        }}
                        className="w-full h-10 px-3 rounded-lg text-[12px] outline-none bg-card border border-border text-foreground focus:border-primary focus:ring-2 focus:ring-ring transition cursor-pointer"
                      >
                        <option value="" disabled>
                          Select your role — 12 portals…
                        </option>
                        <option value="trader-buyer">Importer — Buyer portal</option>
                        <option value="trader-seller">Exporter — Seller portal</option>
                        <option value="lsp">Logistics Service Provider</option>
                        <option value="ship">Ocean Carrier</option>
                        <option value="lab">Testing Laboratory</option>
                        <option value="qc">Pre-shipment Inspection (QC)</option>
                        <option value="cbr">Customs Broker</option>
                        <option value="bank">Trade Finance Bank</option>
                        <option value="pfi">Private Financier</option>
                        <option value="gov">Government Regulator</option>
                        <option value="admin">Platform Admin (multisig)</option>
                        <option value="marketplace-partner">Marketplace Partner</option>
                      </select>
                    </div>
                  </form>
                )}

                {/* ── SSO tab ── */}
                {tab === "sso" && (
                  <div className="space-y-3">
                    <p className="text-[12px] text-muted-foreground mb-2">
                      Federated single sign-on for enterprise tenants.
                    </p>
                    {["Microsoft Entra ID", "Okta Workforce", "Google Workspace", "SAML 2.0 Custom"].map((p) => (
                      <button
                        key={p}
                        className="w-full h-11 inline-flex items-center justify-between gap-2 rounded-lg text-sm font-medium px-4 bg-card border border-border text-foreground hover:border-primary/50 hover:bg-secondary/60 transition shadow-sm"
                      >
                        <span className="flex items-center gap-2">
                          <KeyRound className="w-4 h-4 text-muted-foreground" aria-hidden />
                          {p}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 text-muted-foreground" aria-hidden />
                      </button>
                    ))}
                    <p className="text-[11px] text-muted-foreground pt-2 text-center">
                      Contact your SGTX administrator to configure SSO.
                    </p>
                  </div>
                )}

                {/* ── API Access tab ── */}
                {tab === "api" && (
                  <div className="space-y-4">
                    <p className="text-[12px] text-muted-foreground mb-2">
                      Generate or rotate API keys for headless integrations.
                    </p>
                    <div>
                      <label htmlFor="apikey" className="block text-[11px] font-medium text-foreground/80 mb-1.5">
                        API Key
                      </label>
                      <div className="relative">
                        <Code2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden />
                        <input
                          id="apikey"
                          type="password"
                          placeholder="sk_live_sgtx_..."
                          className="w-full h-11 pl-10 pr-3 rounded-lg text-sm outline-none bg-card border border-input text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-ring transition font-mono"
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-lg text-sm font-semibold bg-primary text-primary-foreground hover:bg-primary/90 transition disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      Authenticate
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden />
                    </button>
                    <p className="text-[11px] text-muted-foreground text-center">
                      Keys are scoped per tenant and signed with Ed25519.
                    </p>
                  </div>
                )}

                {/* Security banner */}
                <div className="mt-6 p-3 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <CheckCircle2 className="w-4 h-4 text-primary shrink-0" aria-hidden />
                    <div className="min-w-0">
                      <div className="text-[12px] font-semibold text-foreground">Secure. Private. Governed.</div>
                      <div className="text-[10px] text-muted-foreground truncate">
                        Every login signed · every session audited
                      </div>
                    </div>
                  </div>
                  <Link href="/verify" className="text-[11px] text-primary hover:text-primary/80 shrink-0">
                    View Details →
                  </Link>
                </div>

                {/* Demo logins toggle */}
                <div className="mt-5 border-t border-border pt-4">
                  <button
                    type="button"
                    onClick={() => setShowDemo((s) => !s)}
                    className="w-full text-[11px] text-muted-foreground hover:text-foreground transition inline-flex items-center justify-between"
                  >
                    <span className="uppercase tracking-wider font-semibold">
                      Demo Portals {showDemo ? "(hide)" : "(show)"}
                    </span>
                    <ChevronRight
                      className={`w-3.5 h-3.5 transition-transform ${showDemo ? "rotate-90" : ""}`}
                      aria-hidden
                    />
                  </button>
                  {showDemo && (
                    <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-1.5 animate-fade-in">
                      {DEMO_PORTALS.map((p) => (
                        <button
                          key={p.id}
                          onClick={() => demoLogin(p.id)}
                          disabled={!!demoLoading}
                          aria-label={`${p.label} — ${p.desc}`}
                          className="text-start p-2.5 rounded-md bg-card border border-border text-muted-foreground shadow-sm transition hover:border-primary/40 hover:bg-secondary/60 disabled:opacity-50 min-h-[44px]"
                        >
                          <div className="text-[12px] font-medium text-foreground">{p.label}</div>
                          <div className="text-[10px] text-muted-foreground mt-0.5 truncate">{p.desc}</div>
                        </button>
                      ))}
                    </div>
                  )}
                  {demoLoading && (
                    <p
                      className="mt-3 text-[11px] text-muted-foreground flex items-center gap-2"
                      role="status"
                      aria-live="polite"
                    >
                      <Loader2 className="w-3 h-3 animate-spin" aria-hidden /> Signing in {demoLoading}…
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </main>

        {/* ═══ Footer ═══ */}
        <footer className="px-4 sm:px-6 pb-6 pt-4 mt-auto">
          <div className="max-w-7xl mx-auto">
            <div className="h-px bg-gradient-to-r from-transparent via-primary/40 to-transparent mb-4" />
            {/* Trust badges */}
            <div className="flex flex-wrap items-center justify-center gap-2 mb-3">
              {TRUST_BADGES.map((b) => (
                <span key={b.label} className="inline-flex flex-wrap max-w-full items-center gap-1.5 rounded-full px-3 py-1.5 text-[10px] bg-secondary/60 border border-border text-muted-foreground backdrop-blur-sm">
                  <CheckCircle2 className="w-3 h-3 text-primary" aria-hidden />
                  <span className="font-semibold text-foreground/80">{b.label}</span>
                  <span className="text-muted-foreground">· {b.sub}</span>
                </span>
              ))}
            </div>
            <div className="flex flex-col sm:flex-row items-center justify-between gap-2 text-[10px] text-muted-foreground">
              <span>SGTX · Sovereign Governed Trade Execution · {t("footer.nonCustodial")}</span>
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center rounded-full px-2 py-1 text-[10px] bg-secondary/60 border border-border text-muted-foreground backdrop-blur-sm whitespace-nowrap">ISO 27001</span>
                <span className="inline-flex items-center rounded-full px-2 py-1 text-[10px] bg-secondary/60 border border-border text-muted-foreground backdrop-blur-sm whitespace-nowrap">GDPR Ready</span>
                <span className="inline-flex items-center rounded-full px-2 py-1 text-[10px] bg-secondary/60 border border-border text-muted-foreground backdrop-blur-sm whitespace-nowrap">FATF Aligned</span>
                <span className="inline-flex items-center rounded-full px-2 py-1 text-[10px] bg-secondary/60 border border-border text-muted-foreground backdrop-blur-sm whitespace-nowrap">Privacy by Design</span>
              </div>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
