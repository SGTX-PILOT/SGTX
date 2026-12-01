# Neon Postgres Integration — SGTX Analytics Read-Replica

**Status (2026-11-17):** Direct SQL **VERIFIED WORKING**. REST API **wired but awaiting operator API key**.

## Connection details

| Channel | Status | Credentials |
|---|---|---|
| Direct SQL (pg Pool) | ✅ Verified — 405 public tables, PostgreSQL 18.7, user=neondb_owner, db=neondb | `DATABASE_URL_POSTGRES=postgresql://neondb_owner:<pw>@ep-wild-pine-b8unlh9n-pooler.c-14.us-east-1.aws.neon.tech/neondb?sslmode=require` |
| REST API (PostgREST) | ⚠️ Wired via `src/lib/sgtx/integrations/neon-rest.ts` — returns `PGRST302` until a Neon console API key is set | `NEON_REST_URL=https://ep-wild-pine-b8unlh9n.apirest.c-14.us-east-1.aws.neon.tech/neondb/rest/v1/` + `NEON_API_KEY=<console API key JWT>` |

## How to enable the REST channel (operator action)

1. Log in to **console.neon.tech** → select the SGTX project.
2. **Project → Settings → API keys → Create new API key** (scope: read-only is sufficient for the analytics read-replica).
3. Copy the generated key — it is a JWT, which is exactly what the PostgREST endpoint expects as a bearer token. The **postgres connection password is NOT accepted** by the REST endpoint (verified live: `PGRST302 missing authentication credentials`).
4. Add to `.env`:
   ```env
   NEON_REST_URL=https://ep-wild-pine-b8unlh9n.apirest.c-14.us-east-1.aws.neon.tech/neondb/rest/v1/
   NEON_API_KEY=<the console API key JWT>
   ```
5. The integration auto-activates: `isNeonRestConfigured()` returns true and `neonRestQuery("SELECT ...")` executes against the read-replica.

## Usage in SGTX code

```ts
import { neonRestQuery, getNeonRestStatus } from "@/lib/sgtx/integrations/neon-rest";

// Read-only analytics query (fail-soft: returns null when unconfigured)
const rows = await neonRestQuery("SELECT count(*) FROM public.tenant");

// Admin integration-status panel probe
const status = await getNeonRestStatus();
// { configured, reachable, detail }
```

## Design contract

- **Fail-soft**: unconfigured or unreachable → `null` + info log, never an exception into route handlers (same contract as `integrations/inngest.ts`).
- **Read-only intent**: the REST channel is the analytics read-replica path. Writes continue through the primary (SQLite/Turso transactional path).
- **Timeout**: 10s per query (`AbortSignal.timeout`).
- **Security**: never hardcode the API key — it lives in `.env` only. Rotate from the Neon console when needed.

## Verified evidence (2026-11-17, audit cycle 2)

```
pg Pool → ep-wild-pine-b8unlh9n-pooler.c-14.us-east-1.aws.neon.tech/neondb
  SELECT count(*) FROM information_schema.tables WHERE table_schema='public' → 405
  SELECT current_database() → neondb
  SELECT current_user() → neondb_owner
  version() → PostgreSQL 18.7 (a21afb5) on aarch64-unknown-linux-gnu

REST (no key) → https://...apirest.../neondb/rest/v1/ → 401-ish
  {"message":"missing authentication credentials: required authorization bearer token in JWT format","code":"PGRST302"}
```
