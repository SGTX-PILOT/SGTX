import type { Metadata } from "next";
import { Geist, Geist_Mono, Poppins } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as SonnerToaster } from "@/components/ui/sonner";
import { QueryProvider } from "@/components/providers";
import { ThemeProvider } from "@/components/sgtx/ThemeProvider";
import { RtlDirectionSync } from "@/components/cockpit/RtlDirectionSync";
import { ToastFeedbackListener } from "./_components/cinematic/toast-feedback-listener";
import { CommandPalette } from "./_components/cinematic/command-palette";
// NAV AUDIT FIX — makes Cmd+K portal/surface commands work on EVERY route
// (previously only "/" listened; everywhere else the events were dead).
import { PortalEventsBridge } from "./_components/portal-events-bridge";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// ── BRAND 2026: geometric sans display (per approved logo typography) ──
// The brand sheet specifies a bold geometric sans (Montserrat/Poppins family)
// for the wordmark and headlines. Playfair (serif) is retired — the brand
// system is "no serifs anywhere".
const displaySans = Poppins({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["500", "600", "700", "800", "900"],
});

export const metadata: Metadata = {
  title: "SGTX — Sovereign Governed Trade Execution",
  description:
    "SGTX is a non-custodial, AI-governed, sovereign trade execution engine — the operating system for global trade. One click to ship, one click to import, one click to pay, one universal number to rule the entire transaction. Powered by Jozour.",
  keywords: ["SGTX", "Sovereign Trade", "USTN", "GTID", "Trade Execution", "Cross-border", "Egypt Trade", "Nafeza", "Jozour"],
  authors: [{ name: "SGTX Platform — Powered by Jozour" }],
  icons: { icon: "/brand/icon-192.png", apple: "/brand/icon-192.png" },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${displaySans.variable} antialiased bg-background text-foreground`}
      >
        {/* ── UNIFIED THEME CANVAS (2026-11-21) ──────────────────────────────
            The app-wide backdrop layers render at the ROOT so every route
            (landing, login, join, cockpit, portal, verify) sits on the exact
            same canvas: .bg-space (blue-tinted #f2f6fb with azure/violet
            radial gradients; navy under html.dark) + .grid-overlay (56px
            navy hairline grid, radially faded). This is the single source
            of truth for the page background — route-level canvas layers were
            removed (CockpitShell) or made transparent (Workspace/Portal
            shells) so no page can repaint a different backdrop. */}
        <div className="fixed inset-0 bg-space -z-20" aria-hidden="true" />
        <div
          className="fixed inset-0 grid-overlay grid-overlay-fade pointer-events-none -z-10"
          aria-hidden="true"
        />
        <ThemeProvider>
          <QueryProvider>
            <RtlDirectionSync />
            {children}
            {/* Theme-aware Sonner toaster — INSIDE ThemeProvider so it tracks
                the live SGTX theme (was hardcoded theme="dark" at body level,
                which mismatched the light app). */}
            <SonnerToaster position="bottom-right" richColors closeButton />
          </QueryProvider>
        </ThemeProvider>
        <Toaster />
        {/* `ToastFeedbackListener` mounts the global custom-event hook that
            fires toasts on portal open / surface open / palette open. */}
        <ToastFeedbackListener />
        {/* Global Command Palette — opens with Cmd+K / Ctrl+K or via the
            ⌘K badge in the nav. Lets users jump to any section, portal,
            surface, or action with the keyboard. */}
        <CommandPalette />
        <PortalEventsBridge />
      </body>
    </html>
  );
}
