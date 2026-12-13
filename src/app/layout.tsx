import type { Metadata, Viewport } from "next";
import { Providers } from "@/components/providers";
import "./globals.css";

/* ── Brand typography ─────────────────────────────────────────────────────
   Sora (display) · Inter (UI sans) · IBM Plex Mono (references/USTN).
   Loaded via CDN <link> with system-stack fallbacks — next/font/google
   cannot resolve its Turbopack-internal font loader in this environment
   ("Module not found: @vercel/turbopack-next/internal/font/google/font").
   Font CSS variables are declared in globals.css :root.                  */
const FONT_LINKS = [
  { rel: "preconnect", href: "https://fonts.googleapis.com" },
  { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
  {
    rel: "stylesheet",
    href: "https://fonts.googleapis.com/css2?family=Sora:wght@600;700;800&family=Inter:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500&display=swap",
  },
] as const;

export const metadata: Metadata = {
  title: "SGTX — Trade Coordination Platform",
  description:
    "SGTX is a provider-neutral trade transaction coordination platform (synthetic L1 MVP). One governed context per trade: commercial obligations, documents, quality evidence, logistics, customs references and trade payable context — every event auditable. Operated by JOZOUR, LLC.",
  applicationName: "SGTX",
  keywords: ["SGTX", "USTN", "GTID", "trade coordination", "JOZOUR", "synthetic MVP"],
  authors: [{ name: "JOZOUR, LLC" }],
  icons: { icon: "/sgtx-logos/favicon.svg" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f2efe8" },
    { media: "(prefers-color-scheme: dark)", color: "#101a17" },
  ],
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {FONT_LINKS.map((l) => (
          <link key={l.href} rel={l.rel} href={l.href} crossOrigin={"crossOrigin" in l ? l.crossOrigin : undefined} />
        ))}
      </head>
      <body className="bg-background font-sans text-foreground antialiased min-h-screen flex flex-col">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
