import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MastraCompositeStore } from '@mastra/core/storage';
import { LibSQLStore } from '@mastra/libsql';
import {
  resolveStorageBackend,
  resolvePostgresConnectionString,
  resolveRetention,
  createCompositeStorage,
  pruneStorage,
  type StorageBackend,
} from './storage-backend.ts';

// Hermetic env helper: run `fn` with the storage env vars cleared and restored afterwards, so a
// developer's local `.env`-exported SYNTACT_STORAGE_* cannot leak into (or be leaked by) a test.
function withCleanEnv(fn: () => void | Promise<void>): void | Promise<void> {
  const keys = ['SYNTACT_STORAGE_BACKEND', 'SYNTACT_STORAGE_POSTGRES_URL', 'SYNTACT_STORAGE_RETENTION'];
  const prev = keys.map((k) => [k, process.env[k]] as const);
  for (const k of keys) delete process.env[k];
  const restore = () => {
    for (const [k, v] of prev) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  };
  try {
    const out = fn();
    if (out instanceof Promise) return out.finally(restore);
    restore();
  } catch (e) {
    restore();
    throw e;
  }
}

// ─── resolveStorageBackend: explicit arg → env → 'local' default ──────────────────────────────────
// The default is the contract this seam pins — an unconfigured runtime must resolve to 'local'.

test('resolveStorageBackend defaults to local when SYNTACT_STORAGE_BACKEND is unset', () =>
  withCleanEnv(() => {
    assert.equal(resolveStorageBackend(), 'local');
  }));

test('resolveStorageBackend reads SYNTACT_STORAGE_BACKEND when set', () =>
  withCleanEnv(() => {
    process.env.SYNTACT_STORAGE_BACKEND = 'postgres';
    assert.equal(resolveStorageBackend(), 'postgres');
  }));

test('resolveStorageBackend — explicit arg overrides both env and default', () =>
  withCleanEnv(() => {
    process.env.SYNTACT_STORAGE_BACKEND = 'postgres';
    assert.equal(resolveStorageBackend('local'), 'local');
    assert.equal(resolveStorageBackend('redis' as StorageBackend), 'redis');
  }));

// ─── resolvePostgresConnectionString: explicit → env → throw ──────────────────────────────────────

test('resolvePostgresConnectionString reads SYNTACT_STORAGE_POSTGRES_URL', () =>
  withCleanEnv(() => {
    process.env.SYNTACT_STORAGE_POSTGRES_URL = 'postgresql://u:p@db:5432/mastra';
    assert.equal(resolvePostgresConnectionString(), 'postgresql://u:p@db:5432/mastra');
  }));

test('resolvePostgresConnectionString — explicit arg overrides env', () =>
  withCleanEnv(() => {
    process.env.SYNTACT_STORAGE_POSTGRES_URL = 'postgresql://env/url';
    assert.equal(resolvePostgresConnectionString('postgresql://explicit/url'), 'postgresql://explicit/url');
  }));

test('resolvePostgresConnectionString throws (not empty-string fallback) when the URL is unset', () =>
  withCleanEnv(() => {
    assert.throws(() => resolvePostgresConnectionString(), /SYNTACT_STORAGE_POSTGRES_URL/);
  }));

test('resolvePostgresConnectionString throws when the URL is blank (whitespace-only)', () =>
  withCleanEnv(() => {
    process.env.SYNTACT_STORAGE_POSTGRES_URL = '   ';
    assert.throws(() => resolvePostgresConnectionString(), /unset/);
  }));

// ─── resolveRetention: unset → undefined; valid JSON → config; invalid JSON → throw ───────────────

test('resolveRetention returns undefined when SYNTACT_STORAGE_RETENTION is unset (keep-forever default)', () =>
  withCleanEnv(() => {
    assert.equal(resolveRetention(), undefined);
  }));

test('resolveRetention returns undefined for a blank value', () =>
  withCleanEnv(() => {
    process.env.SYNTACT_STORAGE_RETENTION = '  ';
    assert.equal(resolveRetention(), undefined);
  }));

test('resolveRetention parses a valid RetentionConfig JSON object', () =>
  withCleanEnv(() => {
    process.env.SYNTACT_STORAGE_RETENTION = '{"observability":{"spans":{"maxAge":"7d"}},"memory":{"messages":{"maxAge":"30d"}}}';
    const cfg = resolveRetention();
    assert.deepEqual(cfg, {
      observability: { spans: { maxAge: '7d' } },
      memory: { messages: { maxAge: '30d' } },
    });
  }));

test('resolveRetention — explicit arg overrides env', () =>
  withCleanEnv(() => {
    process.env.SYNTACT_STORAGE_RETENTION = '{"memory":{"threads":{"maxAge":"1d"}}}';
    const cfg = resolveRetention('{"observability":{"spans":{"maxAge":"2h"}}}');
    assert.deepEqual(cfg, { observability: { spans: { maxAge: '2h' } } });
  }));

test('resolveRetention throws on invalid JSON (fails fast rather than silently keeping everything)', () =>
  withCleanEnv(() => {
    process.env.SYNTACT_STORAGE_RETENTION = '{not json';
    assert.throws(() => resolveRetention(), /not valid JSON/);
  }));

test('resolveRetention throws on valid JSON that is not an object (array / scalar — no bogus config)', () =>
  withCleanEnv(() => {
    // Each of these is valid JSON but not a domain→policy object: it must fail fast, not become a bogus
    // truthy config or be silently swallowed as "no retention".
    for (const bad of ['[]', '123', '"observability"', 'true', 'null']) {
      process.env.SYNTACT_STORAGE_RETENTION = bad;
      assert.throws(() => resolveRetention(), /must be a JSON object/, `expected throw for ${bad}`);
    }
  }));

