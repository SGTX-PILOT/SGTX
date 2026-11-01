"use client";
// ═══════════════════════════════════════════════════════════════════════════════
// /verify — SGTX Public Verifier (institutional light theme)
// ═══════════════════════════════════════════════════════════════════════════════
// Public endpoint per §3.5.15 — verify any USTN or Loom hash on the immutable
// SGTX audit chain. Calls the REAL backend verification endpoints:
//   • USTN input  → GET /api/sgtx/ustn/verify?ustn=...
//   • Token input → GET /api/sgtx/governor/verify-loom?token=...
//
// P0 FIX (CERT-35): The previous implementation fabricated the Loom hash via
// Math.random() and hardcoded "VERIFIED" — a trust failure on a route branded
// "SGTX Public Verifier". This version calls the real backend and displays
// the actual verification result.
import { Shield, CheckCircle2, XCircle, Search, Loader2 } from "lucide-react";
import { useState } from "react";

type VerifyState = "idle" | "loading" | "success" | "error";
interface VerifyResult {
  type: string;
  value: string;
  status: string;
  details?: Record<string, unknown>;
  verifiedAt: string;
}

export default function VerifyPage() {
  const [query, setQuery] = useState("");
  const [state, setState] = useState<VerifyState>("idle");
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [error, setError] = useState<string>("");

  const handleVerify = async () => {
    const q = query.trim();
    if (!q) return;
    setState("loading");
    setError("");
    setResult(null);

    // Detect input type: USTNs start with "SGTX-" (various format versions);
    // anything else is treated as a Loom verification token.
    const isUstn = q.toUpperCase().startsWith("SGTX-");
    const endpoint = isUstn
      ? `/api/sgtx/ustn/verify?ustn=${encodeURIComponent(q)}`
      : `/api/sgtx/governor/verify-loom?token=${encodeURIComponent(q)}`;

    try {
      const res = await fetch(endpoint, { headers: { Accept: "application/json" } });
      const data = await res.json();

      if (!res.ok) {
        setState("error");
        setError(data?.error || `Verification failed (HTTP ${res.status})`);
        return;
      }

      // Normalize the response into a display result
      const verified = isUstn
        ? data?.exists !== false && data?.status !== "NOT_FOUND"
        : data?.valid !== false && data?.status !== "invalid";

      setState(verified ? "success" : "error");
      setResult({
        type: isUstn ? "USTN" : "Loom Token",
        value: q,
        status: verified ? "VERIFIED" : "NOT VERIFIED",
        details: data,
        verifiedAt: new Date().toISOString(),
      });
      if (!verified) {
        setError(isUstn ? "No trade found with this USTN." : "Token is invalid, revoked, or expired.");
      }
    } catch (err) {
      setState("error");
      setError(err instanceof Error ? err.message : "Network error — could not reach the verification service.");
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <div className="flex-1 flex items-center justify-center p-4">
        <div className="max-w-lg w-full p-6 rounded-2xl border border-border bg-card shadow-sm">
          <div className="flex items-center gap-2 mb-4">
            <Shield className="w-6 h-6 text-primary" aria-hidden="true" />
            <h1 className="text-xl font-bold text-foreground">SGTX Public Verifier</h1>
          </div>
          <p className="text-sm text-muted-foreground mb-4">
            Verify any USTN or Loom verification token on the immutable SGTX audit chain.
            Public endpoint per §3.5.15.
          </p>
          <div className="flex gap-2 mb-4">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleVerify()}
              placeholder="Enter USTN (SGTX-…) or Loom token…"
              className="flex-1 px-3 py-2 text-sm rounded-lg border border-input bg-background outline-none focus:ring-2 focus:ring-ring"
              aria-label="Verification input"
            />
            <button
              onClick={handleVerify}
              disabled={state === "loading"}
              className="px-4 py-2 text-sm font-semibold text-primary-foreground bg-primary rounded-lg inline-flex items-center justify-center disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              {state === "loading" ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Search className="w-4 h-4" aria-hidden="true" />
              )}
              <span className="sr-only">Verify</span>
            </button>
          </div>

          {state === "success" && result && (
            <div className="p-4 rounded-lg border border-emerald-200 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950">
              <div className="flex items-center gap-2 mb-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-600" aria-hidden="true" />
                <span className="text-sm font-bold text-emerald-800 dark:text-emerald-300">{result.status}</span>
              </div>
              <div className="space-y-1 text-xs text-stone-600 dark:text-stone-400">
                <p><span className="text-stone-500">Type:</span> {result.type}</p>
                <p><span className="text-stone-500">Value:</span> <span className="font-mono text-emerald-700 dark:text-emerald-400 break-all">{result.value}</span></p>
                <p><span className="text-stone-500">Verified:</span> {result.verifiedAt}</p>
              </div>
            </div>
          )}

          {state === "error" && (
            <div className="p-4 rounded-lg border border-rose-200 bg-rose-50 dark:border-rose-900 dark:bg-rose-950">
              <div className="flex items-center gap-2 mb-2">
                <XCircle className="w-5 h-5 text-rose-600" aria-hidden="true" />
                <span className="text-sm font-bold text-rose-800 dark:text-rose-300">Not verified</span>
              </div>
              <p className="text-xs text-rose-700 dark:text-rose-400">{error}</p>
            </div>
          )}
        </div>
      </div>
      <footer className="px-4 py-3 border-t border-border text-center text-[10px] text-muted-foreground">
        SGTX · Sovereign Governed Trade Execution Infrastructure · v19.0 · §3.5.15 Public Loom Verification
      </footer>
    </div>
  );
}
