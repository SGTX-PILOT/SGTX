import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: true,
  serverExternalPackages: ["@prisma/client", "@prisma/adapter-libsql", "@libsql/client", "z-ai-web-dev-sdk"],
  // FIX (2026-11-03): Next.js 16 blocks cross-origin dev-resource access by
  // default. Browsers reaching the dev server via 127.0.0.1 (or the sandbox
  // preview host) got their /_next/hmr requests rejected, which silently
  // killed the client runtime bootstrap — every page rendered as static SSR
  // HTML with ZERO React hydration (no clicks, no handlers, no state).
  // Whitelisting the dev origins restores HMR + hydration.
  allowedDevOrigins: ["127.0.0.1", "localhost", "21.0.4.69"],
};

export default nextConfig;