// ─── createCompositeStorage: local (unchanged) / postgres (durable) / unknown (throws) ────────────

test('createCompositeStorage — local branch builds the current MastraCompositeStore unchanged', () =>
  withCleanEnv(() => {
    const store = createCompositeStorage();
    assert.ok(store instanceof MastraCompositeStore);
    // Pin the load-bearing construction invariant (not just the type): the composite id, and that the
    // `default` domain is LibSQL-backed while the `observability` domain is DuckDB-backed. The store's
    // url/path (`file:./mastra.db` / `./observability.duckdb`) are not publicly readable, so we assert
    // the composite id + the per-domain backend engine — which is what a regression (wrong engine, or a
    // dropped observability domain) would break.
    const s = store as unknown as { id: string; stores: Record<string, { constructor: { name: string } }> };
    assert.equal(s.id, 'composite-storage');
    // A default-backed domain (memory/workflows/scores/agents all bind to the LibSQL `default`).
    assert.match(s.stores.memory.constructor.name, /LibSQL/);
    // The observability domain binds to the DuckDB store.
    assert.match(s.stores.observability.constructor.name, /DuckDB/);
  }));

test('createCompositeStorage — a retention config is additive and does NOT change the local engines', () =>
  withCleanEnv(() => {
    // Threading retention in must not perturb the byte-for-byte local construction (same id + engines).
    const store = createCompositeStorage({ retention: { memory: { threads: { maxAge: '90d' } } } });
    const s = store as unknown as { id: string; stores: Record<string, { constructor: { name: string } }> };
    assert.equal(s.id, 'composite-storage');
    assert.match(s.stores.memory.constructor.name, /LibSQL/);
    assert.match(s.stores.observability.constructor.name, /DuckDB/);
  }));

test('createCompositeStorage — postgres branch builds a durable Postgres-backed composite (lazy, no connect)', () =>
  withCleanEnv(async () => {
    // Construction is lazy (a pg.Pool that connects on first query), so a dummy URL builds without a DB.
    const store = createCompositeStorage({
      backend: 'postgres',
      connectionString: 'postgresql://u:p@127.0.0.1:1/none',
    });
    assert.ok(store instanceof MastraCompositeStore);
    const s = store as unknown as { id: string };
    assert.equal(s.id, 'composite-storage');
    // PostgresStore backs the default domain — the observability domain is Postgres, not DuckDB (so it
    // is retention-capable, unlike the local DuckDB observability store).
    assert.equal(store.constructor.name, 'PostgresStore');
    await store.close?.(); // pool is lazy (no sockets), but release it for test hygiene
  }));

test('createCompositeStorage — postgres via SYNTACT_STORAGE_POSTGRES_URL env (no explicit override)', () =>
  withCleanEnv(async () => {
    process.env.SYNTACT_STORAGE_POSTGRES_URL = 'postgresql://u:p@127.0.0.1:1/none';
    const store = createCompositeStorage({ backend: 'postgres' });
    assert.equal(store.constructor.name, 'PostgresStore');
    await store.close?.();
  }));

test('createCompositeStorage — postgres selected without a connection string throws (no silent default)', () =>
  withCleanEnv(() => {
    assert.throws(() => createCompositeStorage({ backend: 'postgres' }), /SYNTACT_STORAGE_POSTGRES_URL/);
  }));

test('createCompositeStorage — an unknown durable backend throws an actionable error (not a silent local fallback)', () =>
  withCleanEnv(() => {
    // 'postgres' is now wired, so the throw case uses a still-unwired id.
    assert.throws(() => createCompositeStorage({ backend: 'redis' }), /not wired in this build/);
  }));

// ─── pruneStorage: bounded, resumable retention entry point ───────────────────────────────────────

test('pruneStorage — no-op returning [] when no retention is configured (keep-forever default)', async () =>
  withCleanEnv(async () => {
    // A retention-less local store: prune must delete nothing and return an empty result set.
    const store = createCompositeStorage();
    const results = await pruneStorage(store);
    assert.deepEqual(results, []);
  }));

test('pruneStorage — deletes rows older than their maxAge (bounded-growth proof, network-free)', async () => {
  // Uses the SAME native retention mechanism the postgres/observability path uses, on an in-memory
  // LibSQL default domain (which implements retention). This proves growth is actually capped, not just
  // that the config is wired: an aged thread is pruned; `done: true` reports the table drained.
  const store = new MastraCompositeStore({
    id: 'composite-storage',
    default: new LibSQLStore({ id: 'mastra-storage', url: ':memory:' }),
    retention: { memory: { threads: { maxAge: '0ms' } } },
  });
  await store.init();
  const memory = (await store.getStore('memory')) as unknown as {
    saveThread(args: { thread: unknown }): Promise<unknown>;
    getThreadById(args: { threadId: string }): Promise<unknown>;
  };
  assert.ok(memory, 'memory domain must be available');
  const old = new Date(Date.now() - 60_000); // 1 minute old — older than maxAge 0ms
  await memory.saveThread({
    thread: { id: 't1', resourceId: 'r1', title: 'x', createdAt: old, updatedAt: old, metadata: {} },
  });
  assert.ok(await memory.getThreadById({ threadId: 't1' }), 'thread present before prune');

  const results = await pruneStorage(store);
  const threadsResult = results.find((r) => r.table === 'mastra_threads');
  assert.ok(threadsResult, 'prune reported the mastra_threads table');
  assert.equal(threadsResult.deleted, 1);
  assert.equal(threadsResult.done, true);
  assert.equal(await memory.getThreadById({ threadId: 't1' }), null, 'aged thread pruned');
});
