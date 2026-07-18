/**
 * Storage retention entry point (task.123 — roadmap A5). Wire this to a cron tick to bound storage
 * growth: it builds the runtime's composite store through the same selection seam the app uses
 * (`createCompositeStorage`, reading `SYNTACT_STORAGE_BACKEND` + `SYNTACT_STORAGE_RETENTION`) and calls
 * `prune()` to delete rows older than their configured `maxAge`.
 *
 *   npm run prune-storage            # one BOUNDED pass (the cron model — bounded per table, so a large
 *                                    # backlog is drained across successive ticks, not one long call)
 *   npm run prune-storage -- --drain # keep pruning until every table is fully drained (manual cleanup)
 *
 * The per-pass bound comes from `PruneOptions` (deleting is batched, resumable and cancellable): each pass
 * deletes at most `SYNTACT_STORAGE_PRUNE_MAX_BATCHES` batches per table (default 100), pausing
 * `SYNTACT_STORAGE_PRUNE_PAUSE_MS` ms between batches (default 0) so live traffic is not starved. A
 * `PruneResult` with `done: false` means eligible rows remain — the next tick (or `--drain`) continues.
 *
 * A no-op when no `SYNTACT_STORAGE_RETENTION` is configured (prints "nothing to prune"). Under the
 * `local` backend only the LibSQL `default` domain is pruned — the DuckDB observability store has no
 * native retention (see docs/deployment/storage-state-contract.md §4); bounded observability requires
 * the `postgres` backend.
 */
import type { PruneOptions } from '@mastra/core/storage';
import { createCompositeStorage, pruneStorage, resolveRetention } from '../src/mastra/storage-backend.ts';

const drain = process.argv.includes('--drain');
const MAX_PASSES = 10_000; // safety cap so --drain can never loop unbounded

/** Parse a non-negative integer env var, falling back to `fallback` on absent/invalid/negative input. */
function envInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') return fallback;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 ? n : fallback;
}

async function main(): Promise<void> {
  const retention = resolveRetention();
  if (!retention) {
    console.log('prune-storage: SYNTACT_STORAGE_RETENTION is unset — nothing to prune (keep-forever). Exiting.');
    return;
  }

  // Bound the work per pass so a single (cron) invocation can never run unbounded on a large backlog.
  const options: PruneOptions = {
    maxBatches: envInt('SYNTACT_STORAGE_PRUNE_MAX_BATCHES', 100),
    pauseMs: envInt('SYNTACT_STORAGE_PRUNE_PAUSE_MS', 0),
  };

  // Pass the already-parsed retention through so createCompositeStorage does not re-parse the env var.
  const storage = createCompositeStorage({ retention });
  try {
    let pass = 0;
    let totalDeleted = 0;
    for (;;) {
      pass += 1;
      const results = await pruneStorage(storage, options);
      const deleted = results.reduce((n, r) => n + r.deleted, 0);
      totalDeleted += deleted;
      for (const r of results) {
        console.log(`prune-storage: ${r.domain}/${r.table} deleted=${r.deleted} done=${r.done}`);
      }
      const moreRemaining = results.some((r) => !r.done);
      if (!drain || !moreRemaining || deleted === 0 || pass >= MAX_PASSES) {
        const capped = moreRemaining && (!drain || pass >= MAX_PASSES);
        console.log(
          `prune-storage: complete — ${totalDeleted} row(s) deleted across ${pass} pass(es)` +
            (capped ? ' (rows remain — rerun / next tick continues)' : ''),
        );
        break;
      }
    }
  } finally {
    await storage.close?.();
  }
}

main().catch((err) => {
  console.error(`prune-storage: failed — ${(err as Error).message}`);
  process.exitCode = 1;
});
