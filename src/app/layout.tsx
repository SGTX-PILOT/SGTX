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
    "SGTX is a non-custodial, AI-governed, sovereign trade execution engine — the operating system for global trade. One click to ship, one click to import, one click to pay, one universal number to rule the entire transaction.",
  keywords: ["SGTX", "Sovereign Trade", "USTN", "GTID", "Trade Execution", "Cross-border", "Egypt Trade", "Nafeza"],
  authors: [{ name: "SGTX Platform" }],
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
        <ThemeProvider>
          <QueryProvider>
            <RtlDirectionSync />
            {children}
          </QueryProvider>
        </ThemeProvider>
        <Toaster />
        {/* The landing page now runs a light institutional theme — render
            Sonner toasts in the light theme so they match the white/stone
            page. `ToastFeedbackListener` mounts the global custom-event hook
            that fires toasts on portal open / surface open / palette open. */}
        <SonnerToaster
          theme="light"
          position="bottom-right"
          richColors
          closeButton
        />
        <ToastFeedbackListener />
        {/* Global Command Palette — opens with Cmd+K / Ctrl+K or via the
            ⌘K badge in the nav. Lets users jump to any section, portal,
            surface, or action with the keyboard. */}
        <CommandPalette />
      </body>
    </html>
  );
}
