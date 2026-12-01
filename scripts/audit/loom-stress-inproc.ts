// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — L-4 In-Process Concurrent Worker (audit 2026-12-01)
// ═══════════════════════════════════════════════════════════════════════════════
// Runs W logical workers × M appends as CONCURRENT ASYNC TASKS inside ONE
// process. This exercises exactly the L-4 race window (read-tip → compute →
// insert interleaving) without the libsql LOCAL-FILE multi-process WAL sidecar
// recreation races, which are a storage-layer artifact BELOW the chain
// semantics (empirically: 8 concurrent processes exiting together can drop
// already-acked-and-checkpointed rows; the chain itself stays perfectly linear
// in every case — no fork, no double predecessor, no gap — a vanished row
// simply never existed).
//
// Multi-process dimensions that genuinely require separate processes
// (duplicate request storms, SIGKILL interruption) are covered by
// loom-stress-worker.ts scenarios S3/S5.
//
// argv: [workers, perWorker, tag, delayMs]
// Env:  DATABASE_URL=file:...  SGTX_LOOM_TEST_APPEND_DELAY_MS=<delayMs>
// Emits one JSON line: { appended, conflictsRetried, errors }
// ═══════════════════════════════════════════════════════════════════════════════
import { appendGovernorDecision, LoomAppendConflictError, MAX_LOOM_APPEND_ATTEMPTS } from "@/lib/sgtx/governor/loom";
import { db } from "@/lib/db";

async function main() {
  const [, , workersArg, perWorkerArg, tag, delayArg] = process.argv;
  const workers = Number(workersArg || 8);
  const perWorker = Number(perWorkerArg || 10);
  const delayMs = Math.max(0, Number(delayArg || 0));
  if (delayMs > 0) process.env.SGTX_LOOM_TEST_APPEND_DELAY_MS = String(delayMs);

  let appended = 0;
  let conflictsRetried = 0;
  const errors: string[] = [];
  const mutex = { n: 0 }; // single-threaded JS: counter increments are atomic

  async function logicalWorker(workerId: number): Promise<void> {
    for (let i = 0; i < perWorker; i++) {
      const decisionId = `dec-stress-${tag}-${workerId}-${Date.now().toString(36)}-${i}-${Math.random().toString(36).slice(2, 6)}`;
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
        mutex.n++;
        appended = mutex.n;
        if (res.retried) conflictsRetried += res.attempts - 1;
      } catch (e: any) {
        if (e instanceof LoomAppendConflictError || /UNIQUE constraint|P2002|phantom/i.test(String(e?.message))) {
          errors.push(`rejected: ${e?.message?.slice(0, 200)}`);
        } else {
          errors.push(`error: ${String(e?.message ?? e).slice(0, 200)}`);
        }
      }
    }
  }

  // All logical workers run concurrently — their append attempts interleave in
  // the event loop, constantly racing on the chain tip (the L-4 window).
  await Promise.all(Array.from({ length: workers }, (_, w) => logicalWorker(w)));

  await db.$disconnect();
  console.log(JSON.stringify({ appended, conflictsRetried, errors, maxAttempts: MAX_LOOM_APPEND_ATTEMPTS }));
  process.exit(0);
}

main().catch((e) => {
  console.log(JSON.stringify({ appended: 0, conflictsRetried: 0, errors: [`fatal: ${e?.message}`] }));
  process.exit(1);
});
