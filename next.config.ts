import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: true,
  serverExternalPackages: ["@prisma/client", "@prisma/adapter-libsql", "@libsql/client", "z-ai-web-dev-sdk", "pg", "@prisma/adapter-pg"],
  // The pg driver + PrismaPg adapter for the production PostgreSQL (Neon)
  // target are loaded through createRequire in src/lib/db.ts — invisible to
  // the bundler. Force-include their FULL transitive closure in every
  // serverless function so the postgres branch can resolve them at runtime
  // (first Vercel attempt shipped pg + adapter but missed
  // @prisma/driver-adapter-utils → "Cannot find module" at request time).
  outputFileTracingIncludes: {
    "/**": [
      "./node_modules/pg/**/*",
      "./node_modules/pg-pool/**/*",
      "./node_modules/pg-protocol/**/*",
      "./node_modules/pg-connection-string/**/*",
      "./node_modules/pg-types/**/*",
      "./node_modules/pg-int8/**/*",
      "./node_modules/pgpass/**/*",
      "./node_modules/postgres-array/**/*",
      "./node_modules/postgres-bytea/**/*",
      "./node_modules/postgres-date/**/*",
      "./node_modules/postgres-interval/**/*",
      "./node_modules/xtend/**/*",
      "./node_modules/@prisma/adapter-pg/**/*",
      "./node_modules/@prisma/driver-adapter-utils/**/*",
      "./node_modules/@prisma/debug/**/*",
    ],
  },
  // FIX (2026-11-03): Next.js 16 blocks cross-origin dev-resource access by
  // default. Browsers reaching the dev server via 127.0.0.1 (or the sandbox
  // preview host) got their /_next/hmr requests rejected, which silently
  // killed the client runtime bootstrap — every page rendered as static SSR
  // HTML with ZERO React hydration (no clicks, no handlers, no state).
  // Whitelisting the dev origins restores HMR + hydration.
  allowedDevOrigins: ["127.0.0.1", "localhost", "21.0.4.69"],
};

export default nextConfig;
