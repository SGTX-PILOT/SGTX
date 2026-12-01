// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — L-4 Stress Worker (child process, spawned by loom-concurrency-stress.ts)
// ═══════════════════════════════════════════════════════════════════════════════
// Appends `perWorker` decisions through the REAL production append primitive
// (src/lib/sgtx/governor/loom.ts) against DATABASE_URL (an isolated stress DB).
// Emits one JSON line on exit: { appended, conflictsRetried, errors }.
//
// argv: [workerId, perWorker, tag]
// Env:  DATABASE_URL=file:...  SGTX_LOOM_TEST_APPEND_DELAY_MS=<ms>
//
// The tag "s3-dup-id" makes ALL workers use the same decisionId (duplicate
// request test); every other tag generates per-worker unique decision IDs.
// ═══════════════════════════════════════════════════════════════════════════════
import { appendGovernorDecision, LoomAppendConflictError, MAX_LOOM_APPEND_ATTEMPTS } from "@/lib/sgtx/governor/loom";
import { db } from "@/lib/db";

async function main() {
  const [, , workerIdArg, perWorkerArg, tag] = process.argv;
  const workerId = workerIdArg || "0";
  const perWorker = Number(perWorkerArg || 1);

  // All s3-dup-id workers share ONE decisionId — the duplicate-request probe.
  // The parent passes it via SGTX_STRESS_SHARED_DECISION_ID so every process
  // competes on the IDENTICAL id (per-process generation would defeat the test).
  const sharedDecisionId = process.env.SGTX_STRESS_SHARED_DECISION_ID || `dec-stress-dup-${Date.now().toString(36)}`;

  let appended = 0;
  let conflictsRetried = 0;
  const errors: string[] = [];

  for (let i = 0; i < perWorker; i++) {
    const decisionId =
      tag === "s3-dup-id"
        ? sharedDecisionId
        : `dec-stress-${tag}-${workerId}-${Date.now().toString(36)}-${i}-${Math.random().toString(36).slice(2, 6)}`;
    try {
      const res = await appendGovernorDecision({
        decisionId,
        action: `stress.${tag}`,
        actorGtid: null,
        verdict: "ALLOW",
        conditions: [{ condition_id: "stress", label: `synthetic stress decision ${decisionId}`, status: "met" }],
        payload: { workerId, tag, i, ts: Date.now() },
        moduleVersions: { stress: "l4" },
      });
      appended++;
      if (res.retried) conflictsRetried += res.attempts - 1;
    } catch (e: any) {
      if (e instanceof LoomAppendConflictError || /UNIQUE constraint|P2002/i.test(String(e?.message))) {
        // Rejections are EXPECTED outcomes for competing/duplicate writes —
        // record them as evidence, not as failures.
        errors.push(`rejected: ${e?.message?.slice(0, 160)}`);
      } else {
        errors.push(`error: ${String(e?.message ?? e).slice(0, 2500)}`);
      }
    }
  }

  // CRITICAL (L-4 test-harness correctness): libsql's local-file client can
  // resolve an INSERT before the SQLite commit is fully flushed. An abrupt
  // process.exit() then leaves a hot -journal that the next opener ROLLS BACK —
  // the row vanishes although create() resolved (phantom commit). Disconnecting
  // gracefully forces all pending writes to flush BEFORE we report success,
  // making the worker's appended count truthful. (Production Turso acks only
  // after server-side durability — this hazard is local-file only.)
  await db.$disconnect();

  console.log(JSON.stringify({ appended, conflictsRetried, errors, maxAttempts: MAX_LOOM_APPEND_ATTEMPTS }));
  // Exit 0 even when some writes were REJECTED (unique-constraint rejections are
  // the conflict-control mechanism working). Only infrastructure errors fail.
  process.exit(0);
}

main().catch((e) => {
  console.log(JSON.stringify({ appended: 0, conflictsRetried: 0, errors: [`fatal: ${e?.message}`] }));
  process.exit(1);
});
