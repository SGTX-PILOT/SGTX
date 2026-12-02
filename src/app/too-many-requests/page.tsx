"use client";

import { ShieldAlert, Clock } from "lucide-react";
import { useEffect } from "react";

export default function TooManyRequestsPage() {
  useEffect(() => {
    console.warn("[SGTX] 429 — rate limit exceeded. The middleware rewrote the request here.");
  }, []);

  return (
    // UNIFIED THEME (2026-11-21): transparent root over the shared root-layout
    // canvas (.bg-space + .grid-overlay) — same backdrop as every other route.
    <div className="min-h-screen flex flex-col items-center justify-center px-4">
      <main className="max-w-md w-full text-center">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-amber-50 border border-amber-200 mb-5">
          <ShieldAlert className="w-7 h-7 text-amber-600" aria-hidden="true" />
        </div>
        <h1 className="text-2xl font-bold text-foreground mb-2">Too many requests</h1>
        <p className="text-sm text-muted-foreground mb-6">
          You have exceeded the rate limit for this action. Please wait a moment and try again.
          This protection keeps the platform stable for all users.
        </p>
        <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground mb-6">
          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
          <span>The limit resets automatically within one minute.</span>
        </div>
        <button
          onClick={() => window.history.back()}
          className="inline-flex items-center justify-center px-5 py-2.5 text-sm font-semibold text-primary-foreground bg-primary rounded-lg hover:opacity-90 transition-opacity focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          Go back
        </button>
      </main>
      <footer className="mt-auto py-4 text-center text-[10px] text-muted-foreground">
        SGTX · Sovereign Governed Trade Execution Infrastructure · HTTP 429
      </footer>
    </div>
  );
}
