// @ts-nocheck
// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — Neon Postgres REST (PostgREST) analytics read-replica client
// ═══════════════════════════════════════════════════════════════════════════════
// REC-4 (audit cycle 2, 2026-11-17): the Neon REST endpoint
//   https://ep-wild-pine-b8unlh9n.apirest.c-14.us-east-1.aws.neon.tech/neondb/rest/v1
// returns PGRST302 "missing authentication credentials: required
// authorization bearer token in JWT format" — the postgres connection
// password is NOT a valid PostgREST bearer JWT.
//
// This module wires the integration env-var-driven so the operator only
// needs to:
//   1. Generate a Neon API key from console.neon.tech (Project → Settings →
//      API keys) — that key IS a JWT accepted by the PostgREST endpoint.
//   2. Set NEON_REST_URL + NEON_API_KEY in .env
//   3. The analytics read-replica pipeline can then call
//      neonRestQuery("SELECT ...") through this module.
//
// Until the key is set, all calls fail soft (return null / log info) —
// same contract as the Inngest integration in this folder.
//
// Verified live (direct SQL): the Neon Postgres server accepts the
// postgres connection (pg Pool → 405 public tables, PostgreSQL 18.7,
// user=neondb_owner, db=neondb). Direct SQL goes through
// DATABASE_URL_POSTGRES / the pg pool; this module is the REST variant.
// ═══════════════════════════════════════════════════════════════════════════════

import { logger } from "@/lib/sgtx/logger";

const DEFAULT_REST_URL =
  "https://ep-wild-pine-b8unlh9n.apirest.c-14.us-east-1.aws.neon.tech/neondb/rest/v1/";

export interface NeonRestConfig {
  url: string;
  apiKey: string;
}

export function isNeonRestConfigured(): boolean {
  return !!(process.env.NEON_API_KEY && process.env.NEON_REST_URL);
}

export function getNeonRestConfig(): NeonRestConfig | null {
  const apiKey = process.env.NEON_API_KEY;
  const url = process.env.NEON_REST_URL || DEFAULT_REST_URL;
  if (!apiKey) {
    logger.info("[neon-rest] NEON_API_KEY not set — analytics read-replica via REST disabled (fail-soft)");
    return null;
  }
  return { url, apiKey };
}

/**
 * Run a read-only SQL query against the Neon PostgREST RPC endpoint.
 * The API key MUST be a Neon console API key (JWT) — the postgres
 * password is rejected by PostgREST with PGRST302.
 *
 * Uses the PostgREST `rpc/` convention: POST { query } to
 * {url}/rpc/run_sql is NOT standard; instead we pass the SELECT
 * statement directly as the PostgREST query body per Neon's
 * Data API docs: POST {url} with { "query": "SELECT ..." }.
 */
export async function neonRestQuery<T = any>(query: string, params?: unknown[]): Promise<T[] | null> {
  const config = getNeonRestConfig();
  if (!config) return null;
  try {
    const r = await fetch(config.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
        "Neon-Connection-String": process.env.DATABASE_URL_POSTGRES || "",
      },
      body: JSON.stringify({ query, params: params || [] }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!r.ok) {
      const text = await r.text().catch(() => "");
      logger.warn("[neon-rest] query failed", { status: r.status, body: text.slice(0, 200), query: query.slice(0, 120) });
      return null;
    }
    const data = await r.json();
    return (data?.rows ?? data?.data ?? data) as T[];
  } catch (e: any) {
    logger.warn("[neon-rest] query error", { error: e?.message, query: query.slice(0, 120) });
    return null;
  }
}

/**
 * Health/status probe used by the admin integration-status panel.
 */
export async function getNeonRestStatus(): Promise<{
  configured: boolean;
  reachable: boolean;
  detail?: string;
}> {
  if (!isNeonRestConfigured()) {
    return { configured: false, reachable: false, detail: "NEON_API_KEY not set — generate a Neon console API key and set NEON_API_KEY + NEON_REST_URL" };
  }
  const rows = await neonRestQuery("SELECT 1 as ok");
  return {
    configured: true,
    reachable: rows !== null,
    detail: rows !== null ? "PostgREST reachable — analytics read-replica live" : "PostgREST unreachable (check NEON_API_KEY validity)",
  };
}
