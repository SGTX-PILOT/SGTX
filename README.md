# SGTX — Sovereign Governed Trade Execution Infrastructure

Production-grade sovereign governed trade execution platform.

## Repository Structure

```
├── src/                    # Application source code
│   ├── app/               # Next.js App Router (1,814 API routes)
│   ├── components/        # React components (134 files)
│   ├── lib/sgtx/          # Business logic (607 modules, 217 domains)
│   ├── lib/v1/            # Core auth + shared utilities
│   ├── hooks/             # React hooks
│   ├── store/             # State management
│   └── types/             # TypeScript type definitions
├── prisma/                 # Database schema (405 models)
├── db/                     # SQLite database files
├── core/                   # OPA Rego policies (governor rules)
├── mini-services/          # Isolated sidecar services
│   └── tradetrust-verifier/ # TrustVC SDK verifier (read-only)
├── patches/                # Bun patches for @trustvc SDK
├── tests/                  # Test suite
│   ├── integration/       # Integration tests (tradetrust + auth)
│   ├── unit/              # Unit tests
│   ├── security/          # Security tests
│   ├── tenant-isolation/  # Tenant isolation tests
│   ├── e2e/               # Playwright E2E tests
│   └── route-coverage/    # Route coverage tests
├── scripts/                # Maintenance + seed scripts
├── docs/                   # Documentation
│   ├── reports/           # Audit + certification reports
│   ├── blueprint-pdf/     # Blueprint PDFs (v14, v15)
│   ├── blueprint/         # Blueprint markdown
│   ├── screenshots/       # Screenshots
│   ├── inventory/         # Baseline inventory data
│   └── audit-screenshots/ # Audit evidence screenshots
├── skills/                 # AI skill definitions
├── sgtx-brain-rs/          # Rust brain module
├── examples/               # Example code
├── public/                 # Static assets
├── .github/workflows/      # CI/CD (9 certification gates)
├── .githooks/              # Git hooks
└── .zscripts/              # Dev infrastructure scripts
```

## Quick Start

```bash
bun install
bun run db:generate
bun run db:push
bun run scripts/seed-cockpit-demo.ts
bun run dev
```

## Testing

```bash
bun run test:ci           # Vitest unit + integration
bun run test:e2e          # Playwright E2E
bun run lint              # ESLint
```

## TradeTrust Verification

Read-only proof of concept. See `docs/reports/` and `mini-services/tradetrust-verifier/DEPLOYMENT.md`.

**Status: Preparation and controlled proof of concept; not production-authorized.**

## License

See LICENSE file.
