import type { Metadata } from "next";
import { Geist, Geist_Mono, Playfair_Display } from "next/font/google";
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

const playfair = Playfair_Display({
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
  icons: { icon: "/brand/sgtx-icon-dark.png", apple: "/brand/sgtx-icon-dark.png" },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${playfair.variable} antialiased bg-background text-foreground`}
      >
        <ThemeProvider>
          <QueryProvider>
            <RtlDirectionSync />
            {children}
          </QueryProvider>
        </ThemeProvider>
        <Toaster />
        {/* SGTX is cinematic-dark-only — force Sonner to render dark toasts so
            they match the #02040c page background regardless of OS preference.
            `ToastFeedbackListener` mounts the global custom-event hook that
            fires toasts on portal open / surface open / palette open. */}
        <SonnerToaster
          theme="dark"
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
