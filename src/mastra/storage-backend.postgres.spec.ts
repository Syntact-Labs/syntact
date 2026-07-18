import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCompositeStorage, pruneStorage } from './storage-backend.ts';

// Opt-in Postgres integration proof for the `postgres` durable backend (task.123). Gated exactly like
// the repo's live e2e suites: skipped unless RUN_STORAGE_LIVE=1 AND a throwaway Postgres is reachable
// via SYNTACT_STORAGE_POSTGRES_URL, so CI (which sets neither) never touches a network. Run locally:
//
//   docker run --rm -d --name syntact-pg-test -e POSTGRES_PASSWORD=pw -p 55432:5432 postgres:16-alpine
//   SYNTACT_STORAGE_POSTGRES_URL=postgresql://postgres:pw@127.0.0.1:55432/postgres \
//     RUN_STORAGE_LIVE=1 node --experimental-strip-types --test src/mastra/storage-backend.postgres.spec.ts
//   docker rm -f syntact-pg-test
//
// What it proves the CI-safe unit specs cannot (those use a dummy URL / in-memory LibSQL):
//   1. Run state written by one process is readable by a FRESH store instance — durability across a
//      simulated pod restart, the core reason a durable backend exists.
//   2. `prune()` against real Postgres deletes rows older than their maxAge — observability/run-state
//      growth is actually bounded on the durable backend.

const LIVE = process.env.RUN_STORAGE_LIVE === '1' && !!process.env.SYNTACT_STORAGE_POSTGRES_URL;

interface MemoryDomain {
  saveThread(args: { thread: unknown }): Promise<unknown>;
  getThreadById(args: { threadId: string }): Promise<unknown>;
}

test('postgres backend — run state survives a simulated restart (durable across process boundary)', { skip: !LIVE }, async () => {
  const threadId = `t-restart-${process.pid}`;
  const now = new Date();

  // Process A: write a thread, then release the pool (simulates the pod going away).
  const storeA = createCompositeStorage({ backend: 'postgres' });
  await storeA.init();
  const memoryA = (await storeA.getStore('memory')) as unknown as MemoryDomain;
  await memoryA.saveThread({
    thread: { id: threadId, resourceId: 'r1', title: 'restart', createdAt: now, updatedAt: now, metadata: {} },
  });
  await storeA.close?.();

  // Process B: a fresh store against the same database must see the thread.
  const storeB = createCompositeStorage({ backend: 'postgres' });
  await storeB.init();
  const memoryB = (await storeB.getStore('memory')) as unknown as MemoryDomain;
  const recovered = await memoryB.getThreadById({ threadId });
  assert.ok(recovered, 'thread written by store A is durable and readable by a fresh store B');
  await storeB.close?.();
});

test('postgres backend — prune() bounds growth (deletes rows older than maxAge) on real Postgres', { skip: !LIVE }, async () => {
  const threadId = `t-prune-${process.pid}`;
  const old = new Date(Date.now() - 60_000);

  const store = createCompositeStorage({
    backend: 'postgres',
    retention: { memory: { threads: { maxAge: '0ms' } } },
  });
  await store.init();
  const memory = (await store.getStore('memory')) as unknown as MemoryDomain;
  await memory.saveThread({
    thread: { id: threadId, resourceId: 'r1', title: 'prune', createdAt: old, updatedAt: old, metadata: {} },
  });
  assert.ok(await memory.getThreadById({ threadId }), 'aged thread present before prune');

  const results = await pruneStorage(store);
  const threads = results.find((r) => r.table === 'mastra_threads');
  assert.ok(threads && threads.deleted >= 1, 'prune deleted the aged thread on Postgres');
  assert.equal(await memory.getThreadById({ threadId }), null, 'aged thread pruned on Postgres');
  await store.close?.();
});
