/**
 * task.124 (roadmap P1-7) — supported trace-query path: print a single run's observability traces by
 * runId. Builds the runtime composite store through the same selection seam the app uses
 * (`createCompositeStorage`, reading `SYNTACT_STORAGE_BACKEND`) and lists the run's root spans from its
 * `observability` domain.
 *
 *   npm run trace-by-run -- <runId>            # human-readable table
 *   npm run trace-by-run -- <runId> --json     # machine-readable summary
 *
 * Reads whatever the local/durable store contains (under `mastra dev` the DuckDB file lives in
 * `src/mastra/public/`). Pair a JSON log line's `runId` (`LOG_FORMAT=json`) with this to pivot log →
 * trace, and with `GET /metrics` for the run's metric contribution — see
 * docs/runbooks/troubleshoot-run-by-runid.md.
 */
import { createCompositeStorage } from '../src/mastra/storage-backend.ts';
import { queryRunTraces, type ObservabilityTraceReader } from '../src/mastra/evals/trace-query.ts';

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const json = args.includes('--json');
  const runId = args.find((a) => !a.startsWith('--'));
  if (!runId) {
    console.error('trace-by-run: usage — npm run trace-by-run -- <runId> [--json]');
    process.exitCode = 1;
    return;
  }

  const storage = createCompositeStorage();
  try {
    const obs = storage.stores?.observability as unknown as ObservabilityTraceReader | undefined;
    if (!obs) {
      console.error('trace-by-run: observability store unavailable on this backend');
      process.exitCode = 1;
      return;
    }

    const summary = await queryRunTraces(obs, runId);

    if (json) {
      console.log(JSON.stringify(summary, null, 2));
      return;
    }

    console.log(`=== Traces for runId ${summary.runId} ===`);
    console.log(`  trace count: ${summary.traceCount}`);
    for (const t of summary.traces) {
      console.log(`  - ${t.traceId ?? '(no id)'}  ${t.spanType ?? ''}  ${t.name ?? ''}`.trimEnd());
    }
    if (summary.note) console.log(`  note: ${summary.note}`);
  } finally {
    await storage.close?.();
  }
}

main().catch((err) => {
  console.error(`trace-by-run: failed — ${(err as Error).message}`);
  process.exitCode = 1;
});
